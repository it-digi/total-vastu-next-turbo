import type { Geometry, MethodologyConfig, ZoneResult, ZoneStatus } from './types';
import { pointAt } from './bearing';
import { footprintArea, footprintClippedArea, footprintPolygon, maxDistance } from './geometry';

/** Generates a closed sector wedge polygon covering [startDeg, endDeg] at radius R. */
export function sectorPolygon(
  centre: { x: number; y: number },
  startDeg: number,
  endDeg: number,
  R: number,
  upBearing: number
): { x: number; y: number }[] {
  let end = endDeg;
  if (end <= startDeg) end += 360; // wrap across 0°, e.g. 348.75 -> 371.25
  const steps = 16;
  const pts: { x: number; y: number }[] = [centre];
  for (let i = 0; i <= steps; i++) {
    const angle = startDeg + ((end - startDeg) * i) / steps;
    pts.push(pointAt(angle, R, centre, upBearing));
  }
  pts.push(centre); // Close ring
  return pts;
}

/** Computes the zone areas according to the 16-zone methodology. */
export function computeZoneAreas(g: Geometry, m: MethodologyConfig): Omit<ZoneResult, 'status'>[] {
  // Open-to-sky holes (courtyards) are not built-up area: they count in no zone.
  const plotArea = footprintArea(g.plot, g.holes);
  if (plotArea <= 0 || g.upBearing === null || g.upBearing === undefined) {
    return m.zones.map(z => ({
      code: z.code,
      label: z.label,
      attribute: z.attribute,
      group: z.group,
      startDeg: z.startDeg,
      endDeg: z.endDeg,
      areaPx: 0,
      sqft: null,
      pct: 0,
      value: 0,
    }));
  }

  const up = g.upBearing;
  // R ensures the sector arc is completely outside the plot boundary
  const R = 2.5 * Math.max(maxDistance(g.plot, g.centre), 10);
  const footprint = footprintPolygon(g.plot, g.holes);

  return m.zones.map(z => {
    const sector = sectorPolygon(g.centre, z.startDeg, z.endDeg, R, up);
    const px = footprintClippedArea(footprint, sector);
    const sqft = g.ftPerPx != null ? px * (g.ftPerPx ** 2) : null;
    const pct = (px / plotArea) * 100;
    const value =
      m.display.unit === 'hundred_sqft' && sqft != null ? sqft / 100 : pct;

    return {
      code: z.code,
      label: z.label,
      attribute: z.attribute,
      group: z.group,
      startDeg: z.startDeg,
      endDeg: z.endDeg,
      areaPx: px,
      sqft,
      pct,
      value,
    };
  });
}
