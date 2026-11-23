"use client";

import { qrDataUrl } from "@/lib/qr";

/**
 * Renders the demo's QR SVG through an `<img>` data URL, so the markup is
 * identical without `dangerouslySetInnerHTML`. Callers pass a full URL once the
 * origin is known.
 */
export function QrArt({ url, className }: { url: string; className?: string }) {
  return (
    <img
      src={qrDataUrl(url)}
      alt="QR code"
      className={className ? `block h-auto w-full ${className}` : "block h-auto w-full"}
    />
  );
}
