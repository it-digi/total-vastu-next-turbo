/** Response of the Total Vastu AI `/centroid` service (pixel coordinates, origin top-left, y down). */
export interface CentroidResponse {
  centroid: { x: number; y: number };
  coordinate_system: { image_width: number; image_height: number; [k: string]: unknown };
  /** Footprint polygon as [x, y] pairs. */
  boundary: [number, number][];
  requires_manual_review?: boolean;
  warnings?: string[];
}
