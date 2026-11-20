import {
  buildChakraModel,
  pointAt,
  polygonCentroid,
  type ChakraLayer,
  type Geometry,
  type MethodologyConfig,
} from '../vastu-engine';
import type { ChartModel, ReportModelV2 } from '../vastu-engine/report-v2.types';

export interface CompositeReportPagesOptions {
  planImageSrc?: string;
  imageWidth: number;
  imageHeight: number;
  geometry: Geometry;
  methodology: MethodologyConfig;
  reportModel: ReportModelV2;
}

export interface CompositedPagesResult {
  brahmBindu?: string;
  shaktiChakra?: string;
  zones16?: string;
  zones16Chart?: string;
  items?: string;
  marma?: string;
  devta4?: string;
  devta4Chart?: string;
  devta8?: string;
  devta8Chart?: string;
  devta32?: string;
  devta32Chart?: string;
  allDevtas?: string;
}

function escapeXml(unsafe: string): string {
  return unsafe.replace(/[<>&'"]/g, c => {
    switch (c) {
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '&': return '&amp;';
      case '\'': return '&apos;';
      case '"': return '&quot;';
      default: return c;
    }
  });
}

/**
 * Renders an SVG chart model into a high-resolution PNG data URL using offscreen canvas.
 */
export async function renderChartToDataUrl(
  chart: ChartModel,
  width: number = 1400,
  height: number = 540
): Promise<string> {
  if (typeof document === 'undefined') return '';

  const margin = { top: 40, right: 30, bottom: 90, left: 60 };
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
  const barWidth = Math.max(Math.min(barSlotW * 0.72, 54), 16);

  const getY = (val: number) => chartH - (val / maxVal) * chartH;
  const yMin = getY(chart.thresholds.min.value);
  const yAvg = getY(chart.thresholds.avg.value);
  const yMax = getY(chart.thresholds.max.value);

  const svgParts: string[] = [];

  // 1. Grid Lines
  [0, 0.25, 0.5, 0.75, 1].forEach((pct) => {
    const val = maxVal * pct;
    const y = chartH - pct * chartH;
    svgParts.push(
      `<line x1="0" y1="${y}" x2="${chartW}" y2="${y}" stroke="#E2E8F0" stroke-width="1.5" stroke-dasharray="4,4" />`
    );
    svgParts.push(
      `<text x="-12" y="${y + 5}" text-anchor="end" font-size="16" fill="#94A3B8" font-family="sans-serif" font-weight="500">${val.toFixed(1)}</text>`
    );
  });

  // 2. Reference Threshold Lines
  svgParts.push(
    `<line x1="0" y1="${yMin}" x2="${chartW}" y2="${yMin}" stroke="#2563EB" stroke-width="2.5" stroke-dasharray="6,4" />`
  );
  svgParts.push(
    `<line x1="0" y1="${yAvg}" x2="${chartW}" y2="${yAvg}" stroke="#16A34A" stroke-width="2.5" stroke-dasharray="6,4" />`
  );
  svgParts.push(
    `<line x1="0" y1="${yMax}" x2="${chartW}" y2="${yMax}" stroke="#DC2626" stroke-width="2.5" stroke-dasharray="6,4" />`
  );

  // 3. Bars and Labels
  bars.forEach((bar, i) => {
    const x = i * barSlotW + (barSlotW - barWidth) / 2;
    const barH = (bar.value / maxVal) * chartH;
    const y = chartH - barH;

    // Bar
    svgParts.push(
      `<rect x="${x}" y="${y}" width="${barWidth}" height="${Math.max(barH, 2)}" fill="${bar.color || '#3B82F6'}" rx="3" />`
    );

    // Gap Label
    if (bar.gapLabel) {
      const isExcess = bar.gapLabel.startsWith('+');
      const gapColor = isExcess ? '#16A34A' : '#DC2626';
      const labelY = Math.max(y - 8, 18);
      svgParts.push(
        `<text x="${x + barWidth / 2}" y="${labelY}" text-anchor="middle" font-size="${barCount > 20 ? 12 : 14}" font-weight="bold" fill="${gapColor}" font-family="sans-serif">${bar.gapLabel}</text>`
      );
    }

    // X Axis Label
    const labelX = x + barWidth / 2;
    const labelY = chartH + 24;
    const rotate = barCount > 8 ? `transform="rotate(-45 ${labelX} ${labelY})"` : '';
    const anchor = barCount > 8 ? 'end' : 'middle';
    svgParts.push(
      `<text x="${labelX}" y="${labelY}" text-anchor="${anchor}" ${rotate} font-size="${barCount > 20 ? 13 : 15}" font-weight="600" fill="#334155" font-family="sans-serif">${escapeXml(bar.label || bar.code)}</text>`
    );
  });

  // 4. Baseline
  svgParts.push(
    `<line x1="0" y1="${chartH}" x2="${chartW}" y2="${chartH}" stroke="#64748B" stroke-width="2" />`
  );

  // 5. Y-Axis Title
  svgParts.push(
    `<text x="-24" y="-12" text-anchor="end" font-size="14" font-weight="600" fill="#64748B" font-family="sans-serif">Area (${chart.unit})</text>`
  );

  // 6. Legend at Bottom
  const legendY = height - 20;
  const legend = `
    <g transform="translate(${margin.left}, ${legendY})">
      <line x1="0" y1="0" x2="30" y2="0" stroke="#2563EB" stroke-width="3" stroke-dasharray="6,4" />
      <text x="36" y="5" font-size="15" font-weight="bold" fill="#2563EB" font-family="sans-serif">Min. (${chart.thresholds.min.value.toFixed(2)})</text>

      <line x1="180" y1="0" x2="210" y2="0" stroke="#16A34A" stroke-width="3" stroke-dasharray="6,4" />
      <text x="216" y="5" font-size="15" font-weight="bold" fill="#16A34A" font-family="sans-serif">Avg. (${chart.thresholds.avg.value.toFixed(2)})</text>

      <line x1="360" y1="0" x2="390" y2="0" stroke="#DC2626" stroke-width="3" stroke-dasharray="6,4" />
      <text x="396" y="5" font-size="15" font-weight="bold" fill="#DC2626" font-family="sans-serif">Max. (${chart.thresholds.max.value.toFixed(2)})</text>
    </g>
  `;

  const svgContent = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <rect width="${width}" height="${height}" fill="#FFFFFF" />
      <g transform="translate(${margin.left}, ${margin.top})">
        ${svgParts.join('\n')}
      </g>
      ${legend}
    </svg>
  `;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const svgBlob = new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);
  const img = new Image();

  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Failed to load chart SVG for rendering'));
    img.src = svgUrl;
  });

  ctx.drawImage(img, 0, 0, width, height);
  URL.revokeObjectURL(svgUrl);

  return canvas.toDataURL('image/png');
}

/**
 * Composites the base floor plan and specific page SVG layers onto canvas.
 */
export async function compositeAllReportPages(
  options: CompositeReportPagesOptions
): Promise<CompositedPagesResult> {
  const { planImageSrc, imageWidth, imageHeight, geometry, methodology, reportModel } = options;

  if (typeof document === 'undefined') {
    return {};
  }

  const aspect = imageWidth / imageHeight;
  let exportW = 1600;
  let exportH = Math.round(1600 / aspect);
  if (aspect < 1) {
    exportH = 1600;
    exportW = Math.round(1600 * aspect);
  }

  // Pre-load base image
  let baseImg: HTMLImageElement | null = null;
  if (planImageSrc) {
    baseImg = new Image();
    baseImg.crossOrigin = 'anonymous';
    await new Promise<void>((resolve) => {
      baseImg!.onload = () => resolve();
      baseImg!.onerror = () => {
        console.warn('Could not load base plan image for composite, continuing with blank canvas');
        baseImg = null;
        resolve();
      };
      baseImg!.src = planImageSrc;
    });
  }

  const scale = exportW / imageWidth;
  const rawCentroid = geometry.centre || polygonCentroid(geometry.plot);
  const c = { x: rawCentroid.x * scale, y: rawCentroid.y * scale };
  const up = geometry.upBearing ?? 0;
  const scaledPlot = geometry.plot.map(p => ({ x: p.x * scale, y: p.y * scale }));

  const scaledGeometry: Geometry = {
    ...geometry,
    plot: scaledPlot,
    centre: c,
  };

  // Helper to create canvas with base image
  const createBaseCanvas = (): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } => {
    const canvas = document.createElement('canvas');
    canvas.width = exportW;
    canvas.height = exportH;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, exportW, exportH);
    if (baseImg) {
      ctx.drawImage(baseImg, 0, 0, exportW, exportH);
    }
    return { canvas, ctx };
  };

  // Helper to composite SVG elements on top of base canvas
  const compositeSvgOnCanvas = async (
    ctx: CanvasRenderingContext2D,
    svgElements: string[]
  ): Promise<void> => {
    const svgContent = `
      <svg xmlns="http://www.w3.org/2000/svg" width="${exportW}" height="${exportH}" viewBox="0 0 ${exportW} ${exportH}">
        ${svgElements.join('\n')}
      </svg>
    `;
    const svgBlob = new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' });
    const svgUrl = URL.createObjectURL(svgBlob);
    const img = new Image();

    await new Promise<void>((resolve) => {
      img.onload = () => resolve();
      img.onerror = () => resolve();
      img.src = svgUrl;
    });

    ctx.drawImage(img, 0, 0, exportW, exportH);
    URL.revokeObjectURL(svgUrl);
  };

  // Common boundary outline: green dashed line
  const boundarySvg = scaledPlot.length >= 3
    ? `<polygon points="${scaledPlot.map(p => `${p.x},${p.y}`).join(' ')}" fill="none" stroke="#16A34A" stroke-width="2.5" stroke-dasharray="7,4" />`
    : '';

  // Core polygon for Devtas (scaled 1/3 about centroid)
  const corePts = scaledPlot.map(p => ({
    x: c.x + (p.x - c.x) * (1 / 3),
    y: c.y + (p.y - c.y) * (1 / 3),
  }));
  const corePolygonSvg = corePts.length >= 3
    ? `<polygon points="${corePts.map(p => `${p.x},${p.y}`).join(' ')}" fill="rgba(245, 158, 11, 0.12)" stroke="#1B263B" stroke-width="2" />
       <text x="${c.x}" y="${c.y - 14}" text-anchor="middle" font-size="12" font-weight="bold" fill="#1B263B" font-family="sans-serif">Brahmasthan</text>`
    : '';

  const results: CompositedPagesResult = {};

  // 1. Brahm Bindu (Centroid marker)
  {
    const { canvas, ctx } = createBaseCanvas();
    const svg: string[] = [boundarySvg];
    svg.push(`
      <g transform="translate(${c.x}, ${c.y})">
        <line x1="-30" y1="0" x2="30" y2="0" stroke="#D97706" stroke-width="3" />
        <line x1="0" y1="-30" x2="0" y2="30" stroke="#D97706" stroke-width="3" />
        <circle r="7" fill="#D97706" stroke="#FFFFFF" stroke-width="2" />
      </g>
    `);
    await compositeSvgOnCanvas(ctx, svg);
    results.brahmBindu = canvas.toDataURL('image/png');
  }

  // 2. Shakti Chakra Overlay
  {
    const { canvas, ctx } = createBaseCanvas();
    const chakraPrimitives = buildChakraModel(scaledGeometry, methodology);
    const svg: string[] = [boundarySvg];
    const activeLayers: Set<ChakraLayer> = new Set(['sectors', 'padas', 'rings', 'ticks', 'labels', 'centre']);

    for (const prim of chakraPrimitives) {
      if (!activeLayers.has(prim.layer)) continue;
      if (prim.type === 'circle') {
        const dash = prim.strokeDasharray ? `stroke-dasharray="${prim.strokeDasharray}"` : '';
        svg.push(`<circle cx="${prim.cx}" cy="${prim.cy}" r="${prim.r}" stroke="${prim.stroke}" stroke-width="${prim.strokeWidth}" ${dash} fill="${prim.fill ?? 'none'}" />`);
      } else if (prim.type === 'line') {
        const dash = prim.strokeDasharray ? `stroke-dasharray="${prim.strokeDasharray}"` : '';
        svg.push(`<line x1="${prim.x1}" y1="${prim.y1}" x2="${prim.x2}" y2="${prim.y2}" stroke="${prim.stroke}" stroke-width="${prim.strokeWidth}" ${dash} />`);
      } else if (prim.type === 'sector') {
        let span = (prim.endDeg - prim.startDeg + 360) % 360;
        if (span === 0) span = 360;
        const largeArc = span > 180 ? 1 : 0;
        const pStart = pointAt(prim.startDeg, prim.r, c, up);
        const pEnd = pointAt(prim.endDeg, prim.r, c, up);
        const d = `M ${c.x} ${c.y} L ${pStart.x} ${pStart.y} A ${prim.r} ${prim.r} 0 ${largeArc} 1 ${pEnd.x} ${pEnd.y} Z`;
        svg.push(`<path d="${d}" fill="${prim.fill}" fill-opacity="${prim.opacity ?? 0.2}" stroke="${prim.stroke ?? 'none'}" stroke-width="${prim.strokeWidth ?? 0}" />`);
      } else if (prim.type === 'text') {
        const anchor = prim.align === 'center' ? 'middle' : prim.align === 'right' ? 'end' : 'start';
        const weight = prim.fontWeight ? `font-weight="${prim.fontWeight}"` : '';
        svg.push(`<text x="${prim.x}" y="${prim.y}" transform="rotate(${prim.rotation} ${prim.x} ${prim.y})" font-size="${prim.fontSize}" ${weight} fill="${prim.fill}" text-anchor="${anchor}" dominant-baseline="central" font-family="sans-serif">${escapeXml(prim.text)}</text>`);
      }
    }

    await compositeSvgOnCanvas(ctx, svg);
    results.shaktiChakra = canvas.toDataURL('image/png');
  }

  // 3. 16 Zones Area Analysis Overlay
  {
    const { canvas, ctx } = createBaseCanvas();
    const chakraPrimitives = buildChakraModel(scaledGeometry, methodology);
    const svg: string[] = [boundarySvg];
    const activeLayers: Set<ChakraLayer> = new Set(['sectors', 'centre']);

    for (const prim of chakraPrimitives) {
      if (!activeLayers.has(prim.layer)) continue;
      if (prim.type === 'sector') {
        let span = (prim.endDeg - prim.startDeg + 360) % 360;
        if (span === 0) span = 360;
        const largeArc = span > 180 ? 1 : 0;
        const pStart = pointAt(prim.startDeg, prim.r, c, up);
        const pEnd = pointAt(prim.endDeg, prim.r, c, up);
        const d = `M ${c.x} ${c.y} L ${pStart.x} ${pStart.y} A ${prim.r} ${prim.r} 0 ${largeArc} 1 ${pEnd.x} ${pEnd.y} Z`;
        svg.push(`<path d="${d}" fill="${prim.fill}" fill-opacity="0.35" stroke="${prim.stroke ?? '#94A3B8'}" stroke-width="1" />`);
      } else if (prim.type === 'line') {
        svg.push(`<line x1="${prim.x1}" y1="${prim.y1}" x2="${prim.x2}" y2="${prim.y2}" stroke="#CBD5E1" stroke-width="1" />`);
      }
    }

    await compositeSvgOnCanvas(ctx, svg);
    results.zones16 = canvas.toDataURL('image/png');
  }

  // 4. Items Placement Overlay (Page 5)
  {
    const { canvas, ctx } = createBaseCanvas();
    const svg: string[] = [boundarySvg];

    (reportModel.pages.itemPlacement.items ?? []).forEach(item => {
      // Find geometry of item
      const origItem = (geometry.items ?? []).find(it => it.id === item.itemId);
      if (!origItem) return;

      if (origItem.geometry.type === 'point') {
        const pt = { x: origItem.geometry.point.x * scale, y: origItem.geometry.point.y * scale };
        svg.push(`
          <g transform="translate(${pt.x}, ${pt.y})">
            <circle r="14" fill="#B08D57" stroke="#FFFFFF" stroke-width="2.5" />
            <text x="0" y="0" fill="#FFFFFF" font-size="11" font-weight="bold" text-anchor="middle" dominant-baseline="central" font-family="sans-serif">${escapeXml(origItem.badge)}</text>
            <g transform="translate(18, -12)">
              <rect x="0" y="0" width="${Math.max(65, origItem.label.length * 8)}" height="22" rx="4" fill="rgba(255,255,255,0.95)" stroke="#CBD5E1" stroke-width="1" />
              <text x="6" y="15" fill="#1B263B" font-size="10" font-weight="bold" font-family="sans-serif">${escapeXml(origItem.label)}</text>
            </g>
          </g>
        `);
      } else if (origItem.geometry.type === 'line') {
        const start = { x: origItem.geometry.start.x * scale, y: origItem.geometry.start.y * scale };
        const end = { x: origItem.geometry.end.x * scale, y: origItem.geometry.end.y * scale };
        const midX = (start.x + end.x) / 2;
        const midY = (start.y + end.y) / 2;
        svg.push(`
          <g>
            <line x1="${start.x}" y1="${start.y}" x2="${end.x}" y2="${end.y}" stroke="#2563EB" stroke-width="5" stroke-linecap="round" />
            <circle cx="${midX}" cy="${midY}" r="13" fill="#2563EB" stroke="#FFFFFF" stroke-width="2" />
            <text x="${midX}" y="${midY}" fill="#FFFFFF" font-size="11" font-weight="bold" text-anchor="middle" dominant-baseline="central" font-family="sans-serif">${escapeXml(origItem.badge)}</text>
          </g>
        `);
      } else if (origItem.geometry.type === 'area') {
        const scaledAreaPts = origItem.geometry.polygon.map(p => ({ x: p.x * scale, y: p.y * scale }));
        const ac = polygonCentroid(scaledAreaPts);
        svg.push(`
          <g>
            <polygon points="${scaledAreaPts.map(p => `${p.x},${p.y}`).join(' ')}" fill="rgba(176, 141, 87, 0.2)" stroke="#B08D57" stroke-width="2" stroke-dasharray="5,3" />
            <circle cx="${ac.x}" cy="${ac.y}" r="13" fill="#B08D57" stroke="#FFFFFF" stroke-width="2" />
            <text x="${ac.x}" y="${ac.y}" fill="#FFFFFF" font-size="10" font-weight="bold" text-anchor="middle" dominant-baseline="central" font-family="sans-serif">${escapeXml(origItem.badge)}</text>
          </g>
        `);
      }
    });

    await compositeSvgOnCanvas(ctx, svg);
    results.items = canvas.toDataURL('image/png');
  }

  // 5. Marma Points Overlay (Page 7)
  {
    const { canvas, ctx } = createBaseCanvas();
    const svg: string[] = [boundarySvg];

    // Diagonal NE-SW axis
    svg.push(`
      <line x1="${c.x - 220}" y1="${c.y + 220}" x2="${c.x + 220}" y2="${c.y - 220}" stroke="#D97706" stroke-width="2" stroke-dasharray="5,4" />
    `);

    // 33 numbered points
    reportModel.pages.marma.points.forEach(mp => {
      const px = mp.planX * scale;
      const py = mp.planY * scale;
      svg.push(`
        <g transform="translate(${px}, ${py})">
          <circle r="9" fill="#16A34A" stroke="#FFFFFF" stroke-width="1.8" />
          <text x="0" y="0" fill="#FFFFFF" font-size="8" font-weight="bold" text-anchor="middle" dominant-baseline="central" font-family="sans-serif">${escapeXml(mp.pointId)}</text>
        </g>
      `);
    });

    await compositeSvgOnCanvas(ctx, svg);
    results.marma = canvas.toDataURL('image/png');
  }

  // 6. 4-Devta Overlay (Page 8)
  {
    const { canvas, ctx } = createBaseCanvas();
    const svg: string[] = [boundarySvg, corePolygonSvg];

    // 4 Inner deities
    svg.push(`
      <g>
        <circle cx="${c.x}" cy="${c.y - 32}" r="8" fill="#38BDF8" stroke="#FFFFFF" stroke-width="1.5" />
        <text x="${c.x}" y="${c.y - 44}" text-anchor="middle" font-size="10" font-weight="bold" fill="#0369A1" font-family="sans-serif">Bhudhar</text>

        <circle cx="${c.x + 32}" cy="${c.y}" r="8" fill="#22C55E" stroke="#FFFFFF" stroke-width="1.5" />
        <text x="${c.x + 44}" y="${c.y + 4}" text-anchor="start" font-size="10" font-weight="bold" fill="#15803D" font-family="sans-serif">Aryama</text>

        <circle cx="${c.x}" cy="${c.y + 32}" r="8" fill="#EF4444" stroke="#FFFFFF" stroke-width="1.5" />
        <text x="${c.x}" y="${c.y + 48}" text-anchor="middle" font-size="10" font-weight="bold" fill="#B91C1C" font-family="sans-serif">Vivaswan</text>

        <circle cx="${c.x - 32}" cy="${c.y}" r="8" fill="#94A3B8" stroke="#FFFFFF" stroke-width="1.5" />
        <text x="${c.x - 44}" y="${c.y + 4}" text-anchor="end" font-size="10" font-weight="bold" fill="#475569" font-family="sans-serif">Mitra</text>
      </g>
    `);

    await compositeSvgOnCanvas(ctx, svg);
    results.devta4 = canvas.toDataURL('image/png');
  }

  // 7. 8-Devta Overlay (Page 9)
  {
    const { canvas, ctx } = createBaseCanvas();
    const svg: string[] = [boundarySvg, corePolygonSvg];
    const devta8Names = ['Savita', 'Savitra', 'Indra', 'Jaya', 'Rudra', 'Rajyakshma', 'Aapha', 'Aapaavastha'];

    [0, 45, 90, 135, 180, 225, 270, 315].forEach((deg, idx) => {
      const rad = (deg * Math.PI) / 180;
      const r = 55;
      const px = c.x + r * Math.cos(rad);
      const py = c.y + r * Math.sin(rad);
      const name = devta8Names[idx] ?? '';
      svg.push(`
        <g>
          <circle cx="${px}" cy="${py}" r="7" fill="#F59E0B" stroke="#FFFFFF" stroke-width="1.5" />
          <text x="${px}" y="${py - 10}" text-anchor="middle" font-size="9" font-weight="bold" fill="#92400E" font-family="sans-serif">${escapeXml(name)}</text>
        </g>
      `);
    });

    await compositeSvgOnCanvas(ctx, svg);
    results.devta8 = canvas.toDataURL('image/png');
  }

  // 8. 32-Devta Overlay (Page 10)
  {
    const { canvas, ctx } = createBaseCanvas();
    const svg: string[] = [boundarySvg];

    reportModel.pages.devta32.devtas.forEach((d, i) => {
      const rad1 = ((d.startDeg - 90 + up) * Math.PI) / 180;
      const rad2 = ((d.endDeg - 90 + up) * Math.PI) / 180;
      const r = Math.min(exportW, exportH) * 0.46;
      const p1 = { x: c.x + r * Math.cos(rad1), y: c.y + r * Math.sin(rad1) };
      const p2 = { x: c.x + r * Math.cos(rad2), y: c.y + r * Math.sin(rad2) };
      const midRad = (rad1 + rad2) / 2;
      const textPt = { x: c.x + (r * 0.88) * Math.cos(midRad), y: c.y + (r * 0.88) * Math.sin(midRad) };
      const textDeg = (midRad * 180) / Math.PI + 90;

      svg.push(`
        <polygon points="${c.x},${c.y} ${p1.x},${p1.y} ${p2.x},${p2.y}" fill="${i % 2 === 0 ? 'rgba(56, 189, 248, 0.12)' : 'rgba(99, 102, 241, 0.12)'}" stroke="#94A3B8" stroke-width="0.8" />
        <text x="${textPt.x}" y="${textPt.y}" transform="rotate(${textDeg} ${textPt.x} ${textPt.y})" text-anchor="middle" font-size="8" font-weight="600" fill="#334155" font-family="sans-serif">${escapeXml(d.devtaName)}</text>
      `);
    });

    await compositeSvgOnCanvas(ctx, svg);
    results.devta32 = canvas.toDataURL('image/png');
  }

  // 9. All Devtas Composite Overlay (Page 11)
  {
    const { canvas, ctx } = createBaseCanvas();
    const svg: string[] = [boundarySvg];

    // 32 Outer Devtas
    reportModel.pages.devta32.devtas.forEach((d, i) => {
      const rad1 = ((d.startDeg - 90 + up) * Math.PI) / 180;
      const rad2 = ((d.endDeg - 90 + up) * Math.PI) / 180;
      const r = Math.min(exportW, exportH) * 0.46;
      const p1 = { x: c.x + r * Math.cos(rad1), y: c.y + r * Math.sin(rad1) };
      const p2 = { x: c.x + r * Math.cos(rad2), y: c.y + r * Math.sin(rad2) };
      svg.push(`
        <polygon points="${c.x},${c.y} ${p1.x},${p1.y} ${p2.x},${p2.y}" fill="${i % 2 === 0 ? 'rgba(56, 189, 248, 0.1)' : 'rgba(99, 102, 241, 0.1)'}" stroke="#CBD5E1" stroke-width="0.8" />
      `);
    });

    // Inner Core Brahmasthan
    svg.push(corePolygonSvg);

    // 4 Inner Deities
    svg.push(`
      <circle cx="${c.x}" cy="${c.y - 28}" r="7" fill="#38BDF8" stroke="#FFFFFF" stroke-width="1.2" />
      <circle cx="${c.x + 28}" cy="${c.y}" r="7" fill="#22C55E" stroke="#FFFFFF" stroke-width="1.2" />
      <circle cx="${c.x}" cy="${c.y + 28}" r="7" fill="#EF4444" stroke="#FFFFFF" stroke-width="1.2" />
      <circle cx="${c.x - 28}" cy="${c.y}" r="7" fill="#94A3B8" stroke="#FFFFFF" stroke-width="1.2" />
    `);

    // 8 Secondary Deities
    [0, 45, 90, 135, 180, 225, 270, 315].forEach((deg) => {
      const rad = (deg * Math.PI) / 180;
      const r = 50;
      const px = c.x + r * Math.cos(rad);
      const py = c.y + r * Math.sin(rad);
      svg.push(`
        <circle cx="${px}" cy="${py}" r="5" fill="#F59E0B" stroke="#FFFFFF" stroke-width="1.2" />
      `);
    });

    await compositeSvgOnCanvas(ctx, svg);
    results.allDevtas = canvas.toDataURL('image/png');
  }

  // Pre-render the 4 Bar Charts to PNGs!
  try {
    results.zones16Chart = await renderChartToDataUrl(reportModel.pages.zonesAreaAnalysis16.chart);
    results.devta4Chart = await renderChartToDataUrl(reportModel.pages.devta4.chart);
    results.devta8Chart = await renderChartToDataUrl(reportModel.pages.devta8.chart);
    results.devta32Chart = await renderChartToDataUrl(reportModel.pages.devta32.chart);
  } catch (err) {
    console.warn('Chart PNG pre-render warning:', err);
  }

  return results;
}
