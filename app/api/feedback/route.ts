import { NextResponse, after } from "next/server";

import {
  isValidSlug,
  MAX_FEEDBACK_LENGTH,
  validateFeedback,
} from "@/lib/customer-page";
import { notifyNewFeedback } from "@/lib/email/notify";
import { rateLimit, requestIp } from "@/lib/rate-limit";
import { createGuestClient } from "@/lib/supabase/guest";
import type { RpcResult } from "@/lib/supabase/database.types";
import { verifyTurnstile } from "@/lib/turnstile";
import { visitorHash } from "@/lib/visitor-hash";

/**
 * POST /api/feedback — the private "contact the owner" form.
 *
 * The row is written by the `submit_feedback` guest RPC, which validates the
 * slug, the sentiment, the message length and the email format, and enforces
 * its own 5-per-24-hours limit per visitor hash. The app never inserts into a
 * table directly and never uses `service_role`, so RLS stays the enforcement
 * point (AGENTS.md non-negotiables 1 and 5).
 *
 * Layered abuse control (security section 3): honeypot, Turnstile when
 * configured, then 5 requests/hour/IP/page here, then the RPC's own limit.
 *
 * The customer sees success only when the row exists. A database or provider
 * failure returns the friendly generic message, never a raw error
 * (security section 5A).
 */

const IP_LIMIT = { limit: 5, windowSeconds: 3600 };
const MAX_EMAIL_LENGTH = 254;

type RequestBody = {
  slug?: unknown;
  sentiment?: unknown;
  message?: unknown;
  email?: unknown;
  honeypot?: unknown;
  turnstileToken?: unknown;
};

function fail(code: "rate_limited" | "generic", status: number) {
  return NextResponse.json({ ok: false, code }, { status });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as RequestBody | null;
  if (!body) return fail("generic", 400);

  const slug = typeof body.slug === "string" ? body.slug.trim() : "";
  if (!isValidSlug(slug)) return fail("generic", 400);

  const sentiment = body.sentiment === "positive" ? "positive" : "negative";
  const message = typeof body.message === "string" ? body.message.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim() : "";

  // A filled honeypot means a bot: report success and store nothing.
  if (typeof body.honeypot === "string" && body.honeypot.trim().length > 0) {
    return NextResponse.json({ ok: true });
  }

  const validation = validateFeedback({
    message,
    email: email || undefined,
  });
  if (!validation.ok) return fail("generic", 400);
  if (email && email.length > MAX_EMAIL_LENGTH) return fail("generic", 400);

  const ip = requestIp(request.headers);

  const botCheckPassed = await verifyTurnstile(
    typeof body.turnstileToken === "string" ? body.turnstileToken : undefined,
    ip,
  );
  if (!botCheckPassed) return fail("generic", 400);

  const withinLimit = await rateLimit(`rl:fb:ip:${ip}:${slug}`, IP_LIMIT);
  if (!withinLimit.ok) return fail("rate_limited", 429);

  const supabase = createGuestClient();
  if (!supabase) return fail("generic", 503);

  const hash = await visitorHash(ip);

  const { data, error } = await supabase.rpc("submit_feedback", {
    p_slug: slug,
    p_sentiment: sentiment,
    p_message: message,
    p_customer_email: email || null,
    p_google_review_left: false,
    p_visitor_hash: hash,
  });

  if (error) {
    // Log the code only: never the message body or the customer's email.
    console.error("[feedback] submit_feedback failed", error.code);
    return fail("generic", 503);
  }

  const result = data as RpcResult | null;
  if (!result?.ok) {
    if (result?.reason === "rate_limited") return fail("rate_limited", 429);
    if (result?.reason === "not_found") return fail("generic", 404);
    return fail("generic", 400);
  }

  // Post-response work: the customer is already served, and the notification
  // cannot fail their submission.
  after(async () => {
    await notifyNewFeedback({
      slug,
      sentiment,
      message: message.slice(0, MAX_FEEDBACK_LENGTH),
      email: email || null,
    }).catch(() => false);
  });

  return NextResponse.json({ ok: true });
}
