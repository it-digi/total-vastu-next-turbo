// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeSupabase } from '../../test-utils/supabase';

const mockAdmin = vi.fn();
const mockServer = vi.fn();
vi.mock('../supabase/admin', () => ({ createAdminClient: (...a: unknown[]) => mockAdmin(...a) }));
vi.mock('../supabase/server', () => ({ createClient: (...a: unknown[]) => mockServer(...a) }));

const env = { ...process.env };
beforeEach(() => {
  vi.resetModules();
  process.env = { ...env };
  for (const l of ['error', 'warn', 'info'] as const) vi.spyOn(console, l).mockImplementation(() => undefined);
});
const load = async (appEnv: string) => {
  process.env.APP_ENV = appEnv;
  process.env.DEV_OTP = '123456';
  return (await import('../auth/dev-auth')).devSignIn;
};

describe('devSignIn', () => {
  it('is unreachable in production and with a wrong code', async () => {
    expect(await (await load('production'))('+919876543210', '123456')).toEqual({ ok: false });
    vi.resetModules();
    expect(await (await load('development'))('+919876543210', '000000')).toEqual({ ok: false });
    expect(mockAdmin).not.toHaveBeenCalled();
  });
  it('creates a missing login, then signs in with a throw-away password', async () => {
    const admin = fakeSupabase({ tables: { profiles: { data: null } } });
    const server = fakeSupabase();
    mockAdmin.mockReturnValue(admin);
    mockServer.mockResolvedValue(server);
    expect(await (await load('development'))('+919876543210', '123456')).toEqual({ ok: true });
    expect(admin.auth.admin.createUser).toHaveBeenCalledWith(expect.objectContaining({ phone: '919876543210', email: '919876543210@dev-login.invalid' }));
    expect(server.auth.signInWithPassword).toHaveBeenCalled();
  });
  it('reuses an existing login', async () => {
    const admin = fakeSupabase({ tables: { profiles: { data: { id: 'p1' } } } });
    mockAdmin.mockReturnValue(admin);
    mockServer.mockResolvedValue(fakeSupabase());
    expect((await (await load('development'))('+919876543210', '123456')).ok).toBe(true);
    expect(admin.auth.admin.updateUserById).toHaveBeenCalledWith('p1', expect.objectContaining({ email_confirm: true }));
    expect(admin.auth.admin.createUser).not.toHaveBeenCalled();
  });
  it.each([
    ['the profile lookup fails', { tables: { profiles: { error: { message: 'x' } } } }, undefined],
    ['updating fails', { tables: { profiles: { data: { id: 'p' } } } }, 'updateUserById'],
    ['creating fails', { tables: { profiles: { data: null } } }, 'createUser'],
  ] as const)('fails closed when %s', async (_n, opts, failing) => {
    const admin = fakeSupabase(opts as never);
    if (failing) (admin.auth.admin as Record<string, ReturnType<typeof vi.fn>>)[failing]!.mockResolvedValue({ error: { message: 'x' } });
    mockAdmin.mockReturnValue(admin);
    mockServer.mockResolvedValue(fakeSupabase());
    expect(await (await load('development'))('+919876543210', '123456')).toEqual({ ok: false });
  });
  it('reports a failed password sign-in', async () => {
    mockAdmin.mockReturnValue(fakeSupabase({ tables: { profiles: { data: null } } }));
    const server = fakeSupabase();
    server.auth.signInWithPassword.mockResolvedValue({ error: { message: 'bad' } } as never);
    mockServer.mockResolvedValue(server);
    expect(await (await load('development'))('+919876543210', '123456')).toEqual({ ok: false });
  });
});
