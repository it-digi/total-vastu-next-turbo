import { z } from 'zod';

export const ItemGradeV2Schema = z.enum(['best', 'good', 'bad', 'worst']);
export type ItemGradeV2 = z.infer<typeof ItemGradeV2Schema>;

export const ItemRuleV2Schema = z.object({
  id: z.string().min(1),
  itemType: z.enum(['entrance', 'mandir', 'kitchen', 'toilet', 'bedroom', 'other']),
  targetCode: z.string().min(1),       // Zone code (e.g. "NE") or Pada code (e.g. "S6")
  grade: ItemGradeV2Schema,
  treatable: z.boolean(),
  recommendedShiftZones: z.array(z.string()),
  remedyTemplateId: z.string().min(1),
  source: z.enum(['sample-unverified', 'placeholder', 'consultant-confirmed']),
  notes: z.string().optional(),
});
export type ItemRuleV2 = z.infer<typeof ItemRuleV2Schema>;

export const RemedyTemplateV2Schema = z.object({
  id: z.string().min(1),
  itemType: z.string().min(1),
  category: z.enum(['tape_strip', 'burner_stone', 'shift_only', 'neutral']),
  title: z.string().min(1),
  templateText: z.string().min(1),     // Uses tokens: {elementColor}, {elementMetal}, {stoneColor}, {shiftZones}, {itemLabel}
});
export type RemedyTemplateV2 = z.infer<typeof RemedyTemplateV2Schema>;

export const ElementTokenConfigSchema = z.object({
  elementKey: z.string().min(1),       // e.g. "g_yellow", "g_green", "g_darkblue", "g_lightblue", "g_red"
  elementName: z.string().min(1),      // "Earth", "Wood / Air", "Metal / Space", "Water", "Fire"
  tapeColor: z.string().min(1),        // "Yellow", "Green", "White", "Blue", "Pending confirmation"
  stripMetal: z.string().min(1),       // "Brass", "Steel", "Iron", "Aluminium", "Pending confirmation"
  stoneColor: z.string().min(1),       // "Yellow", "Green", "White", "Blue", "Pending confirmation"
  isConfirmed: z.boolean(),
});
export type ElementTokenConfig = z.infer<typeof ElementTokenConfigSchema>;

export const SurfaceColorRuleSchema = z.object({
  id: z.string().min(1),
  zoneCode: z.string().min(1),
  surface: z.enum(['wall', 'ceiling', 'floor', 'counterTop']),
  colorName: z.string().min(1),
  status: z.enum(['ok', 'balance_check', 'not_recommended']),
  suggestion: z.string().optional(),
  source: z.enum(['sample-unverified', 'placeholder', 'consultant-confirmed']),
});
export type SurfaceColorRule = z.infer<typeof SurfaceColorRuleSchema>;

export const RulesConfigV2Schema = z.object({
  version: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  itemRules: z.array(ItemRuleV2Schema),
  templates: z.array(RemedyTemplateV2Schema),
  elementTokens: z.array(ElementTokenConfigSchema),
  surfaceColors: z.array(SurfaceColorRuleSchema),
});
export type RulesConfigV2 = z.infer<typeof RulesConfigV2Schema>;

export function parseRulesConfigV2(raw: unknown): RulesConfigV2 {
  return RulesConfigV2Schema.parse(raw);
}
