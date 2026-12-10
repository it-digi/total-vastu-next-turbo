import type { AnalysisResult } from './types';
import type { EvaluatedZoneRemedy } from './zone-remedies';
import type { RoomPlacementResult } from './room-placement';

export interface FindingReviewItem {
  id: string;
  type: 'zone' | 'room';
  targetCode: string;
  targetLabel: string;
  status: string;
  verdict?: string;
  summary: string;
  reason?: string;
  recommendedZones?: string[];
  shortText: string;
  detailText: string;
  included: boolean;
  consultantNotes: string;
  // Room identification metadata (PRD §13.3 & §13.6)
  roomName?: string;
  roomType?: string;
  dominantZone?: string;
  dominantSharePct?: number;
  affectedRooms?: Array<{ label: string; pct: number; isAvoid?: boolean }>;
  /** Reference page behind a room verdict, e.g. "Ch 6.1, p. 92". */
  sourceLabel?: string;
  /** false when the verdict was read from the wording of the reference, not stated outright. */
  verdictExplicit?: boolean;
  /** Staircases: rotation the reference recommends in this zone. */
  rotation?: 'clockwise' | 'anti-clockwise';
  /** Puja: deities the reference assigns to this zone. */
  idealFor?: string;
}

export interface ConsultantReviewState {
  reviewedAt?: string;
  reviewerName?: string;
  generalNotes?: string;
  findings: Record<string, FindingReviewItem>;
}

/**
 * Builds the initial consultant review state from analysis results.
 * Defaults all detected issues to included: true, with placeholder or authored remedy texts.
 */
export function buildInitialReviewState(
  analysis: AnalysisResult
): ConsultantReviewState {
  const findings: Record<string, FindingReviewItem> = {};

  // 1. Zone Remedies (Deficit & Excess)
  if (analysis.zoneRemedies) {
    for (const zr of analysis.zoneRemedies) {
      const id = `zone_${zr.zoneCode}_${zr.status}`;
      const primaryRemedy = zr.remedies[0] ?? {
        short: 'PLACEHOLDER — consultant to supply',
        detail: 'PLACEHOLDER — consultant to supply',
      };

      // Extract rooms overlapping this zone
      const roomsInZone = (analysis.roomPlacements ?? [])
        .filter(rp => rp.zoneShares?.some(zs => zs.zoneCode === zr.zoneCode && zs.pctOfRoom >= 5))
        .map(rp => {
          const share = rp.zoneShares?.find(zs => zs.zoneCode === zr.zoneCode);
          return {
            label: rp.roomLabel,
            pct: Math.round(share?.pctOfRoom ?? 0),
            isAvoid: rp.verdict === 'avoid',
          };
        });

      findings[id] = {
        id,
        type: 'zone',
        targetCode: zr.zoneCode,
        targetLabel: `${zr.label} (${zr.zoneCode})`,
        status: zr.statusLabel,
        summary: zr.summary,
        shortText: primaryRemedy.short,
        detailText: primaryRemedy.detail,
        included: true,
        consultantNotes: '',
        affectedRooms: roomsInZone,
      };
    }
  }

  // 2. Room Placements
  if (analysis.roomPlacements) {
    for (const rp of analysis.roomPlacements) {
      const id = `room_${rp.roomId}`;
      const primaryRemedy = rp.remedies[0] ?? {
        short: 'PLACEHOLDER — consultant to supply',
        detail: 'PLACEHOLDER — consultant to supply',
      };

      findings[id] = {
        id,
        type: 'room',
        targetCode: rp.roomId,
        targetLabel: rp.roomLabel,
        roomName: rp.roomLabel,
        roomType: rp.roomType,
        dominantZone: rp.dominantZone,
        dominantSharePct: rp.dominantSharePct,
        status: rp.statusLabel,
        verdict: rp.verdict,
        summary:
          `${rp.roomLabel} in ${rp.dominantZone} (${rp.dominantSharePct}%)` +
          (rp.rotation ? ` · stairs here should turn ${rp.rotation}` : '') +
          (rp.idealFor ? ` · zone suits puja of ${rp.idealFor}` : ''),
        reason: rp.reason,
        recommendedZones: rp.recommendedZones,
        shortText: primaryRemedy.short,
        detailText: primaryRemedy.detail,
        included: rp.verdict === 'avoid', // By default include wrong placements in review/report
        consultantNotes: '',
        ...(rp.sourceLabel && { sourceLabel: rp.sourceLabel }),
        ...(rp.verdictExplicit !== undefined && { verdictExplicit: rp.verdictExplicit }),
        ...(rp.rotation && { rotation: rp.rotation }),
        ...(rp.idealFor && { idealFor: rp.idealFor }),
      };
    }
  }

  return {
    reviewedAt: new Date().toISOString(),
    reviewerName: '',
    generalNotes: '',
    findings,
  };
}
