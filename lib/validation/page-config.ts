/**
 * Customer-page content rules as pure functions — ONE place
 * (security-and-reliability.md 4C, PRD.md 5.5.4/5.5.5/5.5.7/5.5.13,
 * business-rules.md section 11, customer-page-ui-spec.md 2.4).
 *
 * The editor uses these for inline errors and status badges; the public
 * renderer (`lib/customer-page.ts`) uses the same predicates, so "shown only
 * when On AND valid" is one rule. Stage 3 mirrors them as the shared zod
 * schema on the save route. No zod here (loop rule): plain functions only.
 *
 * Owner-supplied strings are never HTML — React escapes them on render; text
 * is additionally stripped of control/zero-width/bidi characters in
 * `lib/customer-page.ts` (`stripUnsafeText`).
 */

import type {
  MenuConfig,
  MenuImage,
  PageConfig,
  ReviewDestination,
  ReviewPlatform,
  SocialKey,
  SocialLinks,
} from "@/lib/mock/customer-page";

/** Custom link buttons per location — hard cap 20 on every plan (4C). */
export const MAX_CUSTOM_LINKS = 20;

/** UPI ID max 50 and payee name max 30 are OWNER DECISIONS (Pay button spec). */
export const MAX_UPI_ID_LENGTH = 50;
export const MAX_PAYEE_NAME_LENGTH = 30;

/** Address max 200 (4C); links max 2048. */
export const MAX_MAPS_ADDRESS_LENGTH = 200;
export const MAX_LINK_LENGTH = 2048;

/** Guest Wi-Fi limits (security-and-reliability.md 4C): SSID 32, password 63. */
export const MAX_WIFI_SSID_LENGTH = 32;
export const MAX_WIFI_PASSWORD_LENGTH = 63;

/** Menu lists max 12 per location (PRD 5.5.6). */
export const MAX_MENU_CATEGORIES = 12;

/** Display name kept for an uploaded whole-menu document. */
export const MAX_MENU_DOCUMENT_NAME_LENGTH = 120;

/**
 * Extra review sites per page, next to Google. A fixed demo cap keeps the
 * customer page short; plans may lower it in Stage 4.
 */
export const MAX_REVIEW_DESTINATIONS = 6;
export const MAX_REVIEW_SITE_LABEL_LENGTH = 40;

/** Platforms the "Add review site" picker offers (Google has its own link). */
export const REVIEW_PLATFORMS: readonly ReviewPlatform[] = [
  "zomato",
  "swiggy",
  "yelp",
  "oyo",
  "airbnb",
  "custom",
];

export const REVIEW_PLATFORM_LABELS: Record<ReviewPlatform, string> = {
  zomato: "Zomato",
  swiggy: "Swiggy",
  yelp: "Yelp",
  oyo: "OYO",
  airbnb: "Airbnb",
  custom: "Other site",
};

/** Host allowlist per platform; `custom` accepts any https host. */
const REVIEW_PLATFORM_HOSTS: Record<Exclude<ReviewPlatform, "custom">, readonly string[]> = {
  zomato: ["zomato.com"],
  swiggy: ["swiggy.com"],
  yelp: ["yelp.com", "yelp.ca", "yelp.co.uk", "yelp.com.au"],
  oyo: ["oyorooms.com", "oyo.com"],
  airbnb: ["airbnb.com", "airbnb.co.in", "airbnb.co.uk", "airbnb.in", "airbnb.com.au"],
};

const REVIEW_HOST_LABEL: Record<ReviewPlatform, string> = {
  zomato: "zomato.com",
  swiggy: "swiggy.com",
  yelp: "yelp.com",
  oyo: "oyorooms.com",
  airbnb: "airbnb.com",
  custom: "",
};

export function isReviewPlatform(value: unknown): value is ReviewPlatform {
  return typeof value === "string" && (REVIEW_PLATFORMS as readonly string[]).includes(value);
}

/** https + the platform's host allowlist (`custom` = any https host). */
export function isValidReviewDestinationUrl(
  platform: ReviewPlatform,
  value: string,
): boolean {
  if (!isValidHttpsUrl(value)) return false;
  if (platform === "custom") return true;
  const host = new URL(value.trim()).hostname.toLowerCase();
  return REVIEW_PLATFORM_HOSTS[platform].some(
    (allowed) => host === allowed || host.endsWith(`.${allowed}`),
  );
}

/** The name shown to customers: the owner's label, else the platform name. */
export function reviewSiteLabel(
  destination: Pick<ReviewDestination, "platform" | "label">,
): string {
  const typed = destination.label.trim();
  if (destination.platform === "custom") return typed;
  return typed || REVIEW_PLATFORM_LABELS[destination.platform];
}

