import { polygonCentroid, type Geometry, type ItemMarker, type Point, type RoomGeometry } from "./vastu-engine"

export const EMPTY_GEOMETRY: Geometry = {
  plot: [],
  centre: { x: 0, y: 0 },
  centreMode: "plot_centroid",
  ftPerPx: null,
  upBearing: null, // PRD §6.5: a new floor starts with no bearing
  northRef: "true",
  declination: null,
  entrances: [],
  isPlotConfirmed: false,
}

/** An unconfirmed rectangle inset from the page edges: the starting point the editor refines. */
export function defaultPlot(w: number, h: number): Geometry {
  const mx = w * 0.12
  const my = h * 0.12
  const plot: Point[] = [
    { x: mx, y: my },
    { x: w - mx, y: my },
    { x: w - mx, y: h - my },
    { x: mx, y: h - my },
  ]
  return { ...EMPTY_GEOMETRY, plot, centre: polygonCentroid(plot) }
}

/**
 * Calibrated geometry for the bundled sample plan (Ganga Nagar, page 2): 37.5 x 67.5 ft plot,
 * West-up / East entry (upBearing 270). Stand-in until real plans arrive from the portal.
 */
export function referenceGeometry(w: number, h: number): Geometry {
  const mx = w * 0.18
  const my = h * 0.12
  const pw = w - 2 * mx
  const ph = h - 2 * my
  const plot: Point[] = [
    { x: mx, y: my },
    { x: w - mx, y: my },
    { x: w - mx, y: h - my },
    { x: mx, y: h - my },
  ]
  const box = (x0: number, y0: number, x1: number, y1: number): Point[] => [
    { x: mx + pw * x0, y: my + ph * y0 },
    { x: mx + pw * x1, y: my + ph * y0 },
    { x: mx + pw * x1, y: my + ph * y1 },
    { x: mx + pw * x0, y: my + ph * y1 },
  ]
  const at = (fx: number, fy: number): Point => ({ x: mx + pw * fx, y: my + ph * fy })

  const rooms: RoomGeometry[] = [
    { id: "ref_kitchen", label: "Kitchen", type: "kitchen", polygon: box(0.55, 0.65, 0.92, 0.92) },
    { id: "ref_mandir", label: "Puja / Mandir", type: "mandir", polygon: box(0.65, 0.1, 0.9, 0.35) },
    { id: "ref_bedroom", label: "Master Bedroom", type: "bedroom", polygon: box(0.08, 0.65, 0.48, 0.92) },
    { id: "ref_living", label: "Living Room", type: "living", polygon: box(0.08, 0.1, 0.5, 0.45) },
  ]
  const items: ItemMarker[] = [
    {
      id: "ref_item_entrance",
      itemType: "entrance",
      badge: "E",
      label: "Entrance (E)",
      geometry: { type: "line", start: { x: w / 2 - 20, y: h - my }, end: { x: w / 2 + 20, y: h - my } },
    },
    { id: "ref_item_mandir", itemType: "mandir", badge: "M", label: "Mandir (M)", geometry: { type: "point", point: at(0.77, 0.22) } },
    {
      id: "ref_item_kitchen",
      itemType: "kitchen",
      badge: "K",
      label: "Kitchen (K)",
      geometry: { type: "point", point: at(0.73, 0.78) },
      colors: { wall: "Grey", ceiling: "White", floor: "Off-white", counterTop: "White" },
    },
    {
      id: "ref_item_toilet",
      itemType: "toilet",
      badge: "T1",
      label: "Toilet 1 (T1)",
      geometry: { type: "point", point: at(0.25, 0.4) },
      colors: { wall: "Off-white" },
    },
    {
      id: "ref_item_bedroom",
      itemType: "bedroom",
      badge: "OB",
      label: "Other Bedroom (OB)",
      geometry: { type: "area", polygon: box(0.08, 0.65, 0.48, 0.92) },
      colors: { wall: "Off-white", ceiling: "White", floor: "Off-white" },
    },
  ]
  return {
    plot,
    centre: polygonCentroid(plot),
    centreMode: "plot_centroid",
    ftPerPx: 37.5 / pw,
    upBearing: 270,
    northRef: "true",
    declination: 1.88,
    entrances: [{ x: w / 2, y: h - my }],
    rooms,
    items,
    isPlotConfirmed: true,
  }
}
