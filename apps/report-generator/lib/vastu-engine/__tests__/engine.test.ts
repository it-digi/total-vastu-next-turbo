import { describe, expect, it } from 'vitest';
import { analyzeGeometry, computeReferenceLines, determineZoneStatus } from '../analysis';
import { getDefaultMethodology } from '../index';
import { polygonArea, polygonCentroid, rotatePolygon } from '../geometry';
import { buildChakraModel } from '../chakra-model';
import type { Geometry } from '../types';

describe('Vastu Engine Core Suite (TP §8)', () => {
  const methodology = getDefaultMethodology();

  describe('Square plot symmetry', () => {
    it('all four diagonal zones are equal and all four cardinal zones are equal', () => {
      // 100x100 square plot centered at (0, 0)
      const plot = [
        { x: -50, y: -50 },
        { x: 50, y: -50 },
        { x: 50, y: 50 },
        { x: -50, y: 50 },
      ];

      const geometry: Geometry = {
        plot,
        centre: { x: 0, y: 0 },
        centreMode: 'plot_centroid',
        ftPerPx: null, // percent mode
        upBearing: 0,  // up is North
        northRef: 'true',
      };

      const analysis = analyzeGeometry(geometry, methodology);
      const zoneMap = new Map(analysis.zones.map(z => [z.code, z.pct]));

      // Cardinal zones
      const n = zoneMap.get('N')!;
      const e = zoneMap.get('E')!;
      const s = zoneMap.get('S')!;
      const w = zoneMap.get('W')!;

      expect(n).toBeCloseTo(e, 4);
      expect(e).toBeCloseTo(s, 4);
      expect(s).toBeCloseTo(w, 4);

      // Diagonal zones
      const ne = zoneMap.get('NE')!;
      const se = zoneMap.get('SE')!;
      const sw = zoneMap.get('SW')!;
      const nw = zoneMap.get('NW')!;

      expect(ne).toBeCloseTo(se, 4);
      expect(se).toBeCloseTo(sw, 4);
      expect(sw).toBeCloseTo(nw, 4);

      // Total percent must equal 100%
      const sumPct = analysis.zones.reduce((sum, z) => sum + z.pct, 0);
      expect(sumPct).toBeCloseTo(100, 4);
    });
  });

  describe('Area conservation', () => {
    it('sum of zone areas strictly equals total plot area within 1e-6 precision', () => {
      const plots = [
        // Simple rectangle
        [
          { x: 0, y: 0 },
          { x: 200, y: 0 },
          { x: 200, y: 150 },
          { x: 0, y: 150 },
        ],
        // Irregular polygon (5 sides)
        [
          { x: 10, y: 20 },
          { x: 120, y: 5 },
          { x: 180, y: 90 },
          { x: 90, y: 160 },
          { x: 0, y: 100 },
        ],
        // L-shaped polygon
        [
          { x: 0, y: 0 },
          { x: 100, y: 0 },
          { x: 100, y: 40 },
          { x: 40, y: 40 },
          { x: 40, y: 100 },
          { x: 0, y: 100 },
        ],
      ];

      for (const plot of plots) {
        const centroid = polygonCentroid(plot);
        const totalArea = polygonArea(plot);

        const geometry: Geometry = {
          plot,
          centre: centroid,
          ftPerPx: null,
          upBearing: 47.5,
          northRef: 'true',
        };

        const analysis = analyzeGeometry(geometry, methodology);
        const sumPx = analysis.zones.reduce((sum, z) => sum + z.areaPx, 0);

        expect(Math.abs(sumPx - totalArea) / totalArea).toBeLessThan(1e-6);
      }
    });
  });

  describe('Rotation invariance', () => {
    it('rotating plot by theta and upBearing by -theta yields identical zone areas', () => {
      const basePlot = [
        { x: -30, y: -60 },
        { x: 40, y: -50 },
        { x: 50, y: 40 },
        { x: -40, y: 70 },
      ];
      const centre = { x: 0, y: 0 };
      const baseUpBearing = 65;

      const baseGeometry: Geometry = {
        plot: basePlot,
        centre,
        ftPerPx: 1.0,
        upBearing: baseUpBearing,
        northRef: 'true',
      };

      const baseAnalysis = analyzeGeometry(baseGeometry, methodology);

      const anglesToTest = [15, 45, 90, 137.5, 225, 310];

      for (const theta of anglesToTest) {
        const rotatedPlot = rotatePolygon(basePlot, centre, theta);
        const rotatedUpBearing = (baseUpBearing - theta + 3600) % 360;

        const rotatedGeometry: Geometry = {
          plot: rotatedPlot,
          centre,
          ftPerPx: 1.0,
          upBearing: rotatedUpBearing,
          northRef: 'true',
        };

        const rotatedAnalysis = analyzeGeometry(rotatedGeometry, methodology);

        for (let i = 0; i < 16; i++) {
          const baseZ = baseAnalysis.zones[i];
          const rotZ = rotatedAnalysis.zones[i];
          expect(rotZ.code).toBe(baseZ.code);
          expect(rotZ.value).toBeCloseTo(baseZ.value, 4);
        }
      }
    });
  });

  describe('N-zone wrap across 0°', () => {
    it('correctly handles the North zone spanning 348.75° to 11.25° across 0°/360° boundary', () => {
      // Create a quadrilateral spanning from bearing 355° to 5° across the 0° meridian
      // Both 355° and 5° are inside North [348.75°, 11.25°]
      const centre = { x: 0, y: 0 };
      const upBearing = 0; // up is North

      // Angular span from 355° to 5° across 0°
      const plot = [
        { x: -2, y: -80 },  // near 358.5°
        { x: 2, y: -80 },   // near 1.5°
        { x: 1, y: -40 },   // near 1.4°
        { x: -1, y: -40 },  // near 358.6°
      ];

      const geometry: Geometry = {
        plot,
        centre,
        ftPerPx: null,
        upBearing,
        northRef: 'true',
      };

      const analysis = analyzeGeometry(geometry, methodology);
      const northZone = analysis.zones.find(z => z.code === 'N')!;

      // All vertices have bearing within [358°, 2°], safely inside [348.75°, 11.25°]
      // North zone must capture 100% of this plot
      expect(northZone.pct).toBeCloseTo(100, 2);

      // Verify non-zero area was computed
      expect(northZone.areaPx).toBeGreaterThan(0);
      expect(analysis.totalAreaPx).toBeGreaterThan(0);
    });
  });

  describe('L-shaped plot', () => {
    it('computes correct zone distribution for an L-shaped plot with a missing corner', () => {
      // 100x100 square with missing top-right quadrant (50x50 missing at x > 0, y < 0)
      // When upBearing = 0 (up is North):
      // Missing quadrant is in North-East / East direction
      const plot = [
        { x: -50, y: -50 },
        { x: 0, y: -50 },
        { x: 0, y: 0 },
        { x: 50, y: 0 },
        { x: 50, y: 50 },
        { x: -50, y: 50 },
      ];

      const centre = polygonCentroid(plot);
      const totalArea = polygonArea(plot);
      expect(totalArea).toBe(7500); // 10000 - 2500

      const geometry: Geometry = {
        plot,
        centre,
        ftPerPx: 1.0,
        upBearing: 0,
        northRef: 'true',
      };

      const analysis = analyzeGeometry(geometry, methodology);

      // Area conservation holds
      const sumPx = analysis.zones.reduce((sum, z) => sum + z.areaPx, 0);
      expect(sumPx).toBeCloseTo(7500, 2);

      // NE zone should have less area than SW zone due to the cutout
      const neZone = analysis.zones.find(z => z.code === 'NE')!;
      const swZone = analysis.zones.find(z => z.code === 'SW')!;
      expect(neZone.areaPx).toBeLessThan(swZone.areaPx);
    });
  });

  describe('Chakra drawing model', () => {
    it('produces valid primitives across all required layers', () => {
      const plot = [
        { x: -50, y: -50 },
        { x: 50, y: -50 },
        { x: 50, y: 50 },
        { x: -50, y: 50 },
      ];

      const geometry: Geometry = {
        plot,
        centre: { x: 0, y: 0 },
        ftPerPx: 1.0,
        upBearing: 270,
        northRef: 'true',
      };

      const primitives = buildChakraModel(geometry, methodology);
      expect(primitives.length).toBeGreaterThan(100);

      const layers = new Set(primitives.map(p => p.layer));
      expect(layers.has('sectors')).toBe(true);
      expect(layers.has('padas')).toBe(true);
      expect(layers.has('rings')).toBe(true);
      expect(layers.has('ticks')).toBe(true);
      expect(layers.has('labels')).toBe(true);
      expect(layers.has('centre')).toBe(true);

      // 16 sector fills
      const sectorFills = primitives.filter(p => p.layer === 'sectors' && p.type === 'sector');
      expect(sectorFills).toHaveLength(16);

      // 32 pada dividers and texts
      const padaTexts = primitives.filter(p => p.layer === 'padas' && p.type === 'text');
      expect(padaTexts).toHaveLength(32);
    });
  });

  describe('Reference lines and status', () => {
    it('correctly calculates mean basis, multipliers, and assigns zone statuses', () => {
      const values = [1, 2, 3, 4];
      const definition = {
        basis: 'mean' as const,
        lines: [
          { key: 'upper', multiplier: 1.2, color: 'red', label: 'Upper' },
          { key: 'mid', multiplier: 1.0, color: 'green', label: 'Mid' },
          { key: 'lower', multiplier: 0.6, color: 'red', label: 'Lower' },
        ],
      };

      const { lines, basisValue } = computeReferenceLines(values, definition);
      expect(basisValue).toBe(2.5); // (1+2+3+4)/4

      const upper = lines.find(l => l.key === 'upper')!.value;
      const lower = lines.find(l => l.key === 'lower')!.value;
      expect(upper).toBeCloseTo(3.0); // 2.5 * 1.2
      expect(lower).toBeCloseTo(1.5); // 2.5 * 0.6

      expect(determineZoneStatus(1.0, lines, 'lower', 'upper')).toBe('deficient');
      expect(determineZoneStatus(2.0, lines, 'lower', 'upper')).toBe('balanced');
      expect(determineZoneStatus(3.5, lines, 'lower', 'upper')).toBe('excess');
    });
  });
});
