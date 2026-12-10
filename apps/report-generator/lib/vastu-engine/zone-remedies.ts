import type { ZoneResult } from './types';
import type { KnowledgeBase, RemedyItem } from './knowledge-base.schema';

export interface EvaluatedZoneRemedy {
  zoneCode: string;
  label: string;
  attribute: string;
  group: string;
  status: 'deficit' | 'excess';
  statusLabel: 'Deficit' | 'Excess';
  summary: string;
  remedies: RemedyItem[];
}

/**
 * Resolves zone remedies for all Deficit and Excess zones.
 * Balanced zones require no corrective action per PRD §13.2.
 */
export function evaluateZoneRemedies(
  zones: ZoneResult[],
  kb: KnowledgeBase
): EvaluatedZoneRemedy[] {
  const result: EvaluatedZoneRemedy[] = [];

  for (const zone of zones) {
    const isDeficit = zone.status === 'deficit' || zone.status === 'deficient';
    const isExcess = zone.status === 'excess';

    if (!isDeficit && !isExcess) {
      continue;
    }

    const condition: 'deficit' | 'excess' = isDeficit ? 'deficit' : 'excess';
    const statusLabel: 'Deficit' | 'Excess' = isDeficit ? 'Deficit' : 'Excess';

    const matchedConfig = kb.zoneRemedies.find(
      zr =>
        zr.zone.trim().toUpperCase() === zone.code.trim().toUpperCase() &&
        zr.condition.trim().toLowerCase() === condition
    );

    let summary =
      matchedConfig?.summary ||
      `Balancing protocol for ${zone.label} (${zone.code}) in ${statusLabel.toLowerCase()}.`;

    let remedies: RemedyItem[] = [];
    if (matchedConfig && matchedConfig.remedies.length > 0) {
      remedies = [...matchedConfig.remedies];
    } else {
      remedies = [
        {
          short: 'PLACEHOLDER — consultant to supply',
          detail: 'PLACEHOLDER — consultant to supply',
        },
      ];
    }

    result.push({
      zoneCode: zone.code,
      label: zone.label,
      attribute: zone.attribute,
      group: zone.group,
      status: condition,
      statusLabel,
      summary,
      remedies,
    });
  }

  return result;
}
