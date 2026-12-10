import type { ItemMarker, ItemEvaluationResult, ItemGrade, ItemColorEvaluation, ItemZoneGradeResult } from './report-v2.types';
import type { MethodologyConfig } from './types';

export interface ElementToken {
  name: string;
  tapeColor: string;
  stripMetal: string;
  stoneColor: string;
  isConfirmed: boolean;
}

export const ELEMENT_TOKENS: Record<string, ElementToken> = {
  g_yellow: {
    name: 'Earth',
    tapeColor: 'Yellow',
    stripMetal: 'Brass',
    stoneColor: 'Yellow',
    isConfirmed: true,
  },
  g_green: {
    name: 'Wood / Air',
    tapeColor: 'Green',
    stripMetal: 'Steel',
    stoneColor: 'Green',
    isConfirmed: true,
  },
  g_darkblue: {
    name: 'Metal / Space',
    tapeColor: 'White',
    stripMetal: 'Iron',
    stoneColor: 'White',
    isConfirmed: true,
  },
  g_lightblue: {
    name: 'Water',
    tapeColor: 'Blue',
    stripMetal: 'Aluminium',
    stoneColor: 'Blue',
    isConfirmed: true,
  },
  g_red: {
    name: 'Fire',
    tapeColor: 'Pending confirmation',
    stripMetal: 'Pending confirmation',
    stoneColor: 'Pending confirmation',
    isConfirmed: false,
  },
};

export interface ItemRuleSeed {
  itemType: string;
  targetCode: string;
  grade: ItemGrade;
  treatable: boolean;
  recommendedShiftZones: string[];
  remedyType: 'tape_strip' | 'burner_stone' | 'shift_only' | 'none';
  source: 'sample-unverified' | 'placeholder';
}

/**
 * Seed rules extracted strictly from sample_225.pdf and sample_48.pdf.
 * All entries are tagged as "sample-unverified".
 */
