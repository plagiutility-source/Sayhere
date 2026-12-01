/**
 * Cloudflare Turnstile verification for the public forms
 * (security-and-reliability.md section 3, TODO from the Stage 1 build).
 *
 * The check is **opt-in by configuration**: with no `TURNSTILE_SECRET_KEY` this
 * returns `true` and no bot check runs, so the flow keeps working before the
 * keys are added. The moment the secret is set every submission must carry a
 * valid token, which is what turns the placeholder into real protection.
 */

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export function isTurnstileConfigured(): boolean {
  return Boolean(process.env.TURNSTILE_SECRET_KEY?.trim());
}

/** `true` when the token is valid, or when Turnstile is not configured at all. */
export async function verifyTurnstile(
  token: string | undefined,
  ip: string,
): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) return true;

  if (!token) return false;

  const body = new URLSearchParams({ secret, response: token });
  if (ip && ip !== "unknown") body.set("remoteip", ip);

  try {
    const response = await fetch(VERIFY_URL, {
      method: "POST",
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return false;

    const payload = (await response.json()) as { success?: boolean };
    return payload?.success === true;
  } catch {
    // Fail closed only because a real secret is configured: a provider outage
    // must not silently disable the bot check.
    return false;
  }
}
