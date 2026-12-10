import type { Geometry, MethodologyConfig, RoomZoneShare } from './types';
import type { KnowledgeBase, PlacementRule, PlacementVerdict, RemedyItem, RuleSource } from './knowledge-base.schema';
import { clippedArea, maxDistance, polygonArea } from './geometry';
import { sectorPolygon } from './zones';
import {
  formatRuleSource,
  getDefaultRoomZoneCorpus,
  resolveRoomTypeKey,
  type RoomZoneCorpus,
} from './room-zone-corpus';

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
  /** Canonical room type the rules were matched on (e.g. 'mandir' -> 'puja'); null when unknown. */
  ruleRoomType: string | null;
  /** Reference page behind the verdict (absent for consultant-authored rules). */
  source?: RuleSource;
  /** "Ch 6.1, p. 92" */
  sourceLabel?: string;
  /** false when the verdict was read from the wording of the effect, not stated in the source. */
  verdictExplicit?: boolean;
  /** Staircases: rotation the source recommends for the dominant zone. */
  rotation?: 'clockwise' | 'anti-clockwise';
  /** Puja: deities the source assigns to the dominant zone. */
  idealFor?: string;
}

export interface EvaluatePlacementsOptions {
  avoidOverlapThreshold?: number; // e.g. 0.25 (25% area per PRD §13.3)
  /** Room-type vocabulary used to match rooms to rules; defaults to the MahaVastu Ch. 6 corpus. */
  corpus?: RoomZoneCorpus;
}

const isPlaceholder = (r: RemedyItem) => r.short.includes('PLACEHOLDER') || r.detail.includes('PLACEHOLDER');

/** Relocation advice straight from the reference when no consultant remedy is authored. */
function referenceRemedy(roomLabel: string, zone: string, rule: PlacementRule | undefined): RemedyItem {
  const zones = rule?.recommendedZones ?? [];
  const cite = formatRuleSource(rule?.source);
  const short = zones.length
    ? `Shift the ${roomLabel} to ${zones.join(' / ')}.`
    : `Move the ${roomLabel} out of the ${zone} zone.`;
  const effect = rule?.reason ? ` ${rule.reason}` : '';
  const ideal = zones.length ? ` Recommended zones: ${zones.join(', ')}.` : '';
  return {
    short,
    detail: `${cite ? `MahaVastu (${cite}): ` : ''}${roomLabel} in ${zone}.${effect}${ideal}`.trim(),
  };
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
  const corpus = options?.corpus ?? getDefaultRoomZoneCorpus();
  const ruleType = (r: { roomType: string }) =>
    resolveRoomTypeKey(corpus, r.roomType) ?? r.roomType.trim().toLowerCase();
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
    const ruleRoomType = resolveRoomTypeKey(corpus, room.type, room.label);
    const roomTypeNorm = ruleRoomType ?? (room.type || room.label).trim().toLowerCase();

    // Find rules for this room type ('mandir' and 'puja' are the same type)
    const rulesForRoom = kb.placementRules.filter(r => ruleType(r) === roomTypeNorm);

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
    let citedRule: PlacementRule | undefined = dominantRule;

    if (isDominantAvoid || hasAvoidOverlap) {
      verdict = 'avoid';
      statusLabel = 'Wrong placement';
      const triggeringRule =
        dominantRule?.verdict === 'avoid'
          ? dominantRule
          : rulesForRoom.find(r => conflictingAvoidZones.includes(r.zone.toUpperCase()));
      citedRule = triggeringRule;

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
          ruleType(pr) === roomTypeNorm &&
          pr.zone.trim().toUpperCase() === targetZoneForRemedy.toUpperCase()
      );
      const authored = (matchedRemedyConfig?.remedies ?? []).filter(r => !isPlaceholder(r));

      if (authored.length > 0) {
        remedies.push(...authored);
      } else if (citedRule) {
        // No consultant remedy yet: relocation advice from the reference / rule itself.
        remedies.push(referenceRemedy(room.label, targetZoneForRemedy, citedRule));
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
      ruleRoomType,
      ...(citedRule?.source && { source: citedRule.source, sourceLabel: formatRuleSource(citedRule.source) }),
      ...(citedRule?.verdictExplicit !== undefined && { verdictExplicit: citedRule.verdictExplicit }),
      ...(citedRule?.rotation && { rotation: citedRule.rotation }),
      ...(citedRule?.idealFor && { idealFor: citedRule.idealFor }),
    };
  });
}
