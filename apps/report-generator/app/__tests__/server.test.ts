// @vitest-environment node
import { NextRequest } from 'next/server';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { fakeSupabase } from '../../test-utils/supabase';

const mockServer = vi.fn();
const mockAdmin = vi.fn();
const mockRequire = vi.fn();
const mockIsGenerator = vi.fn();
const mockDev = vi.fn();
const mockRegistered = vi.fn();
vi.mock('../../lib/supabase/server', () => ({ createClient: (...a: unknown[]) => mockServer(...a) }));
vi.mock('../../lib/supabase/admin', () => ({ createAdminClient: (...a: unknown[]) => mockAdmin(...a) }));
vi.mock('../../lib/auth/user', () => ({ requireGenerator: (...a: unknown[]) => mockRequire(...a), isGenerator: (...a: unknown[]) => mockIsGenerator(...a) }));
vi.mock('../../lib/auth/dev-auth', () => ({ devSignIn: (...a: unknown[]) => mockDev(...a) }));
vi.mock('../../lib/auth/registered', () => ({ isRegisteredStaff: (...a: unknown[]) => mockRegistered(...a) }));
vi.mock('next/navigation', () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
}));

import { GET as geocode } from '../api/geocode/route';
import { POST as centroid } from '../api/centroid/route';
import { POST as remedies } from '../api/remedies/route';
import { requestOtp, signOut, verifyOtp } from '../actions/auth';
import { claimTask, saveWorkspace, startPreparation, submitReport } from '../actions/tasks';

