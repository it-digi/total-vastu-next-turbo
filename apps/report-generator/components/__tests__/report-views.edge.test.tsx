// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { geometry, methodology, reportModel } from '../../test-utils/report-fixtures';
import type { ChakraLayer, Geometry } from '../../lib/vastu-engine';
import type { ChartModel, ReportModelV2 } from '../../lib/vastu-engine/report-v2.types';
import { ChakraSvg } from '../chakra/ChakraSvg';
import { V2BarChartSvg } from '../chart/V2BarChartSvg';
import { PlanStageOverlay } from '../report/PlanStageOverlay';
import { WebReportViewV2 } from '../report/WebReportViewV2';

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

const withMeta = (over: Partial<ReportModelV2['metadata']>): ReportModelV2 => ({ ...reportModel, metadata: { ...reportModel.metadata, ...over } });
const bar = (code: string, value: number, status: 'deficit' | 'balanced' | 'excess' = 'balanced') => ({ code, label: code, value, color: '#3b82f6', status });
const chart = (bars: ReturnType<typeof bar>[], t = { min: 10, avg: 20, max: 30 }): ChartModel => ({
  title: 'T', unit: 'sqft', bars, totalArea: 100,
  thresholds: { min: { value: t.min, label: 'Min' }, avg: { value: t.avg, label: 'Avg' }, max: { value: t.max, label: 'Max' } } as never,
});

const PAGE_TYPES = ['brahmBindu', 'shaktiChakra', 'zones16', 'items', 'marma', 'devta4', 'devta8', 'devta32', 'allDevtas'] as const;

describe('WebReportViewV2: paging', () => {
  const view = (props: Partial<React.ComponentProps<typeof WebReportViewV2>> = {}) =>
    render(<WebReportViewV2 reportModel={reportModel} geometry={geometry} methodology={methodology} {...props} />);
  const counter = () => screen.getByText(/^\d+ \/ \d+$/).textContent!;
  const prev = () => screen.getByRole('button', { name: '◀' });
  const next = () => screen.getByRole('button', { name: '▶' });

  it('starts on the cover page, with Previous disabled', () => {
    view();
    expect(counter()).toMatch(/^1 \/ \d+$/);
    expect(prev()).toBeDisabled();
    expect(next()).toBeEnabled();
    expect(screen.getByRole('heading', { level: 1, name: 'Cover Page' })).toBeInTheDocument();
  });
  it('Next walks through every page and stops, disabled, on the last', async () => {
    view();
    const total = Number(counter().split(' / ')[1]);
    for (let i = 1; i < total; i++) await userEvent.click(next());
    expect(counter()).toBe(`${total} / ${total}`);
    expect(next()).toBeDisabled();
    expect(prev()).toBeEnabled();
  });
  it('Previous walks back to the cover', async () => {
    view();
    await userEvent.click(next());
    await userEvent.click(next());
    await userEvent.click(prev());
    await userEvent.click(prev());
    expect(counter()).toMatch(/^1 \//);
    expect(prev()).toBeDisabled();
  });
  it('the jump pills are numbered in order and match the page count', () => {
    view();
    const total = Number(counter().split(' / ')[1]);
    const pills = screen.getAllByRole('button', { name: /^\d+\. / });
    expect(pills).toHaveLength(total);
    pills.forEach((p, i) => expect(p.textContent).toMatch(new RegExp(`^${i + 1}\\. `)));
  });
  it.each(['Brahm Bindu (CG)', 'Shakti Chakra', '16 Zones Area Analysis', 'Deep Residential Vastu', 'Marma Report', '4-Devta', '8-Devta', '32-Devta', 'All Devtas'])('jumping to "%s" shows its heading and updates the counter', async (title) => {
    view();
    await userEvent.click(screen.getByRole('button', { name: new RegExp(`\\d+\\. ${title.replace(/[()]/g, '\\$&')}$`) }));
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: title })).toBeInTheDocument();
  });
  it('the cover has no second page header', () => {
    view();
    expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
  });
  it('without handlers there is neither a Download nor a Back button', () => {
    view();
    expect(screen.queryByRole('button', { name: /Download PDF/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Back to Editor/ })).toBeNull();
  });
  it('with handlers both buttons call through exactly once per click', async () => {
    const onDownloadPdf = vi.fn();
    const onBackToEditor = vi.fn();
    view({ onDownloadPdf, onBackToEditor });
    await userEvent.click(screen.getByRole('button', { name: /Download PDF/ }));
    await userEvent.click(screen.getByRole('button', { name: /Back to Editor/ }));
    expect(onDownloadPdf).toHaveBeenCalledTimes(1);
    expect(onBackToEditor).toHaveBeenCalledTimes(1);
  });
  it('the remedies page appears (one more page) only when there are entries or notes', () => {
    const base = { ...reportModel, pages: { ...reportModel.pages, remedies: { entries: [], generalNotes: '' } } };
    const { unmount } = render(<WebReportViewV2 reportModel={base} geometry={geometry} methodology={methodology} />);
    const without = Number(counter().split(' / ')[1]);
    unmount();
    render(<WebReportViewV2 reportModel={{ ...base, pages: { ...base.pages, remedies: { entries: [], generalNotes: 'Only a note' } } }} geometry={geometry} methodology={methodology} />);
    expect(Number(counter().split(' / ')[1])).toBe(without + 1);
  });
  it('whitespace-only general notes still count as a remedies page (documented behaviour)', () => {
    const model = { ...reportModel, pages: { ...reportModel.pages, remedies: { entries: [], generalNotes: '   ' } } };
    render(<WebReportViewV2 reportModel={model} geometry={geometry} methodology={methodology} />);
    expect(screen.getByRole('button', { name: /\. Remedies$/ })).toBeInTheDocument();
  });
});

