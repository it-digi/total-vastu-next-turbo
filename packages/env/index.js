const fs = require("node:fs")
const path = require("node:path")
const { parse } = require("dotenv")

/**
 * Load the shared env files from the repository root into process.env, in Next.js precedence order
 * (highest first): `.env.<mode>.local`, `.env.local`, `.env.<mode>`, `.env`, where mode is
 * development / production from NODE_ENV.
 *
 * Call it first in an app's next.config.js and pass the returned NEXT_PUBLIC_* values as `env`.
 *
 * Nothing already set is overridden, so precedence is: real process environment (CI, the host's
 * dashboard) > the app's own `.env*` files (Next loaded them before this runs) > the root files.
 * The root files are therefore shared defaults and any app can override a single value locally.
 *
 * (`@next/env`'s loadEnvConfig cannot be reused: it only loads one directory per process and a
 * second call returns its cache, or wipes the app's own variables with `forceReload`.)
 *
 * Which variables are shared, and how turbo hashes them, is declared in the root turbo.json.
 */
function loadRootEnv(root = path.resolve(__dirname, "../..")) {
  const mode = process.env.NODE_ENV === "production" ? "production" : "development"
  for (const file of [`.env.${mode}.local`, ".env.local", `.env.${mode}`, ".env"]) {
    const full = path.join(root, file)
    if (!fs.existsSync(full)) continue
    for (const [key, value] of Object.entries(parse(fs.readFileSync(full)))) {
      if (process.env[key] === undefined) process.env[key] = value
    }
  }

  // Next only inlines NEXT_PUBLIC_* variables it found in the app's own env files, so hand the
  // root ones to `env` in next.config.js explicitly (they are public by definition).
  return Object.fromEntries(Object.entries(process.env).filter(([k, v]) => k.startsWith("NEXT_PUBLIC_") && v !== undefined))
}

module.exports = { loadRootEnv }