const UUID = '00000000-0000-4000-8000-000000000001';
const UUID2 = '00000000-0000-4000-8000-000000000002';
const env = { ...process.env };
const realFetch = globalThis.fetch;
beforeEach(() => {
  for (const l of ['error', 'warn', 'info'] as const) vi.spyOn(console, l).mockImplementation(() => undefined);
  mockRequire.mockResolvedValue({ id: 'g1', phoneLabel: 'x' });
  mockIsGenerator.mockResolvedValue(true);
});
afterEach(() => {
  process.env = { ...env };
  globalThis.fetch = realFetch;
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const form = (obj: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(obj)) f.set(k, v);
  return f;
};

describe('GET /api/geocode', () => {
  const get = (q?: string) => geocode(new Request(`http://x/api/geocode${q === undefined ? '' : `?q=${encodeURIComponent(q)}`}`));

  it('only report generators may use the geocoder', async () => {
    mockIsGenerator.mockResolvedValue(false);
    globalThis.fetch = vi.fn() as never;
    expect((await get('Jaipur')).status).toBe(403);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
  it.each([undefined, '', ' a '])('returns no results for a missing or too-short query (%j)', async (q) => {
    globalThis.fetch = vi.fn() as never;
    expect(await (await get(q)).json()).toEqual({ results: [] });
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
  it('maps Nominatim results', async () => {
    globalThis.fetch = vi.fn(async () => json([{ place_id: 1, display_name: 'Jaipur', lat: '26.9', lon: '75.8', type: 'city', importance: 0.7, extra: 'x' }])) as never;
    expect(await (await get('Jaipur')).json()).toEqual({ results: [{ place_id: 1, display_name: 'Jaipur', lat: '26.9', lon: '75.8', type: 'city', importance: 0.7 }] });
  });
  it('an empty Nominatim body is an empty list', async () => {
    globalThis.fetch = vi.fn(async () => json(null)) as never;
    expect(await (await get('Jaipur')).json()).toEqual({ results: [] });
  });
  it('falls back to Photon when Nominatim refuses', async () => {
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(json({}, 429))
      .mockResolvedValueOnce(json({ features: [{ properties: { osm_id: 5, name: 'Mohali', country: 'India' }, geometry: { coordinates: [76.7, 30.7] } }, { properties: {}, geometry: {} }] })) as never;
    const { results } = await (await get('Mohali')).json();
    expect(results[0]).toEqual({ place_id: 5, display_name: 'Mohali, India', lat: '30.7', lon: '76.7' });
    expect(results).toHaveLength(2);
  });
  it('Photon with no features, Photon down and a network error all give an empty list', async () => {
    globalThis.fetch = vi.fn().mockResolvedValueOnce(json({}, 500)).mockResolvedValueOnce(json({})) as never;
    expect(await (await get('Mohali')).json()).toEqual({ results: [] });
    globalThis.fetch = vi.fn().mockResolvedValueOnce(json({}, 500)).mockResolvedValueOnce(json({}, 500)) as never;
    expect(await (await get('Mohali')).json()).toEqual({ results: [] });
    globalThis.fetch = vi.fn(async () => {
      throw new Error('offline');
    }) as never;
    expect(await (await get('Mohali')).json()).toEqual({ results: [] });
  });
});

describe('POST /api/centroid', () => {
  const img = (file: File | string | null) => {
    const fd = new FormData();
    if (file !== null) fd.set('image', file);
    return new Request('http://x/api/centroid', { method: 'POST', body: fd });
  };
  const png = (size = 10, type = 'image/png') => new File([new Uint8Array(size)], 'p.png', { type });

  it('is for generators only', async () => {
    mockIsGenerator.mockResolvedValue(false);
    expect((await centroid(img(png()))).status).toBe(403);
  });
  it('serves the sample answer in mock mode without calling the service', async () => {
    process.env.CENTROID_API_MOCK = '1';
    globalThis.fetch = vi.fn() as never;
    const res = await centroid(img(null));
    expect((await res.json()).boundary.length).toBeGreaterThan(3);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
  it.each([
    ['not multipart', new Request('http://x', { method: 'POST', body: 'plain' }), 400],
    ['no image', img(null), 400],
    ['not an image', img(png(5, 'text/plain')), 400],
    ['over 15 MB', img(png(15 * 1024 * 1024 + 1)), 413],
  ])('rejects %s', async (_n, req, status) => {
    delete process.env.CENTROID_API_MOCK;
    expect((await centroid(req)).status).toBe(status);
  });
  it('forwards the image and relays the answer; an upstream error is a 502', async () => {
    delete process.env.CENTROID_API_MOCK;
    globalThis.fetch = vi.fn(async () => json({ centroid: { x: 1, y: 2 } })) as never;
    expect(await (await centroid(img(png()))).json()).toEqual({ centroid: { x: 1, y: 2 } });
    globalThis.fetch = vi.fn(async () => json({}, 500)) as never;
    expect((await centroid(img(png()))).status).toBe(502);
  });
  it('an unreachable service is a 502 that names the cause', async () => {
    delete process.env.CENTROID_API_MOCK;
    globalThis.fetch = vi.fn(async () => {
      throw Object.assign(new Error('fetch failed'), { cause: { code: 'ECONNREFUSED' } });
    }) as never;
    const res = await centroid(img(png()));
    expect(res.status).toBe(502);
    expect((await res.json()).error).toContain('ECONNREFUSED');
    globalThis.fetch = vi.fn(async () => {
      throw 'weird';
    }) as never;
    expect((await centroid(img(png()))).status).toBe(502);
  });
});

describe('POST /api/remedies', () => {
  const post = (body: unknown) => remedies(new NextRequest('http://x/api/remedies', { method: 'POST', body: JSON.stringify(body) }));

  it('is for generators only (it spends the AI budget)', async () => {
    mockIsGenerator.mockResolvedValue(false);
    globalThis.fetch = vi.fn() as never;
    expect((await post({})).status).toBe(403);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
  it('reports itself disabled, and misconfigured', async () => {
    delete process.env.NEXT_PUBLIC_AI_ENABLED;
    expect(await (await post({})).json()).toMatchObject({ enabled: false });
    process.env.NEXT_PUBLIC_AI_ENABLED = 'true';
    delete process.env.GROQ_API_KEY;
    expect((await post({})).status).toBe(500);
  });
  it('asks the model and returns remedies and a summary, tolerating fenced JSON', async () => {
    process.env.NEXT_PUBLIC_AI_ENABLED = 'true';
    process.env.GROQ_API_KEY = 'k';
    const content = '```json\n{"remedies":{"a":{"shortText":"s"}},"executiveSummary":"sum"}\n```';
    globalThis.fetch = vi.fn(async () => json({ choices: [{ message: { content } }] })) as never;
    const res = await post({ facingDirection: 'N', upBearing: 0, entryPada: 'P1', defects: [{}], zoneAnomalies: [{}] });
    expect(await res.json()).toEqual({ enabled: true, remedies: { a: { shortText: 's' } }, executiveSummary: 'sum' });
  });
  it('defaults missing fields', async () => {
    process.env.NEXT_PUBLIC_AI_ENABLED = 'true';
    process.env.GROQ_API_KEY = 'k';
    globalThis.fetch = vi.fn(async () => json({ choices: [{ message: { content: '{}' } }] })) as never;
    expect(await (await post({})).json()).toEqual({ enabled: true, remedies: {}, executiveSummary: '' });
  });
  it.each([
    ['the API errors', () => new Response('nope', { status: 500 })],
    ['the answer is empty', () => json({ choices: [] })],
    ['the answer is not JSON', () => json({ choices: [{ message: { content: 'sorry' } }] })],
  ])('a 500 when %s', async (_n, answer) => {
    process.env.NEXT_PUBLIC_AI_ENABLED = 'true';
    process.env.GROQ_API_KEY = 'k';
    globalThis.fetch = vi.fn(async () => answer()) as never;
    expect((await post({})).status).toBe(500);
  });
});

describe('auth actions', () => {
  const load = async (appEnv: string, otp?: string) => {
    vi.resetModules();
    process.env.APP_ENV = appEnv;
    if (otp) process.env.DEV_OTP = otp;
    else delete process.env.DEV_OTP;
    return import('../actions/auth');
  };
  it('requestOtp: invalid number, unregistered number, stubbed ok / off', async () => {
    const m = await load('development', '123456');
    expect(await m.requestOtp('123')).toEqual({ ok: false, error: 'invalid_phone' });
    mockRegistered.mockResolvedValue(false);
    expect(await m.requestOtp('9876543210')).toEqual({ ok: false, error: 'not_registered' });
    mockRegistered.mockResolvedValue(true);
    expect(await m.requestOtp('9876543210')).toEqual({ ok: true });
    expect(await (await load('staging')).requestOtp('9876543210')).toEqual({ ok: false, error: 'send_failed' });
  });
  it('requestOtp in production never creates an account and maps 429', async () => {
    mockRegistered.mockResolvedValue(true);
    const sb = fakeSupabase();
    mockServer.mockResolvedValue(sb);
    const m = await load('production');
    expect(await m.requestOtp('9876543210')).toEqual({ ok: true });
    expect(sb.auth.signInWithOtp).toHaveBeenCalledWith({ phone: '+919876543210', options: { shouldCreateUser: false } });
    sb.auth.signInWithOtp.mockResolvedValue({ error: { status: 429, message: 'x' } } as never);
    expect(await m.requestOtp('9876543210')).toEqual({ ok: false, error: 'rate_limited' });
    sb.auth.signInWithOtp.mockResolvedValue({ error: { status: 500, message: 'x' } } as never);
    expect(await m.requestOtp('9876543210')).toEqual({ ok: false, error: 'send_failed' });
  });
  it('verifyOtp: bad input; stubbed sign-in only for registered staff; production verifies the SMS code', async () => {
    const m = await load('development', '123456');
    expect(await m.verifyOtp('123', '123456')).toEqual({ ok: false, error: 'bad_code' });
    expect(await m.verifyOtp('9876543210', 'abc')).toEqual({ ok: false, error: 'bad_code' });
    mockRegistered.mockResolvedValue(false);
    expect(await m.verifyOtp('9876543210', '123456')).toEqual({ ok: false, error: 'bad_code' });
    mockRegistered.mockResolvedValue(true);
    mockDev.mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: false });
    expect(await m.verifyOtp('9876543210', '123456')).toEqual({ ok: true });
    expect(await m.verifyOtp('9876543210', '123456')).toEqual({ ok: false, error: 'bad_code' });

    const sb = fakeSupabase();
    mockServer.mockResolvedValue(sb);
    const p = await load('production');
    expect(await p.verifyOtp('9876543210', '123456')).toEqual({ ok: true });
    sb.auth.verifyOtp.mockResolvedValue({ error: { message: 'expired' } } as never);
    expect(await p.verifyOtp('9876543210', '123456')).toEqual({ ok: false, error: 'bad_code' });
  });
  it('signOut ends the session and goes to sign-in', async () => {
    const sb = fakeSupabase();
    mockServer.mockResolvedValue(sb);
    await expect(signOut()).rejects.toThrow('NEXT_REDIRECT:/sign-in');
    expect(sb.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
  });
});

describe('task actions', () => {
  describe('claimTask', () => {
    const claim = (orderId: string) => claimTask(form({ orderId }));
    it('ignores a malformed id', async () => {
      await expect(claim('nope')).rejects.toThrow('NEXT_REDIRECT:/');
      expect(mockRequire).not.toHaveBeenCalled();
    });
    it('claims, starts verification and opens the workspace', async () => {
      const sb = fakeSupabase();
      mockServer.mockResolvedValue(sb);
      await expect(claim(UUID)).rejects.toThrow(`NEXT_REDIRECT:/tasks/${UUID}`);
      expect(sb.rpc).toHaveBeenCalledWith('claim_order', { p_order: UUID });
      expect(sb.rpc).toHaveBeenCalledWith('staff_set_order_status', { p_order: UUID, p_status: 'data_verification' });
    });
    it('explains a lost race', async () => {
      mockServer.mockResolvedValue(fakeSupabase({ rpc: { claim_order: { error: { message: 'already_assigned' } } } }));
      await expect(claim(UUID)).rejects.toThrow(`NEXT_REDIRECT:/?error=${encodeURIComponent('Another report generator already took this order.')}`);
    });
    it('an order that is already past "paid" is simply opened', async () => {
      mockServer.mockResolvedValue(fakeSupabase({ rpc: { staff_set_order_status: { error: { message: 'invalid_order_transition' } } } }));
      await expect(claim(UUID)).rejects.toThrow(`NEXT_REDIRECT:/tasks/${UUID}`);
    });
    it('any other failure to start verification is reported', async () => {
      mockServer.mockResolvedValue(fakeSupabase({ rpc: { staff_set_order_status: { error: { message: 'boom' } } } }));
      await expect(claim(UUID)).rejects.toThrow('NEXT_REDIRECT:/?error=Something%20went%20wrong');
    });
  });

  describe('startPreparation', () => {
    it('rejects an unknown order', async () => expect(await startPreparation('x')).toEqual({ ok: false, error: 'Unknown order.' }));
    it('moves data_verification to report_preparation', async () => {
      const sb = fakeSupabase();
      mockServer.mockResolvedValue(sb);
      expect(await startPreparation(UUID)).toEqual({ ok: true });
      expect(sb.rpc).toHaveBeenCalledWith('staff_set_order_status', { p_order: UUID, p_status: 'report_preparation', p_note: 'Data verified' });
    });
    it.each([
      ['invalid_order_transition', "The order isn't in the right stage for that."],
      ['forbidden', "You aren't assigned to this order."],
      ['whatever', 'Something went wrong. Please try again.'],
    ])('maps %s', async (code, text) => {
      mockServer.mockResolvedValue(fakeSupabase({ rpc: { staff_set_order_status: { error: { message: code } } } }));
      expect(await startPreparation(UUID)).toEqual({ ok: false, error: text });
    });
  });

  describe('saveWorkspace', () => {
    const input = { orderId: UUID, floorKey: UUID2, page: 1, geometry: { plot: [] }, review: null };
    it.each([
      ['a bad order id', { ...input, orderId: 'x' }],
      ['a page below 1', { ...input, page: 0 }],
      ['a page above 500', { ...input, page: 501 }],
      ['a fractional page', { ...input, page: 1.5 }],
      ['geometry that is not an object', { ...input, geometry: 'x' }],
    ])('rejects %s', async (_n, bad) => {
      expect(await saveWorkspace(bad as never)).toEqual({ ok: false, error: 'Invalid workspace data.' });
      expect(mockServer).not.toHaveBeenCalled();
    });
    it('saves through the SQL function', async () => {
      const sb = fakeSupabase();
      mockServer.mockResolvedValue(sb);
      expect(await saveWorkspace(input)).toEqual({ ok: true });
      expect(sb.rpc).toHaveBeenCalledWith('save_report_workspace', { p_order: UUID, p_floor: UUID2, p_geometry: { plot: [] }, p_review: null, p_page: 1 });
    });
    it('says when editing is locked', async () => {
      mockServer.mockResolvedValue(fakeSupabase({ rpc: { save_report_workspace: { error: { message: 'workspace_locked' } } } }));
      expect(await saveWorkspace(input)).toEqual({ ok: false, error: "This order isn't open for editing." });
    });
  });

  describe('submitReport', () => {
    const input = { orderId: UUID, path: `${UUID}/r.pdf`, size: 1000, pages: 6, analysis: { a: 1 }, directions: [{ direction: 'N', note: 'n' }], remedies: [{ title: 't', detail: 'd' }], notes: '  hi ' };
    it.each([
      ['a bad order id', { ...input, orderId: 'x' }],
      ['an empty file', { ...input, size: 0 }],
      ['a file over 50 MB', { ...input, size: 50 * 1024 * 1024 + 1 }],
      ['no pages', { ...input, pages: 0 }],
      ['101 directions', { ...input, directions: Array.from({ length: 101 }, () => ({ direction: 'N', note: 'n' })) }],
      ['a note over 600 characters', { ...input, directions: [{ direction: 'N', note: 'x'.repeat(601) }] }],
      ['201 remedies', { ...input, remedies: Array.from({ length: 201 }, () => ({ title: 't', detail: 'd' })) }],
      ['notes over 1000 characters', { ...input, notes: 'x'.repeat(1001) }],
    ])('rejects %s', async (_n, bad) => {
      expect(await submitReport(bad as never)).toEqual({ ok: false, error: 'Invalid report data.' });
    });
    it('delivers, trimming the note and omitting an empty one', async () => {
      const sb = fakeSupabase();
      mockServer.mockResolvedValue(sb);
      expect(await submitReport(input)).toEqual({ ok: true });
      expect(sb.rpc).toHaveBeenCalledWith('deliver_generated_report', expect.objectContaining({ p_order: UUID, p_pages: 6, p_notes: 'hi' }));
      await submitReport({ ...input, notes: '   ' });
      expect(sb.rpc).toHaveBeenLastCalledWith('deliver_generated_report', expect.objectContaining({ p_notes: undefined }));
    });
    it('says when the order is not in preparation', async () => {
      mockServer.mockResolvedValue(fakeSupabase({ rpc: { deliver_generated_report: { error: { message: 'order_not_in_preparation' } } } }));
      expect(await submitReport(input)).toEqual({ ok: false, error: 'The report can only be delivered while it is being prepared.' });
    });
    it('says when another generator already took the order, and when the claim is no longer possible', async () => {
      mockServer.mockResolvedValue(fakeSupabase({ rpc: { deliver_generated_report: { error: { message: 'order_not_claimable' } } } }));
      expect(await submitReport(input)).toEqual({ ok: false, error: "This order can't be claimed any more." });
    });
  });
});
