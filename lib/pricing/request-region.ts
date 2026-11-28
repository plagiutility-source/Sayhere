/**
 * Server-only: turn the current request into a billing region.
 *
 * The country comes from the edge that serves the request, never from the
 * browser:
 *   - Cloudflare Workers (our deploy target, see `@opennextjs/cloudflare`) sets
 *     `cf-ipcountry`;
 *   - Vercel sets `x-vercel-ip-country`;
 *   - `x-country-code` is the fallback for a proxy that is configured to pass
 *     one.
 * Both edge providers overwrite any value a browser tries to send for their own
 * header, so a client cannot pick a cheaper region by adding a header.
 *
 * IMPORTANT: this is a display hint, not billing truth. A customer on a VPN can
 * still see another region's price; the payment provider's billing country is
 * what decides the charge, so the region is resolved AGAIN at checkout
 * (security-and-reliability.md 6A).
 *
 * Never import this from a client component: `next/headers` makes the route
 * dynamic.
 */

import { headers } from "next/headers";
import { DEFAULT_REGION, isRegionKey, regionForCountry, type RegionKey } from "./region";

const COUNTRY_HEADERS = ["cf-ipcountry", "x-vercel-ip-country", "x-country-code"] as const;

/**
 * The region for this request.
 *
 * `override` exists only for development and previews, where no geo header is
 * sent: `?country=US` (a country code) or `?country=us_gb` (a region key). It is
 * ignored in production, so it can never be used to pick a price.
 */
export async function resolveRequestRegion(
  override?: string | null,
): Promise<RegionKey> {
  if (process.env.NODE_ENV !== "production" && override) {
    const value = override.trim().toLowerCase();
    if (isRegionKey(value)) return value;
    return regionForCountry(override);
  }

  const requestHeaders = await headers();
  for (const name of COUNTRY_HEADERS) {
    const value = requestHeaders.get(name);
    if (value) return regionForCountry(value);
  }
  return DEFAULT_REGION;
}
