/**
 * Fixed-window rate limiting for the public (unauthenticated) routes.
 *
 * Two backends behind one call:
 *
 *  - **Upstash Redis REST** when `UPSTASH_REDIS_REST_URL` and
 *    `UPSTASH_REDIS_REST_TOKEN` are set. This is the real limiter: the count is
 *    shared by every serverless instance, which is what
 *    security-and-reliability.md section 3 assumes.
 *  - **In-process Map** otherwise. It is per-instance and resets on deploy, so
 *    it only blunts a burst against one instance. It exists so the limits are
 *    still enforced (and testable) before Upstash is provisioned.
 *
 * Callers treat "over the limit" as a normal outcome, never an error: the
 * customer-facing routes fall back to a pre-written template instead of showing
 * a failure (security section 4A).
 */

type LimitOptions = {
  /** Requests allowed per window. */
  limit: number;
  /** Window length in seconds. */
  windowSeconds: number;
};

export type RateLimitResult = {
  ok: boolean;
  remaining: number;
};

const memory = new Map<string, { count: number; resetAt: number }>();

function nowMs(): number {
  return Date.now();
}

/** Keeps the fallback store from growing without bound in a long-lived process. */
function sweep(current: number): void {
  if (memory.size < 5000) return;
  for (const [key, entry] of memory) {
    if (entry.resetAt <= current) memory.delete(key);
  }
}

async function upstashPipeline(
  url: string,
  token: string,
  key: string,
  windowSeconds: number,
): Promise<number | null> {
  try {
    const response = await fetch(`${url.replace(/\/$/, "")}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        ["INCR", key],
        ["EXPIRE", key, String(windowSeconds), "NX"],
      ]),
      cache: "no-store",
    });
    if (!response.ok) return null;

    const payload = (await response.json()) as Array<{ result?: number }>;
    const count = Number(payload?.[0]?.result);
    return Number.isFinite(count) ? count : null;
  } catch {
    // A limiter outage must not take the customer flow down: fall through to
    // the in-memory window rather than failing the request.
    return null;
  }
}

/**
 * Counts one request against `key` and reports whether it is still within
 * `limit` for this window. Never throws.
 */
export async function rateLimit(
  key: string,
  { limit, windowSeconds }: LimitOptions,
): Promise<RateLimitResult> {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (url && token) {
    const count = await upstashPipeline(url, token, key, windowSeconds);
    if (count !== null) {
      return { ok: count <= limit, remaining: Math.max(0, limit - count) };
    }
  }

  const current = nowMs();
  sweep(current);

  const entry = memory.get(key);
  if (!entry || entry.resetAt <= current) {
    memory.set(key, { count: 1, resetAt: current + windowSeconds * 1000 });
    return { ok: limit >= 1, remaining: Math.max(0, limit - 1) };
  }

  entry.count += 1;
  return {
    ok: entry.count <= limit,
    remaining: Math.max(0, limit - entry.count),
  };
}

/**
 * The client address for rate-limit keys and the visitor hash. Netlify sets
 * `x-nf-client-connection-ip`; everything else falls back to the standard
 * proxy headers. Returns `"unknown"` rather than pretending to have an IP.
 */
export function requestIp(headers: Headers): string {
  const candidates = [
    headers.get("x-nf-client-connection-ip"),
    headers.get("x-real-ip"),
    headers.get("cf-connecting-ip"),
    headers.get("x-forwarded-for")?.split(",")[0],
  ];

  for (const value of candidates) {
    const ip = value?.trim();
    if (ip) return ip;
  }
  return "unknown";
}