/** Inline error for one review site; `undefined` when it can be shown. */
export function reviewDestinationError(
  destination: ReviewDestination,
): string | undefined {
  const label = destination.label.trim();
  if (label.length > MAX_REVIEW_SITE_LABEL_LENGTH) {
    return `Keep the site name under ${MAX_REVIEW_SITE_LABEL_LENGTH} characters.`;
  }
  if (destination.platform === "custom" && !label) {
    return "Enter the site name.";
  }
  if (!destination.url.trim()) return "Paste the link.";
  if (!isValidReviewDestinationUrl(destination.platform, destination.url)) {
    return destination.platform === "custom"
      ? "Link must start with https://"
      : `Link must be on ${REVIEW_HOST_LABEL[destination.platform]}`;
  }
  return undefined;
}

/** Shown only when on AND valid, the same rule as every other page item. */
export function isReviewDestinationShown(
  destination: ReviewDestination,
): boolean {
  return destination.on && reviewDestinationError(destination) === undefined;
}

/**
 * Menu photo reference. The key is a random id we generate, never a URL, so an
 * owner can never point the page at an outside image (security 4C: no
 * hotlinking). `width`/`height` are the stored pixel size, bounded so a
 * tampered record can never ask the page to reserve an absurd box.
 */
export const MENU_IMAGE_KEY_PATTERN = /^[a-z0-9-]{8,40}$/;
export const MAX_MENU_IMAGE_SIDE = 10_000;

export function isValidMenuImage(value: unknown): value is MenuImage {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const image = value as Record<string, unknown>;
  const side = (input: unknown): boolean =>
    typeof input === "number" &&
    Number.isInteger(input) &&
    input > 0 &&
    input <= MAX_MENU_IMAGE_SIDE;
  return (
    typeof image.key === "string" &&
    MENU_IMAGE_KEY_PATTERN.test(image.key) &&
    side(image.width) &&
    side(image.height)
  );
}

/**
 * Menu item ids for ordering (master 4.5). Optional on old saved configs; when
 * present, the format is fixed so a guest can never invent an id.
 */
export const MENU_ITEM_ID_PATTERN = /^itm_[a-z0-9]{16}$/;

export function isValidMenuItemId(value: unknown): value is string {
  return typeof value === "string" && MENU_ITEM_ID_PATTERN.test(value);
}

/** Weekly hours note max 100 (PRD 5.5.7). */
export const MAX_HOURS_NOTE_LENGTH = 100;

// ---------------------------------------------------------------------------
// Primitives (kept here so the editor and the renderer share exactly one copy;
// lib/customer-page.ts re-exports them for existing callers).
// ---------------------------------------------------------------------------

function isBlockedHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost")) return true;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return true; // raw IPv4
  if (host.includes(":")) return true; // raw IPv6
  return false;
}

/** `https://` only, ≤ 2048 chars, no credentials, no localhost/private/raw IP. */
export function isValidHttpsUrl(
  value: string,
  max = MAX_LINK_LENGTH,
): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > max) return false;
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  if (url.username || url.password) return false;
  if (isBlockedHost(url.hostname)) return false;
  return true;
}

const SOCIAL_HOSTS: Record<SocialKey, readonly string[]> = {
  instagram: ["instagram.com"],
  facebook: ["facebook.com", "fb.com"],
  youtube: ["youtube.com", "youtu.be"],
  x: ["x.com", "twitter.com"],
  website: [], // any https host
};

/** Per-platform host allowlist for social icons (PRD 5.5.4). */
export function isValidSocialUrl(key: SocialKey, value: string): boolean {
  if (!isValidHttpsUrl(value)) return false;
  const hosts = SOCIAL_HOSTS[key];
  if (hosts.length === 0) return true;
  const host = new URL(value.trim()).hostname.toLowerCase();
  return hosts.some((allowed) => host === allowed || host.endsWith(`.${allowed}`));
}

/** 7 to 15 digits, optional leading `+` (security 4C / PRD 5.5.7). */
export function isValidPhone(value: string): boolean {
  return /^\+?\d{7,15}$/.test(value.trim());
}

export function buildTelLink(phone: string): string {
  return `tel:${phone.trim()}`;
}

export function buildWhatsAppLink(phone: string): string {
  return `https://wa.me/${phone.trim().replace(/^\+/, "")}`;
}

