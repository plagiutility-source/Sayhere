import type { AuthError } from "@supabase/supabase-js";

import { authMessages } from "@/lib/mock/auth";

import { createClient } from "./client";

/**
 * Browser-side auth calls. Same user-facing messages as the mock module, so
 * credential failures stay indistinguishable and cannot be used to enumerate
 * accounts (security-and-reliability.md 5A item 5).
 */

export type AuthFailure = {
  ok: false;
  message: string;
  /** Set when the account exists but the email is not confirmed yet. */
  code?: "unverified";
};

export type AuthResult = { ok: true } | AuthFailure;

function messageFor(error: AuthError | null): AuthFailure {
  const code = error?.code ?? "";
  const status = error?.status;

  if (status === 429 || code === "over_email_send_rate_limit" || code === "too_many_requests") {
    return { ok: false, message: authMessages.tooManyAttempts };
  }
  if (code === "email_not_confirmed") {
    return { ok: false, message: authMessages.notVerified, code: "unverified" };
  }
  if (code === "invalid_credentials" || code === "invalid_grant") {
    return { ok: false, message: authMessages.wrongCredentials };
  }
  return { ok: false, message: authMessages.generic };
}

export async function signIn(email: string, password: string): Promise<AuthResult> {
  const supabase = createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  return error ? messageFor(error) : { ok: true };
}

export type SignUpResult =
  | { ok: true; needsVerification: boolean }
  | AuthFailure;

export async function signUp(email: string, password: string): Promise<SignUpResult> {
  const supabase = createClient();
  const { data, error } = await supabase.auth.signUp({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error) return messageFor(error);
  // With "Confirm email" on, Supabase returns a user but no session.
  return { ok: true, needsVerification: !data.session };
}

/** Always resolves the same way, whether or not the address is registered. */
export async function requestPasswordReset(email: string): Promise<void> {
  const supabase = createClient();
  // Through /auth/callback so the one-time code is exchanged for a recovery
  // session server-side, then on to the page that sets the new password.
  await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
    redirectTo: `${window.location.origin}/auth/callback?next=/reset-password`,
  });
}

export async function resendVerification(email: string): Promise<void> {
  const supabase = createClient();
  await supabase.auth.resend({ type: "signup", email: email.trim().toLowerCase() });
}

/** True once the session exists (i.e. the user opened the emailed link). */
export async function hasVerifiedSession(): Promise<boolean> {
  const supabase = createClient();
  const { data, error } = await supabase.auth.getUser();
  return !error && Boolean(data.user);
}

export async function signOut(): Promise<void> {
  const supabase = createClient();
  await supabase.auth.signOut();
}
