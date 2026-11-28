import type { ComponentType } from "react";
import type { BusinessType } from "@/lib/brand/tokens";
import type { PlanId } from "@/lib/mock/plans";
import {
  AnalyticsIcon,
  BillingIcon,
  DashboardIcon,
  FeedbackIcon,
  LocationIcon,
  LoyaltyIcon,
  PageIcon,
  SettingsIcon,
} from "./icons";

export type DashboardIconComponent = ComponentType<{
  className?: string;
  size?: number;
}>;

export type DashboardNavItem = {
  label: string;
  href: string;
  icon: DashboardIconComponent;
  /** Optional gate; an item without one is always shown. */
  requires?: (businessType: BusinessType, planId: PlanId) => boolean;
  /** Optional status pill, e.g. "Soon" for a feature that ships after launch. */
  badge?: string;
};

export type DashboardNavGroup = {
  label: string;
  items: readonly DashboardNavItem[];
};

/** PRD.md 5.1 shell: Menu group then General group. */
export const dashboardNav: readonly DashboardNavGroup[] = [
  {
    label: "Menu",
    items: [
      { label: "Dashboard", href: "/dashboard", icon: DashboardIcon },
      { label: "Feedback", href: "/feedback", icon: FeedbackIcon },
      { label: "Analytics", href: "/analytics", icon: AnalyticsIcon },
      { label: "Locations", href: "/locations", icon: LocationIcon },
      { label: "Customer page", href: "/customer-page", icon: PageIcon },
      // Loyalty is built but not live yet (2026-11-28): it shows as "Soon" for
      // every plan and /loyalty renders the coming-soon panel.
      { label: "Loyalty", href: "/loyalty", icon: LoyaltyIcon, badge: "Soon" },
    ],
  },
  {
    label: "General",
    items: [
      { label: "Billing", href: "/billing", icon: BillingIcon },
      { label: "Settings", href: "/settings", icon: SettingsIcon },
    ],
  },
] as const;
