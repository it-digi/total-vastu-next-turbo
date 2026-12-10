import { describe, expect, it } from 'vitest';
import {
  exportKnowledgeBaseCsv,
  exportPlacementRemediesCsv,
  exportPlacementRulesCsv,
  exportZoneRemediesCsv,
  getDefaultKnowledgeBase,
  importKnowledgeBaseCsv,
  importPlacementRemediesCsv,
  importPlacementRulesCsv,
  importZoneRemediesCsv,
  KnowledgeBaseSchema,
  parseCsv,
  parseKnowledgeBase,
  serializeCsv,
} from '../index';

describe('Knowledge Base & Schemas (PRD §13.5, TP §12.1)', () => {
  it('loads and validates the default seed knowledge base against Zod schema', () => {
    const kb = getDefaultKnowledgeBase();
    expect(kb).toBeDefined();
    expect(kb.name).toBe('Vastu Standard Knowledge Base v1');
    expect(kb.version).toBe('1.0.0');

    const validated = KnowledgeBaseSchema.parse(kb);
    expect(validated).toEqual(kb);
  });

  it('contains the 4 consultant-confirmed seed placement rules', () => {
    const kb = getDefaultKnowledgeBase();
    expect(kb.placementRules.length).toBeGreaterThanOrEqual(4);

    const mandirRule = kb.placementRules.find(r => r.roomType === 'mandir' && r.zone === 'NW');
    expect(mandirRule).toBeDefined();
    expect(mandirRule?.verdict).toBe('avoid');
    expect(mandirRule?.recommendedZones).toContain('NE');
    expect(mandirRule?.reason).toContain('Instability in devotion');

    const kitchenRule = kb.placementRules.find(r => r.roomType === 'kitchen' && r.zone === 'NE');
    expect(kitchenRule).toBeDefined();
    expect(kitchenRule?.verdict).toBe('avoid');
    expect(kitchenRule?.recommendedZones).toEqual(['SE', 'SSE']);
    expect(kitchenRule?.reason).toContain('Fire element in water zone');

    const stairsRule = kb.placementRules.find(r => r.roomType === 'stairs' && r.zone === 'SW');
    expect(stairsRule).toBeDefined();
    expect(stairsRule?.verdict).toBe('acceptable');
    expect(stairsRule?.recommendedZones).toEqual(['SW', 'S', 'W']);
    expect(stairsRule?.reason).toContain('Heavy structural loading');

    const bedroomRule = kb.placementRules.find(r => r.roomType === 'bedroom' && r.zone === 'ESE');
    expect(bedroomRule).toBeDefined();
    expect(bedroomRule?.verdict).toBe('avoid');
    expect(bedroomRule?.recommendedZones).toEqual(['S', 'SW', 'W']);
    expect(bedroomRule?.reason).toContain('anxiety zone');
  });

  it('ensures all seeded remedies contain the required PLACEHOLDER text', () => {
    const kb = getDefaultKnowledgeBase();

    for (const zr of kb.zoneRemedies) {
      expect(zr.remedies.length).toBeGreaterThan(0);
      for (const rem of zr.remedies) {
        expect(rem.short).toContain('PLACEHOLDER');
        expect(rem.detail).toContain('PLACEHOLDER');
      }
    }

    for (const pr of kb.placementRemedies) {
      expect(pr.remedies.length).toBeGreaterThan(0);
      for (const rem of pr.remedies) {
        expect(rem.short).toContain('PLACEHOLDER');
        expect(rem.detail).toContain('PLACEHOLDER');
      }
    }
  });

  it('rejects invalid schema values', () => {
    expect(() =>
      KnowledgeBaseSchema.parse({
        version: '1.0.0',
        name: 'Invalid KB',
        placementRules: [
          {
            roomType: 'mandir',
            zone: 'NW',
            verdict: 'unfavourable', // Invalid verdict (must be ideal | acceptable | avoid)
            reason: 'Test',
            recommendedZones: ['NE'],
          },
        ],
        zoneRemedies: [],
        placementRemedies: [],
      })
    ).toThrow();
  });
});

describe('CSV Serialization & Round-Trip Fidelity (PRD §13.5, TP §12.2)', () => {
  it('correctly parses and serializes CSV with quotes, commas, and escapes', () => {
    const sampleRows = [
      ['Col1', 'Col2', 'Col3'],
      ['Simple', 'Has, comma', 'Has "quotes" inside'],
      ['Multi\nline', 'Normal', '123'],
    ];

    const csv = serializeCsv(sampleRows);
    const parsed = parseCsv(csv);
    expect(parsed).toEqual(sampleRows);
  });

  it('round-trips placement rules via CSV without loss', () => {
    const kb = getDefaultKnowledgeBase();
    const csv = exportPlacementRulesCsv(kb.placementRules);
    const reimported = importPlacementRulesCsv(csv);

    expect(reimported).toEqual(kb.placementRules);
  });

  it('round-trips zone remedies via CSV without loss', () => {
    const kb = getDefaultKnowledgeBase();
    const csv = exportZoneRemediesCsv(kb.zoneRemedies);
    const reimported = importZoneRemediesCsv(csv);

    expect(reimported).toEqual(kb.zoneRemedies);
  });

  it('round-trips placement remedies via CSV without loss', () => {
    const kb = getDefaultKnowledgeBase();
    const csv = exportPlacementRemediesCsv(kb.placementRemedies);
    const reimported = importPlacementRemediesCsv(csv);

    expect(reimported).toEqual(kb.placementRemedies);
  });

  it('exports and imports the entire Knowledge Base bundle via CSV', () => {
    const kb = getDefaultKnowledgeBase();
    const bundle = exportKnowledgeBaseCsv(kb);

    expect(bundle.rulesCsv).toContain('roomType,zone,verdict');
    expect(bundle.zoneRemediesCsv).toContain('zone,condition,summary');
    expect(bundle.placementRemediesCsv).toContain('roomType,zone,problem');

    const imported = importKnowledgeBaseCsv(bundle, kb);
    expect(imported.placementRules).toEqual(kb.placementRules);
    expect(imported.zoneRemedies).toEqual(kb.zoneRemedies);
    expect(imported.placementRemedies).toEqual(kb.placementRemedies);
  });
});
