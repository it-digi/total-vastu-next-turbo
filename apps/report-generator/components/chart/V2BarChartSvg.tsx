import React from 'react';
import type { ChartModel } from '../../lib/vastu-engine/report-v2.types';

export interface V2BarChartSvgProps {
  chart: ChartModel;
  width?: number;
  height?: number;
}

export const V2BarChartSvg: React.FC<V2BarChartSvgProps> = ({
  chart,
  width = 620,
  height = 220,
}) => {
  const margin = { top: 26, right: 20, bottom: 44, left: 45 };
  const chartW = width - margin.left - margin.right;
  const chartH = height - margin.top - margin.bottom;

  const bars = chart.bars;
  const maxVal = Math.max(
    ...bars.map(b => b.value),
    chart.thresholds.max.value * 1.15,
    10
  );

  const barCount = bars.length;
  const barSlotW = chartW / Math.max(barCount, 1);
  const barWidth = Math.max(Math.min(barSlotW * 0.72, 28), 7);

  const getY = (val: number) => chartH - (val / maxVal) * chartH;

  const yMin = getY(chart.thresholds.min.value);
  const yAvg = getY(chart.thresholds.avg.value);
  const yMax = getY(chart.thresholds.max.value);

  return (
    <div className="w-full overflow-x-auto bg-white rounded-xl p-3 border border-[#A8A8A8]/20 shadow-sm">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto select-none font-sans"
        style={{ minWidth: barCount > 16 ? 580 : 420 }}
      >
        <g transform={`translate(${margin.left}, ${margin.top})`}>
          {/* Background Grid Lines */}
          {[0, 0.25, 0.5, 0.75, 1].map((pct, idx) => {
            const val = maxVal * pct;
            const y = chartH - pct * chartH;
            return (
              <g key={`grid-${idx}`}>
                <line
                  x1={0}
                  y1={y}
                  x2={chartW}
                  y2={y}
                  stroke="#E5E7EB"
                  strokeWidth={0.8}
                  strokeDasharray="2,2"
                />
                <text
                  x={-6}
                  y={y + 3}
                  textAnchor="end"
                  fontSize={8}
                  fill="#9CA3AF"
                >
                  {val.toFixed(1)}
                </text>
              </g>
            );
          })}

          {/* Reference Threshold Lines */}
          {/* Min Line (Blue) */}
          <line
            x1={0}
            y1={yMin}
            x2={chartW}
            y2={yMin}
            stroke="#2563EB"
            strokeWidth={1.2}
            strokeDasharray="3,3"
          />
          {/* Avg Line (Green) */}
          <line
            x1={0}
            y1={yAvg}
            x2={chartW}
            y2={yAvg}
            stroke="#16A34A"
            strokeWidth={1.2}
            strokeDasharray="3,3"
          />
          {/* Max Line (Red) */}
          <line
            x1={0}
            y1={yMax}
            x2={chartW}
            y2={yMax}
            stroke="#DC2626"
            strokeWidth={1.2}
            strokeDasharray="3,3"
          />

          {/* Bars and Gap Labels */}
          {bars.map((bar, i) => {
            const x = i * barSlotW + (barSlotW - barWidth) / 2;
            const barH = (bar.value / maxVal) * chartH;
            const y = chartH - barH;

            return (
              <g key={bar.code || i}>
                {/* Bar */}
                <rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={Math.max(barH, 1)}
                  fill={bar.color || '#3B82F6'}
                  rx={2}
                  className="transition-all hover:opacity-85"
                />

                {/* Gap Label if outside range */}
                {bar.gapLabel && (
                  <text
                    x={x + barWidth / 2}
                    y={y - 4}
                    textAnchor="middle"
                    fontSize={Math.max(barCount > 20 ? 6.5 : 8, 6.5)}
                    fontWeight="bold"
                    fill={bar.gapLabel.startsWith('+') ? '#16A34A' : '#DC2626'}
                  >
                    {bar.gapLabel}
                  </text>
                )}

                {/* X Axis Label */}
                <text
                  x={x + barWidth / 2}
                  y={chartH + 13}
                  textAnchor="middle"
                  fontSize={barCount > 20 ? 7 : 8.5}
                  fontWeight={barCount > 20 ? 'normal' : '600'}
                  fill="#4B5563"
                  transform={
                    barCount > 20
                      ? `rotate(-45, ${x + barWidth / 2}, ${chartH + 13})`
                      : undefined
                  }
                >
                  {bar.label || bar.code}
                </text>
              </g>
            );
          })}

          {/* Bottom X-axis baseline */}
          <line x1={0} y1={chartH} x2={chartW} y2={chartH} stroke="#9CA3AF" strokeWidth={1} />
        </g>
      </svg>

      {/* Threshold Legend Bar */}
      <div className="flex flex-wrap items-center justify-between pt-2 px-3 text-[11px] text-[#4B5563] border-t border-[#E5E7EB] mt-1 gap-2">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5">
            <span className="w-3.5 h-0.5 bg-[#2563EB] inline-block border-t border-dashed border-[#2563EB]" />
            <span className="font-semibold text-[#2563EB]">
              Min. ({chart.thresholds.min.value.toFixed(2)})
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3.5 h-0.5 bg-[#16A34A] inline-block border-t border-dashed border-[#16A34A]" />
            <span className="font-semibold text-[#16A34A]">
              Avg. ({chart.thresholds.avg.value.toFixed(2)})
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3.5 h-0.5 bg-[#DC2626] inline-block border-t border-dashed border-[#DC2626]" />
            <span className="font-semibold text-[#DC2626]">
              Max. ({chart.thresholds.max.value.toFixed(2)})
            </span>
          </div>
        </div>

        {chart.statusNote && (
          <span className="text-[10px] text-[#EA580C] font-semibold italic">
            * Threshold lines: {chart.statusNote}
          </span>
        )}
      </div>
    </div>
  );
};
