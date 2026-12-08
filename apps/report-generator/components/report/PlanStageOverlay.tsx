import React from 'react';
import type { Geometry, MethodologyConfig } from '../../lib/vastu-engine';
import { ChakraSvg } from '../chakra/ChakraSvg';
import type { ReportModelV2 } from '../../lib/vastu-engine/report-v2.types';
import { chakraStage, polygonCentroid } from '../../lib/vastu-engine';

export interface PlanStageOverlayProps {
  geometry: Geometry;
  methodology: MethodologyConfig;
  reportModel: ReportModelV2;
  pageType:
    | 'brahmBindu'
    | 'shaktiChakra'
    | 'zones16'
    | 'items'
    | 'marma'
    | 'devta4'
    | 'devta8'
    | 'devta32'
    | 'allDevtas';
  imageSrc?: string;
  imageWidth?: number;
  imageHeight?: number;
  containerHeight?: number;
}

export const PlanStageOverlay: React.FC<PlanStageOverlayProps> = ({
  geometry,
  methodology,
  reportModel,
  pageType,
  imageSrc,
  imageWidth = 800,
  imageHeight = 600,
  containerHeight = 360,
}) => {
  const centroid = geometry.centre || polygonCentroid(geometry.plot);
  const upBearing = geometry.upBearing ?? 0;
  const stage = chakraStage({ ...geometry, centre: centroid }, imageWidth, imageHeight);

  // Active chakra layers based on page
  const chakraLayers = React.useMemo(() => {
    if (pageType === 'shaktiChakra') {
      return new Set<any>(['sectors', 'padas', 'rings', 'ticks', 'labels', 'centre']);
    }
    if (pageType === 'zones16') {
      return new Set<any>(['sectors', 'centre']);
    }
    return new Set<any>([]);
  }, [pageType]);

  // Scaled inner devta core polygon
  const corePolygon = React.useMemo(() => {
    if (geometry.plot.length < 3) return [];
    // Scale plot by 1/3 about centroid
    return geometry.plot.map(p => ({
      x: centroid.x + (p.x - centroid.x) * (1 / 3),
      y: centroid.y + (p.y - centroid.y) * (1 / 3),
    }));
  }, [geometry.plot, centroid]);

  return (
    <div
      style={{ height: containerHeight }}
      className="relative w-full overflow-hidden rounded-xl border border-[#A8A8A8]/30 bg-[#F8FAFC] flex items-center justify-center shadow-sm"
    >
      <svg
        viewBox={`${stage.x} ${stage.y} ${stage.width} ${stage.height}`}
        className="w-full h-full object-contain"
      >
        {/* Optional Architectural Plan Base Image */}
        {imageSrc && (
          <image
            href={imageSrc}
            width={imageWidth}
            height={imageHeight}
            opacity={0.88}
          />
        )}

        {/* Plot Outline (Dashed green boundary per sample report) */}
        {geometry.plot.length >= 3 && (
          <polygon
            points={geometry.plot.map(p => `${p.x},${p.y}`).join(' ')}
            fill="none"
            stroke="#16A34A"
            strokeWidth={2}
            strokeDasharray="6,4"
          />
        )}

        {/* 1. Brahm Bindu (Exact Polygon Centroid with crosshair) */}
        {pageType === 'brahmBindu' && (
          <g transform={`translate(${centroid.x}, ${centroid.y})`}>
            {/* Golden crosshair marker */}
            <line x1={-25} y1={0} x2={25} y2={0} stroke="#D97706" strokeWidth={2.5} />
            <line x1={0} y1={-25} x2={0} y2={25} stroke="#D97706" strokeWidth={2.5} />
            <circle r={6} fill="#D97706" stroke="#FFFFFF" strokeWidth={1.5} />
          </g>
        )}

        {/* 2. Shakti Chakra Overlay */}
        {pageType === 'shaktiChakra' && (
          <ChakraSvg
            geometry={geometry}
            methodology={methodology}
            activeLayers={chakraLayers}
            width={imageWidth}
            height={imageHeight}
            showPlotOutline={false}
          />
        )}

        {/* 3. 16 Zones Area Analysis: colored zone wedges on the plan */}
        {pageType === 'zones16' && (
          <ChakraSvg
            geometry={geometry}
            methodology={methodology}
            activeLayers={chakraLayers}
            width={imageWidth}
            height={imageHeight}
            showPlotOutline={false}
          />
        )}

        {/* 4. Deep Residential Vastu Item Markers */}
        {pageType === 'items' &&
          (geometry.items ?? []).map(item => {
            if (item.geometry.type === 'point') {
              const pt = item.geometry.point;
              return (
                <g key={item.id} transform={`translate(${pt.x}, ${pt.y})`}>
                  <circle r={12} fill="#EA580C" stroke="#FFFFFF" strokeWidth={2} />
                  <text
                    x={0}
                    y={0}
                    fill="#FFFFFF"
                    fontSize={10}
                    fontWeight="bold"
                    textAnchor="middle"
                    dominantBaseline="central"
                  >
                    {item.badge}
                  </text>
                  {/* Tag */}
                  <g transform="translate(16, -10)">
                    <rect
                      x={0}
                      y={0}
                      width={Math.max(55, item.label.length * 6.5)}
                      height={18}
                      rx={3}
                      fill="rgba(255, 255, 255, 0.95)"
                      stroke="#A8A8A8"
                      strokeWidth={0.8}
                    />
                    <text x={4} y={12} fill="#0F172A" fontSize={8} fontWeight="bold">
                      {item.label}
                    </text>
                  </g>
                </g>
              );
            }
            if (item.geometry.type === 'line') {
              const { start, end } = item.geometry;
              const midX = (start.x + end.x) / 2;
              const midY = (start.y + end.y) / 2;
              return (
                <g key={item.id}>
                  <line
                    x1={start.x}
                    y1={start.y}
                    x2={end.x}
                    y2={end.y}
                    stroke="#2563EB"
                    strokeWidth={4}
                    strokeLinecap="round"
                  />
                  <circle cx={midX} cy={midY} r={11} fill="#2563EB" stroke="#FFFFFF" strokeWidth={1.5} />
                  <text
                    x={midX}
                    y={midY}
                    fill="#FFFFFF"
                    fontSize={9}
                    fontWeight="bold"
                    textAnchor="middle"
                    dominantBaseline="central"
                  >
                    {item.badge}
                  </text>
                </g>
              );
            }
            if (item.geometry.type === 'area') {
              const c = polygonCentroid(item.geometry.polygon);
              return (
                <g key={item.id}>
                  <polygon
                    points={item.geometry.polygon.map(p => `${p.x},${p.y}`).join(' ')}
                    fill="rgba(176, 141, 87, 0.15)"
                    stroke="#EA580C"
                    strokeWidth={1.8}
                    strokeDasharray="4,2"
                  />
                  <circle cx={c.x} cy={c.y} r={11} fill="#EA580C" stroke="#FFFFFF" strokeWidth={1.5} />
                  <text
                    x={c.x}
                    y={c.y}
                    fill="#FFFFFF"
                    fontSize={9}
                    fontWeight="bold"
                    textAnchor="middle"
                    dominantBaseline="central"
                  >
                    {item.badge}
                  </text>
                </g>
              );
            }
            return null;
          })}

        {/* 5. Marma Points */}
        {pageType === 'marma' && (
          <g>
            {/* Diagonal NE-SW Axis Line */}
            <line
              x1={centroid.x - 140}
              y1={centroid.y + 140}
              x2={centroid.x + 140}
              y2={centroid.y - 140}
              stroke="#D97706"
              strokeWidth={1.2}
              strokeDasharray="4,3"
            />
            {reportModel.pages.marma.points.map(mp => (
              <g key={mp.pointId} transform={`translate(${mp.planX}, ${mp.planY})`}>
                <circle r={6.5} fill="#16A34A" stroke="#FFFFFF" strokeWidth={1.2} />
                <text
                  x={0}
                  y={0}
                  fill="#FFFFFF"
                  fontSize={6.5}
                  fontWeight="bold"
                  textAnchor="middle"
                  dominantBaseline="central"
                >
                  {mp.pointId}
                </text>
              </g>
            ))}
          </g>
        )}

        {/* 6. Devtas: 4-Devta, 8-Devta, 32-Devta, and All Devtas Composite */}
        {(pageType === 'devta4' ||
          pageType === 'devta8' ||
          pageType === 'devta32' ||
          pageType === 'allDevtas') && (
          <g>
            {/* 32 Devta outer radial wedges */}
            {(pageType === 'devta32' || pageType === 'allDevtas') && (
              <g opacity={0.65}>
                {reportModel.pages.devta32.devtas.map((d, i) => {
                  const rad1 = ((d.startDeg - 90 + upBearing) * Math.PI) / 180;
                  const rad2 = ((d.endDeg - 90 + upBearing) * Math.PI) / 180;
                  const r = Math.min(imageWidth, imageHeight) * 0.45;
                  const p1 = { x: centroid.x + r * Math.cos(rad1), y: centroid.y + r * Math.sin(rad1) };
                  const p2 = { x: centroid.x + r * Math.cos(rad2), y: centroid.y + r * Math.sin(rad2) };
                  return (
                    <polygon
                      key={d.padaCode}
                      points={`${centroid.x},${centroid.y} ${p1.x},${p1.y} ${p2.x},${p2.y}`}
                      fill={i % 2 === 0 ? 'rgba(56, 189, 248, 0.08)' : 'rgba(99, 102, 241, 0.08)'}
                      stroke="#94A3B8"
                      strokeWidth={0.6}
                    />
                  );
                })}
              </g>
            )}

            {/* Inner Core (Scaled 1/3 plot polygon representing ~1/9th area) */}
            {corePolygon.length >= 3 && (
              <g>
                <polygon
                  points={corePolygon.map(p => `${p.x},${p.y}`).join(' ')}
                  fill="rgba(245, 158, 11, 0.12)"
                  stroke="#0F172A"
                  strokeWidth={2}
                />
                {/* Brahmasthan label */}
                <text
                  x={centroid.x}
                  y={centroid.y - 12}
                  textAnchor="middle"
                  fontSize={8}
                  fontWeight="bold"
                  fill="#0F172A"
                >
                  Brahmasthan
                </text>
              </g>
            )}

            {/* 4-Devta inner regions */}
            {(pageType === 'devta4' || pageType === 'allDevtas') && (
              <g>
                <circle cx={centroid.x} cy={centroid.y - 18} r={5} fill="#38BDF8" />
                <circle cx={centroid.x + 18} cy={centroid.y} r={5} fill="#22C55E" />
                <circle cx={centroid.x} cy={centroid.y + 18} r={5} fill="#EF4444" />
                <circle cx={centroid.x - 18} cy={centroid.y} r={5} fill="#94A3B8" />
              </g>
            )}

            {/* 8-Devta secondary perimeter */}
            {(pageType === 'devta8' || pageType === 'allDevtas') && (
              <g>
                {[0, 45, 90, 135, 180, 225, 270, 315].map((deg, idx) => {
                  const rad = (deg * Math.PI) / 180;
                  const r = 32;
                  const px = centroid.x + r * Math.cos(rad);
                  const py = centroid.y + r * Math.sin(rad);
                  return (
                    <circle
                      key={`devta8-${idx}`}
                      cx={px}
                      cy={py}
                      r={4}
                      fill="#F59E0B"
                      stroke="#FFFFFF"
                      strokeWidth={1}
                    />
                  );
                })}
              </g>
            )}
          </g>
        )}
      </svg>
    </div>
  );
};
