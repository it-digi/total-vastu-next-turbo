import { describe, expect, it } from 'vitest';
import {
  analyzeGeometry,
  bearingDifference,
  bearingOf,
  buildChakraModel,
  chakraRadius,
  chakraStage,
  clippedArea,
  computeGapLabel,
  computeReferenceLines,
  computeThresholds,
  computeZoneAreas,
  determineZoneStatus,
  getDefaultMethodology,
  intersectPolygons,
  multiPolygonArea,
  norm,
  northRotation,
  pointAt,
  polygonArea,
  polygonCentroid,
  ringArea,
  rotatePoint,
  rotatePolygon,
  sectorPolygon,
  upBearingFromCompass,
  type Geometry,
  type Point,
} from '..';
import { EMPTY_GEOMETRY } from '../../seed-geometry';

const m = getDefaultMethodology();
const square = (size: number, at = 0): Point[] => [
  { x: at, y: at },
  { x: at + size, y: at },
  { x: at + size, y: at + size },
  { x: at, y: at + size },
];
const geo = (o: Partial<Geometry> = {}): Geometry => ({
  ...EMPTY_GEOMETRY,
  plot: square(100),
  centre: { x: 50, y: 50 },
  upBearing: 0,
  ftPerPx: 1,
  ...o,
});
const sumPct = (g: Geometry) => analyzeGeometry(g, m).zones.reduce((s, z) => s + z.pct, 0);

describe('norm / bearingDifference wrap-around', () => {
  it.each([
    [-720, 0], [-360, 0], [-361, 359], [-1, 359], [-0.0001, 359.9999], [0, 0], [359.9999, 359.9999],
    [360, 0], [361, 1], [720, 0], [725.5, 5.5], [1e6, 280], [-1e6, 80],
  ])('norm(%s) = %s', (input, out) => {
    expect(norm(input)).toBeCloseTo(out, 6);
  });
  it('norm never leaves [0, 360) for anything finite', () => {
    for (let d = -1500; d <= 1500; d += 37.3) {
      const n = norm(d);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(360);
    }
  });
  it.each([[NaN], [Infinity], [-Infinity]])('norm(%s) is NaN, never a bogus bearing', (v) => {
    expect(Number.isNaN(norm(v))).toBe(true);
  });
  it.each([
    [10, 350, 20], [350, 10, 20], [0, 180, 180], [-180, 180, 0], [-350, 10, 0], [720, 0, 0], [359, 1, 2], [90, 270, 180], [-90, 90, 180],
  ])('bearingDifference(%s, %s) = %s', (a, b, out) => {
    expect(bearingDifference(a, b)).toBeCloseTo(out, 9);
  });
  it('bearingDifference is symmetric and bounded by 180 across the whole wrap range', () => {
    for (const a of [-720, -361, -90, 0, 45, 359, 360, 721]) {
      for (const b of [-540, -1, 0, 180, 270.5, 361, 1080]) {
        const d = bearingDifference(a, b);
        expect(d).toBeCloseTo(bearingDifference(b, a), 9);
        expect(d).toBeGreaterThanOrEqual(0);
        expect(d).toBeLessThanOrEqual(180);
      }
    }
  });
});

describe('compass / rotation conversions', () => {
  it.each([
    [0, 180], [56, 124], [180, 0], [270, 270], [360, 180], [-360, 180], [720, 180], [-56, 236], [540, 0],
  ])('upBearingFromCompass(%s) = %s', (c, up) => {
    expect(upBearingFromCompass(c)).toBeCloseTo(up, 9);
  });
  it('northRotation is its own inverse for any bearing, including wrapped input', () => {
    for (const up of [-720, -90, 0, 1, 124, 359.5, 361, 1000]) {
      expect(northRotation(northRotation(up))).toBeCloseTo(norm(up), 9);
    }
  });
  it('upBearingFromCompass(NaN) stays NaN rather than becoming a plausible bearing', () => {
    expect(Number.isNaN(upBearingFromCompass(NaN))).toBe(true);
  });
});

