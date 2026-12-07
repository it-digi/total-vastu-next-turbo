// Playwright `webServer` command: build one app (unless E2E_SKIP_BUILD) and run it in production mode.
//   node e2e/support/serve-app.mjs <customer|report-generator|consultant|admin>
import { spawn, spawnSync } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
const dir = path.join(root, "apps", process.argv[2] ?? "")

if (!process.env.E2E_SKIP_BUILD) {
  const build = () => spawnSync("pnpm", ["exec", "next", "build"], { cwd: dir, env: process.env, encoding: "utf8" })
  let b = build()
  // `next build` stops once with an advisory about the installed Next.js version ("retry the same command").
  if (b.status !== 0 && /SecurityFatalError/.test(b.stdout + b.stderr)) b = build()
  if (b.status !== 0) {
    console.error(b.stdout.slice(-2500), b.stderr.slice(-1500))
    process.exit(1)
  }
}
const child = spawn("node", ["../../packages/env/next.js", "start"], { cwd: dir, env: process.env, stdio: "inherit" })
for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => child.kill(sig))
child.on("exit", (code) => process.exit(code ?? 0))
