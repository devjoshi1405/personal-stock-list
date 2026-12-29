import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  ChevronRight,
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { dbPriceToPaise, formatINR } from '../lib/money';
import { formatBillDate, getBillDisplayTitle, getRelativeDateLabel } from '../lib/share';
import type { BillWithItems } from '../types/database';

interface BillsPageProps {
  bills: BillWithItems[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onSelectBill: (bill: BillWithItems) => void;
  onStartNewBill: () => void;
}

export function BillsPage({
  bills,
  loading,
  error,
  onRefresh,
  onSelectBill,
  onStartNewBill,
}: BillsPageProps) {
  const [search, setSearch] = useState('');

  const filteredBills = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return bills;
    return bills.filter((bill) => {
      const title = getBillDisplayTitle(bill).toLowerCase();
      const dateStr = formatBillDate(bill.created_at).toLowerCase();
      return (
        title.includes(query) ||
        dateStr.includes(query) ||
        bill.bill_items.some((item) => item.product_name.toLowerCase().includes(query))
      );
    });
  }, [bills, search]);

  return (
    <div className="space-y-4 pb-28">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900">Saved Bills</h2>
          <p className="text-xs text-slate-500">
            {bills.length} {bills.length === 1 ? 'bill' : 'bills'} saved
          </p>
        </div>
        <button
          type="button"
          onClick={onStartNewBill}
          className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-800"
        >
          <Plus className="h-4.5 w-4.5" />
          New Bill
        </button>
      </div>

      {/* Search */}
      {bills.length > 0 && (
        <div className="sticky top-[57px] z-20 -mx-4 bg-[#f6f5f1]/95 px-4 py-2 backdrop-blur-sm">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by bill name, date, or item..."
              className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-10 text-sm text-slate-900 shadow-xs outline-none transition placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Error */}
      {error && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-rose-100 px-2.5 py-1 text-xs font-semibold text-rose-900 hover:bg-rose-200"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      )}

      {/* States */}
      {loading && bills.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-slate-200/80 bg-white py-14 text-slate-500">
          <Loader2 className="h-6 w-6 animate-spin text-teal-700" />
          <p className="mt-2.5 text-sm font-medium">Loading saved bills...</p>
        </div>
      ) : bills.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
            <FileText className="h-7 w-7" />
          </div>
          <h3 className="mt-4 text-base font-bold text-slate-900">No saved bills yet</h3>
          <p className="mt-1 max-w-xs text-sm text-slate-500">
            Create a stock bill, enter quantities, and save it here to view, edit, or share anytime.
          </p>
          <button
            type="button"
            onClick={onStartNewBill}
            className="mt-5 inline-flex h-11 items-center gap-1.5 rounded-xl bg-teal-700 px-5 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-800"
          >
            <Plus className="h-4.5 w-4.5" />
            Create a bill
          </button>
        </div>
      ) : filteredBills.length === 0 ? (
        <div className="rounded-3xl border border-slate-200/80 bg-white px-6 py-12 text-center">
          <p className="text-sm font-semibold text-slate-700">No matching bills</p>
          <button
            type="button"
            onClick={() => setSearch('')}
            className="mt-2 text-sm font-semibold text-teal-700 hover:text-teal-800"
          >
            Clear search
          </button>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {filteredBills.map((bill) => {
            const totalPaise = dbPriceToPaise(bill.total);
            const totalQty = bill.bill_items.reduce((sum, item) => sum + item.qty, 0);
            const relLabel = getRelativeDateLabel(bill.created_at);
            return (
              <li key={bill.id}>
                <button
                  type="button"
                  onClick={() => onSelectBill(bill)}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-xs transition hover:border-teal-300 active:scale-[0.99]"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-sm font-bold text-slate-900">
                        {getBillDisplayTitle(bill)}
                      </p>
                      {relLabel && (
                        <span
                          className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                            relLabel === 'Today'
                              ? 'bg-teal-50 text-teal-800 border border-teal-200'
                              : 'bg-sky-50 text-sky-800 border border-sky-200'
                          }`}
                        >
                          {relLabel}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {formatBillDate(bill.created_at)}
                      </span>
                      <span>·</span>
                      <span>
                        {bill.bill_items.length}{' '}
                        {bill.bill_items.length === 1 ? 'item' : 'items'}
                      </span>
                      <span>·</span>
                      <span className="tabular-nums">{totalQty} qty</span>
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <span className="tabular-nums text-base font-extrabold text-teal-800">
                      {formatINR(totalPaise)}
                    </span>
                    <ChevronRight className="h-4.5 w-4.5 text-slate-400" />
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
