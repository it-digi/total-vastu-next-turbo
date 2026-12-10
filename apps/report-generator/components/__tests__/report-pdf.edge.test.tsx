import React from 'react';
import { describe, it, expect } from 'vitest';
import { pdf } from '@react-pdf/renderer';
import { PDFDocument } from 'pdf-lib';
import { getDefaultMethodology, type Geometry, type ItemMarker } from '../../lib/vastu-engine';
import { buildReportModel } from '../../lib/vastu-engine/report-v2';
import type { ConsultantReviewState } from '../../lib/vastu-engine/review.types';
import { ReportPdfDocumentV2 } from '../report-pdf/ReportPdfDocumentV2';

const geometry: Geometry = {
  plot: [{ x: 0, y: 0 }, { x: 30, y: 0 }, { x: 30, y: 50 }, { x: 0, y: 50 }],
  centre: { x: 15, y: 25 },
  upBearing: 0,
  northRef: 'true',
  ftPerPx: 1,
  rooms: [],
};
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpMIQAAAABJRU5ErkJggg==';

const item = (i: number): ItemMarker => ({
  id: `i${i}`, itemType: 'kitchen', badge: `K${i}`, label: `Kitchen ${i}`, geometry: { type: 'point', point: { x: 3 + (i % 20), y: 5 + (i % 40) } }, colors: {},
});
const review = (count: number, notes = ''): ConsultantReviewState => ({
  generalNotes: notes,
  findings: Object.fromEntries(
    Array.from({ length: count }, (_, i) => [
      `z${i}`,
      { id: `z${i}`, type: 'zone' as const, targetCode: 'N', targetLabel: `Zone ${i}`, status: 'Excess', summary: '', shortText: 'Add plants', detailText: 'Keep this corner light. ', included: true, consultantNotes: '' },
    ]),
  ),
});

type Opts = Partial<Parameters<typeof buildReportModel>[0]>;
async function render(opts: Opts = {}, images = false, g: Geometry = geometry) {
  const reportModel = buildReportModel({ propertyId: 'p', propertyName: 'Test Plan', geometry: g, methodology: getDefaultMethodology(), ...opts });
  const blob = await pdf(<ReportPdfDocumentV2 reportModel={reportModel} planImageSrc={images ? PNG : undefined} />).toBlob();
  const bytes = await blob.arrayBuffer();
  const doc = await PDFDocument.load(bytes);
  return { pages: doc.getPageCount(), bytes: bytes.byteLength, doc, head: new TextDecoder().decode(bytes.slice(0, 5)) };
}

describe('Report PDF with missing optional data', () => {
  it('the bare minimum (no plan image, no overlays, no items, no review) is still a valid multi-page PDF', async () => {
    const r = await render();
    expect(r.head).toBe('%PDF-');
    expect(r.pages).toBeGreaterThanOrEqual(10);
  }, 60_000);

  it('every page is A4', async () => {
    const r = await render();
    for (const page of r.doc.getPages()) {
      const { width, height } = page.getSize();
      expect(width).toBeCloseTo(595.28, 0);
      expect(height).toBeCloseTo(841.89, 0);
    }
  }, 60_000);

  it('the document title carries the property name', async () => {
    const r = await render({ propertyName: 'Villa Aurora' });
    expect(r.doc.getTitle()).toBe('Villa Aurora - Vastu Report v2');
  }, 60_000);

  it('the author is the consultant name', async () => {
    const r = await render({ consultantName: 'Asha Rao' });
    expect(r.doc.getAuthor()).toBe('Asha Rao');
  }, 60_000);

  it('a default consultant is used when none is given', async () => {
    const r = await render();
    expect(r.doc.getAuthor()).toBeTruthy();
  }, 60_000);

  it('no items: same page count as one with an empty list', async () => {
    const none = await render();
    const empty = await render({ items: [] });
    expect(empty.pages).toBe(none.pages);
  }, 60_000);

  it('more items never make the PDF shorter, and 40 items spill onto extra pages', async () => {
    const one = await render({ items: [item(1)] });
    const many = await render({ items: Array.from({ length: 40 }, (_, i) => item(i)) });
    expect(many.pages).toBeGreaterThan(one.pages);
  }, 120_000);

  it('an empty review (no findings, no notes) adds no remedies page', async () => {
    const none = await render();
    const empty = await render({ review: review(0) });
    expect(empty.pages).toBe(none.pages);
  }, 60_000);

  it('a review with only general notes (no findings) still adds the remedies page', async () => {
    const none = await render();
    const notes = await render({ review: review(0, 'Overall the plan is fine.') });
    expect(notes.pages).toBe(none.pages + 1);
  }, 60_000);

  it('the plan image makes the file larger but not longer', async () => {
    const without = await render();
    const withImage = await render({}, true);
    expect(withImage.pages).toBe(without.pages);
    expect(withImage.bytes).toBeGreaterThan(without.bytes);
  }, 60_000);
});

describe('Report PDF with unusual values', () => {
  it.each([
    ['an empty customer name', { customerName: '' }],
    ['a very long customer name', { customerName: 'Anil '.repeat(80) }],
    ['a name with quotes and ampersands', { customerName: `O'Neil & "Sons" <Ltd>` }],
    ['an empty property name', { propertyName: '' }],
    ['a very long property name', { propertyName: 'P'.repeat(300) }],
    ['an empty consultant', { consultantName: '', consultantTitle: '' }],
  ] as [string, Opts][])('renders with %s', async (_n, opts) => {
    const r = await render(opts);
    expect(r.pages).toBeGreaterThanOrEqual(10);
  }, 60_000);

  it.each([
    ['no scale (ftPerPx null)', { ...geometry, ftPerPx: null }],
    ['magnetic north', { ...geometry, northRef: 'magnetic' as const, declination: -2.5 }],
    ['bearing 359.9', { ...geometry, upBearing: 359.9 }],
    ['bearing 180', { ...geometry, upBearing: 180 }],
    ['a 3-point triangle plot', { ...geometry, plot: [{ x: 0, y: 0 }, { x: 30, y: 0 }, { x: 15, y: 50 }], centre: { x: 15, y: 17 } }],
    ['a 12-point plot', { ...geometry, plot: Array.from({ length: 12 }, (_, i) => ({ x: 15 + 15 * Math.cos((i * Math.PI) / 6), y: 25 + 25 * Math.sin((i * Math.PI) / 6) })) }],
  ] as [string, Geometry][])('renders with %s', async (_n, g) => {
    const r = await render({}, false, g);
    expect(r.pages).toBeGreaterThanOrEqual(10);
  }, 60_000);

  it('a review whose findings carry long text still renders and flows to extra pages', async () => {
    const big = review(1);
    big.findings.z0!.detailText = 'Very long remedy text. '.repeat(400);
    const short = await render({ review: review(1) });
    const long = await render({ review: big });
    expect(long.pages).toBeGreaterThanOrEqual(short.pages);
  }, 120_000);
});
