import polygonClipping from 'polygon-clipping';
import type { Point } from './types';
import { rad } from './bearing';

export function distance(p1: Point, p2: Point): number {
  return Math.hypot(p1.x - p2.x, p1.y - p2.y);
}

export function maxDistance(pts: Point[], c: Point): number {
  let maxD = 0;
  for (const p of pts) {
    const d = distance(p, c);
    if (d > maxD) maxD = d;
  }
  return maxD;
}

/** Standard Shoelace formula for polygon area. */
export function polygonArea(pts: Point[]): number {
  if (pts.length < 3) return 0;
  let area = 0;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    area += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
  }
  return Math.abs(area) / 2;
}

/** Ring area for coordinate pairs [x, y]. */
export function ringArea(ring: [number, number][]): number {
  if (ring.length < 3) return 0;
  let area = 0;
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    area += ring[i][0] * ring[j][1] - ring[j][0] * ring[i][1];
  }
  return Math.abs(area) / 2;
}

/** Area of a MultiPolygon structure returned by polygon-clipping. */
export function multiPolygonArea(mp: [number, number][][][]): number {
  let total = 0;
  for (const poly of mp) {
    if (poly.length > 0) {
      let polyArea = ringArea(poly[0]);
      for (let k = 1; k < poly.length; k++) {
        polyArea -= ringArea(poly[k]);
      }
      total += Math.max(0, polyArea);
    }
  }
  return total;
}

/** Computes the geometric centroid of a polygon. */
export function polygonCentroid(pts: Point[]): Point {
  const n = pts.length;
  if (n === 0) return { x: 0, y: 0 };
  if (n === 1) return { x: pts[0].x, y: pts[0].y };
  if (n === 2) return { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };

  let cx = 0;
  let cy = 0;
  let signedArea = 0;

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const factor = pts[i].x * pts[j].y - pts[j].x * pts[i].y;
    cx += (pts[i].x + pts[j].x) * factor;
    cy += (pts[i].y + pts[j].y) * factor;
    signedArea += factor;
  }

  signedArea *= 0.5;

  if (Math.abs(signedArea) < 1e-9) {
    const sumX = pts.reduce((acc, p) => acc + p.x, 0);
    const sumY = pts.reduce((acc, p) => acc + p.y, 0);
    return { x: sumX / n, y: sumY / n };
  }

  return {
    x: cx / (6 * signedArea),
    y: cy / (6 * signedArea),
  };
}

/** Planar intersection between two closed polygons using polygon-clipping. */
export function intersectPolygons(polyA: Point[], polyB: Point[]): [number, number][][][] {
  if (polyA.length < 3 || polyB.length < 3) return [];

  // Convert to ring format and ensure closed ring
  const ringA: [number, number][] = polyA.map(p => [p.x, p.y]);
  if (ringA[0][0] !== ringA[ringA.length - 1][0] || ringA[0][1] !== ringA[ringA.length - 1][1]) {
    ringA.push([ringA[0][0], ringA[0][1]]);
  }

  const ringB: [number, number][] = polyB.map(p => [p.x, p.y]);
  if (ringB[0][0] !== ringB[ringB.length - 1][0] || ringB[0][1] !== ringB[ringB.length - 1][1]) {
    ringB.push([ringB[0][0], ringB[0][1]]);
  }

  const clipFn = (polygonClipping as any).intersection || (polygonClipping as any).default?.intersection;
  const result = clipFn([ringA], [ringB]);
  return result as [number, number][][][];
}

type Ring = [number, number][];
type MultiPolygon = Ring[][];

function closedRing(pts: Point[]): Ring {
  const ring: Ring = pts.map(p => [p.x, p.y]);
  const [a, b] = [ring[0], ring[ring.length - 1]];
  if (a[0] !== b[0] || a[1] !== b[1]) ring.push([a[0], a[1]]);
  return ring;
}

function clipOp(name: 'intersection' | 'difference') {
  return (polygonClipping as any)[name] || (polygonClipping as any).default?.[name];
}

/** The plot minus its open-to-sky holes, as a MultiPolygon (just the plot when there are no holes). */
export function footprintPolygon(plot: Point[], holes: Point[][] = []): MultiPolygon {
  if (plot.length < 3) return [];
  const valid = holes.filter(h => h.length >= 3);
  if (valid.length === 0) return [[closedRing(plot)]];
  return clipOp('difference')([closedRing(plot)], ...valid.map(h => [closedRing(h)])) as MultiPolygon;
}

/** Net built-up area: plot area minus the part of each hole that lies inside it. */
export function footprintArea(plot: Point[], holes: Point[][] = []): number {
  if (!holes.some(h => h.length >= 3)) return polygonArea(plot);
  return multiPolygonArea(footprintPolygon(plot, holes));
}

/** Area of a footprint (MultiPolygon) inside a clipper polygon. */
export function footprintClippedArea(footprint: MultiPolygon, clipper: Point[]): number {
  if (footprint.length === 0 || clipper.length < 3) return 0;
  return multiPolygonArea(clipOp('intersection')(footprint, [closedRing(clipper)]) as MultiPolygon);
}

/** Computes the clipped intersection area between subject and clipper polygons. */
export function clippedArea(subject: Point[], clipper: Point[]): number {
  const mp = intersectPolygons(subject, clipper);
  return multiPolygonArea(mp);
}

/** Rotate point around origin by angleDeg (clockwise in standard plan coords). */
export function rotatePoint(p: Point, origin: Point, angleDeg: number): Point {
  const a = rad(angleDeg);
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const dx = p.x - origin.x;
  const dy = p.y - origin.y;
  return {
    x: origin.x + dx * cos - dy * sin,
    y: origin.y + dx * sin + dy * cos,
  };
}

/** Rotate polygon around origin by angleDeg. */
export function rotatePolygon(pts: Point[], origin: Point, angleDeg: number): Point[] {
  return pts.map(p => rotatePoint(p, origin, angleDeg));
}
