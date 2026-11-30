/**
 * Breached-password check against HaveIBeenPwned, using their k-anonymity range
 * API (https://haveibeenpwned.com/API/v3#PwnedPasswords).
 *
 * Supabase's own "prevent use of leaked passwords" toggle is a Pro-plan
 * feature, so this is the compensenting control on the Free plan: the same
 * HaveIBeenPwned data, checked in the browser. Only the first five characters
 * of the SHA-1 hash are sent; the password and the remaining hash stay local.
 *
 * Fails open. If the API is slow or unreachable the password is accepted —
 * a third-party outage must never block signup, and the length rule still
 * applies.
 */

const RANGE_ENDPOINT = "https://api.pwnedpasswords.com/range/";
const TIMEOUT_MS = 4000;

/** `unknown` means the check could not be completed (network, 4xx/5xx, timeout). */
export type BreachCheck = "safe" | "breached" | "unknown";

async function sha1Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

export async function checkPasswordBreached(password: string): Promise<BreachCheck> {
  if (!password) return "safe";

  try {
    const hash = await sha1Hex(password);
    const prefix = hash.slice(0, 5);
    const suffix = hash.slice(5);

    const response = await fetch(`${RANGE_ENDPOINT}${prefix}`, {
      // Pads every response to a constant size and adds zero-count decoys, so
      // the response length does not leak whether the password was found.
      headers: { "Add-Padding": "true" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) return "unknown";

    const body = await response.text();
    for (const line of body.split("\n")) {
      const [candidate, count] = line.trim().split(":");
      if (candidate?.toUpperCase() === suffix && Number(count) > 0) {
        return "breached";
      }
    }
    return "safe";
  } catch {
    return "unknown";
  }
}
