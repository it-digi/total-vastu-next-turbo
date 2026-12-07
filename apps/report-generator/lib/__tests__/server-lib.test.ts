// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeSupabase } from '../../test-utils/supabase';

const mockServer = vi.fn();
const mockAdmin = vi.fn();
vi.mock('../supabase/server', () => ({ createClient: (...a: unknown[]) => mockServer(...a) }));
vi.mock('../supabase/admin', () => ({ createAdminClient: (...a: unknown[]) => mockAdmin(...a) }));
vi.mock('next/navigation', () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));
vi.mock('next/headers', () => ({ cookies: vi.fn(async () => ({ getAll: () => [{ name: 'a', value: '1' }], set: vi.fn() })) }));

const env = { ...process.env };
beforeEach(() => {
  vi.resetModules();
  process.env = { ...env };
  for (const l of ['error', 'warn', 'info'] as const) vi.spyOn(console, l).mockImplementation(() => undefined);
});

describe('requireGenerator / isGenerator', () => {
  const sb = (opts: Parameters<typeof fakeSupabase>[0], role: boolean) => {
    const s = fakeSupabase(opts);
    s.rpc.mockReturnValue(Promise.resolve({ data: role, error: null }) as never);
    mockServer.mockResolvedValue(s);
  };
  it('sends a signed-out visitor to sign-in with the return path', async () => {
    const { requireGenerator } = await import('../auth/user');
    sb({ userId: null }, false);
    await expect(requireGenerator('/tasks/1')).rejects.toThrow('NEXT_REDIRECT:/sign-in?next=%2Ftasks%2F1');
  });
  it('sends a signed-in non-generator to /no-access', async () => {
    const { requireGenerator } = await import('../auth/user');
    sb({}, false);
    await expect(requireGenerator()).rejects.toThrow('NEXT_REDIRECT:/no-access');
  });
  it('returns the generator with a masked phone label', async () => {
    const { requireGenerator } = await import('../auth/user');
    sb({}, true);
    expect(await requireGenerator()).toEqual({ id: 'user-1', phoneLabel: '+91 •••••-••210' });
  });
  it('a user with no phone is just "Signed in"', async () => {
    const { requireGenerator } = await import('../auth/user');
    const s = fakeSupabase({});
    s.auth.getUser.mockResolvedValue({ data: { user: { id: 'u', phone: '' } }, error: null } as never);
    s.rpc.mockReturnValue(Promise.resolve({ data: true, error: null }) as never);
    mockServer.mockResolvedValue(s);
    expect((await requireGenerator()).phoneLabel).toBe('Signed in');
  });
  it('isGenerator answers from the role check', async () => {
    const { isGenerator } = await import('../auth/user');
    sb({}, true);
    expect(await isGenerator()).toBe(true);
    sb({}, false);
    expect(await isGenerator()).toBe(false);
  });
});

describe('isRegisteredStaff', () => {
  it('is true only for a known phone that holds the report_generator role', async () => {
    const { isRegisteredStaff } = await import('../auth/registered');
    mockAdmin.mockReturnValue(fakeSupabase({ tables: { profiles: { data: { id: 'p' } }, user_roles: { data: { role: 'report_generator' } } } }));
    expect(await isRegisteredStaff('+919876543210')).toBe(true);
    mockAdmin.mockReturnValue(fakeSupabase({ tables: { profiles: { data: { id: 'p' } }, user_roles: { data: null } } }));
    expect(await isRegisteredStaff('+919876543210')).toBe(false);
    mockAdmin.mockReturnValue(fakeSupabase({ tables: { profiles: { data: null } } }));
    expect(await isRegisteredStaff('+919876543210')).toBe(false);
  });
});

describe('auth helpers', () => {
  it('phone and redirect helpers', async () => {
    const { toE164, maskPhone } = await import('../auth/phone');
    const { safeNext, signInUrl } = await import('../auth/redirect');
    expect(toE164('98765 43210')).toBe('+919876543210');
    expect(toE164('12345')).toBeNull();
    expect(maskPhone('+919876543210')).toBe('+91 •••••-••210');
    expect(safeNext('/tasks/1')).toBe('/tasks/1');
    for (const bad of [null, '', '//evil.com', '/\\evil.com', '/sign-in', 'x']) expect(safeNext(bad)).toBe('/');
    expect(signInUrl('/a b')).toBe('/sign-in?next=%2Fa%20b');
  });
  it('isUuid', async () => {
    const { isUuid } = await import('../uuid');
    expect(isUuid('00000000-0000-4000-8000-000000000000')).toBe(true);
    expect(isUuid('x')).toBe(false);
  });
});

