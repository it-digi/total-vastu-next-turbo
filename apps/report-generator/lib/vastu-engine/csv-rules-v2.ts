import type {
  ElementTokenConfig,
  ItemGradeV2,
  ItemRuleV2,
  RemedyTemplateV2,
  RulesConfigV2,
  SurfaceColorRule,
} from './rules-v2.schema';
import { RulesConfigV2Schema } from './rules-v2.schema';
import { parseCsv, serializeCsv } from './csv-tools';

export interface RulesCsvBundle {
  itemRulesCsv: string;
  templatesCsv: string;
  elementTokensCsv: string;
  surfaceColorsCsv: string;
}

/**
 * Serializes all Report v2 configuration tables into RFC 4180 compliant CSV strings.
 */
export function exportRulesToCsv(config: RulesConfigV2): RulesCsvBundle {
  // 1. Item Rules CSV
  const itemRuleRows: (string | number | boolean)[][] = [
    ['id', 'itemType', 'targetCode', 'grade', 'treatable', 'recommendedShiftZones', 'remedyTemplateId', 'source', 'notes'],
    ...config.itemRules.map(r => [
      r.id,
      r.itemType,
      r.targetCode,
      r.grade,
      r.treatable ? 'true' : 'false',
      r.recommendedShiftZones.join(';'),
      r.remedyTemplateId,
      r.source,
      r.notes ?? '',
    ]),
  ];

  // 2. Templates CSV
  const templateRows: (string | number | boolean)[][] = [
    ['id', 'itemType', 'category', 'title', 'templateText'],
    ...config.templates.map(t => [
      t.id,
      t.itemType,
      t.category,
      t.title,
      t.templateText,
    ]),
  ];

  // 3. Element Tokens CSV
  const tokenRows: (string | number | boolean)[][] = [
    ['elementKey', 'elementName', 'tapeColor', 'stripMetal', 'stoneColor', 'isConfirmed'],
    ...config.elementTokens.map(tok => [
      tok.elementKey,
      tok.elementName,
      tok.tapeColor,
      tok.stripMetal,
      tok.stoneColor,
      tok.isConfirmed ? 'true' : 'false',
    ]),
  ];

  // 4. Surface Colors CSV
  const surfaceRows: (string | number | boolean)[][] = [
    ['id', 'zoneCode', 'surface', 'colorName', 'status', 'suggestion', 'source'],
    ...config.surfaceColors.map(s => [
      s.id,
      s.zoneCode,
      s.surface,
      s.colorName,
      s.status,
      s.suggestion ?? '',
      s.source,
    ]),
  ];

  return {
    itemRulesCsv: serializeCsv(itemRuleRows),
    templatesCsv: serializeCsv(templateRows),
    elementTokensCsv: serializeCsv(tokenRows),
    surfaceColorsCsv: serializeCsv(surfaceRows),
  };
}

/**
 * Parses and validates CSV strings back into typed RulesConfigV2.
 * Any unsupplied CSV uses the existing values from baseConfig.
 */
