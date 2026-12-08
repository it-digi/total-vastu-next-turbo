import type { ChakraPrimitive, Geometry, MethodologyConfig, Point } from './types';
import { deg, norm, pointAt, rad } from './bearing';
import { maxDistance } from './geometry';

export interface ChakraModelOptions {
  radius?: number;
  includePlot?: boolean;
  dimChakra?: boolean;
  highlightRoomId?: string;
  highlightZones?: string[];
  avoidZones?: string[];
}

export function chakraRadius(g: Geometry): number {
  return Math.max((g.plot.length > 0 ? maxDistance(g.plot, g.centre) : 150) * 1.15, 200);
}

/**
 * What has to be visible: the plan image plus the whole wheel, which often reaches past the image edges.
 * In plan pixels, so x / y are zero or negative.
 */
export function chakraStage(g: Geometry, imageWidth: number, imageHeight: number) {
  // The artwork's outermost marks sit at 1.17 x radius; the 32-devta wheel is 0.46 x the shorter side.
  const r = Math.max(chakraRadius(g) * 1.18, Math.min(imageWidth, imageHeight) * 0.46);
  const x = Math.floor(Math.min(0, g.centre.x - r));
  const y = Math.floor(Math.min(0, g.centre.y - r));
  return { x, y, width: Math.ceil(Math.max(imageWidth, g.centre.x + r)) - x, height: Math.ceil(Math.max(imageHeight, g.centre.y + r)) - y };
}

/**
 * Builds renderer-agnostic drawing primitives for the 16-zone Shakti Chakra.
 * Implements TP §5.7 & PRD §6.6 (FR-6.1, FR-6.2).
 */
