'use client';

import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AnalysisResult, MethodologyConfig } from '../../lib/vastu-engine';

export interface ZonalBarChartProps {
  analysis: AnalysisResult;
  methodology: MethodologyConfig;
  height?: number;
}

export const ZonalBarChart: React.FC<ZonalBarChartProps> = ({
  analysis,
  methodology,
  height = 360,
}) => {
  const chartData = analysis.zones.map(z => {
    const groupColor = methodology.groups[z.group]?.color ?? '#EA580C';
    return {
      code: z.code,
      label: z.label,
      attribute: z.attribute,
      value: Number(z.value.toFixed(2)),
      pct: Number(z.pct.toFixed(1)),
      group: z.group,
      color: groupColor,
      status: z.status,
    };
  });

  // Zone values are in hundreds of sq ft only when a scale is known; otherwise they are percentages.
  const inSqft = methodology.display.unit === 'hundred_sqft' && analysis.totalAreaSqft != null;
  const unitLabel = inSqft ? 'Hundred Sq Ft' : '% Area';

  return (
    <div className="w-full flex flex-col bg-white border border-[#A8A8A8]/30 rounded-2xl p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between mb-4 pb-3 border-b border-[#A8A8A8]/20 gap-2">
        <div>
          <h3 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
            <span>16-Zone Area Distribution Bar Chart</span>
            <span className="text-xs font-normal text-[#717889]">({unitLabel})</span>
          </h3>
          <p className="text-xs text-[#717889] mt-0.5">
            Reference lines from methodology formula (Upper 1.2×, Mid 0.7×, Lower 0.6×)
          </p>
        </div>

        {/* Legend for Element Groups (only when confirmed) */}
        {Object.values(methodology.groups).some(g => g.confirmed) && (
          <div className="flex flex-wrap items-center gap-3 text-xs">
            {Object.entries(methodology.groups).map(([k, g]) => (
              <div key={k} className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded shadow-sm" style={{ backgroundColor: g.color }} />
                <span className="text-[#0F172A] font-medium">{g.label}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div style={{ width: '100%', height }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 20, right: 30, left: 10, bottom: 25 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.8} />
            <XAxis
              dataKey="code"
              stroke="#717889"
              fontSize={11}
              fontWeight={600}
              tickLine={false}
              interval={0}
            />
            <YAxis
              stroke="#717889"
              fontSize={11}
              tickLine={false}
              unit={inSqft ? '' : '%'}
            />
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload || !payload.length) return null;
                const d = payload[0].payload;
                return (
                  <div className="bg-white border border-[#A8A8A8]/30 p-3 rounded-xl shadow-xl text-xs text-[#0F172A] min-w-[180px]">
                    <div className="flex items-center justify-between font-bold text-sm mb-1 pb-1 border-b border-[#A8A8A8]/20">
                      <span>{d.code}</span>
                      <span
                        className="px-1.5 py-0.5 rounded text-[10px] uppercase font-bold"
                        style={{
                          backgroundColor:
                            d.status === 'excess'
                              ? 'rgba(122, 31, 43, 0.15)'
                              : d.status === 'deficient'
                              ? 'rgba(245, 158, 11, 0.15)'
                              : 'rgba(176, 141, 87, 0.15)',
                          color:
                            d.status === 'excess'
                              ? '#B91C1C'
                              : d.status === 'deficient'
                              ? '#b45309'
                              : '#EA580C',
                        }}
                      >
                        {d.status}
                      </span>
                    </div>
                    <div className="text-[#717889] mb-1">{d.attribute}</div>
                    <div className="flex justify-between font-semibold mt-1">
                      <span>Value:</span>
                      <span className="text-[#EA580C] font-bold">
                        {d.value} {inSqft ? 'h.sqft' : '%'}
                      </span>
                    </div>
                    <div className="flex justify-between text-[#717889]">
                      <span>Share:</span>
                      <span>{d.pct}%</span>
                    </div>
                  </div>
                );
              }}
            />

            {/* Reference Lines from Analysis */}
            {analysis.referenceLines.map(line => (
              <ReferenceLine
                key={line.key}
                y={Number(line.value.toFixed(2))}
                stroke={line.color}
                strokeWidth={1.5}
                strokeDasharray={line.key === 'mid' ? '4 4' : undefined}
                label={{
                  value: `${line.label} (${line.value.toFixed(2)})`,
                  fill: line.color,
                  position: 'right',
                  fontSize: 10,
                  fontWeight: 600,
                }}
              />
            ))}

            <Bar dataKey="value" radius={[4, 4, 0, 0]}>
              {chartData.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={entry.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
