"use client";

import { useEffect, useState } from "react";
import type { BrandTheme } from "@/lib/brand/theme";
import type { BusinessType } from "@/lib/brand/tokens";
import type { ReviewDestination } from "@/lib/mock/customer-page";
import { reviewSiteLabel } from "@/lib/validation/page-config";
import { Confetti } from "./confetti";
import { CheckIcon, CopyIcon, StarIcon } from "./icons";
import { TurnstileWidget } from "./turnstile-widget";
import {
  fallbackReviewText,
  generateReviewText,
  type GeneratedReview,
  type ReviewAnswers,
  type ReviewGenMode,
} from "@/lib/mock/review";

type ReviewScreenProps = {
  slug: string;
  businessType: BusinessType;
  theme: BrandTheme;
  reviewUrl: string;
  reviewUrlValid: boolean;
  /** Extra review sites (already filtered to on AND valid). */
  destinations: ReviewDestination[];
  mode: ReviewGenMode;
  /** "Write it for me" answers; only these are used in the review text. */
  answers: ReviewAnswers;
  /** Clear path to the thank-you screen after copying or posting. */
  onContinue: () => void;
  onBack: () => void;
};

/**
 * Copies text with the Clipboard API, falling back to select-the-text +
 * `execCommand("copy")` when the API is unavailable. No library.
 */
async function copyToClipboard(value: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // fall through to the selection fallback
  }
  try {
    const area = document.createElement("textarea");
    area.value = value;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "-1000px";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Real generation goes through `POST /api/review-text` (Groq primary, Gemini
 * fallback, pre-written template on every failure). The dev-only `?mock=` modes
 * keep their local behaviour so those UI states stay reachable.
 */
const BOT_CHECK_ENABLED = Boolean(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);

async function requestReviewText(input: {
  slug: string;
  businessType: BusinessType;
  mode: ReviewGenMode;
  answers: ReviewAnswers;
  turnstileToken: string;
}): Promise<GeneratedReview> {
  if (input.mode !== "normal") {
    return generateReviewText(input.slug, {
      businessType: input.businessType,
      mode: input.mode,
      answers: input.answers,
    });
  }

  const response = await fetch("/api/review-text", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      slug: input.slug,
      businessType: input.businessType,
      answers: input.answers,
      turnstileToken: input.turnstileToken,
    }),
  });

  if (!response.ok) throw new Error("review_text_failed");

  const data = (await response.json()) as {
    text?: unknown;
    usedFallback?: unknown;
  };
  if (typeof data?.text !== "string" || !data.text.trim()) {
    throw new Error("review_text_empty");
  }

  return { text: data.text, usedFallback: data.usedFallback === true };
}

