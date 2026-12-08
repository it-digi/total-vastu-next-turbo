import { describe, expect, it } from 'vitest';
import { getDefaultMethodology } from '../index';
import type { Geometry } from '../types';
import type { ItemMarker } from '../report-v2.types';
import { computePadaDevtaAreas, DEVTA_32_CHART_ORDER, PADA_TO_DEVTA } from '../padas-devtas';
import { computeThresholds, computeGapLabel } from '../thresholds';
import { mapItemToSectors } from '../item-mapping';
import { evaluateItemPlacement, evaluateSurfaceColors } from '../rules-engine';
import { buildReportModel, ZONE_16_CHART_ORDER } from '../report-v2';

describe('Report v2 Engine (Phase B)', () => {
  const methodology = getDefaultMethodology();

  // Standard 30x50 ft test plan (origin at 0,0, upBearing = 0, centroid = 15, 25)
  const testPlan30x50Geometry: Geometry = {
    plot: [
      { x: 0, y: 0 },
      { x: 30, y: 0 },
      { x: 30, y: 50 },
      { x: 0, y: 50 },
    ],
    centre: { x: 15, y: 25 },
    centreMode: 'plot_centroid',
    ftPerPx: 1.0,
    upBearing: 0,
    northRef: 'true',
  };

  describe('32-Devta Pada Areas Engine', () => {
    it('computes 32 Devta areas that sum exactly to the total plot area', () => {
      const devtas = computePadaDevtaAreas(testPlan30x50Geometry, methodology);

      expect(devtas).toHaveLength(32);
      expect(devtas.map(d => d.padaCode)).toEqual(DEVTA_32_CHART_ORDER);

      // Verify Pada to Devta mapping
      expect(devtas[0].devtaName).toBe('Shikhi');
      expect(devtas[0].padaCode).toBe('E1');
      expect(devtas[8].devtaName).toBe('Anil');
      expect(devtas[8].padaCode).toBe('S1');
      expect(devtas[16].devtaName).toBe('Pitr');
      expect(devtas[16].padaCode).toBe('W1');
      expect(devtas[24].devtaName).toBe('Roga');
      expect(devtas[24].padaCode).toBe('N1');

      // Total area check: 30 * 50 = 1500 sq ft
      const totalDevtaSqft = devtas.reduce((sum, d) => sum + d.areaSqft, 0);
      expect(Math.abs(totalDevtaSqft - 1500)).toBeLessThan(1.0);
    });

    it('returns 32 Devtas for Golden Plot (37.5 x 67.5 ft) summing to 2531.25 sq ft', () => {
      const goldenGeometry: Geometry = {
        plot: [
          { x: -18.75, y: -33.75 },
          { x: 18.75, y: -33.75 },
          { x: 18.75, y: 33.75 },
          { x: -18.75, y: 33.75 },
        ],
        centre: { x: 0, y: 0 },
        centreMode: 'plot_centroid',
        ftPerPx: 1.0,
        upBearing: 270,
        northRef: 'true',
      };

      const devtas = computePadaDevtaAreas(goldenGeometry, methodology);
      const totalSqft = devtas.reduce((sum, d) => sum + d.areaSqft, 0);
      expect(Math.abs(totalSqft - 2531.25)).toBeLessThan(1.0);
    });
  });

  describe('Pluggable Threshold & Gap Label Engine', () => {
    it('computes default multiplier thresholds (0.59x / 1.59x) tagged with Pending confirmation', () => {
      const sample16Values = [
        98.18, 18.69, 8.19, 7.94, 12.55, 45.0, 81.30, 48.0,
        83.83, 49.0, 40.0, 20.10, 17.24, 23.82, 78.58, 66.0,
      ];

      const res = computeThresholds(sample16Values);
      expect(res.statusNote).toBe('Pending confirmation');
      expect(res.min.multiplier).toBe(0.59);
      expect(res.max.multiplier).toBe(1.59);

      const avg = sample16Values.reduce((a, b) => a + b, 0) / 16;
      expect(res.avg.value).toBeCloseTo(avg, 1);
      expect(res.min.value).toBeCloseTo(avg * 0.59, 1);
      expect(res.max.value).toBeCloseTo(avg * 1.59, 1);
    });

    it('correctly labels gaps: + for bars above max, - for bars below min, undefined within band', () => {
      const min = 26.48;
      const max = 71.60;

      // Above max
      expect(computeGapLabel(98.18, min, max)).toBe('+26.58');
      expect(computeGapLabel(81.30, min, max)).toBe('+9.70');

      // Below min
      expect(computeGapLabel(18.69, min, max)).toBe('-7.79');
      expect(computeGapLabel(8.19, min, max)).toBe('-18.29');

      // Within band
      expect(computeGapLabel(45.02, min, max)).toBeUndefined();
      expect(computeGapLabel(30.00, min, max)).toBeUndefined();
      expect(computeGapLabel(70.00, min, max)).toBeUndefined();
    });
  });

  describe('Item Mapping on 30x50 Test Plan', () => {
    it('maps an entrance line on the North boundary to North entrance padas', () => {
      // North boundary is y = 0, x from 18 to 24 (door width = 6 ft)
      // Centroid = (15, 25), upBearing = 0 (North is up)
      // x: 18-24, y: 0 has angle bearing: atan2(dx, -dy) = atan2(3..9, 25) ≈ 7° to 20° -> N5, N6
      const entranceLineItem: ItemMarker = {
        id: 'item-ent',
        itemType: 'entrance',
        badge: 'E',
        label: 'Main Entrance Door',
        geometry: {
          type: 'line',
          start: { x: 18, y: 0 },
          end: { x: 24, y: 0 },
        },
      };

      const mapping = mapItemToSectors(entranceLineItem, testPlan30x50Geometry, methodology);
      expect(mapping.targetType).toBe('pada');
      expect(mapping.mappedCodes.length).toBeGreaterThan(0);
      // Entrance padas should be in North sector (N4, N5, or N6)
      expect(mapping.mappedCodes.some(c => c.startsWith('N'))).toBe(true);
    });

    it('maps point fixtures (Mandir, Kitchen burner, Toilet) to correct 16 zones', () => {
      // Centroid is at (15, 25)
      // Mandir at (24, 15): dx = +9 (East), dy = -10 (North) -> Bearing is North-East (~42°)
      const mandirItem: ItemMarker = {
        id: 'item-m',
        itemType: 'mandir',
        badge: 'M',
        label: 'Mandir Altar',
        geometry: {
          type: 'point',
          point: { x: 24, y: 15 },
        },
      };

      const mandirMapping = mapItemToSectors(mandirItem, testPlan30x50Geometry, methodology);
      expect(mandirMapping.targetType).toBe('zone');
      expect(mandirMapping.mappedCodes).toEqual(['NE']);

      // Kitchen burner at (25, 40): dx = +10 (East), dy = +15 (South) -> Bearing is South-East (~146°)
      const kitchenItem: ItemMarker = {
        id: 'item-k',
        itemType: 'kitchen',
        badge: 'K',
        label: 'Kitchen Burner',
        geometry: {
          type: 'point',
          point: { x: 25, y: 40 },
        },
      };

      const kitchenMapping = mapItemToSectors(kitchenItem, testPlan30x50Geometry, methodology);
      expect(kitchenMapping.mappedCodes).toEqual(['SSE']);

      // Toilet seat at (5, 45): dx = -10 (West), dy = +20 (South) -> Bearing is South-West (~206°)
      const toiletItem: ItemMarker = {
        id: 'item-t1',
        itemType: 'toilet',
        badge: 'T1',
        label: 'Toilet Seat',
        geometry: {
          type: 'point',
          point: { x: 5, y: 45 },
        },
      };

      const toiletMapping = mapItemToSectors(toiletItem, testPlan30x50Geometry, methodology);
      expect(toiletMapping.mappedCodes).toEqual(['SSW']);
    });

    it('maps area room polygons to 16 zones based on >= 10% area share', () => {
      // Room in South-East quadrant (x: 14 to 27, y: 35 to 47)
      const kitchenAreaItem: ItemMarker = {
        id: 'item-kitchen-room',
        itemType: 'kitchen',
        badge: 'K-Room',
        label: 'Kitchen Room Area',
        geometry: {
          type: 'area',
          polygon: [
            { x: 14, y: 35 },
            { x: 27, y: 35 },
            { x: 27, y: 47 },
            { x: 14, y: 47 },
          ],
        },
      };

      const areaMapping = mapItemToSectors(kitchenAreaItem, testPlan30x50Geometry, methodology);
      expect(areaMapping.targetType).toBe('zone');
      expect(areaMapping.mappedCodes.length).toBeGreaterThan(0);
      // All mapped zones should be in South / South-East quadrant
      expect(areaMapping.mappedCodes.every(z => ['S', 'SSE', 'SE'].includes(z))).toBe(true);
    });
  });

  describe('Rule Engine & Colour Analysis', () => {
    it('evaluates toilet in NW as bad with non-invasive White tape / Iron strip remedy', () => {
      const toiletItem: ItemMarker = {
        id: 't-nw',
        itemType: 'toilet',
        badge: 'T1',
        label: 'Toilet 1',
        geometry: { type: 'point', point: { x: 5, y: 10 } },
        colors: { wall: 'Off-white', floor: 'Off-white' },
      };

      const res = evaluateItemPlacement(toiletItem, ['NW'], methodology);
      expect(res.overallGrade).toBe('bad');
      expect(res.treatable).toBe(true);
      expect(res.resultsPerZone[0].gradeLabel).toBe('X Bad');
      expect(res.vastuRemedyText).toContain('White');
      expect(res.vastuRemedyText).toContain('Iron');

      // Surface color check
      expect(res.colorAnalysis).toHaveLength(2);
      expect(res.colorAnalysis[0].status).toBe('ok');
    });

    it('flags white ceiling with balance_check and recommends off-white', () => {
      const roomItem: ItemMarker = {
        id: 'ob-1',
        itemType: 'bedroom',
        badge: 'OB1',
        label: 'Master Bedroom',
        geometry: { type: 'point', point: { x: 15, y: 5 } },
        colors: { ceiling: 'White', wall: 'Off-white' },
      };

      const colorRes = evaluateSurfaceColors(roomItem, ['N', 'NNW']);
      expect(colorRes).toHaveLength(2);

      const ceilingEval = colorRes.find(c => c.surface === 'ceiling');
      expect(ceilingEval?.status).toBe('balance_check');
      expect(ceilingEval?.suggestion).toBe('Off-white');

      const wallEval = colorRes.find(c => c.surface === 'wall');
      expect(wallEval?.status).toBe('ok');
    });
  });

  describe('Canonical buildReportModel Builder', () => {
    it('compiles full ReportModelV2 JSON with all pages, charts, items, and review overrides', () => {
      const items: ItemMarker[] = [
        {
          id: 'item-e',
          itemType: 'entrance',
          badge: 'E',
          label: 'Entrance',
          geometry: { type: 'point', point: { x: 21, y: 0 } },
        },
        {
          id: 'item-m',
          itemType: 'mandir',
          badge: 'M',
          label: 'Pooja Room',
          geometry: { type: 'point', point: { x: 24, y: 15 } },
        },
        {
          id: 'item-t',
          itemType: 'toilet',
          badge: 'T1',
          label: 'Toilet 1',
          geometry: { type: 'point', point: { x: 5, y: 45 } },
          colors: { wall: 'Off-white' },
        },
      ];

      const reviewOverrides = {
        'item-t': {
          itemId: 'item-t',
          overrideVastuRemedyText: 'Consultant custom override: Place brass wire along border.',
        },
      };

      const model = buildReportModel({
        propertyId: 'prop-1',
        propertyName: 'Test Property 30x50',
        customerName: 'Tushar Jhamb',
        consultantName: 'Amit Jhamb',
        geometry: testPlan30x50Geometry,
        methodology,
        items,
        reviewOverrides,
      });

      // Metadata check
      expect(model.metadata.customerName).toBe('Tushar Jhamb');
      expect(model.metadata.reportType).toBe('Deep Residential Vastu');
      expect(model.metadata.totalAreaSqft).toBe(1500);

      // Brahm Bindu check
      expect(model.pages.brahmBindu.centroid).toEqual({ x: 15, y: 25 });

      // 16 Zones chart check
      expect(model.pages.zonesAreaAnalysis16.chart.bars).toHaveLength(16);
      expect(model.pages.zonesAreaAnalysis16.chart.bars[0].code).toBe('NNW');

      // 32 Devtas check
      expect(model.pages.devta32.devtas).toHaveLength(32);
      expect(model.pages.devta32.devtas[0].devtaName).toBe('Shikhi');

      // Item placement & review override check
      const toiletResult = model.pages.itemPlacement.items.find(it => it.itemId === 'item-t');
      expect(toiletResult?.isOverridden).toBe(true);
      expect(toiletResult?.vastuRemedyText).toBe('Consultant custom override: Place brass wire along border.');

      // Marma points check
      expect(model.pages.marma.points).toHaveLength(27);
      expect(model.pages.marma.points[0].bodyPart).toBe('Head Top (Sir)');
    });

    it('never invents items when none were marked, even with rooms drawn', () => {
      const model = buildReportModel({ propertyId: 'p', propertyName: 'Plan', geometry: testPlan30x50Geometry, methodology });

      expect(model.pages.itemPlacement.items).toEqual([]);
    });

    it('lists only included, written remedies and never prints placeholder text', () => {
      const finding = (id: string, over: object) => ({ id, type: 'zone' as const, targetCode: id, targetLabel: id, status: 'Deficit', summary: '', shortText: 'Add plants', detailText: 'Keep two plants here.', included: true, consultantNotes: '', ...over });
      const placeholder = 'PLACEHOLDER — consultant to supply';
      const model = buildReportModel({
        propertyId: 'p', propertyName: 'Plan', geometry: testPlan30x50Geometry, methodology,
        review: {
          generalNotes: ' Revisit in a month ',
          findings: {
            kept: finding('kept', {}),
            excluded: finding('excluded', { included: false }),
            unwritten: finding('unwritten', { shortText: placeholder, detailText: placeholder }),
            noteOnly: finding('noteOnly', { shortText: placeholder, detailText: placeholder, consultantNotes: 'Move the sink' }),
          },
        },
      });

      expect(model.pages.remedies.entries.map(e => e.id)).toEqual(['kept', 'noteOnly']);
      expect(model.pages.remedies.entries[1]).toMatchObject({ short: '', detail: '', note: 'Move the sink' });
      expect(model.pages.remedies.generalNotes).toBe('Revisit in a month');
    });

    it('successfully renders ReportPdfDocumentV2 into a multi-page PDF blob', async () => {
      const { pdf } = await import('@react-pdf/renderer');
      const { ReportPdfDocumentV2 } = await import('../../../components/report-pdf/ReportPdfDocumentV2');

      const model = buildReportModel({
        propertyId: 'prop-pdf-test',
        propertyName: 'Test Floor Plan 30x50',
        customerName: 'Tushar Jhamb',
        consultantName: 'Amit Jhamb',
        geometry: testPlan30x50Geometry,
        methodology,
      });

      const React = await import('react');
      const doc = React.createElement(ReportPdfDocumentV2, { reportModel: model });
      const asPdf = pdf(doc as any);
      const blob = await asPdf.toBlob();

      expect(blob).toBeDefined();
      expect(blob.size).toBeGreaterThan(5000);
      expect(blob.type).toBe('application/pdf');
    });
  });
});
