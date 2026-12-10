import type {
  KnowledgeBase,
  PlacementRemedyConfig,
  PlacementRule,
  RemedyItem,
  ZoneRemedyConfig,
} from './knowledge-base.schema';
import { KnowledgeBaseSchema } from './knowledge-base.schema';

/**
 * Parses an RFC 4180 compliant CSV string into an array of string arrays.
 * Correctly handles quotes, escaped quotes (""), commas, and multi-line cells.
 */
export function parseCsv(csvText: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;
  let i = 0;
  const len = csvText.length;

  while (i < len) {
    const char = csvText[i];

    if (inQuotes) {
      if (char === '"') {
        if (i + 1 < len && csvText[i + 1] === '"') {
          // Escaped quote
          currentCell += '"';
          i += 2;
          continue;
        } else {
          // End of quoted cell
          inQuotes = false;
          i++;
          continue;
        }
      } else {
        currentCell += char;
        i++;
        continue;
      }
    } else {
      if (char === '"') {
        inQuotes = true;
        i++;
        continue;
      } else if (char === ',') {
        currentRow.push(currentCell);
        currentCell = '';
        i++;
        continue;
      } else if (char === '\r') {
        if (i + 1 < len && csvText[i + 1] === '\n') {
          i++;
        }
        currentRow.push(currentCell);
        currentCell = '';
        if (currentRow.some(c => c.trim().length > 0)) {
          rows.push(currentRow);
        }
        currentRow = [];
        i++;
        continue;
      } else if (char === '\n') {
        currentRow.push(currentCell);
        currentCell = '';
        if (currentRow.some(c => c.trim().length > 0)) {
          rows.push(currentRow);
        }
        currentRow = [];
        i++;
        continue;
      } else {
        currentCell += char;
        i++;
        continue;
      }
    }
  }

  // Push remainder if exists
  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell);
    if (currentRow.some(c => c.trim().length > 0)) {
      rows.push(currentRow);
    }
  }

  return rows;
}

/**
 * Serializes rows into an RFC 4180 compliant CSV string.
 */
export function serializeCsv(rows: (string | number | boolean | undefined | null)[][]): string {
  return rows
    .map(row =>
      row
        .map(cell => {
          const str = cell == null ? '' : String(cell);
          if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
            return `"${str.replace(/"/g, '""')}"`;
          }
          return str;
        })
        .join(',')
    )
    .join('\r\n');
}

/**
 * Exports PlacementRules to CSV.
 */
export function exportPlacementRulesCsv(rules: PlacementRule[]): string {
  const rows: string[][] = [
    [
      'roomType',
      'zone',
      'verdict',
      'reason',
      'recommendedZones',
      'sourceFile',
      'sourcePage',
      'verdictExplicit',
      'rotation',
      'idealFor',
    ],
    ...rules.map(r => [
      r.roomType,
      r.zone,
      r.verdict,
      r.reason,
      r.recommendedZones.join(';'),
      r.source?.file ?? '',
      r.source ? String(r.source.page) : '',
      r.verdictExplicit === undefined ? '' : String(r.verdictExplicit),
      r.rotation ?? '',
      r.idealFor ?? '',
    ]),
  ];
  return serializeCsv(rows);
}

/**
 * Imports PlacementRules from CSV.
 */
