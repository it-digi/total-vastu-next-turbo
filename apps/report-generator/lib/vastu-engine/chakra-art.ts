// Places the artwork in public/chakra.svg on a plan. Constants are measured from that file:
// redo them if it is re-exported with a different layout.
const CX = 467306;
const CY = 455991;
const WHEEL_R = 385000; // outermost ring, mapped to the model's outer radius

/** Drops the black backdrop and page frame so the plan shows through. */
export function chakraArtBody(svg: string): string {
  return svg
    .replace(/^[\s\S]*?<svg[^>]*>/, '')
    .replace(/<\/svg>\s*$/, '')
    .replace(/<rect[^>]*\/>/, '')
    .replace(/<path d="[^"]*" class="C1" \/>/, '');
}

export function chakraArtSvg(body: string, centre: { x: number; y: number }, radius: number, upBearing: number): string {
  // The artwork is drawn with North at the bottom, hence 180.
  return `<g transform="translate(${centre.x} ${centre.y}) rotate(${180 - upBearing}) scale(${radius / WHEEL_R}) translate(${-CX} ${-CY})">${body}</g>`;
}

let cached: Promise<string> | undefined;

export function loadChakraArt(): Promise<string> {
  cached ??= fetch('/chakra.svg')
    .then(res => {
      if (!res.ok) throw new Error('the chakra artwork could not be loaded');
      return res.text();
    })
    .then(chakraArtBody)
    .catch(err => {
      cached = undefined;
      throw err;
    });
  return cached;
}
