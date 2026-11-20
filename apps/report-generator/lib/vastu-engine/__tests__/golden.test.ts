import { describe, expect, it } from 'vitest';
import { analyzeGeometry } from '../analysis';
import { getDefaultMethodology } from '../index';
import type { Geometry } from '../types';

/**
 * PRD §2.2 & TP §8 Golden Test:
 * Rebuilt plot: 37.5 ft × 67.5 ft rectangle.
 * Long axis East-West, front (entry) facing East.
 * In image space with upBearing = 270 (up is West, down is East):
 * Width along North-South (x): 37.5 ft ([-18.75, 18.75])
 * Depth along East-West (y): 67.5 ft ([-33.75, 33.75])
 * Centre at centroid (0, 0).
 * Unit: hundreds of sq ft.
 */
describe('Golden Test (PRD §2.2 & TP §8)', () => {
  const methodology = getDefaultMethodology();

  // 37.5 ft x 67.5 ft rectangle centered at (0, 0)
  // Scale ftPerPx = 1 (coordinates are directly in feet)
  const plot = [
    { x: -18.75, y: -33.75 },
    { x: 18.75, y: -33.75 },
    { x: 18.75, y: 33.75 },
    { x: -18.75, y: 33.75 },
  ];

  const geometry: Geometry = {
    plot,
    centre: { x: 0, y: 0 },
    centreMode: 'plot_centroid',
    ftPerPx: 1.0,
    upBearing: 270,
    northRef: 'true',
  };

  const pdfReference: Record<string, number> = {
    N: 0.74,
    NNE: 0.85,
    NE: 1.42,
    ENE: 2.58,
    E: 2.19,
    ESE: 2.66,
    SE: 1.36,
    SSE: 0.88,
    S: 0.76,
    SSW: 0.85,
    SW: 1.38,
    WSW: 2.67,
    W: 2.20,
    WNW: 2.50,
    NW: 1.41,
    NNW: 0.90,
  };

  const prdRebuilt: Record<string, number> = {
    N: 0.70,
    NNE: 0.82,
    NE: 1.46,
    ENE: 2.56,
    E: 2.27,
    ESE: 2.56,
    SE: 1.46,
    SSE: 0.82,
    S: 0.70,
    SSW: 0.82,
    SW: 1.46,
    WSW: 2.56,
    W: 2.27,
    WNW: 2.56,
    NW: 1.46,
    NNW: 0.82,
  };

  it('matches PRD §2.2 computed values and is within 0.15 of PDF values for every zone', () => {
    const analysis = analyzeGeometry(geometry, methodology);

    expect(analysis.zones).toHaveLength(16);

    let totalComputed = 0;
    const rows: {
      zone: string;
      computed: number;
      prd: number;
      pdf: number;
      devVsPdf: number;
    }[] = [];

    for (const z of analysis.zones) {
      const computed = Number(z.value.toFixed(2));
      totalComputed += z.value;
      const prdVal = prdRebuilt[z.code];
      const pdfVal = pdfReference[z.code];
      const dev = Math.abs(computed - pdfVal);

      rows.push({
        zone: z.code,
        computed,
        prd: prdVal,
        pdf: pdfVal,
        devVsPdf: Number(dev.toFixed(2)),
      });

      // Matches PRD §2.2 computed table
      expect(computed).toBeCloseTo(prdVal, 2);

      // Gate requirement: deviation vs PDF <= 0.15 for every zone
      expect(dev).toBeLessThanOrEqual(0.15);
    }

    // Total area: 37.5 * 67.5 = 2531.25 sq ft = 25.3125 hundred sq ft
    expect(totalComputed).toBeCloseTo(25.3125, 2);

    // Print table for user inspection
    console.log('\n=================== GOLDEN TEST RESULTS ===================');
    console.log(
      'Zone'.padEnd(6) +
        ' | ' +
        'Engine'.padStart(8) +
        ' | ' +
        'PRD §2.2'.padStart(8) +
        ' | ' +
        'PDF p.7'.padStart(8) +
        ' | ' +
        'Dev vs PDF'.padStart(10) +
        ' | Status'
    );
    console.log('-----------------------------------------------------------');
    for (const r of rows) {
      console.log(
        r.zone.padEnd(6) +
          ' | ' +
          r.computed.toFixed(2).padStart(8) +
          ' | ' +
          r.prd.toFixed(2).padStart(8) +
          ' | ' +
          r.pdf.toFixed(2).padStart(8) +
          ' | ' +
          r.devVsPdf.toFixed(2).padStart(10) +
          ' | ' +
          (r.devVsPdf <= 0.15 ? 'PASS' : 'FAIL')
      );
    }
    console.log('-----------------------------------------------------------');
    console.log(`Total Computed: ${totalComputed.toFixed(2)} hundred sq ft (2,531.25 sq ft)`);
    console.log('===========================================================\n');
  });
});
