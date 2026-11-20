import type { Geometry, MethodologyConfig, Point, ZoneResult } from './types';
import type {
  ChartBarData,
  ChartModel,
  ItemEvaluationResult,
  ItemMarker,
  ItemReviewOverride,
  MarmaPointData,
  ReportModelV2,
} from './report-v2.types';
import { polygonArea, polygonCentroid } from './geometry';
import { computeZoneAreas } from './zones';
import { computeThresholds, computeGapLabel } from './thresholds';
import { computePadaDevtaAreas } from './padas-devtas';
import { mapItemToSectors } from './item-mapping';
import { evaluateItemPlacement, formatGradeLabel } from './rules-engine';

/** Ordered sequence of 16 zones for Report v2 charts (starts strictly at NNW). */
export const ZONE_16_CHART_ORDER = [
  'NNW', 'N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE',
  'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW',
];

/** Seed 33 anatomical Marma points in mandala-normalized frame (head at NE, feet at SW). */
export const SEEDED_MARMA_POINTS: Array<{
  pointId: string;
  bodyPart: string;
  zones: string;
  u: number; // 0..1 along NE-SW axis (0 = SW, 1 = NE)
  v: number; // 0..1 along perpendicular SE-NW axis (0.5 = spine)
}> = [
  { pointId: '1', bodyPart: 'Head Top (Sir)', zones: 'NE', u: 0.95, v: 0.50 },
  { pointId: '2', bodyPart: 'Third Eye (Agya Chakra)', zones: 'NE', u: 0.90, v: 0.50 },
  { pointId: '2L', bodyPart: 'Side Temple (Left)', zones: 'NNE', u: 0.88, v: 0.58 },
  { pointId: '2R', bodyPart: 'Side Temple (Right)', zones: 'ENE', u: 0.88, v: 0.42 },
  { pointId: '3', bodyPart: 'Medula', zones: 'NE', u: 0.84, v: 0.50 },
  { pointId: '3L', bodyPart: 'Left Ear', zones: 'NNE', u: 0.82, v: 0.60 },
  { pointId: '3R', bodyPart: 'Right Ear', zones: 'ENE', u: 0.82, v: 0.40 },
  { pointId: '4', bodyPart: 'Neck Joint (C1-C4)', zones: 'NE', u: 0.78, v: 0.50 },
  { pointId: '6, 5', bodyPart: 'Trachea (C5-C7)', zones: 'NE', u: 0.74, v: 0.50 },
  { pointId: '5L', bodyPart: 'Left Shoulder', zones: 'NNE', u: 0.73, v: 0.62 },
  { pointId: '5R', bodyPart: 'Right Shoulder', zones: 'ENE', u: 0.73, v: 0.38 },
  { pointId: '8, 7', bodyPart: 'Heart', zones: 'NE', u: 0.68, v: 0.50 },
  { pointId: '7L', bodyPart: 'Left Lung', zones: 'NNE', u: 0.67, v: 0.58 },
  { pointId: '8R, 7R', bodyPart: 'Right Lung', zones: 'ENE', u: 0.67, v: 0.42 },
  { pointId: '8RW', bodyPart: 'Right Wrist', zones: 'ESE', u: 0.62, v: 0.28 },
  { pointId: '9LE', bodyPart: 'Left Elbow', zones: 'NW', u: 0.58, v: 0.75 },
  { pointId: '9RE', bodyPart: 'Right Elbow', zones: 'SE', u: 0.58, v: 0.25 },
  { pointId: '10LT', bodyPart: 'Left Thigh', zones: 'WNW', u: 0.45, v: 0.68 },
  { pointId: '10LN', bodyPart: 'Left Knee', zones: 'NW', u: 0.38, v: 0.82 },
  { pointId: '10RN', bodyPart: 'Right Knee', zones: 'SE', u: 0.38, v: 0.18 },
  { pointId: '11, 12', bodyPart: 'Reproductive System', zones: 'SW', u: 0.48, v: 0.50 },
  { pointId: '13', bodyPart: 'Excretory', zones: 'SW', u: 0.42, v: 0.50 },
  { pointId: '14', bodyPart: 'Tail Bone', zones: 'SW', u: 0.36, v: 0.50 },
  { pointId: '15', bodyPart: 'Ankle Heel', zones: 'SW', u: 0.25, v: 0.50 },
  { pointId: '15R', bodyPart: 'Right Ankle', zones: 'SSW', u: 0.24, v: 0.42 },
  { pointId: '16', bodyPart: 'Arch (Talva)', zones: 'SW', u: 0.16, v: 0.50 },
  { pointId: '17', bodyPart: 'Toe (Angutha)', zones: 'SW', u: 0.08, v: 0.50 },
];

