/**
 * Exact integer-paise money utilities.
 * All calculations avoid floating-point arithmetic so ₹ totals are always exact.
 */

const DECIMAL_PRICE_PATTERN = /^\d+(?:\.\d{1,2})?$/;
const WHOLE_QTY_PATTERN = /^\d+$/;
const MAX_PAISE = 999_999_999_99; // ₹999,999,999.99 (fits numeric(12,2))

const inrFormatterWithDecimals = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const inrFormatterWhole = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/**
 * Parse a user-entered or database price string/number into integer paise.
 * Returns null if invalid, negative, or has more than 2 decimal places.
 */
export function parsePriceToPaise(input: string | number): number | null {
  if (typeof input === 'number') {
    if (!Number.isFinite(input) || input < 0) return null;
    // Format carefully to avoid scientific notation or float artifacts
    const normalized = input.toFixed(2);
    return parsePriceToPaise(normalized);
  }

  const trimmed = input.trim().replaceAll(',', '');
  if (!trimmed || !DECIMAL_PRICE_PATTERN.test(trimmed)) {
    return null;
  }

  const [rupeesPart, paisePart = ''] = trimmed.split('.');
  const rupees = Number(rupeesPart);
  const paise = Number(paisePart.padEnd(2, '0'));
  const totalPaise = rupees * 100 + paise;

  if (!Number.isSafeInteger(totalPaise) || totalPaise < 0 || totalPaise > MAX_PAISE) {
    return null;
  }

  return totalPaise;
}

/**
 * Parse a database numeric/string price safely, defaulting to 0 if malformed.
 */
export function dbPriceToPaise(value: string | number | null | undefined): number {
  if (value === null || value === undefined) return 0;
  return parsePriceToPaise(value) ?? 0;
}

/**
 * Convert integer paise to an exact 2-decimal string suitable for Postgres numeric(12,2).
 */
export function paiseToDecimalString(paise: number): string {
  if (!Number.isSafeInteger(paise) || paise < 0) {
    throw new Error('Amount must be a non-negative integer in paise.');
  }
  const rupees = Math.floor(paise / 100);
  const rem = paise % 100;
  return `${rupees}.${String(rem).padStart(2, '0')}`;
}

/**
 * Format integer paise for pre-filling an HTML price input (e.g. "120" or "12.50").
 */
export function paiseToInputString(paise: number): string {
  if (!Number.isSafeInteger(paise) || paise < 0) return '';
  if (paise % 100 === 0) return String(paise / 100);
  return paiseToDecimalString(paise);
}

/**
 * Parse a whole-number quantity string.
 * Empty string returns 0; negative values or decimals return null.
 */
export function parseWholeQty(input: string): number | null {
  const trimmed = input.trim();
  if (trimmed === '') return 0;
  if (!WHOLE_QTY_PATTERN.test(trimmed)) return null;

  const qty = Number(trimmed);
  if (!Number.isSafeInteger(qty) || qty < 0 || qty > 999_999) {
    return null;
  }
  return qty;
}

/**
 * Calculate line amount in integer paise: unitPricePaise * qty.
 */
export function calculateLineAmountPaise(unitPricePaise: number, qty: number): number {
  if (!Number.isSafeInteger(unitPricePaise) || unitPricePaise < 0) {
    throw new Error('Price cannot be negative.');
  }
  if (!Number.isSafeInteger(qty) || qty < 0) {
    throw new Error('Quantity must be a non-negative whole number.');
  }
  const amount = unitPricePaise * qty;
  if (!Number.isSafeInteger(amount)) {
    throw new Error('Amount is too large to calculate safely.');
  }
  return amount;
}

/**
 * Sum line amounts in integer paise.
 */
export function calculateTotalPaise(
  items: ReadonlyArray<{ unit_price_paise: number; qty: number }>
): number {
  let total = 0;
  for (const item of items) {
    total += calculateLineAmountPaise(item.unit_price_paise, item.qty);
    if (!Number.isSafeInteger(total)) {
      throw new Error('Total is too large to calculate safely.');
    }
  }
  return total;
}

/**
 * Format integer paise in Indian rupee format (e.g. "₹1,234" or "₹1,234.50").
 */
export function formatINR(
  paise: number,
  options?: { alwaysShowDecimals?: boolean }
): string {
  const safePaise = Number.isSafeInteger(paise) ? Math.max(0, paise) : 0;
  const amount = safePaise / 100;
  const showDecimals = options?.alwaysShowDecimals || safePaise % 100 !== 0;
  return `₹${showDecimals ? inrFormatterWithDecimals.format(amount) : inrFormatterWhole.format(amount)}`;
}
