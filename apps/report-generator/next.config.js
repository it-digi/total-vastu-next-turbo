// Shared variables (APP_ENV, Supabase credentials, ...) come from the repo-root .env files.
const publicEnv = require("@repo/env").loadRootEnv();

// pdf.js / react-pdf reference Node built-ins that the browser never needs.
const browserShims = { fs: "./empty-shim.js", path: "./path-shim.js", crypto: "./empty-shim.js" };

/** @type {import('next').NextConfig} */
module.exports = {
  // The e2e run (scripts/e2e) builds into its own folder so it never clobbers a running dev server.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  env: publicEnv,
  transpilePackages: ['@repo/ui'],
  allowedDevOrigins: ['127.0.0.1', '192.168.*.*'],
  turbopack: { resolveAlias: browserShims },
  experimental: { agentUpgrade: "security" },
};
