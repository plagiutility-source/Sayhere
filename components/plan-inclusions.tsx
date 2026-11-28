/**
 * The plan feature list: one icon + name (+ short benefit) per inclusion.
 *
 * Icons are inline SVG so no icon library ships (loop rules): outline icons at
 * 1.6 stroke for product features, and the Google mark in its own brand
 * colours because Google reviews are the actual destination.
 */

import type { ReactNode } from "react";
import { inclusionsFor, type PlanInclusionIcon } from "@/lib/plan-inclusions";
import type { PlanId } from "@/lib/mock/plans";

type IconProps = { size?: number; className?: string };

function Stroke({
  size = 16,
  className = "",
  children,
}: IconProps & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {children}
    </svg>
  );
}

/** Google's four-colour G, used only to label the Google review destination. */
export function GoogleMarkIcon({ size = 16, className = "" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden="true"
      className={className}
    >
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1Z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84Z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15A11 11 0 0 0 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38Z"
      />
    </svg>
  );
}

export function SparklesIcon(props: IconProps) {
  return (
    <Stroke {...props}>
      <path d="M11 3.5l1.7 4.1 4.1 1.7-4.1 1.7L11 15.1 9.3 11 5.2 9.3l4.1-1.7L11 3.5Z" />
      <path d="M17.7 14.6l.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8.8-1.9Z" />
    </Stroke>
  );
}

export function MenuCardIcon(props: IconProps) {
  return (
    <Stroke {...props}>
      <rect x="4" y="3" width="16" height="18" rx="2" />
      <path d="M8 8h8M8 12h8M8 16h4" />
    </Stroke>
  );
}

export function StampCardIcon(props: IconProps) {
  return (
    <Stroke {...props}>
      <rect x="3" y="6" width="18" height="13" rx="2" />
      <path d="M3 10h18" />
      <path d="M7.5 14h.01M11 14h.01M14.5 14h.01M18 14h.01" />
    </Stroke>
  );
}

export function SocialShareIcon(props: IconProps) {
  return (
    <Stroke {...props}>
      <circle cx="6.5" cy="12" r="2.5" />
      <circle cx="17.5" cy="6" r="2.5" />
      <circle cx="17.5" cy="18" r="2.5" />
      <path d="M8.7 10.8l6.6-3.6M8.7 13.2l6.6 3.6" />
    </Stroke>
  );
}

export function UpiIcon(props: IconProps) {
  return (
    <Stroke {...props}>
      <path d="M6 4h11M6 8.5h11" />
      <path d="M14.5 4c0 5-3.2 4.5-5.5 4.5H6l8 11.5" />
    </Stroke>
  );
}

export function WifiIcon(props: IconProps) {
  return (
    <Stroke {...props}>
      <path d="M2.8 8.6a15.5 15.5 0 0 1 18.4 0" />
      <path d="M5.9 12.2a10.5 10.5 0 0 1 12.2 0" />
      <path d="M8.9 15.8a5.6 5.6 0 0 1 6.2 0" />
      <path d="M12 19h.01" strokeWidth={2.2} />
    </Stroke>
  );
}

const icons: Record<PlanInclusionIcon, (props: IconProps) => ReactNode> = {
  google: GoogleMarkIcon,
  sparkles: SparklesIcon,
  menu: MenuCardIcon,
  loyalty: StampCardIcon,
  social: SocialShareIcon,
  upi: UpiIcon,
  wifi: WifiIcon,
};

type PlanInclusionListProps = {
  planId: PlanId;
  /** Hide the one-line benefits (homepage and dashboard stay compact). */
  showDescriptions?: boolean;
  className?: string;
};

/**
 * The included features for one plan. Every row is icon + name, so the list
 * reads the same on the marketing page, the dashboard and the plan comparison.
 */
export function PlanInclusionList({
  planId,
  showDescriptions = true,
  className = "",
}: PlanInclusionListProps) {
  const items = inclusionsFor(planId);

  return (
    <ul className={`grid gap-sm ${className}`}>
      {items.map((item) => {
        const Icon = icons[item.icon];
        return (
          <li key={item.id} className="flex gap-sm">
            <span className="mt-[1px] flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] border border-black/[0.06] bg-surface-muted">
              <Icon size={14} />
            </span>
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-xs text-[13px] font-medium leading-snug text-ink">
                {item.title}
                {item.comingSoon ? (
                  <span className="rounded-pill bg-surface-muted px-sm py-[1px] text-[10px] font-medium uppercase tracking-[0.04em] text-ink-muted">
                    Coming soon
                  </span>
                ) : null}
              </p>
              {showDescriptions ? (
                <p className="mt-[2px] text-[12px] leading-relaxed text-ink-muted">
                  {item.description}
                </p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
