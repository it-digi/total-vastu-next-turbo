// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { assertCentroid, detectCentroid } from '../centroid/client';
import { DUMMY_CENTROID_RESPONSE } from '../centroid/dummy';

describe('polyfills', () => {
  it('adds Promise.withResolvers and the ReadableStream async iterator when missing, and leaves them alone when present', async () => {
    const original = (Promise as unknown as { withResolvers?: unknown }).withResolvers;
    delete (Promise as unknown as { withResolvers?: unknown }).withResolvers;
    const proto = ReadableStream.prototype as unknown as Record<symbol, unknown>;
    const originalIter = proto[Symbol.asyncIterator];
    delete proto[Symbol.asyncIterator];
    const { ensureBrowserPolyfills } = await import('../polyfills');
    ensureBrowserPolyfills();
    const { promise, resolve } = (Promise as unknown as { withResolvers: <T>() => { promise: Promise<T>; resolve: (v: T) => void } }).withResolvers<number>();
    resolve(7);
    expect(await promise).toBe(7);
    const stream = new ReadableStream({ start(c) { c.enqueue('a'); c.enqueue('b'); c.close(); } });
    const chunks: string[] = [];
    for await (const c of stream as unknown as AsyncIterable<string>) chunks.push(c);
    expect(chunks).toEqual(['a', 'b']);
    const withResolvers = (Promise as unknown as { withResolvers: unknown }).withResolvers;
    ensureBrowserPolyfills();
    expect((Promise as unknown as { withResolvers: unknown }).withResolvers).toBe(withResolvers);
    if (original) (Promise as unknown as { withResolvers: unknown }).withResolvers = original;
    if (originalIter) proto[Symbol.asyncIterator] = originalIter;
  });
});

describe('detectCentroid', () => {
  it('posts the plan image and returns a usable answer', async () => {
    globalThis.fetch = vi.fn()
      .mockResolvedValueOnce(new Response(new Blob(['x']))) // the data URL
      .mockResolvedValueOnce(new Response(JSON.stringify(DUMMY_CENTROID_RESPONSE), { status: 200 })) as never;
    expect(await detectCentroid('data:image/png;base64,AAAA')).toMatchObject({ centroid: DUMMY_CENTROID_RESPONSE.centroid });
    const [url, init] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[1]!;
    expect(url).toBe('/api/centroid');
    expect((init.body as FormData).get('image')).toBeInstanceOf(Blob);
  });
  it('surfaces the service error, and a non-JSON failure by its status', async () => {
    globalThis.fetch = vi.fn()
      .mockResolvedValueOnce(new Response(new Blob(['x'])))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'down' }), { status: 502 })) as never;
    await expect(detectCentroid('data:x')).rejects.toThrow('down');
    globalThis.fetch = vi.fn().mockResolvedValueOnce(new Response(new Blob(['x']))).mockResolvedValueOnce(new Response('<html>', { status: 500 })) as never;
    await expect(detectCentroid('data:x')).rejects.toThrow('HTTP 500');
  });
  it('refuses an answer that would corrupt the plan', async () => {
    globalThis.fetch = vi.fn().mockResolvedValueOnce(new Response(new Blob(['x']))).mockResolvedValueOnce(new Response(JSON.stringify({ ...DUMMY_CENTROID_RESPONSE, boundary: [] }), { status: 200 })) as never;
    await expect(detectCentroid('data:x')).rejects.toThrow('unusable data');
    expect(() => assertCentroid(undefined as never)).toThrow();
  });
});