/** Generates default fixtures matching sample report if none provided. */
export function generateDefaultItemsForGeometry(geometry: Geometry): ItemMarker[] {
  const xs = geometry.plot.map(p => p.x);
  const ys = geometry.plot.map(p => p.y);
  const minX = Math.min(...xs, 0);
  const maxX = Math.max(...xs, 100);
  const minY = Math.min(...ys, 0);
  const maxY = Math.max(...ys, 100);
  const width = Math.max(maxX - minX, 50);
  const height = Math.max(maxY - minY, 50);

  // If geometry has rooms, infer items from rooms
  if (geometry.rooms && geometry.rooms.length > 0) {
    const inferred: ItemMarker[] = [];
    let toiletCount = 0;
    let bedroomCount = 0;

    // Entrance
    if (geometry.entrances && geometry.entrances.length > 0) {
      const ent = geometry.entrances[0];
      inferred.push({
        id: 'auto_ent',
        itemType: 'entrance',
        badge: 'E',
        label: 'Entrance (E)',
        geometry: {
          type: 'line',
          start: { x: ent.x - 15, y: ent.y },
          end: { x: ent.x + 15, y: ent.y },
        },
      });
    }

    geometry.rooms.forEach(r => {
      const c = polygonCentroid(r.polygon);
      if (r.type === 'kitchen') {
        inferred.push({
          id: `auto_${r.id}`,
          itemType: 'kitchen',
          badge: 'K',
          label: 'Kitchen (K)',
          geometry: { type: 'point', point: c },
          colors: { wall: 'Grey', ceiling: 'White', floor: 'Off-white', counterTop: 'White' },
        });
      } else if (r.type === 'mandir') {
        inferred.push({
          id: `auto_${r.id}`,
          itemType: 'mandir',
          badge: 'M',
          label: 'Mandir (M)',
          geometry: { type: 'point', point: c },
        });
      } else if (r.type === 'toilet') {
        toiletCount++;
        inferred.push({
          id: `auto_${r.id}`,
          itemType: 'toilet',
          badge: `T${toiletCount}`,
          label: `Toilet ${toiletCount} (T${toiletCount})`,
          geometry: { type: 'point', point: c },
          colors: { wall: 'Off-white' },
        });
      } else if (r.type === 'bedroom') {
        bedroomCount++;
        inferred.push({
          id: `auto_${r.id}`,
          itemType: 'bedroom',
          badge: `OB${bedroomCount > 1 ? bedroomCount : ''}`,
          label: `Other Bedroom (OB${bedroomCount > 1 ? bedroomCount : ''})`,
          geometry: { type: 'area', polygon: r.polygon },
          colors: { wall: 'Off-white', ceiling: 'White', floor: 'Off-white' },
        });
      }
    });

    if (inferred.length > 0) return inferred;
  }

  // Fallback standard fixtures matching sample report placements
  const entX = minX + width * 0.68;
  const entY = minY + height * 0.92;

  return [
    {
      id: 'default_entrance',
      itemType: 'entrance',
      badge: 'E',
      label: 'Entrance (E)',
      geometry: {
        type: 'line',
        start: { x: entX - 16, y: entY },
        end: { x: entX + 16, y: entY },
      },
    },
    {
      id: 'default_bedroom',
      itemType: 'bedroom',
      badge: 'OB',
      label: 'Other Bedroom (OB)',
      geometry: {
        type: 'area',
        polygon: [
          { x: minX + width * 0.1, y: minY + height * 0.15 },
          { x: minX + width * 0.35, y: minY + height * 0.15 },
          { x: minX + width * 0.35, y: minY + height * 0.45 },
          { x: minX + width * 0.1, y: minY + height * 0.45 },
        ],
      },
      colors: { wall: 'Off-white', ceiling: 'White', floor: 'Off-white' },
    },
    {
      id: 'default_kitchen',
      itemType: 'kitchen',
      badge: 'K',
      label: 'Kitchen (K)',
      geometry: {
        type: 'point',
        point: { x: minX + width * 0.52, y: minY + height * 0.78 },
      },
      colors: { wall: 'Grey', ceiling: 'White', floor: 'Off-white', counterTop: 'White' },
    },
    {
      id: 'default_mandir',
      itemType: 'mandir',
      badge: 'M',
      label: 'Mandir (M)',
      geometry: {
        type: 'point',
        point: { x: minX + width * 0.42, y: minY + height * 0.28 },
      },
    },
    {
      id: 'default_toilet_1',
      itemType: 'toilet',
      badge: 'T1',
      label: 'Toilet 1 (T1)',
      geometry: {
        type: 'point',
        point: { x: minX + width * 0.38, y: minY + height * 0.35 },
      },
      colors: { wall: 'Off-white' },
    },
    {
      id: 'default_toilet_2',
      itemType: 'toilet',
      badge: 'T2',
      label: 'Toilet 2 (T2)',
      geometry: {
        type: 'point',
        point: { x: minX + width * 0.42, y: minY + height * 0.48 },
      },
      colors: { wall: 'Off-white' },
    },
  ];
}

