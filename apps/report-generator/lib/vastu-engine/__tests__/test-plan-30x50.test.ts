import { describe, expect, it } from 'vitest';
import { analyzeGeometry } from '../analysis';
import { getDefaultMethodology } from '../index';
import type { Geometry } from '../types';

describe('Test Floor Plan 30x50 (docs/Test_Floor_Plan_30x50.pdf Page 2 Answer Key)', () => {
  const m = getDefaultMethodology();

  // 30'-0" x 50'-0" rectangle = 1500 sq ft (15.00 hundred sq ft)
  // Origin at NW (0, 0), North is UP -> upBearing = 0
  // Centroid = (15, 25)
  // Entry gate on North boundary (x 18'-24', y 0)
  const geometry: Geometry = {
    plot: [
      { x: 0, y: 0 },
      { x: 30, y: 0 },
      { x: 30, y: 50 },
      { x: 0, y: 50 },
    ],
    centre: { x: 15, y: 25 },
    centreMode: 'plot_centroid',
    ftPerPx: 1.0,
    upBearing: 0,
    northRef: 'true',
    entrances: [
      { x: 21, y: 0 }, // Midpoint of entry gate (x: 18-24)
    ],
    rooms: [
      {
        label: 'Kitchen',
        type: 'kitchen',
        polygon: [
          { x: 14, y: 35 },
          { x: 27, y: 35 },
          { x: 27, y: 47 },
          { x: 14, y: 47 },
        ],
      },
      {
        label: 'Mandir',
        type: 'mandir',
        polygon: [
          { x: 20, y: 13 },
          { x: 27, y: 13 },
          { x: 27, y: 19 },
          { x: 20, y: 19 },
        ],
      },
      {
        label: 'Bedroom',
        type: 'bedroom',
        polygon: [
          { x: 0, y: 34 },
          { x: 14, y: 34 },
          { x: 14, y: 47 },
          { x: 0, y: 47 },
        ],
      },
      {
        label: 'Drawing room',
        type: 'living',
        polygon: [
          { x: 0, y: 5 },
          { x: 14, y: 5 },
          { x: 14, y: 19 },
          { x: 0, y: 19 },
        ],
      },
    ],
  };

  const expectedValues: Record<string, { value: number; pct: number; status: string }> = {
    N:   { value: 1.24, pct: 8.3, status: 'excess' },
    NNE: { value: 1.44, pct: 9.6, status: 'excess' },
    NE:  { value: 0.93, pct: 6.2, status: 'balanced' },
    ENE: { value: 0.53, pct: 3.5, status: 'deficient' },
    E:   { value: 0.45, pct: 3.0, status: 'deficient' },
    ESE: { value: 0.53, pct: 3.5, status: 'deficient' },
    SE:  { value: 0.93, pct: 6.2, status: 'balanced' },
    SSE: { value: 1.44, pct: 9.6, status: 'excess' },
    S:   { value: 1.24, pct: 8.3, status: 'excess' },
    SSW: { value: 1.44, pct: 9.6, status: 'excess' },
    SW:  { value: 0.93, pct: 6.2, status: 'balanced' },
    WSW: { value: 0.53, pct: 3.5, status: 'deficient' },
    W:   { value: 0.45, pct: 3.0, status: 'deficient' },
    WNW: { value: 0.53, pct: 3.5, status: 'deficient' },
    NW:  { value: 0.93, pct: 6.2, status: 'balanced' },
    NNW: { value: 1.44, pct: 9.6, status: 'excess' },
  };

  it('matches Page 2 expected zone values within +/- 0.02 and sum = 15.00', () => {
    const analysis = analyzeGeometry(geometry, m);
    expect(analysis.zones).toHaveLength(16);

    let totalComputed = 0;
    for (const z of analysis.zones) {
      totalComputed += z.value;
      const expected = expectedValues[z.code];
      expect(expected).toBeDefined();

      // Zone area check within +/- 0.02
      expect(z.value).toBeCloseTo(expected.value, 1);
      expect(Math.abs(z.value - expected.value)).toBeLessThanOrEqual(0.02);
    }

    // Total area must equal 15.00 hundred sq ft
    expect(totalComputed).toBeCloseTo(15.0, 1);
    expect(Math.abs(totalComputed - 15.0)).toBeLessThanOrEqual(0.02);
  });

  it('verifies entrance maps to N5/N6 pada and facing direction is North', () => {
    // Test both endpoints and midpoint of entrance gate (x: 18, 21, 24)
    const gWithPadas: Geometry = {
      ...geometry,
      entrances: [
        { x: 18.5, y: 0 }, // near N5
        { x: 23.5, y: 0 }, // near N6
      ],
    };
    const analysis = analyzeGeometry(gWithPadas, m);
    const activePadas = analysis.padas.filter(p => p.hasEntrance).map(p => p.code);
    expect(activePadas).toContain('N5');
    expect(activePadas).toContain('N6');
    expect(analysis.facingDirection).toContain('North');
  });

  it('verifies room dominant zones match Page 2 sanity checks', () => {
    const analysis = analyzeGeometry(geometry, m);
    expect(analysis.roomMappings).toBeDefined();
    const rooms = analysis.roomMappings!;

    const mandir = rooms.find(r => r.roomLabel === 'Mandir');
    expect(mandir).toBeDefined();
    expect(['NE', 'NNE']).toContain(mandir!.dominantZone);

    const kitchen = rooms.find(r => r.roomLabel === 'Kitchen');
    expect(kitchen).toBeDefined();
    expect(['SE', 'SSE']).toContain(kitchen!.dominantZone);

    const bedroom = rooms.find(r => r.roomLabel === 'Bedroom');
    expect(bedroom).toBeDefined();
    expect(['SW', 'SSW']).toContain(bedroom!.dominantZone);

    const drawing = rooms.find(r => r.roomLabel === 'Drawing room');
    expect(drawing).toBeDefined();
    expect(['NW', 'NNW']).toContain(drawing!.dominantZone);
  });
});

