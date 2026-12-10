// @vitest-environment node
import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { analyzeGeometry, buildInitialReviewState, getDefaultKnowledgeBase, getDefaultMethodology, type AnalysisResult, type ConsultantReviewState } from '../vastu-engine';
import { referenceGeometry } from '../seed-geometry';
import { mergePdfs, summariseFloors } from '../report-submission';

const base: AnalysisResult = analyzeGeometry(referenceGeometry(1200, 1800), getDefaultMethodology(), getDefaultKnowledgeBase());
const withZones = (status: 'balanced' | 'deficient' | 'excess', n = 16): AnalysisResult => ({
  ...base,
  zones: Array.from({ length: n }, (_, i) => ({ ...base.zones[i % base.zones.length], code: `Z${i}`, status })),
});
const reviewWith = (n: number, over: Partial<{ included: boolean; shortText: string; detailText: string; consultantNotes: string; targetLabel: string }> = {}): ConsultantReviewState => {
  const r = buildInitialReviewState(base);
  const template = Object.values(r.findings)[0]!;
  r.findings = Object.fromEntries(Array.from({ length: n }, (_, i) => [`k${i}`, { ...template, included: true, ...over }]));
  return r;
};

describe('summariseFloors edge cases', () => {
  it('no floors at all gives an empty, null-faced summary instead of throwing', () => {
    const s = summariseFloors('residential', []);
    expect(s.directions).toEqual([]);
    expect(s.remedies).toEqual([]);
    expect(s.analysis).toMatchObject({ floors: 0, facing: null, builtUpArea: null, floorsDetail: [] });
  });
  it('a fully balanced floor reports no directions', () => {
    expect(summariseFloors('residential', [{ label: 'G', analysis: withZones('balanced'), review: null }]).directions).toEqual([]);
  });
  it.each([['deficient'], ['excess']] as const)('every %s zone becomes one direction line', (status) => {
    const s = summariseFloors('residential', [{ label: 'G', analysis: withZones(status, 5), review: null }]);
    expect(s.directions).toHaveLength(5);
    expect(s.directions.every((d) => d.note.includes(`is ${status}`))).toBe(true);
    expect(s.directions.map((d) => d.direction)).toEqual(['Z0', 'Z1', 'Z2', 'Z3', 'Z4']);
  });
  it('caps directions at 100 and remedies at 200 (the database limits), keeping the first ones', () => {
    const floors = Array.from({ length: 10 }, (_, i) => ({ label: `F${i}`, analysis: withZones('excess', 16), review: reviewWith(30) }));
    const s = summariseFloors('commercial', floors);
    expect(s.directions).toHaveLength(100);
    expect(s.remedies).toHaveLength(200);
    expect(s.directions[0]!.note.startsWith('F0: ')).toBe(true);
    expect(s.remedies[0]!.title.startsWith('F0: ')).toBe(true);
  });
  it('trims over-long notes, titles and details to the schema limits, even with a long floor label', () => {
    const s = summariseFloors('residential', [
      { label: 'L'.repeat(500), analysis: withZones('excess', 2), review: reviewWith(1, { targetLabel: 'T'.repeat(400), detailText: 'D'.repeat(9000) }) },
      { label: 'second', analysis: base, review: null },
    ]);
    expect(s.directions.every((d) => d.note.length <= 600)).toBe(true);
    expect(s.remedies.every((r) => r.title.length <= 160 && r.detail.length <= 4000)).toBe(true);
  });
  it('joins short text, detail and consultant notes, skipping empty parts', () => {
    const s = summariseFloors('r', [{ label: 'G', analysis: base, review: reviewWith(1, { shortText: 'short', detailText: '', consultantNotes: 'notes' }) }]);
    expect(s.remedies[0]!.detail).toBe('short\n\nnotes');
  });
  it('a finding with all texts empty yields an empty detail, not "undefined"', () => {
    const s = summariseFloors('r', [{ label: 'G', analysis: base, review: reviewWith(1, { shortText: '', detailText: '', consultantNotes: '' }) }]);
    expect(s.remedies[0]!.detail).toBe('');
  });
  it('excluded findings never leak into the remedies', () => {
    const s = summariseFloors('r', [{ label: 'G', analysis: base, review: reviewWith(4, { included: false }) }]);
    expect(s.remedies).toEqual([]);
  });
  it('built-up area is rounded, and omitted when no floor has a scale', () => {
    const scaled = { ...base, totalAreaSqft: 2499.6 };
    expect(summariseFloors('r', [{ label: 'a', analysis: scaled, review: null }]).analysis.builtUpArea).toBe('2500 sq ft');
    const unscaled = { ...base, totalAreaSqft: null };
    const s = summariseFloors('r', [{ label: 'a', analysis: unscaled, review: null }]);
    expect(s.analysis.builtUpArea).toBeNull();
    expect((s.analysis.floorsDetail as { areaSqft: number | null }[])[0]!.areaSqft).toBeNull();
  });
  it('areas from several floors are summed; a floor with no area adds nothing', () => {
    const s = summariseFloors('r', [
      { label: 'a', analysis: { ...base, totalAreaSqft: 1000.2 }, review: null },
      { label: 'b', analysis: { ...base, totalAreaSqft: null }, review: null },
      { label: 'c', analysis: { ...base, totalAreaSqft: 500 }, review: null },
    ]);
    expect(s.analysis.builtUpArea).toBe('1500 sq ft');
    expect(s.analysis.floors).toBe(3);
  });
  it('a zero-area result is "no area", not "0 sq ft"', () => {
    expect(summariseFloors('r', [{ label: 'a', analysis: { ...base, totalAreaSqft: 0 }, review: null }]).analysis.builtUpArea).toBeNull();
  });
  it('unicode and markup in labels pass through untouched (escaping is the renderer\'s job)', () => {
    const s = summariseFloors('घर <b>&', [{ label: 'मंज़िल 1 <i>', analysis: withZones('excess', 1), review: null }]);
    expect(s.analysis.propertyType).toBe('घर <b>&');
    expect((s.analysis.floorsDetail as { label: string }[])[0]!.label).toBe('मंज़िल 1 <i>');
  });
  it('the facing comes from the first floor only', () => {
    const s = summariseFloors('r', [
      { label: 'a', analysis: { ...base, facingDirection: 'East (E)' }, review: null },
      { label: 'b', analysis: { ...base, facingDirection: 'West (W)' }, review: null },
    ]);
    expect(s.analysis.facing).toBe('East (E)');
  });
  it('the summary is JSON-serialisable (it is stored as jsonb)', () => {
    const s = summariseFloors('r', [{ label: 'a', analysis: base, review: reviewWith(2) }]);
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });
});

