'use client';

import React from 'react';
import { View, Text, Svg, G, Rect, Line, StyleSheet } from '@react-pdf/renderer';
import type { ChartModel } from '../../lib/vastu-engine/report-v2.types';

const SvgText = Text as any;

export interface PdfBarChartProps {
  chart: ChartModel;
  width?: number;
  height?: number;
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 6,
    padding: 10,
    marginTop: 6,
  },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingTop: 6,
    marginTop: 6,
    fontSize: 7.5,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
});

export const PdfBarChart: React.FC<PdfBarChartProps> = ({
  chart,
  width = 515,
  height = 145,
}) => {
  const margin = { top: 18, right: 14, bottom: 24, left: 32 };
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
  const barWidth = Math.max(Math.min(barSlotW * 0.72, 22), 6);

  const getY = (val: number) => chartH - (val / maxVal) * chartH;
  const yMin = getY(chart.thresholds.min.value);
  const yAvg = getY(chart.thresholds.avg.value);
  const yMax = getY(chart.thresholds.max.value);

  return (
    <View style={styles.container}>
      <Svg width={width} height={height}>
        <G transform={`translate(${margin.left}, ${margin.top})`}>
          {/* 1. Horizontal Grid Lines and Y-Axis Ticks */}
          {[0, 0.33, 0.66, 1].map((pct, idx) => {
            const val = maxVal * pct;
            const y = chartH - pct * chartH;
            return (
              <G key={`grid-${idx}`}>
                <Line
                  x1={0}
                  y1={y}
                  x2={chartW}
                  y2={y}
                  stroke="#E2E8F0"
                  strokeWidth={0.8}
                />
                <SvgText
                  x={-6}
                  y={y + 2}
                  fontSize={6}
                  fill="#94A3B8"
                  textAnchor="end"
                >
                  {val.toFixed(1)}
                </SvgText>
              </G>
            );
          })}

          {/* 2. Threshold Reference Lines */}
          {/* Min (Blue) */}
          <Line
            x1={0}
            y1={yMin}
            x2={chartW}
            y2={yMin}
            stroke="#2563EB"
            strokeWidth={1.2}
          />
          {/* Avg (Green) */}
          <Line
            x1={0}
            y1={yAvg}
            x2={chartW}
            y2={yAvg}
            stroke="#16A34A"
            strokeWidth={1.2}
          />
          {/* Max (Red) */}
          <Line
            x1={0}
            y1={yMax}
            x2={chartW}
            y2={yMax}
            stroke="#DC2626"
            strokeWidth={1.2}
          />

          {/* 3. Vertical Bars & Gap Labels */}
          {bars.map((bar, i) => {
            const x = i * barSlotW + (barSlotW - barWidth) / 2;
            const barH = (bar.value / maxVal) * chartH;
            const y = chartH - barH;

            return (
              <G key={bar.code || i}>
                <Rect
                  x={x}
                  y={y}
                  width={barWidth}
                  height={Math.max(barH, 1)}
                  fill={bar.color || '#3B82F6'}
                />
                {bar.gapLabel && (
                  <SvgText
                    x={x + barWidth / 2}
                    y={Math.max(y - 3, 8)}
                    fontFamily="Helvetica"
                    fontSize={barCount > 20 ? 4 : 5.5}
                    fontWeight="bold"
                    fill={bar.gapLabel.startsWith('+') ? '#16A34A' : '#DC2626'}
                    textAnchor="middle"
                  >
                    {bar.gapLabel}
                  </SvgText>
                )}
                <SvgText
                  x={x + barWidth / 2}
                  y={chartH + 11}
                  fontFamily="Helvetica"
                  fontSize={barCount > 20 ? 4.5 : 5.5}
                  fill="#334155"
                  textAnchor="middle"
                >
                  {bar.code || bar.label}
                </SvgText>
              </G>
            );
          })}

          {/* Baseline */}
          <Line x1={0} y1={chartH} x2={chartW} y2={chartH} stroke="#64748B" strokeWidth={1} />
        </G>
      </Svg>

      {/* Threshold Legend Row */}
      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <Text style={{ color: '#2563EB', fontWeight: 'bold' }}>
            --- Min. ({chart.thresholds.min.value.toFixed(2)})
          </Text>
        </View>
        <View style={styles.legendItem}>
          <Text style={{ color: '#16A34A', fontWeight: 'bold' }}>
            --- Avg. ({chart.thresholds.avg.value.toFixed(2)})
          </Text>
        </View>
        <View style={styles.legendItem}>
          <Text style={{ color: '#DC2626', fontWeight: 'bold' }}>
            --- Max. ({chart.thresholds.max.value.toFixed(2)})
          </Text>
        </View>
      </View>
    </View>
  );
};
