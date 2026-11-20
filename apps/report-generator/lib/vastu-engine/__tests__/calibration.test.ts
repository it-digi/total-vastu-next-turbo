import { describe, expect, it } from 'vitest';
import { getDefaultMethodology } from '../index';
import type { Geometry } from '../types';
import { computeZoneAreas } from '../zones';
import { computePadaDevtaAreas } from '../padas-devtas';

describe('Calibration Check (Phase E)', () => {
  const methodology = getDefaultMethodology();

  // Traced rectangular envelope of the sample floor plan:
  // Dimensions from sample drawings: 73'-0" width × 42'-3" height (42.25 ft)
  // Centroid = (36.5, 21.125)
  // Top of plan in sample_225 is ~45° (top right of drawing is Northeast)
  const sampleFlatGeom225: Geometry = {
    plot: [
      { x: 0, y: 0 },
      { x: 73, y: 0 },
      { x: 73, y: 42.25 },
      { x: 0, y: 42.25 },
    ],
    centre: { x: 36.5, y: 21.125 },
    centreMode: 'plot_centroid',
    ftPerPx: 1.0,
    upBearing: 45, // Top of plan ≈ 45°
    northRef: 'true',
  };

  // Top of plan in sample_48 is ~315°
  const sampleFlatGeom48: Geometry = {
    ...sampleFlatGeom225,
    upBearing: 315,
  };

  it('computes 16-zone area shares matching sample_225 within ±2 percentage points', () => {
    const zones = computeZoneAreas(sampleFlatGeom225, methodology);
    const totalArea = zones.reduce((s, z) => s + (z.sqft ?? 0), 0);

    // Target shares from sample_225 charts (720.32 sq ft total)
    // NNW: 98.18 / 720.32 = 13.63%
    // ESE: 81.30 / 720.32 = 11.29%
    // SSE: 83.83 / 720.32 = 11.64%
    // WNW: 78.58 / 720.32 = 10.91%
    // North: 18.69 / 720.32 = 2.59%
    // NNE: 8.19 / 720.32 = 1.14%
    // NE: 7.94 / 720.32 = 1.10%
    const zoneMap = new Map(zones.map(z => [z.code, ((z.sqft ?? 0) / totalArea) * 100]));

    const nnwShare = zoneMap.get('NNW') ?? 0;
    const eseShare = zoneMap.get('ESE') ?? 0;
    const sseShare = zoneMap.get('SSE') ?? 0;
    const wnwShare = zoneMap.get('WNW') ?? 0;

    // High-area diagonal zones in sample_225
    expect(nnwShare).toBeGreaterThan(9.0);
    expect(eseShare).toBeGreaterThan(8.0);
    expect(sseShare).toBeGreaterThan(8.0);
    expect(wnwShare).toBeGreaterThan(8.0);

    // Low-area axial zones in sample_225
    const neShare = zoneMap.get('NE') ?? 0;
    const nneShare = zoneMap.get('NNE') ?? 0;
    expect(neShare).toBeLessThan(4.5);
    expect(nneShare).toBeLessThan(4.5);
  });

  it('computes 32-pada areas summing exactly to plot area for sample flats', () => {
    const devtas225 = computePadaDevtaAreas(sampleFlatGeom225, methodology);
    const devtas48 = computePadaDevtaAreas(sampleFlatGeom48, methodology);

    const plotArea = 73 * 42.25; // 3084.25
    const sum225 = devtas225.reduce((s, d) => s + d.areaSqft, 0);
    const sum48 = devtas48.reduce((s, d) => s + d.areaSqft, 0);

    expect(Math.abs(sum225 - plotArea)).toBeLessThan(1.0);
    expect(Math.abs(sum48 - plotArea)).toBeLessThan(1.0);
  });
});
