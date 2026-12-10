export interface Point {
  x: number;
  y: number;
}

export interface ZoneConfig {
  code: string;
  label: string;
  attribute: string;
  startDeg: number;
  endDeg: number;
  group: string;
}

export interface GroupConfig {
  label: string;
  color: string;
  confirmed?: boolean;
}

export interface PadaConfig {
  code: string;
  startDeg: number;
  endDeg: number;
}

export interface ReferenceLineConfig {
  key: string;
  multiplier: number;
  color: string;
  label: string;
}

export interface ReferenceLinesDefinition {
  basis: 'mean' | 'median';
  lines: ReferenceLineConfig[];
}

export interface StatusConfig {
  deficientBelow: string; // key of reference line
  excessAbove: string;    // key of reference line
}

export interface DisplayConfig {
  unit: 'hundred_sqft' | 'percent';
  decimals: number;
}

export interface MethodologyConfig {
  name: string;
  zones: ZoneConfig[];
  groups: Record<string, GroupConfig>;
  padas: PadaConfig[];
  referenceLines: ReferenceLinesDefinition;
  status: StatusConfig;
  display: DisplayConfig;
  centreMode: 'plot_centroid' | 'builtup_centroid';
  northRef: 'magnetic' | 'true';
}

export interface RoomGeometry {
  id?: string;
  label: string;
  type: string;
  polygon: Point[];
  dimensionLabel?: string | null;
  confidence?: number;
}

export interface Geometry {
  plot: Point[];
  /** Open-to-sky areas (courtyards, light wells) inside the plot; excluded from zone areas. */
  holes?: Point[][];
  centre: Point;
  centreMode?: 'plot_centroid' | 'builtup_centroid';
  ftPerPx: number | null;
  /** Where ftPerPx came from: the consultant's two-point calibration, or the plan's dimension text read by the AI service. */
  scaleSource?: 'manual' | 'plan_dimensions' | null;
  upBearing: number | null;
  northRef: 'magnetic' | 'true';
  declination?: number | null;
  orientationSource?: 'manual' | 'compass' | 'satellite' | 'auto_detected' | null;
  rooms?: RoomGeometry[];
  entrances?: Point[];
  items?: import('./report-v2.types').ItemMarker[];
}

export type ZoneStatus = 'deficit' | 'deficient' | 'balanced' | 'excess';

export function formatZoneStatus(status: ZoneStatus): 'Deficit' | 'Balanced' | 'Excess' {
  if (status === 'deficit' || status === 'deficient') return 'Deficit';
  if (status === 'excess') return 'Excess';
  return 'Balanced';
}

export interface ZoneResult {
  code: string;
  label: string;
  attribute: string;
  group: string;
  startDeg: number;
  endDeg: number;
  areaPx: number;
  sqft: number | null;
  pct: number;
  value: number; // in methodology display unit (e.g. hundreds of sq ft or pct)
  status: ZoneStatus;
  statusLabel?: 'Deficit' | 'Balanced' | 'Excess';
}

export interface ReferenceLineResult {
  key: string;
  label: string;
  multiplier: number;
  color: string;
  value: number;
}

export interface PadaResult {
  code: string;
  startDeg: number;
  endDeg: number;
  hasEntrance: boolean;
  entrancePoints: Point[];
}

export interface RoomZoneShare {
  zoneCode: string;
  areaPx: number;
  pctOfRoom: number;
}

export interface RoomZoneMapping {
  roomId: string;
  roomLabel: string;
  roomType: string;
  dominantZone: string;
  zoneShares: RoomZoneShare[];
}

export interface AnalysisResult {
  zones: ZoneResult[];
  totalAreaPx: number;
  totalAreaSqft: number | null;
  referenceLines: ReferenceLineResult[];
  basisValue: number;
  facingDirection: string;
  entryPada?: string;
  centre: Point;
  upBearing: number;
  padas: PadaResult[];
  roomMappings?: RoomZoneMapping[];
  roomPlacements?: import('./room-placement').RoomPlacementResult[];
  zoneRemedies?: import('./zone-remedies').EvaluatedZoneRemedy[];
}

export type ChakraLayer =
  | 'background'
  | 'rings'
  | 'sectors'
  | 'padas'
  | 'ticks'
  | 'labels'
  | 'attributes'
  | 'centre'
  | 'rooms';

export type ChakraPrimitive =
  | {
      type: 'circle';
      cx: number;
      cy: number;
      r: number;
      stroke: string;
      strokeWidth: number;
      strokeDasharray?: string;
      fill?: string;
      layer: ChakraLayer;
    }
  | {
      type: 'line';
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      stroke: string;
      strokeWidth: number;
      strokeDasharray?: string;
      layer: ChakraLayer;
    }
  | {
      type: 'sector';
      cx: number;
      cy: number;
      r: number;
      startDeg: number;
      endDeg: number;
      fill: string;
      opacity?: number;
      stroke?: string;
      strokeWidth?: number;
      layer: ChakraLayer;
    }
  | {
      type: 'polygon';
      points: Point[];
      fill?: string;
      stroke?: string;
      strokeWidth?: number;
      opacity?: number;
      layer: ChakraLayer;
    }
  | {
      type: 'text';
      text: string;
      x: number;
      y: number;
      rotation: number;
      fontSize: number;
      fill: string;
      align: 'center' | 'left' | 'right';
      baseline?: 'middle' | 'top' | 'bottom';
      fontWeight?: string | number;
      layer: ChakraLayer;
    };

