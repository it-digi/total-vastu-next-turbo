import type { RemedyItem } from './knowledge-base.schema';
import type { FindingReviewItem, ConsultantReviewState } from './review.types';
import {
  ZONE_CODES,
  formatRuleSource,
  getDefaultRoomZoneCorpus,
  resolveRoomTypeKey,
  sourceFileForPage,
} from './room-zone-corpus';

export interface QuickRemedyChip {
  label: string;
  short: string;
  detail: string;
}

export interface ZoneRemedyDefinition {
  deficit: RemedyItem;
  excess: RemedyItem;
  chips: QuickRemedyChip[];
}

/**
 * Classical non-demolition Vastu remedies for 16 elemental sectors.
 * Derived from classical Vedic 5-element (Pancha Tattva) balancing protocols.
 */
export const STANDARD_ZONE_REMEDIES: Record<string, ZoneRemedyDefinition> = {
  N: {
    deficit: {
      short: 'Enhance Water element with blue floor tape and water fountain.',
      detail: 'Install 3-inch blue tape along the North skirting and place a recirculating water fountain or brass water bowl. Avoid red and yellow colors.',
    },
    excess: {
      short: 'Balance Water element with green tape strip and broad-leaf plants.',
      detail: 'Apply 3-inch green tape along the skirting to exhaust excessive water flow without demolition. Introduce indoor broad-leaf green plants.',
    },
    chips: [
      {
        label: '🔵 Blue Tape Strip',
        short: 'Install 3-inch blue elemental floor tape.',
        detail: 'Apply 3-inch blue tape along the North baseboard/skirting to strengthen water energy and career opportunities.',
      },
      {
        label: '🌊 Water Fountain',
        short: 'Place clean indoor water fountain on North wall.',
        detail: 'Install a small indoor water fountain with moving water to stimulate continuous financial flow and fresh opportunities.',
      },
      {
        label: '🪴 Green Plants (Exhaust Excess)',
        short: 'Add broad-leaf green plants to balance excess.',
        detail: 'Place natural green plants in ceramic pots to naturally absorb and exhaust excess water element.',
      },
    ],
  },
  NNE: {
    deficit: {
      short: 'Energize Health zone with blue strip and medicine alignment.',
      detail: 'Apply a 3-inch blue or copper floor strip. Position routine family medicines in this sector and illuminate with soft blue night light.',
    },
    excess: {
      short: 'Calm excess health zone with wooden accents and light green tones.',
      detail: 'Use light green wall treatment or natural wood decor to stabilize excessive elemental flow.',
    },
    chips: [
      {
        label: '🔵 Blue Strip + Night Light',
        short: 'Apply blue strip and soft blue LED light.',
        detail: 'Harmonize immunity zone using a blue floor strip and a low-wattage blue night lamp burning 24/7.',
      },
      {
        label: '💊 Medicine Storage',
        short: 'Shift household medicines to NNE zone.',
        detail: 'Store regular medications and health supplements here facing East to promote rapid recovery and vitality.',
      },
      {
        label: '🪵 Wood Element',
        short: 'Introduce light wooden decor to ground energy.',
        detail: 'Place wooden artwork or light bamboo decor to balance excessive activity.',
      },
    ],
  },
  NE: {
    deficit: {
      short: 'Keep zone pristine, open, and light with white marble lotus.',
      detail: 'Ensure Ishanya corner remains free of clutter and heavy storage. Place a white marble lotus or natural quartz crystal to enhance clarity.',
    },
    excess: {
      short: 'Maintain clutter-free sacred openness with soft white lighting.',
      detail: 'Preserve clear mental space with sacred geometrical symbols (Shri Yantra) and avoid heavy furniture.',
    },
    chips: [
      {
        label: '🪷 Marble Lotus / Quartz',
        short: 'Place white marble lotus or clear quartz crystal.',
        detail: 'Amplify divine mental clarity and spiritual harmony with an energized quartz cluster or white marble ornament.',
      },
      {
        label: '🧹 Declutter & Lighten',
        short: 'Remove heavy clutter, iron items, and dustbins.',
        detail: 'Clear all heavy loads, scrap, and dark fixtures to restore cosmic influx from the Northeast.',
      },
      {
        label: '💡 24/7 White LED',
        short: 'Install soft 24/7 white illumination.',
        detail: 'Keep the Ishanya zone brightly and gently illuminated at all times to dispel confusion and lethargy.',
      },
    ],
  },
  ENE: {
    deficit: {
      short: 'Introduce indoor plants and joyful nature artwork.',
      detail: 'Enhance happiness and recreation with green potted plants and vibrant sunrise or green landscape wall art.',
    },
    excess: {
      short: 'Balance with neutral off-white tones and light wood.',
      detail: 'Use neutral pastel shades to moderate excessive frivolity or scattered recreation.',
    },
    chips: [
      {
        label: '🪴 Lush Green Plants',
        short: 'Place lush green indoor plants in green pots.',
        detail: 'Position money plants or bamboo in green ceramic planters along ENE to revive joy and creative rejuvenation.',
      },
      {
        label: '🌅 Sunrise Canvas Art',
        short: 'Hang bright nature landscape on ENE wall.',
        detail: 'Display artwork depicting lush green meadows or a rising sun to invite cheerful rejuvenation.',
      },
    ],
  },
  E: {
    deficit: {
      short: 'Install polished copper Sun plaque at 7 ft height on East wall.',
      detail: 'Fix a polished copper Surya emblem at eye level and apply 3-inch green tape along floor boundary to activate social networks.',
    },
    excess: {
      short: 'Balance East with soft warm lighting and neutral cream accents.',
      detail: 'Offset over-expansion by introducing warm ambient lighting and avoiding oversized mirrors.',
    },
    chips: [
      {
        label: '☀️ Copper Surya Plaque',
        short: 'Mount copper Sun plaque at 7 ft on East wall.',
        detail: 'Install a traditional embossed copper sun symbol to foster influential social connections and societal status.',
      },
      {
        label: '🟢 Green Tape Strip',
        short: 'Apply 3-inch green elemental strip along skirting.',
        detail: 'Embed or tape a 3-inch green strip along the floor edge to anchor wood element growth.',
      },
    ],
  },
  ESE: {
    deficit: {
      short: 'Pacify churning with light cream tones and wooden churning decor.',
      detail: 'Place a traditional wooden butter-churner motif or light cream accents. Strictly avoid mirrors and blue colors here.',
    },
    excess: {
      short: 'Calm over-analysis with earth grounding and yellow tape.',
      detail: 'Apply 3-inch yellow floor tape to curb persistent over-thinking, anxiety, and sleep disruption.',
    },
    chips: [
      {
        label: '🟡 Yellow Floor Strip',
        short: 'Apply 3-inch yellow tape to curb anxiety.',
        detail: 'Neutralize relentless mental churning and emotional agitation by grounding the zone with yellow floor tape.',
      },
      {
        label: '🪵 Wooden Churner Motif',
        short: 'Place decorative wooden churner on shelf.',
        detail: 'Introduce a wooden decorative artifact to channel churning energy into constructive analytical ability.',
      },
    ],
  },
  SE: {
    deficit: {
      short: 'Energize Fire element with 3-inch red floor tape and warm light.',
      detail: 'Apply 3-inch red tape along SE baseboard. Install a zero-watt red/warm LED bulb burning continuously to safeguard cash liquidity.',
    },
    excess: {
      short: 'Cool excessive fire with neutral cream tones and avoid red accents.',
      detail: 'Use soothing off-white or beige wall paint to pacify aggression, temper flare-ups, and sudden expenditures.',
    },
    chips: [
      {
        label: '🔴 Red Floor Strip',
        short: 'Apply 3-inch red tape along SE floor boundary.',
        detail: 'Activate the Agni (Fire) element to restore delayed payments and boost cash liquidity.',
      },
      {
        label: '💡 Zero-Watt Red Lamp',
        short: 'Keep a low-wattage warm/red bulb on 24/7.',
        detail: 'Maintain continuous fire energy in the Southeast corner to secure ongoing business cash-flow.',
      },
      {
        label: '🪙 Copper Wire Embedding',
        short: 'Install copper wire perimeter on floor.',
        detail: 'Embed a pure copper wire inside tile joints to permanently anchor Agni tattva.',
      },
    ],
  },
  SSE: {
    deficit: {
      short: 'Strengthen confidence with a brass lion facing room center.',
      detail: 'Position a solid brass lion figurine looking inward into the house to instill inner strength, courage, and bodily vitality.',
    },
    excess: {
      short: 'Ground excessive force with warm earth tones and neutral decor.',
      detail: 'Neutralize aggressive tendencies with beige, sand, and cream wall furnishings.',
    },
    chips: [
      {
        label: '🦁 Brass Lion Figurine',
        short: 'Place solid brass lion facing center of home.',
        detail: 'Position a cast brass lion on a console table facing inward to radiate unshakeable confidence and physical strength.',
      },
      {
        label: '🔴 Red / Crimson Accents',
        short: 'Add crimson or deep red floor carpet.',
        detail: 'Enhance fire-earth transition with rich maroon or red tapestry along the SSE wall.',
      },
    ],
  },
  S: {
    deficit: {
      short: 'Stabilize Fame & Relaxation with red jasper stones and certificates.',
      detail: 'Hang professional awards, accolades, and certificates in red/gold frames. Add natural red jasper stones on South console.',
    },
    excess: {
      short: 'Balance South with heavy earth pottery and neutral clay tones.',
      detail: 'Place natural earthenware pottery or stone planters to anchor excessive fire energy into grounded peace.',
    },
    chips: [
      {
        label: '🏆 Award / Certificate Gallery',
        short: 'Hang framed awards & brand logos on South wall.',
        detail: 'Showcase personal credentials and honors in elegant gold/red frames to project brand fame and public recognition.',
      },
      {
        label: '🪨 Red Jasper / Pyramids',
        short: 'Install copper pyramids or red jasper crystals.',
        detail: 'Anchor deep restful sleep and societal goodwill with energized red stone pyramids.',
      },
    ],
  },
  SSW: {
    deficit: {
      short: 'Ground disposal sector with 3-inch yellow floor tape.',
      detail: 'Apply 3-inch yellow tape or brass strip across the floor to ensure past baggage and waste are properly released.',
    },
    excess: {
      short: 'Seal excessive drain with 4-inch yellow tape and brass pyramid.',
      detail: 'Apply a 4-inch yellow floor band and install 3 brass pyramids to prevent draining of wealth and vital bodily energy.',
    },
    chips: [
      {
        label: '🟡 Yellow Floor Band',
        short: 'Apply 3-4" yellow floor tape along skirting.',
        detail: 'Seal the zone of expenditure and disposal with yellow tape to stop leakage of hard-earned resources.',
      },
      {
        label: '🪙 Brass Strip Installation',
        short: 'Install heavy brass strip embedded in floor.',
        detail: 'Place a 4mm brass strip flush into the flooring to block drainage of core financial assets.',
      },
    ],
  },
  SW: {
    deficit: {
      short: 'Anchor Earth element with lead/brass pyramids and heavy stone.',
      detail: 'Place heavy solid wood furniture or a natural yellow stone slab. Install brass or lead pyramids in the corner to cement family stability.',
    },
    excess: {
      short: 'Maintain grounded equilibrium with golden ochre tones.',
      detail: 'Use rich earthy hues (beige, yellow, ochre). Strictly prohibit water features, blue shades, and fire in this corner.',
    },
    chips: [
      {
        label: '🪨 Lead / Brass Pyramid',
        short: 'Install 9 lead or brass pyramids in SW corner.',
        detail: 'Reinforce the Nairutya (Earth) sector with lead pyramids to secure marital harmony, skill mastery, and family stability.',
      },
      {
        label: '🖼️ Heavy Yellow Stone Decor',
        short: 'Place heavy solid stone or bronze ornament.',
        detail: 'Add structural weight using heavy natural stone sculpture or solid wooden furniture along SW walls.',
      },
      {
        label: '🟡 Ochre / Beige Wall Paint',
        short: 'Paint SW walls in warm ochre or mustard yellow.',
        detail: 'Surround the sector with grounding earth colors to support the master of the house.',
      },
    ],
  },
  WSW: {
    deficit: {
      short: 'Boost Education & Savings with yellow study accessories and books.',
      detail: 'Position study table with child facing East/North. Place a brass pen-holder, yellow desk pad, and reference books in this zone.',
    },
    excess: {
      short: 'Moderate with white space element and silver accents.',
      detail: 'Balance with clean white and silver accents to prevent obsessive focus on routine savings.',
    },
    chips: [
      {
        label: '📚 Books & Brass Pen-Stand',
        short: 'Store academic books & brass pen holder.',
        detail: 'Activate intellect and retention by arranging study materials and writing instruments in the WSW sector.',
      },
      {
        label: '🟡 Yellow Table Runner',
        short: 'Place yellow runner and globe on desk.',
        detail: 'Use a yellow desk runner and metallic educational globe to inspire high academic achievement.',
      },
    ],
  },
  W: {
    deficit: {
      short: 'Enhance Space element with round white metallic wall clock.',
      detail: 'Install a round stainless steel or silver wall clock. Place an iron or steel locker facing East to accumulate tangible capital gains.',
    },
    excess: {
      short: 'Balance West with soft off-white tones and minimal metallic clutter.',
      detail: 'Keep space orderly with white storage and avoid fiery red/orange shades.',
    },
    chips: [
      {
        label: '⚪ Round Metallic Clock',
        short: 'Hang round white/silver metallic clock on West wall.',
        detail: 'Stimulate business profits and tangible gains with a circular white-dial metallic wall clock.',
      },
      {
        label: '🪙 Steel / Iron Safe',
        short: 'Place cash locker opening towards East/North.',
        detail: 'Position commercial cash box or financial records safe in the West sector to securely retain profits.',
      },
    ],
  },
  WNW: {
    deficit: {
      short: 'Release emotional baggage with a 5-pipe metallic wind chime.',
      detail: 'Hang a hollow 5-rod silver/white wind chime. Keep area clean and well-aerated to facilitate swift recovery from past depression.',
    },
    excess: {
      short: 'Ground excessive low moods with white floor strip and warm light.',
      detail: 'Apply 3-inch white floor tape and illuminate with bright warm lighting to banish recurring melancholy.',
    },
    chips: [
      {
        label: '🎐 5-Pipe Metal Wind Chime',
        short: 'Hang 5-pipe hollow metal wind chime.',
        detail: 'Install a 5-rod silver chime at 7 ft height to circulate stale energy and encourage emotional detoxification.',
      },
      {
        label: '⚪ White Floor Strip',
        short: 'Apply 3-inch white/grey floor tape.',
        detail: 'Define and balance the detox zone using a 3-inch silver or white adhesive strip along the skirting.',
      },
    ],
  },
  NW: {
    deficit: {
      short: 'Energize Support zone with a pair of white galloping horses.',
      detail: 'Place a pair of white ceramic or marble running horses facing inward. Keep banking files and passport in this sector.',
    },
    excess: {
      short: 'Stabilize movement with soft cream lighting and silver accents.',
      detail: 'Introduce soft cream tones and organized white storage to steady helpful mentors and staff support.',
    },
    chips: [
      {
        label: '🐎 White Horses Figurine',
        short: 'Place pair of white running horses facing center.',
        detail: 'Position twin white horses facing inward to attract reliable banking credit, investors, and continuous support.',
      },
      {
        label: '🪙 Silver Coin in Water',
        short: 'Keep silver coin in glass bowl on NW shelf.',
        detail: 'Place a pure silver coin inside a transparent glass bowl with clean water to activate helpful networking.',
      },
    ],
  },
  NNW: {
    deficit: {
      short: 'Harmonize Attraction & Charm with aroma diffusers and pastel blue.',
      detail: 'Introduce essential oil aroma diffusers (rose, jasmine) and display framed romantic couple photographs in soft white frames.',
    },
    excess: {
      short: 'Balance with gentle soft white lighting and uncluttered space.',
      detail: 'Maintain tranquil, tidy ambiance to ensure natural emotional attraction without sensory overload.',
    },
    chips: [
      {
        label: '🌸 Aroma Diffuser (Jasmine/Rose)',
        short: 'Install ultrasonic aroma diffuser with floral oils.',
        detail: 'Disperse natural floral aromas to nurture interpersonal attraction and marital affection.',
      },
      {
        label: '🖼️ Couple Photo in White Frame',
        short: 'Display cheerful couple portrait on NNW wall.',
        detail: 'Hang a framed happy photograph of husband and wife to anchor warmth and physical magnetism.',
      },
    ],
  },
};

