import { describe, expect, it } from 'vitest';
import {
  calculateLineAmountPaise,
  calculateTotalPaise,
  dbPriceToPaise,
  formatINR,
  paiseToDecimalString,
  paiseToInputString,
  parsePriceToPaise,
  parseWholeQty,
} from './money';
import { formatProductDisplayName, normalizeProductKey } from '../types/database';

describe('money utilities (exact integer paise)', () => {
  it('parses decimal prices cleanly without floating-point errors', () => {
    expect(parsePriceToPaise('0')).toBe(0);
    expect(parsePriceToPaise('0.1')).toBe(10);
    expect(parsePriceToPaise('0.20')).toBe(20);
    expect(parsePriceToPaise('19.99')).toBe(1999);
    expect(parsePriceToPaise('1,234.50')).toBe(123450);
    expect(parsePriceToPaise(' 100 ')).toBe(10000);
    expect(parsePriceToPaise(19.99)).toBe(1999);
  });

  it('rejects negative, malformed, and >2 decimal prices', () => {
    expect(parsePriceToPaise('')).toBeNull();
    expect(parsePriceToPaise('-10')).toBeNull();
    expect(parsePriceToPaise('-0.01')).toBeNull();
    expect(parsePriceToPaise('12.345')).toBeNull();
    expect(parsePriceToPaise('abc')).toBeNull();
    expect(parsePriceToPaise(-5)).toBeNull();
    expect(parsePriceToPaise(Number.NaN)).toBeNull();
    expect(parsePriceToPaise(Number.POSITIVE_INFINITY)).toBeNull();
  });

  it('handles classic floating-point edge cases exactly', () => {
    const p1 = parsePriceToPaise('0.10')!;
    const p2 = parsePriceToPaise('0.20')!;
    expect(calculateTotalPaise([{ unit_price_paise: p1, qty: 1 }, { unit_price_paise: p2, qty: 1 }])).toBe(30);
    expect(paiseToDecimalString(30)).toBe('0.30');

    const nineteenNinetyNine = parsePriceToPaise('19.99')!;
    expect(calculateLineAmountPaise(nineteenNinetyNine, 3)).toBe(5997);
    expect(paiseToDecimalString(5997)).toBe('59.97');

    // Classic 1.15 * 100 = 114.99999999999999 in IEEE 754 float
    expect(parsePriceToPaise('1.15')).toBe(115);
    expect(calculateLineAmountPaise(115, 7)).toBe(805);
    expect(paiseToDecimalString(805)).toBe('8.05');
  });

  it('parses whole-number quantities only', () => {
    expect(parseWholeQty('')).toBe(0);
    expect(parseWholeQty('0')).toBe(0);
    expect(parseWholeQty('12')).toBe(12);
    expect(parseWholeQty(' 5 ')).toBe(5);
    expect(parseWholeQty('-1')).toBeNull();
    expect(parseWholeQty('1.5')).toBeNull();
    expect(parseWholeQty('2a')).toBeNull();
  });

  it('throws when calculating with negative price or quantity', () => {
    expect(() => calculateLineAmountPaise(-10, 2)).toThrow();
    expect(() => calculateLineAmountPaise(100, -1)).toThrow();
    expect(() => calculateLineAmountPaise(100, 1.5)).toThrow();
  });

  it('formats INR currency in Indian numbering', () => {
    expect(formatINR(0)).toBe('₹0');
    expect(formatINR(125000)).toBe('₹1,250');
    expect(formatINR(125050)).toBe('₹1,250.50');
    expect(formatINR(10000000)).toBe('₹1,00,000');
    expect(formatINR(500, { alwaysShowDecimals: true })).toBe('₹5.00');
  });

  it('converts paise to input and DB strings cleanly', () => {
    expect(paiseToInputString(12000)).toBe('120');
    expect(paiseToInputString(1250)).toBe('12.50');
    expect(dbPriceToPaise('45.00')).toBe(4500);
    expect(dbPriceToPaise(null)).toBe(0);
  });

  it('normalizes product duplicate keys case-insensitively and trimmed', () => {
    expect(normalizeProductKey('  Item A ', ' 10 Wali ')).toBe(
      normalizeProductKey('item a', '10 wali')
    );
    expect(normalizeProductKey('Item A', '5 wali')).not.toBe(
      normalizeProductKey('Item A', '10 wali')
    );
    expect(formatProductDisplayName('Item A', '10 wali')).toBe('Item A (10 wali)');
    expect(formatProductDisplayName('Item A', '')).toBe('Item A');
  });
});