describe('pointAt / bearingOf round trip', () => {
  it.each([
    [0, 0], [45, 0], [90, 90], [359.9, 270], [720, 30], [-90, 120], [180, 180], [1, 359],
  ])('bearing %s with up=%s survives pointAt -> bearingOf', (b, up) => {
    const c = { x: 123, y: -45 };
    const p = pointAt(b, 500, c, up);
    expect(bearingOf(p, c, up)).toBeCloseTo(norm(b), 6);
  });
  it('a zero or negative radius collapses onto / mirrors through the centre', () => {
    const c = { x: 7, y: 9 };
    expect(pointAt(33, 0, c, 10)).toEqual(c);
    const p = pointAt(0, -10, c, 0);
    expect(p.x).toBeCloseTo(7);
    expect(p.y).toBeCloseTo(19);
  });
  it('bearingOf the centre itself is 0, not NaN', () => {
    expect(bearingOf({ x: 5, y: 5 }, { x: 5, y: 5 }, 0)).toBe(0);
  });
  it.each([
    [{ x: 0, y: -1 }, 0], [{ x: 1, y: 0 }, 90], [{ x: 0, y: 1 }, 180], [{ x: -1, y: 0 }, 270],
  ])('bearingOf cardinals on plan axes %j = %s', (p, expected) => {
    expect(bearingOf(p, { x: 0, y: 0 }, 0)).toBe(expected);
  });
  it('pointAt tolerates an enormous radius without losing the direction', () => {
    const p = pointAt(90, 1e12, { x: 0, y: 0 }, 0);
    expect(p.x).toBeCloseTo(1e12, -3);
    expect(Math.abs(p.y)).toBeLessThan(1e-3 * 1e12);
  });
});

describe('rotatePoint / rotatePolygon', () => {
  it.each([[90, 0, 1], [-270, 0, 1], [450, 0, 1], [180, -1, 0], [-180, -1, 0], [360, 1, 0], [-360, 1, 0], [720, 1, 0]])(
    'rotating (1,0) by %s deg lands on (%s, %s)',
    (a, x, y) => {
      const p = rotatePoint({ x: 1, y: 0 }, { x: 0, y: 0 }, a);
      expect(p.x).toBeCloseTo(x, 9);
      expect(p.y).toBeCloseTo(y, 9);
    },
  );
  it('a point on the origin does not move, whatever the angle', () => {
    for (const a of [-720, -1, 0, 33, 1e9]) expect(rotatePoint({ x: 4, y: 4 }, { x: 4, y: 4 }, a)).toEqual({ x: 4, y: 4 });
  });
  it.each([[NaN], [Infinity], [-Infinity]])('a non-finite angle (%s) poisons the point with NaN instead of silently returning it', (a) => {
    const p = rotatePoint({ x: 1, y: 0 }, { x: 0, y: 0 }, a);
    expect(Number.isNaN(p.x)).toBe(true);
    expect(Number.isNaN(p.y)).toBe(true);
  });
  it('rotatePolygon of an empty list is empty and rotation preserves area', () => {
    expect(rotatePolygon([], { x: 0, y: 0 }, 33)).toEqual([]);
    const sq = square(40, 10);
    for (const a of [-400, 13, 90, 721]) expect(polygonArea(rotatePolygon(sq, { x: 3, y: 3 }, a))).toBeCloseTo(1600, 6);
  });
});

