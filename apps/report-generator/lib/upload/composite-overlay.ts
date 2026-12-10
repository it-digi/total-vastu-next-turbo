import {
  buildChakraModel,
  chakraArtSvg,
  chakraRadius,
  loadChakraArt,
  pointAt,
  type ChakraLayer,
  type Geometry,
  type MethodologyConfig,
} from '../vastu-engine';

/**
 * Composites the floor plan image and the SVG Shakti Chakra overlay
 * onto an offscreen canvas and returns a high-resolution PNG data URL.
 */
export async function generateCompositeOverlay(
  imageSrc: string,
  imageWidth: number,
  imageHeight: number,
  geometry: Geometry,
  methodology: MethodologyConfig,
  activeLayers: Set<ChakraLayer> = new Set(['sectors', 'padas', 'rings', 'ticks', 'labels', 'centre']),
  targetLongEdge: number = 2000
): Promise<string> {
  const aspect = imageWidth / imageHeight;
  let exportW = targetLongEdge;
  let exportH = targetLongEdge;

  if (aspect > 1) {
    exportH = Math.round(targetLongEdge / aspect);
  } else {
    exportW = Math.round(targetLongEdge * aspect);
  }

  const canvas = document.createElement('canvas');
  canvas.width = exportW;
  canvas.height = exportH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return imageSrc;

  // 1. Draw base floor plan image
  const baseImg = new Image();
  baseImg.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    baseImg.onload = () => resolve();
    baseImg.onerror = () => reject(new Error('Failed to load plan image for overlay composite'));
    baseImg.src = imageSrc;
  });
  ctx.drawImage(baseImg, 0, 0, exportW, exportH);

  // 2. Build SVG string of chakra primitives scaled to export dimensions
  const scale = exportW / imageWidth;
  const c = { x: geometry.centre.x * scale, y: geometry.centre.y * scale };
  const up = geometry.upBearing;
  const scaledPlot = geometry.plot.map(p => ({ x: p.x * scale, y: p.y * scale }));

  const scaledGeometry: Geometry = {
    ...geometry,
    plot: scaledPlot,
    centre: c,
  };

  const primitives = buildChakraModel(scaledGeometry, methodology);

  // Build SVG elements
  const svgElements: string[] = [];

  // Plot boundary outline
  if (scaledPlot.length >= 3) {
    const pts = scaledPlot.map(p => `${p.x},${p.y}`).join(' ');
    svgElements.push(
      `<polygon points="${pts}" fill="none" stroke="#dc2626" stroke-width="2.5" stroke-dasharray="6,4" />`
    );
  }

  for (const prim of primitives) {
    if (!activeLayers.has(prim.layer)) continue;
    if (activeLayers.has('labels') && prim.layer !== 'centre') continue;

    if (prim.type === 'circle') {
      const dash = prim.strokeDasharray ? `stroke-dasharray="${prim.strokeDasharray}"` : '';
      svgElements.push(
        `<circle cx="${prim.cx}" cy="${prim.cy}" r="${prim.r}" stroke="${prim.stroke}" stroke-width="${prim.strokeWidth}" ${dash} fill="${prim.fill ?? 'none'}" />`
      );
    } else if (prim.type === 'line') {
      const dash = prim.strokeDasharray ? `stroke-dasharray="${prim.strokeDasharray}"` : '';
      svgElements.push(
        `<line x1="${prim.x1}" y1="${prim.y1}" x2="${prim.x2}" y2="${prim.y2}" stroke="${prim.stroke}" stroke-width="${prim.strokeWidth}" ${dash} />`
      );
    } else if (prim.type === 'sector') {
      if (up === null || up === undefined) continue;
      let span = (prim.endDeg - prim.startDeg + 360) % 360;
      if (span === 0) span = 360;
      const largeArc = span > 180 ? 1 : 0;
      const pStart = pointAt(prim.startDeg, prim.r, c, up);
      const pEnd = pointAt(prim.endDeg, prim.r, c, up);
      const d = `M ${c.x} ${c.y} L ${pStart.x} ${pStart.y} A ${prim.r} ${prim.r} 0 ${largeArc} 1 ${pEnd.x} ${pEnd.y} Z`;
      svgElements.push(
        `<path d="${d}" fill="${prim.fill}" fill-opacity="${prim.opacity ?? 0.2}" stroke="${prim.stroke ?? 'none'}" stroke-width="${prim.strokeWidth ?? 0}" />`
      );
    } else if (prim.type === 'text') {
      const anchor =
        prim.align === 'center' ? 'middle' : prim.align === 'right' ? 'end' : 'start';
      const weight = prim.fontWeight ? `font-weight="${prim.fontWeight}"` : '';
      svgElements.push(
        `<text x="${prim.x}" y="${prim.y}" transform="rotate(${prim.rotation} ${prim.x} ${prim.y})" font-size="${prim.fontSize}" ${weight} fill="${prim.fill}" text-anchor="${anchor}" dominant-baseline="central" font-family="sans-serif">${escapeXml(prim.text)}</text>`
      );
    }
  }

  if (activeLayers.has('labels') && up !== null && up !== undefined) {
    svgElements.push(chakraArtSvg(await loadChakraArt(), c, chakraRadius(scaledGeometry), up));
  }

  const svgContent = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${exportW}" height="${exportH}" viewBox="0 0 ${exportW} ${exportH}">
      ${svgElements.join('\n')}
    </svg>
  `;

  const svgBlob = new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);

  const overlayImg = new Image();
  await new Promise<void>((resolve, reject) => {
    overlayImg.onload = () => resolve();
    overlayImg.onerror = () => reject(new Error('Failed to load SVG overlay for composite'));
    overlayImg.src = svgUrl;
  });

  ctx.drawImage(overlayImg, 0, 0, exportW, exportH);
  URL.revokeObjectURL(svgUrl);

  return canvas.toDataURL('image/png');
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
