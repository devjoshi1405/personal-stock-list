import type { BillWithItems } from '../types/database';
import { dbPriceToPaise, formatINR } from './money';

const dateFormatter = new Intl.DateTimeFormat('en-IN', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

export function formatBillDate(isoOrDate: string): string {
  const date = new Date(isoOrDate);
  if (Number.isNaN(date.getTime())) return isoOrDate;
  return dateFormatter.format(date);
}

/**
 * Returns local YYYY-MM-DD for <input type="date">.
 */
export function toDateInputValue(isoString?: string): string {
  const date = isoString ? new Date(isoString) : new Date();
  if (Number.isNaN(date.getTime())) {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Returns local YYYY-MM-DD for <input type="date">, shifted by daysOffset from today.
 */
export function offsetDateInputValue(daysOffset: number): string {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + daysOffset);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Returns "Today", "Tomorrow", "Day after", or null for any YYYY-MM-DD or ISO date string.
 */
export function getRelativeDateLabel(dateStrOrIso: string): string | null {
  const targetStr = /^\d{4}-\d{2}-\d{2}$/.test(dateStrOrIso.trim())
    ? dateStrOrIso.trim()
    : toDateInputValue(dateStrOrIso);

  if (targetStr === offsetDateInputValue(0)) return 'Today';
  if (targetStr === offsetDateInputValue(1)) return 'Tomorrow';
  if (targetStr === offsetDateInputValue(2)) return 'Day after';
  return null;
}

/**
 * Formats YYYY-MM-DD or ISO date string as a short label (e.g. "30 Dec").
 */
export function formatShortDate(dateStrOrIso: string): string {
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(dateStrOrIso.trim())
    ? dateInputToIso(dateStrOrIso)
    : dateStrOrIso;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return dateStrOrIso;
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
  }).format(date);
}

/**
 * Converts a local YYYY-MM-DD date input string into an ISO timestamp
 * without shifting days across timezones (e.g., IST UTC+5:30).
 */
export function dateInputToIso(dateStr: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return new Date().toISOString();

  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);

  const now = new Date();
  const isToday =
    now.getFullYear() === year && now.getMonth() === month && now.getDate() === day;

  const target = isToday
    ? now
    : new Date(year, month, day, 12, 0, 0, 0);

  return target.toISOString();
}

export function getBillDisplayTitle(bill: { title: string; created_at: string }): string {
  const cleanTitle = bill.title.trim();
  return cleanTitle || `Stock Bill — ${formatBillDate(bill.created_at)}`;
}

export interface FormatBillShareOptions {
  includePrices?: boolean;
}

export function formatBillShareText(
  bill: BillWithItems,
  options?: FormatBillShareOptions
): string {
  const includePrices = options?.includePrices ?? true;
  const heading = bill.title.trim() ? `Stock Bill: ${bill.title.trim()}` : 'Stock Bill';
  const dateLine = `Date: ${formatBillDate(bill.created_at)}`;
  const separator = '--------------------------------';

  const itemLines = bill.bill_items.map((item, idx) => {
    if (!includePrices) {
      return `${idx + 1}. ${item.product_name} — Qty: ${item.qty}`;
    }
    const unitPaise = dbPriceToPaise(item.unit_price);
    const amountPaise = dbPriceToPaise(item.amount);
    return `${idx + 1}. ${item.product_name}\n   ${item.qty} × ${formatINR(unitPaise)} = ${formatINR(amountPaise)}`;
  });

  const totalQty = bill.bill_items.reduce((sum, item) => sum + item.qty, 0);
  const footerLines = [`Items: ${bill.bill_items.length}  |  Total Qty: ${totalQty}`];

  if (includePrices) {
    const totalPaise = dbPriceToPaise(bill.total);
    footerLines.push(`GRAND TOTAL: ${formatINR(totalPaise)}`);
  }

  return [
    heading,
    dateLine,
    separator,
    ...itemLines,
    separator,
    ...footerLines,
  ].join('\n');
}

export function buildWhatsAppUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below for restricted webviews or non-HTTPS origins
    }
  }

  if (typeof document === 'undefined') return false;

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
