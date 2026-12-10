// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { geometry, methodology, reportModel } from '../../test-utils/report-fixtures';
import { generateCompositeOverlay } from '../upload/composite-overlay';
import { compositeAllReportPages, renderChartToDataUrl } from '../upload/composite-report-pages';
import { loadPlanImage, renderImage } from '../upload/process-file';

class FakeImage {
  onload: () => void = () => undefined;
  onerror: () => void = () => undefined;
  crossOrigin = '';
  width = 100;
  height = 100;
  set src(v: string) {
    queueMicrotask(() => this.onload());
  }
}
let blobs: Blob[] = [];
beforeEach(() => {
  blobs = [];
  vi.stubGlobal('Image', FakeImage);
  vi.stubGlobal('fetch', vi.fn(async () => new Response('<svg><g/></svg>')));
  URL.createObjectURL = vi.fn((b: Blob) => (blobs.push(b), 'blob:svg'));
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(CanvasRenderingContext2D.prototype, 'drawImage').mockImplementation(() => undefined);
});
afterEach(() => vi.unstubAllGlobals());

const bitmap = (width: number, height: number) => vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width, height, close: vi.fn() })));
const svgOf = (i = 0) => (blobs[i] as Blob & { text?: () => Promise<string> }).text?.() ?? new Response(blobs[i]).text();

describe('renderImage scaling bounds', () => {
  it.each([
    ['exactly the 4096 limit', 4096, 4096, 4096, 4096],
    ['one pixel over on the long side', 4097, 100, 4096, 100],
    ['a tall photo', 1000, 8192, 500, 4096],
    ['a 1 x 1 image', 1, 1, 1, 1],
    ['a small image is never upscaled', 10, 20, 10, 20],
    ['a square 10 000 px scan', 10_000, 10_000, 4096, 4096],
    ['a panorama', 16_384, 1_000, 4096, 250],
  ])('%s', async (_n, w, h, outW, outH) => {
    bitmap(w, h);
    const r = await renderImage(new ArrayBuffer(8), 'image/png');
    expect([r.canvas.width, r.canvas.height]).toEqual([outW, outH]);
    expect(r.dataUrl).toMatch(/^data:image\/png/);
  });
  it('always closes the bitmap, and hands the buffer to the right MIME type', async () => {
    const close = vi.fn();
    const create = vi.fn(async (_b: Blob) => ({ width: 5, height: 5, close }));
    vi.stubGlobal('createImageBitmap', create);
    await renderImage(new ArrayBuffer(8), 'image/webp');
    expect(close).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0]![0].type).toBe('image/webp');
  });
  it('a decode failure propagates and does not produce a blank canvas', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn(async () => Promise.reject(new Error('The source image could not be decoded'))));
    await expect(renderImage(new ArrayBuffer(0), 'image/png')).rejects.toThrow('could not be decoded');
  });
  // BUG: lib/upload/process-file.ts:~70-71. Math.round on the short side gives a 0px canvas for an extreme strip
  // (e.g. 100 000 x 1 scan -> 4096 x 0), whose dataUrl is the unusable "data:,". Suggested fix: Math.max(1, Math.round(...)).
  it.fails('an extreme strip image keeps a canvas of at least 1 px on both sides', async () => {
    bitmap(100_000, 1);
    const r = await renderImage(new ArrayBuffer(8), 'image/png');
    expect(r.canvas.height).toBeGreaterThanOrEqual(1);
  });
});

describe('loadPlanImage for rasters', () => {
  it.each([[-5], [0], [1], [2], [999], [1e9]])('a raster ignores the requested page (%s) and reports page 1', async (page) => {
    bitmap(300, 200);
    const r = await loadPlanImage(new ArrayBuffer(8), 'image/jpeg', page);
    expect(r).toMatchObject({ width: 300, height: 200, selectedPage: 1, pageCount: 1, sourceType: 'approved_map' });
  });
  it.each([['application/x-unknown'], [''], ['text/plain']])('an unrecognised type %j is treated as an image, not a PDF', async (mime) => {
    bitmap(30, 20);
    expect((await loadPlanImage(new ArrayBuffer(8), mime, 1)).pageCount).toBe(1);
  });
  it('the PDF type check is exact: "application/PDF" goes down the image path', async () => {
    bitmap(30, 20);
    expect((await loadPlanImage(new ArrayBuffer(8), 'application/PDF', 1)).selectedPage).toBe(1);
  });
});

