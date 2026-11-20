import type { AnalysisResult, Geometry, Point, RoomGeometry } from '../vastu-engine/types';

/**
 * Data shapes mirror TP §4 SQL schema as TypeScript interfaces.
 * Allows seamless swap between IndexedDB (POC) and Supabase (production).
 */

export interface Property {
  id: string;
  owner_id?: string;
  name: string;
  address?: string | null;
  lat?: number | null;
  lng?: number | null;
  primary_floor_id?: string | null;
  created_at: string;
}

export interface Floor {
  id: string;
  property_id: string;
  level: number; // 0 = ground
  label: string;
  created_at: string;
}

export interface PlanUpload {
  id: string;
  floor_id: string;
  source_type: 'approved_map' | 'sketch';
  original_path: string; // URL, object URL, or data URI in client POC
  rectified_path?: string | null;
  width?: number | null;
  height?: number | null;
  sha256?: string;
  created_at: string;
}

export interface PlanGeometryRecord {
  id: string;
  floor_id: string;
  version: number;
  plot: Point[];
  rooms: RoomGeometry[];
  entrances: Point[];
  items?: import('../vastu-engine/report-v2.types').ItemMarker[];
  centre: Point;
  centre_mode: 'plot_centroid' | 'builtup_centroid';
  ft_per_px: number | null;
  up_bearing: number | null;
  north_ref: 'magnetic' | 'true';
  declination?: number | null;
  orientation_source?: 'manual' | 'compass' | 'satellite' | 'auto_detected' | null;
  is_plot_confirmed?: boolean;
  created_at: string;
}

export interface AnalysisRecord {
  id: string;
  floor_id: string;
  geometry_id: string;
  methodology_id: string;
  result: AnalysisResult;
  overlay_path?: string | null;
  created_at: string;
}

export interface ReportRecord {
  id: string;
  property_id: string;
  analysis_ids: string[];
  pdf_path?: string | null;
  share_token?: string | null;
  share_revoked?: boolean;
  created_at: string;
}

export interface PropertyRepo {
  get(id: string): Promise<Property | null>;
  list(): Promise<Property[]>;
  create(prop: Omit<Property, 'id' | 'created_at'>): Promise<Property>;
  update(id: string, updates: Partial<Property>): Promise<Property>;
  save(prop: Property): Promise<Property>;
  delete(id: string): Promise<void>;
}

export interface FloorRepo {
  get(id: string): Promise<Floor | null>;
  listByProperty(propertyId: string): Promise<Floor[]>;
  create(floor: Omit<Floor, 'id' | 'created_at'>): Promise<Floor>;
  update(id: string, updates: Partial<Floor>): Promise<Floor>;
  save(floor: Floor): Promise<Floor>;
  delete(id: string): Promise<void>;
}

export interface GeometryRepo {
  getLatest(floorId: string): Promise<PlanGeometryRecord | null>;
  getByVersion(floorId: string, version: number): Promise<PlanGeometryRecord | null>;
  save(geom: Omit<PlanGeometryRecord, 'id' | 'created_at'>): Promise<PlanGeometryRecord>;
}

export interface AnalysisRepo {
  getLatest(floorId: string): Promise<AnalysisRecord | null>;
  get(id: string): Promise<AnalysisRecord | null>;
  save(analysis: Omit<AnalysisRecord, 'id' | 'created_at'>): Promise<AnalysisRecord>;
}
