import React, { useEffect, useState } from 'react';
import {
  buildChakraModel,
  chakraArtSvg,
  chakraRadius,
  loadChakraArt,
  norm,
  pointAt,
  type ChakraLayer,
  type Geometry,
  type MethodologyConfig,
} from '../../lib/vastu-engine';

export interface ChakraSvgProps {
  geometry: Geometry;
  methodology: MethodologyConfig;
  activeLayers: Set<ChakraLayer>;
  radius?: number;
  width?: number;
  height?: number;
  showPlotOutline?: boolean;
  chakraModelOptions?: import('../../lib/vastu-engine').ChakraModelOptions;
}

export const ChakraSvg: React.FC<ChakraSvgProps> = ({
  geometry,
  methodology,
  activeLayers,
  radius,
  width,
  height,
  showPlotOutline = true,
  chakraModelOptions,
}) => {
  const primitives = buildChakraModel(geometry, methodology, { radius, ...chakraModelOptions });
  const c = geometry.centre;
  const up = geometry.upBearing;
  // 'labels' means the full chakra was asked for; the artwork replaces the drawn one.
  const showArt = activeLayers.has('labels') && up !== null && up !== undefined;
  const [art, setArt] = useState('');
  useEffect(() => {
    if (showArt) loadChakraArt().then(setArt, err => console.error(err));
  }, [showArt]);

  return (
    <g className="chakra-overlay">
      {/* 1. Optional plot boundary outline */}
      {showPlotOutline && geometry.plot.length >= 3 && (
        <polygon
          points={geometry.plot.map(p => `${p.x},${p.y}`).join(' ')}
          fill="none"
          stroke="#dc2626"
          strokeWidth={2.5}
          strokeDasharray="6,4"
        />
      )}

      {/* 2. Primitives filtered by active layers */}
      {primitives.map((prim, index) => {
        if (!activeLayers.has(prim.layer)) return null;
        // Under the artwork only the centre point and room highlights are still drawn.
        const highlighted = prim.type === 'sector' && (prim.strokeWidth ?? 0) >= 2;
        if (showArt && prim.layer !== 'centre' && !highlighted) return null;

        if (prim.type === 'circle') {
          return (
            <circle
              key={index}
              cx={prim.cx}
              cy={prim.cy}
              r={prim.r}
              stroke={prim.stroke}
              strokeWidth={prim.strokeWidth}
              strokeDasharray={prim.strokeDasharray}
              fill={prim.fill ?? 'none'}
            />
          );
        }

        if (prim.type === 'line') {
          return (
            <line
              key={index}
              x1={prim.x1}
              y1={prim.y1}
              x2={prim.x2}
              y2={prim.y2}
              stroke={prim.stroke}
              strokeWidth={prim.strokeWidth}
              strokeDasharray={prim.strokeDasharray}
            />
          );
        }

        if (prim.type === 'sector') {
          if (up === null || up === undefined) return null;
          let span = (prim.endDeg - prim.startDeg + 360) % 360;
          if (span === 0) span = 360;
          const largeArc = span > 180 ? 1 : 0;
          const pStart = pointAt(prim.startDeg, prim.r, c, up);
          const pEnd = pointAt(prim.endDeg, prim.r, c, up);

          const d = `M ${c.x} ${c.y} L ${pStart.x} ${pStart.y} A ${prim.r} ${prim.r} 0 ${largeArc} 1 ${pEnd.x} ${pEnd.y} Z`;

          return (
            <path
              key={index}
              d={d}
              fill={prim.fill}
              fillOpacity={prim.opacity ?? 0.2}
              stroke={prim.stroke ?? 'none'}
              strokeWidth={prim.strokeWidth ?? 0}
            />
          );
        }

        if (prim.type === 'polygon') {
          return (
            <polygon
              key={index}
              points={prim.points.map(p => `${p.x},${p.y}`).join(' ')}
              fill={prim.fill ?? 'none'}
              fillOpacity={prim.opacity ?? 1}
              stroke={prim.stroke ?? 'none'}
              strokeWidth={prim.strokeWidth ?? 1}
            />
          );
        }

        if (prim.type === 'text') {
          // Alignment mapping
          const textAnchor =
            prim.align === 'center' ? 'middle' : prim.align === 'right' ? 'end' : 'start';
          const dominantBaseline =
            prim.baseline === 'middle'
              ? 'central'
              : prim.baseline === 'top'
              ? 'hanging'
              : 'auto';

          return (
            <text
              key={index}
              x={prim.x}
              y={prim.y}
              transform={`rotate(${prim.rotation} ${prim.x} ${prim.y})`}
              fontSize={prim.fontSize}
              fontWeight={prim.fontWeight ?? 'normal'}
              fill={prim.fill}
              textAnchor={textAnchor}
              dominantBaseline={dominantBaseline}
              style={{ userSelect: 'none' }}
            >
              {prim.text}
            </text>
          );
        }

        return null;
      })}

      {showArt && art && (
        <g
          data-testid="chakra-art"
          pointerEvents="none"
          opacity={chakraModelOptions?.dimChakra ? 0.35 : 1}
          dangerouslySetInnerHTML={{ __html: chakraArtSvg(art, c, radius ?? chakraRadius(geometry), up) }}
        />
      )}
    </g>
  );
};
