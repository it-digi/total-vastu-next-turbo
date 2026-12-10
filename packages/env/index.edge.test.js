const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const os = require("node:os")
const path = require("node:path")
const { loadRootEnv } = require("./index.js")

function withRoot(files, fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "root-env-edge-"))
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

test("an empty .env file loads nothing and does not throw", () => {
  withRoot({ ".env": "" }, (dir) => {
    const before = Object.keys(process.env).length
    assert.deepEqual(Object.keys(loadRootEnv(dir)).filter((k) => k.startsWith("NEXT_PUBLIC_EDGE")), [])
    assert.equal(Object.keys(process.env).length, before)
  })
})

test("a variable set to the empty string in the host environment is kept (only undefined is filled)", () => {
  withRoot({ ".env": "EDGE_EMPTY=from-file" }, (dir) => {
    process.env.EDGE_EMPTY = ""
    loadRootEnv(dir)
    assert.equal(process.env.EDGE_EMPTY, "")
  })
})

test("comments, blank lines, quotes and an inline comment are parsed like dotenv", () => {
  withRoot({ ".env": '# comment\n\nEDGE_A="quoted value"\nEDGE_B=plain # trailing\nEDGE_C=\'single\'\nEDGE_D=' }, (dir) => {
    loadRootEnv(dir)
    assert.equal(process.env.EDGE_A, "quoted value")
    assert.equal(process.env.EDGE_B, "plain")
    assert.equal(process.env.EDGE_C, "single")
    assert.equal(process.env.EDGE_D, "")
  })
})

test("NODE_ENV=test (or unset) uses the development files, not the production ones", () => {
  for (const mode of ["test", undefined]) {
    withRoot({ ".env.development": "EDGE_MODE=dev", ".env.production": "EDGE_MODE=prod" }, (dir) => {
      if (mode === undefined) delete process.env.NODE_ENV
      else process.env.NODE_ENV = mode
      loadRootEnv(dir)
      assert.equal(process.env.EDGE_MODE, "dev", String(mode))
    })
  }
})

test(".env.<mode>.local beats every other root file", () => {
  withRoot(
    { ".env": "EDGE_P=base", ".env.development": "EDGE_P=dev", ".env.local": "EDGE_P=local", ".env.development.local": "EDGE_P=dev-local" },
    (dir) => {
      process.env.NODE_ENV = "development"
      loadRootEnv(dir)
      assert.equal(process.env.EDGE_P, "dev-local")
    },
  )
})

test("production does not read .env.development.local, and reads .env.production.local first", () => {
  withRoot({ ".env.development.local": "EDGE_Q=dev-local", ".env.production.local": "EDGE_Q=prod-local", ".env.production": "EDGE_Q=prod" }, (dir) => {
    process.env.NODE_ENV = "production"
    loadRootEnv(dir)
    assert.equal(process.env.EDGE_Q, "prod-local")
  })
  withRoot({ ".env.development.local": "EDGE_R=dev-local" }, (dir) => {
    process.env.NODE_ENV = "production"
    loadRootEnv(dir)
    assert.equal(process.env.EDGE_R, undefined)
  })
})

test("a root directory that does not exist is tolerated and still returns the public variables", () => {
  withRoot({}, () => {
    process.env.NEXT_PUBLIC_EDGE_Z = "z"
    const pub = loadRootEnv(path.join(os.tmpdir(), "definitely-not-here-" + process.pid))
    assert.equal(pub.NEXT_PUBLIC_EDGE_Z, "z")
  })
})

test("only the NEXT_PUBLIC_ prefix is public: lookalikes and lower case are not returned", () => {
  withRoot({ ".env": "NEXT_PUBLIC_EDGE_OK=1\nNEXT_PUBLICEDGE_NO=2\nnext_public_edge_no=3\nPUBLIC_NEXT_NO=4\nEDGE_NEXT_PUBLIC_NO=5" }, (dir) => {
    const pub = loadRootEnv(dir)
    assert.equal(pub.NEXT_PUBLIC_EDGE_OK, "1")
    for (const k of ["NEXT_PUBLICEDGE_NO", "next_public_edge_no", "PUBLIC_NEXT_NO", "EDGE_NEXT_PUBLIC_NO"]) assert.equal(k in pub, false, k)
  })
})

test("the returned public variables are a snapshot, not a live view of process.env", () => {
  withRoot({ ".env": "NEXT_PUBLIC_EDGE_S=1" }, (dir) => {
    const pub = loadRootEnv(dir)
    process.env.NEXT_PUBLIC_EDGE_S = "changed"
    assert.equal(pub.NEXT_PUBLIC_EDGE_S, "1")
  })
})

test("calling it twice is idempotent and does not change values set by the first call", () => {
  withRoot({ ".env": "EDGE_T=first" }, (dir) => {
    loadRootEnv(dir)
    fs.writeFileSync(path.join(dir, ".env"), "EDGE_T=second")
    loadRootEnv(dir)
    assert.equal(process.env.EDGE_T, "first")
  })
})

test("the app's own directory wins over the shared root when it is loaded first (next.js wrapper order)", () => {
  withRoot({ ".env": "EDGE_U=root" }, (rootDir) => {
    withRoot({ ".env": "EDGE_U=app" }, (appDir) => {
      process.env.NODE_ENV = "development"
      loadRootEnv(appDir)
      loadRootEnv(rootDir)
      assert.equal(process.env.EDGE_U, "app")
    })
  })
})

test("a malformed line does not stop the rest of the file from loading", () => {
  withRoot({ ".env": "this is not a pair\nEDGE_V=ok\n=novalue\nEDGE_W=also ok" }, (dir) => {
    loadRootEnv(dir)
    assert.equal(process.env.EDGE_V, "ok")
    assert.equal(process.env.EDGE_W, "also ok")
  })
})
