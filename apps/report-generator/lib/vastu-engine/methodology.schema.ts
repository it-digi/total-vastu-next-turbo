import { z } from 'zod';
import type { MethodologyConfig } from './types';

export function validateCircularTiling(sectors: { startDeg: number; endDeg: number; code?: string }[]): boolean {
  if (sectors.length === 0) return false;
  const norm = (d: number) => ((d % 360) + 360) % 360;
  let totalSpan = 0;
  for (const s of sectors) {
    const start = norm(s.startDeg);
    const end = norm(s.endDeg);
    let span = (end - start + 360) % 360;
    if (span === 0 && s.startDeg !== s.endDeg) span = 360;
    if (span <= 1e-6) return false;
    totalSpan += span;
  }
  if (Math.abs(totalSpan - 360) > 1e-4) return false;

  const sorted = [...sectors].sort((a, b) => norm(a.startDeg) - norm(b.startDeg));
  for (let i = 0; i < sorted.length; i++) {
    const currentEnd = norm(sorted[i].endDeg);
    const nextStart = norm(sorted[(i + 1) % sorted.length].startDeg);
    if (Math.abs(currentEnd - nextStart) > 1e-4) {
      return false;
    }
  }
  return true;
}

export const ZoneSchema = z.object({
  code: z.string().min(1),
  label: z.string().min(1),
  attribute: z.string().min(1),
  startDeg: z.number().min(0).max(360),
  endDeg: z.number().min(0).max(360),
  group: z.string().min(1),
});

export const GroupSchema = z.object({
  label: z.string().min(1),
  color: z.string().min(1),
  confirmed: z.boolean().optional().default(false),
});

export const PadaSchema = z.object({
  code: z.string().min(1),
  startDeg: z.number().min(0).max(360),
  endDeg: z.number().min(0).max(360),
});

export const ReferenceLineSchema = z.object({
  key: z.string().min(1),
  multiplier: z.number().positive(),
  color: z.string().min(1),
  label: z.string().min(1),
});

export const ReferenceLinesDefinitionSchema = z.object({
  basis: z.enum(['mean', 'median']),
  lines: z.array(ReferenceLineSchema).min(1),
});

export const StatusSchema = z.object({
  deficientBelow: z.string().min(1),
  excessAbove: z.string().min(1),
});

export const DisplaySchema = z.object({
  unit: z.enum(['hundred_sqft', 'percent']),
  decimals: z.number().int().min(0).max(6),
});

export const MethodologySchema = z
  .object({
    name: z.string().min(1),
    zones: z.array(ZoneSchema).length(16),
    groups: z.record(GroupSchema),
    padas: z.array(PadaSchema).length(32),
    referenceLines: ReferenceLinesDefinitionSchema,
    status: StatusSchema,
    display: DisplaySchema,
    centreMode: z.enum(['plot_centroid', 'builtup_centroid']),
    northRef: z.enum(['magnetic', 'true']),
  })
  .superRefine((data, ctx) => {
    // 1. Validate zones tile 360°
    if (!validateCircularTiling(data.zones)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['zones'],
        message: 'The 16 zones must tile 360° continuously without gaps or overlaps.',
      });
    }

    // 2. Validate padas tile 360°
    if (!validateCircularTiling(data.padas)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['padas'],
        message: 'The 32 padas must tile 360° continuously without gaps or overlaps.',
      });
    }

    // 3. Validate every zone's group exists in groups
    for (let i = 0; i < data.zones.length; i++) {
      const zGroup = data.zones[i].group;
      if (!data.groups[zGroup]) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['zones', i, 'group'],
          message: `Zone group '${zGroup}' is not defined in groups.`,
        });
      }
    }

    // 4. Validate status keys exist in referenceLines
    const lineKeys = new Set(data.referenceLines.lines.map(l => l.key));
    if (!lineKeys.has(data.status.deficientBelow)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['status', 'deficientBelow'],
        message: `Status deficientBelow key '${data.status.deficientBelow}' does not exist in referenceLines.`,
      });
    }
    if (!lineKeys.has(data.status.excessAbove)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['status', 'excessAbove'],
        message: `Status excessAbove key '${data.status.excessAbove}' does not exist in referenceLines.`,
      });
    }
  });

export function parseMethodology(raw: unknown): MethodologyConfig {
  return MethodologySchema.parse(raw) as MethodologyConfig;
}
