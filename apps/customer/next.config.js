// Shared variables (APP_ENV, Supabase credentials, ...) come from the repo-root .env files.
const publicEnv = require("@repo/env").loadRootEnv();

/** @type {import('next').NextConfig} */
module.exports = {
  env: publicEnv,
  transpilePackages: ['@repo/ui'],
  // Without this, opening the dev server via 127.0.0.1 / a LAN IP blocks the
  // client JS (hydration + HMR), so interactive sections and animations die.
  allowedDevOrigins: ['127.0.0.1', '192.168.*.*'],
};