export const SEEDED_ITEM_RULES: Record<string, ItemRuleSeed> = {
  // Entrance padas observed
  'entrance:S6': { itemType: 'entrance', targetCode: 'S6', grade: 'bad', treatable: true, recommendedShiftZones: ['S4', 'W2'], remedyType: 'tape_strip', source: 'sample-unverified' },
  'entrance:S7': { itemType: 'entrance', targetCode: 'S7', grade: 'bad', treatable: true, recommendedShiftZones: ['S4', 'W2'], remedyType: 'tape_strip', source: 'sample-unverified' },
  'entrance:E7': { itemType: 'entrance', targetCode: 'E7', grade: 'bad', treatable: true, recommendedShiftZones: ['E3', 'E4'], remedyType: 'tape_strip', source: 'sample-unverified' },

  // Mandir zones observed
  'mandir:NNW': { itemType: 'mandir', targetCode: 'NNW', grade: 'bad', treatable: false, recommendedShiftZones: ['NE', 'W', 'NNE', 'ENE'], remedyType: 'shift_only', source: 'sample-unverified' },
  'mandir:N': { itemType: 'mandir', targetCode: 'N', grade: 'bad', treatable: false, recommendedShiftZones: ['NE', 'W', 'NNE', 'ENE'], remedyType: 'shift_only', source: 'sample-unverified' },
  'mandir:WSW': { itemType: 'mandir', targetCode: 'WSW', grade: 'bad', treatable: false, recommendedShiftZones: ['NE', 'W', 'NNE', 'ENE'], remedyType: 'shift_only', source: 'sample-unverified' },
  'mandir:W': { itemType: 'mandir', targetCode: 'W', grade: 'best', treatable: true, recommendedShiftZones: ['NE', 'W'], remedyType: 'none', source: 'sample-unverified' },
  'mandir:NE': { itemType: 'mandir', targetCode: 'NE', grade: 'best', treatable: true, recommendedShiftZones: ['NE'], remedyType: 'none', source: 'sample-unverified' },

  // Kitchen burner zones observed
  'kitchen:W': { itemType: 'kitchen', targetCode: 'W', grade: 'good', treatable: true, recommendedShiftZones: ['SE'], remedyType: 'burner_stone', source: 'sample-unverified' },
  'kitchen:WSW': { itemType: 'kitchen', targetCode: 'WSW', grade: 'bad', treatable: true, recommendedShiftZones: ['SE', 'W'], remedyType: 'burner_stone', source: 'sample-unverified' },
  'kitchen:SW': { itemType: 'kitchen', targetCode: 'SW', grade: 'bad', treatable: true, recommendedShiftZones: ['SE', 'W'], remedyType: 'burner_stone', source: 'sample-unverified' },
  'kitchen:SSW': { itemType: 'kitchen', targetCode: 'SSW', grade: 'bad', treatable: true, recommendedShiftZones: ['SE', 'W'], remedyType: 'burner_stone', source: 'sample-unverified' },
  'kitchen:SE': { itemType: 'kitchen', targetCode: 'SE', grade: 'best', treatable: true, recommendedShiftZones: ['SE'], remedyType: 'none', source: 'sample-unverified' },

  // Toilet seat zones observed
  'toilet:NW': { itemType: 'toilet', targetCode: 'NW', grade: 'bad', treatable: true, recommendedShiftZones: ['WNW', 'SSW'], remedyType: 'tape_strip', source: 'sample-unverified' },
  'toilet:WNW': { itemType: 'toilet', targetCode: 'WNW', grade: 'good', treatable: true, recommendedShiftZones: ['WNW'], remedyType: 'none', source: 'sample-unverified' },
  'toilet:W': { itemType: 'toilet', targetCode: 'W', grade: 'bad', treatable: true, recommendedShiftZones: ['WNW', 'SSW'], remedyType: 'tape_strip', source: 'sample-unverified' },
  'toilet:NNE': { itemType: 'toilet', targetCode: 'NNE', grade: 'bad', treatable: true, recommendedShiftZones: ['WNW', 'SSW'], remedyType: 'tape_strip', source: 'sample-unverified' },
  'toilet:SW': { itemType: 'toilet', targetCode: 'SW', grade: 'bad', treatable: true, recommendedShiftZones: ['WNW', 'SSW'], remedyType: 'tape_strip', source: 'sample-unverified' },
  'toilet:SSW': { itemType: 'toilet', targetCode: 'SSW', grade: 'good', treatable: true, recommendedShiftZones: ['SSW'], remedyType: 'none', source: 'sample-unverified' },

  // Bedroom bed head zones observed
  'bedroom:N': { itemType: 'bedroom', targetCode: 'N', grade: 'best', treatable: true, recommendedShiftZones: ['S', 'SW', 'W'], remedyType: 'none', source: 'sample-unverified' },
  'bedroom:NNW': { itemType: 'bedroom', targetCode: 'NNW', grade: 'good', treatable: true, recommendedShiftZones: ['S', 'SW', 'W'], remedyType: 'none', source: 'sample-unverified' },
  'bedroom:NNE': { itemType: 'bedroom', targetCode: 'NNE', grade: 'good', treatable: true, recommendedShiftZones: ['S', 'SW', 'W'], remedyType: 'none', source: 'sample-unverified' },
  'bedroom:WSW': { itemType: 'bedroom', targetCode: 'WSW', grade: 'good', treatable: true, recommendedShiftZones: ['S', 'SW', 'W'], remedyType: 'none', source: 'sample-unverified' },
  'bedroom:W': { itemType: 'bedroom', targetCode: 'W', grade: 'good', treatable: true, recommendedShiftZones: ['S', 'SW', 'W'], remedyType: 'none', source: 'sample-unverified' },
  'bedroom:WNW': { itemType: 'bedroom', targetCode: 'WNW', grade: 'worst', treatable: true, recommendedShiftZones: ['S', 'SW', 'W', 'N', 'NNW', 'NNE', 'NE', 'ENE', 'E', 'SE', 'SSE', 'WSW'], remedyType: 'shift_only', source: 'sample-unverified' },
  'bedroom:NE': { itemType: 'bedroom', targetCode: 'NE', grade: 'good', treatable: true, recommendedShiftZones: ['S', 'SW', 'W'], remedyType: 'none', source: 'sample-unverified' },
  'bedroom:ENE': { itemType: 'bedroom', targetCode: 'ENE', grade: 'good', treatable: true, recommendedShiftZones: ['S', 'SW', 'W'], remedyType: 'none', source: 'sample-unverified' },
  'bedroom:NW': { itemType: 'bedroom', targetCode: 'NW', grade: 'best', treatable: true, recommendedShiftZones: ['S', 'SW', 'W'], remedyType: 'none', source: 'sample-unverified' },
};

export function formatGradeLabel(grade: ItemGrade): string {
  switch (grade) {
    case 'best':
      return '✓✓ Best';
    case 'good':
      return '✓ Good';
    case 'bad':
      return 'X Bad';
    case 'worst':
      return 'X Worst';
  }
}

