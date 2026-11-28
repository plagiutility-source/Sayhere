import { DashboardContent } from "@/components/dashboard/dashboard-content";
import { resolveDemoScenario } from "@/lib/mock/demo";
import { getDashboardData, requireTenant } from "@/lib/supabase/tenant";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const demo = resolveDemoScenario(params.demo);
  const tenant = await requireTenant();
  const data = await getDashboardData(tenant);

  return (
    <DashboardContent
      data={data}
      nowIso={new Date().toISOString()}
      demo={demo}
    />
  );
}
