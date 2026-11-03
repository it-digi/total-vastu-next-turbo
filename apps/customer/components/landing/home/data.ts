export const LOGIN_HREF = "/sign-in"

export type Element = "Earth" | "Water" | "Fire" | "Air" | "Space"

export const COL: Record<Element, string> = {
  Earth: "#B45309",
  Water: "#0891B2",
  Fire: "#EA580C",
  Air: "#65A30D",
  Space: "#7C3AED",
}

export const DIRN: Record<string, string> = {
  N: "North",
  NE: "North-East",
  E: "East",
  SE: "South-East",
  S: "South",
  SW: "South-West",
  W: "West",
  NW: "North-West",
  C: "Centre",
}

export type Zone = {
  dir: string
  angle: number
  room: string
  element: Element
  good: string[]
  avoid: string[]
  blurb: string
}

export const ZONES: Zone[] = [
  { dir: "NW", angle: 315, room: "Guest room", element: "Air", good: ["Guests and short stays", "Windows for cross-breeze"], avoid: ["Heavy storage", "Long-term clutter"], blurb: "Linked with movement. Light, airy rooms that people pass through suit it." },
  { dir: "N", angle: 0, room: "Entrance and study", element: "Water", good: ["A clear, well-lit entry", "Study and work desk"], avoid: ["Shoe piles at the door", "Dark corners"], blurb: "The north welcomes opportunity. Keep the approach open and bright." },
  { dir: "NE", angle: 45, room: "Puja room", element: "Water", good: ["Prayer and meditation", "Early light, calm colours"], avoid: ["Toilets", "Heavy storage"], blurb: "The most auspicious corner. Keep it light, quiet and uncluttered." },
  { dir: "W", angle: 270, room: "Dining room", element: "Water", good: ["Family meals", "Gentle, warm lighting"], avoid: ["Dumping spare furniture"], blurb: "A settled zone that suits gathering and sharing meals." },
  { dir: "C", angle: -1, room: "Open courtyard", element: "Space", good: ["Open floor or a courtyard", "Natural light from above"], avoid: ["Pillars or heavy furniture", "Stairs or a toilet"], blurb: "The Brahmasthan is the heart of the plan. Let it stay open." },
  { dir: "E", angle: 90, room: "Living room", element: "Air", good: ["Morning sunlight", "Large windows"], avoid: ["Blocked windows", "Dark, closed walls"], blurb: "The sunrise side. Good for rooms that welcome people and light." },
  { dir: "SW", angle: 225, room: "Master bedroom", element: "Earth", good: ["Heavy furniture and wardrobes", "Sleeping with head to the south"], avoid: ["Open water features", "Large windows"], blurb: "Grounding and stability. Weight and rest belong here." },
  { dir: "S", angle: 180, room: "Second bedroom", element: "Fire", good: ["Rest and storage", "Warm, solid colours"], avoid: ["Main entrance", "Water tanks"], blurb: "A steady, warm side that suits private rooms." },
  { dir: "SE", angle: 135, room: "Kitchen", element: "Fire", good: ["Stove placed here", "Good ventilation"], avoid: ["Water sink beside the stove", "Toilet above or below"], blurb: "The fire corner. Cooking energy sits comfortably here." },
]

export type ElementInfo = {
  name: Element
  sanskrit: string
  direction: string
  blurb: string
  where: string
  icon: string
  radius: string
  zone: string
}

