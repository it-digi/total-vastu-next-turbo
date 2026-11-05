// Shared variables (APP_ENV, Supabase credentials, ...) come from the repo-root .env files.
const publicEnv = require("@repo/env").loadRootEnv();

/** @type {import('next').NextConfig} */
module.exports = {
  env: publicEnv,
  transpilePackages: ['@repo/ui'],
};
