import { footprintArea, type Geometry, type Point } from '../vastu-engine';
import type { CentroidResponse } from './types';

/** A detected scale is only trusted when it gives a plausible built-up area (sq ft). */
const MIN_PLAUSIBLE_SQFT = 50;
const MAX_PLAUSIBLE_SQFT = 2_000_000;

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

function toRing(pts: [number, number][], sx: number, sy: number): Point[] {
  let ring = pts.map(([x, y]) => ({ x: x * sx, y: y * sy }));
  const a = ring[0];
  const b = ring[ring.length - 1];
  if (a && b && a.x === b.x && a.y === b.y) ring = ring.slice(0, -1); // drop the repeated closing vertex
  return ring;
}

/**
 * Maps a `/centroid` response onto the plan: the boundary becomes the plot polygon, courtyards become
 * holes and the centroid becomes the chakra centre. The service reports its own image size, so
 * coordinates are rescaled to the plan's pixel space (identity when the same image was sent).
 *
 * When the service read a scale from the plan's dimension text (`px_per_ft`), it becomes the plan's
 * ft-per-pixel so zone areas are in square feet; a scale the consultant calibrated by hand is kept.
 */
export function applyCentroid(geometry: Geometry, res: CentroidResponse, planW: number, planH: number): Geometry {
  const sx = planW / res.coordinate_system.image_width;
  const sy = planH / res.coordinate_system.image_height;
  const plot = toRing(res.boundary, sx, sy);
  const holes = (res.holes ?? [])
    .filter(h => Array.isArray(h) && h.length >= 3 && h.every(p => finite(p?.[0]) && finite(p?.[1])))
    .map(h => toRing(h, sx, sy))
    .filter(h => h.length >= 3);

  const next: Geometry = {
    ...geometry,
    plot,
    holes,
    centre: { x: res.centroid.x * sx, y: res.centroid.y * sy },
    centreMode: 'builtup_centroid', // keeps the centre fixed when the plot is edited later
  };

  const keepManualScale = geometry.ftPerPx != null && geometry.scaleSource !== 'plan_dimensions';
  if (!keepManualScale && finite(res.px_per_ft) && res.px_per_ft > 0) {
    const ftPerPx = 1 / (res.px_per_ft * Math.sqrt(sx * sy));
    const sqft = footprintArea(plot, holes) * ftPerPx ** 2;
    if (sqft >= MIN_PLAUSIBLE_SQFT && sqft <= MAX_PLAUSIBLE_SQFT) {
      next.ftPerPx = ftPerPx;
      next.scaleSource = 'plan_dimensions';
    }
  }
  return next;
}