describe('polygonArea / ringArea / multiPolygonArea', () => {
  it.each([
    ['no points', [], 0],
    ['a single point', [{ x: 5, y: 5 }], 0],
    ['two points', [{ x: 0, y: 0 }, { x: 5, y: 5 }], 0],
    ['three identical points', [{ x: 1, y: 1 }, { x: 1, y: 1 }, { x: 1, y: 1 }], 0],
    ['three collinear points', [{ x: 0, y: 0 }, { x: 5, y: 5 }, { x: 10, y: 10 }], 0],
    ['a bow-tie (signed areas cancel)', [{ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 10, y: 0 }, { x: 0, y: 10 }], 0],
    ['a unit square', square(1), 1],
    ['a counter-clockwise square', [...square(10)].reverse(), 100],
    ['a negative-coordinate square', square(10, -50), 100],
    ['a micro square', square(1e-6), 1e-12],
  ] as [string, Point[], number][])('polygonArea of %s', (_n, pts, area) => {
    expect(polygonArea(pts)).toBeCloseTo(area, 12);
  });
  it('polygonArea overflows to Infinity for astronomically large input rather than throwing', () => {
    expect(polygonArea([{ x: 0, y: 0 }, { x: 1e200, y: 0 }, { x: 1e200, y: 1e200 }])).toBe(Infinity);
  });
  it('polygonArea with a NaN vertex is NaN, not 0', () => {
    expect(Number.isNaN(polygonArea([{ x: NaN, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 0 }]))).toBe(true);
  });
  it('ringArea rejects rings under three points', () => {
    expect(ringArea([])).toBe(0);
    expect(ringArea([[0, 0], [1, 1]])).toBe(0);
  });
  it('multiPolygonArea subtracts holes and never goes negative', () => {
    expect(multiPolygonArea([])).toBe(0);
    expect(multiPolygonArea([[]])).toBe(0);
    const outer: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10]];
    const hole: [number, number][] = [[2, 2], [4, 2], [4, 4], [2, 4]];
    expect(multiPolygonArea([[outer, hole]])).toBe(96);
    const bigHole: [number, number][] = [[-5, -5], [50, -5], [50, 50], [-5, 50]];
    expect(multiPolygonArea([[outer, bigHole]])).toBe(0);
  });
});

describe('polygonCentroid', () => {
  it.each([
    ['an empty polygon', [], { x: 0, y: 0 }],
    ['a single point', [{ x: 3, y: 4 }], { x: 3, y: 4 }],
    ['two points (midpoint)', [{ x: 0, y: 0 }, { x: 10, y: 4 }], { x: 5, y: 2 }],
    ['three coincident points', [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }], { x: 0, y: 0 }],
    ['collinear points fall back to the mean', [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 2 }], { x: 1, y: 1 }],
    ['a clockwise rectangle', [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 2 }, { x: 0, y: 2 }], { x: 2, y: 1 }],
    ['a counter-clockwise rectangle', [{ x: 0, y: 0 }, { x: 0, y: 2 }, { x: 4, y: 2 }, { x: 4, y: 0 }], { x: 2, y: 1 }],
    ['a negative-coordinate rectangle', [{ x: -4, y: -2 }, { x: 0, y: -2 }, { x: 0, y: 0 }, { x: -4, y: 0 }], { x: -2, y: -1 }],
  ] as [string, Point[], Point][])('centroid of %s', (_n, pts, c) => {
    const r = polygonCentroid(pts);
    expect(r.x).toBeCloseTo(c.x, 9);
    expect(r.y).toBeCloseTo(c.y, 9);
  });
  it('centroid of an L shape sits inside its bounding box, offset toward the heavy leg', () => {
    const L: Point[] = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 2 }, { x: 2, y: 2 }, { x: 2, y: 10 }, { x: 0, y: 10 }];
    const c = polygonCentroid(L);
    expect(c.x).toBeCloseTo(c.y, 9); // symmetric about the diagonal
    expect(c.x).toBeGreaterThan(0);
    expect(c.x).toBeLessThan(5);
  });
  it('centroid is translation-equivariant even at 1e9 offsets', () => {
    const base = polygonCentroid([{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 2 }, { x: 0, y: 2 }]);
    const off = 1e9;
    const shifted = polygonCentroid([{ x: off, y: off }, { x: off + 4, y: off }, { x: off + 4, y: off + 2 }, { x: off, y: off + 2 }]);
    expect(shifted.x - off).toBeCloseTo(base.x, 0);
    expect(shifted.y - off).toBeCloseTo(base.y, 0);
  });
  it('a NaN vertex yields NaN coordinates, not a silent zero', () => {
    const c = polygonCentroid([{ x: NaN, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 0 }]);
    expect(Number.isNaN(c.x)).toBe(true);
  });
});

