import { z } from 'zod';

export const PlacementVerdictSchema = z.enum(['ideal', 'acceptable', 'avoid']);
export type PlacementVerdict = z.infer<typeof PlacementVerdictSchema>;

export const RemedyItemSchema = z.object({
  short: z.string().min(1),
  detail: z.string().min(1),
});
export type RemedyItem = z.infer<typeof RemedyItemSchema>;

/** Where a rule comes from: a page of a reference document (e.g. the MahaVastu course manual). */
export const RuleSourceSchema = z.object({
  file: z.string().min(1),
  page: z.number().int().positive(),
});
export type RuleSource = z.infer<typeof RuleSourceSchema>;

export const PlacementRuleSchema = z.object({
  roomType: z.string().min(1),
  zone: z.string().min(1),
  verdict: PlacementVerdictSchema,
  reason: z.string(),
  recommendedZones: z.array(z.string()),
  /** Set for rules taken from a reference document; consultant-authored rules have none. */
  source: RuleSourceSchema.optional(),
  /** false when the verdict was read from the wording of the effect rather than stated outright. */
  verdictExplicit: z.boolean().optional(),
  /** Staircases: the rotation the source recommends in this zone. */
  rotation: z.enum(['clockwise', 'anti-clockwise']).optional(),
  /** Puja: the deities the source assigns to this zone. */
  idealFor: z.string().optional(),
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
