import { describe, expect, it } from 'vitest';
import {
  buildWhatsAppUrl,
  dateInputToIso,
  formatBillShareText,
  getBillDisplayTitle,
  toDateInputValue,
} from './share';
import type { BillWithItems } from '../types/database';

describe('share & date utilities', () => {
  const sampleBill: BillWithItems = {
    id: 'bill-1',
    user_id: 'user-1',
    title: 'Morning Order',
    total: '259.50',
    created_at: '2026-12-29T06:30:00.000Z',
    bill_items: [
      {
        id: 'item-1',
        bill_id: 'bill-1',
        product_id: 'p-1',
        product_name: 'Sample Brand (10 wali)',
        unit_price: '100.00',
        qty: 2,
        amount: '200.00',
      },
      {
        id: 'item-2',
        bill_id: 'bill-1',
        product_id: null,
        product_name: 'Deleted Item (5 wali)',
        unit_price: '19.83',
        qty: 3,
        amount: '59.49',
      },
    ],
  };

  it('formats share text cleanly with line items and grand total', () => {
    const text = formatBillShareText(sampleBill);
    expect(text).toContain('Stock Bill: Morning Order');
    expect(text).toContain('Sample Brand (10 wali)');
    expect(text).toContain('2 × ₹100 = ₹200');
    expect(text).toContain('Deleted Item (5 wali)');
    expect(text).toContain('3 × ₹19.83 = ₹59.49');
    expect(text).toContain('Items: 2  |  Total Qty: 5');
    expect(text).toContain('GRAND TOTAL: ₹259.50');
  });

  it('formats share text cleanly without prices when includePrices is false', () => {
    const text = formatBillShareText(sampleBill, { includePrices: false });
    expect(text).toContain('Stock Bill: Morning Order');
    expect(text).toContain('1. Sample Brand (10 wali) — Qty: 2');
    expect(text).toContain('2. Deleted Item (5 wali) — Qty: 3');
    expect(text).toContain('Items: 2  |  Total Qty: 5');
    expect(text).not.toContain('₹');
    expect(text).not.toContain('GRAND TOTAL');
    expect(text).not.toContain('259.50');
    expect(text).not.toContain('19.83');
  });

  it('builds a valid WhatsApp share URL', () => {
    const text = formatBillShareText(sampleBill);
    const url = buildWhatsAppUrl(text);
    expect(url.startsWith('https://wa.me/?text=')).toBe(true);
    expect(decodeURIComponent(url.replace('https://wa.me/?text=', ''))).toBe(text);
  });

  it('falls back to a dated display title when title is empty', () => {
    const display = getBillDisplayTitle({ title: '  ', created_at: '2026-12-29T06:30:00.000Z' });
    expect(display).toContain('Stock Bill —');
  });

  it('round-trips local YYYY-MM-DD dates without shifting the day', () => {
    const iso = dateInputToIso('2026-08-15');
    expect(toDateInputValue(iso)).toBe('2026-08-15');
  });
});
