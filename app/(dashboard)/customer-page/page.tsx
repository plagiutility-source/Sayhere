import { CustomerPageEditor } from "@/components/dashboard/customer-page-editor";
import { getCustomerPageEditorData } from "@/lib/supabase/screens";
import { requireTenant } from "@/lib/supabase/tenant";

export const dynamic = "force-dynamic";

export default async function CustomerPageEditorPage() {
  const tenant = await requireTenant();
  const data = await getCustomerPageEditorData(tenant);

  return <CustomerPageEditor data={data} />;
}
