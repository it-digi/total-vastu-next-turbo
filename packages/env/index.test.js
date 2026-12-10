const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const os = require("node:os")
const path = require("node:path")
const { loadRootEnv } = require("./index.js")

function withRoot(files, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "root-env-"))
  for (const [name, body] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), body)
  const saved = { ...process.env }
  try {
    return fn(dir)
  } finally {
    for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k]
    Object.assign(process.env, saved)
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

test("loads root files in Next.js precedence order (.local > mode > base)", () => {
  withRoot(
    {
      ".env": "A=base\nB=base\nC=base\nNEXT_PUBLIC_X=base",
      ".env.development": "B=dev\nC=dev",
      ".env.local": "C=local",
    },
    (dir) => {
      process.env.NODE_ENV = "development"
      const pub = loadRootEnv(dir)
      assert.equal(process.env.A, "base")
      assert.equal(process.env.B, "dev")
      assert.equal(process.env.C, "local")
      assert.equal(pub.NEXT_PUBLIC_X, "base")
    },
  )
})

test("uses production files under NODE_ENV=production", () => {
  withRoot({ ".env": "M=base", ".env.production": "M=prod", ".env.development": "M=dev" }, (dir) => {
    process.env.NODE_ENV = "production"
    loadRootEnv(dir)
    assert.equal(process.env.M, "prod")
  })
})

test("never overrides what is already set (host env and the app's own files win)", () => {
  withRoot({ ".env": "KEEP=root\nNEW=root" }, (dir) => {
    process.env.KEEP = "from-app-or-host"
    loadRootEnv(dir)
    assert.equal(process.env.KEEP, "from-app-or-host")
    assert.equal(process.env.NEW, "root")
  })
})

test("missing files are fine and only NEXT_PUBLIC_* is returned for inlining", () => {
  withRoot({}, (dir) => {
    process.env.NEXT_PUBLIC_Y = "y"
    process.env.SECRET_Z = "z"
    const pub = loadRootEnv(dir)
    assert.equal(pub.NEXT_PUBLIC_Y, "y")
    assert.equal("SECRET_Z" in pub, false)
  })
})