describe('generateCompositeOverlay export sizing', () => {
  const size = async (w: number, h: number, edge?: number) => {
    const spy = vi.spyOn(document, 'createElement');
    await generateCompositeOverlay('data:plan', w, h, geometry, methodology, undefined, edge);
    const canvas = spy.mock.results.map((r) => r.value).find((el) => el instanceof HTMLCanvasElement) as HTMLCanvasElement;
    spy.mockRestore();
    return [canvas.width, canvas.height];
  };
  it.each([
    ['a landscape plan', 1800, 1200, undefined, [2000, 1333]],
    ['a portrait plan', 1200, 1800, undefined, [1333, 2000]],
    ['a square plan', 1000, 1000, undefined, [2000, 2000]],
    ['a custom long edge', 1800, 1200, 500, [500, 333]],
    ['a 1 px long edge', 1800, 1200, 1, [1, 1]],
    ['a very wide strip', 20_000, 100, undefined, [2000, 10]],
  ] as [string, number, number, number | undefined, [number, number]][])('%s', async (_n, w, h, edge, out) => {
    expect(await size(w, h, edge)).toEqual(out);
  });
  it('the long edge always equals the target for any aspect ratio', async () => {
    for (const [w, h] of [[640, 480], [480, 640], [3000, 3001], [3001, 3000]]) {
      const [cw, ch] = await size(w, h, 1000);
      expect(Math.max(cw, ch)).toBe(1000);
    }
  });
  it('the SVG overlay is scaled to the export size and carries the plot outline', async () => {
    await generateCompositeOverlay('data:plan', 1200, 1800, geometry, methodology);
    const svg = await svgOf();
    expect(svg).toContain('width="1333"');
    expect(svg).toContain('<polygon');
  });
  it('an empty plot draws no outline polygon', async () => {
    await generateCompositeOverlay('data:plan', 1200, 1800, { ...geometry, plot: [] }, methodology);
    expect(await svgOf()).not.toContain('<polygon');
  });
  it('a plot with fewer than three points draws no outline polygon', async () => {
    await generateCompositeOverlay('data:plan', 1200, 1800, { ...geometry, plot: geometry.plot.slice(0, 2) }, methodology);
    expect(await svgOf()).not.toContain('<polygon');
  });
  it('an unset orientation draws no wedge paths', async () => {
    await generateCompositeOverlay('data:plan', 1200, 1800, { ...geometry, upBearing: null as never }, methodology, new Set(['sectors']));
    expect(await svgOf()).not.toContain('<path');
  });
  it('an empty layer set still yields a PNG, with no wheel primitives', async () => {
    expect(await generateCompositeOverlay('data:plan', 1200, 1800, geometry, methodology, new Set())).toMatch(/^data:image\/png/);
    expect(await svgOf()).not.toContain('<circle');
  });
  it('object URLs are revoked after use, even on the happy path only once', async () => {
    await generateCompositeOverlay('data:plan', 1200, 1800, geometry, methodology);
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1);
  });
});

describe('renderChartToDataUrl edge cases', () => {
  const chart = reportModel.pages.zonesAreaAnalysis16.chart;
  const withBars = (bars: unknown[]) => ({ ...chart, bars }) as typeof chart;
  const bar = (over: Record<string, unknown>) => ({ ...chart.bars[0], ...over });

  it.each([
    ['no bars', []],
    ['a single bar', [bar({})]],
    ['a zero-value bar', [bar({ value: 0 })]],
    ['a negative bar', [bar({ value: -5 })]],
    ['a huge bar', [bar({ value: 1e12 })]],
    ['a missing colour', [bar({ color: undefined })]],
    ['40 bars (rotated labels, small font)', Array.from({ length: 40 }, (_, i) => bar({ label: `Z${i}`, value: i }))],
  ])('draws %s without throwing', async (_n, bars) => {
    expect(await renderChartToDataUrl(withBars(bars))).toMatch(/^data:image\/png/);
  });
  it('NaN thresholds do not crash the renderer', async () => {
    const nan = { label: 'x', value: NaN, color: '#000' };
    const c = { ...chart, thresholds: { ...chart.thresholds, min: nan, avg: nan, max: nan } };
    await expect(renderChartToDataUrl(c)).resolves.toMatch(/^data:image\/png/);
  });
  it('escapes markup in labels so the SVG stays well formed', async () => {
    await renderChartToDataUrl(withBars([bar({ label: '<script>alert(1)</script>&"\'', code: 'X' })]));
    const svg = await svgOf();
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('&lt;script&gt;alert(1)&lt;/script&gt;&amp;&quot;&apos;');
  });
  it('falls back to the bar code when the label is empty', async () => {
    await renderChartToDataUrl(withBars([bar({ label: '', code: 'NNE-CODE' })]));
    expect(await svgOf()).toContain('NNE-CODE');
  });
  it('sizes the canvas as requested', async () => {
    const spy = vi.spyOn(document, 'createElement');
    await renderChartToDataUrl(chart, 321, 123);
    const canvas = spy.mock.results.map((r) => r.value).find((el) => el instanceof HTMLCanvasElement) as HTMLCanvasElement;
    expect([canvas.width, canvas.height]).toEqual([321, 123]);
  });
  it('without a DOM (server side) it returns an empty string instead of throwing', async () => {
    vi.stubGlobal('document', undefined);
    expect(await renderChartToDataUrl(chart)).toBe('');
  });
  it('a missing 2D context returns an empty string', async () => {
    const spy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    expect(await renderChartToDataUrl(chart)).toBe('');
    spy.mockRestore();
  });
  it('a chart whose SVG fails to load rejects with a clear message', async () => {
    class Broken extends FakeImage {
      set src(_v: string) {
        queueMicrotask(() => this.onerror());
      }
    }
    vi.stubGlobal('Image', Broken);
    await expect(renderChartToDataUrl(chart)).rejects.toThrow('Failed to load chart SVG');
  });
});

describe('compositeAllReportPages edge cases', () => {
  it('survives a zero-sized plan', async () => {
    const out = await compositeAllReportPages({ imageWidth: 0, imageHeight: 0, geometry, methodology, reportModel });
    expect(out).toBeTruthy();
  });
  it('survives an empty plot and a bearing-less geometry', async () => {
    const out = await compositeAllReportPages({ imageWidth: 800, imageHeight: 600, geometry: { ...geometry, plot: [], upBearing: null as never }, methodology, reportModel });
    expect(Object.keys(out).length).toBeGreaterThan(0);
  });
});