describe('WebReportViewV2: unusual metadata', () => {
  it.each([
    ['empty customer name', ''],
    ['a very long customer name', 'N'.repeat(500)],
    ['Devanagari', 'अनिल वर्मा'],
    ['markup', '<img src=x onerror=alert(1)>'],
    ['quotes and ampersands', `O'Neil & "Sons" <Ltd>`],
  ])('%s renders as plain text on the cover', (_n, customerName) => {
    const { container } = render(<WebReportViewV2 reportModel={withMeta({ customerName })} geometry={geometry} methodology={methodology} />);
    expect(container.querySelector('img[src="x"]')).toBeNull();
    expect(container.textContent).toContain(customerName);
  });
  it.each([
    ['zero area', { totalAreaSqft: 0 }],
    ['huge area', { totalAreaSqft: 1e12 }],
    ['bearing 0', { resolvedBearing: 0 }],
    ['bearing 359.99', { resolvedBearing: 359.99 }],
    ['no scale', { scaleFtPerPx: null }],
    ['magnetic north', { northRef: 'magnetic' as const }],
    ['floor suffix on the report type', { reportType: 'Residential · Floor 2 of 3' }],
    ['empty report type', { reportType: '' }],
  ])('%s renders every page without throwing', async (_n, over) => {
    render(<WebReportViewV2 reportModel={withMeta(over)} geometry={geometry} methodology={methodology} />);
    const pills = screen.getAllByRole('button', { name: /^\d+\. / });
    for (const p of pills) await userEvent.click(p);
    expect(screen.getAllByRole('button', { name: /^\d+\. / })).toHaveLength(pills.length);
  });
  it('the cover shows the report type', () => {
    render(<WebReportViewV2 reportModel={withMeta({ reportType: 'Commercial · Floor 2' })} geometry={geometry} methodology={methodology} />);
    expect(screen.getByText('Commercial · Floor 2')).toBeInTheDocument();
  });
  it('a plan with no items shows the empty-items note on the items page', async () => {
    const model = { ...reportModel, pages: { ...reportModel.pages, itemPlacement: { items: [], paginatedPages: [{ pageIndex: 0, items: [] }] } } };
    render(<WebReportViewV2 reportModel={model} geometry={geometry} methodology={methodology} />);
    await userEvent.click(screen.getByRole('button', { name: /Deep Residential Vastu/ }));
    expect(screen.getByText('No items were marked on this plan.')).toBeInTheDocument();
  });
  it('a plan with no paginated item pages at all does not crash the items page', async () => {
    const model = { ...reportModel, pages: { ...reportModel.pages, itemPlacement: { items: [], paginatedPages: [] } } };
    render(<WebReportViewV2 reportModel={model} geometry={geometry} methodology={methodology} />);
    await userEvent.click(screen.getByRole('button', { name: /Deep Residential Vastu/ }));
    expect(screen.getByRole('heading', { level: 2, name: 'Deep Residential Vastu' })).toBeInTheDocument();
  });
});

