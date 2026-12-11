// Shared variables (APP_ENV, Supabase credentials, ...) come from the repo-root .env files.
const publicEnv = require("@repo/env").loadRootEnv();

const isProd = process.env.NODE_ENV === "production"

/**
 * Security headers for every response. The CSP limits what a page can be framed by, embed, post forms to and use as
 * its base URL; it does not restrict scripts yet (that needs per-request nonces, see Next's CSP guide).
 */
const securityHeaders = [
  {
    key: "Content-Security-Policy",
    value: ["frame-ancestors 'none'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", ...(isProd ? ["upgrade-insecure-requests"] : [])].join("; "),
  },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  ...(isProd ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }] : []),
]

/** @type {import('next').NextConfig} */
module.exports = {
  poweredByHeader: false,
  // One canonical address for search engines: www.totalvastu.com permanently redirects to totalvastu.com (same path).
  async redirects() {
    return [{ source: "/:path*", has: [{ type: "host", value: "www.totalvastu.com" }], destination: "https://totalvastu.com/:path*", permanent: true }]
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }]
  },
  // The e2e run (scripts/e2e) builds into its own folder so it never clobbers a running dev server.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  env: publicEnv,
  transpilePackages: ['@repo/ui', '@repo/db'],
  // Without this, opening the dev server via 127.0.0.1 / a LAN IP blocks the
  // client JS (hydration + HMR), so interactive sections and animations die.
  allowedDevOrigins: ['127.0.0.1', '192.168.*.*'],
};
