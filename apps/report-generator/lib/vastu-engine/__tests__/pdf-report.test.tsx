import React from 'react';
import { describe, it, expect } from 'vitest';
import { pdf } from '@react-pdf/renderer';
import { PDFDocument } from 'pdf-lib';
import { getDefaultMethodology, type Geometry, type ItemMarker } from '../index';
import { buildReportModel } from '../report-v2';
import type { ConsultantReviewState } from '../review.types';
import { ReportPdfDocumentV2 } from '../../../components/report-pdf/ReportPdfDocumentV2';

const geometry: Geometry = {
  plot: [{ x: 0, y: 0 }, { x: 30, y: 0 }, { x: 30, y: 50 }, { x: 0, y: 50 }],
  centre: { x: 15, y: 25 },
  upBearing: 0,
  northRef: 'true',
  ftPerPx: 1,
  rooms: [],
};
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpMIQAAAABJRU5ErkJggg==';
const OVERLAYS = ['brahmBindu', 'shaktiChakra', 'zones16', 'zones16Chart', 'items', 'marma', 'devta4', 'devta4Chart', 'devta8', 'devta8Chart', 'devta32', 'devta32Chart', 'allDevtas'];

const items: ItemMarker[] = (['entrance', 'kitchen', 'mandir', 'toilet', 'bedroom'] as const).map((itemType, i) => ({
  id: itemType,
  itemType,
  badge: itemType[0]!.toUpperCase(),
  label: itemType,
  geometry: { type: 'point', point: { x: 5 + i * 5, y: 10 + i * 7 } },
  colors: { wall: 'Grey' },
}));

const review = (count: number): ConsultantReviewState => ({
  generalNotes: 'Revisit in a month',
  findings: Object.fromEntries(
    Array.from({ length: count }, (_, i) => [
      `z${i}`,
      { id: `z${i}`, type: 'zone' as const, targetCode: 'N', targetLabel: `Zone ${i}`, status: 'Excess', summary: '', shortText: 'Add plants', detailText: 'Keep this corner light. '.repeat(15), included: true, consultantNotes: 'Seen' },
    ]),
  ),
});

async function pages(options: { items?: ItemMarker[]; review?: ConsultantReviewState }, images = false) {
  const reportModel = buildReportModel({ propertyId: 'p', propertyName: 'Test Plan', geometry, methodology: getDefaultMethodology(), ...options });
  const blob = await pdf(
    <ReportPdfDocumentV2
      reportModel={reportModel}
      planImageSrc={images ? PNG : undefined}
      overlays={images ? Object.fromEntries(OVERLAYS.map((k) => [k, PNG])) : undefined}
    />,
  ).toBlob();
  return (await PDFDocument.load(await blob.arrayBuffer())).getPageCount();
}

describe('Report PDF', () => {
  it('adds remedy pages only for a review, flowing onto more pages as it grows', async () => {
    const without = await pages({});
    const short = await pages({ review: review(1) });
    const long = await pages({ review: review(30) });
    expect(short).toBe(without + 1);
    expect(long).toBeGreaterThan(short);
  }, 60_000);

  it('renders marked items, with a continuation page, and the plan images', async () => {
    expect(await pages({ items }, true)).toBeGreaterThan(await pages({}));
  }, 60_000);

  it('falls back to the plan image where there is no overlay', async () => {
    const reportModel = buildReportModel({ propertyId: 'p', propertyName: 'Test Plan', geometry, methodology: getDefaultMethodology() });
    const blob = await pdf(<ReportPdfDocumentV2 reportModel={reportModel} planImageSrc={PNG} />).toBlob();
    expect(blob.size).toBeGreaterThan(1000);
  }, 60_000);
});
