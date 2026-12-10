// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const env = { ...process.env };
beforeEach(() => {
  vi.resetModules();
  process.env = { ...env };
  for (const l of ['error', 'warn', 'info'] as const) vi.spyOn(console, l).mockImplementation(() => undefined);
});
afterEach(() => {
  process.env = { ...env };
  vi.doUnmock('next/headers');
  vi.doUnmock('@supabase/ssr');
});

const loadEnv = async (e: Record<string, string | undefined>) => {
  vi.resetModules();
  for (const k of ['APP_ENV', 'NODE_ENV', 'DEV_OTP']) delete process.env[k];
  for (const [k, v] of Object.entries(e)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  return import('../app-env');
};

describe('app-env resolution', () => {
  it.each([
    ['development', undefined, 'development'],
    ['staging', undefined, 'staging'],
    ['production', undefined, 'production'],
    // APP_ENV is matched exactly: odd values fall back to what NODE_ENV says
    ['Production', 'development', 'development'],
    ['PRODUCTION', 'production', 'production'],
    [' production ', 'development', 'development'],
    ['prod', 'production', 'production'],
    ['prod', 'development', 'development'],
    ['', 'production', 'production'],
    ['', 'development', 'development'],
    ['live', 'test', 'development'],
    [undefined, 'production', 'production'],
    [undefined, 'test', 'development'],
    [undefined, undefined, 'development'],
    [undefined, 'Production', 'development'],
  ])('APP_ENV=%j NODE_ENV=%j -> %s', async (appEnv, nodeEnv, expected) => {
    const m = await loadEnv({ APP_ENV: appEnv, NODE_ENV: nodeEnv });
    expect(m.APP_ENV).toBe(expected);
    expect(m.stubServices).toBe(expected !== 'production');
  });
  it('an explicit APP_ENV=development wins on a production build (documented foot-gun)', async () => {
    const m = await loadEnv({ APP_ENV: 'development', NODE_ENV: 'production' });
    expect(m.stubServices).toBe(true);
    expect(m.DEV_OTP).toBe('123456');
  });
  it.each([
    ['development', undefined, '123456'],
    ['development', '', '123456'],
    ['development', '000000', '000000'],
    ['development', ' 424242 ', ' 424242 '],
    ['staging', undefined, undefined],
    ['staging', '', undefined],
    ['staging', '777777', '777777'],
    ['production', undefined, undefined],
    ['production', '123456', undefined],
    ['production', '000000', undefined],
  ])('APP_ENV=%s DEV_OTP=%j -> DEV_OTP=%j', async (appEnv, otp, expected) => {
    const m = await loadEnv({ APP_ENV: appEnv, DEV_OTP: otp });
    expect(m.DEV_OTP).toBe(expected);
    expect(m.devLoginEnabled).toBe(Boolean(expected));
  });
  it('production can never enable the dev login, whatever else is set', async () => {
    const m = await loadEnv({ APP_ENV: 'production', DEV_OTP: '123456', NODE_ENV: 'development' });
    expect(m.devLoginEnabled).toBe(false);
  });
});

describe('supabase env', () => {
  const load = async (e: Record<string, string | undefined>) => {
    vi.resetModules();
    for (const [k, v] of Object.entries(e)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    return import('../supabase/env');
  };
  it('exports both values when set', async () => {
    const m = await load({ NEXT_PUBLIC_SUPABASE_URL: 'http://a.test', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'k' });
    expect([m.SUPABASE_URL, m.SUPABASE_PUBLISHABLE_KEY]).toEqual(['http://a.test', 'k']);
  });
  it.each([
    ['an undefined URL', { NEXT_PUBLIC_SUPABASE_URL: undefined }, 'NEXT_PUBLIC_SUPABASE_URL'],
    ['an empty URL', { NEXT_PUBLIC_SUPABASE_URL: '' }, 'NEXT_PUBLIC_SUPABASE_URL'],
    ['an undefined key', { NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: undefined }, 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'],
    ['an empty key', { NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: '' }, 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'],
  ])('fails loudly for %s, naming the variable', async (_n, over, name) => {
    await expect(load({ NEXT_PUBLIC_SUPABASE_URL: 'http://a.test', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'k', ...over })).rejects.toThrow(`Missing environment variable ${name}`);
  });
  it('the error never contains the other secret value', async () => {
    const err = await load({ NEXT_PUBLIC_SUPABASE_URL: undefined, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'super-secret-key' }).catch((e: Error) => e);
    expect((err as Error).message).not.toContain('super-secret-key');
  });
  it('the whitespace-only value is accepted as "set" (no trimming), so a bad .env line is not caught here', async () => {
    const m = await load({ NEXT_PUBLIC_SUPABASE_URL: '   ', NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'k' });
    expect(m.SUPABASE_URL).toBe('   ');
  });
});

describe('server supabase client cookie handling', () => {
  const build = async (store: { getAll: () => unknown; set: (...a: unknown[]) => void }) => {
    vi.resetModules();
    vi.doMock('next/headers', () => ({ cookies: async () => store }));
    const captured: { cookies?: { getAll: () => unknown; setAll: (c: { name: string; value: string; options?: unknown }[]) => void } } = {};
    vi.doMock('@supabase/ssr', () => ({ createServerClient: (_u: string, _k: string, o: typeof captured) => ((captured.cookies = o.cookies), {}) }));
    const { createClient } = await import('../supabase/server');
    await createClient();
    return captured.cookies!;
  };
  it('setAll forwards every cookie with its options', async () => {
    const set = vi.fn();
    const c = await build({ getAll: () => [], set });
    c.setAll([{ name: 'a', value: '1', options: { path: '/' } }, { name: 'b', value: '2' }]);
    expect(set).toHaveBeenCalledTimes(2);
    expect(set).toHaveBeenNthCalledWith(1, 'a', '1', { path: '/' });
    expect(set).toHaveBeenNthCalledWith(2, 'b', '2', undefined);
  });
  it('setAll is a no-op for an empty list', async () => {
    const set = vi.fn();
    (await build({ getAll: () => [], set })).setAll([]);
    expect(set).not.toHaveBeenCalled();
  });
  it('setAll swallows the read-only cookie error thrown in Server Components', async () => {
    const set = vi.fn(() => {
      throw new Error('Cookies can only be modified in a Server Action or Route Handler');
    });
    const c = await build({ getAll: () => [], set });
    expect(() => c.setAll([{ name: 'a', value: '1' }])).not.toThrow();
  });
  it('getAll returns exactly what the request carried, including an empty jar', async () => {
    expect((await build({ getAll: () => [], set: vi.fn() })).getAll()).toEqual([]);
    expect((await build({ getAll: () => [{ name: 'sb', value: 'x=y;z' }], set: vi.fn() })).getAll()).toEqual([{ name: 'sb', value: 'x=y;z' }]);
  });
});

describe('logger formatting', () => {
  const load = async (appEnv: string) => {
    vi.resetModules();
    process.env.APP_ENV = appEnv;
    return (await import('../logger')).log;
  };
  const lastJson = (spy: unknown) => JSON.parse((spy as ReturnType<typeof vi.fn>).mock.calls.at(-1)![0]);
  it.each([
    ['an Error', new Error('boom')],
    ['a string', 'plain text'],
    ['a PostgREST-style object', { message: 'pg', code: '42501', details: 'd', hint: 'h' }],
    ['an object without a message', { code: 'x' }],
    ['a number', 42],
  ])('production logging serialises %s into one JSON line', async (_n, err) => {
    const log = await load('production');
    log.error('scope', 'msg', { orderId: 'o1' }, err);
    const line = lastJson(console.error);
    expect(line).toMatchObject({ level: 'error', scope: 'scope', message: 'msg', orderId: 'o1' });
    expect(typeof line.time).toBe('string');
    expect(line.error).toBeTruthy();
    expect(line.error.message).toBeDefined();
  });
  it('an auth error keeps its HTTP status for rate-limit triage', async () => {
    const log = await load('production');
    log.warn('signIn', 'rejected', undefined, { status: 429, message: 'rate limit' });
    expect(lastJson(console.warn).error).toMatchObject({ status: 429, message: 'rate limit' });
  });
  it('omits the error key when no error was passed, and for null', async () => {
    const log = await load('production');
    log.info('s', 'm', { a: 1 });
    expect(lastJson(console.info)).not.toHaveProperty('error');
    log.error('s', 'm', undefined, null);
    expect(lastJson(console.error)).not.toHaveProperty('error');
  });
  it('development prints a readable tag instead of JSON', async () => {
    const log = await load('development');
    log.warn('tasks', 'slow', { ms: 5 });
    expect(console.warn).toHaveBeenCalledWith('[tasks] slow', { ms: 5 });
  });
  // BUG: lib/logger.ts:30. `{ level, scope, message, ...ctx }` spreads caller context last, so a ctx key named level / scope /
  // message overwrites the real one in the production JSON line (log forging / mis-routed alerts). Suggested fix: spread
  // ctx first, or nest it under a `ctx` key.
  it.fails('context fields cannot overwrite the level or scope in production', async () => {
    const log = await load('production');
    log.error('real-scope', 'msg', { level: 'info', scope: 'spoofed' });
    const line = lastJson(console.error);
    expect(line.level).toBe('error');
    expect(line.scope).toBe('real-scope');
  });
  it('log never throws for a missing context', async () => {
    const log = await load('production');
    expect(() => log.info('s', 'm')).not.toThrow();
    expect(() => log.warn('s', 'm', undefined, undefined)).not.toThrow();
  });
});
