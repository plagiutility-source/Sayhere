import { BillingContent } from "@/components/dashboard/billing-content";
import { getBillingData } from "@/lib/supabase/screens";
import { requireTenant } from "@/lib/supabase/tenant";

export const dynamic = "force-dynamic";

export default async function BillingPage() {
  const tenant = await requireTenant();
  const data = await getBillingData(tenant);

  return <BillingContent data={data} />;
}
