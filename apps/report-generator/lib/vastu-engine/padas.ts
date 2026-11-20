import type { Geometry, MethodologyConfig, PadaConfig, PadaResult, Point } from './types';
import { bearingOf, norm } from './bearing';

/** Checks if an angle falls within [startDeg, endDeg) considering 360° wrapping. */
export function isAngleInSector(angle: number, startDeg: number, endDeg: number): boolean {
  const a = norm(angle);
  const s = norm(startDeg);
  const e = norm(endDeg);

  if (s < e) {
    return a >= s && a < e;
  } else {
    // Crosses 0°/360°
    if (e === 0) {
      return a >= s;
    }
    return a >= s || a < e;
  }
}

/** Finds the matching pada for a given compass bearing. */
export function findPadaForBearing(bearing: number, padas: PadaConfig[]): PadaConfig | undefined {
  const b = norm(bearing);
  return padas.find(p => isAngleInSector(b, p.startDeg, p.endDeg));
}

/** Evaluates all 32 entrance padas against geometry entrances. */
export function evaluatePadas(g: Geometry, m: MethodologyConfig): PadaResult[] {
  const entrances = g.entrances ?? [];

  if (g.upBearing === null || g.upBearing === undefined) {
    return m.padas.map(pada => ({
      code: pada.code,
      startDeg: pada.startDeg,
      endDeg: pada.endDeg,
      hasEntrance: false,
      entrancePoints: [],
    }));
  }

  const up = g.upBearing;

  return m.padas.map(pada => {
    const matchingEntrances: Point[] = [];

    for (const entrance of entrances) {
      const bearing = bearingOf(entrance, g.centre, up);
      if (isAngleInSector(bearing, pada.startDeg, pada.endDeg)) {
        matchingEntrances.push(entrance);
      }
    }

    return {
      code: pada.code,
      startDeg: pada.startDeg,
      endDeg: pada.endDeg,
      hasEntrance: matchingEntrances.length > 0,
      entrancePoints: matchingEntrances,
    };
  });
}