export function ReviewScreen({
  slug,
  businessType,
  theme,
  reviewUrl,
  reviewUrlValid,
  destinations,
  mode,
  answers,
  onContinue,
  onBack,
}: ReviewScreenProps) {
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState("");
  const [usedFallback, setUsedFallback] = useState(false);
  const [copied, setCopied] = useState(false);
  const [posted, setPosted] = useState(false);
  // `null` = the widget is still solving; `""` = no bot check needed.
  const [turnstileToken, setTurnstileToken] = useState<string | null>(
    BOT_CHECK_ENABLED ? null : "",
  );

  useEffect(() => {
    // With Turnstile configured, wait for the token: the server rejects a
    // missing one, and the customer would get the template for no reason.
    if (BOT_CHECK_ENABLED && turnstileToken === null) return;

    let active = true;
    setLoading(true);
    setCopied(false);

    requestReviewText({
      slug,
      businessType,
      mode,
      answers,
      turnstileToken: turnstileToken ?? "",
    })
      .then((result) => {
        if (!active) return;
        setText(result.text);
        setUsedFallback(result.usedFallback);
        setLoading(false);
      })
      .catch(() => {
        // No provider available, or the route failed -> pre-written fallback
        // template, with no error shown to the customer (section 8).
        if (!active) return;
        setText(fallbackReviewText(businessType));
        setUsedFallback(true);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug, businessType, mode, answers, turnstileToken]);

  async function handleCopy() {
    const ok = await copyToClipboard(text);
    setCopied(ok);
  }

  return (
    <div>
      <button
        type="button"
        onClick={onBack}
        aria-label="Back"
        className="inline-flex h-11 items-center gap-xs rounded-control px-sm text-[14px] font-medium text-ink-muted hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
      >
        ← Back
      </button>

      <div className="relative mt-lg">
        {!loading && !usedFallback ? <Confetti /> : null}

        <h1
          className="text-center font-display text-[22px] font-medium leading-tight"
          style={{ color: theme.primary }}
        >
          Your review is ready
        </h1>
        <p className="mt-sm text-center text-[14px] text-ink-muted">
          {destinations.length > 0
            ? "Copy it, then paste it on the site you choose."
            : "Copy it, then paste it on Google."}
        </p>

        {/* Cloudflare Turnstile: rendered only when a site key is configured. */}
        <TurnstileWidget onToken={setTurnstileToken} action="review-text" />

        <div
          className="mt-lg rounded-card border border-black/10 bg-white p-lg shadow-soft"
          aria-live="polite"
        >
          {loading ? (
            <Skeleton />
          ) : (
            <div className="flex items-start gap-sm">
              <span style={{ color: theme.starColor }} className="mt-[2px] shrink-0">
                <StarIcon size={20} />
              </span>
              <p
                data-testid="generated-review"
                className="select-text text-[17px] leading-relaxed text-ink"
              >
                {text}
              </p>
            </div>
          )}
        </div>

        {!loading ? (
          <div className="mt-lg grid gap-md">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex min-h-[56px] w-full items-center justify-center gap-sm rounded-control bg-[var(--cp-primary)] px-lg text-[17px] font-medium text-[var(--cp-on-primary)] transition-[filter] hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
            >
              {copied ? <CheckIcon size={22} /> : <CopyIcon size={22} />}
              {copied ? "Copied" : "Copy review"}
            </button>
            <span role="status" aria-live="polite" className="sr-only">
              {copied ? "Review copied to clipboard" : ""}
            </span>

            {reviewUrlValid ? (
              <a
                href={reviewUrl}
                target="_blank"
                rel="noopener noreferrer nofollow"
                onClick={() => setPosted(true)}
                className="inline-flex min-h-[56px] w-full items-center justify-center gap-sm rounded-control border border-[var(--cp-primary)] px-lg text-[17px] font-medium text-[var(--cp-primary)] transition-colors hover:bg-black/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
              >
                Post to Google
              </a>
            ) : (
              <p
                className="rounded-control border border-black/10 bg-surface-muted px-md py-sm text-center text-[13px] text-ink-muted"
                role="status"
              >
                {destinations.length > 0
                  ? "The Google link isn't available right now. Copy your review and paste it on the site you choose."
                  : "The Google link isn't available right now. Copy your review and paste it on Google yourself."}
              </p>
            )}

            {destinations.map((destination) => (
              <a
                key={`${destination.platform}-${destination.url}`}
                href={destination.url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                onClick={() => setPosted(true)}
                className="inline-flex min-h-[48px] w-full items-center justify-between gap-sm rounded-control border border-black/15 bg-white px-md text-[15px] font-medium text-ink transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
              >
                <span>Open {reviewSiteLabel(destination)}</span>
                <span className="text-[12px] font-normal text-ink-muted">
                  Opens the site
                </span>
              </a>
            ))}
          </div>
        ) : null}

        {!loading && (copied || posted) ? (
          <button
            type="button"
            onClick={onContinue}
            className="mt-lg w-full text-center text-[14px] font-medium text-ink-muted underline hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
          >
            Continue
          </button>
        ) : null}
      </div>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="space-y-sm" aria-hidden="true">
      <div className="h-4 w-11/12 animate-pulse rounded bg-black/10" />
      <div className="h-4 w-full animate-pulse rounded bg-black/10" />
      <div className="h-4 w-3/4 animate-pulse rounded bg-black/10" />
    </div>
  );
}