/** Resolves the elemental group token corresponding to a zone code. */
export function getElementTokenForZone(zoneCode: string, m: MethodologyConfig): ElementToken {
  const zone = m.zones.find(z => z.code === zoneCode);
  if (!zone) return ELEMENT_TOKENS.g_yellow;
  return ELEMENT_TOKENS[zone.group] ?? ELEMENT_TOKENS.g_yellow;
}

/** Resolves the elemental group token corresponding to a pada code. */
export function getElementTokenForPada(padaCode: string): ElementToken {
  const prefix = padaCode.charAt(0);
  if (prefix === 'E') return ELEMENT_TOKENS.g_green;
  if (prefix === 'S') {
    // S6, S7 in sample use Yellow/Brass
    if (['S5', 'S6', 'S7', 'S8'].includes(padaCode)) return ELEMENT_TOKENS.g_yellow;
    return ELEMENT_TOKENS.g_red;
  }
  if (prefix === 'W') return ELEMENT_TOKENS.g_darkblue;
  if (prefix === 'N') return ELEMENT_TOKENS.g_lightblue;
  return ELEMENT_TOKENS.g_yellow;
}

/**
 * Evaluates surface colors (wall, ceiling, floor, countertop) against zone compatibility.
 */
export function evaluateSurfaceColors(
  item: ItemMarker,
  zoneCodes: string[]
): ItemColorEvaluation[] {
  if (!item.colors) return [];

  const results: ItemColorEvaluation[] = [];
  const entries: Array<[keyof NonNullable<typeof item.colors>, string]> = [
    ['wall', 'Wall'],
    ['ceiling', 'Ceiling'],
    ['floor', 'Floor'],
    ['counterTop', 'Counter Top'],
  ];

  for (const [key, label] of entries) {
    const val = item.colors[key];
    if (!val) continue;

    const lower = val.toLowerCase().trim();
    const isOffWhite = lower.includes('off-white') || lower.includes('offwhite');
    const isWhite = lower === 'white';
    const isGrey = lower.includes('grey') || lower.includes('gray');

    if (isOffWhite) {
      results.push({
        surface: key,
        surfaceLabel: label,
        selectedColor: val,
        status: 'ok',
        analysisText: `The color ${val} is harmonious with recommended palette for ${zoneCodes.join(', ')}.`,
      });
    } else if (isWhite || isGrey) {
      results.push({
        surface: key,
        surfaceLabel: label,
        selectedColor: val,
        status: 'balance_check',
        analysisText: `Color ${val} is permissible, but requires verification with adjacent zone balance. Consider ${isWhite ? 'Off-white' : 'neutral Off-white'} if energetic imbalances occur.`,
        suggestion: 'Off-white',
      });
    } else {
      results.push({
        surface: key,
        surfaceLabel: label,
        selectedColor: val,
        status: 'balance_check',
        analysisText: `Surface color ${val} observed. Verify balance across neighboring sectors.`,
      });
    }
  }

  return results;
}

/**
 * Evaluates an item marker across its mapped sectors, producing grades, zone analysis,
 * color analysis, shift recommendations, and non-invasive remedies.
 */
