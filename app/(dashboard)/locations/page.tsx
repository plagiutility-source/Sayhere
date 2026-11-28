import { LocationsContent } from "@/components/dashboard/locations-content";
import { getLocationsData } from "@/lib/supabase/screens";
import { requireTenant } from "@/lib/supabase/tenant";

export const dynamic = "force-dynamic";

export default async function LocationsPage() {
  const tenant = await requireTenant();
  const data = await getLocationsData(tenant);

  return <LocationsContent data={data} />;
}
