import type { Geometry, MethodologyConfig, RoomZoneShare } from './types';
import type { KnowledgeBase, PlacementVerdict, RemedyItem } from './knowledge-base.schema';
import { clippedArea, maxDistance, polygonArea } from './geometry';
import { sectorPolygon } from './zones';

export interface RoomPlacementResult {
  roomId: string;
  roomLabel: string;
  roomType: string;
  dominantZone: string;
  dominantSharePct: number;
  verdict: PlacementVerdict;
  statusLabel: 'Ideal' | 'Acceptable' | 'Wrong placement';
  reason: string;
  recommendedZones: string[];
  avoidOverlapPct: number;
  avoidZones: string[];
  zoneShares: RoomZoneShare[];
  remedies: RemedyItem[];
}

export interface EvaluatePlacementsOptions {
  avoidOverlapThreshold?: number; // e.g. 0.25 (25% area per PRD §13.3)
}

/**
 * Evaluates room placements against consultant-authored knowledge base rules.
 * Implements PRD §13.3 & TP §12.2.
 */
export function evaluateRoomPlacements(
  g: Geometry,
  m: MethodologyConfig,
  kb: KnowledgeBase,
  options?: EvaluatePlacementsOptions
): RoomPlacementResult[] {
  const rooms = g.rooms ?? [];
  if (rooms.length === 0 || g.upBearing === null || g.upBearing === undefined) {
    return [];
  }

  const upBearing = g.upBearing;
  const thresholdPct = (options?.avoidOverlapThreshold ?? 0.25) * 100;
  const R = 2.5 * Math.max(maxDistance(g.plot, g.centre), 10);

  return rooms.map(room => {
    const roomArea = polygonArea(room.polygon);
    const shares: RoomZoneShare[] = [];
    let dominantZone = m.zones[0]?.code ?? 'N';
    let maxArea = -1;

    for (const z of m.zones) {
      if (roomArea <= 0) {
        shares.push({ zoneCode: z.code, areaPx: 0, pctOfRoom: 0 });
        continue;
      }

      const sector = sectorPolygon(g.centre, z.startDeg, z.endDeg, R, upBearing);
      const px = clippedArea(room.polygon, sector);
      const pct = (px / roomArea) * 100;

      if (px > maxArea) {
        maxArea = px;
        dominantZone = z.code;
      }

      if (px > 1e-4) {
        shares.push({
          zoneCode: z.code,
          areaPx: px,
          pctOfRoom: pct,
        });
      }
    }

    const dominantShare = shares.find(s => s.zoneCode === dominantZone);
    const dominantSharePct = dominantShare ? dominantShare.pctOfRoom : 0;
    const roomTypeNorm = (room.type || room.label).trim().toLowerCase();

    // Find rules for this room type
    const rulesForRoom = kb.placementRules.filter(
      r => r.roomType.trim().toLowerCase() === roomTypeNorm
    );

    // Rule for dominant zone
    const dominantRule = rulesForRoom.find(
      r => r.zone.trim().toUpperCase() === dominantZone.toUpperCase()
    );

    // Identify all avoid zones for this room type
    const avoidRuleZones = rulesForRoom
      .filter(r => r.verdict === 'avoid')
      .map(r => r.zone.trim().toUpperCase());

    // Check overlap with any avoid zone exceeding threshold
    const conflictingAvoidZones: string[] = [];
    let maxAvoidPct = 0;

    for (const share of shares) {
      if (avoidRuleZones.includes(share.zoneCode.toUpperCase())) {
        if (share.pctOfRoom > maxAvoidPct) {
          maxAvoidPct = share.pctOfRoom;
        }
        if (share.pctOfRoom >= thresholdPct - 1e-4) {
          conflictingAvoidZones.push(share.zoneCode);
        }
      }
    }

    // Determine verdict & status
    let verdict: PlacementVerdict = 'acceptable';
    let statusLabel: 'Ideal' | 'Acceptable' | 'Wrong placement' = 'Acceptable';
    let reason = 'Acceptable placement with neutral energetic impact.';
    let recommendedZones: string[] = [];

    const isDominantAvoid = dominantRule?.verdict === 'avoid';
    const hasAvoidOverlap = conflictingAvoidZones.length > 0;

    if (isDominantAvoid || hasAvoidOverlap) {
      verdict = 'avoid';
      statusLabel = 'Wrong placement';
      const triggeringRule =
        dominantRule?.verdict === 'avoid'
          ? dominantRule
          : rulesForRoom.find(r => conflictingAvoidZones.includes(r.zone.toUpperCase()));

      reason =
        triggeringRule?.reason ||
        `${room.label} has adverse overlap in conflicting zone(s): ${conflictingAvoidZones.join(', ')}.`;
      recommendedZones = triggeringRule?.recommendedZones ?? [];
    } else if (dominantRule?.verdict === 'ideal') {
      verdict = 'ideal';
      statusLabel = 'Ideal';
      reason = dominantRule.reason || 'Ideal placement aligning with recommended Vastu zones.';
      recommendedZones = dominantRule.recommendedZones ?? [dominantZone];
    } else if (dominantRule?.verdict === 'acceptable') {
      verdict = 'acceptable';
      statusLabel = 'Acceptable';
      reason = dominantRule.reason || 'Acceptable placement with neutral energetic impact.';
      recommendedZones = dominantRule.recommendedZones ?? [];
    }

    // Attach remedies for wrong placement
    const remedies: RemedyItem[] = [];
    if (verdict === 'avoid') {
      const targetZoneForRemedy = conflictingAvoidZones[0] || dominantZone;
      const matchedRemedyConfig = kb.placementRemedies.find(
        pr =>
          pr.roomType.trim().toLowerCase() === roomTypeNorm &&
          pr.zone.trim().toUpperCase() === targetZoneForRemedy.toUpperCase()
      );

      if (matchedRemedyConfig && matchedRemedyConfig.remedies.length > 0) {
        remedies.push(...matchedRemedyConfig.remedies);
      } else {
        remedies.push({
          short: 'PLACEHOLDER — consultant to supply',
          detail: 'PLACEHOLDER — consultant to supply',
        });
      }
    }

    return {
      roomId: room.id ?? room.label,
      roomLabel: room.label,
      roomType: room.type,
      dominantZone,
      dominantSharePct: Math.round(dominantSharePct * 10) / 10,
      verdict,
      statusLabel,
      reason,
      recommendedZones,
      avoidOverlapPct: Math.round(maxAvoidPct * 10) / 10,
      avoidZones: conflictingAvoidZones,
      zoneShares: shares,
      remedies,
    };
  });
}
