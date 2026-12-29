import { useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Calendar,
  Loader2,
  Minus,
  PackagePlus,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  getDraftItemCount,
  getDraftListLabel,
  type DraftList,
} from '../lib/drafts';
import {
  calculateLineAmountPaise,
  calculateTotalPaise,
  dbPriceToPaise,
  formatINR,
  paiseToDecimalString,
  parseWholeQty,
} from '../lib/money';
import {
  dateInputToIso,
  formatShortDate,
  getRelativeDateLabel,
  offsetDateInputValue,
} from '../lib/share';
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
import { ListMetaModal } from './ListMetaModal';

interface NewBillPageProps {
  products: Product[];
  productsLoading: boolean;
  productsError: string | null;
  onRefreshProducts: () => void;
  onGoToProducts: () => void;
  draftLists: DraftList[];
  activeDraft: DraftList;
  onSelectDraft: (id: string) => void;
  onCreateDraft: (title: string, date: string) => void;
  onUpdateDraftMeta: (title: string, date: string) => void;
  onCloseDraft: (id: string) => void;
  onSetItemQty: (item: Omit<DraftBillItem, 'qty'>, qty: number) => void;
  onClearDraftItems: () => void;
  onSaveBill: (payload: SaveBillPayload) => Promise<{ data: BillWithItems | null; error: string | null }>;
  onBillSaved: (savedBill: BillWithItems, savedDraftId: string, wasEdit: boolean) => void;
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
  draftLists,
  activeDraft,
  onSelectDraft,
  onCreateDraft,
  onUpdateDraftMeta,
  onCloseDraft,
  onSetItemQty,
  onClearDraftItems,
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
  const [confirmDeleteListId, setConfirmDeleteListId] = useState<string | null>(null);
  const [metaModalMode, setMetaModalMode] = useState<'create' | 'edit' | null>(null);
  const qtyInputRefs = useRef<Array<HTMLInputElement | null>>([]);

  const {
    id: activeDraftId,
    editingBillId,
    title: draftTitle,
    date: draftDate,
    items: draftItems,
  } = activeDraft;

