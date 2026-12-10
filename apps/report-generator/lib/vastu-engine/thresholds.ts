import type {
  ThresholdConfig,
  ThresholdResult,
  ThresholdLine,
} from './report-v2.types';

export const DEFAULT_THRESHOLD_CONFIG: ThresholdConfig = {
  strategy: 'multiplier',
  multiplierMin: 0.59,
  multiplierMax: 1.59,
};

/**
 * Computes Min / Avg / Max threshold lines for a given distribution of numerical areas.
 * Defaults to the multiplier strategy (0.59x / 1.59x) tagged with "Pending confirmation".
 */
export function computeThresholds(
  values: number[],
  config: ThresholdConfig = DEFAULT_THRESHOLD_CONFIG
): ThresholdResult {
  if (values.length === 0) {
    return {
      min: { label: 'Min.', value: 0, color: '#3b82f6', multiplier: 0.59 },
      avg: { label: 'Avg.', value: 0, color: '#22c55e', multiplier: 1.0 },
      max: { label: 'Max.', value: 0, color: '#ef4444', multiplier: 1.59 },
      statusNote: 'Pending confirmation',
    };
  }

  const n = values.length;
  const sum = values.reduce((acc, v) => acc + v, 0);
  const avg = sum / n;

  let minVal: number;
  let maxVal: number;
  let multMin: number | undefined;
  let multMax: number | undefined;

  switch (config.strategy) {
    case 'manual': {
      minVal = config.manualMin ?? avg * (config.multiplierMin ?? 0.59);
      maxVal = config.manualMax ?? avg * (config.multiplierMax ?? 1.59);
      multMin = avg > 0 ? minVal / avg : undefined;
      multMax = avg > 0 ? maxVal / avg : undefined;
      break;
    }

    case 'statistical': {
      if (config.statisticalMethod === 'half_means') {
        const belowAvg = values.filter(v => v <= avg);
        const aboveAvg = values.filter(v => v >= avg);
        minVal = belowAvg.length > 0 ? belowAvg.reduce((a, b) => a + b, 0) / belowAvg.length : avg * 0.59;
        maxVal = aboveAvg.length > 0 ? aboveAvg.reduce((a, b) => a + b, 0) / aboveAvg.length : avg * 1.59;
      } else if (config.statisticalMethod === 'percentiles') {
        const sorted = [...values].sort((a, b) => a - b);
        const p15Idx = Math.floor(sorted.length * 0.15);
        const p85Idx = Math.min(Math.floor(sorted.length * 0.85), sorted.length - 1);
        minVal = sorted[p15Idx];
        maxVal = sorted[p85Idx];
      } else {
        // Default statistical: mean ± k * standard deviation
        const variance = values.reduce((acc, v) => acc + Math.pow(v - avg, 2), 0) / n;
        const stdDev = Math.sqrt(variance);
        const k = 0.85;
        minVal = Math.max(0, avg - k * stdDev);
        maxVal = avg + k * stdDev;
      }
      multMin = avg > 0 ? minVal / avg : undefined;
      multMax = avg > 0 ? maxVal / avg : undefined;
      break;
    }

    case 'multiplier':
    default: {
      const mMin = config.multiplierMin ?? 0.59;
      const mMax = config.multiplierMax ?? 1.59;
      minVal = avg * mMin;
      maxVal = avg * mMax;
      multMin = mMin;
      multMax = mMax;
      break;
    }
  }

  return {
    min: {
      label: 'Min.',
      value: Number(minVal.toFixed(2)),
      color: '#3b82f6',
      multiplier: multMin !== undefined ? Number(multMin.toFixed(2)) : undefined,
    },
    avg: {
      label: 'Avg.',
      value: Number(avg.toFixed(2)),
      color: '#22c55e',
      multiplier: 1.0,
    },
    max: {
      label: 'Max.',
      value: Number(maxVal.toFixed(2)),
      color: '#ef4444',
      multiplier: multMax !== undefined ? Number(multMax.toFixed(2)) : undefined,
    },
    statusNote: 'Pending confirmation',
  };
}

/**
 * Calculates gap label string for bars exceeding Max or falling below Min.
 * Format: "+XX.XX" or "-XX.XX". Returns undefined for bars within the balanced band.
 */
export function computeGapLabel(val: number, min: number, max: number): string | undefined {
  if (val > max + 1e-4) {
    const gap = val - max;
    return `+${gap.toFixed(2)}`;
  }
  if (val < min - 1e-4) {
    const gap = min - val;
    return `-${gap.toFixed(2)}`;
  }
  return undefined;
}
