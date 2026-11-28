"use client";

/**
 * Guest Wi-Fi screen (PRD 5.5.7, customer-page-ui-spec.md 1.4).
 *
 * Shows the network name and password to anyone who opens the page — the
 * editor warns the owner before they turn this on. "Copy password" is the
 * quiet fallback for desktop and in-app browsers that will not join a network
 * from a link.
 */

import { useState } from "react";
import type { BrandTheme } from "@/lib/brand/theme";
import { clampText } from "@/lib/customer-page";
import type { PageConfig } from "@/lib/mock/customer-page";
import {
  MAX_WIFI_PASSWORD_LENGTH,
  MAX_WIFI_SSID_LENGTH,
} from "@/lib/validation/page-config";
import { BackButton } from "./back-button";
import { CheckIcon, CopyIcon } from "./icons";

export function WifiScreen({
  wifi,
  theme,
  onBack,
}: {
  wifi: PageConfig["buttons"]["wifi"];
  theme: BrandTheme;
  onBack: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const ssid = clampText(wifi.ssid, MAX_WIFI_SSID_LENGTH);
  const password = clampText(wifi.password, MAX_WIFI_PASSWORD_LENGTH);

  async function handleCopy() {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(password);
      } else {
        const area = document.createElement("textarea");
        area.value = password;
        area.setAttribute("readonly", "");
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        document.execCommand("copy");
        document.body.removeChild(area);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Leave the password visible; the guest can still read and type it.
    }
  }

  return (
    <div>
      <BackButton
        label="Wi-Fi"
        onBack={onBack}
        color={theme.primary}
        onPrimary={theme.onPrimary}
      />

      <div className="mt-xl rounded-control border border-black/10 bg-white p-md">
        <p className="text-[12px] font-medium uppercase tracking-wide text-ink-muted">
          Network
        </p>
        <p className="mt-xs break-all text-[18px] font-medium text-ink">{ssid}</p>

        {password ? (
          <>
            <p className="mt-lg text-[12px] font-medium uppercase tracking-wide text-ink-muted">
              Password
            </p>
            <p className="mt-xs select-all break-all font-mono text-[18px] text-ink">
              {password}
            </p>
            <button
              type="button"
              onClick={handleCopy}
              className="mt-md inline-flex min-h-[44px] items-center gap-xs rounded-control border border-black/10 bg-white px-md text-[14px] font-medium text-ink hover:bg-black/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
            >
              <span style={{ color: theme.primary }}>
                {copied ? <CheckIcon size={18} /> : <CopyIcon size={18} />}
              </span>
              {copied ? "Password copied" : "Copy password"}
            </button>
          </>
        ) : (
          <p className="mt-lg text-[14px] leading-relaxed text-ink-muted">
            No password — this is an open network.
          </p>
        )}
      </div>

      <p className="mt-md text-center text-[12px] text-ink-muted">
        Please use the network politely and keep it for guests only.
      </p>
    </div>
  );
}
