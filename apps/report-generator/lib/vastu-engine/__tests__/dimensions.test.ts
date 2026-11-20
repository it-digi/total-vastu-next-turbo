import { describe, expect, it } from 'vitest';
import { parseDimensionString, parseSingleDimensionFeet } from '../../dimensions/parse';

describe('Dimension Parser (TP §6.3, §8)', () => {
  it('correctly parses 37\'-6" to 37.5 ft', () => {
    const result = parseDimensionString("37'-6\"");
    expect(result).toBe(37.5);
  });

  it('correctly parses 13\'-5"X15\'-0" to [13.4167, 15]', () => {
    const result = parseDimensionString("13'-5\"X15'-0\"");
    expect(Array.isArray(result)).toBe(true);
    const [w, l] = result as [number, number];
    expect(w).toBeCloseTo(13 + 5 / 12, 4); // ~13.4167
    expect(l).toBe(15);
  });

  it('correctly parses 17\' to 17 ft', () => {
    const result = parseDimensionString("17'");
    expect(result).toBe(17);
  });

  it('handles spaces and lowercase x in compound dimensions', () => {
    const res1 = parseDimensionString("13'-5\" x 15'-0\"");
    expect(res1).toBeDefined();
    const [w, l] = res1 as [number, number];
    expect(w).toBeCloseTo(13.4167, 3);
    expect(l).toBe(15);

    const res2 = parseDimensionString("10' by 20'");
    expect(res2).toEqual([10, 20]);
  });

  it('handles fractional inches e.g. 13\'-5 1/2"', () => {
    const result = parseSingleDimensionFeet("13'-5 1/2\"");
    expect(result).toBeCloseTo(13 + 5.5 / 12, 4);
  });

  it('handles plain inches e.g. 6"', () => {
    const result = parseSingleDimensionFeet('6"');
    expect(result).toBe(0.5);
  });

  it('handles decimal feet string e.g. 37.5', () => {
    const result = parseSingleDimensionFeet('37.5');
    expect(result).toBe(37.5);
  });

  it('returns null on invalid input', () => {
    expect(parseDimensionString('')).toBeNull();
    expect(parseDimensionString('abc')).toBeNull();
  });
});
