"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Cloudflare Turnstile widget for the public forms.
 *
 * Rendered only when `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is set, so the flow keeps
 * working (and looks exactly as it does today) until the keys are added. The
 * `script-src`/`frame-src` CSP entries in `next.config.ts` already allow
 * challenges.cloudflare.com.
 *
 * The token is single-use and expires; `expired-callback` clears it. When the
 * widget cannot load, `onToken("")` fires so the request still goes out and the
 * server decides — the customer is never stuck on a blank button.
 */

type TurnstileApi = {
  render: (
    container: HTMLElement,
    options: Record<string, unknown>,
  ) => string;
  remove: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
const SCRIPT_SRC =
  "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

export function TurnstileWidget({
  onToken,
  action,
}: {
  onToken: (token: string) => void;
  action?: string;
}) {
  const container = useRef<HTMLDivElement | null>(null);
  const latestOnToken = useRef(onToken);
  latestOnToken.current = onToken;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!SITE_KEY) return;

    let widgetId: string | undefined;
    let cancelled = false;

    function render() {
      if (cancelled || !container.current || !window.turnstile) return;
      widgetId = window.turnstile.render(container.current, {
        sitekey: SITE_KEY,
        action,
        callback: (token: string) => latestOnToken.current(token),
        "expired-callback": () => latestOnToken.current(""),
        "error-callback": () => {
          latestOnToken.current("");
          setFailed(true);
        },
      });
    }

    const existing = document.querySelector<HTMLScriptElement>(
      "script[data-turnstile]",
    );
    if (window.turnstile) {
      render();
    } else if (existing) {
      existing.addEventListener("load", render);
    } else {
      const script = document.createElement("script");
      script.src = SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      script.dataset.turnstile = "1";
      script.addEventListener("load", render);
      document.head.appendChild(script);
    }

    return () => {
      cancelled = true;
      existing?.removeEventListener("load", render);
      if (widgetId && window.turnstile) window.turnstile.remove(widgetId);
    };
  }, [action]);

  // Not configured: render nothing at all rather than a placeholder box.
  if (!SITE_KEY) return null;

  if (failed) {
    return (
      <p className="mt-sm text-center text-[12px] text-ink-muted">
        The bot check could not load. You can still continue.
      </p>
    );
  }

  return (
    <div className="mt-sm flex justify-center">
      <div ref={container} />
    </div>
  );
}
