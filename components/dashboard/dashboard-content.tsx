"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Card } from "@/components/card";
import { getBrandTheme } from "@/lib/brand/theme";
import {
  interceptedTotalForRange,
  pendingFeedback,
  pendingWeekOverWeek,
  SCAN_RANGE_WINDOW,
  scanTotalForRange,
  type ScanRange,
} from "@/lib/dashboard/metrics";
import type { DashboardMock, MockPlanStatus } from "@/lib/mock/dashboard";
import { limitLabel } from "@/lib/mock/plans";
import { withDemo, type DemoScenario } from "@/lib/mock/demo";
import { ShareQrPlaceholder } from "./empty-state";
import { DownloadIcon, PlusIcon } from "./icons";
import { ManagerInbox } from "./manager-inbox";
import { PlanWidget } from "./plan-widget";
import { ActivityChart } from "./activity-chart";
import { SectionError } from "./section-error";
import {
  CardSkeleton,
  FeedbackListSkeleton,
  PlanWidgetSkeleton,
  StatCardSkeleton,
} from "./skeletons";
import { StatCard } from "./stat-card";

/** Header block: title + subtitle on the left; Export + Add location on the right. */
function DashboardHeader({
  businessName,
  status,
}: {
  businessName: string;
  /** The server-owned limits, so the copy never hardcodes a plan number. */
  status: MockPlanStatus;
}) {
  const atLimit =
    status.location_limit !== null &&
    status.locations_used >= status.location_limit;
  const limitText =
    status.location_limit === null
      ? "unlimited locations"
      : `${limitLabel(status.location_limit)} ${
          status.location_limit === 1 ? "location" : "locations"
        }`;
  return (
    <header className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
      <div className="min-w-0">
        <h1 className="text-[20px] font-medium leading-[1.3] text-ink">
          Dashboard
        </h1>
        <p className="mt-1 text-[13px] text-ink-muted">
          How {businessName} is doing this week.
        </p>
      </div>

      <div className="flex flex-col items-start gap-2 lg:items-end">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled
            title="Coming later"
            className="inline-flex h-10 items-center gap-2 rounded-control border border-black/15 bg-white px-3 text-[13px] text-ink-muted disabled:cursor-not-allowed disabled:opacity-60"
          >
            <DownloadIcon size={16} />
            Export
          </button>
          <button
            type="button"
            disabled
            title={atLimit ? `Your plan includes ${limitText}.` : undefined}
            className="inline-flex h-10 items-center gap-2 rounded-control bg-brand-blue px-3 text-[13px] font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            <PlusIcon size={16} />
            Add location
          </button>
        </div>
        {/* Adding a location lives on /locations; this shortcut mirrors the
            server-owned limit so the two screens cannot disagree. */}
        <p className="text-[12px] text-ink-muted">
          {atLimit
            ? `Your plan includes ${limitText}.`
            : `${status.locations_used} of ${limitText} used.`}
        </p>
      </div>
    </header>
  );
}

/** MOCK ONLY: new accounts start on Free; this points them at Starter. */
function FreePlanBanner({ demo }: { demo: DemoScenario }) {
  return (
    <div className="flex flex-col gap-3 rounded-card border border-brand-blue/20 bg-brand-blue/5 px-xl py-lg sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="text-[13px] font-medium text-ink">
          You are on the Free plan
        </p>
        <p className="mt-xs text-[12px] leading-relaxed text-ink-muted">
          Upgrade to Starter for unlimited scans.
        </p>
      </div>
      <Link
        href={withDemo("/billing", demo)}
        className="inline-flex h-10 shrink-0 items-center justify-center rounded-control bg-brand-blue px-4 text-[13px] font-medium text-white hover:bg-brand-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2"
      >
        Compare plans
      </Link>
    </div>
  );
}

