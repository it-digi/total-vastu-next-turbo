import { describe, expect, it } from 'vitest';
import { computeGapLabel, computeThresholds } from '../thresholds';

const values = [1, 2, 3, 4, 10];
const avg = 4;

describe('computeThresholds', () => {
  it('an empty distribution has zero lines and says it is pending', () => {
    const t = computeThresholds([]);
    expect([t.min.value, t.avg.value, t.max.value]).toEqual([0, 0, 0]);
    expect(t.statusNote).toBe('Pending confirmation');
  });
  it('defaults to the 0.59x / 1.59x multipliers around the mean', () => {
    const t = computeThresholds(values);
    expect(t.avg).toMatchObject({ value: avg, multiplier: 1 });
    expect(t.min).toMatchObject({ value: 2.36, multiplier: 0.59 });
    expect(t.max).toMatchObject({ value: 6.36, multiplier: 1.59 });
  });
  it('custom multipliers', () => {
    const t = computeThresholds(values, { strategy: 'multiplier', multiplierMin: 0.5, multiplierMax: 2 });
    expect([t.min.value, t.max.value]).toEqual([2, 8]);
  });
  it('manual limits win; missing ones fall back to the multipliers', () => {
    expect(computeThresholds(values, { strategy: 'manual', manualMin: 1, manualMax: 9 })).toMatchObject({ min: { value: 1, multiplier: 0.25 }, max: { value: 9, multiplier: 2.25 } });
    expect(computeThresholds(values, { strategy: 'manual', multiplierMin: 0.5 }).min.value).toBe(2);
    expect(computeThresholds([0, 0], { strategy: 'manual', manualMin: 0, manualMax: 0 }).min.multiplier).toBeUndefined();
  });
  it('statistical: mean ± 0.85 standard deviations, never below zero', () => {
    const t = computeThresholds(values, { strategy: 'statistical' });
    expect(t.min.value).toBeCloseTo(Math.max(0, 4 - 0.85 * Math.sqrt(10)), 1);
    expect(t.max.value).toBeCloseTo(4 + 0.85 * Math.sqrt(10), 1);
    expect(computeThresholds([0, 0, 0, 100], { strategy: 'statistical' }).min.value).toBe(0);
  });
  it('statistical: half-means and percentiles', () => {
    expect(computeThresholds(values, { strategy: 'statistical', statisticalMethod: 'half_means' })).toMatchObject({ min: { value: 2.5 }, max: { value: 7 } });
    expect(computeThresholds(values, { strategy: 'statistical', statisticalMethod: 'percentiles' })).toMatchObject({ min: { value: 1 }, max: { value: 10 } });
  });
});

describe('computeGapLabel', () => {
  it('shows how far a bar is outside the balanced band, and nothing inside it', () => {
    expect(computeGapLabel(8, 2, 6)).toBe('+2.00');
    expect(computeGapLabel(1, 2, 6)).toBe('-1.00');
    expect(computeGapLabel(4, 2, 6)).toBeUndefined();
    expect(computeGapLabel(6, 2, 6)).toBeUndefined();
    expect(computeGapLabel(2, 2, 6)).toBeUndefined();
  });
});
