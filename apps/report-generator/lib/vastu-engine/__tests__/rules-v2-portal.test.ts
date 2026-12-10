import { describe, expect, it } from 'vitest';
import { getDefaultRulesConfigV2 } from '../index';
import { exportRulesToCsv, importRulesFromCsv } from '../csv-rules-v2';
import { RulesConfigV2Schema, type RulesConfigV2 } from '../rules-v2.schema';

describe('Rules Config & Portal Engine (Phase C)', () => {
  const seedConfig = getDefaultRulesConfigV2();

  describe('Zod Schema & Seed Data Validation', () => {
    it('validates seed rules configuration with RulesConfigV2Schema', () => {
      expect(seedConfig.version).toBe('v2.0-seed');
      expect(seedConfig.itemRules.length).toBeGreaterThan(15);
      expect(seedConfig.templates.length).toBeGreaterThan(5);
      expect(seedConfig.elementTokens).toHaveLength(5);
      expect(seedConfig.surfaceColors.length).toBeGreaterThan(5);

      // Verify validation passes without throws
      expect(() => RulesConfigV2Schema.parse(seedConfig)).not.toThrow();
    });

    it('verifies that Fire element token is NOT confirmed and renders Pending confirmation', () => {
      const fireToken = seedConfig.elementTokens.find(t => t.elementKey === 'g_red');
      expect(fireToken).toBeDefined();
      expect(fireToken?.isConfirmed).toBe(false);
      expect(fireToken?.tapeColor).toBe('Pending confirmation');
      expect(fireToken?.stripMetal).toBe('Pending confirmation');
    });

    it('verifies confirmed element tokens for Earth, Wood, Space/Metal, and Water', () => {
      const earthToken = seedConfig.elementTokens.find(t => t.elementKey === 'g_yellow');
      expect(earthToken?.tapeColor).toBe('Yellow');
      expect(earthToken?.stripMetal).toBe('Brass');
      expect(earthToken?.isConfirmed).toBe(true);

      const woodToken = seedConfig.elementTokens.find(t => t.elementKey === 'g_green');
      expect(woodToken?.tapeColor).toBe('Green');
      expect(woodToken?.stripMetal).toBe('Steel');

      const spaceToken = seedConfig.elementTokens.find(t => t.elementKey === 'g_darkblue');
      expect(spaceToken?.tapeColor).toBe('White');
      expect(spaceToken?.stripMetal).toBe('Iron');

      const waterToken = seedConfig.elementTokens.find(t => t.elementKey === 'g_lightblue');
      expect(waterToken?.tapeColor).toBe('Blue');
      expect(waterToken?.stripMetal).toBe('Aluminium');
    });

    it('verifies all seeded item rules are marked source: sample-unverified', () => {
      for (const rule of seedConfig.itemRules) {
        expect(rule.source).toBe('sample-unverified');
      }
    });
  });

  describe('CSV Export & Import Round-Trip', () => {
    it('exports all 4 CSV strings with RFC 4180 headers', () => {
      const bundle = exportRulesToCsv(seedConfig);

      expect(bundle.itemRulesCsv).toContain('id,itemType,targetCode,grade,treatable');
      expect(bundle.templatesCsv).toContain('id,itemType,category,title,templateText');
      expect(bundle.elementTokensCsv).toContain('elementKey,elementName,tapeColor,stripMetal');
      expect(bundle.surfaceColorsCsv).toContain('id,zoneCode,surface,colorName,status');

      // Check specific items in CSV
      expect(bundle.itemRulesCsv).toContain('entrance,S6,bad,true');
      expect(bundle.elementTokensCsv).toContain('g_yellow,Earth,Yellow,Brass');
    });

    it('successfully imports and validates CSV bundle back into RulesConfigV2', () => {
      const bundle = exportRulesToCsv(seedConfig);
      const reimported = importRulesFromCsv(bundle, seedConfig);

      expect(reimported.itemRules).toHaveLength(seedConfig.itemRules.length);
      expect(reimported.templates).toHaveLength(seedConfig.templates.length);
      expect(reimported.elementTokens).toHaveLength(seedConfig.elementTokens.length);
      expect(reimported.surfaceColors).toHaveLength(seedConfig.surfaceColors.length);

      // Verify specific rule data integrity
      const s6Rule = reimported.itemRules.find(r => r.id === 'rule-ent-s6');
      expect(s6Rule?.itemType).toBe('entrance');
      expect(s6Rule?.targetCode).toBe('S6');
      expect(s6Rule?.grade).toBe('bad');
      expect(s6Rule?.recommendedShiftZones).toEqual(['S4', 'W2']);
    });

    it('supports partial CSV import preserving unsupplied tables', () => {
      const customItemRulesCsv = `id,itemType,targetCode,grade,treatable,recommendedShiftZones,remedyTemplateId,source,notes
custom-1,bedroom,NE,good,true,SW;S,tmpl-neutral-good,consultant-confirmed,Client custom room`;

      const partial = importRulesFromCsv({ itemRulesCsv: customItemRulesCsv }, seedConfig);

      expect(partial.itemRules).toHaveLength(1);
      expect(partial.itemRules[0].id).toBe('custom-1');
      expect(partial.itemRules[0].recommendedShiftZones).toEqual(['SW', 'S']);

      // Unsupplied tables retain base configuration
      expect(partial.elementTokens).toHaveLength(seedConfig.elementTokens.length);
      expect(partial.templates).toHaveLength(seedConfig.templates.length);
      expect(partial.surfaceColors).toHaveLength(seedConfig.surfaceColors.length);
    });
  });
});