/** Google Maps host allowlist (PRD 5.5.7). */
function isAllowedMapsHost(url: URL): boolean {
  const host = url.hostname.toLowerCase();
  if (host === "maps.app.goo.gl") return true;
  if (host === "goo.gl") return url.pathname.startsWith("/maps");
  if (host === "google.com" || host.endsWith(".google.com")) {
    return url.pathname.startsWith("/maps");
  }
  return false;
}

/** A plain address (≤ 200 chars) or a Google Maps link. */
export function isValidMapsValue(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_MAPS_ADDRESS_LENGTH) return false;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return true; // plain address text
  return isValidHttpsUrl(trimmed) && isAllowedMapsHost(new URL(trimmed));
}

/** Builds a Maps search link from a validated address, or returns a valid link. */
export function buildMapsLink(value: string): string {
  const trimmed = value.trim();
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return trimmed;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(trimmed)}`;
}

// ---------------------------------------------------------------------------
// Inline error texts (exactly ui-spec 2.4). Empty values are handled by the
// caller/issue list ("Needs a link"); these return undefined when acceptable.
// ---------------------------------------------------------------------------

/** Any https link; no credentials; no localhost/raw IP. */
export function linkError(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > MAX_LINK_LENGTH) {
    return `Keep the link under ${MAX_LINK_LENGTH} characters.`;
  }
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return "Link must start with https://";
  }
  if (url.protocol !== "https:") return "Link must start with https://";
  if (url.username || url.password) {
    return "Links cannot contain a username or password";
  }
  if (isBlockedHost(url.hostname)) return "That host is not allowed.";
  return undefined;
}

const SOCIAL_HOST_LABEL: Record<SocialKey, string> = {
  instagram: "instagram.com",
  facebook: "facebook.com",
  youtube: "youtube.com",
  x: "x.com",
  website: "",
};

/** Social link: https + the platform host allowlist. */
export function socialLinkError(
  key: SocialKey,
  value: string,
): string | undefined {
  const base = linkError(value);
  if (base) return base;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (!isValidSocialUrl(key, trimmed)) {
    return `Link must be on ${SOCIAL_HOST_LABEL[key]}`;
  }
  return undefined;
}

/** Phone / WhatsApp number. */
export function phoneError(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (!isValidPhone(trimmed)) {
    return "Enter 7 to 15 digits, with an optional + at the start";
  }
  return undefined;
}

/** Hours and contact address (max 200, same cap as Directions — security 4C). */
export function addressError(value: string): string | undefined {
  if (value.trim().length > MAX_MAPS_ADDRESS_LENGTH) {
    return `Keep the address under ${MAX_MAPS_ADDRESS_LENGTH} characters.`;
  }
  return undefined;
}

/** Weekly hours note (max 100 — PRD 5.5.7). */
export function hoursNoteError(value: string): string | undefined {
  if (value.trim().length > MAX_HOURS_NOTE_LENGTH) {
    return `Keep the note under ${MAX_HOURS_NOTE_LENGTH} characters.`;
  }
  return undefined;
}

/**
 * PRD 5.5.4 (Hours and contact): phone must be valid if entered and either a
 * phone number or an address must be present. Shared by the editor and the
 * public renderer, so "shown only when On AND valid" is one rule.
 */
export function isHoursShown(
  hours: PageConfig["buttons"]["hours"],
): boolean {
  const phone = hours.phone.trim();
  if (phone && !isValidPhone(phone)) return false;
  return phone.length > 0 || hours.address.trim().length > 0;
}

/**
 * PRD 5.5.6: an item counts only once it has a name; unnamed items are ignored
 * by the customer view and by the plan limit.
 */
export function namedMenuItemCount(menu: MenuConfig): number {
  return menu.categories.reduce(
    (sum, category) =>
      sum + category.items.filter((item) => item.name.trim().length > 0).length,
    0,
  );
}

/** Directions: an address (≤ 200) or a Google Maps link. */
export function mapsValueError(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > MAX_MAPS_ADDRESS_LENGTH) {
    return `Keep the address under ${MAX_MAPS_ADDRESS_LENGTH} characters.`;
  }
  if (!/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return undefined; // plain address
  const base = linkError(trimmed);
  if (base) return base;
  if (!isValidMapsValue(trimmed)) return "Link must be on google.com";
  return undefined;
}

/** UPI ID: name@handle — letters/digits/dot/dash/underscore, then @, then letters only. */
const UPI_ID_PATTERN = /^[A-Za-z0-9._-]+@[A-Za-z]+$/;

export function upiIdError(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > MAX_UPI_ID_LENGTH) {
    return `Keep the UPI ID under ${MAX_UPI_ID_LENGTH} characters.`;
  }
  if (!UPI_ID_PATTERN.test(trimmed)) return "Enter a UPI ID like name@bank";
  return undefined;
}

export function payeeNameError(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > MAX_PAYEE_NAME_LENGTH) {
    return `Keep the name under ${MAX_PAYEE_NAME_LENGTH} characters.`;
  }
  return undefined;
}

/** Network name is required when Wi-Fi is on; 32 characters max (4C). */
export function wifiSsidError(value: string): string | undefined {
  if (value.trim().length > MAX_WIFI_SSID_LENGTH) {
    return `Keep the network name under ${MAX_WIFI_SSID_LENGTH} characters.`;
  }
  return undefined;
}

/** Password is optional (open network) but never longer than 63 (4C). */
export function wifiPasswordError(value: string): string | undefined {
  if (value.length > MAX_WIFI_PASSWORD_LENGTH) {
    return `Keep the password under ${MAX_WIFI_PASSWORD_LENGTH} characters.`;
  }
  return undefined;
}

/**
 * THE server-side rule for the Pay button, mirrored here: the ONLY allowed
 * `upi:` URL is built from the validated UPI ID and payee name, URL-encoded,
 * with `cu=INR` and no amount parameter. The owner never types a link, and no
 * other scheme is ever allowed (security 4C).
 */
export function payLink(upiId: string, name: string): string {
  return `upi://pay?pa=${encodeURIComponent(upiId.trim())}&pn=${encodeURIComponent(
    name.trim(),
  )}&cu=INR`;
}

// ---------------------------------------------------------------------------
// "On AND valid" predicates (one rule for the editor and the renderer).
// ---------------------------------------------------------------------------

export function isPayShown(pay: PageConfig["buttons"]["pay"]): boolean {
  return (
    pay.on &&
    upiIdError(pay.upi_id) === undefined &&
    pay.upi_id.trim().length > 0 &&
    pay.name.trim().length > 0 &&
    pay.name.trim().length <= MAX_PAYEE_NAME_LENGTH
  );
}

export function isWifiShown(
  wifi: PageConfig["buttons"]["wifi"],
): boolean {
  return (
    wifi.on &&
    wifi.ssid.trim().length > 0 &&
    wifiSsidError(wifi.ssid) === undefined &&
    wifiPasswordError(wifi.password) === undefined
  );
}

export function isCustomLinkShown(
  link: PageConfig["buttons"]["custom_links"][number],
): boolean {
  return (
    link.on &&
    link.label.trim().length > 0 &&
    link.label.trim().length <= 30 &&
    isValidHttpsUrl(link.url)
  );
}

export function isSocialShown(
  key: SocialKey,
  link: { on: boolean; url: string } | undefined,
): boolean {
  return Boolean(link?.on) && isValidSocialUrl(key, link?.url ?? "");
}

/**
 * business-rules.md 11 rule 5 (downgrade): after the plan shrinks, nothing is
 * deleted — the editor shows "Over your plan limit: upgrade or remove items"
 * with the count and Save is blocked until the content fits (or the owner
 * deletes items; deleting is always allowed). `null` = unlimited plan.
 */
export function menuLimitIssue(
  config: PageConfig,
  limit: number | null,
): PageConfigIssue | null {
  if (limit === null) return null;
  const count = namedMenuItemCount(config.menu);
  if (count <= limit) return null;
  return {
    key: "row-menu",
    label: "Menu",
    message: `Over your plan limit: upgrade or remove items (${count} of ${limit}).`,
  };
}

// ---------------------------------------------------------------------------
// Save blocking (rules 11.17): every On item that is empty or invalid.
// ---------------------------------------------------------------------------

export type PageConfigIssue = {
  /** Row id in the editor, so "Fix N items" can jump to it. */
  key: string;
  label: string;
  message: string;
};

export function pageConfigIssues(
  config: PageConfig,
  socials: SocialLinks,
): PageConfigIssue[] {
  const issues: PageConfigIssue[] = [];
  const b = config.buttons;

  if (config.announcement.on && !config.announcement.text.trim()) {
    issues.push({
      key: "row-announcement",
      label: "Announcement",
      message: "Enter the announcement text.",
    });
  }

  if (b.wifi.on) {
    if (!b.wifi.ssid.trim()) {
      issues.push({
        key: "row-wifi",
        label: "Wi-Fi",
        message: "Enter the network name.",
      });
    } else if (wifiSsidError(b.wifi.ssid)) {
      issues.push({
        key: "row-wifi",
        label: "Wi-Fi",
        message: wifiSsidError(b.wifi.ssid) as string,
      });
    }
    if (wifiPasswordError(b.wifi.password)) {
      issues.push({
        key: "row-wifi",
        label: "Wi-Fi",
        message: wifiPasswordError(b.wifi.password) as string,
      });
    }
  }

  if (b.call.on) {
    if (!b.call.phone.trim()) {
      issues.push({
        key: "row-call",
        label: "Call",
        message: "Enter a phone number.",
      });
    } else if (phoneError(b.call.phone)) {
      issues.push({
        key: "row-call",
        label: "Call",
        message: phoneError(b.call.phone) as string,
      });
    }
  }

  if (b.whatsapp.on) {
    if (!b.whatsapp.phone.trim()) {
      issues.push({
        key: "row-whatsapp",
        label: "WhatsApp",
        message: "Enter a WhatsApp number.",
      });
    } else if (phoneError(b.whatsapp.phone)) {
      issues.push({
        key: "row-whatsapp",
        label: "WhatsApp",
        message: phoneError(b.whatsapp.phone) as string,
      });
    }
  }

  if (b.directions.on) {
    if (!b.directions.value.trim()) {
      issues.push({
        key: "row-directions",
        label: "Directions",
        message: "Enter an address or a Google Maps link.",
      });
    } else if (mapsValueError(b.directions.value)) {
      issues.push({
        key: "row-directions",
        label: "Directions",
        message: mapsValueError(b.directions.value) as string,
      });
    }
  }

  if (b.hours.on) {
    const phoneIssue = phoneError(b.hours.phone);
    if (phoneIssue) {
      issues.push({ key: "row-hours", label: "Hours and contact", message: phoneIssue });
    } else if (!b.hours.phone.trim() && !b.hours.address.trim()) {
      issues.push({
        key: "row-hours",
        label: "Hours and contact",
        message: "Enter a phone number or an address.",
      });
    } else {
      const addressIssue = addressError(b.hours.address);
      if (addressIssue) {
        issues.push({
          key: "row-hours",
          label: "Hours and contact",
          message: addressIssue,
        });
      }
    }
  }

  // PRD 5.5.4 (Menu): the item is valid only with at least one named item or
  // an uploaded whole menu, so an On-but-empty menu cannot be saved (rule
  // 11.17); the customer page keeps the button hidden until then.
  if (b.menu.on && namedMenuItemCount(config.menu) === 0 && !config.menu.document) {
    issues.push({
      key: "row-menu",
      label: "Menu",
      message: "Add at least one item with a name, or turn the Menu button off.",
    });
  }

  if (b.pay.on) {
    if (!b.pay.upi_id.trim()) {
      issues.push({
        key: "row-pay",
        label: "Pay now",
        message: "Enter your UPI ID.",
      });
    } else if (upiIdError(b.pay.upi_id)) {
      issues.push({
        key: "row-pay",
        label: "Pay now",
        message: upiIdError(b.pay.upi_id) as string,
      });
    }
    if (!b.pay.name.trim()) {
      issues.push({
        key: "row-pay",
        label: "Pay now",
        message: "Enter the name customers will see.",
      });
    }
  }

  (config.review_destinations ?? []).forEach((destination) => {
    if (!destination.on) return;
    const error = reviewDestinationError(destination);
    if (error) {
      issues.push({
        key: "row-review-sites",
        label: reviewSiteLabel(destination),
        message: error,
      });
    }
  });

  b.custom_links.forEach((link, index) => {
    if (!link.on) return;
    const key = `row-custom-${index}`;
    if (!link.label.trim()) {
      issues.push({
        key,
        label: "Link button",
        message: "Enter a label.",
      });
    }
    if (!link.url.trim()) {
      issues.push({ key, label: "Link button", message: "Paste the link." });
    } else if (linkError(link.url)) {
      issues.push({
        key,
        label: "Link button",
        message: linkError(link.url) as string,
      });
    }
  });

  const socialKeys: SocialKey[] = [
    "instagram",
    "facebook",
    "youtube",
    "x",
    "website",
  ];
  for (const key of socialKeys) {
    const link = socials[key];
    if (!link?.on) continue;
    if (!link.url.trim()) {
      issues.push({
        key: `row-${key}`,
        label: key,
        message: "Paste the link.",
      });
    } else if (socialLinkError(key, link.url)) {
      issues.push({
        key: `row-${key}`,
        label: key,
        message: socialLinkError(key, link.url) as string,
      });
    }
  }

  return issues;
}
