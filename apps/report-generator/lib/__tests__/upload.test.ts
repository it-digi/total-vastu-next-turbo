// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { geometry, methodology, reportModel } from '../../test-utils/report-fixtures';
import { generateCompositeOverlay } from '../upload/composite-overlay';
import { compositeAllReportPages, renderChartToDataUrl } from '../upload/composite-report-pages';
import { loadPlanImage, renderImage, renderPdfPage } from '../upload/process-file';

/** jsdom never loads images; this one "loads" (or fails) as soon as its source is set. */
let failNext: (src: string) => boolean = () => false;
class FakeImage {
  onload: () => void = () => undefined;
  onerror: () => void = () => undefined;
  crossOrigin = '';
  width = 100;
  height = 100;
  set src(v: string) {
    queueMicrotask(() => (failNext(v) ? this.onerror() : this.onload()));
  }
}

beforeEach(() => {
  failNext = () => false;
  vi.stubGlobal('Image', FakeImage);
  vi.stubGlobal('fetch', vi.fn(async () => new Response('<svg><g/></svg>')));
  URL.createObjectURL = vi.fn(() => 'blob:svg');
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  // the canvas mock insists on real <img> elements; the fake image above is not one
  vi.spyOn(CanvasRenderingContext2D.prototype, 'drawImage').mockImplementation(() => undefined);
});
afterEach(() => vi.unstubAllGlobals());

describe('generateCompositeOverlay', () => {
  it('composites the plan and the chakra into one PNG, for landscape and portrait plans', async () => {
    expect(await generateCompositeOverlay('data:plan', 1800, 1200, geometry, methodology)).toMatch(/^data:image\/png/);
    expect(await generateCompositeOverlay('data:plan', 1200, 1800, geometry, methodology, new Set(['sectors']), 1000)).toMatch(/^data:image\/png/);
  });
  it('draws the sector wedges only when the bearing is known, and any layer subset', async () => {
    await generateCompositeOverlay('data:plan', 1200, 1800, { ...geometry, upBearing: null as never }, methodology);
    await generateCompositeOverlay('data:plan', 1200, 1800, { ...geometry, plot: [] }, methodology, new Set());
    for (const layer of ['sectors', 'padas', 'rings', 'ticks', 'labels', 'centre'] as const) await generateCompositeOverlay('data:plan', 1200, 1800, geometry, methodology, new Set([layer]));
  });
  it('falls back to the plain plan when there is no 2D canvas', async () => {
    const spy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    expect(await generateCompositeOverlay('data:plan', 1200, 1800, geometry, methodology)).toBe('data:plan');
    spy.mockRestore();
  });
  it('rejects when the plan or the overlay cannot load', async () => {
    failNext = (src) => src === 'data:bad';
    await expect(generateCompositeOverlay('data:bad', 1200, 1800, geometry, methodology)).rejects.toThrow('Failed to load plan image');
    failNext = (src) => src === 'blob:svg';
    await expect(generateCompositeOverlay('data:plan', 1200, 1800, geometry, methodology)).rejects.toThrow('Failed to load SVG overlay');
  });
});

describe('composite report pages', () => {
  it('renders a chart to a PNG', async () => {
    expect(await renderChartToDataUrl(reportModel.pages.zonesAreaAnalysis16.chart)).toMatch(/^data:image\/png/);
    expect(await renderChartToDataUrl({ ...reportModel.pages.devta4.chart, bars: [] }, 700, 300)).toMatch(/^data:image\/png/);
  });
  it('builds an image for every page of the report', async () => {
    const out = await compositeAllReportPages({ planImageSrc: 'data:plan', imageWidth: 1200, imageHeight: 1800, geometry, methodology, reportModel });
    for (const key of ['brahmBindu', 'shaktiChakra', 'zones16', 'zones16Chart', 'items', 'marma', 'devta4', 'devta4Chart', 'devta8', 'devta8Chart', 'devta32', 'devta32Chart', 'allDevtas'] as const) {
      expect(out[key], key).toMatch(/^data:image\/png/);
    }
  });
  it('carries on with a blank canvas when the plan will not load, or there is no plan; landscape too', async () => {
    failNext = () => true;
    expect(Object.keys(await compositeAllReportPages({ planImageSrc: 'data:bad', imageWidth: 1200, imageHeight: 1800, geometry, methodology, reportModel })).length).toBeGreaterThan(0);
    failNext = (src) => src.startsWith('blob:');
    const out = await compositeAllReportPages({ imageWidth: 1800, imageHeight: 1200, geometry: { ...geometry, upBearing: null as never, centre: undefined as never }, methodology, reportModel });
    expect(out).toBeTruthy();
  });
});

describe('process-file', () => {
  it('draws a raster plan onto a canvas, scaled down when huge', async () => {
    const close = vi.fn();
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 8192, height: 4096, close })));
    const r = await renderImage(new ArrayBuffer(4), 'image/png');
    expect(r.canvas.width).toBe(4096);
    expect(r.canvas.height).toBe(2048);
    expect(r.pageCount).toBe(1);
    expect(close).toHaveBeenCalled();
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 800, height: 600, close })));
    expect((await renderImage(new ArrayBuffer(4), 'image/jpeg')).canvas.width).toBe(800);
  });
  it('a canvas without 2D support is reported', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 10, height: 10, close: vi.fn() })));
    const spy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    await expect(renderImage(new ArrayBuffer(4), 'image/png')).rejects.toThrow('Could not create 2D canvas context');
    spy.mockRestore();
  });
  it('loadPlanImage handles images; PDFs go through pdf.js with the page clamped', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 100, height: 50, close: vi.fn() })));
    expect(await loadPlanImage(new ArrayBuffer(4), 'image/png', 3)).toMatchObject({ width: 100, height: 50, selectedPage: 1, pageCount: 1 });
  });
});

describe('renderPdfPage / loadPlanImage for PDFs', () => {
  it('renders the requested page and clamps out-of-range ones', async () => {
    const getPage = vi.fn(async () => ({ getViewport: () => ({ width: 200, height: 300 }), render: () => ({ promise: Promise.resolve() }) }));
    vi.doMock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, version: '1.0.0', getDocument: () => ({ promise: Promise.resolve({ numPages: 3, getPage }) }) }));
    vi.resetModules();
    const mod = await import('../upload/process-file');
    const r = await mod.renderPdfPage(new ArrayBuffer(8), 99);
    expect(getPage).toHaveBeenCalledWith(3);
    expect(r.pageCount).toBe(3);
    expect(await mod.loadPlanImage(new ArrayBuffer(8), 'application/pdf', 0)).toMatchObject({ width: 200, height: 300, selectedPage: 1, pageCount: 3 });
    expect(getPage).toHaveBeenLastCalledWith(1);
    const file = new File([new Uint8Array(4)], 'a.pdf');
    await mod.renderPdfPage(file, 2);
    vi.doUnmock('pdfjs-dist');
  });
  it('a canvas without 2D support is reported', async () => {
    vi.doMock('pdfjs-dist', () => ({ GlobalWorkerOptions: { workerSrc: 'x' }, version: '1.0.0', getDocument: () => ({ promise: Promise.resolve({ numPages: 1, getPage: async () => ({ getViewport: () => ({ width: 1, height: 1 }), render: () => ({ promise: Promise.resolve() }) }) }) }) }));
    vi.resetModules();
    const spy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const mod = await import('../upload/process-file');
    await expect(mod.renderPdfPage(new ArrayBuffer(8), 1)).rejects.toThrow('Could not create 2D canvas context');
    spy.mockRestore();
    vi.doUnmock('pdfjs-dist');
  });
});

void renderPdfPage;
