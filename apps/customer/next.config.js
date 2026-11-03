/** @type {import('next').NextConfig} */
module.exports = {
  transpilePackages: ['@repo/ui'],
  // Without this, opening the dev server via 127.0.0.1 / a LAN IP blocks the
  // client JS (hydration + HMR), so interactive sections and animations die.
  allowedDevOrigins: ['127.0.0.1', '192.168.*.*'],
};
