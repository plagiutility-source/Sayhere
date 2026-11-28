/**
 * The plan feature gate — the ONE place that answers "does this business get
 * this feature?".
 *
 * Current lineup:
 * - Free: the review funnel, private feedback, AI review drafts, the live
 *   digital menu, social links, UPI payments, Wi-Fi sharing and analytics.
 * - Starter ₹199: the same feature set with unlimited scans and higher limits.
 *   The feature list lives in `lib/plan-inclusions.ts`.
 *
 * Think of loyalty first: the stamp card and rewards are BUILT but NOT LIVE
 * (owner decision 2026-11-28). They ship after product launch, once the
 * requirements are settled. Nothing in the product may offer or open them while
 * `LOYALTY_COMING_SOON` is true.
 *
 * Unknown or missing plans fail closed.
 */

import { plans, type PlanId } from "@/lib/mock/plans";

/**
 * The single switch for the whole loyalty feature.
 * Launch day: set this to false (and keep `loyalty: true` on the plan(s) that
 * include it). The screens in `components/dashboard/loyalty/`,
 * `components/customer-page/loyalty-screen.tsx` and the rules in
 * `lib/loyalty/rules.ts` are already written for that day.
 */
export const LOYALTY_COMING_SOON = true;

/** True when the plan includes the loyalty card and rewards. */
export function supportsLoyalty(
  planId: PlanId | null | undefined,
): boolean {
  if (LOYALTY_COMING_SOON) return false;
  if (!planId) return false;
  return plans[planId]?.loyalty === true;
}

