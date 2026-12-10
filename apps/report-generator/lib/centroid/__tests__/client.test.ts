import { describe, expect, it } from 'vitest';
import { assertCentroid } from '../client';
import { DUMMY_CENTROID_RESPONSE } from '../dummy';

const bad = (patch: object) => () => assertCentroid({ ...DUMMY_CENTROID_RESPONSE, ...patch } as never);

describe('assertCentroid', () => {
  it('accepts a real response', () => expect(assertCentroid(DUMMY_CENTROID_RESPONSE)).toBe(DUMMY_CENTROID_RESPONSE));
  it('rejects a zero-size image (would divide by zero in applyCentroid)', () => {
    expect(bad({ coordinate_system: { image_width: 0, image_height: 100 } })).toThrow();
  });
  it('rejects an empty / degenerate boundary', () => {
    expect(bad({ boundary: [] })).toThrow();
    expect(bad({ boundary: [[1, 2], [3, 4]] })).toThrow();
  });
  it('rejects non-finite coordinates and a missing centroid', () => {
    expect(bad({ boundary: [[1, 2], [3, NaN], [5, 6]] })).toThrow();
    expect(bad({ centroid: undefined })).toThrow();
  });
});