describe('mergePdfs edge cases', () => {
  const make = async (pages: number, size: [number, number] = [200, 200]) => {
    const d = await PDFDocument.create();
    for (let i = 0; i < pages; i++) d.addPage(size);
    return new Blob([(await d.save()) as BlobPart], { type: 'application/pdf' });
  };
  it('merging nothing still yields a loadable PDF whose reported page count matches the file', async () => {
    const { blob, pages } = await mergePdfs([]);
    expect(blob.type).toBe('application/pdf');
    expect((await PDFDocument.load(await blob.arrayBuffer())).getPageCount()).toBe(pages);
  });
  it('a single part round-trips with its page size', async () => {
    const { blob, pages } = await mergePdfs([await make(1, [300, 500])]);
    expect(pages).toBe(1);
    const page = (await PDFDocument.load(await blob.arrayBuffer())).getPage(0);
    expect([page.getWidth(), page.getHeight()]).toEqual([300, 500]);
  });
  it('keeps the order and per-page sizes of mixed parts', async () => {
    const { blob } = await mergePdfs([await make(1, [100, 100]), await make(2, [400, 300]), await make(1, [50, 70])]);
    const doc = await PDFDocument.load(await blob.arrayBuffer());
    expect(doc.getPages().map((p) => [p.getWidth(), p.getHeight()])).toEqual([[100, 100], [400, 300], [400, 300], [50, 70]]);
  });
  it('the same blob twice is two copies', async () => {
    const part = await make(2);
    expect((await mergePdfs([part, part])).pages).toBe(4);
  });
  it('a large merge (200 pages) completes', async () => {
    expect((await mergePdfs([await make(100), await make(100)])).pages).toBe(200);
  });
  it.each([
    ['an empty blob', () => new Blob([])],
    ['plain text', () => new Blob(['not a pdf'])],
    ['a truncated PDF header', () => new Blob(['%PDF-1.7\n1 0 obj'])],
    ['random bytes', () => new Blob([new Uint8Array([0, 1, 2, 3, 250, 251, 252])])],
  ])('rejects %s rather than producing a corrupt delivery', async (_n, bad) => {
    await expect(mergePdfs([await make(1), bad()])).rejects.toThrow();
  });
  it('one bad part fails the whole merge (nothing partial is returned)', async () => {
    const result = await mergePdfs([await make(1), new Blob(['junk'])]).then(() => 'resolved', () => 'rejected');
    expect(result).toBe('rejected');
  });
});
