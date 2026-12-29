import { useState } from 'react';
import {
  Calendar,
  Copy,
  Files,
  MessageCircle,
  Pencil,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import { dbPriceToPaise, formatINR } from '../lib/money';
import {
  buildWhatsAppUrl,
  copyTextToClipboard,
  formatBillDate,
  formatBillShareText,
  getBillDisplayTitle,
} from '../lib/share';
import type { BillWithItems } from '../types/database';
import { ConfirmDialog } from './ConfirmDialog';

interface BillDetailModalProps {
  bill: BillWithItems | null;
  onClose: () => void;
  onEdit: (bill: BillWithItems) => void;
  onDuplicate: (bill: BillWithItems) => void;
  onDelete: (id: string) => Promise<{ error: string | null }>;
  onPrint: (bill: BillWithItems) => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function BillDetailModal({
  bill,
  onClose,
  onEdit,
  onDuplicate,
  onDelete,
  onPrint,
  onToast,
}: BillDetailModalProps) {
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (!bill) return null;

  const totalPaise = dbPriceToPaise(bill.total);
  const totalQty = bill.bill_items.reduce((sum, item) => sum + item.qty, 0);
  const shareText = formatBillShareText(bill);

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(shareText);
    if (ok) {
      onToast('success', 'Bill copied as text.');
    } else {
      onToast('error', 'Could not copy automatically. Please try again.');
    }
  };

  const handleWhatsApp = () => {
    window.open(buildWhatsAppUrl(shareText), '_blank', 'noopener,noreferrer');
  };

  const handleConfirmDelete = async () => {
    setDeleting(true);
    try {
      const res = await onDelete(bill.id);
      if (res.error) {
        onToast('error', res.error);
        return;
      }
      onToast('success', 'Bill deleted.');
      setConfirmDeleteOpen(false);
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <div
        className="no-print fixed inset-0 z-40 flex items-end justify-center bg-slate-900/50 backdrop-blur-[2px] sm:items-center sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bill-detail-title"
        onClick={onClose}
      >
        <div
          className="flex max-h-[90dvh] w-full max-w-lg flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-5 pb-4">
            <div className="min-w-0">
              <h2
                id="bill-detail-title"
                className="truncate text-lg font-bold text-slate-900"
              >
                {getBillDisplayTitle(bill)}
              </h2>
              <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <Calendar className="h-3.5 w-3.5" />
                {formatBillDate(bill.created_at)} · {bill.bill_items.length}{' '}
                {bill.bill_items.length === 1 ? 'item' : 'items'} · {totalQty} qty
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Items table */}
          <div className="flex-1 overflow-y-auto px-5 py-3">
            <ul className="divide-y divide-slate-100">
              {bill.bill_items.map((item) => {
                const unitPaise = dbPriceToPaise(item.unit_price);
                const amountPaise = dbPriceToPaise(item.amount);
                return (
                  <li key={item.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900">{item.product_name}</p>
                      <p className="tabular-nums mt-0.5 text-xs text-slate-500">
                        {item.qty} × {formatINR(unitPaise)}
                        {item.product_id === null && (
                          <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                            Saved snapshot
                          </span>
                        )}
                      </p>
                    </div>
                    <span className="tabular-nums shrink-0 text-sm font-bold text-slate-900">
                      {formatINR(amountPaise)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Footer: total + share + manage actions */}
          <div className="border-t border-slate-100 bg-slate-50/70 p-5 pt-4 rounded-b-3xl safe-pb space-y-3">
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-semibold text-slate-600">Grand Total</span>
              <span className="tabular-nums text-2xl font-extrabold text-teal-800">
                {formatINR(totalPaise)}
              </span>
            </div>

            {/* Share row */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 shadow-2xs transition hover:bg-slate-50"
              >
                <Copy className="h-4 w-4 text-slate-600" />
                Copy Text
              </button>
              <button
                type="button"
                onClick={handleWhatsApp}
                className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-xs font-semibold text-white shadow-2xs transition hover:bg-emerald-700"
              >
                <MessageCircle className="h-4 w-4" />
                WhatsApp
              </button>
              <button
                type="button"
                onClick={() => onPrint(bill)}
                className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 shadow-2xs transition hover:bg-slate-50"
              >
                <Printer className="h-4 w-4 text-slate-600" />
                Print / PDF
              </button>
            </div>

            {/* Manage row */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEdit(bill);
                }}
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-teal-700 text-xs font-semibold text-white transition hover:bg-teal-800"
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onDuplicate(bill);
                }}
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-teal-200 bg-teal-50 text-xs font-semibold text-teal-800 transition hover:bg-teal-100"
              >
                <Files className="h-3.5 w-3.5" />
                Duplicate
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 text-xs font-semibold text-rose-700 transition hover:bg-rose-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete
              </button>
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete saved bill?"
        description={`"${getBillDisplayTitle(bill)}" will be permanently deleted. This cannot be undone.`}
        confirmLabel="Delete Bill"
        destructive
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          if (!deleting) setConfirmDeleteOpen(false);
        }}
      />
    </>
  );
}
