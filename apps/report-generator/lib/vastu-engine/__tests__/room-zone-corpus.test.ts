import { describe, expect, it } from 'vitest';
import {
  autoFillAllStandardRemedies,
  buildInitialReviewState,
  getQuickChipsForFinding,
  STANDARD_ROOM_REMEDIES,
  type FindingReviewItem,
  analyzeGeometry,
  evaluateRoomPlacements,
  exportPlacementRulesCsv,
  getDefaultKnowledgeBase,
  getDefaultMethodology,
  getDefaultRoomZoneCorpus,
  importPlacementRulesCsv,
  mergePlacementRules,
  parseRoomZoneCorpus,
  placementRulesFromCorpus,
  resolveRoomTypeKey,
  ZONE_CODES,
  type Geometry,
  type Point,
} from '../index';

const corpus = getDefaultRoomZoneCorpus();

describe('MahaVastu Ch. 6 room-zone corpus', () => {
  it('covers all 16 zones for each of the 12 room types, each with a page in the chapter', () => {
    expect(corpus.roomTypes.map(r => r.key)).toEqual([
      'bedroom', 'drawing_room', 'dining', 'toilet', 'family_lounge', 'store',
      'servant_room', 'guest_room', 'bar', 'puja', 'kitchen', 'staircase',
    ]);
    for (const rt of corpus.roomTypes) {
      expect(Object.keys(rt.zones).sort()).toEqual([...ZONE_CODES].sort());
      for (const e of Object.values(rt.zones)) {
        expect(e.page).toBeGreaterThanOrEqual(85);
        expect(e.page).toBeLessThanOrEqual(112);
        expect(e.effect.length).toBeGreaterThan(10);
      }
    }
  });

  it('rejects a corpus with a missing zone', () => {
    const broken = structuredClone(corpus) as { roomTypes: { zones: Record<string, unknown> }[] };
    delete broken.roomTypes[0].zones.NE;
    expect(() => parseRoomZoneCorpus(broken)).toThrow(/zone NE missing/);
  });

  it('matches the manual on the toilet table (p. 91-92): only SSW, ESE and WNW are favourable', () => {
    const toilet = corpus.roomTypes.find(r => r.key === 'toilet')!;
    const ok = ZONE_CODES.filter(z => toilet.zones[z].verdict !== 'avoid');
    expect(ok.sort()).toEqual(['ESE', 'SSW', 'WNW']);
    expect(toilet.zones.NE.verdict).toBe('avoid');
    expect(toilet.zones.NE.page).toBe(91);
    expect(toilet.zones.SSW.page).toBe(92);
  });

  it('records the staircase rotation per zone (p. 110-111)', () => {
    const stairs = corpus.roomTypes.find(r => r.key === 'staircase')!;
    expect(stairs.zones.NE.rotation).toBe('anti-clockwise');
    expect(stairs.zones.SSW.rotation).toBe('clockwise');
    expect(stairs.zones.NNW.rotation).toBe('anti-clockwise');
    expect(ZONE_CODES.every(z => stairs.zones[z].rotation)).toBe(true);
  });

  it('resolves editor types, aliases and labels to one room type', () => {
    expect(resolveRoomTypeKey(corpus, 'mandir')).toBe('puja');
    expect(resolveRoomTypeKey(corpus, 'living')).toBe('drawing_room');
    expect(resolveRoomTypeKey(corpus, 'stairs')).toBe('staircase');
    expect(resolveRoomTypeKey(corpus, 'Toilet / Bath')).toBe('toilet');
    expect(resolveRoomTypeKey(corpus, 'other', 'Store')).toBe('store');
    expect(resolveRoomTypeKey(corpus, 'other', 'Guest Bedroom 2')).toBe('guest_room');
    expect(resolveRoomTypeKey(corpus, 'other', 'Master Bedroom 2')).toBe('bedroom');
    expect(resolveRoomTypeKey(corpus, 'other', 'Balcony')).toBeNull();
  });

  it('turns the corpus into cited rules whose avoid verdicts recommend the ideal zones', () => {
    const rules = placementRulesFromCorpus(corpus);
    expect(rules).toHaveLength(12 * 16);
    const kitchenNE = rules.find(r => r.roomType === 'kitchen' && r.zone === 'NE')!;
    expect(kitchenNE.verdict).toBe('avoid');
    expect(kitchenNE.recommendedZones).toEqual(['SSE', 'S', 'W']);
    expect(kitchenNE.source).toEqual({ file: 'Ch 6.1.pdf', page: 106 });
    const stairsS = rules.find(r => r.roomType === 'staircase' && r.zone === 'S')!;
    expect(stairsS.source).toEqual({ file: 'Ch 6.2.pdf', page: 110 });
  });

  it('lets consultant rules override the manual for the same room type and zone', () => {
    const merged = mergePlacementRules(corpus, [
      { roomType: 'mandir', zone: 'NW', verdict: 'avoid', reason: 'consultant', recommendedZones: ['NE'] },
    ]);
    const pujaNW = merged.filter(r => ['mandir', 'puja'].includes(r.roomType) && r.zone === 'NW');
    expect(pujaNW).toHaveLength(1);
    expect(pujaNW[0].reason).toBe('consultant');
    expect(merged).toHaveLength(12 * 16);
  });

  it('the default knowledge base keeps the consultant seed rules and adds the manual', () => {
    const kb = getDefaultKnowledgeBase();
    expect(kb.placementRules.find(r => r.roomType === 'mandir' && r.zone === 'NW')?.reason).toContain('Instability');
    expect(kb.placementRules.find(r => r.roomType === 'toilet' && r.zone === 'NE')?.source?.page).toBe(91);
  });

  it('round-trips the cited rules through CSV', () => {
    const rules = placementRulesFromCorpus(corpus);
    expect(importPlacementRulesCsv(exportPlacementRulesCsv(rules))).toEqual(rules);
  });
});

