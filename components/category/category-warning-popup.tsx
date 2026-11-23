"use client";

import { useEffect, useRef, useState } from "react";
import { CATEGORY_CARDS, CATEGORY_POPUP_COPY } from "@/lib/category/copy";
import { CATEGORY_LABELS, type BusinessCategory } from "@/lib/category/types";
import { lockCategory, type CategoryLock } from "@/lib/mock/category-store";

type CategoryWarningPopupProps = {
  category: BusinessCategory;
  /** Closes the popup and clears the selection (the ONLY way out). */
  onClosed: () => void;
  onLocked: (lock: CategoryLock) => void;
};

/**
 * Confirmation for the category gate.
 *
 * Choosing a category is one click; this dialog only asks the owner to confirm
 * because the category cannot be changed later. There is no typing, paste
 * blocking or countdown.
 */
export function CategoryWarningPopup({
  category,
  onClosed,
  onLocked,
}: CategoryWarningPopupProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);
  const [error, setError] = useState<string>();

  // Focus trap, body scroll lock and focus restoration.
  useEffect(() => {
    previousFocus.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        // Esc must NOT close the popup.
        event.preventDefault();
        return;
      }
      if (event.key !== "Tab") return;
      const panel = panelRef.current;
      if (!panel) return;
      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusable.length === 0) {
        event.preventDefault();
        panel.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === panel)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocus.current?.focus();
    };
  }, []);

  function confirm() {
    // The lock still records the category's display name for the audit trail.
    const lock = lockCategory({
      category,
      typedText: CATEGORY_LABELS[category],
      confirmedAt: new Date(),
    });
    if (!lock) {
      setError(CATEGORY_POPUP_COPY.genericError);
      return;
    }
    onLocked(lock);
  }

  return (
    <div className="fixed inset-0 z-[100] flex items-stretch justify-center bg-black/60 sm:items-center sm:p-lg">
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="category-popup-title"
        aria-describedby="category-popup-sub"
        tabIndex={-1}
        className="h-full w-full overflow-y-auto bg-white p-xl outline-none sm:h-auto sm:max-w-lg sm:rounded-card sm:shadow-soft"
      >
        <div className="flex items-start gap-md">
          <span className="mt-xs text-red-700" aria-hidden="true">
            <svg
              width="28"
              height="28"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 3.5 21.5 20H2.5L12 3.5Z" />
              <path d="M12 9.5v4.5M12 17.2v.2" />
            </svg>
          </span>
          <div>
            <h2
              id="category-popup-title"
              className="font-display text-[22px] font-medium"
            >
              {CATEGORY_POPUP_COPY.headline}
            </h2>
            <p id="category-popup-sub" className="mt-sm text-[13px] leading-relaxed text-ink-muted">
              {CATEGORY_POPUP_COPY.subline}
            </p>
          </div>
        </div>

        <p className="mt-xl font-display text-[26px] font-medium">
          {CATEGORY_LABELS[category]}
        </p>
        <p className="mt-sm text-[13px] leading-relaxed text-ink-muted">
          {CATEGORY_CARDS[category].line}
        </p>
        <p className="mt-md text-[13px] leading-relaxed text-ink-muted">
          You can change the business type inside this category later, but not
          the category itself.
        </p>

        {error ? (
          <p className="mt-md text-[12px] text-red-700">{error}</p>
        ) : null}

        <div className="mt-xl grid gap-sm sm:grid-cols-2">
          <button
            type="button"
            onClick={onClosed}
            className="h-12 rounded-control border border-ink bg-white px-lg text-[14px] font-medium transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2"
          >
            {CATEGORY_POPUP_COPY.back}
          </button>
          <button
            type="button"
            onClick={confirm}
            className="h-12 rounded-control bg-brand-blue px-lg text-[14px] font-medium text-white transition-colors hover:bg-brand-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue focus-visible:ring-offset-2"
          >
            {CATEGORY_POPUP_COPY.confirm}
          </button>
        </div>
      </div>
    </div>
  );
}
