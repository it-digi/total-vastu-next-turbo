import { describe, expect, it } from 'vitest';
import {
  analyzeGeometry,
  evaluateRoomPlacements,
  evaluateZoneRemedies,
  getDefaultKnowledgeBase,
  getDefaultMethodology,
  type Geometry,
} from '../index';

describe('Room Placement Engine (PRD §13.3, TP §12.2)', () => {
  const m = getDefaultMethodology();
  const kb = getDefaultKnowledgeBase();

  // Standard 30x50 ft floor plan: (0,0) to (30,50), centre at (15,25), upBearing: 0 (True North up)
  // Screen/CAD coordinates: y=0 is North, y=50 is South, x=0 is West, x=30 is East.
  const base30x50: Geometry = {
    plot: [
      { x: 0, y: 0 },
      { x: 30, y: 0 },
      { x: 30, y: 50 },
      { x: 0, y: 50 },
    ],
    centre: { x: 15, y: 25 },
    upBearing: 0,
    northRef: 'true',
    ftPerPx: 1.0,
    rooms: [
      // Kitchen in SE corner: x: 14..27, y: 35..47
      {
        id: 'kitchen_1',
        label: 'Kitchen',
        type: 'kitchen',
        polygon: [
          { x: 14, y: 35 },
          { x: 27, y: 35 },
          { x: 27, y: 47 },
          { x: 14, y: 47 },
        ],
      },
      // Mandir in NE corner: x: 20..27, y: 13..19
      {
        id: 'mandir_1',
        label: 'Puja / Mandir',
        type: 'mandir',
        polygon: [
          { x: 20, y: 13 },
          { x: 27, y: 13 },
          { x: 27, y: 19 },
          { x: 20, y: 19 },
        ],
      },
    ],
  };

  it('evaluates Test_Floor_Plan normal rooms correctly (Kitchen in SE, Mandir in NE)', () => {
    const results = evaluateRoomPlacements(base30x50, m, kb);
    expect(results).toHaveLength(2);

    const kitchen = results.find(r => r.roomId === 'kitchen_1')!;
    expect(kitchen).toBeDefined();
    // Kitchen is in SE/SSE (recommended zones per consultant rules)
    expect(['SE', 'SSE']).toContain(kitchen.dominantZone);
    expect(kitchen.verdict).not.toBe('avoid');
    expect(kitchen.statusLabel).not.toBe('Wrong placement');

    const mandir = results.find(r => r.roomId === 'mandir_1')!;
    expect(mandir).toBeDefined();
    // Mandir is in NE (optimal recommended zone)
    expect(['NE', 'NNE']).toContain(mandir.dominantZone);
    expect(mandir.verdict).not.toBe('avoid');
    expect(mandir.statusLabel).not.toBe('Wrong placement');
  });

  it('flags Mandir in NW as Wrong placement with recommended shift to NE', () => {
    const g: Geometry = {
      ...base30x50,
      rooms: [
        // Mandir in NW sector (around 315°): x: 1..9, y: 14..20
        {
          id: 'mandir_nw',
          label: 'Mandir in NW',
          type: 'mandir',
          polygon: [
            { x: 1, y: 14 },
            { x: 9, y: 14 },
            { x: 9, y: 20 },
            { x: 1, y: 20 },
          ],
        },
      ],
    };

    const results = evaluateRoomPlacements(g, m, kb);
    expect(results).toHaveLength(1);
    const mandir = results[0];

    expect(mandir.dominantZone).toBe('NW');
    expect(mandir.verdict).toBe('avoid');
    expect(mandir.statusLabel).toBe('Wrong placement');
    expect(mandir.recommendedZones).toContain('NE');
    expect(mandir.reason).toContain('Instability in devotion');
    expect(mandir.remedies.length).toBeGreaterThan(0);
    // No authored remedy: relocation advice from the rule instead of a placeholder.
    expect(mandir.remedies[0].short).toBe('Shift the Mandir in NW to NE.');
    expect(mandir.remedies[0].short).not.toContain('PLACEHOLDER');
  });

  it('flags Kitchen in NE as Wrong placement with recommended shift to SE/SSE', () => {
    const g: Geometry = {
      ...base30x50,
      rooms: [
        // Kitchen in NE corner: x: 20..27, y: 13..19 (North-East)
        {
          id: 'kitchen_ne',
          label: 'Kitchen in NE',
          type: 'kitchen',
          polygon: [
            { x: 20, y: 13 },
            { x: 27, y: 13 },
            { x: 27, y: 19 },
            { x: 20, y: 19 },
          ],
        },
      ],
    };

    const results = evaluateRoomPlacements(g, m, kb);
    expect(results).toHaveLength(1);
    const kitchen = results[0];

    expect(kitchen.dominantZone).toBe('NE');
    expect(kitchen.verdict).toBe('avoid');
    expect(kitchen.statusLabel).toBe('Wrong placement');
    expect(kitchen.recommendedZones).toEqual(['SE', 'SSE']);
    expect(kitchen.reason).toContain('Fire element in water zone');
  });

  it('marks Stairs in SW as Acceptable per consultant rule', () => {
    const g: Geometry = {
      ...base30x50,
      rooms: [
        // Stairs in SW sector (around 225°): x: 1..9, y: 30..36
        {
          id: 'stairs_sw',
          label: 'Staircase in SW',
          type: 'stairs',
          polygon: [
            { x: 1, y: 30 },
            { x: 9, y: 30 },
            { x: 9, y: 36 },
            { x: 1, y: 36 },
          ],
        },
      ],
    };

    const results = evaluateRoomPlacements(g, m, kb);
    expect(results).toHaveLength(1);
    const stairs = results[0];

    expect(stairs.dominantZone).toBe('SW');
    expect(stairs.verdict).toBe('acceptable');
    expect(stairs.statusLabel).toBe('Acceptable');
    expect(stairs.reason).toContain('Heavy structural loading');
  });

  it('flags Bedroom in ESE as Wrong placement (anxiety zone)', () => {
    const g: Geometry = {
      ...base30x50,
      rooms: [
        // Bedroom along East side towards South-East (ESE)
        {
          id: 'bedroom_ese',
          label: 'Master Bedroom',
          type: 'bedroom',
          polygon: [
            { x: 20, y: 24 },
            { x: 29, y: 24 },
            { x: 29, y: 32 },
            { x: 20, y: 32 },
          ],
        },
      ],
    };

    const results = evaluateRoomPlacements(g, m, kb);
    expect(results).toHaveLength(1);
    const bedroom = results[0];

    expect(bedroom.dominantZone).toBe('ESE');
    expect(bedroom.verdict).toBe('avoid');
    expect(bedroom.statusLabel).toBe('Wrong placement');
    expect(bedroom.reason).toContain('anxiety zone');
    expect(bedroom.recommendedZones).toEqual(['S', 'SW', 'W']);
  });

  it('flags room when avoid overlap exceeds 25% threshold even if dominant is different', () => {
    // Construct a kitchen placed at x: 20..28, y: 15..28
    // Dominant might be ENE, but has significant overlap (>25%) in NE (avoid for kitchen)
    const g: Geometry = {
      ...base30x50,
      rooms: [
        {
          id: 'kitchen_straddle',
          label: 'Straddling Kitchen',
          type: 'kitchen',
          polygon: [
            { x: 20, y: 16 },
            { x: 29, y: 16 },
            { x: 29, y: 26 },
            { x: 20, y: 26 },
          ],
        },
      ],
    };

    const results = evaluateRoomPlacements(g, m, kb, { avoidOverlapThreshold: 0.25 });
    expect(results).toHaveLength(1);
    const kitchen = results[0];

    const neShare = kitchen.zoneShares.find(s => s.zoneCode === 'NE');
    if (neShare && neShare.pctOfRoom >= 25) {
      expect(kitchen.verdict).toBe('avoid');
      expect(kitchen.statusLabel).toBe('Wrong placement');
      expect(kitchen.avoidZones).toContain('NE');
    }
  });

  it('evaluates zone remedies for Deficit and Excess zones only', () => {
    const analysis = analyzeGeometry(base30x50, m, kb);
    expect(analysis.zones).toBeDefined();

    const evaluatedRemedies = evaluateZoneRemedies(analysis.zones, kb);
    expect(evaluatedRemedies).toBeDefined();

    // Verify all returned remedies have status Deficit or Excess
    for (const rem of evaluatedRemedies) {
      expect(['deficit', 'excess']).toContain(rem.status);
      expect(['Deficit', 'Excess']).toContain(rem.statusLabel);
      expect(rem.remedies.length).toBeGreaterThan(0);
      expect(rem.remedies[0].short).toContain('PLACEHOLDER');
    }

    // Verify balanced zones are not in evaluatedRemedies
    const balancedCodes = analysis.zones.filter(z => z.status === 'balanced').map(z => z.code);
    for (const bCode of balancedCodes) {
      expect(evaluatedRemedies.some(r => r.zoneCode === bCode)).toBe(false);
    }
  });
});