describe('room findings from the manual', () => {
  const m = getDefaultMethodology();
  const kb = getDefaultKnowledgeBase();
  const rect = (x0: number, y0: number, x1: number, y1: number): Point[] => [
    { x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 },
  ];
  // 30 x 50 ft, North up, centre (15, 25). NE corner = top right.
  const plan = (rooms: Geometry['rooms']): Geometry => ({
    plot: rect(0, 0, 30, 50),
    centre: { x: 15, y: 25 },
    centreMode: 'plot_centroid',
    upBearing: 0,
    northRef: 'true',
    declination: null,
    entrances: [],
    ftPerPx: 1,
    rooms,
  });

  it('flags a toilet in the NE with the manual effect, page and relocation remedy', () => {
    const [toilet] = evaluateRoomPlacements(
      plan([{ id: 't', label: 'Toilet', type: 'toilet', polygon: rect(20, 13, 27, 19) }]),
      m,
      kb
    );
    expect(toilet.dominantZone).toBe('NE');
    expect(toilet.verdict).toBe('avoid');
    expect(toilet.ruleRoomType).toBe('toilet');
    expect(toilet.reason).toContain('memory loss');
    expect(toilet.sourceLabel).toBe('Ch 6.1, p. 91');
    expect(toilet.recommendedZones).toEqual(['ESE', 'SSW', 'WNW']);
    expect(toilet.remedies[0].short).toBe('Shift the Toilet to ESE / SSW / WNW.');
    expect(toilet.remedies[0].detail).toContain('MahaVastu (Ch 6.1, p. 91)');
  });

  it('matches a room by its label when the type is "other", and carries the citation into the review', () => {
    const g = plan([{ id: 's', label: 'Store', type: 'other', polygon: rect(20, 13, 27, 19) }]);
    const analysis = analyzeGeometry(g, m, kb);
    const store = analysis.roomPlacements!.find(r => r.roomId === 's')!;
    expect(store.ruleRoomType).toBe('store');
    expect(store.verdict).toBe('avoid');
    const finding = buildInitialReviewState(analysis).findings.room_s;
    expect(finding.reason).toContain('blocks the mind');
    expect(finding.sourceLabel).toBe('Ch 6.1, p. 96');
    expect(finding.shortText).not.toContain('PLACEHOLDER');
  });

  it('tells which way stairs should turn in their zone', () => {
    const g = plan([{ id: 'st', label: 'Staircase', type: 'stairs', polygon: rect(20, 13, 27, 19) }]);
    const finding = buildInitialReviewState(analyzeGeometry(g, m, kb)).findings.room_st;
    expect(finding.rotation).toBe('anti-clockwise');
    expect(finding.summary).toContain('stairs here should turn anti-clockwise');
  });
});