export function importPlacementRulesCsv(csv: string): PlacementRule[] {
  const parsed = parseCsv(csv);
  if (parsed.length <= 1) return [];

  const headers = parsed[0].map(h => h.trim().toLowerCase());
  const roomTypeIdx = headers.indexOf('roomtype');
  const zoneIdx = headers.indexOf('zone');
  const verdictIdx = headers.indexOf('verdict');
  const reasonIdx = headers.indexOf('reason');
  const recZonesIdx = headers.indexOf('recommendedzones');
  const sourceFileIdx = headers.indexOf('sourcefile');
  const sourcePageIdx = headers.indexOf('sourcepage');
  const explicitIdx = headers.indexOf('verdictexplicit');
  const rotationIdx = headers.indexOf('rotation');
  const idealForIdx = headers.indexOf('idealfor');
  const cell = (row: string[], idx: number) => (idx >= 0 ? (row[idx] ?? '').trim() : '');

  const rules: PlacementRule[] = [];

  for (let r = 1; r < parsed.length; r++) {
    const row = parsed[r];
    const roomType = (row[roomTypeIdx] ?? '').trim().toLowerCase();
    const zone = (row[zoneIdx] ?? '').trim().toUpperCase();
    const rawVerdict = (row[verdictIdx] ?? '').trim().toLowerCase();
    const reason = (row[reasonIdx] ?? '').trim();
    const rawRecZones = (row[recZonesIdx] ?? '').trim();

    if (!roomType || !zone) continue;

    const verdict =
      rawVerdict === 'ideal' || rawVerdict === 'acceptable' || rawVerdict === 'avoid'
        ? rawVerdict
        : 'acceptable';

    const recommendedZones = rawRecZones
      ? rawRecZones
          .split(/[;,]/)
          .map(z => z.trim().toUpperCase())
          .filter(z => z.length > 0)
      : [];

    const rule: PlacementRule = { roomType, zone, verdict, reason, recommendedZones };
    const sourceFile = cell(row, sourceFileIdx);
    const sourcePage = Number.parseInt(cell(row, sourcePageIdx), 10);
    if (sourceFile && Number.isInteger(sourcePage) && sourcePage > 0) {
      rule.source = { file: sourceFile, page: sourcePage };
    }
    const explicit = cell(row, explicitIdx).toLowerCase();
    if (explicit === 'true' || explicit === 'false') rule.verdictExplicit = explicit === 'true';
    const rotation = cell(row, rotationIdx).toLowerCase();
    if (rotation === 'clockwise' || rotation === 'anti-clockwise') rule.rotation = rotation;
    const idealFor = cell(row, idealForIdx);
    if (idealFor) rule.idealFor = idealFor;

    rules.push(rule);
  }

  return rules;
}

/**
 * Exports ZoneRemedies to CSV.
 */
export function exportZoneRemediesCsv(zoneRemedies: ZoneRemedyConfig[]): string {
  const rows: string[][] = [
    ['zone', 'condition', 'summary', 'remedy_short', 'remedy_detail'],
  ];

  for (const zr of zoneRemedies) {
    if (zr.remedies.length === 0) {
      rows.push([zr.zone, zr.condition, zr.summary, '', '']);
    } else {
      for (const rem of zr.remedies) {
        rows.push([zr.zone, zr.condition, zr.summary, rem.short, rem.detail]);
      }
    }
  }

  return serializeCsv(rows);
}

/**
 * Imports ZoneRemedies from CSV.
 */
export function importZoneRemediesCsv(csv: string): ZoneRemedyConfig[] {
  const parsed = parseCsv(csv);
  if (parsed.length <= 1) return [];

  const headers = parsed[0].map(h => h.trim().toLowerCase());
  const zoneIdx = headers.indexOf('zone');
  const condIdx = headers.indexOf('condition');
  const sumIdx = headers.indexOf('summary');
  const shortIdx = headers.indexOf('remedy_short');
  const detailIdx = headers.indexOf('remedy_detail');

  const map = new Map<string, { zone: string; condition: 'deficit' | 'excess'; summary: string; remedies: RemedyItem[] }>();

  for (let r = 1; r < parsed.length; r++) {
    const row = parsed[r];
    const zone = (row[zoneIdx] ?? '').trim().toUpperCase();
    const rawCond = (row[condIdx] ?? '').trim().toLowerCase();
    const summary = (row[sumIdx] ?? '').trim();
    const short = (row[shortIdx] ?? '').trim();
    const detail = (row[detailIdx] ?? '').trim();

    if (!zone || (rawCond !== 'deficit' && rawCond !== 'excess')) continue;

    const condition: 'deficit' | 'excess' = rawCond;
    const key = `${zone}:${condition}`;

    if (!map.has(key)) {
      map.set(key, {
        zone,
        condition,
        summary: summary || `Balancing protocol for ${zone} in ${condition}.`,
        remedies: [],
      });
    }

    const entry = map.get(key)!;
    if (summary && !entry.summary) {
      entry.summary = summary;
    }
    if (short || detail) {
      entry.remedies.push({
        short: short || 'PLACEHOLDER — consultant to supply',
        detail: detail || 'PLACEHOLDER — consultant to supply',
      });
    }
  }

  return Array.from(map.values()).map(v => {
    if (v.remedies.length === 0) {
      v.remedies.push({
        short: 'PLACEHOLDER — consultant to supply',
        detail: 'PLACEHOLDER — consultant to supply',
      });
    }
    return v;
  });
}

