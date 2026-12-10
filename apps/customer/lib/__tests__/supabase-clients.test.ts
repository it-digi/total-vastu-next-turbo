const mockCreateServer = jest.fn()
const mockCreateBrowser = jest.fn()
const mockCreate = jest.fn()
const mockCookies = jest.fn()
jest.mock("@supabase/ssr", () => ({ createServerClient: (...a: unknown[]) => mockCreateServer(...a), createBrowserClient: (...a: unknown[]) => mockCreateBrowser(...a) }))
jest.mock("@supabase/supabase-js", () => ({ createClient: (...a: unknown[]) => mockCreate(...a) }))
jest.mock("next/headers", () => ({ cookies: (...a: unknown[]) => mockCookies(...a) }))

import { createAdminClient } from "../supabase/admin"
import { createClient as createBrowser } from "../supabase/client"
import { createClient as createServer } from "../supabase/server"

beforeEach(() => jest.clearAllMocks())

describe("supabase clients", () => {
  it("the browser client uses the public key", () => {
    createBrowser()
    expect(mockCreateBrowser).toHaveBeenCalledWith("http://supabase.test", "publishable-test-key")
  })

  it("the admin client needs the secret key and never persists a session", () => {
    const saved = process.env.SUPABASE_SECRET_KEY
    delete process.env.SUPABASE_SECRET_KEY
    expect(() => createAdminClient()).toThrow("Missing environment variable SUPABASE_SECRET_KEY")
    process.env.SUPABASE_SECRET_KEY = "secret"
    createAdminClient()
    expect(mockCreate).toHaveBeenCalledWith("http://supabase.test", "secret", { auth: { persistSession: false, autoRefreshToken: false } })
    process.env.SUPABASE_SECRET_KEY = saved
  })

  it("the server client reads and writes the request's cookies, tolerating read-only contexts", async () => {
    const store = { getAll: jest.fn(() => [{ name: "a", value: "1" }]), set: jest.fn() }
    mockCookies.mockResolvedValue(store)
    await createServer()
    const { cookies } = mockCreateServer.mock.calls[0]![2]
    expect(cookies.getAll()).toEqual([{ name: "a", value: "1" }])
    cookies.setAll([{ name: "b", value: "2", options: { path: "/" } }])
    expect(store.set).toHaveBeenCalledWith("b", "2", { path: "/" })
    store.set.mockImplementation(() => {
      throw new Error("read-only in a Server Component")
    })
    expect(() => cookies.setAll([{ name: "c", value: "3", options: {} }])).not.toThrow()
  })
})