describe('intersectPolygons / clippedArea', () => {
  const sq = square(10);
  it.each([
    ['disjoint polygons', sq, square(1, 100), 0],
    ['identical polygons', sq, sq, 100],
    ['half-overlapping', sq, [{ x: 5, y: -5 }, { x: 15, y: -5 }, { x: 15, y: 15 }, { x: 5, y: 15 }], 50],
    ['a subject entirely inside the clipper', square(2, 4), sq, 4],
    ['edge-touching (zero-area contact)', sq, [{ x: 10, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 10 }, { x: 10, y: 10 }], 0],
    ['corner-touching', sq, [{ x: 10, y: 10 }, { x: 20, y: 10 }, { x: 20, y: 20 }, { x: 10, y: 20 }], 0],
    ['a pre-closed ring (first == last)', [...sq, sq[0]], sq, 100],
    ['reverse winding', [...sq].reverse(), sq, 100],
  ] as [string, Point[], Point[], number][])('%s -> area %s', (_n, a, b, area) => {
    expect(clippedArea(a, b)).toBeCloseTo(area, 9);
  });
  it.each([[[]], [[{ x: 0, y: 0 }]], [[{ x: 0, y: 0 }, { x: 1, y: 1 }]]] as [Point[]][])('polygons with under 3 points (%j) intersect to nothing', (few) => {
    expect(intersectPolygons(few, sq)).toEqual([]);
    expect(intersectPolygons(sq, few)).toEqual([]);
    expect(clippedArea(few, sq)).toBe(0);
  });
  it('a degenerate three-identical-point subject clips to zero area', () => {
    expect(clippedArea([{ x: 5, y: 5 }, { x: 5, y: 5 }, { x: 5, y: 5 }], sq)).toBe(0);
  });
  it.each([[NaN], [Infinity], [-Infinity]])('a non-finite vertex (%s) in a simple triangle yields an empty intersection, not a throw', (bad) => {
    expect(intersectPolygons([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: bad, y: 1 }], sq)).toEqual([]);
  });
});

describe('sectorPolygon', () => {
  it.each([
    [348.75, 11.25], [0, 0], [10, 10], [350, 10], [0, 360], [180, 90],
  ])('wedge %s..%s is a closed ring with 16 arc steps', (s, e) => {
    const poly = sectorPolygon({ x: 0, y: 0 }, s, e, 10, 0);
    expect(poly).toHaveLength(19);
    expect(poly[0]).toEqual(poly[poly.length - 1]);
  });
  it('a wrapping wedge (348.75 -> 11.25) covers 22.5 degrees, not 337.5', () => {
    const poly = sectorPolygon({ x: 0, y: 0 }, 348.75, 11.25, 100, 0);
    // sector area ~ (22.5/360) * pi * r^2, the 16-gon approximation sits just under
    const area = polygonArea(poly);
    expect(area).toBeGreaterThan(900);
    expect(area).toBeLessThan((22.5 / 360) * Math.PI * 100 * 100);
  });
  it('start == end degenerates to a full circle (end is bumped by 360)', () => {
    const area = polygonArea(sectorPolygon({ x: 0, y: 0 }, 90, 90, 100, 0));
    expect(area).toBeGreaterThan(0.95 * Math.PI * 100 * 100);
  });
});