/**
 * Exports PlacementRemedies to CSV.
 */
export function exportPlacementRemediesCsv(placementRemedies: PlacementRemedyConfig[]): string {
  const rows: string[][] = [
    ['roomType', 'zone', 'problem', 'remedy_short', 'remedy_detail'],
  ];

  for (const pr of placementRemedies) {
    if (pr.remedies.length === 0) {
      rows.push([pr.roomType, pr.zone, pr.problem, '', '']);
    } else {
      for (const rem of pr.remedies) {
        rows.push([pr.roomType, pr.zone, pr.problem, rem.short, rem.detail]);
      }
    }
  }

  return serializeCsv(rows);
}

/**
 * Imports PlacementRemedies from CSV.
 */
export function importPlacementRemediesCsv(csv: string): PlacementRemedyConfig[] {
  const parsed = parseCsv(csv);
  if (parsed.length <= 1) return [];

  const headers = parsed[0].map(h => h.trim().toLowerCase());
  const roomTypeIdx = headers.indexOf('roomtype');
  const zoneIdx = headers.indexOf('zone');
  const probIdx = headers.indexOf('problem');
  const shortIdx = headers.indexOf('remedy_short');
  const detailIdx = headers.indexOf('remedy_detail');

  const map = new Map<string, { roomType: string; zone: string; problem: string; remedies: RemedyItem[] }>();

  for (let r = 1; r < parsed.length; r++) {
    const row = parsed[r];
    const roomType = (row[roomTypeIdx] ?? '').trim().toLowerCase();
    const zone = (row[zoneIdx] ?? '').trim().toUpperCase();
    const problem = (row[probIdx] ?? '').trim();
    const short = (row[shortIdx] ?? '').trim();
    const detail = (row[detailIdx] ?? '').trim();

    if (!roomType || !zone) continue;

    const key = `${roomType}:${zone}`;
    if (!map.has(key)) {
      map.set(key, {
        roomType,
        zone,
        problem: problem || `Vastu placement defect for ${roomType} in ${zone}.`,
        remedies: [],
      });
    }

    const entry = map.get(key)!;
    if (problem && !entry.problem) {
      entry.problem = problem;
    }
    if (short || detail) {
      entry.remedies.push({
        short: short || 'PLACEHOLDER — consultant to supply',
        detail: detail || 'PLACEHOLDER — consultant to supply',
      });
    }
  }

  return Array.from(map.values()).map(v => {
    if (v.remedies.length === 0) {
      v.remedies.push({
        short: 'PLACEHOLDER — consultant to supply',
        detail: 'PLACEHOLDER — consultant to supply',
      });
    }
    return v;
  });
}

/**
 * Exports entire KnowledgeBase to 3 CSV strings.
 */
export function exportKnowledgeBaseCsv(kb: KnowledgeBase): {
  rulesCsv: string;
  zoneRemediesCsv: string;
  placementRemediesCsv: string;
} {
  return {
    rulesCsv: exportPlacementRulesCsv(kb.placementRules),
    zoneRemediesCsv: exportZoneRemediesCsv(kb.zoneRemedies),
    placementRemediesCsv: exportPlacementRemediesCsv(kb.placementRemedies),
  };
}

/**
 * Imports knowledge base from CSV strings, filling missing parts from base KnowledgeBase.
 */
export function importKnowledgeBaseCsv(
  bundle: {
    rulesCsv?: string;
    zoneRemediesCsv?: string;
    placementRemediesCsv?: string;
  },
  baseKb?: KnowledgeBase
): KnowledgeBase {
  const version = baseKb?.version ?? '1.0.0';
  const name = baseKb?.name ?? 'Imported Vastu Knowledge Base';

  const placementRules = bundle.rulesCsv
    ? importPlacementRulesCsv(bundle.rulesCsv)
    : baseKb?.placementRules ?? [];

  const zoneRemedies = bundle.zoneRemediesCsv
    ? importZoneRemediesCsv(bundle.zoneRemediesCsv)
    : baseKb?.zoneRemedies ?? [];

  const placementRemedies = bundle.placementRemediesCsv
    ? importPlacementRemediesCsv(bundle.placementRemediesCsv)
    : baseKb?.placementRemedies ?? [];

  return KnowledgeBaseSchema.parse({
    version,
    name,
    placementRules,
    zoneRemedies,
    placementRemedies,
  });
}
