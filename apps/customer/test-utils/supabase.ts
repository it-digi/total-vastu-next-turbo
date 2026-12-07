/* Test doubles for the Supabase clients. Not shipped: lives outside app/, lib/ and components/. */

export type Result = { data?: unknown; error?: unknown }

/** A query builder whose every chained call returns itself; awaiting it yields `result`. */
export function query(result: Result = {}) {
  const calls: [string, unknown[]][] = []
  const proxy: unknown = new Proxy(function () {}, {
    get: (_t, prop) => {
      if (prop === "then") return (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => Promise.resolve({ data: null, error: null, ...result }).then(res, rej)
      if (prop === "calls") return calls
      return (...args: unknown[]) => {
        calls.push([String(prop), args])
        return proxy
      }
    },
  })
  return proxy as Record<string, (...a: unknown[]) => unknown> & { calls: [string, unknown[]][] }
}

type Options = {
  /** result of `from(table)...` (a list is consumed one entry per call, the last one repeats) */
  tables?: Record<string, Result | Result[]>
  /** result of `rpc(name)` */
  rpc?: Record<string, Result>
  /** `auth.getClaims()` subject; null = signed out */
  userId?: string | null
}

export function fakeSupabase({ tables = {}, rpc = {}, userId = "user-1" }: Options = {}) {
  const used: Record<string, number> = {}
  const client = {
    from: jest.fn((table: string) => {
      const entry = tables[table]
      const i = (used[table] = (used[table] ?? -1) + 1)
      return query(Array.isArray(entry) ? (entry[Math.min(i, entry.length - 1)] ?? {}) : (entry ?? {}))
    }),
    rpc: jest.fn((name: string) => query(rpc[name] ?? {})),
    auth: {
      getSession: jest.fn(async () => ({ data: { session: userId ? { access_token: "token" } : null } })),
      getClaims: jest.fn(async () => ({ data: userId ? { claims: { sub: userId } } : null, error: null })),
      getUser: jest.fn(async () => ({ data: { user: userId ? { id: userId } : null }, error: null })),
      signOut: jest.fn(async () => ({ error: null })),
      signInWithPassword: jest.fn(async () => ({ error: null })),
      signInWithOtp: jest.fn(async () => ({ error: null })),
      verifyOtp: jest.fn(async () => ({ error: null })),
      admin: {
        createUser: jest.fn(async () => ({ error: null })),
        updateUserById: jest.fn(async () => ({ error: null })),
      },
    },
    storage: {
      from: jest.fn(() => ({
        createSignedUrl: jest.fn(async () => ({ data: { signedUrl: "https://signed.test/file" }, error: null })),
        createSignedUrls: jest.fn(async (paths: string[]) => ({ data: paths.map((path) => ({ path, signedUrl: `https://signed.test/${path}` })), error: null })),
        upload: jest.fn(async () => ({ error: null })),
        remove: jest.fn(async () => ({ error: null })),
      })),
    },
    realtime: { setAuth: jest.fn(async () => undefined) },
    channel: jest.fn(() => ({ on: jest.fn().mockReturnThis(), subscribe: jest.fn().mockReturnThis() })),
    removeChannel: jest.fn(),
  }
  return client
}
export type FakeSupabase = ReturnType<typeof fakeSupabase>

/** The `next/navigation` mock installed by jest.setup.js. */
export const nav = () => require("next/navigation") as { __router: Record<"push" | "replace" | "refresh" | "back", jest.Mock>; useSearchParams: jest.Mock; usePathname: jest.Mock; redirect: jest.Mock; notFound: jest.Mock }