describe('computeZoneAreas / analyzeGeometry stress', () => {
  it('returns 16 zero rows when orientation is missing', () => {
    const zones = computeZoneAreas(geo({ upBearing: null }), m);
    expect(zones).toHaveLength(16);
    expect(zones.every((z) => z.areaPx === 0 && z.pct === 0 && z.sqft === null)).toBe(true);
  });
  it('returns zero rows for an empty plot', () => {
    expect(computeZoneAreas(geo({ plot: [] }), m).every((z) => z.areaPx === 0)).toBe(true);
  });
  it('analyzeGeometry refuses to run without a bearing', () => {
    expect(() => analyzeGeometry(geo({ upBearing: null }), m)).toThrow(/upBearing/);
  });
  it.each([[0], [-360], [360], [720], [-720], [1080.5]])('upBearing %s is equivalent to its normalised value', (up) => {
    const a = analyzeGeometry(geo({ upBearing: up }), m).zones.map((z) => z.pct);
    const b = analyzeGeometry(geo({ upBearing: norm(up) }), m).zones.map((z) => z.pct);
    a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 6));
  });
  it('a degenerate (collinear) plot analyses to all-zero zones without throwing', () => {
    const a = analyzeGeometry(geo({ plot: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 0 }] }), m);
    expect(a.totalAreaPx).toBe(0);
    expect(a.zones.every((z) => z.pct === 0)).toBe(true);
  });
  it('a bow-tie plot (zero signed area) is treated as having no area', () => {
    const a = analyzeGeometry(geo({ plot: [{ x: 0, y: 0 }, { x: 100, y: 100 }, { x: 100, y: 0 }, { x: 0, y: 100 }] }), m);
    expect(a.totalAreaPx).toBe(0);
  });
  it.each([
    ['a centre far outside the plot', { centre: { x: 5000, y: -3000 } }],
    ['a negative-coordinate plot', { plot: square(100, -500), centre: { x: -450, y: -450 } }],
    ['a huge plot', { plot: square(1e7), centre: { x: 5e6, y: 5e6 } }],
    ['a sub-pixel plot', { plot: square(1e-3), centre: { x: 5e-4, y: 5e-4 } }],
    ['a centre exactly on a vertex', { centre: { x: 0, y: 0 } }],
  ])('zone percentages still sum to 100 with %s', (_n, over) => {
    expect(sumPct(geo(over as Partial<Geometry>))).toBeCloseTo(100, 4);
  });
  it('a centre far outside the plot leaves most zones empty but the plot area unchanged', () => {
    const a = analyzeGeometry(geo({ centre: { x: 5000, y: -3000 } }), m);
    expect(a.totalAreaPx).toBeCloseTo(10000, 6);
    expect(a.zones.filter((z) => z.pct > 0).length).toBeLessThan(16);
  });
  it('ftPerPx scales area quadratically; 0 collapses it; null means unknown', () => {
    expect(analyzeGeometry(geo({ ftPerPx: 2 }), m).totalAreaSqft).toBeCloseTo(40000);
    expect(analyzeGeometry(geo({ ftPerPx: 0 }), m).totalAreaSqft).toBe(0);
    expect(analyzeGeometry(geo({ ftPerPx: null }), m).totalAreaSqft).toBeNull();
  });
  // BUG: lib/vastu-engine/analysis.ts:~150 and zones.ts:~48 square ftPerPx, so a negative scale silently reports a
  // positive area (40000 sq ft for -2 ft/px). Suggested fix: treat ftPerPx <= 0 as "unknown" (null).
  it.fails('a negative ftPerPx is not turned into a plausible positive area', () => {
    expect(analyzeGeometry(geo({ ftPerPx: -2 }), m).totalAreaSqft).toBeNull();
  });
  // BUG: lib/vastu-engine/geometry.ts:106 (intersectPolygons): a NaN centre makes sectorPolygon vertices NaN and polygon-clipping
  // throws "Tried to create degenerate segment" through analyzeGeometry. Suggested fix: bail out to zero-area zones in
  // computeZoneAreas when centre/plot are not finite.
  it.fails('a NaN centre degrades to empty zones instead of throwing from polygon-clipping', () => {
    expect(() => analyzeGeometry(geo({ centre: { x: NaN, y: 0 } }), m)).not.toThrow();
  });
});

