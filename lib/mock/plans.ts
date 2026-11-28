/**
 * Plan names, prices and limits — the ONE place they live.
 *
 * This branch ships the Free and Starter plans. Field names mirror the `plans`
 * seed in schema.sql (which remains the wider historical spec). Never hardcode
 * a plan price, location limit or scan limit in a component; import from here.
 *
 * Prices are per REGION, not per currency. The amount a visitor is shown depends
 * on the country they browse from (`lib/pricing/region.ts`), and the region is
 * always resolved on the server — a client never sends a country, currency or
 * amount (security-and-reliability.md 6A).
 *
 * `amount_minor: null` means "custom, contact us". Money is an integer in minor
 * units: paise for INR, cents for USD.
 */

import { DEFAULT_REGION, type RegionKey } from "@/lib/pricing/region";

export type PlanId = "free" | "starter";

export type Currency = "INR" | "USD";

export type PlanPrice = {
  currency: Currency;
  /** Integer minor units (paise for INR, cents for USD). `null` = contact us. */
  amount_minor: number | null;
};

/**
 * AI dish photo allowance (AI_MENU_PHOTOS.md). ALWAYS a number, never null:
 * every image costs real money, so there is no "unlimited" tier. `period` says
 * when it resets:
 * `lifetime` = a one-time trial that never refills (Free), `month` = refills
 * every billing cycle (paid plans).
 */
export type AiImageAllowance = {
  limit: number;
  period: "lifetime" | "month";
};

export type PlanPageLimits = {
  /** Menu item limit, or null for unlimited within the security hard cap. */
  menu_items: number | null;
  /** Custom link limit; null = no plan limit on every plan. */
  custom_links: number | null;
  /** AI-generated dish photos (see AiImageAllowance). */
  ai_images: AiImageAllowance;
};

export type Plan = {
  id: PlanId;
  /** Display label only; the schema stores just the plan key. */
  name: string;
  /**
   * One price per billing region. Every plan must carry all three keys, so a
   * missing price is a type error rather than a blank card.
   */
  prices: Record<RegionKey, PlanPrice>;
  locations: number | null;
  /** Scans per month, or null for unlimited (Starter). */
  monthly_scans: number | null;
  self_serve: boolean;
  /**
   * Loyalty card and rewards. Built but NOT live yet (owner decision
   * 2026-11-28 — see `LOYALTY_COMING_SOON` in lib/plan-features.ts); this is
   * what the plan will include on launch day.
   */
  loyalty: boolean;
  page: PlanPageLimits;
};

/**
 * The three regional prices for one plan: India in ₹, the United States and
 * United Kingdom at the higher USD price, every other country at the lower USD
 * price. These are independent prices, never FX conversions of each other.
 */
function pricesFor(
  inr: number | null,
  usGb: number | null,
  row: number | null,
): Record<RegionKey, PlanPrice> {
  return {
    in: { currency: "INR", amount_minor: inr },
    us_gb: { currency: "USD", amount_minor: usGb },
    row: { currency: "USD", amount_minor: row },
  };
}

export const plans: Record<PlanId, Plan> = {
  free: {
    id: "free",
    name: "Free",
    prices: pricesFor(0, 0, 0),
    locations: 1,
    monthly_scans: 10,
    self_serve: false,
    loyalty: true,
    page: {
      menu_items: 10,
      custom_links: null,
      ai_images: { limit: 3, period: "lifetime" },
    },
  },
  starter: {
    id: "starter",
    name: "Starter",
    // ₹199 in India, $7 in the US and UK, $5 everywhere else.
    prices: pricesFor(19900, 700, 500),
    locations: 1,
    // Unlimited scans on Starter (2026-11-27); Free keeps its 10-scan cap.
    monthly_scans: null,
    self_serve: true,
    loyalty: true,
    page: {
      menu_items: 60,
      custom_links: null,
      ai_images: { limit: 15, period: "month" },
    },
  },
};

/** Plan display order (Free, Starter). */
export const planOrder: PlanId[] = ["free", "starter"];

/** Deterministic Indian digit grouping (no Intl, so SSR and client match). */
function groupIndian(value: number): string {
  const digits = String(value);
  if (digits.length <= 3) return digits;
  const lastThree = digits.slice(-3);
  const rest = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `${rest},${lastThree}`;
}

/** Western digit grouping: 1234 -> "1,234". */
function groupThousands(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/**
 * "₹199", "$7", "$7.50" from minor units. Deterministic (no Intl) so the server
 * and client render the same string. Minor units are dropped only when zero.
 */
export function formatMoney(amountMinor: number, currency: Currency): string {
  const safe = Math.max(0, Math.round(amountMinor));
  const whole = Math.floor(safe / 100);
  const fraction = safe % 100;
  const grouped = currency === "INR" ? groupIndian(whole) : groupThousands(whole);
  const symbol = currency === "INR" ? "₹" : "$";
  return fraction === 0
    ? `${symbol}${grouped}`
    : `${symbol}${grouped}.${String(fraction).padStart(2, "0")}`;
}

/** "₹199" from 19900 paise. Used by the INR-only billing screens. */
export function formatInrPaise(paise: number): string {
  return `₹${groupIndian(Math.round(paise / 100))}`;
}

/**
 * Exact money for invoices and payments: paise are kept when present, so
 * ₹5,239.20 never rounds to ₹5,239 on a document. Non-negative amounts only
 * (invoices cannot go below zero).
 */
export function formatInrPaiseExact(paise: number): string {
  const safe = Math.max(0, Math.round(paise));
  const rupees = Math.floor(safe / 100);
  const fraction = safe % 100;
  return fraction === 0
    ? `₹${groupIndian(rupees)}`
    : `₹${groupIndian(rupees)}.${String(fraction).padStart(2, "0")}`;
}

/** The price to show a visitor in `region`. */
export function planPrice(plan: Plan, region: RegionKey = DEFAULT_REGION): PlanPrice {
  return plan.prices[region];
}

/**
 * Price line for a plan card, e.g. "₹199/month", "$7/month" or "Contact us".
 * Defaults to India: the dashboard shows what the business is actually billed.
 */
export function planPriceLabel(
  plan: Plan,
  region: RegionKey = DEFAULT_REGION,
): string {
  const price = planPrice(plan, region);
  if (price.amount_minor === null) return "Contact us";
  if (price.amount_minor === 0) return formatMoney(0, price.currency);
  return `${formatMoney(price.amount_minor, price.currency)}/month`;
}

/** "Unlimited" for null, otherwise a grouped number. */
export function limitLabel(value: number | null): string {
  return value === null ? "Unlimited" : groupIndian(value);
}

/** "3 one-time" / "15 per month" for plan cards and the editor. */
export function aiImageAllowanceLabel(allowance: AiImageAllowance): string {
  return allowance.period === "lifetime"
    ? `${allowance.limit} (one-time trial)`
    : `${allowance.limit} per month`;
}
