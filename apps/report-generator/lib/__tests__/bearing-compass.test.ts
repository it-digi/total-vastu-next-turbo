import { describe, expect, it } from 'vitest';
import { northRotation, upBearingFromCompass } from '../vastu-engine';

describe('upBearingFromCompass', () => {
  it('0 deg reading keeps North at the bottom of the plan', () => {
    expect(upBearingFromCompass(0)).toBe(180);
  });
  it('rotates North clockwise from the bottom by the reading', () => {
    expect(upBearingFromCompass(56)).toBe(124); // NE
    expect(upBearingFromCompass(90)).toBe(90);
    expect(upBearingFromCompass(180)).toBe(0);
    expect(upBearingFromCompass(270)).toBe(270);
  });
  it('wraps into [0, 360)', () => {
    expect(upBearingFromCompass(200)).toBe(340);
    expect(upBearingFromCompass(360)).toBe(180);
  });
});

describe('northRotation', () => {
  it('is 0 with North at the bottom and grows clockwise', () => {
    expect(northRotation(180)).toBe(0);
    expect(northRotation(124)).toBe(56);
    expect(northRotation(0)).toBe(180);
  });
  it('round-trips with upBearingFromCompass', () => {
    for (const r of [0, 1, 56, 179.5, 270, 359]) expect(northRotation(upBearingFromCompass(r))).toBeCloseTo(r);
  });
});