describe('reference lines and zone status', () => {
  const lines = [
    { key: 'lower', label: 'L', multiplier: 0.5, color: '#000', value: 1 },
    { key: 'upper', label: 'U', multiplier: 1.5, color: '#000', value: 2 },
  ];
  it('no zone values give a zero basis and zeroed lines', () => {
    const r = computeReferenceLines([], m.referenceLines);
    expect(r.basisValue).toBe(0);
    expect(r.lines.every((l) => l.value === 0)).toBe(true);
  });
  it.each([
    [[1, 2, 3, 10], 2.5], [[5], 5], [[3, 1, 2], 2], [[0, 0, 0, 0], 0], [[-4, -2], -3],
  ] as [number[], number][])('median basis of %j is %s', (vals, basis) => {
    expect(computeReferenceLines(vals, { ...m.referenceLines, basis: 'median' }).basisValue).toBe(basis);
  });
  it('median does not mutate the input array', () => {
    const vals = [3, 1, 2];
    computeReferenceLines(vals, { ...m.referenceLines, basis: 'median' });
    expect(vals).toEqual([3, 1, 2]);
  });
  it('a NaN value poisons a mean basis', () => {
    expect(Number.isNaN(computeReferenceLines([NaN, 1], { ...m.referenceLines, basis: 'mean' }).basisValue)).toBe(true);
  });
  it.each([
    [0.5, 'deficient'], [1 - 1e-7, 'balanced'], [1, 'balanced'], [1.5, 'balanced'], [2, 'balanced'], [2 + 1e-7, 'balanced'], [2.00001, 'excess'], [-5, 'deficient'], [1e12, 'excess'],
  ])('value %s against 1..2 is %s', (v, status) => {
    expect(determineZoneStatus(v, lines, 'lower', 'upper')).toBe(status);
  });
  it('unknown line keys disable that side of the check', () => {
    expect(determineZoneStatus(-1e9, lines, 'nope', 'upper')).toBe('balanced');
    expect(determineZoneStatus(1e9, lines, 'lower', 'nope')).toBe('balanced');
    expect(determineZoneStatus(5, [], 'a', 'b')).toBe('balanced');
  });
  // BUG: lib/vastu-engine/analysis.ts:56-71. NaN compares false to both thresholds so a corrupt value is reported as
  // 'balanced' (the all-clear). Suggested fix: if (!Number.isFinite(value)) return 'deficient' (or throw).
  it.fails('a NaN value is not reported as balanced', () => {
    expect(determineZoneStatus(NaN, lines, 'lower', 'upper')).not.toBe('balanced');
  });
});

describe('computeThresholds / computeGapLabel', () => {
  it('empty input yields zero lines tagged pending', () => {
    const t = computeThresholds([]);
    expect([t.min.value, t.avg.value, t.max.value]).toEqual([0, 0, 0]);
    expect(t.statusNote).toBe('Pending confirmation');
  });
  it('all-zero values give zero thresholds with no division blow-up', () => {
    const t = computeThresholds([0, 0, 0]);
    expect(t.min.value).toBe(0);
    expect(t.max.value).toBe(0);
    expect(Number.isNaN(t.avg.value)).toBe(false);
  });
  it('a single value is scaled by the default multipliers', () => {
    const t = computeThresholds([5]);
    expect(t.avg.value).toBe(5);
    expect(t.min.value).toBe(2.95);
    expect(t.max.value).toBe(7.95);
  });
  it('percentile strategy does not index past the end for 1 element', () => {
    const t = computeThresholds([7], { strategy: 'statistical', statisticalMethod: 'percentiles' } as never);
    expect(t.min.value).toBe(7);
    expect(t.max.value).toBe(7);
  });
  it.each([
    [10, 1, 5, '+5.00'], [0, 1, 5, '-1.00'], [3, 1, 5, undefined], [5, 1, 5, undefined], [5.00001, 1, 5, undefined],
    [5.001, 1, 5, '+0.00'], [1, 1, 5, undefined], [NaN, 1, 5, undefined], [-1e9, 1, 5, '-1000000001.00'],
  ])('gap label for %s in [%s, %s] is %s', (v, lo, hi, out) => {
    expect(computeGapLabel(v, lo, hi)).toBe(out);
  });
});

