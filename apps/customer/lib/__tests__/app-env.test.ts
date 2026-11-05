/** @jest-environment node */
// The environment switch decides whether OTP / payments / SMS are stubbed. A mistake here would
// expose the dev login in production, so every combination is pinned.

jest.mock("server-only", () => ({}), { virtual: true })

type Env = Record<string, string | undefined>
const saved = { ...process.env }

function load(env: Env) {
  jest.resetModules()
  for (const k of ["APP_ENV", "NODE_ENV", "DEV_OTP"]) delete process.env[k]
  Object.assign(process.env, env)
  return require("../app-env") as typeof import("../app-env")
}

afterAll(() => {
  process.env = saved
})

describe("app-env", () => {
  it("development: stubbed, default code 123456", () => {
    const m = load({ APP_ENV: "development", NODE_ENV: "development" })
    expect(m.APP_ENV).toBe("development")
    expect(m.stubServices).toBe(true)
    expect(m.DEV_OTP).toBe("123456")
    expect(m.devLoginEnabled).toBe(true)
  })

  it("development: DEV_OTP overrides the default", () => {
    expect(load({ APP_ENV: "development", NODE_ENV: "development", DEV_OTP: "424242" }).DEV_OTP).toBe("424242")
  })

  it("staging (production build): stubbed like development, but only with an explicit DEV_OTP", () => {
    const on = load({ APP_ENV: "staging", NODE_ENV: "production", DEV_OTP: "918273" })
    expect(on.APP_ENV).toBe("staging")
    expect(on.stubServices).toBe(true)
    expect(on.devLoginEnabled).toBe(true)
    expect(on.DEV_OTP).toBe("918273")

    const off = load({ APP_ENV: "staging", NODE_ENV: "production" })
    expect(off.stubServices).toBe(true)
    expect(off.DEV_OTP).toBeUndefined()
    expect(off.devLoginEnabled).toBe(false)
  })

  it("production: nothing stubbed and DEV_OTP is ignored", () => {
    const m = load({ APP_ENV: "production", NODE_ENV: "production", DEV_OTP: "123456" })
    expect(m.APP_ENV).toBe("production")
    expect(m.stubServices).toBe(false)
    expect(m.DEV_OTP).toBeUndefined()
    expect(m.devLoginEnabled).toBe(false)
  })

  it("fails closed: unset or unknown APP_ENV on a production build is production", () => {
    for (const APP_ENV of [undefined, "", "prod", "test"]) {
      const m = load({ APP_ENV, NODE_ENV: "production", DEV_OTP: "123456" })
      expect(m.APP_ENV).toBe("production")
      expect(m.devLoginEnabled).toBe(false)
    }
  })

  it("fails closed: APP_ENV=development cannot run on a production build", () => {
    const m = load({ APP_ENV: "development", NODE_ENV: "production" })
    expect(m.APP_ENV).toBe("production")
    expect(m.stubServices).toBe(false)
    expect(m.devLoginEnabled).toBe(false)
  })

  it("unset APP_ENV outside a production build means development", () => {
    const m = load({ NODE_ENV: "development" })
    expect(m.APP_ENV).toBe("development")
    expect(m.devLoginEnabled).toBe(true)
  })
})