export const ELEMENTS: ElementInfo[] = [
  { name: "Earth", sanskrit: "Prithvi", direction: "South-West", blurb: "Stability and weight. Earth anchors a home, so the heaviest, most restful rooms belong on this side.", where: "Master bedroom, wardrobes, thick walls", icon: '<path d="M3 19l6-10 4 6 3-4 5 8z"/>', radius: "12% 12% 12% 12%/12%", zone: "SW" },
  { name: "Water", sanskrit: "Jal", direction: "North-East", blurb: "Flow and clarity. Water is cleansing and calm, so keep this corner light, open and quiet.", where: "Puja room, water source, open windows", icon: '<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"/>', radius: "50% 50% 46% 54%/62% 38% 62% 38%", zone: "NE" },
  { name: "Fire", sanskrit: "Agni", direction: "South-East", blurb: "Energy and transformation. Fire powers cooking, light and warmth, and prefers good ventilation.", where: "Kitchen, stove, warm lighting", icon: '<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z"/>', radius: "50% 50% 50% 50%/72% 72% 28% 28%", zone: "SE" },
  { name: "Air", sanskrit: "Vayu", direction: "North-West", blurb: "Movement and change. Air keeps a home fresh, so give it windows and rooms that people come and go from.", where: "Guest room, windows, cross-ventilation", icon: '<path d="M3 8h10a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7"/>', radius: "60% 40% 55% 45%/45% 55% 45% 55%", zone: "NW" },
  { name: "Space", sanskrit: "Akasha", direction: "Centre", blurb: "Openness and connection. Space joins the other four, so the heart of the plan stays open and unburdened.", where: "Courtyard, open hall, clear centre", icon: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/>', radius: "50%", zone: "C" },
]

type Item = [name: string, x: number, y: number, w: number, h: number, color: string]
export type Remedy = { label: string; before: Item[]; after: Item[]; beforeNote: string; afterNote: string }

export const REMEDIES: Remedy[] = [
  { label: "Bedroom", before: [["Wardrobe", 232, 10, 78, 56, "#B45309"], ["Bed", 96, 64, 116, 96, "#0891B2"], ["Mirror", 8, 84, 10, 60, "#7C3AED"]], after: [["Wardrobe", 10, 152, 78, 56, "#B45309"], ["Bed", 140, 64, 116, 96, "#0891B2"], ["Open space", 232, 10, 78, 56, "#65A30D"]], beforeNote: "Heavy storage sits in the north-east and a mirror faces the bed.", afterNote: "Storage moves south-west, the mirror comes off the bed wall, and the north-east stays light." },
  { label: "Kitchen", before: [["Stove", 232, 10, 78, 50, "#EA580C"], ["Sink", 232, 160, 78, 50, "#0891B2"], ["Counter", 10, 10, 150, 40, "#B45309"]], after: [["Sink", 232, 10, 78, 50, "#0891B2"], ["Stove", 232, 160, 78, 50, "#EA580C"], ["Counter", 10, 10, 150, 40, "#B45309"]], beforeNote: "The stove is in the north-east, the corner Vastu keeps for water and calm.", afterNote: "Stove and sink swap: fire in the south-east, water in the north-east." },
  { label: "Entrance", before: [["Shoe pile", 126, 10, 70, 44, "#B45309"], ["Bin", 232, 10, 60, 50, "#7C3AED"], ["Narrow path", 100, 90, 120, 40, "#65A30D"]], after: [["Plant and lamp", 112, 10, 96, 44, "#65A30D"], ["Bin", 10, 160, 60, 50, "#7C3AED"], ["Clear path", 100, 90, 120, 80, "#65A30D"]], beforeNote: "Shoes crowd the entrance and a bin sits in the north-east.", afterNote: "Shoes move aside, the bin goes south-west, and the entrance opens up." },
]

export const FAQS: [string, string][] = [
  ["Will I need to break walls or rebuild anything?", "Rarely. Most suggestions are non-structural: where furniture sits, which colours and lighting to use, what to move or declutter. Structural changes, if any, are flagged as optional."],
  ["What do I need to share?", "A floor plan or a clear photo of one, plus the direction your main entrance faces. A compass reading from your phone helps us align the plan to true north."],
  ["How long does a report take?", "Reports are usually ready within 24 to 48 hours of receiving your plan."],
  ["Do you cover offices and factories?", "Yes. Alongside homes, our consultants analyse workplaces such as offices, shops and clinics, and industrial spaces such as factories and warehouses."],
  ["Does Vastu guarantee results?", "No. Vastu offers practical suggestions for arranging a space so it feels calmer and works better. It doesn’t promise specific outcomes."],
]
