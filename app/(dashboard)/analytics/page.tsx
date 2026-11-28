import { AnalyticsContent } from "@/components/dashboard/analytics-content";
import { getDashboardData, requireTenant } from "@/lib/supabase/tenant";

export default async function AnalyticsPage() {
  const tenant = await requireTenant();
  const data = await getDashboardData(tenant);

  return <AnalyticsContent data={data} nowIso={new Date().toISOString()} />;
}
