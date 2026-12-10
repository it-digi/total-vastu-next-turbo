import { describe, it, expect } from 'vitest';
import { getDefaultMethodology, getDefaultKnowledgeBase, computeZoneAreas, type Geometry, type ItemMarker } from '../index';
import { mapItemToSectors } from '../item-mapping';
import { evaluateItemPlacement, SEEDED_ITEM_RULES } from '../rules-engine';
import { computeRoomMappings } from '../rooms';
import { evaluateZoneRemedies } from '../zone-remedies';
import { parseDimensionString, parseSingleDimensionFeet } from '../../dimensions/parse';

const methodology = getDefaultMethodology();
const geometry: Geometry = {
  plot: [{ x: 0, y: 0 }, { x: 30, y: 0 }, { x: 30, y: 50 }, { x: 0, y: 50 }],
  centre: { x: 15, y: 25 },
  upBearing: 0,
  northRef: 'true',
  ftPerPx: 1,
};
const square = [{ x: 20, y: 2 }, { x: 28, y: 2 }, { x: 28, y: 10 }, { x: 20, y: 10 }];
const item = (itemType: ItemMarker['itemType'], shape: ItemMarker['geometry'] = { type: 'point', point: { x: 25, y: 5 } }): ItemMarker => ({ id: 'i', itemType, badge: 'I', label: itemType, geometry: shape });

describe('item mapping', () => {
  it('maps an area to every zone holding a real share of it', () => {
    const { shares } = mapItemToSectors(item('bedroom', { type: 'area', polygon: square }), geometry, methodology);
    expect(shares.length).toBeGreaterThan(0);
    expect(shares.map((s) => s.sharePct)).toEqual(shares.map((s) => s.sharePct).sort((a, b) => b - a));
  });
  it.each([
    ['there is no orientation', item('bedroom'), { ...geometry, upBearing: null }],
    ['the area has no size', item('bedroom', { type: 'area', polygon: [{ x: 1, y: 1 }, { x: 1, y: 1 }, { x: 1, y: 1 }] }), geometry],
  ])('maps nothing when %s', (_, marker, g) => {
    expect(mapItemToSectors(marker, g, methodology).mappedCodes).toEqual([]);
  });
});

describe('item remedies', () => {
  const bad = Object.values(SEEDED_ITEM_RULES).filter((r) => r.grade === 'bad' || r.grade === 'worst');
  it.each([...new Set(bad.map((r) => r.itemType))])('gives a badly placed %s a remedy', (itemType) => {
    const rule = bad.find((r) => r.itemType === itemType)!;
    const result = evaluateItemPlacement(item(itemType as ItemMarker['itemType']), [rule.targetCode], methodology);
    expect(['bad', 'worst']).toContain(result.overallGrade);
    expect(result.vastuRemedyText).not.toBe('');
    expect(result.vastuRemedyText).not.toContain('no remedia');
  });
  it('asks for no remedy where an unlisted placement is acceptable', () => {
    expect(evaluateItemPlacement(item('kitchen'), ['ZZ'], methodology).vastuRemedyText).toMatch(/no remedial/);
  });
});

describe('zones and rooms', () => {
  it('uses a clearly marked placeholder when the knowledge base has no remedy', () => {
    const zones = computeZoneAreas(geometry, methodology).map((z, i) => ({ ...z, status: i % 2 ? 'excess' : 'deficit' }));
    const result = evaluateZoneRemedies(zones as never, { ...getDefaultKnowledgeBase(), zoneRemedies: [] });
    expect(result).toHaveLength(zones.length);
    expect(result[0]!.summary).toContain('Balancing protocol');
    expect(result[0]!.remedies[0]!.short).toContain('PLACEHOLDER');
  });
  const room = { id: 'r', label: 'Room', type: 'bedroom' as const, polygon: square };
  it('keeps rooms listed before the plan is oriented', () => {
    expect(computeRoomMappings({ ...geometry, rooms: [room], upBearing: null }, methodology)[0]!.zoneShares).toEqual([]);
  });
  it('gives a room with no area zero shares', () => {
    const flat = { ...room, polygon: [{ x: 1, y: 1 }, { x: 1, y: 1 }, { x: 1, y: 1 }] };
    expect(computeRoomMappings({ ...geometry, rooms: [flat] }, methodology)[0]!.zoneShares.every((s) => s.pctOfRoom === 0)).toBe(true);
  });
});

describe('dimension strings', () => {
  it.each([
    [`13'-5 1/2"`, 13 + 5.5 / 12],
    ['13-6', 13.5],
    ['6 inch', 0.5],
    ['17 ft', 17],
    ['', null],
    ['abc', null],
  ])('reads %j', (input, feet) => {
    const result = parseSingleDimensionFeet(input);
    if (feet === null) expect(result).toBeNull();
    else expect(result).toBeCloseTo(feet);
  });
  it('reads width by length, and falls back when one side is unreadable', () => {
    expect(parseDimensionString(`13' by 15'`)).toEqual([13, 15]);
    expect(parseDimensionString('   ')).toBeNull();
    expect(parseDimensionString('12 x abc')).toBe(12);
  });
});
