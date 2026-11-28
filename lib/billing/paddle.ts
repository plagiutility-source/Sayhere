/**
 * Paddle Billing — international USD subscriptions (non-India regions).
 *
 * WHY PADDLE: it is the merchant of record, so it calculates and remits UK/EU
 * VAT and US sales tax on our behalf, and it accepts an ad-hoc `unit_price` per
 * transaction. That last part matters: the amount we send is the amount our own
 * region table decided (`lib/pricing/checkout.ts`), not a catalog price the
 * client could reach.
 *
 * India stays on Cashfree in ₹; this file is only for the USD regions.
 *
 * TWO RULES THIS FILE EXISTS TO ENFORCE
 *  - Never trust a browser with money: the caller passes a resolved
 *    `CheckoutPrice`, and its `amount_minor`/`currency` are what is sent.
 *  - Fail closed: without `PADDLE_API_KEY`, `PADDLE_PRODUCT_ID` and
 *    `PADDLE_WEBHOOK_SECRET` every function throws. A missing key must be a hard
 *    error, never a free upgrade.
 *
 * Web Crypto only (HMAC-SHA256 + a timing-safe compare), so it runs on
 * Cloudflare Workers as well as Node — no SDK, no Node built-ins.
 */

import type { CheckoutPrice } from "@/lib/pricing/checkout";

const API_BASE = "https://api.paddle.com";

export type PaddleConfig = {
  apiKey: string;
  productId: string;
  webhookSecret: string;
};

/** The three values a live integration needs, or `null` when any is missing. */
export function paddleConfig(): PaddleConfig | null {
  const apiKey = process.env.PADDLE_API_KEY;
  const productId = process.env.PADDLE_PRODUCT_ID;
  const webhookSecret = process.env.PADDLE_WEBHOOK_SECRET;
  if (!apiKey || !productId || !webhookSecret) return null;
  return { apiKey, productId, webhookSecret };
}

export function isPaddleConfigured(): boolean {
  return paddleConfig() !== null;
}

export type PaddleCheckout = {
  /** Hosted checkout URL to redirect the buyer to. */
  url: string;
  transactionId: string;
};

/**
 * Create a Paddle Checkout transaction for one plan, pinned to our price.
 *
 * `attributes` is written to `custom_data` so the webhook can match the paid
 * transaction back to a business without trusting anything the browser sent.
 */
export async function createPaddleCheckout(
  price: CheckoutPrice,
  attributes: { businessId?: string } = {},
): Promise<PaddleCheckout> {
  const config = paddleConfig();
  if (!config) throw new Error("paddle_not_configured");

  const response = await fetch(`${API_BASE}/transactions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json",
      "Paddle-Version": "1",
    },
    body: JSON.stringify({
      items: [
        {
          quantity: 1,
          price: {
            description: `Syehere ${price.plan} monthly (${price.region})`,
            name: `Syehere ${price.plan} — monthly`,
            product_id: config.productId,
            tax_mode: "account_setting",
            billing_cycle: { interval: "month", frequency: 1 },
            unit_price: {
              amount: String(price.amount_minor),
              currency_code: price.currency,
            },
          },
        },
      ],
      custom_data: {
        plan: price.plan,
        region: price.region,
        currency: price.currency,
        amount_minor: price.amount_minor,
        ...(attributes.businessId ? { business_id: attributes.businessId } : {}),
      },
    }),
  });

  const body = (await response.json().catch(() => null)) as
    | {
        data?: { id?: string; checkout?: { url?: string | null } };
        error?: { detail?: string };
      }
    | null;

  if (!response.ok) {
    throw new Error(
      `paddle_error_${response.status}: ${body?.error?.detail ?? "unknown"}`,
    );
  }

  const url = body?.data?.checkout?.url;
  const transactionId = body?.data?.id;
  if (!url || !transactionId) throw new Error("paddle_error_no_checkout_url");

  return { url, transactionId };
}

/**
 * Verify a `Paddle-Signature` header (`ts=<unix>;h1=<hex>`) against the raw
 * request body. The signed payload is `${ts}:${rawBody}`, HMAC-SHA256 with the
 * endpoint's secret key used as-is.
 *
 * Rejects anything older than five minutes, so a captured header cannot be
 * replayed later.
 */
export async function verifyPaddleSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string,
): Promise<boolean> {
  if (!signatureHeader) return false;

  const parts = new Map<string, string>();
  for (const part of signatureHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator > 0) {
      parts.set(part.slice(0, separator).trim(), part.slice(separator + 1).trim());
    }
  }

  const timestamp = parts.get("ts");
  const provided = parts.get("h1");
  if (!timestamp || !provided) return false;

  const seconds = Number(timestamp);
  if (!Number.isFinite(seconds)) return false;
  if (Math.abs(Date.now() / 1000 - seconds) > 300) return false;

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
      new TextEncoder().encode(`${timestamp}:${rawBody}`),
    ),
  );
  const computed = Array.from(digest, (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");

  return timingSafeEqual(computed, provided.toLowerCase());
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
