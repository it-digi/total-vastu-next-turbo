import type { Point } from './types';

export type ItemMarkerGeometry =
  | { type: 'point'; point: Point }
  | { type: 'line'; start: Point; end: Point }
  | { type: 'area'; polygon: Point[] };

export interface ItemSurfaceColors {
  wall?: string;
  ceiling?: string;
  floor?: string;
  counterTop?: string;
}

export interface ItemMarker {
  id: string;
  itemType: 'entrance' | 'mandir' | 'kitchen' | 'toilet' | 'bedroom' | 'other';
  badge: string;                      // e.g. "E", "M", "K", "T1", "OB1"
  label: string;                      // e.g. "Entrance", "Toilet 1", "Other Bedroom 1"
  geometry: ItemMarkerGeometry;
  colors?: ItemSurfaceColors;
}

export interface ItemMappedSectorShare {
  code: string;                       // Zone code (e.g. "NE") or Pada code (e.g. "S6")
  sharePct: number;                   // 0 to 100 percentage of length or area
}

export interface ItemMappingResult {
  itemId: string;
  itemType: string;
  badge: string;
  label: string;
  targetType: 'pada' | 'zone';        // Entrance maps to pada; others to zone
  mappedCodes: string[];              // Codes exceeding threshold share (default 10%)
  shares: ItemMappedSectorShare[];
}

export type ItemGrade = 'best' | 'good' | 'bad' | 'worst';

export interface ItemZoneGradeResult {
  targetCode: string;
  grade: ItemGrade;
  gradeLabel: string;                 // "✓✓ Best", "✓ Good", "X Bad", "X Worst"
  reason?: string;
}

export interface ItemColorEvaluation {
  surface: 'wall' | 'ceiling' | 'floor' | 'counterTop';
  surfaceLabel: string;               // "Wall", "Ceiling", "Floor", "Counter Top"
  selectedColor: string;
  status: 'ok' | 'balance_check' | 'not_recommended';
  analysisText: string;
  suggestion?: string;
}

export interface ItemEvaluationResult {
  itemId: string;
  itemType: string;
  badge: string;
  label: string;
  targetType: 'pada' | 'zone';
  zoneOrPadaCodes: string[];
  resultsPerZone: ItemZoneGradeResult[];
  overallGrade: ItemGrade;
  treatable: boolean;
  recommendedShiftZones: string[];
  zoneAnalysisText: string;
  colorAnalysis: ItemColorEvaluation[];
  shiftAdviceText?: string;
  vastuRemedyText: string;
  cautionText?: string;
  isOverridden?: boolean;
}

export interface ItemReviewOverride {
  itemId: string;
  overrideCodes?: string[];
  overrideGrade?: ItemGrade;
  overrideZoneAnalysisText?: string;
  overrideVastuRemedyText?: string;
  overrideShiftAdviceText?: string;
  reviewerId?: string;
  reviewedAt?: string;
}

export type ThresholdStrategy = 'multiplier' | 'statistical' | 'manual';

export interface ThresholdConfig {
  strategy: ThresholdStrategy;
  multiplierMin?: number;             // Default: 0.59
  multiplierMax?: number;             // Default: 1.59
  statisticalMethod?: 'stddev' | 'percentiles' | 'half_means';
  manualMin?: number;
  manualMax?: number;
}

export interface ThresholdLine {
  label: string;                      // "Min.", "Avg.", "Max."
  value: number;
  color: string;
  multiplier?: number;
}

export interface ThresholdResult {
  min: ThresholdLine;
  avg: ThresholdLine;
  max: ThresholdLine;
  statusNote?: string;                // e.g. "Pending confirmation"
}

export interface ChartBarData {
  code: string;
  label: string;
  value: number;                      // Area in sq ft (or h.sqft)
  color: string;
  gapLabel?: string;                  // "+26.58" or "-18.29"
  status: 'deficit' | 'balanced' | 'excess';
}

export interface ChartModel {
  title: string;
  unit: string;
  bars: ChartBarData[];
  thresholds: ThresholdResult;
  totalArea: number;
  statusNote?: string;
}

export interface PadaDevtaResult {
  padaCode: string;                   // E1..E8, S1..S8, W1..W8, N1..N8
  devtaName: string;                  // Shikhi, Prajanya, ...
  startDeg: number;
  endDeg: number;
  areaSqft: number;
  areaHundredSqft: number;
  sharePct: number;
}

export interface MarmaPointData {
  pointId: string;                    // "1", "2L", "8, 7", "17"
  bodyPart: string;                   // "Head Top (Sir)", "Heart", ...
  zones: string;                      // "NE", "NNE", "SW"
  u: number;                          // Normalized coordinate 0..1 in mandala frame
  v: number;                          // Normalized coordinate 0..1
  planX: number;                      // Rectified pixel x
  planY: number;                      // Rectified pixel y
}

export interface ReportModelV2 {
  metadata: {
    propertyId: string;
    propertyName: string;
    customerName: string;
    consultantName: string;
    consultantTitle: string;
    reportType: string;
    generationDate: string;
    methodologyVersion: string;
    rulesVersion: string;
    resolvedBearing: number;
    northRef: 'magnetic' | 'true';
    totalAreaSqft: number;
    scaleFtPerPx: number | null;
    brahmBindu: Point;
  };
  pages: {
    cover: {
      customerName: string;
      reportType: string;
      consultantName: string;
      consultantTitle: string;
    };
    brahmBindu: {
      centroid: Point;
    };
    shaktiChakra: {
      bearing: number;
    };
    zonesAreaAnalysis16: {
      chart: ChartModel;
    };
    remedies: {
      entries: Array<{ id: string; title: string; status: string; short: string; detail: string; note: string }>;
      generalNotes: string;
    };
    itemPlacement: {
      items: ItemEvaluationResult[];
      paginatedPages: Array<{
        pageIndex: number;
        items: ItemEvaluationResult[];
      }>;
    };
    marma: {
      points: MarmaPointData[];
    };
    devta4: {
      chart: ChartModel;
      statusNote: string;
    };
    devta8: {
      chart: ChartModel;
      statusNote: string;
    };
    devta32: {
      chart: ChartModel;
      devtas: PadaDevtaResult[];
      statusNote: string;
    };
    allDevtasComposite: {
      statusNote: string;
    };
  };
}
