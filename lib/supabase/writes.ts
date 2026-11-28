"use client";

/**
 * Authenticated writes from the browser. Every call runs through RLS as the
 * signed-in user: the policies decide what may change, so nothing here is an
 * authorization boundary of its own. Plan, status, limits and the category stay
 * server-owned (column-level grants), so a rejected write surfaces as an error
 * instead of silently succeeding.
 */

import type { BusinessType } from "@/lib/brand/tokens";
import type { ColorSource } from "@/lib/brand/theme";
import type { PageConfig, SocialLinks } from "@/lib/mock/customer-page";

import { createClient } from "./client";
import type { Database, Json } from "./database.types";

export type BusinessSettingsPatch = {
  name?: string;
  tagline?: string | null;
  time_zone?: string;
  business_type?: BusinessType;
  logo_url?: string | null;
  primary_color?: string;
  secondary_color?: string;
  color_source?: ColorSource;
  google_review_url?: string | null;
};

export type WriteResult = { ok: true } | { ok: false; message: string };

function describe(error: { message: string; code?: string }): string {
  if (error.message.includes("category_locked")) {
    return "Your business category is locked and cannot be changed.";
  }
  if (error.message.includes("location_limit_reached")) {
    return "Your plan's location limit has been reached.";
  }
  if (error.code === "42501" || error.message.includes("row-level security")) {
    return "Your role cannot change this.";
  }
  return error.message;
}

export async function saveBusinessSettings(
  businessId: string,
  patch: BusinessSettingsPatch,
): Promise<WriteResult> {
  const supabase = createClient();
  const { error } = await supabase
    .from("businesses")
    .update(patch as Database["public"]["Tables"]["businesses"]["Update"])
    .eq("id", businessId);

  return error ? { ok: false, message: describe(error) } : { ok: true };
}

/** Updates a location's review link in place; the slug (and QR) never change. */
export async function saveLocationReviewLink(
  pageId: string,
  googleReviewUrl: string,
): Promise<WriteResult> {
  const supabase = createClient();
  const { error } = await supabase
    .from("review_pages")
    .update({ google_review_url: googleReviewUrl })
    .eq("id", pageId);

  return error ? { ok: false, message: describe(error) } : { ok: true };
}

/**
 * Saves one location's customer-page content. The version is bumped only by
 * this write, so a later feature can detect stale drafts.
 */
export async function saveCustomerPage(
  pageId: string,
  pageConfig: PageConfig,
  currentVersion: number,
): Promise<WriteResult> {
  const supabase = createClient();
  const { error } = await supabase
    .from("review_pages")
    .update({
      page_config: pageConfig as unknown as Json,
      page_config_version: currentVersion + 1,
      page_updated_at: new Date().toISOString(),
    })
    .eq("id", pageId);

  return error ? { ok: false, message: describe(error) } : { ok: true };
}

/** Social icons are business-wide, so they live on the `businesses` row. */
export async function saveBusinessSocialLinks(
  businessId: string,
  socialLinks: SocialLinks,
): Promise<WriteResult> {
  const supabase = createClient();
  const { error } = await supabase
    .from("businesses")
    .update({ social_links: socialLinks as unknown as Json })
    .eq("id", businessId);

  return error ? { ok: false, message: describe(error) } : { ok: true };
}

const SLUG_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

/** A fresh `^[a-z0-9]{6}$` slug; the unique index settles collisions. */
function randomSlug(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let slug = "";
  for (const byte of bytes) {
    slug += SLUG_ALPHABET[byte % SLUG_ALPHABET.length];
  }
  return slug;
}

export type CreatedLocation = {
  id: string;
  business_id: string;
  slug: string;
  location_name: string | null;
  google_review_url: string | null;
  is_active: boolean;
  created_at: string;
};

export type CreateLocationResult =
  | { ok: true; location: CreatedLocation }
  | { ok: false; code: "location_limit_reached" | "error"; message: string };

/**
 * Inserts a new location with its own permanent slug. The DB trigger enforces
 * the plan's location limit, so a limit reached comes back as an error code and
 * no row is written.
 */
export async function createLocation(
  businessId: string,
  input: { location_name: string; google_review_url: string },
): Promise<CreateLocationResult> {
  const supabase = createClient();

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const { data, error } = await supabase
      .from("review_pages")
      .insert({
        business_id: businessId,
        slug: randomSlug(),
        location_name: input.location_name,
        google_review_url: input.google_review_url,
        is_active: true,
      })
      .select(
        "id, business_id, slug, location_name, google_review_url, is_active, created_at",
      )
      .single();

    if (!error && data) return { ok: true, location: data };

    // A slug collision is retried with a new slug; nothing else is.
    if (error?.code === "23505") continue;

    const message = error ? describe(error) : "Could not add the location.";
    return {
      ok: false,
      code: error?.message.includes("location_limit_reached")
        ? "location_limit_reached"
        : "error",
      message,
    };
  }

  return {
    ok: false,
    code: "error",
    message: "Could not create a unique link. Try again.",
  };
}