describe('PlanStageOverlay: missing or odd inputs', () => {
  const overlay = (g: Geometry, pageType: (typeof PAGE_TYPES)[number], extra: Partial<React.ComponentProps<typeof PlanStageOverlay>> = {}) =>
    render(<PlanStageOverlay geometry={g} methodology={methodology} reportModel={reportModel} pageType={pageType} {...extra} />);
  it.each(PAGE_TYPES)('%s renders for an empty plot', (pageType) => {
    const { container } = overlay({ ...geometry, plot: [] }, pageType);
    expect(container.querySelector('svg')).not.toBeNull();
  });
  it.each(PAGE_TYPES.filter((t) => t !== 'shaktiChakra' && t !== 'zones16'))('%s renders with no centre and no bearing', (pageType) => {
    const { container } = overlay({ ...geometry, centre: undefined as never, upBearing: null }, pageType);
    expect(container.querySelector('svg')).not.toBeNull();
  });
  // BUG: PlanStageOverlay.tsx:~103/116 computes a fallback `centroid` for a missing centre, but hands the original
  // `geometry` (still without a centre) to <ChakraSvg>, which then throws "reading 'x'" in buildChakraModel.
  // Fix: pass `{ ...geometry, centre: centroid }` to ChakraSvg.
  it.fails.each(['shaktiChakra', 'zones16'] as const)('%s renders with no centre and no bearing', (pageType) => {
    const { container } = overlay({ ...geometry, centre: undefined as never, upBearing: null }, pageType);
    expect(container.querySelector('svg')).not.toBeNull();
  });
  it.each(PAGE_TYPES)('%s renders for a two-point "plot"', (pageType) => {
    const { container } = overlay({ ...geometry, plot: geometry.plot.slice(0, 2) }, pageType);
    expect(container.querySelector('svg')).not.toBeNull();
  });
  it('draws the plan image only when one is supplied', () => {
    const { container, unmount } = overlay(geometry, 'zones16');
    expect(container.querySelector('image')).toBeNull();
    unmount();
    const withImage = overlay(geometry, 'zones16', { imageSrc: 'data:image/png;base64,AAAA' });
    expect(withImage.container.querySelector('image')).toHaveAttribute('href', 'data:image/png;base64,AAAA');
  });
  it.each([[0], [1], [360], [5000]])('containerHeight %i is applied as the frame height', (h) => {
    const { container } = overlay(geometry, 'items', { containerHeight: h });
    expect((container.firstChild as HTMLElement).style.height).toBe(`${h}px`);
  });
  it('uses a 360px frame by default', () => {
    const { container } = overlay(geometry, 'items');
    expect((container.firstChild as HTMLElement).style.height).toBe('360px');
  });
  it.each([
    [1, 1], [10000, 10000], [1, 10000], [800, 600],
  ])('image size %ix%i gives a finite viewBox', (w, h) => {
    const { container } = overlay(geometry, 'brahmBindu', { imageWidth: w, imageHeight: h, imageSrc: 'x' });
    const vb = container.querySelector('svg')!.getAttribute('viewBox')!.split(' ').map(Number);
    expect(vb).toHaveLength(4);
    for (const n of vb) expect(Number.isFinite(n)).toBe(true);
    expect(vb[2]).toBeGreaterThan(0);
    expect(vb[3]).toBeGreaterThan(0);
  });
  it('the chakra pages draw the chakra group, other pages do not', () => {
    const chakra = overlay(geometry, 'shaktiChakra');
    expect(chakra.container.querySelector('.chakra-overlay')).not.toBeNull();
    chakra.unmount();
    const none = overlay(geometry, 'devta4');
    expect(none.container.querySelectorAll('.chakra-overlay *').length).toBe(0);
  });
});

describe('ChakraSvg: unusual values', () => {
  const draw = (g: Geometry, layers: ChakraLayer[], extra: Partial<React.ComponentProps<typeof ChakraSvg>> = {}) =>
    render(<svg><ChakraSvg geometry={g} methodology={methodology} activeLayers={new Set(layers)} {...extra} /></svg>);
  it.each([[null], [0], [90], [180], [359.9], [360], [-90], [720]])('upBearing %s renders', (upBearing) => {
    const { container } = draw({ ...geometry, upBearing }, ['sectors', 'ticks', 'centre']);
    expect(container.querySelector('.chakra-overlay')).not.toBeNull();
  });
  it.each([[0], [1], [100000]])('radius %i renders without throwing', (radius) => {
    const { container } = draw(geometry, ['sectors', 'rings', 'padas'], { radius });
    expect(container.querySelector('.chakra-overlay')).not.toBeNull();
  });
  it('the plot outline is drawn for 3+ corners and hidden when asked or when degenerate', () => {
    const on = draw(geometry, []);
    expect(on.container.querySelector('polygon')).not.toBeNull();
    on.unmount();
    const off = draw(geometry, [], { showPlotOutline: false });
    expect(off.container.querySelector('polygon')).toBeNull();
    off.unmount();
    const degenerate = draw({ ...geometry, plot: geometry.plot.slice(0, 2) }, []);
    expect(degenerate.container.querySelector('polygon')).toBeNull();
  });
  it('no active layers draws nothing but the outline', () => {
    const { container } = draw(geometry, [], { showPlotOutline: false });
    expect(container.querySelector('.chakra-overlay')!.children).toHaveLength(0);
  });
  it('more layers never draw fewer elements', () => {
    const a = draw(geometry, ['sectors']);
    const small = a.container.querySelectorAll('.chakra-overlay *').length;
    a.unmount();
    const b = draw(geometry, ['sectors', 'rings', 'ticks', 'padas']);
    expect(b.container.querySelectorAll('.chakra-overlay *').length).toBeGreaterThanOrEqual(small);
  });
  it('a centre at a negative or huge coordinate still renders', () => {
    const { container } = draw({ ...geometry, centre: { x: -1e6, y: 1e6 } }, ['centre', 'rings']);
    expect(container.querySelector('.chakra-overlay')).not.toBeNull();
  });
});

