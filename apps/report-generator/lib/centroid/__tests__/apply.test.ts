import { describe, expect, it } from 'vitest';
import { EMPTY_GEOMETRY } from '../../seed-geometry';
import { applyCentroid } from '../apply';
import { DUMMY_CENTROID_RESPONSE } from '../dummy';

describe('applyCentroid', () => {
  it('places centre at the returned pixel and maps the boundary', () => {
    const g = applyCentroid(EMPTY_GEOMETRY, DUMMY_CENTROID_RESPONSE, 2550, 2287);
    expect(g.centre).toEqual({ x: 1113.19, y: 1232.1 });
    expect(g.plot).toHaveLength(DUMMY_CENTROID_RESPONSE.boundary.length - 1);
    expect(g.plot[0]).toEqual({ x: 25, y: 25 });
    expect(g.centreMode).toBe('builtup_centroid');
    expect(g.isPlotConfirmed).toBe(false);
  });

  it('rescales when the plan is a different size than the analysed image', () => {
    const g = applyCentroid(EMPTY_GEOMETRY, DUMMY_CENTROID_RESPONSE, 1275, 1143.5);
    expect(g.centre.x).toBeCloseTo(556.595, 3);
    expect(g.centre.y).toBeCloseTo(616.05, 3);
  });
});
