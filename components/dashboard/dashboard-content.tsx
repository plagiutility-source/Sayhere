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
import { getDashboardMock, MOCK_NOW } from "@/lib/mock/dashboard";
import { withDemo, type DemoScenario } from "@/lib/mock/demo";
import { useMockBusiness } from "@/lib/use-business";
import { AutoReplyCard } from "./auto-reply";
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
function DashboardHeader({ businessName }: { businessName: string }) {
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
            title="Your plan includes 1 location"
            className="inline-flex h-10 items-center gap-2 rounded-control bg-brand-blue px-3 text-[13px] font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            <PlusIcon size={16} />
            Add location
          </button>
        </div>
        {/* Add location is disabled because every mock plan allows 1 location. */}
        <p className="text-[12px] text-ink-muted">
          Your plan includes 1 location.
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
          Upgrade to Starter for more monthly scans, menu items and AI dish
          photos.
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

export function DashboardContent({ demo }: { demo: DemoScenario }) {
  const mock = useMemo(() => getDashboardMock(demo), [demo]);
  // MOCK ONLY, removed in Stage 4: the shared profile (localStorage) on top of
  // the scenario mock; `long-name` keeps its own base.
  const business = useMockBusiness(mock.business, demo !== "long-name");
  const theme = useMemo(() => getBrandTheme(business), [business]);
  const now = MOCK_NOW;

  // Error state: Retry re-renders the normal mock data (no refetch).
  const [recovered, setRecovered] = useState(false);
  // Each metric's stat card and chart share one period.
  const [scanRange, setScanRange] = useState<ScanRange>("daily");
  const [feedbackRange, setFeedbackRange] = useState<ScanRange>("daily");
  const loading = mock.loading;
  const errored = mock.error && !recovered;
  const isEmpty = demo === "empty";

  const scanTotal = useMemo(
    () => scanTotalForRange(mock.scans, now, scanRange),
    [mock.scans, now, scanRange],
  );
  const interceptedTotal = useMemo(
    () => interceptedTotalForRange(mock.feedback, now, feedbackRange),
    [mock.feedback, now, feedbackRange],
  );

  return (
    <div className="flex flex-col gap-6">
      <DashboardHeader businessName={business.name} />

      {!loading && mock.plan.id === "free" ? (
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
                value={String(pendingFeedback(mock.feedback))}
                week={pendingWeekOverWeek(mock.feedback, now)}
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
                scans={mock.scans}
                now={now}
                color={theme.primary}
                range={scanRange}
                onRangeChange={setScanRange}
              />
              <ActivityChart
                metric="intercepted"
                feedback={mock.feedback}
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
              feedback={mock.feedback}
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
                status={mock.status}
                plan={mock.plan}
                color={theme.primary}
              />
            )}
          </div>

          {/* Auto-reply entry point (PRD.md 5.4.3). */}
          <AutoReplyCard scenario={demo} plan={mock.plan} />
        </>
      )}
    </div>
  );
}