export function buildChakraModel(
  g: Geometry,
  m: MethodologyConfig,
  options?: ChakraModelOptions
): ChakraPrimitive[] {
  const primitives: ChakraPrimitive[] = [];
  const c = g.centre;
  const up = g.upBearing;

  // If orientation is not set, only render the centre point
  if (up === null || up === undefined) {
    const rCentre = 10;
    primitives.push({
      type: 'circle',
      cx: c.x,
      cy: c.y,
      r: 4,
      stroke: '#dc2626',
      strokeWidth: 2,
      fill: '#ffffff',
      layer: 'centre',
    });
    primitives.push({
      type: 'line',
      x1: c.x - rCentre,
      y1: c.y,
      x2: c.x + rCentre,
      y2: c.y,
      stroke: '#dc2626',
      strokeWidth: 1.5,
      layer: 'centre',
    });
    primitives.push({
      type: 'line',
      x1: c.x,
      y1: c.y - rCentre,
      x2: c.x,
      y2: c.y + rCentre,
      stroke: '#dc2626',
      strokeWidth: 1.5,
      layer: 'centre',
    });
    return primitives;
  }

  const isDimmed = Boolean(options?.dimChakra);
  const hlZones = (options?.highlightZones ?? []).map(z => z.toUpperCase());
  const avZones = (options?.avoidZones ?? []).map(z => z.toUpperCase());

  // Determine standard chakra radius
  const R = options?.radius ?? chakraRadius(g);

  // Radial band thresholds
  const rCentre = 10;
  const rZoneCode = R * 0.38;
  const rAttrRing = R * 0.56;
  const rZones = R * 0.82;
  const rPadas = R * 0.93;
  const rOuter = R * 1.0;
  const rTicks = R * 1.04;
  const rDegreeLabels = R * 1.08;

  // Add dedicated attribute ring for visual separation (suppress if dimmed)
  if (!isDimmed) {
    primitives.push({
      type: 'circle',
      cx: c.x,
      cy: c.y,
      r: rAttrRing,
      stroke: '#cbd5e1',
      strokeWidth: 0.75,
      strokeDasharray: '3,3',
      fill: 'transparent',
      layer: 'rings',
    });
  }

  // Size threshold for attribute text (hide below R < 220 or when dimmed)
  const showAttributes = !isDimmed && R >= 220;

  // 1. 16 Zone Sectors (Element colors + boundaries + labels)
  for (let idx = 0; idx < m.zones.length; idx++) {
    const z = m.zones[idx];
    const isTargetHighlight = hlZones.includes(z.code.toUpperCase());
    const isAvoidHighlight = avZones.includes(z.code.toUpperCase());

    const groupColor = isTargetHighlight
      ? '#10b981'
      : isAvoidHighlight
      ? '#ef4444'
      : m.groups[z.group]?.color ?? '#94a3b8';

    const sectorOpacity = isTargetHighlight
      ? 0.35
      : isAvoidHighlight
      ? 0.28
      : isDimmed
      ? 0.05
      : 0.15;

    const sectorStrokeWidth = isTargetHighlight || isAvoidHighlight ? 2 : isDimmed ? 0.5 : 1;
    const midAngle = norm(z.startDeg + (norm(z.endDeg - z.startDeg) / 2));

    // Zone sector wedge fill (colored element)
    primitives.push({
      type: 'sector',
      cx: c.x,
      cy: c.y,
      r: rZones,
      startDeg: z.startDeg,
      endDeg: z.endDeg,
      fill: groupColor,
      opacity: sectorOpacity,
      stroke: isDimmed && !isTargetHighlight && !isAvoidHighlight ? '#e2e8f0' : groupColor,
      strokeWidth: sectorStrokeWidth,
      layer: 'sectors',
    });

    // Radial divider from centre to outer ring
    const dividerPt = pointAt(z.startDeg, rOuter, c, up);
    primitives.push({
      type: 'line',
      x1: c.x,
      y1: c.y,
      x2: dividerPt.x,
      y2: dividerPt.y,
      stroke: isDimmed ? '#e2e8f0' : '#94a3b8',
      strokeWidth: isDimmed ? 0.5 : 1,
      layer: 'sectors',
    });

    // Zone Code Text (e.g. "N", "NE", "E")
    const codePt = pointAt(midAngle, rZoneCode, c, up);
    const textAngle = norm(midAngle - up);
    primitives.push({
      type: 'text',
      text: z.code,
      x: codePt.x,
      y: codePt.y,
      rotation: textAngle,
      fontSize: Math.max(12, Math.round(R * 0.045)),
      fill: isTargetHighlight ? '#065f46' : isAvoidHighlight ? '#991b1b' : isDimmed ? '#94a3b8' : '#0f172a',
      fontWeight: 'bold',
      align: 'center',
      baseline: 'middle',
      layer: 'labels',
    });

    // Attribute Text on dedicated ring with alternating radial collision avoidance
    if (showAttributes) {
      // Stagger radius by alternating even/odd zones
      const rAttr = idx % 2 === 0 ? R * 0.63 : R * 0.49;
      const attrPt = pointAt(midAngle, rAttr, c, up);
      primitives.push({
        type: 'text',
        text: z.attribute,
        x: attrPt.x,
        y: attrPt.y,
        rotation: textAngle,
        fontSize: Math.min(8.5, Math.max(6.5, Math.round(R * 0.022))),
        fill: '#475569',
        align: 'center',
        baseline: 'middle',
        layer: 'labels',
      });
    }
  }

  // 2. 32 Entrance Padas
  for (const pada of m.padas) {
    const dividerPt1 = pointAt(pada.startDeg, rZones, c, up);
    const dividerPt2 = pointAt(pada.startDeg, rPadas, c, up);

    primitives.push({
      type: 'line',
      x1: dividerPt1.x,
      y1: dividerPt1.y,
      x2: dividerPt2.x,
      y2: dividerPt2.y,
      stroke: '#cbd5e1',
      strokeWidth: 0.75,
      layer: 'padas',
    });

    const midAngle = norm(pada.startDeg + (norm(pada.endDeg - pada.startDeg) / 2));
    const labelPt = pointAt(midAngle, (rZones + rPadas) / 2, c, up);
    const textAngle = norm(midAngle - up);

    primitives.push({
      type: 'text',
      text: pada.code,
      x: labelPt.x,
      y: labelPt.y,
      rotation: textAngle,
      fontSize: Math.max(8, Math.round(R * 0.024)),
      fill: '#334155',
      align: 'center',
      baseline: 'middle',
      layer: 'padas',
    });
  }

  // 3. Concentric Rings
  const ringRadii = [rZones, rPadas, rOuter];
  for (const r of ringRadii) {
    primitives.push({
      type: 'circle',
      cx: c.x,
      cy: c.y,
      r,
      stroke: '#64748b',
      strokeWidth: 1,
      fill: 'transparent',
      layer: 'rings',
    });
  }

  // 4. 360° Degree Ticks and 10° Degree Labels
  for (let degValue = 0; degValue < 360; degValue++) {
    const is10Deg = degValue % 10 === 0;
    const is5Deg = degValue % 5 === 0;
    const tickLen = is10Deg ? R * 0.035 : is5Deg ? R * 0.022 : R * 0.012;

    const pInner = pointAt(degValue, rOuter, c, up);
    const pOuter = pointAt(degValue, rOuter + tickLen, c, up);

    primitives.push({
      type: 'line',
      x1: pInner.x,
      y1: pInner.y,
      x2: pOuter.x,
      y2: pOuter.y,
      stroke: is10Deg ? '#0f172a' : '#94a3b8',
      strokeWidth: is10Deg ? 1.2 : 0.6,
      layer: 'ticks',
    });

    if (is10Deg) {
      const labelPt = pointAt(degValue, rDegreeLabels, c, up);
      const textAngle = norm(degValue - up);
      primitives.push({
        type: 'text',
        text: `${degValue}°`,
        x: labelPt.x,
        y: labelPt.y,
        rotation: textAngle,
        fontSize: Math.max(8, Math.round(R * 0.022)),
        fill: '#64748b',
        align: 'center',
        baseline: 'middle',
        layer: 'ticks',
      });
    }
  }

  // 5. Cardinal Direction Labels (North, East, South, West)
  const cardinals: { bearing: number; label: string; color: string }[] = [
    { bearing: 0, label: 'N', color: '#0284c7' },
    { bearing: 90, label: 'E', color: '#16a34a' },
    { bearing: 180, label: 'S', color: '#dc2626' },
    { bearing: 270, label: 'W', color: '#1d4ed8' },
  ];

  for (const card of cardinals) {
    const pt = pointAt(card.bearing, rOuter + R * 0.12, c, up);
    primitives.push({
      type: 'text',
      text: card.label,
      x: pt.x,
      y: pt.y,
      rotation: norm(card.bearing - up),
      fontSize: Math.max(14, Math.round(R * 0.05)),
      fill: card.color,
      fontWeight: 'bold',
      align: 'center',
      baseline: 'middle',
      layer: 'labels',
    });
  }

  // 6. Centre Point Marker
  primitives.push({
    type: 'circle',
    cx: c.x,
    cy: c.y,
    r: 4,
    stroke: '#dc2626',
    strokeWidth: 2,
    fill: '#ffffff',
    layer: 'centre',
  });
  primitives.push({
    type: 'line',
    x1: c.x - rCentre,
    y1: c.y,
    x2: c.x + rCentre,
    y2: c.y,
    stroke: '#dc2626',
    strokeWidth: 1.5,
    layer: 'centre',
  });
  primitives.push({
    type: 'line',
    x1: c.x,
    y1: c.y - rCentre,
    x2: c.x,
    y2: c.y + rCentre,
    stroke: '#dc2626',
    strokeWidth: 1.5,
    layer: 'centre',
  });

  // 7. Rooms Layer (with targeted highlighting and dimming)
  if (g.rooms && g.rooms.length > 0) {
    for (const room of g.rooms) {
      if (!room.polygon || room.polygon.length < 3) continue;
      const isTarget =
        Boolean(options?.highlightRoomId) &&
        (room.id === options?.highlightRoomId || room.label === options?.highlightRoomId);

      primitives.push({
        type: 'polygon',
        points: room.polygon,
        fill: isTarget ? '#ef4444' : '#3b82f6',
        opacity: isTarget ? 0.35 : isDimmed ? 0.08 : 0.15,
        stroke: isTarget ? '#dc2626' : isDimmed ? '#94a3b8' : '#2563eb',
        strokeWidth: isTarget ? 3.5 : 1.5,
        layer: 'rooms',
      });
    }
  }

  return primitives;
}