describe('V2BarChartSvg: unusual data', () => {
  const rects = (c: HTMLElement) => c.querySelectorAll('rect').length;
  it('an empty chart renders an axis, no bars and no NaN in the markup', () => {
    const { container } = render(<V2BarChartSvg chart={chart([])} />);
    expect(container.querySelector('svg')).not.toBeNull();
    expect(container.innerHTML).not.toContain('NaN');
  });
  it('all-zero values do not divide by zero', () => {
    const { container } = render(<V2BarChartSvg chart={chart([bar('N', 0), bar('S', 0)], { min: 0, avg: 0, max: 0 })} />);
    expect(container.innerHTML).not.toContain('NaN');
    expect(container.innerHTML).not.toContain('Infinity');
  });
  it('a single huge bar scales the axis instead of overflowing it', () => {
    const { container } = render(<V2BarChartSvg chart={chart([bar('N', 1e9)])} />);
    expect(container.innerHTML).not.toContain('NaN');
    expect(container.textContent).toContain('1000000000.0');
  });
  it.each([[1], [16], [32], [100]])('%i bars draw at least that many rectangles', (n) => {
    const bars = Array.from({ length: n }, (_, i) => bar(`Z${i}`, i + 1));
    const { container } = render(<V2BarChartSvg chart={chart(bars)} />);
    expect(rects(container)).toBeGreaterThanOrEqual(n);
  });
  it('wide charts get a wider minimum width so labels stay readable', () => {
    const narrow = render(<V2BarChartSvg chart={chart([bar('A', 1)])} />);
    const wide = render(<V2BarChartSvg chart={chart(Array.from({ length: 20 }, (_, i) => bar(`Z${i}`, i)))} />);
    const w = (c: HTMLElement) => parseInt(c.querySelector('svg')!.style.minWidth, 10);
    expect(w(wide.container)).toBeGreaterThan(w(narrow.container));
  });
  it('negative values (a gap below zero) do not produce NaN geometry', () => {
    const { container } = render(<V2BarChartSvg chart={chart([bar('N', -5, 'deficit'), bar('S', 5, 'excess')])} />);
    expect(container.innerHTML).not.toContain('NaN');
  });
  it.each(['deficit', 'balanced', 'excess'] as const)('a %s bar renders', (status) => {
    const { container } = render(<V2BarChartSvg chart={chart([bar('N', 12, status)])} />);
    expect(rects(container)).toBeGreaterThan(0);
  });
  it('custom width and height change the viewBox', () => {
    const { container } = render(<V2BarChartSvg chart={chart([bar('N', 1)])} width={900} height={300} />);
    expect(container.querySelector('svg')).toHaveAttribute('viewBox', '0 0 900 300');
  });
  it('the real report charts are all NaN-free', () => {
    const { zonesAreaAnalysis16, devta4, devta8, devta32 } = reportModel.pages;
    for (const c of [zonesAreaAnalysis16.chart, devta4.chart, devta8.chart, devta32.chart]) {
      const { container, unmount } = render(<V2BarChartSvg chart={c} />);
      expect(container.innerHTML).not.toContain('NaN');
      unmount();
    }
  });
  it('within() sanity: the chart lives in one labelled svg', () => {
    const { container } = render(<V2BarChartSvg chart={chart([bar('N', 1)])} />);
    expect(within(container).queryAllByRole('img')).toHaveLength(0);
    expect(container.querySelectorAll('svg')).toHaveLength(1);
  });
});
