/* Test doubles for the Supabase clients. Not shipped: lives outside app/, lib/ and components/. */
import { vi } from 'vitest';

export type Result = { data?: unknown; error?: unknown };

/** A query builder whose every chained call returns itself; awaiting it yields `result`. */
export function query(result: Result = {}) {
  const proxy: unknown = new Proxy(function () {}, {
    get: (_t, prop) => {
      if (prop === 'then') return (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => Promise.resolve({ data: null, error: null, ...result }).then(res, rej);
      return () => proxy;
    },
  });
  return proxy as Record<string, (...a: unknown[]) => unknown>;
}

type Options = {
  /** result of `from(table)...`; a list is consumed one entry per call, the last one repeating */
  tables?: Record<string, Result | Result[]>;
  rpc?: Record<string, Result>;
  /** signed-in user id for getUser; null = signed out */
  userId?: string | null;
  /** `storage.from(bucket).createSignedUrl` result */
  signed?: string | null;
};

export function fakeSupabase({ tables = {}, rpc = {}, userId = 'user-1', signed = 'https://signed.test/file' }: Options = {}) {
  const used: Record<string, number> = {};
  return {
    from: vi.fn((table: string) => {
      const entry = tables[table];
      const i = (used[table] = (used[table] ?? -1) + 1);
      return query(Array.isArray(entry) ? (entry[Math.min(i, entry.length - 1)] ?? {}) : (entry ?? {}));
    }),
    rpc: vi.fn((name: string) => query(rpc[name] ?? {})),
    auth: {
      getUser: vi.fn(async () => ({ data: { user: userId ? { id: userId, phone: '919876543210' } : null }, error: null })),
      signOut: vi.fn(async () => ({ error: null })),
      signInWithPassword: vi.fn(async () => ({ error: null })),
      signInWithOtp: vi.fn(async () => ({ error: null })),
      verifyOtp: vi.fn(async () => ({ error: null })),
      admin: { createUser: vi.fn(async () => ({ error: null })), updateUserById: vi.fn(async () => ({ error: null })) },
    },
    storage: {
      from: vi.fn(() => ({
        createSignedUrl: vi.fn(async () => ({ data: signed ? { signedUrl: signed } : null, error: null })),
        upload: vi.fn(async () => ({ error: null })),
        remove: vi.fn(async () => ({ error: null })),
      })),
    },
  };
}
export type FakeSupabase = ReturnType<typeof fakeSupabase>;