describe('app-env', () => {
  const load = async (e: Record<string, string | undefined>) => {
    vi.resetModules();
    for (const k of ['APP_ENV', 'NODE_ENV', 'DEV_OTP']) delete process.env[k];
    Object.assign(process.env, e);
    return import('../app-env');
  };
  it('development is stubbed with the default code', async () => {
    const m = await load({ APP_ENV: 'development' });
    expect([m.stubServices, m.DEV_OTP, m.devLoginEnabled]).toEqual([true, '123456', true]);
  });
  it('staging needs an explicit code', async () => {
    expect((await load({ APP_ENV: 'staging' })).devLoginEnabled).toBe(false);
    expect((await load({ APP_ENV: 'staging', DEV_OTP: '777777' })).DEV_OTP).toBe('777777');
  });
  it('production stubs nothing and ignores DEV_OTP; an unknown env fails closed on a production build', async () => {
    const m = await load({ APP_ENV: 'production', DEV_OTP: '123456' });
    expect([m.stubServices, m.DEV_OTP]).toEqual([false, undefined]);
    expect((await load({ NODE_ENV: 'production' })).APP_ENV).toBe('production');
    expect((await load({ NODE_ENV: 'development' })).APP_ENV).toBe('development');
  });
});

describe('logger', () => {
  it('fail-style logging: readable in development, one JSON line in production', async () => {
    process.env.APP_ENV = 'development';
    let { log } = await import('../logger');
    log.error('s', 'm', { a: 1 }, new Error('boom'));
    log.warn('s', 'm', undefined, 'plain');
    log.info('s', 'm', { b: 2 });
    expect(console.error).toHaveBeenCalledWith('[s] m', expect.objectContaining({ a: 1, error: expect.objectContaining({ message: 'boom' }) }));
    vi.resetModules();
    process.env.APP_ENV = 'production';
    ({ log } = await import('../logger'));
    log.info('s', 'm', { b: 2 });
    expect(JSON.parse((console.info as ReturnType<typeof vi.fn>).mock.calls.at(-1)![0])).toMatchObject({ level: 'info', scope: 's', b: 2 });
    log.error('s', 'm', undefined, null);
    log.error('s', 'm', undefined, { code: 'x' });
  });
});

describe('supabase env and clients', () => {
  it('fails loudly without config', async () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    await expect(import('../supabase/env')).rejects.toThrow('Missing environment variable NEXT_PUBLIC_SUPABASE_URL');
  });
  it('the admin client needs the secret key', async () => {
    vi.doUnmock('../supabase/admin');
    vi.resetModules();
    delete process.env.SUPABASE_SECRET_KEY;
    const { createAdminClient } = await import('../supabase/admin');
    expect(() => createAdminClient()).toThrow('Missing environment variable SUPABASE_SECRET_KEY');
    process.env.SUPABASE_SECRET_KEY = 'secret';
    expect(createAdminClient()).toBeTruthy();
  });
  it('the browser client builds from the public config', async () => {
    const { createClient } = await import('../supabase/client');
    expect(createClient()).toBeTruthy();
  });
  it('the server client reads cookies and tolerates read-only writes', async () => {
    vi.doUnmock('../supabase/server');
    vi.resetModules();
    const captured: { cookies?: { getAll: () => unknown; setAll: (c: unknown[]) => void } } = {};
    vi.doMock('@supabase/ssr', () => ({
      createServerClient: (_u: string, _k: string, o: typeof captured) => ((captured.cookies = o.cookies), {}),
    }));
    const { createClient } = await import('../supabase/server');
    await createClient();
    expect(captured.cookies!.getAll()).toEqual([{ name: 'a', value: '1' }]);
    expect(() => captured.cookies!.setAll([{ name: 'b', value: '2', options: {} }])).not.toThrow();
    vi.doUnmock('@supabase/ssr');
  });
});
