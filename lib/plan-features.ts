/**
 * The plan feature gate — the ONE place that answers "does this business get
 * this feature?".
 *
 * Current lineup:
 * - Free: the review funnel, customer page, feedback and analytics.
 * - Starter ₹199: the same product with higher limits.
 * Both plans include loyalty and Google auto-reply.
 *
 * Unknown or missing plans fail closed.
 */

import { plans, type PlanId } from "@/lib/mock/plans";

/** True when the plan includes the loyalty card and rewards. */
export function supportsLoyalty(
  planId: PlanId | null | undefined,
): boolean {
  if (!planId) return false;
  return plans[planId]?.loyalty === true;
}
