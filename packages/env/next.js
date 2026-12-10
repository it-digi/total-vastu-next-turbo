#!/usr/bin/env node
// Runs `next <dev|start|...>` after loading the app's and the repo-root .env files, so PORT can
// live in .env. Next reads PORT before it loads any .env file, hence this wrapper.
// Usage (from an app dir): node ../../packages/env/next.js dev
const path = require("node:path")
const { loadRootEnv } = require("./index")

const [cmd, ...rest] = process.argv.slice(2)
process.env.NODE_ENV ??= cmd === "dev" ? "development" : "production"
loadRootEnv(process.cwd()) // the app's own files win over the shared root ones
loadRootEnv()

process.argv = [process.argv[0], "next", cmd, ...rest]
require(require.resolve("next/dist/bin/next", { paths: [process.cwd()] }))
