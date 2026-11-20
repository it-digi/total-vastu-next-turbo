import { z } from 'zod';

export const PlacementVerdictSchema = z.enum(['ideal', 'acceptable', 'avoid']);
export type PlacementVerdict = z.infer<typeof PlacementVerdictSchema>;

export const RemedyItemSchema = z.object({
  short: z.string().min(1),
  detail: z.string().min(1),
});
export type RemedyItem = z.infer<typeof RemedyItemSchema>;

export const PlacementRuleSchema = z.object({
  roomType: z.string().min(1),
  zone: z.string().min(1),
  verdict: PlacementVerdictSchema,
  reason: z.string(),
  recommendedZones: z.array(z.string()),
});
export type PlacementRule = z.infer<typeof PlacementRuleSchema>;

export const ZoneRemedySchema = z.object({
  zone: z.string().min(1),
  condition: z.enum(['deficit', 'excess']),
  summary: z.string(),
  remedies: z.array(RemedyItemSchema),
});
export type ZoneRemedyConfig = z.infer<typeof ZoneRemedySchema>;

export const PlacementRemedySchema = z.object({
  roomType: z.string().min(1),
  zone: z.string().min(1),
  problem: z.string(),
  remedies: z.array(RemedyItemSchema),
});
export type PlacementRemedyConfig = z.infer<typeof PlacementRemedySchema>;

export const KnowledgeBaseSchema = z.object({
  version: z.string().min(1),
  name: z.string().min(1),
  placementRules: z.array(PlacementRuleSchema),
  zoneRemedies: z.array(ZoneRemedySchema),
  placementRemedies: z.array(PlacementRemedySchema),
});
export type KnowledgeBase = z.infer<typeof KnowledgeBaseSchema>;

export function parseKnowledgeBase(raw: unknown): KnowledgeBase {
  return KnowledgeBaseSchema.parse(raw);
}
