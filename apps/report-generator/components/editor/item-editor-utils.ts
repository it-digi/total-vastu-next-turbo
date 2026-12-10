import type { ItemMarker, ItemSurfaceColors } from '../../lib/vastu-engine/report-v2.types';

/**
 * Returns the next automatic badge and default label for a new item.
 * Badges:
 * - Entrance: "E" (or E2, E3 if multiple)
 * - Mandir: "M" (or M2, M3)
 * - Kitchen: "K" (or K2, K3)
 * - Toilet: "T1", "T2", "T3"...
 * - Bedroom: "OB1", "OB2", "OB3"... (Other Bedroom 1..n)
 * - Other: "O1", "O2"...
 */
export function getNextItemBadgeAndLabel(
  itemType: ItemMarker['itemType'],
  existingItems: ItemMarker[]
): { badge: string; label: string } {
  const matches = existingItems.filter(it => it.itemType === itemType);

  if (itemType === 'entrance') {
    if (matches.length === 0) return { badge: 'E', label: 'Main Entrance' };
    return { badge: `E${matches.length + 1}`, label: `Entrance ${matches.length + 1}` };
  }

  if (itemType === 'mandir') {
    if (matches.length === 0) return { badge: 'M', label: 'Mandir / Pooja' };
    return { badge: `M${matches.length + 1}`, label: `Mandir ${matches.length + 1}` };
  }

  if (itemType === 'kitchen') {
    if (matches.length === 0) return { badge: 'K', label: 'Kitchen Burner' };
    return { badge: `K${matches.length + 1}`, label: `Kitchen ${matches.length + 1}` };
  }

  if (itemType === 'toilet') {
    const nextNum = matches.length + 1;
    return { badge: `T${nextNum}`, label: `Toilet ${nextNum}` };
  }

  if (itemType === 'bedroom') {
    const nextNum = matches.length + 1;
    return { badge: `OB${nextNum}`, label: `Other Bedroom ${nextNum}` };
  }

  const nextNum = matches.length + 1;
  return { badge: `O${nextNum}`, label: `Item ${nextNum}` };
}

/** Standard colors available for surfaces in Report v2 */
export const AVAILABLE_SURFACE_COLORS = [
  'Off-white',
  'White',
  'Cream',
  'Light Yellow',
  'Yellow',
  'Mustard',
  'Light Green',
  'Green',
  'Olive Green',
  'Light Blue',
  'Blue',
  'Navy Blue',
  'Grey',
  'Charcoal',
  'Black',
  'Red',
  'Terracotta',
  'Brown',
  'Beige',
  'Orange',
  'Peach',
  'Pink',
];