/**
 * Standard non-demolition remedies for wrongly placed rooms.
 */
export const STANDARD_ROOM_REMEDIES: Record<
  string,
  Record<string, { short: string; detail: string; chips: QuickRemedyChip[] }>
> = {
  kitchen: {
    NE: {
      short: 'Install 2-inch green marble slab under stove and 3" green tape.',
      detail: 'Place a 2-inch polished green marble slab beneath the gas stove to insulate fire from sacred water energy. Apply 3-inch green tape along kitchen counter boundary.',
      chips: [
        {
          label: '🟩 Green Marble Slab',
          short: 'Place 2-inch green marble under gas stove.',
          detail: 'Separate the cooking fire from the Ishanya water zone with a green marble insulating slab without altering kitchen layout.',
        },
        {
          label: '🟢 Green Tape Boundary',
          short: 'Apply 3-inch green tape around burner counter.',
          detail: 'Apply a continuous 3-inch green floor/counter strip to exhaust conflicting fire-water clashes.',
        },
      ],
    },
    SW: {
      short: 'Place yellow Jaisalmer slab under stove and install brass strip.',
      detail: 'Position a heavy yellow stone slab under cooking burners and install a brass boundary strip to prevent fire from scorching stability.',
      chips: [
        {
          label: '🟨 Yellow Jaisalmer Slab',
          short: 'Place yellow stone slab under gas burners.',
          detail: 'Insulate the Southwest earth sector from cooking heat using a 2-inch natural yellow stone foundation.',
        },
      ],
    },
    N: {
      short: 'Install green marble base and green zero-watt lamp.',
      detail: 'Use a green stone slab under burners and keep a small green night bulb on to protect career wealth from fire destruction.',
      chips: [
        {
          label: '🟩 Green Marble Slab',
          short: 'Place green marble under stove.',
          detail: 'Filter fire-water interaction in North zone with green marble insulation.',
        },
      ],
    },
  },
  toilet: {
    NE: {
      short: 'Seal commode with 4-inch blue/copper tape and brass salt bowl.',
      detail: 'Encircle the toilet commode perimeter with 4-inch blue adhesive tape on floor tiles. Place natural sea salt in a brass bowl and replace weekly.',
      chips: [
        {
          label: '🔵 4-Inch Blue Floor Tape',
          short: 'Surround toilet base with 4-inch blue tape.',
          detail: 'Create an energetic boundary around the toilet base using 4-inch blue tape to isolate negative wastewater drainage without breaking floor tiles.',
        },
        {
          label: '🧂 Sea Salt in Brass Bowl',
          short: 'Keep sea salt bowl inside toilet changed weekly.',
          detail: 'Absorb damp electromagnetic toxicity with raw sea salt placed in a bronze or brass bowl.',
        },
      ],
    },
    SW: {
      short: 'Embed 4-inch brass strip around toilet commode base.',
      detail: 'Install a continuous 4-inch brass strip flush around the WC commode to block the draining of stability, marriage, and core savings.',
      chips: [
        {
          label: '🪙 4-Inch Brass Strip',
          short: 'Embed 4-inch brass strip around commode base.',
          detail: 'Seal the toilet footprint in the Earth zone using an energized brass strip to safeguard marital and financial stability.',
        },
      ],
    },
    SE: {
      short: 'Surround commode with 4-inch red tape to block cash drain.',
      detail: 'Apply 4-inch red floor tape surrounding the toilet pot to insulate fire from drainage.',
      chips: [
        {
          label: '🔴 4-Inch Red Floor Tape',
          short: 'Apply 4-inch red tape around toilet commode.',
          detail: 'Prevent liquidation of emergency cash reserves by isolating the toilet fixture with red elemental tape.',
        },
      ],
    },
  },
  bedroom: {
    ESE: {
      short: 'Align bedhead to South/West and avoid mirrors facing bed.',
      detail: 'Reposition bed so head points towards South. Remove all mirrors directly reflecting the bed to eliminate churning anxiety and restless sleep.',
      chips: [
        {
          label: '🛏️ South Headboard Alignment',
          short: 'Position bedhead towards South wall.',
          detail: 'Re-orient the bedhead against the South wall to restore deep delta-wave sleep and mental tranquility.',
        },
        {
          label: '🪞 Cover Facing Mirrors',
          short: 'Remove or cover mirrors reflecting bed.',
          detail: 'Drape or reposition dressing mirrors that reflect sleeping bodies to prevent restless dreams and nervous fatigue.',
        },
      ],
    },
  },
  mandir: {
    NW: {
      short: 'Orient deities facing East and install copper Swastik.',
      detail: 'Position puja idols on wooden pedestal facing East. Fix an energized copper Swastik above the altar to steady devotion.',
      chips: [
        {
          label: '卐 Copper Swastik Installation',
          
          short: 'Mount energized copper Swastik above altar.',
          detail: 'Install a sacred copper Swastik above the deity shelf to channel serene spiritual focus in the Air zone.',
        },
      ],
    },
  },
};

