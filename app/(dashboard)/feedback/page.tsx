import { FeedbackContent } from "@/components/dashboard/feedback-content";
import { getDashboardData, requireTenant } from "@/lib/supabase/tenant";

export default async function FeedbackPage() {
  const tenant = await requireTenant();
  const data = await getDashboardData(tenant);

  return <FeedbackContent data={data} nowIso={new Date().toISOString()} />;
}
