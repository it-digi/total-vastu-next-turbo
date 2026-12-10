import { describe, expect, it } from 'vitest';
import { chakraRadius, chakraStage, type Geometry } from '../vastu-engine';
import { EMPTY_GEOMETRY } from '../seed-geometry';

const square = (x: number, y: number, size: number): Geometry => ({
  ...EMPTY_GEOMETRY,
  plot: [{ x, y }, { x: x + size, y }, { x: x + size, y: y + size }, { x, y: y + size }],
  centre: { x: x + size / 2, y: y + size / 2 },
});

describe('chakraStage', () => {
  it.each([
    ['a plot filling the plan', square(0, 0, 1000), 1000, 1000],
    ['a plot in a corner of a wide plan', square(0, 0, 400), 2000, 800],
    ['a small plan with the minimum wheel', square(10, 10, 50), 120, 90],
  ])('holds the whole plan and the whole wheel: %s', (_n, g, width, height) => {
    const s = chakraStage(g, width, height);
    const reach = chakraRadius(g) * 1.17; // outermost mark of the artwork
    expect(s.x).toBeLessThanOrEqual(Math.min(0, g.centre.x - reach));
    expect(s.y).toBeLessThanOrEqual(Math.min(0, g.centre.y - reach));
    expect(s.x + s.width).toBeGreaterThanOrEqual(Math.max(width, g.centre.x + reach));
    expect(s.y + s.height).toBeGreaterThanOrEqual(Math.max(height, g.centre.y + reach));
  });
  it('is just the plan when the wheel fits inside it', () => {
    expect(chakraStage(square(900, 900, 200), 2000, 2000)).toEqual({ x: 0, y: 0, width: 2000, height: 2000 });
  });
});
