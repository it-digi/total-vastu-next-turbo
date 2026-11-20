import type { Point } from './types';

export const rad = (d: number): number => (d * Math.PI) / 180;
export const deg = (r: number): number => (r * 180) / Math.PI;
export const norm = (d: number): number => ((d % 360) + 360) % 360;

/** Compass bearing of point p as seen from centre c in plan coordinates (x right, y down). */
export function bearingOf(p: Point, c: Point, upBearing: number): number {
  const dx = p.x - c.x;
  const dyUp = c.y - p.y; // image y is down, so dyUp is positive upwards
  return norm(upBearing + deg(Math.atan2(dx, dyUp)));
}

/** Plan-space point at compass bearing b, distance r from c. */
export function pointAt(b: number, r: number, c: Point, upBearing: number): Point {
  const a = rad(b - upBearing);
  return {
    x: c.x + r * Math.sin(a),
    y: c.y - r * Math.cos(a),
  };
}

/** Smallest difference between two bearings in degrees (0 to 180). */
export function bearingDifference(b1: number, b2: number): number {
  const diff = Math.abs(norm(b1) - norm(b2)) % 360;
  return diff > 180 ? 360 - diff : diff;
}
