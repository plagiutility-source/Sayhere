import type { BusinessType } from "@/lib/brand/tokens";
import { plans } from "@/lib/mock/plans";
import { planIdFor, requireTenant } from "@/lib/supabase/tenant";

import { DashboardShell } from "@/components/dashboard/shell";

/**
 * Authed dashboard segment. Every route is rendered per request: the signed-in
 * owner's business is loaded server-side from their membership, and RLS scopes
 * every query underneath.
 */
export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Redirects to /login when signed out and to /onboarding when the account
  // has no business yet.
  const tenant = await requireTenant();
  const planId = planIdFor(tenant.business);

  return (
    <DashboardShell
      business={{
        name: tenant.business.name,
        business_type: tenant.business.business_type as BusinessType,
        logo_url: tenant.business.logo_url,
      }}
      planId={planId}
      scansUsed={tenant.business.scans_used}
      scanLimit={plans[planId].monthly_scans}
      scanResetAt={tenant.business.scan_reset_at ?? ""}
      ownerEmail={tenant.email ?? ""}
    >
      {children}
    </DashboardShell>
  );
}
