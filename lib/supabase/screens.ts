/**
 * Server-side loaders for the remaining authed screens (Settings, Locations).
 * Each one starts from the tenant resolved by `requireTenant()` — never from a
 * client-supplied id — and shapes real rows exactly like the stage-1 mocks so
 * the screens keep their props.
 */

import { businessPresets, type BusinessType } from "@/lib/brand/tokens";
import type { ColorSource } from "@/lib/brand/theme";
import type { BusinessCategory } from "@/lib/category/types";
import type { MockLocation } from "@/lib/mock/locations";
import { plans, type Plan, type PlanId } from "@/lib/mock/plans";
import type { MockSettings } from "@/lib/mock/settings";

import type { BusinessRow } from "./database.types";
import { createClient } from "./server";
import { planIdFor, type Tenant } from "./tenant";

function colorOrPreset(
  type: BusinessType,
  value: string | null,
  key: "primary" | "secondary",
): string {
  return value ?? businessPresets[type][key];
}

/** The `/settings` view of the business row, shaped like the stage-1 mock. */
export function settingsFromTenant(tenant: Tenant): MockSettings {
  const business = tenant.business;
  const type = business.business_type as BusinessType;

  return {
    slug: tenant.page?.slug ?? "",
    name: business.name,
    business_type: type,
    tagline: business.tagline ?? "",
    logo_url: business.logo_url,
    primary_color: colorOrPreset(type, business.primary_color, "primary"),
    secondary_color: colorOrPreset(type, business.secondary_color, "secondary"),
    color_source: business.color_source as ColorSource,
    google_review_url: business.google_review_url ?? "",
    time_zone: business.time_zone,
    business_category: business.business_category as BusinessCategory,
    category_confirm_text: business.category_confirm_text,
    category_confirmed_at: business.category_confirmed_at,
    onboarding_proof: business.onboarding_proof
      ? JSON.stringify(business.onboarding_proof)
      : null,
    verification_status: business.verification_status,
    owner_email: tenant.email ?? "",
  };
}

/** The business fields the Locations screen and its QR dialog render. */
export type LocationsBusiness = {
  id: string;
  name: string;
  tagline: string;
  business_type: BusinessType;
  logo_url: string | null;
  primary_color: string;
  secondary_color: string;
  color_source: ColorSource;
  google_review_url: string;
  business_category: BusinessCategory;
};

export type LocationsData = {
  business: LocationsBusiness;
  locations: MockLocation[];
  plan: Plan;
};

export function businessForScreen(business: BusinessRow): LocationsBusiness {
  const type = business.business_type as BusinessType;
  return {
    id: business.id,
    name: business.name,
    tagline: business.tagline ?? "",
    business_type: type,
    logo_url: business.logo_url,
    primary_color: colorOrPreset(type, business.primary_color, "primary"),
    secondary_color: colorOrPreset(type, business.secondary_color, "secondary"),
    color_source: business.color_source as ColorSource,
    google_review_url: business.google_review_url ?? "",
    business_category: business.business_category as BusinessCategory,
  };
}

/**
 * Every review page (location) of the tenant with this cycle's scan count.
 * Counts are derived from `scan_events`, never stored on the page row.
 */
export async function getLocationsData(tenant: Tenant): Promise<LocationsData> {
  const supabase = await createClient();
  const businessId = tenant.business.id;
  const since =
    tenant.business.scan_reset_at ??
    new Date(Date.now() - 35 * 86_400_000).toISOString();

  const [{ data: pages }, { data: scans }] = await Promise.all([
    supabase
      .from("review_pages")
      .select(
        "id, business_id, slug, location_name, google_review_url, is_active, created_at",
      )
      .eq("business_id", businessId)
      .order("created_at", { ascending: true }),
    supabase
      .from("scan_events")
      .select("review_page_id")
      .eq("business_id", businessId)
      .gte("created_at", since),
  ]);

  const scanCounts = new Map<string, number>();
  for (const row of scans ?? []) {
    if (!row.review_page_id) continue;
    scanCounts.set(
      row.review_page_id,
      (scanCounts.get(row.review_page_id) ?? 0) + 1,
    );
  }

  const locations: MockLocation[] = (pages ?? []).map((page) => ({
    id: page.id,
    business_id: page.business_id,
    slug: page.slug,
    location_name: page.location_name ?? tenant.business.name,
    google_review_url: page.google_review_url,
    is_active: page.is_active ? 1 : 0,
    created_at: page.created_at,
    scans_used: scanCounts.get(page.id) ?? 0,
  }));

  return {
    business: businessForScreen(tenant.business),
    locations,
    plan: plans[planIdFor(tenant.business) as PlanId],
  };
}
