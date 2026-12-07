import { analyzeGeometry, buildInitialReviewState, getDefaultKnowledgeBase, getDefaultMethodology } from '../lib/vastu-engine';
import { buildReportModel } from '../lib/vastu-engine/report-v2';
import { referenceGeometry } from '../lib/seed-geometry';

/** A fully analysed plan (the bundled reference plan): the realistic input every report view takes. */
export const geometry = referenceGeometry(1200, 1800);
export const methodology = getDefaultMethodology();
export const knowledgeBase = getDefaultKnowledgeBase();
export const analysis = analyzeGeometry(geometry, methodology, knowledgeBase);
export const review = () => buildInitialReviewState(analysis);
export const reportModel = buildReportModel({
  propertyId: 'p1',
  propertyName: 'Villa',
  customerName: 'Anil Verma',
  consultantName: 'Total Vastu',
  consultantTitle: 'VASTU ANALYSIS',
  geometry,
  methodology,
  items: geometry.items ?? [],
});
