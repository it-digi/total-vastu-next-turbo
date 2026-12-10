import { z } from 'zod';
import { PlacementVerdictSchema, type PlacementRule } from './knowledge-base.schema';
import seedRoomZoneCorpus from './seed/mahavastu_room_zones_v1.json';

/**
 * Room-in-zone effects transcribed from the MahaVastu course manual (Ch. 6, "How to Select the
 * Beneficial Locations of Rooms?"). Each entry keeps its page so findings can cite it.
 */
export const ZONE_CODES = [
  'N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
  'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW',
] as const;

const CorpusZoneEntrySchema = z.object({
  verdict: PlacementVerdictSchema,
  verdictExplicit: z.boolean(),
  page: z.number().int().positive(),
  effect: z.string().min(1),
  rotation: z.enum(['clockwise', 'anti-clockwise']).optional(),
  idealFor: z.string().optional(),
});
export type CorpusZoneEntry = z.infer<typeof CorpusZoneEntrySchema>;

const CorpusRoomTypeSchema = z.object({
  key: z.string().min(1),
  label: z.string().min(1),
  aliases: z.array(z.string().min(1)),
  page: z.number().int().positive(),
  note: z.string(),
  zones: z.record(z.string(), CorpusZoneEntrySchema),
});
export type CorpusRoomType = z.infer<typeof CorpusRoomTypeSchema>;

export const RoomZoneCorpusSchema = z
  .object({
    version: z.string().min(1),
    source: z.object({
      title: z.string().min(1),
      files: z.array(z.object({ file: z.string().min(1), pages: z.string().regex(/^\d+-\d+$/) })).min(1),
    }),
    verdictNote: z.string(),
    roomTypes: z.array(CorpusRoomTypeSchema).min(1),
  })
  .superRefine((c, ctx) => {
    for (const rt of c.roomTypes) {
      for (const code of ZONE_CODES) {
        if (!rt.zones[code]) ctx.addIssue({ code: 'custom', message: `${rt.key}: zone ${code} missing` });
      }
      for (const code of Object.keys(rt.zones)) {
        if (!(ZONE_CODES as readonly string[]).includes(code)) {
          ctx.addIssue({ code: 'custom', message: `${rt.key}: unknown zone ${code}` });
        }
      }
    }
  });
export type RoomZoneCorpus = z.infer<typeof RoomZoneCorpusSchema>;

export function parseRoomZoneCorpus(raw: unknown): RoomZoneCorpus {
  return RoomZoneCorpusSchema.parse(raw);
}

let cachedCorpus: RoomZoneCorpus | null = null;

/** Room-in-zone effects from the MahaVastu course manual (Ch. 6), with page references. */
export function getDefaultRoomZoneCorpus(): RoomZoneCorpus {
  if (!cachedCorpus) cachedCorpus = parseRoomZoneCorpus(seedRoomZoneCorpus);
  return cachedCorpus;
}

const norm = (s: string) => s.trim().toLowerCase().replace(/[\s_\-/]+/g, ' ');

/**
 * Canonical room-type key (e.g. 'mandir' -> 'puja', 'living' -> 'drawing_room') for a room's type
 * or label. Returns null when nothing matches. Type wins over label; exact alias wins over a label
 * that merely contains an alias ("Master Bedroom 2" -> bedroom).
 */
export function resolveRoomTypeKey(corpus: RoomZoneCorpus, ...candidates: (string | undefined)[]): string | null {
  for (const raw of candidates) {
    if (!raw) continue;
    const n = norm(raw);
    if (!n) continue;
    for (const rt of corpus.roomTypes) {
      if (norm(rt.key) === n || rt.aliases.some(a => norm(a) === n)) return rt.key;
    }
  }
  for (const raw of candidates) {
    if (!raw) continue;
    const words = ` ${norm(raw)} `;
    // Longest alias first so "guest bedroom" beats "bedroom".
    const hits = corpus.roomTypes
      .flatMap(rt => rt.aliases.map(a => ({ key: rt.key, alias: norm(a) })))
      .filter(h => h.alias.length >= 3 && words.includes(` ${h.alias} `))
      .sort((a, b) => b.alias.length - a.alias.length);
    if (hits[0]) return hits[0].key;
  }
  return null;
}

/** The PDF file that holds a given book page, from the corpus' page ranges. */
export function sourceFileForPage(corpus: RoomZoneCorpus, page: number): string {
  for (const f of corpus.source.files) {
    const [from, to] = f.pages.split('-').map(Number);
    if (page >= from && page <= to) return f.file;
  }
  return corpus.source.files[0].file;
}

/** Placement rules for every room type x zone in the corpus; recommended zones = the type's ideal zones. */
export function placementRulesFromCorpus(corpus: RoomZoneCorpus): PlacementRule[] {
  const rules: PlacementRule[] = [];
  for (const rt of corpus.roomTypes) {
    const idealZones = ZONE_CODES.filter(code => rt.zones[code].verdict === 'ideal');
    for (const code of ZONE_CODES) {
      const e = rt.zones[code];
      const rule: PlacementRule = {
        roomType: rt.key,
        zone: code,
        verdict: e.verdict,
        reason: e.effect,
        recommendedZones: e.verdict === 'avoid' ? [...idealZones] : [],
        source: { file: sourceFileForPage(corpus, e.page), page: e.page },
        verdictExplicit: e.verdictExplicit,
      };
      if (e.rotation) rule.rotation = e.rotation;
      if (e.idealFor) rule.idealFor = e.idealFor;
      rules.push(rule);
    }
  }
  return rules;
}

/**
 * Consultant-authored rules first (they override the reference for the same room type + zone),
 * then the reference rules for every pair the consultant did not cover. Room types of the
 * consultant rules are mapped to the corpus keys so 'mandir' and 'puja' are one type.
 */
export function mergePlacementRules(
  corpus: RoomZoneCorpus,
  consultant: PlacementRule[],
  reference: PlacementRule[] = placementRulesFromCorpus(corpus)
): PlacementRule[] {
  const keyOf = (r: PlacementRule) =>
    `${resolveRoomTypeKey(corpus, r.roomType) ?? r.roomType.trim().toLowerCase()}:${r.zone.trim().toUpperCase()}`;
  const covered = new Set(consultant.map(keyOf));
  return [...consultant, ...reference.filter(r => !covered.has(keyOf(r)))];
}

/** "Ch 6.1.pdf, p. 92" */
export function formatRuleSource(source: { file: string; page: number } | undefined): string | undefined {
  return source ? `${source.file.replace(/\.pdf$/i, '')}, p. ${source.page}` : undefined;
}
