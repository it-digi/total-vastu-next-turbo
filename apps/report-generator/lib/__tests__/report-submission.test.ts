import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { analyzeGeometry, buildInitialReviewState, getDefaultKnowledgeBase, getDefaultMethodology } from '../vastu-engine';
import { referenceGeometry } from '../seed-geometry';
import { mergePdfs, summariseFloors } from '../report-submission';

const analysis = analyzeGeometry(referenceGeometry(1200, 1800), getDefaultMethodology(), getDefaultKnowledgeBase());

describe('summariseFloors', () => {
  it('summarises one floor without a floor prefix', () => {
    const s = summariseFloors('residential', [{ label: 'Floor 1', analysis, review: buildInitialReviewState(analysis) }]);
    expect(s.analysis).toMatchObject({ source: 'report_generator', propertyType: 'residential', floors: 1, facing: analysis.facingDirection });
    expect(s.directions.length).toBeGreaterThan(0);
    expect(s.directions.every((d) => d.note.length <= 600 && !d.note.startsWith('Floor 1'))).toBe(true);
  });

  it('prefixes entries with the floor label when there are several, and skips excluded findings', () => {
    const review = buildInitialReviewState(analysis);
    for (const f of Object.values(review.findings)) f.included = false;
    const s = summariseFloors('residential', [
      { label: 'Floor 1', analysis, review },
      { label: 'Floor 2', analysis, review: null },
    ]);
    expect(s.remedies).toEqual([]);
    expect(s.directions.some((d) => d.note.startsWith('Floor 2: '))).toBe(true);
    expect((s.analysis.floorsDetail as unknown[]).length).toBe(2);
  });

  it('caps what the database will accept', () => {
    const review = buildInitialReviewState(analysis);
    const first = Object.values(review.findings)[0]!;
    first.included = true;
    first.detailText = 'x'.repeat(10_000);
    const s = summariseFloors('residential', [{ label: 'F', analysis, review }]);
    expect(s.remedies.every((r) => r.detail.length <= 4000 && r.title.length <= 160)).toBe(true);
  });
});

describe('mergePdfs', () => {
  it('joins the pages of every part', async () => {
    const make = async (pages: number) => {
      const d = await PDFDocument.create();
      for (let i = 0; i < pages; i++) d.addPage([200, 200]);
      return new Blob([(await d.save()) as BlobPart], { type: 'application/pdf' });
    };
    const { blob, pages } = await mergePdfs([await make(3), await make(2)]);
    expect(pages).toBe(5);
    expect((await PDFDocument.load(await blob.arrayBuffer())).getPageCount()).toBe(5);
  });
});
