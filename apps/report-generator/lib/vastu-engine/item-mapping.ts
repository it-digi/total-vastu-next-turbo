import type { Geometry, MethodologyConfig, Point } from './types';
import type { ItemMappingResult, ItemMarker, ItemMappedSectorShare } from './report-v2.types';
import { bearingOf, norm } from './bearing';
import { clippedArea, distance, maxDistance, polygonArea } from './geometry';
import { sectorPolygon } from './zones';
import { isAngleInSector } from './padas';

export interface ItemMappingOptions {
  defaultShareThreshold?: number;     // Default 0.10 (10%)
  itemTypeThresholds?: Record<string, number>;
}

/**
 * Maps an item marker (point, line, or area) to its intersecting zones or padas.
 * - Entrance items map to 32 Padas (e.g. S6, S7).
 * - All other items map to 16 Zones (e.g. N, NNW, W).
 * - Geometry covering >= threshold share (default 10%) is returned.
 */
export function mapItemToSectors(
  item: ItemMarker,
  g: Geometry,
  m: MethodologyConfig,
  options: ItemMappingOptions = {}
): ItemMappingResult {
  const threshold =
    options.itemTypeThresholds?.[item.itemType] ??
    options.defaultShareThreshold ??
    0.10;

  const targetType: 'pada' | 'zone' = item.itemType === 'entrance' ? 'pada' : 'zone';
  const targetSectors = targetType === 'pada' ? m.padas : m.zones;

  if (g.upBearing === null || g.upBearing === undefined) {
    return {
      itemId: item.id,
      itemType: item.itemType,
      badge: item.badge,
      label: item.label,
      targetType,
      mappedCodes: [],
      shares: [],
    };
  }

  const up = g.upBearing;
  const geom = item.geometry;

  // Case 1: Point Marker (Bed head, Burner, Toilet seat, Mandir)
  if (geom.type === 'point') {
    const b = bearingOf(geom.point, g.centre, up);
    const matched = targetSectors.find(s => isAngleInSector(b, s.startDeg, s.endDeg));
    const code = matched ? matched.code : '';
    return {
      itemId: item.id,
      itemType: item.itemType,
      badge: item.badge,
      label: item.label,
      targetType,
      mappedCodes: code ? [code] : [],
      shares: code ? [{ code, sharePct: 100 }] : [],
    };
  }

  // Case 2: Line Marker (e.g. Entrance door segment on boundary)
  if (geom.type === 'line') {
    const len = distance(geom.start, geom.end);
    if (len <= 1e-4) {
      // Degenerate line treated as point
      const b = bearingOf(geom.start, g.centre, up);
      const matched = targetSectors.find(s => isAngleInSector(b, s.startDeg, s.endDeg));
      const code = matched ? matched.code : '';
      return {
        itemId: item.id,
        itemType: item.itemType,
        badge: item.badge,
        label: item.label,
        targetType,
        mappedCodes: code ? [code] : [],
        shares: code ? [{ code, sharePct: 100 }] : [],
      };
    }

    // Sample line segment with 100 sub-steps
    const steps = 100;
    const counts: Record<string, number> = {};
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const pt: Point = {
        x: geom.start.x + t * (geom.end.x - geom.start.x),
        y: geom.start.y + t * (geom.end.y - geom.start.y),
      };
      const b = bearingOf(pt, g.centre, up);
      const matched = targetSectors.find(s => isAngleInSector(b, s.startDeg, s.endDeg));
      if (matched) {
        counts[matched.code] = (counts[matched.code] ?? 0) + 1;
      }
    }

    const shares: ItemMappedSectorShare[] = Object.entries(counts)
      .map(([code, count]) => ({
        code,
        sharePct: Number(((count / steps) * 100).toFixed(1)),
      }))
      .filter(s => s.sharePct >= threshold * 100)
      .sort((a, b) => b.sharePct - a.sharePct);

    return {
      itemId: item.id,
      itemType: item.itemType,
      badge: item.badge,
      label: item.label,
      targetType,
      mappedCodes: shares.map(s => s.code),
      shares,
    };
  }

  // Case 3: Area Marker (e.g. Room outline polygon)
  if (geom.type === 'area') {
    const poly = geom.polygon;
    const totalAreaPx = polygonArea(poly);
    if (totalAreaPx <= 1e-4) {
      return {
        itemId: item.id,
        itemType: item.itemType,
        badge: item.badge,
        label: item.label,
        targetType,
        mappedCodes: [],
        shares: [],
      };
    }

    const R = 2.5 * Math.max(maxDistance(poly, g.centre), maxDistance(g.plot, g.centre), 10);
    const shares: ItemMappedSectorShare[] = [];

    for (const sectorCfg of targetSectors) {
      const sector = sectorPolygon(g.centre, sectorCfg.startDeg, sectorCfg.endDeg, R, up);
      const clippedPx = clippedArea(poly, sector);
      const shareFrac = clippedPx / totalAreaPx;
      if (shareFrac >= threshold) {
        shares.push({
          code: sectorCfg.code,
          sharePct: Number((shareFrac * 100).toFixed(1)),
        });
      }
    }

    shares.sort((a, b) => b.sharePct - a.sharePct);

    return {
      itemId: item.id,
      itemType: item.itemType,
      badge: item.badge,
      label: item.label,
      targetType,
      mappedCodes: shares.map(s => s.code),
      shares,
    };
  }

  return {
    itemId: item.id,
    itemType: item.itemType,
    badge: item.badge,
    label: item.label,
    targetType,
    mappedCodes: [],
    shares: [],
  };
}
