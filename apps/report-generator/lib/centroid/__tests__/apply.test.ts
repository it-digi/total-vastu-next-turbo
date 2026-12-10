import { describe, expect, it } from 'vitest';
import { EMPTY_GEOMETRY } from '../../seed-geometry';
import { applyCentroid } from '../apply';
import { DUMMY_CENTROID_RESPONSE } from '../dummy';
import type { CentroidResponse } from '../types';

// 40 x 30 ft house drawn at 10 px/ft in a 1000 x 800 image, with a 10 x 10 ft courtyard.
const aiResponse: CentroidResponse = {
  centroid: { x: 300, y: 250 },
  coordinate_system: { image_width: 1000, image_height: 800 },
  boundary: [[100, 100], [500, 100], [500, 400], [100, 400], [100, 100]],
  holes: [[[250, 200], [350, 200], [350, 300], [250, 300], [250, 200]]],
  px_per_ft: 10,
};

describe('applyCentroid', () => {
  it('places centre at the returned pixel and maps the boundary', () => {
    const g = applyCentroid(EMPTY_GEOMETRY, DUMMY_CENTROID_RESPONSE, 2550, 2287);
    expect(g.centre).toEqual({ x: 1113.19, y: 1232.1 });
    expect(g.plot).toHaveLength(DUMMY_CENTROID_RESPONSE.boundary.length - 1);
    expect(g.plot[0]).toEqual({ x: 25, y: 25 });
    expect(g.centreMode).toBe('builtup_centroid');
  });

  it('rescales when the plan is a different size than the analysed image', () => {
    const g = applyCentroid(EMPTY_GEOMETRY, DUMMY_CENTROID_RESPONSE, 1275, 1143.5);
    expect(g.centre.x).toBeCloseTo(556.595, 3);
    expect(g.centre.y).toBeCloseTo(616.05, 3);
  });

  it('takes the scale the service read from the plan dimensions, mapped to plan pixels', () => {
    const g = applyCentroid(EMPTY_GEOMETRY, aiResponse, 500, 400); // plan is half the size
    expect(g.ftPerPx).toBeCloseTo(1 / 5, 6);
    expect(g.scaleSource).toBe('plan_dimensions');
  });

  it('keeps a scale the consultant calibrated by hand, but replaces an earlier detected one', () => {
    const manual = applyCentroid({ ...EMPTY_GEOMETRY, ftPerPx: 0.3, scaleSource: 'manual' }, aiResponse, 1000, 800);
    expect(manual.ftPerPx).toBe(0.3);
    expect(manual.scaleSource).toBe('manual');
    const detected = applyCentroid({ ...EMPTY_GEOMETRY, ftPerPx: 0.3, scaleSource: 'plan_dimensions' }, aiResponse, 1000, 800);
    expect(detected.ftPerPx).toBeCloseTo(0.1, 6);
  });

  it('ignores an implausible scale (the mock echoes px_per_ft = 1 on a 2550 px plan)', () => {
    const g = applyCentroid(EMPTY_GEOMETRY, DUMMY_CENTROID_RESPONSE, 2550, 2287);
    expect(g.ftPerPx).toBeNull();
    expect(g.scaleSource).toBeUndefined();
  });

  it('maps open-to-sky holes and drops malformed ones', () => {
    const g = applyCentroid(
      EMPTY_GEOMETRY,
      { ...aiResponse, holes: [...aiResponse.holes!, [[1, 1], [2, 2]], [[0, 0], [Number.NaN, 1], [3, 3]]] },
      1000,
      800
    );
    expect(g.holes).toEqual([[{ x: 250, y: 200 }, { x: 350, y: 200 }, { x: 350, y: 300 }, { x: 250, y: 300 }]]);
  });
});
