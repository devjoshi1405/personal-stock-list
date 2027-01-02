import { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import {
  FileText,
  Loader2,
  LogOut,
  Package,
  PlusCircle,
  Receipt,
} from 'lucide-react';
import { AuthForm } from './components/AuthForm';
import { BillDetailModal } from './components/BillDetailModal';
import { BillsPage } from './components/BillsPage';
import { NewBillPage } from './components/NewBillPage';
import { PrintReceipt } from './components/PrintReceipt';
import { ProductsPage } from './components/ProductsPage';
import { SetupNotice } from './components/SetupNotice';
import { Toast, type ToastMessage, type ToastType } from './components/Toast';
import { useAuth } from './hooks/useAuth';
import { useBills } from './hooks/useBills';
import { useCatalogShare } from './hooks/useCatalogShare';
import { useCategories } from './hooks/useCategories';
import { useProducts } from './hooks/useProducts';
import {
  createDraftList,
  createInitialDraftStore,
  getDraftItemCount,
  loadDraftStore,
  saveDraftStore,
  type DraftStoreState,
} from './lib/drafts';
import { dbPriceToPaise } from './lib/money';
import { formatBillShareText, getBillDisplayTitle, offsetDateInputValue, toDateInputValue } from './lib/share';
import { isSupabaseConfigured } from './lib/supabase';
import type { AppTab, BillWithItems, DraftBillItem } from './types/database';

function buildDraftItemsFromBill(bill: BillWithItems): Record<string, DraftBillItem> {
  const map: Record<string, DraftBillItem> = {};
  for (const item of bill.bill_items) {
    const key = `snapshot:${item.id}`;
    map[key] = {
      key,
      product_id: item.product_id,
      product_name: item.product_name,
      unit_price_paise: dbPriceToPaise(item.unit_price),
      qty: item.qty,
      is_snapshot: true,
      is_deleted_product: item.product_id === null,
    };
  }
  return map;
}

export function App() {
  const { user, loading: authLoading, error: authError, signIn, signUp, signOut } = useAuth();
  const {
    products,
    loading: productsLoading,
    error: productsError,
    refreshProducts,
    addProduct,
    updateProduct,
    deleteProduct,
  } = useProducts(user?.id);
  const {
    categories,
    categoryNames,
    loading: categoriesLoading,
    refreshCategories,
    addCategory,
    deleteCategory,
  } = useCategories(user?.id);
  const {
    myShares,
    loadingShares,
    loadMyShares,
    createShare,
    deleteShare,
    previewShare,
    importShare,
  } = useCatalogShare(user?.id);
  const {
    bills,
    loading: billsLoading,
    error: billsError,
    refreshBills,
    saveBill,
    deleteBill,
  } = useBills(user?.id);

  const [tab, setTab] = useState<AppTab>('new-bill');
  const [draftStore, setDraftStore] = useState<DraftStoreState>(() => createInitialDraftStore());
  const loadedUserIdRef = useRef<string | null>(null);
  const [selectedBill, setSelectedBill] = useState<BillWithItems | null>(null);
  const [printState, setPrintState] = useState<{ bill: BillWithItems | null; includePrices: boolean }>({
    bill: null,
    includePrices: false,
  });
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((type: ToastType, text: string) => {
    setToast({ id: Date.now(), type, text });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Load user's saved multi-list drafts from localStorage when logging in
  useEffect(() => {
    if (!user) {
      loadedUserIdRef.current = null;
      setDraftStore(createInitialDraftStore());
      setSelectedBill(null);
      setPrintState({ bill: null, includePrices: false });
      setTab('new-bill');
      return;
    }

    if (loadedUserIdRef.current !== user.id) {
      loadedUserIdRef.current = user.id;
      setDraftStore(loadDraftStore(user.id));
    }
  }, [user]);

  // Persist open draft lists per user so nothing is lost across refreshes
  useEffect(() => {
    if (!user || loadedUserIdRef.current !== user.id) return;
    saveDraftStore(user.id, draftStore);
  }, [user, draftStore]);

  const activeDraft =
    draftStore.lists.find((l) => l.id === draftStore.activeId) ?? draftStore.lists[0];

  const handleSelectDraft = useCallback((id: string) => {
    setDraftStore((prev) => ({ ...prev, activeId: id }));
  }, []);

  const handleCreateDraft = useCallback((title: string, date: string) => {
    const created = createDraftList({ title, date });
    setDraftStore((prev) => ({
      activeId: created.id,
      lists: [...prev.lists, created],
    }));
  }, []);

  const handleUpdateDraftMeta = useCallback((title: string, date: string) => {
    setDraftStore((prev) => ({
      ...prev,
      lists: prev.lists.map((list) =>
        list.id === prev.activeId
          ? { ...list, title, date, updatedAt: Date.now() }
          : list
      ),
    }));
  }, []);

  const handleCloseDraft = useCallback((id: string) => {
    setDraftStore((prev) => {
      const remaining = prev.lists.filter((list) => list.id !== id);
      if (remaining.length === 0) {
        return createInitialDraftStore();
      }
      const nextActiveId =
        prev.activeId === id ? remaining[remaining.length - 1].id : prev.activeId;
      return {
        activeId: nextActiveId,
        lists: remaining,
      };
    });
  }, []);

  const handleSetItemQty = useCallback((item: Omit<DraftBillItem, 'qty'>, qty: number) => {
    setDraftStore((prev) => ({
      ...prev,
      lists: prev.lists.map((list) => {
        if (list.id !== prev.activeId) return list;

        // Keep snapshot items in draft even at qty 0 so original saved price stays intact.
        if (qty === 0 && !item.is_snapshot) {
          const nextItems = { ...list.items };
          delete nextItems[item.key];
          return { ...list, items: nextItems, updatedAt: Date.now() };
        }

        return {
          ...list,
          items: { ...list.items, [item.key]: { ...item, qty } },
          updatedAt: Date.now(),
        };
      }),
    }));
  }, []);

  const handleClearDraftItems = useCallback(() => {
    setDraftStore((prev) => ({
      ...prev,
      lists: prev.lists.map((list) => {
        if (list.id !== prev.activeId) return list;
        if (!list.editingBillId) {
          return { ...list, items: {}, updatedAt: Date.now() };
        }
        // When editing a saved bill, zero out snapshot items so user can re-add with original prices.
        const zeroed: Record<string, DraftBillItem> = {};
        for (const [k, v] of Object.entries(list.items)) {
          if (v.is_snapshot) zeroed[k] = { ...v, qty: 0 };
        }
        return { ...list, items: zeroed, updatedAt: Date.now() };
      }),
    }));
  }, []);

  const handleEditBill = useCallback(
    (bill: BillWithItems) => {
      setDraftStore((prev) => {
        const existing = prev.lists.find((l) => l.editingBillId === bill.id);
        if (existing) {
          return { ...prev, activeId: existing.id };
        }
        const editorDraft = createDraftList({
          editingBillId: bill.id,
          title: bill.title,
          date: toDateInputValue(bill.created_at),
          items: buildDraftItemsFromBill(bill),
        });
        return {
          activeId: editorDraft.id,
          lists: [...prev.lists, editorDraft],
        };
      });
      setTab('new-bill');
      showToast('info', 'Opened bill in a new list tab. Other open lists are saved.');
    },
    [showToast]
  );

  const handleDuplicateBill = useCallback(
    (bill: BillWithItems) => {
      const copyDraft = createDraftList({
        editingBillId: null,
        title: bill.title.trim() ? `${bill.title.trim()} (Copy)` : '',
        date: toDateInputValue(),
        items: buildDraftItemsFromBill(bill),
      });
      setDraftStore((prev) => ({
        activeId: copyDraft.id,
        lists: [...prev.lists, copyDraft],
      }));
      setTab('new-bill');
      showToast('info', 'Duplicated into a new list tab.');
    },
    [showToast]
  );

  const handleStartNewBillFromBillsPage = useCallback(() => {
    setDraftStore((prev) => {
      const current = prev.lists.find((l) => l.id === prev.activeId);
      if (current && getDraftItemCount(current) === 0 && !current.editingBillId) {
        return prev;
      }
      const next = createDraftList({
        date: offsetDateInputValue(Math.min(prev.lists.length, 7)),
      });
      return {
        activeId: next.id,
        lists: [...prev.lists, next],
      };
    });
    setTab('new-bill');
  }, []);

  const handleBillSaved = useCallback(
    (savedBill: BillWithItems, savedDraftId: string, wasEdit: boolean) => {
      handleCloseDraft(savedDraftId);
      setTab('bills');
      setSelectedBill(savedBill);
      showToast('success', wasEdit ? 'Bill updated!' : 'List saved!');
    },
    [handleCloseDraft, showToast]
  );

  const handlePrintBill = useCallback(
    (bill: BillWithItems, includePrices: boolean) => {
      if (Capacitor.isNativePlatform()) {
        const text = formatBillShareText(bill, { includePrices });
        void Share.share({
          title: getBillDisplayTitle(bill),
          text,
          dialogTitle: 'Share or Print Stock Bill',
        }).catch(() => {
          // User cancelled
        });
        showToast('info', 'Select a print or PDF app to print this bill.');
        return;
      }
      setPrintState({ bill, includePrices });
      window.setTimeout(() => {
        window.print();
      }, 80);
    },
    [showToast]
  );

  const handleSignOut = useCallback(async () => {
    const res = await signOut();
    if (res.error) {
      showToast('error', res.error);
    }
  }, [signOut, showToast]);

  if (!isSupabaseConfigured) {
    return <SetupNotice />;
  }

  if (authLoading) {
    return (
      <div className="min-h-dvh bg-[#f6f5f1] flex flex-col items-center justify-center gap-3 text-slate-600">
        <Loader2 className="h-7 w-7 animate-spin text-teal-700" />
        <p className="text-sm font-medium">Loading Stock Bill...</p>
      </div>
    );
  }

  if (!user) {
    return <AuthForm initialError={authError} onSignIn={signIn} onSignUp={signUp} />;
  }

  const activeSelectedBill = selectedBill
    ? bills.find((b) => b.id === selectedBill.id) ?? selectedBill
    : null;

  const navItems: Array<{ id: AppTab; label: string; icon: typeof PlusCircle }> = [
    { id: 'new-bill', label: draftStore.lists.length > 1 ? `Lists (${draftStore.lists.length})` : 'New Bill', icon: PlusCircle },
    { id: 'bills', label: 'Saved Bills', icon: FileText },
    { id: 'products', label: 'Products', icon: Package },
  ];

  return (
    <>
      <div className="no-print min-h-dvh bg-[#f6f5f1] text-slate-900">
        {/* Sticky Top Header */}
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur-sm">
          <div className="mx-auto flex h-[57px] max-w-2xl items-center justify-between gap-3 px-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-700 text-white shadow-xs">
                <Receipt className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-base font-extrabold leading-tight tracking-tight text-slate-900">
                  Stock Bill
                </h1>
                <p className="truncate text-[11px] text-slate-500">{user.email}</p>
              </div>
            </div>

            {/* Desktop top tabs */}
            <nav className="hidden items-center gap-1 sm:flex" aria-label="Main navigation">
              {navItems.map(({ id, label, icon: Icon }) => {
                const active = tab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTab(id)}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition ${
                      active
                        ? 'bg-teal-50 text-teal-800'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {label}
                  </button>
                );
              })}
            </nav>

            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
              aria-label="Log out"
              title="Log out"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Log out</span>
            </button>
          </div>
        </header>

        {/* Main Content */}
        <main className="mx-auto max-w-2xl px-4 pt-4">
          {tab === 'new-bill' && (
            <NewBillPage
              products={products}
              categories={categoryNames}
              productsLoading={productsLoading}
              productsError={productsError}
              onRefreshProducts={() => void refreshProducts()}
              onGoToProducts={() => setTab('products')}
              draftLists={draftStore.lists}
              activeDraft={activeDraft}
              onSelectDraft={handleSelectDraft}
              onCreateDraft={handleCreateDraft}
              onUpdateDraftMeta={handleUpdateDraftMeta}
              onCloseDraft={handleCloseDraft}
              onSetItemQty={handleSetItemQty}
              onClearDraftItems={handleClearDraftItems}
              onSaveBill={saveBill}
              onBillSaved={handleBillSaved}
              onToast={showToast}
            />
          )}

          {tab === 'bills' && (
            <BillsPage
              bills={bills}
              loading={billsLoading}
              error={billsError}
              onRefresh={() => void refreshBills()}
              onSelectBill={(bill) => setSelectedBill(bill)}
              onStartNewBill={handleStartNewBillFromBillsPage}
            />
          )}

          {tab === 'products' && (
            <ProductsPage
              products={products}
              loading={productsLoading}
              error={productsError}
              categories={categories}
              categoriesLoading={categoriesLoading}
              myShares={myShares}
              loadingShares={loadingShares}
              onLoadMyShares={() => void loadMyShares()}
              onCreateShare={createShare}
              onDeleteShare={deleteShare}
              onPreviewShare={previewShare}
              onImportShare={importShare}
              onRefresh={() => void refreshProducts()}
              onRefreshCategories={() => void refreshCategories()}
              onAdd={addProduct}
              onUpdate={updateProduct}
              onDelete={deleteProduct}
              onAddCategory={addCategory}
              onDeleteCategory={deleteCategory}
              onToast={showToast}
            />
          )}
        </main>

        {/* Mobile Bottom Navigation */}
        <nav
          className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-sm sm:hidden safe-nav-pb"
          aria-label="Mobile navigation"
        >
          <div className="grid h-16 grid-cols-3">
            {navItems.map(({ id, label, icon: Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition ${
                    active ? 'text-teal-700' : 'text-slate-500 hover:text-slate-800'
                  }`}
                  aria-current={active ? 'page' : undefined}
                >
                  <Icon className={`h-5 w-5 ${active ? 'stroke-[2.4]' : 'stroke-[1.9]'}`} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        {/* Saved Bill Detail Modal */}
        <BillDetailModal
          bill={activeSelectedBill}
          onClose={() => setSelectedBill(null)}
          onEdit={handleEditBill}
          onDuplicate={handleDuplicateBill}
          onDelete={deleteBill}
          onPrint={handlePrintBill}
          onToast={showToast}
        />

        {/* Toast */}
        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </div>

      {/* Dedicated print/PDF receipt */}
      <PrintReceipt bill={printState.bill} includePrices={printState.includePrices} />
    </>
  );
}

export default App;