/**
 * Returns tailored chips for a given finding review item.
 */
export function getQuickChipsForFinding(item: FindingReviewItem): QuickRemedyChip[] {
  if (item.type === 'zone') {
    const def = STANDARD_ZONE_REMEDIES[item.targetCode];
    return def?.chips ?? [
      {
        label: '⚡ Standard Elemental Tape',
        short: `Install 3-inch elemental tape along ${item.targetLabel} skirting.`,
        detail: `Apply 3-inch elemental balancing tape along the floor boundary to harmonize ${item.status} condition without demolition.`,
      },
    ];
  }

  return roomFindingChips(item);
}

/** Exact zone code at the start of a "Kitchen in SSW (62%)" summary, when dominantZone is missing. */
function findingZone(item: FindingReviewItem): string | undefined {
  if (item.dominantZone) return item.dominantZone.toUpperCase();
  const m = item.summary.match(/\bin ([NESW]{1,3})\b/);
  return m && (ZONE_CODES as readonly string[]).includes(m[1]) ? m[1] : undefined;
}

/**
 * Remedy chips for a room finding, for every room type and zone of the MahaVastu Ch. 6 reference:
 * one "shift to" chip per zone the manual favours for that room type (each citing the effect there),
 * the staircase rotation for the current zone, then any hand-written non-demolition chips for the
 * exact room type + zone. A generic chip only when the room type is unknown to the reference.
 */
