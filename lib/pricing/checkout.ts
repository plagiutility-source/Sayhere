/**
 * Server-side checkout price resolution — the ONE place a chargeable amount is
 * decided.
 *
 * security-and-reliability.md 6A: the browser may say *which plan* it wants and
 * nothing else. The region comes from the request's geo headers
 * (`lib/pricing/request-region.ts`), the currency and amount from
 * `lib/mock/plans.ts`. Neither is ever taken from a request body.
 *
 * Pure by design: no request access, so it can be called from a route handler
 * or a server action, and checked on its own.
 */

import { plans, type PlanId } from "@/lib/mock/plans";
import type { RegionKey } from "@/lib/pricing/region";

export type CheckoutPrice = {
  plan: PlanId;
  region: RegionKey;
  currency: "INR" | "USD";
  /** Integer minor units (paise for INR, cents for USD); always > 0. */
  amount_minor: number;
};

export type CheckoutRefusal = "unknown_plan" | "not_self_serve" | "no_price";

export type CheckoutResolution =
  | { ok: true; price: CheckoutPrice }
  | { ok: false; error: CheckoutRefusal };

/** The only plan ids this app sells. */
export function isPlanId(value: unknown): value is PlanId {
  return value === "free" || value === "starter";
}

/**
 * Resolve the amount to charge for `plan` in `region`.
 *
 * Refuses, rather than guessing: an unknown plan id, a plan that is not
 * self-serve (Free, Enterprise), or a region with no price. A refusal must never
 * fall through to a default amount.
 */
export function resolveCheckoutPrice(
  plan: unknown,
  region: RegionKey,
): CheckoutResolution {
  if (!isPlanId(plan)) return { ok: false, error: "unknown_plan" };

  const definition = plans[plan];
  if (!definition.self_serve) return { ok: false, error: "not_self_serve" };

  const price = definition.prices[region];
  if (price.amount_minor === null || price.amount_minor <= 0) {
    return { ok: false, error: "no_price" };
  }

  return {
    ok: true,
    price: {
      plan,
      region,
      currency: price.currency,
      amount_minor: price.amount_minor,
    },
  };
}