  // Merge catalog products with any preserved snapshot items from edit/duplicate.
  const allRows = useMemo<MergedRow[]>(() => {
    const productById = new Map<string, Product>();
    for (const p of products) {
      productById.set(p.id, p);
    }

    const rows: MergedRow[] = [];
    const seenProductIds = new Set<string>();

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
        onBillSaved(res.data, activeDraftId, Boolean(editingBillId));
      } else {
        onCloseDraft(activeDraftId);
        onToast('success', editingBillId ? 'Bill updated.' : 'Bill saved.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleRequestCloseList = (list: DraftList) => {
    const count = getDraftItemCount(list);
    if (count === 0 && !list.editingBillId) {
      onCloseDraft(list.id);
      onToast('info', 'List removed.');
      return;
    }
    setConfirmDeleteListId(list.id);
  };

  const listToDelete = confirmDeleteListId
    ? draftLists.find((l) => l.id === confirmDeleteListId) ?? null
    : null;

  const activeRelLabel = getRelativeDateLabel(draftDate);
  const canCloseActiveList = draftLists.length > 1 || Boolean(editingBillId);

  const quickDates = [
    { label: 'Today', value: offsetDateInputValue(0) },
    { label: 'Tomorrow', value: offsetDateInputValue(1) },
    { label: 'Day after', value: offsetDateInputValue(2) },
  ];

  return (
    <div className="space-y-3 pb-44">
      {/* Multi-list switcher bar */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {draftLists.map((list) => {
            const active = list.id === activeDraftId;
            const count = getDraftItemCount(list);
            const label = getDraftListLabel(list);
            return (
              <button
                key={list.id}
                type="button"
                onClick={() => onSelectDraft(list.id)}
                className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
                  active
                    ? 'border-teal-700 bg-teal-700 text-white shadow-xs'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-teal-300 hover:text-slate-900'
                }`}
              >
                <span className="max-w-[130px] truncate">{label}</span>
                {list.editingBillId && (
                  <span
                    className={`rounded px-1 py-0.5 text-[9px] font-bold uppercase leading-none ${
                      active ? 'bg-amber-300 text-amber-950' : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    Edit
                  </span>
                )}
                {count > 0 && (
                  <span
                    className={`tabular-nums rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                      active ? 'bg-white/20 text-white' : 'bg-teal-50 text-teal-800'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMetaModalMode('create')}
            className="inline-flex h-9 shrink-0 items-center gap-1 rounded-xl border border-dashed border-teal-400 bg-teal-50/70 px-3 text-xs font-bold text-teal-800 transition hover:bg-teal-100"
          >
            <Plus className="h-3.5 w-3.5" />
            New List
          </button>
        </div>

        {/* Active list summary card */}
        <div
          className={`flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 ${
            editingBillId
              ? 'border-amber-300 bg-amber-50 text-amber-950'
              : 'border-slate-200/80 bg-white text-slate-900'
          }`}
        >
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <h2 className="truncate text-sm font-bold leading-tight">
                {draftTitle.trim() || getDraftListLabel(activeDraft)}
              </h2>
              {activeRelLabel && draftTitle.trim() && (
                <span className="rounded-md border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold leading-none text-sky-800">
                  {activeRelLabel}
                </span>
              )}
              {editingBillId && (
                <span className="rounded-md bg-amber-200/80 px-1.5 py-0.5 text-[10px] font-bold leading-none text-amber-950">
                  Editing saved bill
                </span>
              )}
            </div>
            <p
              className={`mt-0.5 flex items-center gap-1 text-xs ${
                editingBillId ? 'text-amber-800' : 'text-slate-500'
              }`}
            >
              <Calendar className="h-3.5 w-3.5 shrink-0" />
              <span>
                {activeRelLabel ? `${activeRelLabel} · ` : ''}
                {formatShortDate(draftDate)}
              </span>
              {editingBillId && <span>· Saved prices preserved</span>}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => setMetaModalMode('edit')}
              className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
                editingBillId
                  ? 'text-amber-900 hover:bg-amber-200/60'
                  : 'text-slate-500 hover:bg-slate-100 hover:text-teal-700'
              }`}
              aria-label="Edit list name and date"
              title="Edit list name and date"
            >
              <Pencil className="h-4 w-4" />
            </button>

            {selectedItems.length > 0 && (
              <button
                type="button"
                onClick={() => setConfirmClearOpen(true)}
                className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
                  editingBillId
                    ? 'text-amber-900 hover:bg-amber-200/60'
                    : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
                }`}
                aria-label="Clear quantities in this list"
                title="Clear quantities"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            )}

            {canCloseActiveList && (
              <button
                type="button"
                onClick={() => handleRequestCloseList(activeDraft)}
                className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
                  editingBillId
                    ? 'text-amber-900 hover:bg-amber-200/60'
                    : 'text-slate-500 hover:bg-rose-50 hover:text-rose-600'
                }`}
                aria-label={editingBillId ? 'Cancel editing bill' : 'Delete this list'}
                title={editingBillId ? 'Cancel edit' : 'Delete list'}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>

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
            {addedOnly ? 'No items added in this list yet' : 'No matching products'}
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
            {editingBillId ? 'Update Bill' : 'Save List'}
          </button>
        </div>
      </div>

      {/* Create / Rename list modal */}
      <ListMetaModal
        open={metaModalMode !== null}
        mode={metaModalMode ?? 'create'}
        initialTitle={metaModalMode === 'edit' ? draftTitle : ''}
        initialDate={
          metaModalMode === 'edit' ? draftDate : offsetDateInputValue(Math.min(draftLists.length, 7))
        }
        onClose={() => setMetaModalMode(null)}
        onSubmit={(title, date) => {
          if (metaModalMode === 'create') {
            onCreateDraft(title, date);
            setSearch('');
            setCategoryFilter('All');
            setAddedOnly(false);
            onToast('success', 'New list created.');
          } else {
            onUpdateDraftMeta(title, date);
            onToast('success', 'List details updated.');
          }
        }}
      />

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
                {editingBillId ? 'Update Saved Bill' : 'Save Stock List'}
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
                  <span className="block text-sm font-semibold text-slate-700">Quick date</span>
                  <div className="mt-1.5 grid grid-cols-3 gap-2">
                    {quickDates.map((q) => {
                      const active = draftDate === q.value;
                      return (
                        <button
                          key={q.label}
                          type="button"
                          onClick={() => onUpdateDraftMeta(draftTitle, q.value)}
                          className={`rounded-xl border px-2 py-2 text-center text-xs font-bold transition ${
                            active
                              ? 'border-teal-700 bg-teal-700 text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {q.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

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
                      onChange={(e) => onUpdateDraftMeta(draftTitle, e.target.value)}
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
                    onChange={(e) => onUpdateDraftMeta(e.target.value, draftDate)}
                    placeholder="e.g. Tomorrow morning stock"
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

      {/* Clear quantities dialog */}
      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear quantities in this list?"
        description={`All entered quantities in "${getDraftListLabel(activeDraft)}" will be reset to zero. Your other open lists will not be affected.`}
        confirmLabel="Clear"
        destructive
        onConfirm={() => {
          onClearDraftItems();
          setConfirmClearOpen(false);
          onToast('info', 'Quantities cleared.');
        }}
        onCancel={() => setConfirmClearOpen(false)}
      />

      {/* Delete/close list dialog */}
      <ConfirmDialog
        open={Boolean(listToDelete)}
        title={listToDelete?.editingBillId ? 'Cancel editing this bill?' : 'Remove this list?'}
        description={
          listToDelete?.editingBillId
            ? 'Unsaved changes to this bill will be discarded. The saved bill and your other open lists stay safe.'
            : listToDelete
              ? `"${getDraftListLabel(listToDelete)}" and its unsaved quantities will be removed. Your other open lists will stay untouched.`
              : ''
        }
        confirmLabel={listToDelete?.editingBillId ? 'Discard' : 'Remove'}
        destructive
        onConfirm={() => {
          if (listToDelete) {
            onCloseDraft(listToDelete.id);
            onToast(
              'info',
              listToDelete.editingBillId ? 'Edit cancelled.' : 'List removed.'
            );
          }
          setConfirmDeleteListId(null);
        }}
        onCancel={() => setConfirmDeleteListId(null)}
      />
    </div>
  );
}
