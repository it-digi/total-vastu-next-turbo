import type { Geometry } from '../vastu-engine';
import type { CentroidResponse } from './types';

/**
 * Maps a `/centroid` response onto the plan: the boundary becomes the plot polygon and the
 * centroid becomes the chakra centre. The service reports its own image size, so coordinates
 * are rescaled to the plan's pixel space (identity when the same image was sent).
 */
export function applyCentroid(geometry: Geometry, res: CentroidResponse, planW: number, planH: number): Geometry {
  const sx = planW / res.coordinate_system.image_width;
  const sy = planH / res.coordinate_system.image_height;
  let pts = res.boundary.map(([x, y]) => ({ x: x * sx, y: y * sy }));
  const a = pts[0];
  const b = pts[pts.length - 1];
  if (a && b && a.x === b.x && a.y === b.y) pts = pts.slice(0, -1); // drop the repeated closing vertex
  return {
    ...geometry,
    plot: pts,
    centre: { x: res.centroid.x * sx, y: res.centroid.y * sy },
    centreMode: 'builtup_centroid', // keeps the centre fixed when the plot is edited later
    isPlotConfirmed: false,
  };
}
