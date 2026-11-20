import React from 'react';
import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { pdf } from '@react-pdf/renderer';
import {
  analyzeGeometry,
  getDefaultMethodology,
  getDefaultKnowledgeBase,
  buildInitialReviewState,
  type Geometry,
} from '../index';
import { ReportPdfDocument } from '../../../components/report-pdf/ReportPdfDocument';

describe('PDF Report Generation with PRD §13 Remedies', () => {
  it('generates multi-page report containing Zone Remedies and Wrong Placement Room pages', async () => {
    const methodology = getDefaultMethodology();
    const kb = getDefaultKnowledgeBase();

    // 30x50 ft test plan with deliberate defects to test remedy pages:
    // 1. Mandir in NW (Wrong placement)
    // 2. Kitchen in NE (Wrong placement)
    // 3. Stairs in SW (Acceptable)
    // 4. Bedroom in ESE (Wrong placement)
    const testGeometry: Geometry = {
      plot: [
        { x: 0, y: 0 },
        { x: 30, y: 0 },
        { x: 30, y: 50 },
        { x: 0, y: 50 },
      ],
      centre: { x: 15, y: 25 },
      upBearing: 0,
      northRef: 'true',
      ftPerPx: 1.0,
      isPlotConfirmed: true,
      rooms: [
        {
          id: 'mandir_nw',
          label: 'Puja Mandir',
          type: 'mandir',
          polygon: [
            { x: 1, y: 14 },
            { x: 9, y: 14 },
            { x: 9, y: 20 },
            { x: 1, y: 20 },
          ],
        },
        {
          id: 'kitchen_ne',
          label: 'Kitchen',
          type: 'kitchen',
          polygon: [
            { x: 20, y: 13 },
            { x: 27, y: 13 },
            { x: 27, y: 19 },
            { x: 20, y: 19 },
          ],
        },
        {
          id: 'stairs_sw',
          label: 'Staircase',
          type: 'stairs',
          polygon: [
            { x: 1, y: 30 },
            { x: 9, y: 30 },
            { x: 9, y: 36 },
            { x: 1, y: 36 },
          ],
        },
        {
          id: 'bed_ese',
          label: 'Master Bedroom',
          type: 'bedroom',
          polygon: [
            { x: 20, y: 24 },
            { x: 29, y: 24 },
            { x: 29, y: 32 },
            { x: 20, y: 32 },
          ],
        },
      ],
    };

    const analysis = analyzeGeometry(testGeometry, methodology, kb);
    expect(analysis.roomPlacements).toBeDefined();
    expect(analysis.zoneRemedies).toBeDefined();

    const reviewState = buildInitialReviewState(analysis);
    expect(Object.keys(reviewState.findings).length).toBeGreaterThan(0);

    // Verify room findings are flagged
    const wrongRooms = Object.values(reviewState.findings).filter(
      f => f.type === 'room' && f.status === 'Wrong placement'
    );
    expect(wrongRooms.length).toBeGreaterThanOrEqual(3);

    // Render PDF Document to Buffer
    const doc = (
      <ReportPdfDocument
        property={{
          id: 'prop-test-plan',
          name: 'Test Floor Plan 30x50',
          address: 'Plot 30x50, Test Colony',
          lat: 28.6139,
          lng: 77.209,
          created_at: new Date().toISOString(),
        }}
        floor={{
          id: 'floor-ground',
          property_id: 'prop-test-plan',
          level: 0,
          label: 'Ground Floor',
          created_at: new Date().toISOString(),
        }}
        geometry={testGeometry}
        analysis={analysis}
        methodology={methodology}
        reviewState={reviewState}
      />
    );

    const blob = await pdf(doc).toBlob();
    expect(blob).toBeDefined();
    expect(blob.size).toBeGreaterThan(1000);

    const arrayBuf = await blob.arrayBuffer();
    const pdfBuffer = Buffer.from(arrayBuf);

    // Valid PDF signature check
    const headerStr = pdfBuffer.subarray(0, 5).toString('ascii');
    expect(headerStr).toBe('%PDF-');

    // Save sample PDF for inspection / artifacts
    const outDir = path.resolve(process.cwd(), 'public');
    if (!fs.existsSync(outDir)) {
      fs.mkdirSync(outDir, { recursive: true });
    }
    const outPath = path.join(outDir, 'sample_test_plan_report.pdf');
    fs.writeFileSync(outPath, pdfBuffer);
    expect(fs.existsSync(outPath)).toBe(true);
  });
});
