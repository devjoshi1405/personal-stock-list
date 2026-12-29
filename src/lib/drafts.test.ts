import { describe, expect, it } from 'vitest';
import {
  createDraftList,
  createInitialDraftStore,
  getDraftItemCount,
  getDraftListLabel,
  getDraftStorageKey,
} from './drafts';
import { getRelativeDateLabel, offsetDateInputValue } from './share';

describe('multi-list drafts & relative dates', () => {
  it('computes relative date labels accurately', () => {
    expect(getRelativeDateLabel(offsetDateInputValue(0))).toBe('Today');
    expect(getRelativeDateLabel(offsetDateInputValue(1))).toBe('Tomorrow');
    expect(getRelativeDateLabel(offsetDateInputValue(2))).toBe('Day after');
    expect(getRelativeDateLabel(offsetDateInputValue(5))).toBeNull();
  });

  it('labels drafts using title first, then relative date, then short date', () => {
    const titled = createDraftList({ title: 'Shop Morning', date: offsetDateInputValue(1) });
    expect(getDraftListLabel(titled)).toBe('Shop Morning');

    const tomorrow = createDraftList({ date: offsetDateInputValue(1) });
    expect(getDraftListLabel(tomorrow)).toBe('Tomorrow');

    const dayAfter = createDraftList({ date: offsetDateInputValue(2) });
    expect(getDraftListLabel(dayAfter)).toBe('Day after');

    const later = createDraftList({ date: '2027-01-15' });
    expect(getDraftListLabel(later)).toContain('Jan');
  });

  it('creates independent draft lists and counts only positive-qty items', () => {
    const store = createInitialDraftStore();
    expect(store.lists).toHaveLength(1);
    expect(store.activeId).toBe(store.lists[0].id);

    const list = createDraftList({
      title: 'Tomorrow Order',
      date: offsetDateInputValue(1),
      items: {
        a: { key: 'a', product_id: '1', product_name: 'A', unit_price_paise: 1000, qty: 2 },
        b: { key: 'b', product_id: '2', product_name: 'B', unit_price_paise: 500, qty: 0 },
      },
    });
    expect(getDraftItemCount(list)).toBe(1);
    expect(getDraftStorageKey('user-1')).toBe('stock-bill:drafts:v1:user-1');
  });
});