function LoadingSections() {
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <StatCardSkeleton />
        <StatCardSkeleton />
        <StatCardSkeleton />
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <CardSkeleton bodyHeight={160} />
        <CardSkeleton bodyHeight={160} />
      </div>
      <div className="grid gap-3 lg:grid-cols-3">
        <div className="rounded-card border border-black/10 bg-white p-lg shadow-soft lg:col-span-2">
          <div className="h-4 w-32 animate-pulse rounded bg-surface-muted" />
          <div className="mt-lg">
            <FeedbackListSkeleton />
          </div>
        </div>
        <div className="lg:col-span-1">
          <PlanWidgetSkeleton />
        </div>
      </div>
      <CardSkeleton bodyHeight={72} />
    </>
  );
}

export function DashboardContent({
  data,
  nowIso,
  demo,
}: {
  data: DashboardMock;
  nowIso: string;
  demo: DemoScenario;
}) {
  const business = data.business;
  const theme = useMemo(() => getBrandTheme(business), [business]);
  const now = useMemo(() => new Date(nowIso), [nowIso]);

  // Error state: Retry re-renders the normal mock data (no refetch).
  const [recovered, setRecovered] = useState(false);
  // Each metric's stat card and chart share one period.
  const [scanRange, setScanRange] = useState<ScanRange>("daily");
  const [feedbackRange, setFeedbackRange] = useState<ScanRange>("daily");
  const loading = data.loading;
  const errored = data.error && !recovered;
  const isEmpty = data.scans.length === 0 && data.feedback.length === 0;

  const scanTotal = useMemo(
    () => scanTotalForRange(data.scans, now, scanRange),
    [data.scans, now, scanRange],
  );
  const interceptedTotal = useMemo(
    () => interceptedTotalForRange(data.feedback, now, feedbackRange),
    [data.feedback, now, feedbackRange],
  );

  return (
    <div className="flex flex-col gap-6">
      <DashboardHeader businessName={business.name} status={data.status} />

      {!loading && data.plan.id === "free" ? (
        <FreePlanBanner demo={demo} />
      ) : null}

      {loading ? (
        <LoadingSections />
      ) : (
        <>
          {/* Stats */}
          {errored ? (
            <Card title="Overview">
              <SectionError onRetry={() => setRecovered(true)} label="your stats" />
            </Card>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <StatCard
                label="Total scans"
                value={String(scanTotal)}
                delta={{ text: SCAN_RANGE_WINDOW[scanRange], direction: "none" }}
              />
              <StatCard
                label="Feedback intercepted"
                value={String(interceptedTotal)}
                delta={{
                  text: SCAN_RANGE_WINDOW[feedbackRange],
                  direction: "none",
                }}
              />
              <StatCard
                label="Pending feedback"
                value={String(pendingFeedback(data.feedback))}
                week={pendingWeekOverWeek(data.feedback, now)}
              />
            </div>
          )}

          {/* Period charts (empty -> share-QR placeholder; error -> retry) */}
          {errored ? (
            <div className="grid gap-3 lg:grid-cols-2">
              <Card title="Scans">
                <SectionError
                  onRetry={() => setRecovered(true)}
                  label="your scan activity"
                />
              </Card>
              <Card title="Feedback intercepted">
                <SectionError
                  onRetry={() => setRecovered(true)}
                  label="your intercepted feedback"
                />
              </Card>
            </div>
          ) : isEmpty ? (
            <ShareQrPlaceholder />
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              <ActivityChart
                scans={data.scans}
                now={now}
                color={theme.primary}
                range={scanRange}
                onRangeChange={setScanRange}
              />
              <ActivityChart
                metric="intercepted"
                feedback={data.feedback}
                now={now}
                color={theme.primary}
                range={feedbackRange}
                onRangeChange={setFeedbackRange}
              />
            </div>
          )}

          {/* Manager inbox + current plan */}
          <div className="grid gap-3 lg:grid-cols-3">
            <ManagerInbox
              feedback={data.feedback}
              now={now}
              demo={demo}
              errored={errored}
              onRetry={() => setRecovered(true)}
              className="lg:col-span-2"
            />
            {errored ? (
              <Card title="Plan" className="h-full">
                <SectionError
                  onRetry={() => setRecovered(true)}
                  label="your plan"
                />
              </Card>
            ) : (
              <PlanWidget
                status={data.status}
                plan={data.plan}
                color={theme.primary}
              />
            )}
          </div>

        </>
      )}
    </div>
  );
}
