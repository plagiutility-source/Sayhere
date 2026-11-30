"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { AuthCard } from "@/components/auth-card";
import { Button, ButtonLink } from "@/components/button";
import { FormMessage } from "@/components/form-message";
import { PasswordInput } from "@/components/password-input";
import { Spinner } from "@/components/spinner";
import { createClient } from "@/lib/supabase/client";
import { checkPasswordBreached } from "@/lib/supabase/password-check";
import {
  MIN_PASSWORD_LENGTH,
  PASSWORD_BREACHED_MESSAGE,
  PASSWORD_LENGTH_MESSAGE,
} from "@/lib/validation";

/**
 * Landing page for the link in the password-reset email.
 *
 * `requestPasswordReset` sends the email through `/auth/callback?next=/reset-password`,
 * so by the time this page renders the one-time code has already been exchanged
 * for a recovery session. Without that session the link is expired, already
 * used, or opened in a different browser — say so instead of showing a form
 * that would fail (security-and-reliability.md section 1: never claim an
 * action succeeded without evidence).
 */

const linkClass =
  "rounded-control font-medium text-brand-blue hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue";

type LinkState = "checking" | "ready" | "expired";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [linkState, setLinkState] = useState<LinkState>("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [passwordError, setPasswordError] = useState<string>();
  const [confirmError, setConfirmError] = useState<string>();
  const [formError, setFormError] = useState<string>();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    createClient()
      .auth.getUser()
      .then(({ data, error }) => {
        if (!active) return;
        setLinkState(!error && data.user ? "ready" : "expired");
      })
      .catch(() => {
        if (active) setLinkState("expired");
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(undefined);

    let valid = true;
    if (password.length < MIN_PASSWORD_LENGTH) {
      setPasswordError(PASSWORD_LENGTH_MESSAGE);
      valid = false;
    } else {
      setPasswordError(undefined);
    }
    if (confirm !== password) {
      setConfirmError("The two passwords do not match.");
      valid = false;
    } else {
      setConfirmError(undefined);
    }
    if (!valid) return;

    setSaving(true);
    // Same HaveIBeenPwned check as signup and Settings (the Supabase toggle is
    // Pro-only, so the screen lives in the app).
    if ((await checkPasswordBreached(password)) === "breached") {
      setSaving(false);
      setPasswordError(PASSWORD_BREACHED_MESSAGE);
      return;
    }

    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      setSaving(false);
      setFormError(error.message);
      return;
    }
    // A credential change revokes other sessions (security-and-reliability.md
    // section 1); this one stays signed in so the dashboard opens directly.
    await supabase.auth.signOut({ scope: "others" });
    router.replace("/dashboard");
  }

  if (linkState === "checking") {
    return (
      <AuthCard title="Reset your password" description="Checking your reset link…">
        <p className="flex items-center gap-sm text-[13px] text-ink-muted">
          <Spinner /> One moment.
        </p>
      </AuthCard>
    );
  }

  if (linkState === "expired") {
    return (
      <AuthCard
        title="Reset link expired"
        description="Reset links work once and expire quickly."
      >
        <div className="grid gap-lg">
          <FormMessage variant="info">
            This link has expired, was already used, or was opened in a different
            browser. Request a fresh one and open it in this browser.
          </FormMessage>
          <ButtonLink href="/forgot-password" size="lg" className="w-full">
            Send a new reset link
          </ButtonLink>
        </div>
        <p className="mt-2xl text-center text-[13px] text-ink-muted">
          <Link href="/login" className={linkClass}>
            Back to sign in
          </Link>
        </p>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Choose a new password"
      description="Pick a password you have not used anywhere else."
    >
      <form className="grid gap-lg" onSubmit={handleSubmit} noValidate>
        {formError ? <FormMessage>{formError}</FormMessage> : null}

        <PasswordInput
          label="New password"
          name="password"
          autoComplete="new-password"
          maxLength={128}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={passwordError}
          hint={PASSWORD_LENGTH_MESSAGE}
        />

        <PasswordInput
          label="Confirm new password"
          name="confirm"
          autoComplete="new-password"
          maxLength={128}
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
          error={confirmError}
        />

        <Button
          type="submit"
          size="lg"
          className="w-full"
          disabled={saving}
          aria-busy={saving}
        >
          {saving ? (
            <>
              <Spinner />
              Saving…
            </>
          ) : (
            "Set new password"
          )}
        </Button>
      </form>

      <p className="mt-2xl text-center text-[13px] text-ink-muted">
        <Link href="/login" className={linkClass}>
          Back to sign in
        </Link>
      </p>
    </AuthCard>
  );
}