export function roomFindingChips(item: FindingReviewItem): QuickRemedyChip[] {
  const corpus = getDefaultRoomZoneCorpus();
  const roomName = item.roomName || item.targetLabel;
  const typeKey = resolveRoomTypeKey(corpus, item.roomType, roomName);
  const zone = findingZone(item);
  const chips: QuickRemedyChip[] = [];
  const rt = typeKey ? corpus.roomTypes.find(r => r.key === typeKey) : undefined;

  if (rt) {
    const cite = (page: number) => formatRuleSource({ file: sourceFileForPage(corpus, page), page });
    const current = zone ? rt.zones[zone] : undefined;

    if (rt.key === 'staircase' && zone && current?.rotation) {
      chips.push({
        label: `↻ Stairs ${current.rotation} in ${zone}`,
        short: `Make the ${roomName} turn ${current.rotation} (it is in the ${zone} zone).`,
        detail: `${current.effect} (MahaVastu, ${cite(current.page)})`,
      });
    }

    const favoured = (item.recommendedZones?.length ? item.recommendedZones : ZONE_CODES.filter(z => rt.zones[z].verdict === 'ideal'))
      .map(z => z.toUpperCase())
      .filter(z => z !== zone && rt.zones[z]);
    for (const z of favoured) {
      const e = rt.zones[z];
      chips.push({
        label: `🧭 Shift to ${z}`,
        short: `Shift the ${roomName} to the ${z} zone.`,
        detail: `${rt.label} in ${z}: ${e.effect}${e.idealFor ? ` Suits puja of ${e.idealFor}.` : ''} (MahaVastu, ${cite(e.page)})`,
      });
    }
  }

  // Hand-written non-demolition treatments, only for the exact room type and zone.
  const legacyKey = typeKey === 'puja' ? 'mandir' : typeKey;
  const handWritten = legacyKey && zone ? STANDARD_ROOM_REMEDIES[legacyKey]?.[zone] : undefined;
  if (handWritten) chips.push(...handWritten.chips);

  if (chips.length === 0) {
    chips.push({
      label: '⚡ Non-Invasive Energy Rectification',
      short: `Apply non-demolition color & metal remedial boundary for ${item.targetLabel}.`,
      detail: `Install perimeter color tape / metallic wire along floor boundary to isolate conflicting zonal energies without civil work.`,
    });
  }
  return chips;
}

