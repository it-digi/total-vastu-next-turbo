import { describe, expect, it } from 'vitest';
import { MethodologySchema, validateCircularTiling } from '../methodology.schema';
import seedMethodology from '../seed/methodology_v1.json';

describe('Methodology Config Validation (TP §5.3, §8)', () => {
  it('successfully validates the seed methodology_v1.json', () => {
    const parsed = MethodologySchema.parse(seedMethodology);
    expect(parsed.name).toBe('Vastu 16-Zone Standard v1');
    expect(parsed.zones).toHaveLength(16);
    expect(parsed.padas).toHaveLength(32);
  });

  describe('Circular tiling validation', () => {
    it('accepts perfectly contiguous 360° tiling', () => {
      const sectors = [
        { startDeg: 0, endDeg: 90 },
        { startDeg: 90, endDeg: 180 },
        { startDeg: 180, endDeg: 270 },
        { startDeg: 270, endDeg: 0 },
      ];
      expect(validateCircularTiling(sectors)).toBe(true);
    });

    it('rejects sectors with a gap', () => {
      const sectors = [
        { startDeg: 0, endDeg: 90 },
        { startDeg: 95, endDeg: 180 }, // 5° gap
        { startDeg: 180, endDeg: 270 },
        { startDeg: 270, endDeg: 0 },
      ];
      expect(validateCircularTiling(sectors)).toBe(false);
    });

    it('rejects sectors with an overlap', () => {
      const sectors = [
        { startDeg: 0, endDeg: 95 }, // 5° overlap
        { startDeg: 90, endDeg: 180 },
        { startDeg: 180, endDeg: 270 },
        { startDeg: 270, endDeg: 0 },
      ];
      expect(validateCircularTiling(sectors)).toBe(false);
    });
  });

  describe('Zod Schema Rejection', () => {
    it('rejects methodology with a gap in zones', () => {
      const invalid = JSON.parse(JSON.stringify(seedMethodology));
      // Introduce gap between N and NNE
      invalid.zones[0].endDeg = 10.0; // N ends at 10.0 instead of 11.25

      const result = MethodologySchema.safeParse(invalid);
      expect(result.success).toBe(false);
      if (!result.success) {
        const hasZoneTilingError = result.error.issues.some(
          issue => issue.message.includes('16 zones must tile 360°')
        );
        expect(hasZoneTilingError).toBe(true);
      }
    });

    it('rejects methodology with an overlap in padas', () => {
      const invalid = JSON.parse(JSON.stringify(seedMethodology));
      // Overlap N1 and N2
      invalid.padas[0].endDeg = 330.0; // N1 extends to 330 instead of 326.25

      const result = MethodologySchema.safeParse(invalid);
      expect(result.success).toBe(false);
      if (!result.success) {
        const hasPadaTilingError = result.error.issues.some(
          issue => issue.message.includes('32 padas must tile 360°')
        );
        expect(hasPadaTilingError).toBe(true);
      }
    });

    it('rejects methodology with non-existent group key', () => {
      const invalid = JSON.parse(JSON.stringify(seedMethodology));
      invalid.zones[0].group = 'non_existent_group';

      const result = MethodologySchema.safeParse(invalid);
      expect(result.success).toBe(false);
      if (!result.success) {
        const hasGroupError = result.error.issues.some(
          issue => issue.message.includes('not defined in groups')
        );
        expect(hasGroupError).toBe(true);
      }
    });

    it('rejects methodology if fewer than 16 zones are provided', () => {
      const invalid = JSON.parse(JSON.stringify(seedMethodology));
      invalid.zones.pop(); // 15 zones

      const result = MethodologySchema.safeParse(invalid);
      expect(result.success).toBe(false);
    });
  });
});
