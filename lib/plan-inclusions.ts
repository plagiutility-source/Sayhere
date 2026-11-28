/**
 * What every plan includes — the ONE list behind the plan cards.
 *
 * Both Free and Starter include the whole guest-facing product: the review
 * funnel, private feedback, AI review drafts, the live digital menu, social
 * links, UPI payments and Wi-Fi sharing. The plans differ only in limits
 * (`lib/mock/plans.ts`), never in which features they get.
 *
 * Loyalty is listed here but flagged `comingSoon`: it is built and parked
 * (see `LOYALTY_COMING_SOON` in lib/plan-features.ts), so no card may offer it
 * as a live feature until that switch flips.
 *
 * Wording rules: say what the product actually does. No invented capability —
 * UPI opens the guest's UPI app with the owner's ID (no amount is charged by
 * us), AI text is a draft the guest edits, and nothing is auto-published.
 */

import type { PlanId } from "@/lib/mock/plans";

export type PlanInclusionIcon =
  | "google"
  | "sparkles"
  | "menu"
  | "loyalty"
  | "social"
  | "upi"
  | "wifi";

export type PlanInclusion = {
  id: string;
  /** Short, plain feature name — the row title. */
  title: string;
  /** One benefit-led sentence for the pricing page. */
  description: string;
  icon: PlanInclusionIcon;
  /** Plans that include it. */
  plans: PlanId[];
  /** Built but not live: shown with a "Coming soon" badge, never offered. */
  comingSoon?: boolean;
};

/** Order matches how a guest meets the product: reviews, menu, pay, connect. */
export const planInclusions: PlanInclusion[] = [
  {
    id: "google-reviews",
    title: "Google reviews + private feedback",
    description:
      "Happy guests go straight to your Google listing in one tap; anyone who had a poor visit can leave private feedback instead.",
    icon: "google",
    plans: ["free", "starter"],
  },
  {
    id: "ai-reviews",
    title: "AI review drafts",
    description:
      "Guests answer two quick prompts and get a natural draft they can edit before posting — never invented details.",
    icon: "sparkles",
    plans: ["free", "starter"],
  },
  {
    id: "live-menu",
    title: "Live digital menu",
    description:
      "Your menu with photos and prices, plus one-tap “Sold out” that updates the guest page straight away.",
    icon: "menu",
    plans: ["free", "starter"],
  },
  {
    id: "social-links",
    title: "Social and web links",
    description:
      "Instagram, Facebook, YouTube, X and your website as buttons on your guest page.",
    icon: "social",
    plans: ["free", "starter"],
  },
  {
    id: "upi-payments",
    title: "UPI payments",
    description:
      "A Pay now button that opens the guest's UPI app with your UPI ID and payee name filled in.",
    icon: "upi",
    plans: ["free", "starter"],
  },
  {
    id: "guest-wifi",
    title: "Guest Wi-Fi sharing",
    description:
      "Show your network name and password with one-tap copy, so nobody has to ask for it.",
    icon: "wifi",
    plans: ["free", "starter"],
  },
  {
    id: "loyalty",
    title: "Loyalty card and rewards",
    description:
      "Digital stamp card, reward offers and repeat-visit tracking. Scheduled for release after launch.",
    icon: "loyalty",
    plans: ["free", "starter"],
    comingSoon: true,
  },
];

/** The inclusions for one plan, in display order. */
export function inclusionsFor(planId: PlanId): PlanInclusion[] {
  return planInclusions.filter((item) => item.plans.includes(planId));
}