export function evaluateItemPlacement(
  item: ItemMarker,
  mappedCodes: string[],
  m: MethodologyConfig
): ItemEvaluationResult {
  const targetType: 'pada' | 'zone' = item.itemType === 'entrance' ? 'pada' : 'zone';

  if (mappedCodes.length === 0) {
    return {
      itemId: item.id,
      itemType: item.itemType,
      badge: item.badge,
      label: item.label,
      targetType,
      zoneOrPadaCodes: [],
      resultsPerZone: [],
      overallGrade: 'good',
      treatable: true,
      recommendedShiftZones: [],
      zoneAnalysisText: `No sector overlap detected for ${item.label}.`,
      colorAnalysis: [],
      vastuRemedyText: 'No corrective remediation required.',
    };
  }

  const resultsPerZone: ItemZoneGradeResult[] = [];
  const shiftZonesSet = new Set<string>();
  let overallWorstGrade: ItemGrade = 'best';
  let isTreatable = true;
  let primaryRemedyType: 'tape_strip' | 'burner_stone' | 'shift_only' | 'none' = 'none';

  for (const code of mappedCodes) {
    const key = `${item.itemType}:${code}`;
    const rule = SEEDED_ITEM_RULES[key];

    let grade: ItemGrade = 'good';
    if (rule) {
      grade = rule.grade;
      if (!rule.treatable) isTreatable = false;
      rule.recommendedShiftZones.forEach(z => shiftZonesSet.add(z));
      if (rule.remedyType !== 'none') primaryRemedyType = rule.remedyType;
    } else {
      // Unseeded combination: return PLACEHOLDER
      grade = item.itemType === 'toilet' ? 'bad' : 'good';
    }

    // Track overall worst grade
    const severity: Record<ItemGrade, number> = { worst: 4, bad: 3, good: 2, best: 1 };
    if (severity[grade] > severity[overallWorstGrade]) {
      overallWorstGrade = grade;
    }

    resultsPerZone.push({
      targetCode: code,
      grade,
      gradeLabel: formatGradeLabel(grade),
    });
  }

  const shiftZones = Array.from(shiftZonesSet);

  // Construct neutral, professional remedy text (zero copying of sample sentences)
  let zoneAnalysisText = '';
  let vastuRemedyText = '';
  let shiftAdviceText: string | undefined;
  let cautionText: string | undefined;

  const codeList = mappedCodes.join(', ');
  const token =
    targetType === 'pada'
      ? getElementTokenForPada(mappedCodes[0])
      : getElementTokenForZone(mappedCodes[0], m);

  if (overallWorstGrade === 'best') {
    zoneAnalysisText = `The ${item.label} in ${codeList} is situated in an optimal orientation.`;
    vastuRemedyText = 'Placement aligns with primary Vastu principles; no remediation needed.';
  } else if (overallWorstGrade === 'good') {
    zoneAnalysisText = `The ${item.label} in ${codeList} represents a balanced, acceptable configuration.`;
    vastuRemedyText = 'Spatial balance is maintained; no remedial intervention required.';
  } else {
    // Bad or Worst
    const treatableNote = isTreatable ? 'it can be remediated non-invasively' : 'physical relocation is advised';
    zoneAnalysisText = `The ${item.label} intersects ${codeList}, which constitutes an unfavorable placement (${treatableNote}).`;

    if (item.itemType === 'entrance') {
      vastuRemedyText = token.isConfirmed
        ? `Install a ${token.tapeColor} elemental tape or embedded ${token.stripMetal} threshold strip along the floor entry threshold.`
        : 'Remedial elemental threshold strip is pending consultant confirmation.';
      if (shiftZones.length > 0) {
        cautionText = `Where structural alterations are possible, consider relocating the primary access opening toward ${shiftZones.join(' or ')}.`;
      }
    } else if (item.itemType === 'kitchen') {
      vastuRemedyText = token.isConfirmed
        ? `Install an insulating ${token.stoneColor} stone slab beneath the cooking hob to balance conflicting thermal vectors.`
        : 'Elemental stone insulator specification is pending consultant confirmation.';
      if (shiftZones.length > 0) {
        shiftAdviceText = `Where feasible, shift the cooking burner position into the ${shiftZones.join(', ')} sector.`;
      }
    } else if (item.itemType === 'toilet') {
      vastuRemedyText = token.isConfirmed
        ? `Apply ${token.tapeColor} elemental tape or an embedded ${token.stripMetal} boundary strip on the floor enclosing the commode fixture.`
        : 'Elemental boundary insulation specification is pending consultant confirmation.';
    } else if (item.itemType === 'mandir') {
      vastuRemedyText = shiftZones.length > 0
        ? `Relocate the sanctum altar towards ${shiftZones.slice(0, 2).join(' or ')} for harmonious spiritual resonance.`
        : 'Relocate the prayer altar towards a positive cardinal sector.';
      shiftAdviceText = `Recommended sectors for relocation: ${shiftZones.join(', ')}.`;
    } else if (item.itemType === 'bedroom') {
      vastuRemedyText = shiftZones.length > 0
        ? `Adjust the bed frame orientation such that the head rest aligns with ${shiftZones.slice(0, 3).join(', ')}.`
        : 'Adjust bed position away from unfavorable sector boundaries.';
      shiftAdviceText = `Alternative recommended orientations: ${shiftZones.join(', ')}.`;
    } else {
      vastuRemedyText = 'PLACEHOLDER — consultant to supply specific remedial protocol.';
    }
  }

  const colorAnalysis = evaluateSurfaceColors(item, mappedCodes);

  return {
    itemId: item.id,
    itemType: item.itemType,
    badge: item.badge,
    label: item.label,
    targetType,
    zoneOrPadaCodes: mappedCodes,
    resultsPerZone,
    overallGrade: overallWorstGrade,
    treatable: isTreatable,
    recommendedShiftZones: shiftZones,
    zoneAnalysisText,
    colorAnalysis,
    shiftAdviceText,
    vastuRemedyText,
    cautionText,
  };
}
