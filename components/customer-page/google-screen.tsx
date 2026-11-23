"use client";

/**
 * Google options (owner request, 2026-10-14). The plain "post a review on
 * Google" button is ALWAYS visible — the questions are an extra offer, never a
 * gate. An invalid Google link is hidden with the neutral message, the same
 * rule the review screen uses (security-and-reliability.md).
 */

import type { BrandTheme } from "@/lib/brand/theme";
import type { ReviewDestination } from "@/lib/mock/customer-page";
import { reviewSiteLabel } from "@/lib/validation/page-config";
import { BackButton } from "./back-button";
import { ListIcon, StarIcon } from "./icons";

export function GoogleScreen({
  theme,
  reviewUrl,
  reviewUrlValid,
  destinations,
  onWriteForMe,
  onBack,
}: {
  theme: BrandTheme;
  reviewUrl: string;
  reviewUrlValid: boolean;
  /** Extra review sites (already filtered to on AND valid). */
  destinations: ReviewDestination[];
  onWriteForMe: () => void;
  onBack: () => void;
}) {
  return (
    <div>
      <BackButton
        label={destinations.length > 0 ? "Leave a review" : "Google review"}
        onBack={onBack}
        color={theme.primary}
        onPrimary={theme.onPrimary}
      />

      <p className="mt-lg text-center text-[15px] text-ink-muted">
        {destinations.length > 0
          ? "Pick where you would like to leave your review."
          : "Two ways to do it — pick whichever feels easier."}
      </p>

      <div className="mt-xl grid gap-md">
        {reviewUrlValid ? (
          <>
            <a
              href={reviewUrl}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="inline-flex min-h-[56px] w-full items-center justify-center gap-sm rounded-control bg-[var(--cp-primary)] px-lg text-[17px] font-medium text-[var(--cp-on-primary)] transition-[filter] hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
            >
              <StarIcon size={22} />
              Post a review on Google
            </a>
            <p className="text-center text-[12px] text-ink-muted">
              Opens Google — write whatever feels right.
            </p>
          </>
        ) : (
          <p
            role="status"
            className="rounded-control border border-black/10 bg-surface-muted px-md py-sm text-center text-[13px] text-ink-muted"
          >
            The Google link isn&apos;t available right now. You can still tell
            the owner below — that reaches a real person.
          </p>
        )}

        {destinations.length > 0 ? (
          <section className="rounded-card border border-black/10 bg-white p-lg text-left shadow-soft">
            <h2 className="text-[15px] font-medium">Also review us on</h2>
            <p className="mt-sm text-[13px] text-ink-muted">
              Opens the site — add your review there.
            </p>
            <ul className="mt-md grid gap-sm">
              {destinations.map((destination) => (
                <li key={`${destination.platform}-${destination.url}`}>
                  <a
                    href={destination.url}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="inline-flex min-h-[48px] w-full items-center justify-between gap-sm rounded-control border border-black/15 bg-white px-md text-[15px] font-medium text-ink transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
                  >
                    <span>{reviewSiteLabel(destination)}</span>
                    <span className="text-[12px] font-normal text-ink-muted">
                      Open
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className="rounded-card border border-black/10 bg-white p-lg text-left shadow-soft">
          <h2 className="flex items-center gap-sm text-[17px] font-medium">
            <span style={{ color: theme.primary }}>
              <ListIcon size={22} />
            </span>
            Want us to write it for you?
          </h2>
          <p className="mt-sm text-[13px] leading-relaxed text-ink-muted">
            {destinations.length > 0
              ? "Answer a few quick questions and we'll write a review you can copy and paste on the site you choose."
              : "Answer a few quick questions and we'll write a review you can copy and paste on Google."}
          </p>
          <button
            type="button"
            onClick={onWriteForMe}
            className="mt-md inline-flex h-11 w-full items-center justify-center rounded-control border border-[var(--cp-primary)] px-lg text-[15px] font-medium text-[var(--cp-primary)] transition-colors hover:bg-black/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
          >
            Write it for me
          </button>
        </section>

        {reviewUrlValid ? (
          <p className="text-center text-[12px] text-ink-muted">
            The Google button above always works — the questions are optional.
          </p>
        ) : null}
      </div>
    </div>
  );
}
