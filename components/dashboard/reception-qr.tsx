"use client";

/**
 * The scannable reception QR for one location — the code a customer scans to
 * open the review/customer page (`/r/<slug>`).
 *
 * The review funnel is the core product: it is on every plan (Free and Starter
 * included) and for every business type. So this QR is NOT behind
 * any other gate: the review funnel is the whole product, so every owner has a
 * code to print.
 *
 * The QR encodes the ABSOLUTE url, and the origin is only known in the browser,
 * so it is read after mount. Server render and the first client render both
 * show the same neutral box (no hydration mismatch), then the real code
 * appears.
 */

import { useEffect, useState } from "react";
import { QrArt } from "./qr-art";

export function ReceptionQr({ slug }: { slug: string }) {
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  if (!origin) {
    return (
      <div className="flex aspect-square w-full items-center justify-center rounded-control border border-dashed border-black/15 bg-surface-muted p-3 text-center">
        <span className="text-[12px] text-ink-muted">Preparing your QR…</span>
      </div>
    );
  }

  const url = `${origin}/r/${slug}`;

  return <QrArt url={url} />;
}
