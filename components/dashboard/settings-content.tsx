"use client";

/**
 * `/settings` (PRD.md 5.4). One page with tabs: 1 Business profile, 2
 * Appearance and 5 Account & security; the Google-connection tab (4) stays
 * hidden in v1.
 *
 * The plumbing owns: the URL-driven tab bar (`?tab=`), the per-tab
 * "Discard changes?" guard (tab changes, in-app links and tab close) and the
 * shared Supabase write path. Each tab owns its own draft, validation and
 * toast; the saved business row is re-read from the server after every save.
 */

import { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { MockSettings } from "@/lib/mock/settings";
import type { BusinessSettingsPatch } from "@/lib/supabase/writes";
import { saveBusinessSettings } from "@/lib/supabase/writes";
import { useDiscardGuard } from "./discard-guard";
import {
  AccountSecurityTab,
  AppearanceTab,
  BusinessProfileTab,
} from "./settings-tabs";

/** PRD 5.4 tab list built in Stage 1 (the Google connection tab is hidden). */
const TABS = [
  { id: "profile", label: "Business profile" },
  { id: "appearance", label: "Appearance" },
  { id: "security", label: "Account & security" },
] as const;

type TabId = (typeof TABS)[number]["id"];

function resolveTab(value: string | null): TabId {
  return TABS.find((tab) => tab.id === value)?.id ?? "profile";
}

export function SettingsContent({
  businessId,
  settings,
}: {
  businessId: string;
  settings: MockSettings;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const active = resolveTab(searchParams.get("tab"));

  const [dirty, setDirty] = useState(false);

  const handleDirtyChange = useCallback((next: boolean) => setDirty(next), []);

  // The one write path for both tabs: RLS decides what may change, and a
  // successful save re-reads the row from the server.
  const handleSave = useCallback(
    async (patch: BusinessSettingsPatch) => {
      const result = await saveBusinessSettings(businessId, patch);
      if (result.ok) {
        setDirty(false);
        router.refresh();
      }
      return result;
    },
    [businessId, router],
  );

  // "Discard changes?" guard (PRD 5.4): tab switches, any in-app link and tab
  // close.
  useDiscardGuard(dirty);

  return (
    <div>
      <header>
        <h1 className="text-[20px] font-medium leading-[1.3] text-ink">Settings</h1>
        <p className="mt-1 text-[13px] text-ink-muted">
          Your business details, your brand colours and your account security.
        </p>
      </header>

      <nav
        aria-label="Settings tabs"
        className="mt-5 flex flex-wrap gap-1 border-b border-black/10"
      >
        {TABS.map((tab) => {
          const isActive = tab.id === active;
          return (
            <Link
              key={tab.id}
              href={`/settings?tab=${tab.id}`}
              aria-current={isActive ? "page" : undefined}
              className={`-mb-px inline-flex h-10 items-center border-b-2 px-3 text-[13px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue ${
                isActive
                  ? "border-brand-blue text-brand-blue"
                  : "border-transparent text-ink-muted hover:text-ink"
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-5">
        {active === "profile" ? (
          <BusinessProfileTab
            settings={settings}
            onDirtyChange={handleDirtyChange}
            onSave={handleSave}
          />
        ) : active === "appearance" ? (
          <AppearanceTab
            settings={settings}
            onDirtyChange={handleDirtyChange}
            onSave={handleSave}
          />
        ) : (
          <AccountSecurityTab
            settings={settings}
            onDirtyChange={handleDirtyChange}
            onSave={handleSave}
          />
        )}
      </div>
    </div>
  );
}