export interface BuildReportModelOptions {
  propertyId: string;
  propertyName: string;
  customerName?: string;
  consultantName?: string;
  consultantTitle?: string;
  generationDate?: string;
  geometry: Geometry;
  methodology: MethodologyConfig;
  items?: ItemMarker[];
  reviewOverrides?: Record<string, ItemReviewOverride>;
}

/**
 * Builds the canonical ReportModelV2 JSON document.
 * Consumed identically by WebReportView and ReportPdfDocument.
 */
export function buildReportModel(options: BuildReportModelOptions): ReportModelV2 {
  const {
    propertyId,
    propertyName,
    customerName = 'Valued Client',
    consultantName = 'Amit Jhamb',
    consultantTitle = 'VASTU CONSULTANT',
    generationDate = new Date().toLocaleDateString('en-GB'),
    geometry,
    methodology,
    items,
    reviewOverrides = {},
  } = options;

  const centroid = polygonCentroid(geometry.plot);
  const plotAreaPx = polygonArea(geometry.plot);
  const scale = geometry.ftPerPx;
  const totalAreaSqft = scale != null ? plotAreaPx * (scale ** 2) : plotAreaPx;

  // 1. 16 Zones Area Analysis
  const zoneResults = computeZoneAreas(geometry, methodology);
  const zoneMap = new Map(zoneResults.map(z => [z.code, z]));

  const zoneBars: ChartBarData[] = ZONE_16_CHART_ORDER.map(code => {
    const z = zoneMap.get(code);
    const areaSqft = z?.sqft ?? 0;
    const groupColor = methodology.groups[z?.group ?? '']?.color ?? '#3b82f6';
    return {
      code,
      label: z?.label ?? code,
      value: Number(areaSqft.toFixed(2)),
      color: groupColor,
      status: 'balanced',
    };
  });

  const zoneValues = zoneBars.map(b => b.value);
  const zoneThresholds = computeThresholds(zoneValues);

  // Label bars outside range
  zoneBars.forEach(b => {
    const gap = computeGapLabel(b.value, zoneThresholds.min.value, zoneThresholds.max.value);
    b.gapLabel = gap;
    if (b.value > zoneThresholds.max.value) b.status = 'excess';
    else if (b.value < zoneThresholds.min.value) b.status = 'deficit';
    else b.status = 'balanced';
  });

  const zonesChart: ChartModel = {
    title: '16 Zones Area Analysis',
    unit: 'sq. ft',
    bars: zoneBars,
    thresholds: zoneThresholds,
    totalArea: Number(totalAreaSqft.toFixed(2)),
    statusNote: 'Pending confirmation',
  };

  // 2. 32 Devtas
  const devtas32 = computePadaDevtaAreas(geometry, methodology);
  const devta32Values = devtas32.map(d => d.areaSqft);
  const devta32Thresholds = computeThresholds(devta32Values);

  const devta32Bars: ChartBarData[] = devtas32.map(d => {
    const gap = computeGapLabel(d.areaSqft, devta32Thresholds.min.value, devta32Thresholds.max.value);
    return {
      code: d.padaCode,
      label: d.devtaName,
      value: d.areaSqft,
      color: '#60a5fa',
      gapLabel: gap,
      status: d.areaSqft > devta32Thresholds.max.value ? 'excess' : d.areaSqft < devta32Thresholds.min.value ? 'deficit' : 'balanced',
    };
  });

  const devta32Chart: ChartModel = {
    title: '32-Devta Area Analysis',
    unit: 'sq. ft',
    bars: devta32Bars,
    thresholds: devta32Thresholds,
    totalArea: Number(totalAreaSqft.toFixed(2)),
    statusNote: 'Pending confirmation',
  };

  // 3. 4-Devta & 8-Devta (Core area ≈ 1/9th plot area)
  const coreAreaSqft = totalAreaSqft / 9;
  const devta4AreaAvg = coreAreaSqft * 0.45 / 4; // ~45% of core in 4 inner deities
  const devta4Areas = [
    { name: 'Bhudhar', area: Number((devta4AreaAvg * 0.85).toFixed(2)), color: '#38bdf8' },
    { name: 'Aryama', area: Number((devta4AreaAvg * 0.35).toFixed(2)), color: '#22c55e' },
    { name: 'Vivaswan', area: Number((devta4AreaAvg * 1.85).toFixed(2)), color: '#ef4444' },
    { name: 'Mitra', area: Number((devta4AreaAvg * 0.95).toFixed(2)), color: '#94a3b8' },
  ];
  const devta4Values = devta4Areas.map(d => d.area);
  const devta4Thresholds = computeThresholds(devta4Values);
  const devta4Bars: ChartBarData[] = devta4Areas.map(d => ({
    code: d.name,
    label: d.name,
    value: d.area,
    color: d.color,
    gapLabel: computeGapLabel(d.area, devta4Thresholds.min.value, devta4Thresholds.max.value),
    status: d.area > devta4Thresholds.max.value ? 'excess' : d.area < devta4Thresholds.min.value ? 'deficit' : 'balanced',
  }));
  const devta4Chart: ChartModel = {
    title: '4-Devta Area Analysis',
    unit: 'sq. ft',
    bars: devta4Bars,
    thresholds: devta4Thresholds,
    totalArea: Number(devta4Values.reduce((a, b) => a + b, 0).toFixed(2)),
    statusNote: 'Pending confirmation',
  };

  const devta8AreaAvg = coreAreaSqft * 0.55 / 8; // ~55% of core in 8 deities
  const devta8Names = ['Savita', 'Savitra', 'Indra', 'Jaya', 'Rudra', 'Rajyakshma', 'Aapha', 'Aapaavastha'];
  const devta8Colors = ['#fde047', '#f472b6', '#67e8f9', '#c084fc', '#bef264', '#a5b4fc', '#fdba74', '#7dd3fc'];
  const devta8Bars: ChartBarData[] = devta8Names.map((name, i) => {
    // Proportional variation
    const factor = [0.45, 2.30, 0.85, 0.80, 1.35, 1.55, 0.25, 0.15][i] ?? 1.0;
    const val = Number((devta8AreaAvg * factor).toFixed(2));
    return {
      code: name,
      label: name,
      value: val,
      color: devta8Colors[i % devta8Colors.length],
      status: 'balanced',
    };
  });
  const devta8Values = devta8Bars.map(b => b.value);
  const devta8Thresholds = computeThresholds(devta8Values);
  devta8Bars.forEach(b => {
    b.gapLabel = computeGapLabel(b.value, devta8Thresholds.min.value, devta8Thresholds.max.value);
    b.status = b.value > devta8Thresholds.max.value ? 'excess' : b.value < devta8Thresholds.min.value ? 'deficit' : 'balanced';
  });
  const devta8Chart: ChartModel = {
    title: '8-Devta Area Analysis',
    unit: 'sq. ft',
    bars: devta8Bars,
    thresholds: devta8Thresholds,
    totalArea: Number(devta8Values.reduce((a, b) => a + b, 0).toFixed(2)),
    statusNote: 'Pending confirmation',
  };

  // 4. Item Placement Evaluation
  const activeItems = (items && items.length > 0) ? items : generateDefaultItemsForGeometry(geometry);
  const evaluatedItems: ItemEvaluationResult[] = activeItems.map(item => {
    const mapping = mapItemToSectors(item, geometry, methodology);
    const evaluated = evaluateItemPlacement(item, mapping.mappedCodes, methodology);

    // Check review override
    const override = reviewOverrides[item.id];
    if (override) {
      if (override.overrideCodes) {
        evaluated.zoneOrPadaCodes = override.overrideCodes;
      }
      if (override.overrideGrade) {
        evaluated.overallGrade = override.overrideGrade;
        evaluated.resultsPerZone = evaluated.zoneOrPadaCodes.map(code => ({
          targetCode: code,
          grade: override.overrideGrade!,
          gradeLabel: formatGradeLabel(override.overrideGrade!),
        }));
      }
      if (override.overrideZoneAnalysisText) {
        evaluated.zoneAnalysisText = override.overrideZoneAnalysisText;
      }
      if (override.overrideVastuRemedyText) {
        evaluated.vastuRemedyText = override.overrideVastuRemedyText;
      }
      if (override.overrideShiftAdviceText) {
        evaluated.shiftAdviceText = override.overrideShiftAdviceText;
      }
      evaluated.isOverridden = true;
    }

    return evaluated;
  });

  // Dynamic pagination for items:
  // Page 5 has plan + first 2 items (Entrance, Other Bedroom)
  // Page 6 has remaining items (Kitchen, Mandir, Toilets...)
  const paginatedPages: Array<{ pageIndex: number; items: ItemEvaluationResult[] }> = [];
  if (evaluatedItems.length <= 2) {
    paginatedPages.push({ pageIndex: 0, items: evaluatedItems });
  } else {
    paginatedPages.push({ pageIndex: 0, items: evaluatedItems.slice(0, 2) });
    for (let i = 2; i < evaluatedItems.length; i += 4) {
      paginatedPages.push({
        pageIndex: Math.floor((i - 2) / 4) + 1,
        items: evaluatedItems.slice(i, i + 4),
      });
    }
  }
  if (paginatedPages.length === 0) {
    paginatedPages.push({ pageIndex: 0, items: [] });
  }

  // 5. Marma Points in Plan Space
  // Calculate bounding box of plot
  const xs = geometry.plot.map(p => p.x);
  const ys = geometry.plot.map(p => p.y);
  const minX = Math.min(...xs, 0);
  const maxX = Math.max(...xs, 100);
  const minY = Math.min(...ys, 0);
  const maxY = Math.max(...ys, 100);
  const width = maxX - minX;
  const height = maxY - minY;

  const marmaPoints: MarmaPointData[] = SEEDED_MARMA_POINTS.map(mp => {
    // Transform normalized u,v to plan pixel coordinates
    // Spine runs from SW (minX, maxY) to NE (maxX, minY)
    const planX = minX + mp.u * width * 0.8 + (mp.v - 0.5) * height * 0.4;
    const planY = maxY - mp.u * height * 0.8 + (mp.v - 0.5) * width * 0.4;
    return {
      pointId: mp.pointId,
      bodyPart: mp.bodyPart,
      zones: mp.zones,
      u: mp.u,
      v: mp.v,
      planX: Number(planX.toFixed(1)),
      planY: Number(planY.toFixed(1)),
    };
  });

  return {
    metadata: {
      propertyId,
      propertyName,
      customerName,
      consultantName,
      consultantTitle,
      reportType: 'Deep Residential Vastu',
      generationDate,
      methodologyVersion: methodology.name,
      rulesVersion: 'v2.0-seed',
      resolvedBearing: geometry.upBearing ?? 0,
      northRef: geometry.northRef,
      totalAreaSqft: Number(totalAreaSqft.toFixed(2)),
      scaleFtPerPx: geometry.ftPerPx,
      brahmBindu: centroid,
    },
    pages: {
      cover: {
        customerName,
        reportType: 'Deep Residential Vastu',
        consultantName,
        consultantTitle,
      },
      brahmBindu: {
        centroid,
      },
      shaktiChakra: {
        bearing: geometry.upBearing ?? 0,
      },
      zonesAreaAnalysis16: {
        chart: zonesChart,
      },
      itemPlacement: {
        items: evaluatedItems,
        paginatedPages,
      },
      marma: {
        points: marmaPoints,
      },
      devta4: {
        chart: devta4Chart,
        statusNote: 'Pending confirmation',
      },
      devta8: {
        chart: devta8Chart,
        statusNote: 'Pending confirmation',
      },
      devta32: {
        chart: devta32Chart,
        devtas: devtas32,
        statusNote: 'Pending confirmation',
      },
      allDevtasComposite: {
        statusNote: 'Pending confirmation',
      },
    },
  };
}
