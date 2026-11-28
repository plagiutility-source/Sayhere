import { SettingsContent } from "@/components/dashboard/settings-content";
import { settingsFromTenant } from "@/lib/supabase/screens";
import { requireTenant } from "@/lib/supabase/tenant";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const tenant = await requireTenant();
  return (
    <SettingsContent
      businessId={tenant.business.id}
      settings={settingsFromTenant(tenant)}
    />
  );
}
