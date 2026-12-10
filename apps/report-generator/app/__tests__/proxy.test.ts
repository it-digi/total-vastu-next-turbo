// @vitest-environment node
import { NextRequest } from 'next/server';
import { describe, expect, it, vi } from 'vitest';

const mockGetUser = vi.fn();
vi.mock('@supabase/ssr', () => ({
  createServerClient: vi.fn((_u: string, _k: string, opts: { cookies: { getAll: () => unknown; setAll: (c: unknown[], h: Record<string, string>) => void } }) => {
    opts.cookies.getAll();
    opts.cookies.setAll([{ name: 'sb', value: 'v', options: {} }], { 'Cache-Control': 'private, no-store' });
    return { auth: { getUser: mockGetUser } };
  }),
}));

import { AuthRetryableFetchError } from '@supabase/supabase-js';
import { config, proxy } from '../../proxy';

const run = (path: string, signedIn: boolean) => {
  mockGetUser.mockResolvedValue({ data: { user: signedIn ? { id: 'u' } : null } });
  return proxy(new NextRequest(`http://localhost:4003${path}`));
};

describe('proxy', () => {
  it.each(['/', '/tasks/abc', '/api/centroid', '/no-access'])('sends an anonymous visitor from %s to sign-in, remembering the path', async (path) => {
    const res = await run(`${path}?x=1`, false);
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe(`http://localhost:4003/sign-in?next=${encodeURIComponent(`${path}?x=1`)}`);
  });
  it('anonymous visitors can reach the sign-in pages', async () => {
    expect((await run('/sign-in', false)).status).toBe(200);
    expect((await run('/sign-in/verify?phone=1', false)).status).toBe(200);
  });
  it('a signed-in visitor leaves sign-in for ?next, or the queue when it is unsafe', async () => {
    expect((await run('/sign-in?next=/tasks/1', true)).headers.get('location')).toBe('http://localhost:4003/tasks/1');
    expect((await run('/sign-in?next=//evil.com', true)).headers.get('location')).toBe('http://localhost:4003/');
  });
  it('a signed-in visitor passes through', async () => {
    expect((await run('/tasks/1', true)).status).toBe(200);
  });
  it('never caches a response that carries a refreshed session cookie', async () => {
    expect((await run('/tasks/1', true)).headers.get('cache-control')).toBe('private, no-store');
    expect((await run('/tasks/1', false)).headers.get('cache-control')).toBe('private, no-store');
  });
  describe('when the auth server is unreachable', () => {
    const down = (path: string) => {
      mockGetUser.mockResolvedValue({ data: { user: null }, error: new AuthRetryableFetchError('fetch failed', 0) });
      return proxy(new NextRequest(`http://localhost:4003${path}`));
    };
    it('asks to retry instead of signing the visitor out', async () => {
      const res = await down('/tasks/1');
      expect(res.status).toBe(503);
      expect(res.headers.get('retry-after')).toBe('5');
      expect(res.headers.get('location')).toBeNull();
    });
    it('still serves the sign-in page', async () => {
      expect((await down('/sign-in')).status).toBe(200);
    });
    it('a rejected session (not a network error) still goes to sign-in', async () => {
      mockGetUser.mockResolvedValue({ data: { user: null }, error: { name: 'AuthApiError', status: 400 } });
      expect((await proxy(new NextRequest('http://localhost:4003/tasks/1'))).status).toBe(307);
    });
  });
  it('does not run for static assets', () => {
    const re = new RegExp(`^${config.matcher[0]}$`);
    expect(re.test('/logo.png')).toBe(false);
    expect(re.test('/_next/static/x.js')).toBe(false);
    expect(re.test('/tasks/1')).toBe(true);
  });
});