describe('zone areas with open-to-sky holes', () => {
  const m = getDefaultMethodology();
  const square: Point[] = [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 40 }, { x: 0, y: 40 }];
  const base: Geometry = {
    plot: square,
    centre: { x: 20, y: 20 },
    centreMode: 'plot_centroid',
    upBearing: 0,
    northRef: 'true',
    declination: null,
    entrances: [],
    ftPerPx: 1,
  };

  it('excludes a courtyard from the total and from the zone it lies in', () => {
    const plain = analyzeGeometry(base, m);
    // 10 x 10 courtyard in the North-East corner.
    const withHole = analyzeGeometry({ ...base, holes: [[{ x: 30, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 10 }, { x: 30, y: 10 }]] }, m);
    expect(plain.totalAreaSqft).toBeCloseTo(1600, 6);
    expect(withHole.totalAreaSqft).toBeCloseTo(1500, 6);
    const sum = withHole.zones.reduce((a, z) => a + z.areaPx, 0);
    expect(sum).toBeCloseTo(1500, 3);
    const ne = (r: typeof plain) => r.zones.find(z => z.code === 'NE')!.areaPx;
    expect(ne(plain) - ne(withHole)).toBeGreaterThan(50);
    const sw = (r: typeof plain) => r.zones.find(z => z.code === 'SW')!.areaPx;
    expect(sw(withHole)).toBeCloseTo(sw(plain), 6);
  });

  it('only subtracts the part of a hole that lies inside the plot', () => {
    const r = analyzeGeometry({ ...base, holes: [[{ x: 35, y: 35 }, { x: 45, y: 35 }, { x: 45, y: 45 }, { x: 35, y: 45 }]] }, m);
    expect(r.totalAreaSqft).toBeCloseTo(1600 - 25, 6);
  });
});

describe('quick remedy chips for room findings', () => {
  const finding = (roomType: string, zone: string, over: Partial<FindingReviewItem> = {}): FindingReviewItem => ({
    id: `room_${roomType}`,
    type: 'room',
    targetCode: roomType,
    targetLabel: roomType,
    roomName: roomType,
    roomType,
    dominantZone: zone,
    status: 'Wrong placement',
    verdict: 'avoid',
    summary: `${roomType} in ${zone} (80%)`,
    shortText: '',
    detailText: '',
    included: true,
    consultantNotes: '',
    ...over,
  });
  const generic = '⚡ Non-Invasive Energy Rectification';

  it('every room type in every one of the 16 zones gets reference chips, none generic', () => {
    for (const rt of corpus.roomTypes) {
      for (const zone of ZONE_CODES) {
        const chips = getQuickChipsForFinding(finding(rt.key, zone));
        expect(chips.length, `${rt.key} ${zone}`).toBeGreaterThan(0);
        expect(chips.some(c => c.label === generic), `${rt.key} ${zone}`).toBe(false);
        expect(chips.some(c => c.detail.includes('MahaVastu')), `${rt.key} ${zone}`).toBe(true);
      }
    }
  });

  it('offers one shift chip per favoured zone, never the zone the room is already in', () => {
    const chips = getQuickChipsForFinding(finding('kitchen', 'NE'));
    expect(chips.map(c => c.label).filter(l => l.startsWith('🧭'))).toEqual(['🧭 Shift to SSE', '🧭 Shift to S', '🧭 Shift to W']);
    const inSSE = getQuickChipsForFinding(finding('kitchen', 'SSE', { verdict: 'ideal' }));
    expect(inSSE.map(c => c.label)).not.toContain('🧭 Shift to SSE');
  });

  it('matches the exact zone: a kitchen in SSW does not get the SW treatment, a toilet in ENE not the NE one', () => {
    const sw = STANDARD_ROOM_REMEDIES.kitchen.SW.chips.map(c => c.label);
    expect(getQuickChipsForFinding(finding('kitchen', 'SSW')).map(c => c.label)).not.toEqual(expect.arrayContaining(sw));
    expect(getQuickChipsForFinding(finding('kitchen', 'SW')).map(c => c.label)).toEqual(expect.arrayContaining(sw));
    const ne = STANDARD_ROOM_REMEDIES.toilet.NE.chips.map(c => c.label);
    expect(getQuickChipsForFinding(finding('toilet', 'ENE')).map(c => c.label)).not.toEqual(expect.arrayContaining(ne));
  });

  it('staircases get the rotation for their zone first', () => {
    const [first] = getQuickChipsForFinding(finding('stairs', 'SSW', { verdict: 'acceptable' }));
    expect(first.label).toBe('↻ Stairs clockwise in SSW');
    expect(first.detail).toContain('Ch 6.2, p. 110');
  });

  it('auto-fill uses the exact zone and falls back to the manual, not to another zone', () => {
    const state = {
      findings: {
        a: finding('kitchen', 'WSW', { id: 'a', shortText: 'PLACEHOLDER', detailText: 'PLACEHOLDER' }),
        b: finding('kitchen', 'SW', { id: 'b', shortText: 'PLACEHOLDER', detailText: 'PLACEHOLDER' }),
      },
    };
    const { updatedState } = autoFillAllStandardRemedies(state);
    expect(updatedState.findings.a.shortText).toBe('Shift the kitchen to the SSE zone.');
    expect(updatedState.findings.b.shortText).toBe(STANDARD_ROOM_REMEDIES.kitchen.SW.short);
  });
});