export function importRulesFromCsv(
  bundle: Partial<RulesCsvBundle>,
  baseConfig: RulesConfigV2
): RulesConfigV2 {
  const updated: RulesConfigV2 = {
    version: `${baseConfig.version}-edited`,
    name: baseConfig.name,
    description: baseConfig.description,
    itemRules: [...baseConfig.itemRules],
    templates: [...baseConfig.templates],
    elementTokens: [...baseConfig.elementTokens],
    surfaceColors: [...baseConfig.surfaceColors],
  };

  // 1. Item Rules
  if (bundle.itemRulesCsv && bundle.itemRulesCsv.trim().length > 0) {
    const rawRows = parseCsv(bundle.itemRulesCsv);
    if (rawRows.length > 1) {
      const parsedRules: ItemRuleV2[] = [];
      for (let i = 1; i < rawRows.length; i++) {
        const row = rawRows[i];
        if (!row || row.length < 5 || !row[0]?.trim()) continue;
        const [id, itemType, targetCode, grade, treatable, shiftStr, tmplId, source, notes] = row;
        const shiftZones = shiftStr ? shiftStr.split(';').map(s => s.trim()).filter(Boolean) : [];
        parsedRules.push({
          id: id.trim(),
          itemType: (itemType?.trim() as any) || 'other',
          targetCode: targetCode?.trim() || 'N',
          grade: (grade?.trim() as ItemGradeV2) || 'good',
          treatable: treatable?.trim().toLowerCase() === 'true',
          recommendedShiftZones: shiftZones,
          remedyTemplateId: tmplId?.trim() || 'tmpl-neutral-good',
          source: (source?.trim() as any) || 'consultant-confirmed',
          notes: notes?.trim(),
        });
      }
      if (parsedRules.length > 0) {
        updated.itemRules = parsedRules;
      }
    }
  }

  // 2. Templates
  if (bundle.templatesCsv && bundle.templatesCsv.trim().length > 0) {
    const rawRows = parseCsv(bundle.templatesCsv);
    if (rawRows.length > 1) {
      const parsedTemplates: RemedyTemplateV2[] = [];
      for (let i = 1; i < rawRows.length; i++) {
        const row = rawRows[i];
        if (!row || row.length < 5 || !row[0]?.trim()) continue;
        const [id, itemType, category, title, templateText] = row;
        parsedTemplates.push({
          id: id.trim(),
          itemType: itemType?.trim() || 'all',
          category: (category?.trim() as any) || 'neutral',
          title: title?.trim() || '',
          templateText: templateText?.trim() || '',
        });
      }
      if (parsedTemplates.length > 0) {
        updated.templates = parsedTemplates;
      }
    }
  }

  // 3. Element Tokens
  if (bundle.elementTokensCsv && bundle.elementTokensCsv.trim().length > 0) {
    const rawRows = parseCsv(bundle.elementTokensCsv);
    if (rawRows.length > 1) {
      const parsedTokens: ElementTokenConfig[] = [];
      for (let i = 1; i < rawRows.length; i++) {
        const row = rawRows[i];
        if (!row || row.length < 6 || !row[0]?.trim()) continue;
        const [elementKey, elementName, tapeColor, stripMetal, stoneColor, isConfirmed] = row;
        parsedTokens.push({
          elementKey: elementKey.trim(),
          elementName: elementName.trim(),
          tapeColor: tapeColor.trim(),
          stripMetal: stripMetal.trim(),
          stoneColor: stoneColor.trim(),
          isConfirmed: isConfirmed?.trim().toLowerCase() === 'true',
        });
      }
      if (parsedTokens.length > 0) {
        updated.elementTokens = parsedTokens;
      }
    }
  }

  // 4. Surface Colors
  if (bundle.surfaceColorsCsv && bundle.surfaceColorsCsv.trim().length > 0) {
    const rawRows = parseCsv(bundle.surfaceColorsCsv);
    if (rawRows.length > 1) {
      const parsedSurfaceColors: SurfaceColorRule[] = [];
      for (let i = 1; i < rawRows.length; i++) {
        const row = rawRows[i];
        if (!row || row.length < 5 || !row[0]?.trim()) continue;
        const [id, zoneCode, surface, colorName, status, suggestion, source] = row;
        parsedSurfaceColors.push({
          id: id.trim(),
          zoneCode: zoneCode.trim(),
          surface: (surface?.trim() as any) || 'wall',
          colorName: colorName.trim(),
          status: (status?.trim() as any) || 'ok',
          suggestion: suggestion?.trim() || undefined,
          source: (source?.trim() as any) || 'consultant-confirmed',
        });
      }
      if (parsedSurfaceColors.length > 0) {
        updated.surfaceColors = parsedSurfaceColors;
      }
    }
  }

  // Validate whole object with Zod schema
  return RulesConfigV2Schema.parse(updated);
}
