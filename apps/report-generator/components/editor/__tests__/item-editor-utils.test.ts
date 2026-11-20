import { describe, it, expect } from 'vitest';
import { getNextItemBadgeAndLabel } from '../item-editor-utils';
import type { ItemMarker } from '../../../lib/vastu-engine/report-v2.types';

describe('Item Editor Utilities', () => {
  it('generates auto badges and labels for sequential items', () => {
    const existing: ItemMarker[] = [];

    // Entrance
    const e1 = getNextItemBadgeAndLabel('entrance', existing);
    expect(e1.badge).toBe('E');
    expect(e1.label).toBe('Main Entrance');

    // Mandir
    const m1 = getNextItemBadgeAndLabel('mandir', existing);
    expect(m1.badge).toBe('M');
    expect(m1.label).toBe('Mandir / Pooja');

    // Kitchen
    const k1 = getNextItemBadgeAndLabel('kitchen', existing);
    expect(k1.badge).toBe('K');
    expect(k1.label).toBe('Kitchen Burner');

    // Toilets sequential
    const t1 = getNextItemBadgeAndLabel('toilet', existing);
    expect(t1.badge).toBe('T1');
    expect(t1.label).toBe('Toilet 1');

    const withT1: ItemMarker[] = [
      {
        id: '1',
        itemType: 'toilet',
        badge: 'T1',
        label: 'Toilet 1',
        geometry: { type: 'point', point: { x: 0, y: 0 } },
      },
    ];
    const t2 = getNextItemBadgeAndLabel('toilet', withT1);
    expect(t2.badge).toBe('T2');
    expect(t2.label).toBe('Toilet 2');

    // Bedrooms sequential (OB1, OB2...)
    const ob1 = getNextItemBadgeAndLabel('bedroom', existing);
    expect(ob1.badge).toBe('OB1');
    expect(ob1.label).toBe('Other Bedroom 1');

    const withOB1: ItemMarker[] = [
      {
        id: '2',
        itemType: 'bedroom',
        badge: 'OB1',
        label: 'Other Bedroom 1',
        geometry: { type: 'point', point: { x: 0, y: 0 } },
      },
    ];
    const ob2 = getNextItemBadgeAndLabel('bedroom', withOB1);
    expect(ob2.badge).toBe('OB2');
    expect(ob2.label).toBe('Other Bedroom 2');
  });
});