describe('chakraRadius / chakraStage bounds', () => {
  it.each([
    ['an empty plot', geo({ plot: [] }), 200],
    ['a tiny plot', geo({ plot: square(2), centre: { x: 1, y: 1 } }), 200],
    ['a plot of coincident points', geo({ plot: [{ x: 5, y: 5 }, { x: 5, y: 5 }, { x: 5, y: 5 }], centre: { x: 5, y: 5 } }), 200],
  ])('chakraRadius floors at 200 for %s', (_n, g, r) => {
    expect(chakraRadius(g)).toBe(r);
  });
  it('chakraRadius grows with the farthest vertex, scaled by 1.15', () => {
    expect(chakraRadius(geo({ plot: [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 0, y: 1000 }], centre: { x: 0, y: 0 } }))).toBeCloseTo(1150, 6);
  });
  it.each([
    ['a 0 x 0 image', 0, 0],
    ['a negative-size image', -50, -50],
    ['a 1 x 1 image', 1, 1],
    ['a very wide strip', 5000, 10],
    ['a very tall strip', 10, 5000],
    ['an odd-sized image', 333, 777],
    ['a gigantic image', 20000, 20000],
  ])('stage always covers the full wheel for %s', (_n, w, h) => {
    const g = geo();
    const s = chakraStage(g, w, h);
    const reach = chakraRadius(g) * 1.17;
    expect(s.x).toBeLessThanOrEqual(0);
    expect(s.y).toBeLessThanOrEqual(0);
    expect(s.x).toBeLessThanOrEqual(g.centre.x - reach);
    expect(s.y).toBeLessThanOrEqual(g.centre.y - reach);
    expect(s.x + s.width).toBeGreaterThanOrEqual(g.centre.x + reach);
    expect(s.y + s.height).toBeGreaterThanOrEqual(g.centre.y + reach);
    expect(s.width).toBeGreaterThan(0);
    expect(s.height).toBeGreaterThan(0);
  });
  it.each([
    ['top-left', { x: -1000, y: -1000 }],
    ['bottom-right', { x: 5000, y: 5000 }],
    ['top-right', { x: 5000, y: -1000 }],
    ['bottom-left', { x: -1000, y: 5000 }],
  ])('an off-centre wheel past the %s corner still fits in the stage', (_n, centre) => {
    const g = geo({ centre });
    const s = chakraStage(g, 200, 200);
    const reach = chakraRadius(g) * 1.17;
    expect(s.x).toBeLessThanOrEqual(centre.x - reach);
    expect(s.y).toBeLessThanOrEqual(centre.y - reach);
    expect(s.x + s.width).toBeGreaterThanOrEqual(centre.x + reach);
    expect(s.y + s.height).toBeGreaterThanOrEqual(centre.y + reach);
  });
  it('stage origin and size are whole pixels', () => {
    const s = chakraStage(geo({ centre: { x: 33.3, y: 71.7 } }), 123.4, 567.8);
    for (const v of Object.values(s)) expect(Number.isInteger(v)).toBe(true);
  });
  it('the image itself is always fully inside the stage', () => {
    for (const [w, h] of [[10, 10], [4000, 3000], [1, 9999]]) {
      const s = chakraStage(geo({ centre: { x: w / 2, y: h / 2 }, plot: square(Math.min(w, h)) }), w, h);
      expect(s.x + s.width).toBeGreaterThanOrEqual(w);
      expect(s.y + s.height).toBeGreaterThanOrEqual(h);
    }
  });
  // BUG: lib/vastu-engine/chakra-model.ts:~29-31. Non-finite image dimensions flow straight into the stage rect, giving
  // NaN or Infinity width/height that the canvas / Konva stage cannot size. Suggested fix: coerce non-finite
  // imageWidth/imageHeight to 0 before the max()/min() maths.
  it.fails.each([[NaN, 100], [Infinity, 100], [100, Infinity]])('a non-finite image size (%s x %s) still produces a finite stage', (w, h) => {
    const s = chakraStage(geo(), w, h);
    for (const v of Object.values(s)) expect(Number.isFinite(v)).toBe(true);
  });
});

