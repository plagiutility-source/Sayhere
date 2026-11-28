/**
 * Site-level mock data: product name, contact details and the public page links.
 *
 * The support email and phone are the owner's published contacts (supplied
 * 2026-11-28) and appear on every public page. The registered business name,
 * registered address, country and production domain are still owner decisions
 * listed as open items in PROGRESS.md ("Open decisions"), and Cashfree cannot
 * activate the account until they are supplied. This is frontend-only mock data
 * for Stage 1; wire it to real config in a later stage.
 *
 * Keep the remaining [BRACKET] placeholders exactly as they are: never replace
 * them with a plausible-looking name, phone number or address.
 */

export const site = {
  productName: "Syehere",
  tagline: "Turn happy customers into Google reviews.",
  description:
    "Syehere turns one QR scan into more Google reviews — with a fair choice on every scan: post publicly, or message the owner privately.",

  // Published support contacts (owner-supplied 2026-11-28). Both are shown on
  // /contact, in the footer of every public page and in the legal pages.
  supportEmail: "vextrotech.media@gmail.com",
  supportPhone: "+91 91379 32519",

  // Owner-supplied values still pending (PROGRESS.md "Open decisions").
  // Brackets are deliberate: do not invent these.
  legalBusinessName: "[REGISTERED BUSINESS NAME]",
  registeredAddress: "[REGISTERED ADDRESS]",
  country: "[COUNTRY]",
  domain: "[PRODUCTION DOMAIN]",
} as const;

/** Public marketing / legal pages, in navigation order. */
export const publicNavLinks = [
  { label: "About", href: "/about" },
  { label: "Pricing", href: "/pricing" },
  { label: "Contact", href: "/contact" },
] as const;

/**
 * The link set that MUST appear in the footer of every public page
 * (cashfree-approval.md section 1 and the 1B task rules).
 */
export const publicFooterLinks = [
  { label: "About", href: "/about" },
  { label: "Contact", href: "/contact" },
  { label: "Pricing", href: "/pricing" },
  { label: "Privacy Policy", href: "/privacy" },
  { label: "Terms", href: "/terms" },
  { label: "Payment Policy", href: "/payment-policy" },
  { label: "Cancellation Policy", href: "/cancellation-policy" },
  { label: "Refund Policy", href: "/refund-policy" },
] as const;

/** Shown on every legal page while the wording is still unreviewed. */
export const legalDraftNotice =
  "Draft for development. Not yet reviewed by a lawyer.";

/** The legal docs all carry "Last updated: [DATE]"; the owner sets the real date. */
export const legalLastUpdated = "[DATE]";
