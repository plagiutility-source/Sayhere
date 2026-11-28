/**
 * Cashfree — Indian subscriptions in ₹ (region `in`).
 *
 * WHY CASHFREE: it accepts an Indian business without an invite, settles in ₹
 * with UPI/cards/netbanking, and supports recurring autopay. Paddle handles the
 * USD regions (`lib/billing/paddle.ts`); this file is only India.
 *
 * TWO RULES THIS FILE EXISTS TO ENFORCE (same as Paddle)
 *  - Never trust a browser with money: the caller passes a resolved
 *    `CheckoutPrice` from `lib/pricing/checkout.ts`, and its `amount_minor` /
 *    `currency` are what is sent. A non-INR price is refused outright.
 *  - Fail closed: without `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY` and
 *    `CASHFREE_WEBHOOK_SECRET` every function throws. A missing key must be a
 *    hard error, never a free upgrade.
 *
 * Web Crypto only (HMAC-SHA256 + a timing-safe compare), so it runs on
 * Cloudflare Workers as well as Node — no SDK, no Node built-ins.
 */

import type { CheckoutPrice } from "@/lib/pricing/checkout";

const SANDBOX_BASE = "https://sandbox.cashfree.com/pg";
const PRODUCTION_BASE = "https://api.cashfree.com/pg";

export type CashfreeConfig = {
  appId: string;
  secretKey: string;
  webhookSecret: string;
  apiVersion: string;
  /** Sandbox while testing, production once the account is live. */
  baseUrl: string;
};

/** The values a live integration needs, or `null` when any is missing. */
export function cashfreeConfig(): CashfreeConfig | null {
  const appId = process.env.CASHFREE_APP_ID;
  const secretKey = process.env.CASHFREE_SECRET_KEY;
  const webhookSecret = process.env.CASHFREE_WEBHOOK_SECRET;
  if (!appId || !secretKey || !webhookSecret) return null;

  const env = (process.env.CASHFREE_ENV ?? "production").toLowerCase();
  return {
    appId,
    secretKey,
    webhookSecret,
    apiVersion: process.env.CASHFREE_API_VERSION ?? "2022-09-01",
    baseUrl: env === "production" ? PRODUCTION_BASE : SANDBOX_BASE,
  };
}

export function isCashfreeConfigured(): boolean {
  return cashfreeConfig() !== null;
}

export type CashfreeOrder = {
  /** Our order id, echoed back in the webhook — store it with the attempt. */
  orderId: string;
  /** Cashfree's own id, useful for support and refunds. */
  cfOrderId: string;
  /** Handed to Cashfree's checkout on the client to open the payment page. */
  paymentSessionId: string;
};

/** A unique, Cashfree-safe order id (alphanumeric + underscore, < 50 chars). */
export function cashfreeOrderId(price: CheckoutPrice): string {
  const random = crypto.randomUUID().replace(/-/g, "").slice(0, 12);
  return `syehere_${price.plan}_${Date.now()}_${random}`;
}

/**
 * Create a Cashfree order for one plan, pinned to our ₹ amount.
 *
 * `order_meta` carries the business id back to us on return; the amount is
 * always the one this server resolved, never one supplied by the browser.
 */
export async function createCashfreeOrder(
  price: CheckoutPrice,
  attributes: {
    businessId?: string;
    /** Verified phone of the paying business owner, per Cashfree's requirement. */
    customerPhone: string;
    customerEmail?: string;
    returnUrl: string;
    notifyUrl?: string;
  },
): Promise<CashfreeOrder> {
  const config = cashfreeConfig();
  if (!config) throw new Error("cashfree_not_configured");

  // Cashfree is INR only. A USD price reaching this function is a routing bug,
  // so refuse instead of sending a currency it cannot settle.
  if (price.currency !== "INR") throw new Error("cashfree_currency_not_inr");

  const orderId = cashfreeOrderId(price);

  const response = await fetch(`${config.baseUrl}/orders`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-client-id": config.appId,
      "x-client-secret": config.secretKey,
      "x-api-version": config.apiVersion,
    },
    body: JSON.stringify({
      order_id: orderId,
      order_amount: price.amount_minor / 100,
      order_currency: "INR",
      customer_details: {
        customer_id: attributes.businessId ?? orderId,
        customer_phone: attributes.customerPhone,
        ...(attributes.customerEmail
          ? { customer_email: attributes.customerEmail }
          : {}),
      },
      order_meta: {
        return_url: attributes.returnUrl,
        ...(attributes.notifyUrl ? { notify_url: attributes.notifyUrl } : {}),
      },
      order_note: `Syehere ${price.plan} monthly`,
    }),
  });

  const body = (await response.json().catch(() => null)) as
    | {
        order_id?: string;
        cf_order_id?: string | number;
        payment_session_id?: string;
        message?: string;
      }
    | null;

  if (!response.ok) {
    throw new Error(
      `cashfree_error_${response.status}: ${body?.message ?? "unknown"}`,
    );
  }

  const cfOrderId = body?.cf_order_id;
  const paymentSessionId = body?.payment_session_id;
  if (!body?.order_id || !paymentSessionId || cfOrderId === undefined) {
    throw new Error("cashfree_error_no_payment_session");
  }

  return {
    orderId: body.order_id,
    cfOrderId: String(cfOrderId),
    paymentSessionId,
  };
}

/**
 * Verify Cashfree's `x-webhook-signature` against the raw request body.
 *
 * Cashfree signs `timestamp + rawBody` with HMAC-SHA256 and Base64-encodes the
 * digest; `x-webhook-timestamp` carries the timestamp. The body must be the raw
 * string — parsing and re-stringifying changes it and the signature will not
 * match.
 *
 * There is no replay window in Cashfree's scheme, so the caller should also
 * drop an event id it has already processed (the `payments`/`payment_attempts`
 * table is the natural place).
 */
export async function verifyCashfreeSignature(
  rawBody: string,
  signatureHeader: string | null,
  timestampHeader: string | null,
  secret: string,
): Promise<boolean> {
  if (!signatureHeader || !timestampHeader) return false;

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = new Uint8Array(
    await crypto.subtle.sign(
      "HMAC",
      key,
      new TextEncoder().encode(`${timestampHeader}${rawBody}`),
    ),
  );

  return timingSafeEqual(bytesToBase64(digest), signatureHeader.trim());
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/** Constant-time comparison, so a bad signature cannot be guessed byte by byte. */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) {
    difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  }
  return difference === 0;
}
