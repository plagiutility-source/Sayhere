/**
 * Which price a visitor sees, decided by the country they browse from.
 *
 * Three billing regions (owner's pricing model):
 *   `in`     India — ₹, the home currency and the only one we can charge today
 *   `us_gb`  United States and United Kingdom — higher USD price
 *   `row`    every other country — lower USD price
 *
 * These are PRICES, not currency conversions: each region's amount is stored on
 * its own (see `lib/mock/plans.ts`) and is never derived from another region
 * with an FX rate.
 *
 * Pure functions only — no `next/headers`, no request access — so client
 * components can import this. The request-side lookup lives in
 * `lib/pricing/request-region.ts`.
 */

export type RegionKey = "in" | "us_gb" | "row";

/** Every region a plan must have a price for. */
export const REGION_KEYS: readonly RegionKey[] = ["in", "us_gb", "row"];

/**
 * Fallback when the country is unknown: no geo header (local dev, a proxy that
 * strips it), `XX`, or Tor (`T1`). India, because INR is the only currency we
 * can charge today — an unknown visitor must never be shown a price we cannot
 * bill.
 */
export const DEFAULT_REGION: RegionKey = "in";

const US_GB_COUNTRIES = new Set(["US", "GB"]);

/**
 * Edge providers' codes for "we could not place this visitor": Cloudflare sends
 * `XX` when the country is unknown and `T1` for Tor; `A1`/`A2` are anonymous
 * proxy and satellite. These are two characters long, so without this set they
 * would look like a real country and land in the cheapest tier.
 */
const UNKNOWN_COUNTRIES = new Set(["XX", "T1", "A1", "A2"]);

/** True for a region key as written in the query-string dev override. */
export function isRegionKey(value: string | null | undefined): value is RegionKey {
  return value === "in" || value === "us_gb" || value === "row";
}

/**
 * ISO 3166-1 alpha-2 country code (what Cloudflare's `cf-ipcountry` and
 * Vercel's `x-vercel-ip-country` carry) to a billing region.
 */
export function regionForCountry(country: string | null | undefined): RegionKey {
  const code = (country ?? "").trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return DEFAULT_REGION;
  if (UNKNOWN_COUNTRIES.has(code)) return DEFAULT_REGION;
  if (code === "IN") return "in";
  if (US_GB_COUNTRIES.has(code)) return "us_gb";
  return "row";
}

/** Human label for the "showing prices for …" line on the pricing page. */
export function regionLabel(region: RegionKey): string {
  switch (region) {
    case "in":
      return "India";
    case "us_gb":
      return "the United States and United Kingdom";
    default:
      return "the rest of the world";
  }
}
