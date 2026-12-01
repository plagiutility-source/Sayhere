import type { NextConfig } from "next";

// Dev-only: Next blocks cross-origin /_next dev resources unless the host is
// listed. Set NEXT_DEV_ORIGINS (comma separated) to allow a tunnel/preview host
// without hard-coding one here. No effect on a normal production build.
const devOrigins = (process.env.NEXT_DEV_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const isProduction = process.env.NODE_ENV === "production";

// security-and-reliability.md section 5: one CSP for the whole site, built only
// from what the app actually loads.
//
// Scripts/styles keep 'unsafe-inline': the App Router ships inline bootstrap
// scripts and React writes style attributes, and a nonce-based CSP would force
// every page to render dynamically (a real latency cost for a marketing site
// and dashboard). The policy still blocks third-party script injection,
// <object>/<embed>, base-tag hijacking, off-site form posts and framing.
//
// Turnstile is allow-listed now (it is planned for the public forms) so
// enabling it later is not a CSP change. Supabase is reached over https + wss
// on *.supabase.co, which also covers Storage and Realtime.
const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  // 'unsafe-eval' is a development-only need (React refresh); production builds
  // are checked by `npm run build` + `next start` below.
  `script-src 'self' 'unsafe-inline'${isProduction ? "" : " 'unsafe-eval'"} https://challenges.cloudflare.com`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://*.supabase.co",
  "font-src 'self' data:",
  `connect-src 'self' https://*.supabase.co wss://*.supabase.co${
    isProduction ? "" : " ws: wss:"
  }`,
  "media-src 'self' blob:",
  // pdf.js (menu import) runs from a worker file served from /public.
  "worker-src 'self' blob:",
  "frame-src https://challenges.cloudflare.com",
  "manifest-src 'self'",
  "upgrade-insecure-requests",
]
  .join("; ")
  .concat(";");

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // No feature on the public site needs these; the owner dashboard uses none
  // of them today, so deny them rather than prompt for permission.
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  // Framing protection is production-only on purpose: local previews embed the
  // dev server in an iframe, and a signed-off production build is what is
  // checked with `curl -I` (see SUPABASE_MIGRATION_RECORD.md section 10).
  ...(isProduction
    ? [
        { key: "X-Frame-Options", value: "DENY" },
        {
          key: "Strict-Transport-Security",
          value: "max-age=31536000; includeSubDomains",
        },
      ]
    : []),
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // security-and-reliability.md 5A item 8: never advertise the framework.
  poweredByHeader: false,
  // 5A item 9: browser source maps stay off in production.
  productionBrowserSourceMaps: false,
  async headers() {
    return [
      {
        // Every response, including the SSR dashboard and public /r/[slug]
        // pages, plus the static assets Next serves itself.
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
  ...(devOrigins.length > 0 ? { allowedDevOrigins: devOrigins } : {}),
};

export default nextConfig;
