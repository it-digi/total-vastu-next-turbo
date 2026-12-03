import type { Point } from './types';

export const rad = (d: number): number => (d * Math.PI) / 180;
export const deg = (r: number): number => (r * 180) / Math.PI;
export const norm = (d: number): number => ((d % 360) + 360) % 360;

/**
 * Plan `upBearing` implied by the customer's centre compass reading C. North starts at the bottom of the plan
 * (0° North = upBearing 180) and is rotated clockwise by C, so up = 180 - C. E.g. 56° (NE) -> 124°.
 */
export const upBearingFromCompass = (centreDeg: number): number => norm(180 - centreDeg);

/**
 * The editor shows orientation as "North rotation": 0 = North at the bottom of the plan, growing clockwise.
 * The engine keeps `upBearing` (compass bearing of the plan's top); the two are the same mapping, so it is its own inverse.
 */
export const northRotation = (upBearing: number): number => norm(180 - upBearing);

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
