import { useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Calendar,
  Loader2,
  Minus,
  PackagePlus,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  X,
} from 'lucide-react';
import {
  calculateLineAmountPaise,
  calculateTotalPaise,
  dbPriceToPaise,
  formatINR,
  paiseToDecimalString,
  parseWholeQty,
} from '../lib/money';
import { dateInputToIso } from '../lib/share';
import {
  formatProductDisplayName,
  PRODUCT_CATEGORIES,
  type BillWithItems,
  type DraftBillItem,
  type Product,
  type ProductCategory,
  type SaveBillPayload,
} from '../types/database';
import { CategoryBadge } from './CategoryBadge';
import { ConfirmDialog } from './ConfirmDialog';

interface NewBillPageProps {
  products: Product[];
  productsLoading: boolean;
  productsError: string | null;
  onRefreshProducts: () => void;
  onGoToProducts: () => void;
  editingBillId: string | null;
  draftTitle: string;
  draftDate: string;
  draftItems: Record<string, DraftBillItem>;
  onChangeDraftTitle: (title: string) => void;
  onChangeDraftDate: (date: string) => void;
  onSetItemQty: (item: Omit<DraftBillItem, 'qty'>, qty: number) => void;
  onResetDraft: () => void;
  onSaveBill: (payload: SaveBillPayload) => Promise<{ data: BillWithItems | null; error: string | null }>;
  onBillSaved: (bill: BillWithItems, wasEdit: boolean) => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

interface MergedRow {
  key: string;
  product_id: string | null;
  product_name: string;
  search_text: string;
  variant: string;
  display_name: string;
  category?: ProductCategory;
  unit_price_paise: number;
  qty: number;
  is_snapshot: boolean;
  is_deleted_product: boolean;
  price_differs_from_catalog: boolean;
  catalog_price_paise?: number;
}

export function NewBillPage({
  products,
  productsLoading,
  productsError,
  onRefreshProducts,
  onGoToProducts,
  editingBillId,
  draftTitle,
  draftDate,
  draftItems,
  onChangeDraftTitle,
  onChangeDraftDate,
  onSetItemQty,
  onResetDraft,
  onSaveBill,
  onBillSaved,
  onToast,
}: NewBillPageProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | ProductCategory>('All');
  const [addedOnly, setAddedOnly] = useState(false);
  const [saveSheetOpen, setSaveSheetOpen] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const qtyInputRefs = useRef<Array<HTMLInputElement | null>>([]);

  // Merge catalog products with any preserved snapshot items from edit/duplicate.
  const allRows = useMemo<MergedRow[]>(() => {
    const productById = new Map<string, Product>();
    for (const p of products) {
      productById.set(p.id, p);
    }

    const rows: MergedRow[] = [];
    const seenProductIds = new Set<string>();

    // First include snapshot items (preserving exact saved name & price)
    for (const item of Object.values(draftItems)) {
      if (!item.is_snapshot) continue;
      if (item.product_id) seenProductIds.add(item.product_id);
      const liveProduct = item.product_id ? productById.get(item.product_id) : undefined;
      const livePaise = liveProduct ? dbPriceToPaise(liveProduct.price) : undefined;
      const differs = livePaise !== undefined && livePaise !== item.unit_price_paise;

      rows.push({
        key: item.key,
        product_id: liveProduct ? liveProduct.id : null,
        product_name: item.product_name,
        display_name: item.product_name,
        variant: '',
        search_text: `${item.product_name} ${liveProduct?.category ?? ''}`.toLowerCase(),
        category: liveProduct?.category ?? item.category,
        unit_price_paise: item.unit_price_paise,
        qty: item.qty,
        is_snapshot: true,
        is_deleted_product: !liveProduct,
        price_differs_from_catalog: differs,
        catalog_price_paise: livePaise,
      });
    }

    // Then include live catalog products not already covered by a snapshot item
    for (const p of products) {
      if (seenProductIds.has(p.id)) continue;
      const key = `product:${p.id}`;
      const existing = draftItems[key];
      const pricePaise = dbPriceToPaise(p.price);
      const fullName = formatProductDisplayName(p.name, p.variant);

      rows.push({
        key,
        product_id: p.id,
        product_name: fullName,
        display_name: p.name,
        variant: p.variant,
        search_text: `${p.name} ${p.variant} ${p.category}`.toLowerCase(),
        category: p.category,
        unit_price_paise: pricePaise,
        qty: existing?.qty ?? 0,
        is_snapshot: false,
        is_deleted_product: false,
        price_differs_from_catalog: false,
      });
    }

    return rows;
  }, [products, draftItems]);

  const visibleRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return allRows.filter((row) => {
      if (addedOnly && row.qty <= 0) return false;
      if (categoryFilter !== 'All' && row.category !== categoryFilter) return false;
      if (!query) return true;
      return row.search_text.includes(query);
    });
  }, [allRows, search, categoryFilter, addedOnly]);

  const selectedItems = useMemo(
    () => allRows.filter((row) => row.qty > 0),
    [allRows]
  );

  const totalQty = useMemo(
    () => selectedItems.reduce((sum, item) => sum + item.qty, 0),
    [selectedItems]
  );

  const grandTotalPaise = useMemo(
    () => calculateTotalPaise(selectedItems),
    [selectedItems]
  );

  const handleQtyChange = (row: MergedRow, rawValue: string) => {
    const parsed = parseWholeQty(rawValue);
    if (parsed === null) {
      onToast('error', 'Quantity must be a whole number (0 or more).');
      return;
    }
    onSetItemQty(
      {
        key: row.key,
        product_id: row.product_id,
        product_name: row.product_name,
        unit_price_paise: row.unit_price_paise,
        category: row.category,
        is_snapshot: row.is_snapshot,
        is_deleted_product: row.is_deleted_product,
      },
      parsed
    );
  };

  const handleStep = (row: MergedRow, delta: number) => {
    const next = Math.max(0, row.qty + delta);
    if (next > 999_999) return;
    onSetItemQty(
      {
        key: row.key,
        product_id: row.product_id,
        product_name: row.product_name,
        unit_price_paise: row.unit_price_paise,
        category: row.category,
        is_snapshot: row.is_snapshot,
        is_deleted_product: row.is_deleted_product,
      },
      next
    );
  };

  const handleOpenSaveSheet = () => {
    if (selectedItems.length === 0) {
      onToast('info', 'Enter a quantity for at least one product first.');
      return;
    }
    setSaveError(null);
    setSaveSheetOpen(true);
  };

  const handleConfirmSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaveError(null);

    if (selectedItems.length === 0) {
      setSaveError('Add at least one item before saving the bill.');
      return;
    }

    if (!draftDate) {
      setSaveError('Please select a date for this bill.');
      return;
    }

    setSaving(true);
    try {
      const payload: SaveBillPayload = {
        billId: editingBillId,
        title: draftTitle.trim(),
        createdAt: dateInputToIso(draftDate),
        items: selectedItems.map((item) => ({
          product_id: item.product_id,
          product_name: item.product_name,
          unit_price: paiseToDecimalString(item.unit_price_paise),
          qty: item.qty,
        })),
      };

      const res = await onSaveBill(payload);
      if (res.error) {
        setSaveError(res.error);
        return;
      }

      setSaveSheetOpen(false);
      if (res.data) {
        onBillSaved(res.data, Boolean(editingBillId));
      } else {
        onResetDraft();
        onToast('success', editingBillId ? 'Bill updated.' : 'Bill saved.');
      }
    } finally {
      setSaving(false);
    }
  };

  const hasDraftActivity = selectedItems.length > 0 || Boolean(editingBillId);

  return (
    <div className="space-y-3 pb-44">
      {/* Header / Editing banner */}
      {editingBillId ? (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-950">
          <div className="min-w-0">
            <p className="font-bold leading-tight">Editing saved bill</p>
            <p className="truncate text-xs text-amber-800">
              Existing items keep their saved prices.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setConfirmClearOpen(true)}
            className="shrink-0 rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
          >
            Cancel edit
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900">New Bill</h2>
            <p className="text-xs text-slate-500">
              Enter quantities to calculate instantly
            </p>
          </div>
          {hasDraftActivity && (
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Clear
            </button>
          )}
        </div>
      )}

      {/* Sticky search + filters */}
      <div className="sticky top-[57px] z-20 -mx-4 bg-[#f6f5f1]/95 px-4 py-2 backdrop-blur-sm space-y-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search item to add qty..."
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

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => setAddedOnly((prev) => !prev)}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
              addedOnly
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
            }`}
          >
            Added ({selectedItems.length})
          </button>
          <span className="h-4 w-px shrink-0 bg-slate-300" aria-hidden="true" />
          {(['All', ...PRODUCT_CATEGORIES] as const).map((cat) => {
            const active = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'border-teal-700 bg-teal-700 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Product fetch error */}
      {productsError && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{productsError}</span>
          </div>
          <button
            type="button"
            onClick={onRefreshProducts}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-rose-100 px-2.5 py-1 text-xs font-semibold text-rose-900 hover:bg-rose-200"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      )}

      {/* List content */}
      {productsLoading && allRows.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-slate-200/80 bg-white py-14 text-slate-500">
          <Loader2 className="h-6 w-6 animate-spin text-teal-700" />
          <p className="mt-2.5 text-sm font-medium">Loading products...</p>
        </div>
      ) : allRows.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
            <PackagePlus className="h-7 w-7" />
          </div>
          <h3 className="mt-4 text-base font-bold text-slate-900">Add products first</h3>
          <p className="mt-1 max-w-xs text-sm text-slate-500">
            Add your shop&apos;s products and prices once, then quickly build bills here every day.
          </p>
          <button
            type="button"
            onClick={onGoToProducts}
            className="mt-5 inline-flex h-11 items-center gap-1.5 rounded-xl bg-teal-700 px-5 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-800"
          >
            <Plus className="h-4.5 w-4.5" />
            Go to Products
          </button>
        </div>
      ) : visibleRows.length === 0 ? (
        <div className="rounded-3xl border border-slate-200/80 bg-white px-6 py-12 text-center">
          <p className="text-sm font-semibold text-slate-700">
            {addedOnly ? 'No items added yet' : 'No matching products'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {addedOnly
              ? 'Switch to all products to enter quantities.'
              : 'Try a different search or category filter.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCategoryFilter('All');
              setAddedOnly(false);
            }}
            className="mt-3 text-sm font-semibold text-teal-700 hover:text-teal-800"
          >
            Show all items
          </button>
        </div>
      ) : (
        <ul className="space-y-2">
          {visibleRows.map((row, idx) => {
            const linePaise = calculateLineAmountPaise(row.unit_price_paise, row.qty);
            const active = row.qty > 0;

            return (
              <li
                key={row.key}
                className={`rounded-2xl border p-3 transition ${
                  active
                    ? 'border-teal-400 bg-teal-50/40 shadow-xs'
                    : 'border-slate-200/80 bg-white'
                }`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  {/* Product info */}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-bold text-slate-900 leading-snug">
                        {row.display_name}
                      </span>
                      {row.variant && (
                        <span className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700">
                          {row.variant}
                        </span>
                      )}
                      {row.is_deleted_product && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          Saved item
                        </span>
                      )}
                      {row.price_differs_from_catalog && row.catalog_price_paise !== undefined && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          Saved price (now {formatINR(row.catalog_price_paise)})
                        </span>
                      )}
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      {row.category && <CategoryBadge category={row.category} />}
                      <span className="tabular-nums text-xs font-semibold text-slate-600">
                        {formatINR(row.unit_price_paise)} each
                      </span>
                    </div>
                  </div>

                  {/* Quantity stepper */}
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      disabled={row.qty === 0}
                      onClick={() => handleStep(row, -1)}
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 transition active:scale-95 hover:bg-slate-50 disabled:opacity-35"
                      aria-label={`Decrease quantity for ${row.product_name}`}
                    >
                      <Minus className="h-4 w-4" />
                    </button>

                    <input
                      ref={(el) => {
                        qtyInputRefs.current[idx] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      enterKeyHint={idx < visibleRows.length - 1 ? 'next' : 'done'}
                      pattern="[0-9]*"
                      value={row.qty === 0 ? '' : String(row.qty)}
                      placeholder="0"
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => handleQtyChange(row, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const nextInput = qtyInputRefs.current[idx + 1];
                          if (nextInput) {
                            nextInput.focus();
                          } else {
                            (e.currentTarget as HTMLInputElement).blur();
                          }
                        }
                      }}
                      aria-label={`Quantity for ${row.product_name}`}
                      className={`tabular-nums h-10 w-14 rounded-xl border text-center text-base font-bold outline-none transition ${
                        active
                          ? 'border-teal-600 bg-white text-teal-900 ring-1 ring-teal-600/20'
                          : 'border-slate-200 bg-slate-50 text-slate-900 focus:border-teal-600 focus:bg-white focus:ring-2 focus:ring-teal-600/20'
                      }`}
                    />

                    <button
                      type="button"
                      onClick={() => handleStep(row, 1)}
                      className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-white shadow-2xs transition active:scale-95 hover:bg-teal-800"
                      aria-label={`Increase quantity for ${row.product_name}`}
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Live line subtotal when active */}
                {active && (
                  <div className="mt-2 flex items-center justify-between border-t border-teal-200/70 pt-1.5 text-xs">
                    <span className="tabular-nums font-medium text-teal-900/80">
                      {row.qty} × {formatINR(row.unit_price_paise)}
                    </span>
                    <span className="tabular-nums text-sm font-extrabold text-teal-900">
                      {formatINR(linePaise)}
                    </span>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {/* Sticky grand total bar above bottom nav */}
      <div className="no-print fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom))] z-30 border-t border-slate-200 bg-white/95 px-4 py-2.5 shadow-[0_-4px_20px_rgba(15,23,42,0.08)] backdrop-blur-sm sm:bottom-0 sm:py-3">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              {selectedItems.length} {selectedItems.length === 1 ? 'item' : 'items'} ·{' '}
              <span className="tabular-nums">{totalQty} qty</span>
            </p>
            <p className="tabular-nums text-2xl font-extrabold leading-tight text-slate-900">
              {formatINR(grandTotalPaise)}
            </p>
          </div>

          <button
            type="button"
            onClick={handleOpenSaveSheet}
            disabled={selectedItems.length === 0}
            className="inline-flex h-12 shrink-0 items-center gap-2 rounded-2xl bg-teal-700 px-5 text-sm font-bold text-white shadow-sm transition hover:bg-teal-800 active:bg-teal-900 disabled:bg-slate-200 disabled:text-slate-500 disabled:shadow-none"
          >
            <Save className="h-4.5 w-4.5" />
            {editingBillId ? 'Update Bill' : 'Save Bill'}
          </button>
        </div>
      </div>

      {/* Save Bill Sheet / Modal */}
      {saveSheetOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="save-bill-title"
          onClick={() => {
            if (!saving) setSaveSheetOpen(false);
          }}
        >
          <div
            className="flex max-h-[90dvh] w-full max-w-md flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h3 id="save-bill-title" className="text-lg font-bold text-slate-900">
                {editingBillId ? 'Update Saved Bill' : 'Save Stock Bill'}
              </h3>
              <button
                type="button"
                disabled={saving}
                onClick={() => setSaveSheetOpen(false)}
                className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmSave} className="flex min-h-0 flex-1 flex-col">
              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
                <div>
                  <label htmlFor="bill-date" className="block text-sm font-semibold text-slate-700">
                    Bill date <span className="text-rose-600">*</span>
                  </label>
                  <div className="relative mt-1.5">
                    <Calendar className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
                    <input
                      id="bill-date"
                      type="date"
                      required
                      value={draftDate}
                      onChange={(e) => onChangeDraftDate(e.target.value)}
                      className="h-12 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 text-base text-slate-900 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="bill-title" className="block text-sm font-semibold text-slate-700">
                    Bill name <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  <input
                    id="bill-title"
                    type="text"
                    value={draftTitle}
                    onChange={(e) => onChangeDraftTitle(e.target.value)}
                    placeholder="e.g. Morning stock, Shop order"
                    className="mt-1.5 h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                  />
                </div>

                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Items Summary ({selectedItems.length})
                  </p>
                  <ul className="mt-2 divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-slate-50/70 px-3.5">
                    {selectedItems.map((item) => (
                      <li
                        key={item.key}
                        className="flex items-center justify-between gap-3 py-2.5 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-900">
                            {item.product_name}
                          </p>
                          <p className="tabular-nums text-xs text-slate-500">
                            {item.qty} × {formatINR(item.unit_price_paise)}
                          </p>
                        </div>
                        <span className="tabular-nums shrink-0 font-bold text-slate-900">
                          {formatINR(calculateLineAmountPaise(item.unit_price_paise, item.qty))}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {saveError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{saveError}</span>
                  </div>
                )}
              </div>

              <div className="border-t border-slate-100 bg-white px-5 py-4 safe-pb space-y-3 rounded-b-3xl">
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-semibold text-slate-600">Grand Total</span>
                  <span className="tabular-nums text-2xl font-extrabold text-teal-800">
                    {formatINR(grandTotalPaise)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setSaveSheetOpen(false)}
                    className="h-12 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex h-12 items-center justify-center gap-2 rounded-xl bg-teal-700 text-sm font-bold text-white shadow-xs transition hover:bg-teal-800 disabled:opacity-60"
                  >
                    {saving && <Loader2 className="h-4.5 w-4.5 animate-spin" />}
                    {editingBillId ? 'Update Bill' : 'Confirm & Save'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmClearOpen}
        title={editingBillId ? 'Cancel editing?' : 'Clear current bill?'}
        description={
          editingBillId
            ? 'Your unsaved changes to this bill will be discarded. The saved bill will stay unchanged.'
            : 'All entered quantities will be reset to zero.'
        }
        confirmLabel={editingBillId ? 'Discard' : 'Clear'}
        destructive
        onConfirm={() => {
          onResetDraft();
          setConfirmClearOpen(false);
          onToast('info', editingBillId ? 'Edit cancelled.' : 'Bill cleared.');
        }}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </div>
  );
}
