"use client";

/**
 * `/billing` (PRD.md 4 and 6, business-rules.md sections 2–5B).
 *
 * Read-only for now. The plan, status, limits and usage come from the tenant's
 * own `businesses` row (all server-owned: the client cannot change plan,
 * status or limits), and there is no payment, subscription or cancellation
 * table yet, so the page never pretends to charge, upgrade or cancel. Those
 * actions are handled by the team through the contact page until the billing
 * tables land.
 */

import Link from "next/link";
import { getBrandTheme } from "@/lib/brand/theme";
import { formatLongDate } from "@/lib/dashboard/metrics";
import {
  aiImageAllowanceLabel,
  limitLabel,
  planOrder,
  planPriceLabel,
  plans,
} from "@/lib/mock/plans";
import type { BillingPageData } from "@/lib/supabase/screens";
import { PlanInclusionList } from "@/components/plan-inclusions";
import { PlanWidget } from "./plan-widget";

function statusLabel(status: BillingPageData["subscriptionStatus"]): string {
  switch (status) {
    case "active":
      return "Active";
    case "past_due":
      return "Payment failed";
    case "cancelled":
      return "Cancelled";
    default:
      return "Suspended";
  }
}

export function BillingContent({ data }: { data: BillingPageData }) {
  const theme = getBrandTheme(data.business);
  const plan = data.plan;

  const widgetStatus = {
    plan: data.planId,
    scans_used: data.scansUsed,
    scan_limit: data.scanLimit,
    locations_used: data.locationsUsed,
    location_limit: data.locationLimit,
    scan_reset_at: data.periodEnd ?? "",
  };

  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-[20px] font-medium leading-[1.3] text-ink">Billing</h1>
        <p className="mt-1 text-[13px] text-ink-muted">
          Your plan, your usage, and what each plan includes.
        </p>
      </header>

      {data.subscriptionStatus === "past_due" ? (
        <div
          role="status"
          className="rounded-card border border-red-200 bg-red-50 px-xl py-lg"
        >
          <p className="text-[13px] text-ink">
            Your payment failed — please update your payment method within 3
            days to avoid service interruption.
          </p>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="grid gap-4 sm:grid-cols-2">
          <PlanWidget status={widgetStatus} plan={plan} color={theme.primary} />
          <div className="flex flex-col rounded-card border border-black/10 bg-white p-5 shadow-soft">
            <p className="text-[12px] text-ink-muted">Plan details</p>
            <dl className="mt-4 grid gap-2 text-[13px]">
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">Price</dt>
                <dd className="tabular-nums">{planPriceLabel(plan)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">Status</dt>
                <dd>{statusLabel(data.subscriptionStatus)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">
                  {plan.id === "free" ? "Billing" : "Current cycle ends"}
                </dt>
                <dd>
                  {plan.id === "free"
                    ? "Free forever"
                    : data.periodEnd
                      ? formatLongDate(data.periodEnd)
                      : "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">Locations</dt>
                <dd className="tabular-nums">
                  {data.locationsUsed} / {limitLabel(data.locationLimit)}
                </dd>
              </div>
            </dl>
            <a
              href="#compare"
              className="mt-auto pt-4 text-[12px] font-medium text-brand-blue underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
            >
              Compare plans
            </a>
          </div>
        </div>

        <div className="rounded-card border border-black/10 bg-white p-5 shadow-soft">
          <p className="text-[12px] text-ink-muted">Changing plans</p>
          <p className="mt-3 text-[13px] text-ink">
            Plan changes are handled by our team.{" "}
            <Link
              href="/contact"
              className="font-medium text-brand-blue underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue"
            >
              Contact us
            </Link>{" "}
            to upgrade or cancel.
          </p>
          <ul className="mt-3 grid gap-2 text-[12px] leading-relaxed text-ink-muted">
            <li>Upgrades unlock new limits immediately; your scan count is kept.</li>
            <li>Downgrades take effect at the end of the current cycle.</li>
            <li>Refunds are never automatic and never self-serve.</li>
          </ul>
        </div>
      </div>

      <section id="compare" aria-labelledby="compare-heading" className="scroll-mt-24">
        <h2 id="compare-heading" className="text-[16px] font-medium text-ink">
          Plan comparison
        </h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          {planOrder.map((id) => {
            const row = plans[id];
            const isCurrent = row.id === plan.id;
            return (
              <div
                key={id}
                className={`flex flex-col rounded-card border bg-white p-5 shadow-soft ${
                  isCurrent ? "border-brand-blue" : "border-black/10"
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-[15px] font-medium text-ink">{row.name}</h3>
                  {isCurrent ? (
                    <span className="rounded-pill bg-brand-blue/10 px-2 py-0.5 text-[11px] font-medium text-brand-blue">
                      Current
                    </span>
                  ) : null}
                </div>
                <p className="mt-2 text-[20px] font-medium text-ink">
                  {planPriceLabel(row)}
                </p>
                <PlanInclusionList
                  planId={row.id}
                  showDescriptions={false}
                  className="mt-4 flex-1 content-start"
                />
                <dl className="mt-4 grid gap-2 border-t border-black/10 pt-4 text-[12px]">
                  <div className="flex justify-between gap-3">
                    <dt className="text-ink-muted">Locations</dt>
                    <dd>{limitLabel(row.locations)}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-ink-muted">Monthly scans</dt>
                    <dd>{limitLabel(row.monthly_scans)}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-ink-muted">Menu items</dt>
                    <dd>{limitLabel(row.page.menu_items)}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-ink-muted">AI dish photos</dt>
                    <dd>{aiImageAllowanceLabel(row.page.ai_images)}</dd>
                  </div>
                </dl>

                <div className="mt-5">
                  {isCurrent ? (
                    <p className="text-[12px] text-ink-muted">Your current plan</p>
                  ) : (
                    <Link
                      href="/contact"
                      className="inline-flex h-10 w-full items-center justify-center rounded-control border border-black/15 bg-white px-3 text-[13px] font-medium text-ink hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2"
                    >
                      Contact us to change
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="invoices-heading">
        <h2 id="invoices-heading" className="text-[16px] font-medium text-ink">
          Invoice history
        </h2>
        <p className="mt-3 rounded-card border border-black/10 bg-white p-5 text-[13px] text-ink-muted shadow-soft">
          No payments yet.
        </p>
      </section>
    </div>
  );
}
