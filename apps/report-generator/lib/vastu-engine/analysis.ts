import type {
  AnalysisResult,
  Geometry,
  MethodologyConfig,
  ReferenceLineResult,
  ReferenceLinesDefinition,
  ZoneResult,
  ZoneStatus,
} from './types';
import { computeZoneAreas } from './zones';
import { evaluatePadas, isAngleInSector } from './padas';
import { computeRoomMappings } from './rooms';
import { footprintArea } from './geometry';
import { bearingOf, norm } from './bearing';

/** Computes basis value (mean or median) and reference line thresholds. */
export function computeReferenceLines(
  zoneValues: number[],
  definition: ReferenceLinesDefinition
): { lines: ReferenceLineResult[]; basisValue: number } {
  if (zoneValues.length === 0) {
    return {
      basisValue: 0,
      lines: definition.lines.map(l => ({
        key: l.key,
        label: l.label,
        multiplier: l.multiplier,
        color: l.color,
        value: 0,
      })),
    };
  }

  let basisValue = 0;
  if (definition.basis === 'mean') {
    basisValue = zoneValues.reduce((sum, v) => sum + v, 0) / zoneValues.length;
  } else {
    const sorted = [...zoneValues].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    basisValue =
      sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }

  const lines: ReferenceLineResult[] = definition.lines.map(l => ({
    key: l.key,
    label: l.label,
    multiplier: l.multiplier,
    color: l.color,
    value: basisValue * l.multiplier,
  }));

  return { lines, basisValue };
}

/** Determines zone status (deficient, balanced, excess). */
export function determineZoneStatus(
  value: number,
  lines: ReferenceLineResult[],
  deficientBelowKey: string,
  excessAboveKey: string
): ZoneStatus {
  const lowerLine = lines.find(l => l.key === deficientBelowKey);
  const upperLine = lines.find(l => l.key === excessAboveKey);

  const lowerThreshold = lowerLine ? lowerLine.value : -Infinity;
  const upperThreshold = upperLine ? upperLine.value : Infinity;

  if (value < lowerThreshold - 1e-6) {
    return 'deficient';
  }
  if (value > upperThreshold + 1e-6) {
    return 'excess';
  }
  return 'balanced';
}

/** Resolves facing direction string based strictly on confirmed entrance marker (PRD FR-4.5). */
export function resolveFacingDirection(g: Geometry, m: MethodologyConfig): string {
  if (g.upBearing === null || g.upBearing === undefined) {
    return 'Orientation not set';
  }
  if (g.entrances && g.entrances.length > 0) {
    const primaryEntrance = g.entrances[0];
    const bearing = bearingOf(primaryEntrance, g.centre, g.upBearing);
    // Find zone matching this bearing
    const zone = m.zones.find(z => {
      const b = norm(bearing);
      const s = norm(z.startDeg);
      const e = norm(z.endDeg);
      if (s < e) return b >= s && b < e;
      return b >= s || b < e;
    });
    return zone ? `${zone.label} (${zone.code})` : `${Math.round(bearing)}°`;
  }

  return 'Unmarked (Place entrance marker)';
}

/** Resolves primary entrance pada(s) derived strictly from confirmed entrance marker (PRD FR-4.5). */
export function resolvePrimaryEntryPada(g: Geometry, m: MethodologyConfig): string {
  if (g.upBearing === null || g.upBearing === undefined) {
    return 'Orientation not set';
  }
  if (g.entrances && g.entrances.length > 0) {
    const matchedPadas = g.entrances
      .map(ent => {
        const bearing = bearingOf(ent, g.centre, g.upBearing!);
        const match = m.padas.find(p => isAngleInSector(bearing, p.startDeg, p.endDeg));
        return match?.code;
      })
      .filter((code): code is string => Boolean(code));

    const unique = Array.from(new Set(matchedPadas));
    if (unique.length > 0) {
      return unique.join('/');
    }
  }

  return 'Unmarked';
}

import { formatZoneStatus } from './types';
import { evaluateRoomPlacements } from './room-placement';
import { evaluateZoneRemedies } from './zone-remedies';
import type { KnowledgeBase } from './knowledge-base.schema';

/** Runs full Vastu analysis on geometry using the given methodology and optional knowledge base. */
export function analyzeGeometry(
  g: Geometry,
  m: MethodologyConfig,
  kb?: KnowledgeBase,
  options?: { avoidOverlapThreshold?: number }
): AnalysisResult {
  if (g.upBearing === null || g.upBearing === undefined) {
    throw new Error('Orientation (upBearing) is required for analysis (PRD §6.5).');
  }

  const rawZones = computeZoneAreas(g, m);
  const zoneValues = rawZones.map(z => z.value);

  const { lines, basisValue } = computeReferenceLines(zoneValues, m.referenceLines);

  const zones: ZoneResult[] = rawZones.map(z => {
    const status = determineZoneStatus(
      z.value,
      lines,
      m.status.deficientBelow,
      m.status.excessAbove
    );
    return {
      ...z,
      status,
      statusLabel: formatZoneStatus(status),
    };
  });

  const totalAreaPx = footprintArea(g.plot, g.holes);
  const totalAreaSqft = g.ftPerPx != null ? totalAreaPx * (g.ftPerPx ** 2) : null;
  const padas = evaluatePadas(g, m);
  const facingDirection = resolveFacingDirection(g, m);
  const entryPada = resolvePrimaryEntryPada(g, m);
  const roomMappings = g.rooms && g.rooms.length > 0 ? computeRoomMappings(g, m) : undefined;
  const roomPlacements = kb && g.rooms && g.rooms.length > 0
    ? evaluateRoomPlacements(g, m, kb, options)
    : undefined;
  const zoneRemedies = kb ? evaluateZoneRemedies(zones, kb) : undefined;

  return {
    zones,
    totalAreaPx,
    totalAreaSqft,
    referenceLines: lines,
    basisValue,
    facingDirection,
    entryPada,
    centre: g.centre,
    upBearing: g.upBearing,
    padas,
    roomMappings,
    roomPlacements,
    zoneRemedies,
  };
}
