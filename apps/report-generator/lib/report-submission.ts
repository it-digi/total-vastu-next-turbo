import { PDFDocument } from 'pdf-lib';
import type { AnalysisResult, ConsultantReviewState } from './vastu-engine';

export type FloorSummaryInput = { label: string; analysis: AnalysisResult; review: ConsultantReviewState | null };

export type ReportSummary = {
  analysis: Record<string, unknown>;
  directions: { direction: string; note: string }[];
  remedies: { title: string; detail: string }[];
};

/**
 * The structured half of a submission, stored next to the PDF (`reports.directions_summary` / `remedies`) so the
 * customer and consultant apps can show it without opening the PDF. Limits mirror the schema in actions/tasks.ts.
 */
export function summariseFloors(propertyType: string, floors: FloorSummaryInput[]): ReportSummary {
  const many = floors.length > 1;
  const area = floors.reduce((sum, f) => sum + (f.analysis.totalAreaSqft ?? 0), 0);

  const directions = floors.flatMap((f) =>
    f.analysis.zones
      .filter((z) => z.status !== 'balanced')
      .map((z) => ({
        direction: z.code,
        note: `${many ? `${f.label}: ` : ''}${z.attribute} is ${z.status} (${z.pct.toFixed(1)}% of the plot)`.slice(0, 600),
      })),
  );

  const remedies = floors.flatMap((f) =>
    Object.values(f.review?.findings ?? {})
      .filter((x) => x.included)
      .map((x) => ({
        title: `${many ? `${f.label}: ` : ''}${x.targetLabel}`.slice(0, 160),
        detail: [x.shortText, x.detailText, x.consultantNotes].filter(Boolean).join('\n\n').slice(0, 4000),
      })),
  );

  return {
    analysis: {
      source: 'report_generator',
      propertyType,
      floors: floors.length,
      facing: floors[0]?.analysis.facingDirection ?? null,
      builtUpArea: area > 0 ? `${Math.round(area)} sq ft` : null,
      floorsDetail: floors.map((f) => ({
        label: f.label,
        facing: f.analysis.facingDirection,
        areaSqft: f.analysis.totalAreaSqft ? Math.round(f.analysis.totalAreaSqft) : null,
      })),
    },
    directions: directions.slice(0, 100),
    remedies: remedies.slice(0, 200),
  };
}

/** Joins the per-floor reports into the single PDF an order carries. */
export async function mergePdfs(parts: Blob[]): Promise<{ blob: Blob; pages: number }> {
  const out = await PDFDocument.create();
  for (const part of parts) {
    const src = await PDFDocument.load(await part.arrayBuffer());
    for (const page of await out.copyPages(src, src.getPageIndices())) out.addPage(page);
  }
  const bytes = await out.save();
  return { blob: new Blob([bytes as BlobPart], { type: 'application/pdf' }), pages: out.getPageCount() };
}
