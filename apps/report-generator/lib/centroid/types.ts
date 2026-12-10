/** Response of the Total Vastu AI `/centroid` service (pixel coordinates, origin top-left, y down). */
export interface CentroidResponse {
  centroid: { x: number; y: number };
  coordinate_system: { image_width: number; image_height: number; [k: string]: unknown };
  /** Footprint polygon as [x, y] pairs. */
  boundary: [number, number][];
  /** Open-to-sky areas (courtyards) inside the footprint, as rings of [x, y] pairs. */
  holes?: [number, number][][];
  /** Drawing scale in service pixels per foot: read from the plan's dimension text (AI engine) or echoed when sent. */
  px_per_ft?: number;
  requires_manual_review?: boolean;
  warnings?: string[];
}