describe('buildChakraModel', () => {
  it('draws only the centre marker (3 primitives) when orientation is unset', () => {
    const prims = buildChakraModel(geo({ upBearing: null }), m);
    expect(prims).toHaveLength(3);
    expect(prims.every((p) => p.layer === 'centre')).toBe(true);
  });
  it('treats undefined orientation like null', () => {
    expect(buildChakraModel(geo({ upBearing: undefined as never }), m)).toHaveLength(3);
  });
  it('emits 16 sectors and 32 pada labels for the default methodology', () => {
    const prims = buildChakraModel(geo(), m);
    expect(prims.filter((p) => p.type === 'sector')).toHaveLength(16);
    expect(prims.filter((p) => p.type === 'text' && p.layer === 'padas')).toHaveLength(32);
  });
  it('dimming removes the attribute ring and lowers sector opacity', () => {
    const normal = buildChakraModel(geo(), m);
    const dim = buildChakraModel(geo(), m, { dimChakra: true });
    expect(dim.length).toBe(normal.length - 1);
    const maxDim = Math.max(...dim.filter((p) => p.type === 'sector').map((p) => (p as { opacity?: number }).opacity ?? 0));
    expect(maxDim).toBeLessThanOrEqual(0.05);
  });
  it('attribute text is hidden below radius 220 and shown at or above it', () => {
    const attrs = (r: number) => buildChakraModel(geo(), m, { radius: r }).filter((p) => p.type === 'text' && p.layer === 'labels').length;
    expect(attrs(219)).toBe(16 + 4);
    expect(attrs(220)).toBe(32 + 4);
  });
  it.each([[0], [-100], [1e-9], [1e9]])('a radius of %s still yields a full primitive set without throwing', (radius) => {
    expect(() => buildChakraModel(geo(), m, { radius })).not.toThrow();
    expect(buildChakraModel(geo(), m, { radius }).length).toBeGreaterThan(400);
  });
  it('zone highlights are case-insensitive; avoid colours differ from highlight colours', () => {
    const prims = buildChakraModel(geo(), m, { highlightZones: ['ne'], avoidZones: ['sw'] });
    const ops = prims.filter((p) => p.type === 'sector').map((p) => (p as { opacity?: number }).opacity);
    expect(ops.filter((o) => o === 0.35)).toHaveLength(1);
    expect(ops.filter((o) => o === 0.28)).toHaveLength(1);
    expect(prims.filter((p) => p.type === 'sector' && p.fill === '#10b981')).toHaveLength(1);
  });
  it('unknown highlight codes change nothing', () => {
    const base = buildChakraModel(geo(), m);
    expect(buildChakraModel(geo(), m, { highlightZones: ['XYZ', ''], avoidZones: ['??'] })).toEqual(base);
  });
  it('rooms with fewer than three points are skipped; the highlighted room matches by id or label', () => {
    const rooms = [
      { id: 'a', label: 'Hall', type: 'x', polygon: [{ x: 0, y: 0 }, { x: 1, y: 1 }] },
      { id: 'b', label: 'Kitchen', type: 'x', polygon: [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 1, y: 0 }] },
      { label: 'Study', type: 'x', polygon: [{ x: 5, y: 5 }, { x: 6, y: 5 }, { x: 6, y: 6 }] },
    ];
    const byId = buildChakraModel(geo({ rooms }), m, { highlightRoomId: 'b' }).filter((p) => p.type === 'polygon');
    expect(byId).toHaveLength(2);
    expect(byId.filter((p) => (p as { fill: string }).fill === '#ef4444')).toHaveLength(1);
    const byLabel = buildChakraModel(geo({ rooms }), m, { highlightRoomId: 'Study' }).filter((p) => p.type === 'polygon');
    expect(byLabel.filter((p) => (p as { fill: string }).fill === '#ef4444')).toHaveLength(1);
  });
  it('wheel text rotation stays within [0, 360) for wrapped bearings', () => {
    for (const up of [-720, -90, 0, 359.99, 721]) {
      for (const p of buildChakraModel(geo({ upBearing: up }), m)) {
        if (p.type === 'text') {
          expect(p.rotation).toBeGreaterThanOrEqual(0);
          expect(p.rotation).toBeLessThan(360);
        }
      }
    }
  });
  it('a NaN bearing is not treated as "unset": it renders a full wheel of NaN coordinates', () => {
    const prims = buildChakraModel(geo({ upBearing: NaN }), m);
    expect(prims.length).toBeGreaterThan(400);
    expect(prims.some((p) => p.type === 'line' && Number.isNaN(p.x2))).toBe(true);
  });
});
