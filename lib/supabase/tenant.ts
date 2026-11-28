import { redirect } from "next/navigation";

import type { BusinessType } from "@/lib/brand/tokens";
import type { ColorSource } from "@/lib/brand/theme";
import {
  type DashboardMock,
  type MockFeedback,
  type MockScanEvent,
} from "@/lib/mock/dashboard";
import { plans, type PlanId } from "@/lib/mock/plans";

import type { BusinessRow, ReviewPageRow } from "./database.types";
import { createClient } from "./server";

/**
 * Server-side tenant access. The business is always resolved from the signed-in
 * user's membership row; a business id is never taken from the client.
 */

export type TenantRole = "owner" | "admin" | "member";

export type Tenant = {
  userId: string;
  email: string | null;
  role: TenantRole;
  business: BusinessRow;
  page: ReviewPageRow | null;
};

export function planIdFor(business: Pick<BusinessRow, "plan">): PlanId {
  return business.plan === "starter" ? "starter" : "free";
}

async function loadTenant(): Promise<Tenant | null> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: membership } = await supabase
    .from("memberships")
    .select("business_id, role")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (!membership) return null;

  const [{ data: business }, { data: page }] = await Promise.all([
    supabase.from("businesses").select("*").eq("id", membership.business_id).maybeSingle(),
    supabase
      .from("review_pages")
      .select("*")
      .eq("business_id", membership.business_id)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle(),
  ]);

  if (!business) return null;

  return {
    userId: user.id,
    email: user.email ?? null,
    role: membership.role as TenantRole,
    business: business as BusinessRow,
    page: (page as ReviewPageRow | null) ?? null,
  };
}

/** Signed-in user with a business, or `null`. */
export async function getTenant(): Promise<Tenant | null> {
  return loadTenant();
}

/**
 * For dashboard pages: sends signed-out users to /login and signed-in users
 * without a business to /onboarding.
 */
export async function requireTenant(): Promise<Tenant> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const tenant = await loadTenant();
  if (!tenant) redirect("/onboarding");

  return tenant;
}

/**
 * Real rows shaped exactly like the dashboard mock, so the screens keep their
 * props and only the data source changes.
 */
export async function getDashboardData(tenant: Tenant): Promise<DashboardMock> {
  const supabase = await createClient();
  const businessId = tenant.business.id;
  const since = new Date(Date.now() - 35 * 86_400_000).toISOString();

  const [{ data: scanRows }, { data: feedbackRows }] = await Promise.all([
    supabase
      .from("scan_events")
      .select("id, business_id, review_page_id, source, created_at")
      .eq("business_id", businessId)
      .gte("created_at", since)
      .order("created_at", { ascending: true }),
    supabase
      .from("feedback")
      .select(
        "id, business_id, review_page_id, sentiment, message, customer_email, google_review_left, owner_replied, created_at",
      )
      .eq("business_id", businessId)
      .order("created_at", { ascending: false })
      .limit(200),
  ]);

  const scans: MockScanEvent[] = (scanRows ?? []).map((row) => ({
    id: row.id,
    business_id: row.business_id,
    review_page_id: row.review_page_id ?? "",
    source: row.source === "qr" ? "qr" : "link",
    created_at: row.created_at,
  }));

  const feedback: MockFeedback[] = (feedbackRows ?? []).map((row) => ({
    id: row.id,
    business_id: row.business_id,
    review_page_id: row.review_page_id ?? "",
    sentiment: row.sentiment === "negative" ? "negative" : "positive",
    message: row.message,
    customer_email: row.customer_email,
    google_review_left: row.google_review_left ? 1 : 0,
    owner_replied: row.owner_replied ? 1 : 0,
    created_at: row.created_at,
  }));

  const planId = planIdFor(tenant.business);
  const plan = plans[planId];

  return {
    scenario: "normal",
    business: {
      id: tenant.business.id,
      name: tenant.business.name,
      business_type: tenant.business.business_type as BusinessType,
      tagline: tenant.business.tagline ?? "",
      logo_url: tenant.business.logo_url,
      primary_color: tenant.business.primary_color ?? "#0E7C6B",
      secondary_color: tenant.business.secondary_color ?? "#E8F5F2",
      color_source: tenant.business.color_source as ColorSource,
      slug: tenant.page?.slug ?? "",
      owner_email: tenant.email ?? "",
    },
    status: {
      plan: planId,
      scans_used: tenant.business.scans_used,
      scan_limit: plan.monthly_scans,
      locations_used: tenant.page ? 1 : 0,
      location_limit: tenant.business.location_limit,
      scan_reset_at: tenant.business.scan_reset_at ?? "",
    },
    plan,
    scans,
    feedback,
    loading: false,
    error: false,
  };
}