/**
 * Automatically populates ALL placeholder fields in a review state with
 * professional, authentic classical Vastu remedies in a single click.
 */
export function autoFillAllStandardRemedies(
  reviewState: ConsultantReviewState
): { updatedState: ConsultantReviewState; filledCount: number } {
  let filledCount = 0;
  const updatedFindings: Record<string, FindingReviewItem> = {};

  for (const [id, item] of Object.entries(reviewState.findings)) {
    const isPlaceholder =
      !item.shortText ||
      item.shortText.includes('PLACEHOLDER') ||
      !item.detailText ||
      item.detailText.includes('PLACEHOLDER');

    if (!isPlaceholder) {
      updatedFindings[id] = item;
      continue;
    }

    if (item.type === 'zone') {
      const zoneDef = STANDARD_ZONE_REMEDIES[item.targetCode];
      const isExcess = item.status?.toLowerCase() === 'excess';
      const remedy = zoneDef ? (isExcess ? zoneDef.excess : zoneDef.deficit) : null;

      if (remedy) {
        filledCount++;
        updatedFindings[id] = {
          ...item,
          shortText: remedy.short,
          detailText: remedy.detail,
          consultantNotes: item.consultantNotes || 'Standard classical Pancha-Tattva protocol applied.',
        };
        continue;
      }
    } else if (item.type === 'room') {
      // Room finding: hand-written treatment for the exact room type + zone, else the first
      // reference chip (relocation / stair rotation from the MahaVastu manual).
      const corpus = getDefaultRoomZoneCorpus();
      const typeKey = resolveRoomTypeKey(corpus, item.roomType, item.roomName || item.targetLabel);
      const legacyKey = typeKey === 'puja' ? 'mandir' : typeKey;
      const zone = findingZone(item);
      const handWritten = legacyKey && zone ? STANDARD_ROOM_REMEDIES[legacyKey]?.[zone] : undefined;
      const reference = typeKey ? roomFindingChips(item)[0] : undefined;
      const pick = handWritten ?? reference;
      if (pick) {
        filledCount++;
        updatedFindings[id] = {
          ...item,
          shortText: pick.short,
          detailText: pick.detail,
          consultantNotes:
            item.consultantNotes ||
            (handWritten ? 'Option B non-invasive treatment selected.' : 'Per the MahaVastu course manual (Ch. 6).'),
        };
        continue;
      }
    }

    // Generic fallback for any remaining item
    filledCount++;
    updatedFindings[id] = {
      ...item,
      shortText: `Apply non-invasive elemental color/metal strip treatment for ${item.targetLabel}.`,
      detailText: `Install perimeter color tape / metallic wire along floor boundary to isolate conflicting energies without civil demolition.`,
      consultantNotes: item.consultantNotes || 'Non-invasive treatment protocol.',
    };
  }

  return {
    updatedState: {
      ...reviewState,
      reviewerName: reviewState.reviewerName || 'Senior Vastu Consultant',
      generalNotes:
        reviewState.generalNotes ||
        'All remedial recommendations in this report follow non-demolition, non-invasive classical Vastu Shastra principles. Elemental tape and metal wire installations should be executed along the floor joints to harmonize energy flow without altering architectural structure.',
      findings: updatedFindings,
    },
    filledCount,
  };
}
