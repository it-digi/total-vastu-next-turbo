import type { Geometry, MethodologyConfig } from './types';
import type { PadaDevtaResult } from './report-v2.types';
import { sectorPolygon } from './zones';
import { clippedArea, maxDistance, polygonArea } from './geometry';

export const PADA_TO_DEVTA: Record<string, string> = {
  E1: 'Shikhi',
  E2: 'Prajanya',
  E3: 'Jayant',
  E4: 'Mahender',
  E5: 'Surya',
  E6: 'Satya',
  E7: 'Bhrisha',
  E8: 'Antriksh',

  S1: 'Anil',
  S2: 'Pusha',
  S3: 'Vitasta',
  S4: 'Grispatya',
  S5: 'Yama',
  S6: 'Gandharav',
  S7: 'Bhrigraj',
  S8: 'Mrighah',

  W1: 'Pitr',
  W2: 'Dauwarik',
  W3: 'Sugreev',
  W4: 'Pushpdant',
  W5: 'Varun',
  W6: 'Asur',
  W7: 'Shosha',
  W8: 'Papyakshma',

  N1: 'Roga',
  N2: 'Ahir',
  N3: 'Mukhya',
  N4: 'Bhallat',
  N5: 'Soma',
  N6: 'Bhujang',
  N7: 'Aditi',
  N8: 'Diti',
};

export const DEVTA_32_CHART_ORDER: string[] = [
  'E1', 'E2', 'E3', 'E4', 'E5', 'E6', 'E7', 'E8',
  'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8',
  'W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7', 'W8',
  'N1', 'N2', 'N3', 'N4', 'N5', 'N6', 'N7', 'N8',
];

/**
 * Computes the areas of all 32 Devtas across the entire plot as 11.25° radial wedges.
 * Results are returned strictly in the configured sample chart order (E1–E8, S1–S8, W1–W8, N1–N8).
 * Mathematical invariant: Sum of 32 Devta areas ≡ Total Plot Area.
 */
export function computePadaDevtaAreas(g: Geometry, m: MethodologyConfig): PadaDevtaResult[] {
  const plotAreaPx = polygonArea(g.plot);
  if (plotAreaPx <= 0 || g.upBearing === null || g.upBearing === undefined) {
    return DEVTA_32_CHART_ORDER.map(padaCode => {
      const padaCfg = m.padas.find(p => p.code === padaCode);
      return {
        padaCode,
        devtaName: PADA_TO_DEVTA[padaCode] ?? padaCode,
        startDeg: padaCfg?.startDeg ?? 0,
        endDeg: padaCfg?.endDeg ?? 11.25,
        areaSqft: 0,
        areaHundredSqft: 0,
        sharePct: 0,
      };
    });
  }

  const up = g.upBearing;
  const R = 2.5 * Math.max(maxDistance(g.plot, g.centre), 10);
  const totalPlotSqft = g.ftPerPx != null ? plotAreaPx * (g.ftPerPx ** 2) : plotAreaPx;

  return DEVTA_32_CHART_ORDER.map(padaCode => {
    const padaCfg = m.padas.find(p => p.code === padaCode);
    if (!padaCfg) {
      return {
        padaCode,
        devtaName: PADA_TO_DEVTA[padaCode] ?? padaCode,
        startDeg: 0,
        endDeg: 11.25,
        areaSqft: 0,
        areaHundredSqft: 0,
        sharePct: 0,
      };
    }

    const sector = sectorPolygon(g.centre, padaCfg.startDeg, padaCfg.endDeg, R, up);
    const px = clippedArea(g.plot, sector);
    const sqft = g.ftPerPx != null ? px * (g.ftPerPx ** 2) : px;
    const sharePct = plotAreaPx > 0 ? (px / plotAreaPx) * 100 : 0;

    return {
      padaCode,
      devtaName: PADA_TO_DEVTA[padaCode] ?? padaCode,
      startDeg: padaCfg.startDeg,
      endDeg: padaCfg.endDeg,
      areaSqft: Number(sqft.toFixed(2)),
      areaHundredSqft: Number((sqft / 100).toFixed(4)),
      sharePct: Number(sharePct.toFixed(2)),
    };
  });
}
