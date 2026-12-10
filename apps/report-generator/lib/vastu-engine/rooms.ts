import type { Geometry, MethodologyConfig, RoomZoneMapping, RoomZoneShare } from './types';
import { clippedArea, maxDistance, polygonArea } from './geometry';
import { sectorPolygon } from './zones';

/** Maps each room polygon to the 16 Vastu zones and calculates zone area shares. */
export function computeRoomMappings(g: Geometry, m: MethodologyConfig): RoomZoneMapping[] {
  const rooms = g.rooms ?? [];
  if (rooms.length === 0) return [];

  if (g.upBearing === null || g.upBearing === undefined) {
    return rooms.map(room => ({
      roomId: room.id ?? room.label,
      roomLabel: room.label,
      roomType: room.type,
      dominantZone: m.zones[0]?.code ?? 'N',
      zoneShares: [],
    }));
  }

  const up = g.upBearing;
  const R = 2.5 * Math.max(maxDistance(g.plot, g.centre), 10);

  return rooms.map(room => {
    const roomArea = polygonArea(room.polygon);
    const shares: RoomZoneShare[] = [];
    let dominantZone = m.zones[0].code;
    let maxArea = -1;

    for (const z of m.zones) {
      if (roomArea <= 0) {
        shares.push({ zoneCode: z.code, areaPx: 0, pctOfRoom: 0 });
        continue;
      }
      const sector = sectorPolygon(g.centre, z.startDeg, z.endDeg, R, up);
      const px = clippedArea(room.polygon, sector);
      const pct = (px / roomArea) * 100;

      if (px > maxArea) {
        maxArea = px;
        dominantZone = z.code;
      }

      if (px > 1e-4) {
        shares.push({
          zoneCode: z.code,
          areaPx: px,
          pctOfRoom: pct,
        });
      }
    }

    return {
      roomId: room.id ?? room.label,
      roomLabel: room.label,
      roomType: room.type,
      dominantZone,
      zoneShares: shares,
    };
  });
}
