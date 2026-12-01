/**
 * A stable, non-reversible visitor id for scan dedupe and per-visitor feedback
 * limits (security-and-reliability.md sections 3 and 4): the raw IP is never
 * stored or logged, only `SHA-256(salt + ip)`.
 *
 * Returns `null` when no salt is configured or there is no usable address, and
 * callers then skip the per-visitor check rather than inventing an id.
 */

export async function visitorHash(ip: string): Promise<string | null> {
  const salt = process.env.VISITOR_HASH_SALT?.trim();
  if (!salt || !ip || ip === "unknown") return null;

  const bytes = new TextEncoder().encode(`${salt}:${ip}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);

  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}
