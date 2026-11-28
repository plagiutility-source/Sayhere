import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  CustomerPage,
  type CustomerScreen,
} from "@/components/customer-page/customer-page";
import {
  isOpenNow,
  isValidSlug,
  visibleAnnouncementText,
} from "@/lib/customer-page";
import { businessPresets, type BusinessType } from "@/lib/brand/tokens";
import type { SocialLinks } from "@/lib/mock/customer-page";
import { plans } from "@/lib/mock/plans";
import type { ReviewGenMode } from "@/lib/mock/review";
import type { PublicPagePayload } from "@/lib/supabase/database.types";
import { normalizePageConfig } from "@/lib/supabase/page-config";
import { createClient } from "@/lib/supabase/server";
import { validateGoogleReviewUrl } from "@/lib/validation";

/**
 * The public customer page for one slug. It is rendered from the tenant's own
 * rows through the `get_public_page` guest RPC: the anon role has no table
 * grants, and the RPC only returns what a customer may see (it filters
 * `is_active`, a suspended business and an admin-hidden page).
 *
 * Owner-supplied text is never used in the title/meta (security 4C).
 *
 * Decision (2026-10-01): `robots: noindex` for `/r/[slug]`. These are transient
 * funnel pages with owner-supplied content on our domain and no SEO value.
 */
export const metadata: Metadata = {
  title: "Leave a review",
  robots: { index: false, follow: false },
};

type ReviewRouteProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

/** Dev-only testing hooks (`?mock=`), kept from the stage-1 build. */
function parseMockMode(value: string | string[] | undefined): ReviewGenMode {
  const raw = Array.isArray(value) ? value[0] : value;
  if (raw === "slow" || raw === "ai_fail" || raw === "invalid_url") return raw;
  return "normal";
}

const SCREENS: CustomerScreen[] = [
  "home",
  "review",
  "choice",
  "google",
  "details",
  "feedback",
  "thanks",
  "menu",
  "wifi",
  "hours",
  "pay",
  "loyalty",
];

function parseInitialScreen(
  value: string | string[] | undefined,
): CustomerScreen | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  return SCREENS.find((screen) => screen === raw);
}

export default async function ReviewRoute({
  params,
  searchParams,
}: ReviewRouteProps) {
  const { slug } = await params;
  const query = await searchParams;

  // security-and-reliability.md 4B item 8: validate the exact slug format
  // (^[a-z0-9]{6}$) before looking anything up.
  if (!isValidSlug(slug)) notFound();

  const supabase = await createClient();
  const { data } = await supabase.rpc("get_public_page", { p_slug: slug });
  if (!data) notFound();

  const payload = data as PublicPagePayload;
  const type = payload.business.business_type as BusinessType;
  const preset = businessPresets[type];

  const business = {
    id: `page_${slug}`,
    name: payload.business.name,
    business_type: type,
    tagline: payload.business.tagline,
    logo_url: payload.business.logo_url,
    primary_color: payload.business.primary_color ?? preset.primary,
    secondary_color: payload.business.secondary_color ?? preset.secondary,
    color_source: "preset" as const,
    google_review_url: payload.business.google_review_url ?? "",
    social_links: (payload.business.social_links ?? {}) as SocialLinks,
    plan: payload.business.plan,
    time_zone: payload.business.time_zone,
  };

  const config = normalizePageConfig(payload.page.page_config);
  const now = new Date();

  const announcementText = visibleAnnouncementText(
    config,
    now,
    business.time_zone,
  );

  const openNow = config
    ? isOpenNow(config.buttons.hours.week, now, business.time_zone)
    : false;

  // `?mock=invalid_url` drives the invalid-Google-link branch for testing.
  const reviewUrl =
    parseMockMode(query.mock) === "invalid_url"
      ? "http://not-a-google-link.example/review"
      : business.google_review_url;
  const reviewUrlValid = validateGoogleReviewUrl(reviewUrl) === undefined;

  return (
    <CustomerPage
      slug={slug}
      initialScreen={parseInitialScreen(query.screen)}
      business={business}
      config={config}
      customHidden={payload.page.page_custom_hidden}
      reviewUrl={reviewUrl}
      reviewUrlValid={reviewUrlValid}
      mockMode={parseMockMode(query.mock)}
      announcementText={announcementText}
      openNow={openNow}
      // business-rules.md 11 rule 5: after a downgrade the public page shows
      // only the first N named menu items.
      menuItemLimit={plans[business.plan].page.menu_items}
    />
  );
}
