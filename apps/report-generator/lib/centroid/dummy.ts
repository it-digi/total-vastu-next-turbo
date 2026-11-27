import type { CentroidResponse } from './types';

/** Sample `/centroid` response (2550 x 2287 floor plan). Served by the API route when CENTROID_API_MOCK=1. */
export const DUMMY_CENTROID_RESPONSE: CentroidResponse & Record<string, unknown> = {
  centroid: { x: 1113.19, y: 1232.1 },
  method: 'center_of_gravity (area-weighted, shoelace / CAD MASSPROP equivalent)',
  coordinate_system: { origin: 'top_left', unit: 'pixel', x: 'right', y: 'down', image_width: 2550, image_height: 2287 },
  mode: 'lines',
  mode_info: { open_spaces: 'include', x_marked_voids_excluded: 0 },
  area_px2: 3988630,
  perimeter_px: 10176.1,
  bounding_box: [25, 25, 2530, 2261],
  centroid_inside_footprint: true,
  boundary: [
    [25, 25], [25, 2215], [219, 2216], [220, 2260], [303, 2261], [570, 2260], [571, 2216], [764, 2215],
    [765, 1871], [1027, 1871], [1029, 2036], [1402, 2036], [1403, 2111], [1752, 2111], [1753, 2036],
    [2126, 2036], [2127, 1871], [2455, 1871], [2455, 1458], [2530, 1457], [2530, 1043], [2455, 1042],
    [2455, 624], [1213, 623], [1211, 739], [845, 739], [844, 25], [25, 25],
  ],
  other_centres: {
    diagonal_intersection: [1180.96, 1277.46],
    rectangle_completion: [1277.5, 1143],
    north_aligned_grid: [1277.5, 1143],
    expert_calibrated: [891.97, 964.34],
  },
  requires_manual_review: false,
  warnings: ['2 significant extensions; all contribute to centre_of_gravity by area.'],
  px_per_ft: 1,
  centroid_ft: { x: 1113.19, y: 1232.1 },
  area_ft2: 3988630,
};
