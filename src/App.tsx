import { useCallback, useEffect, useRef, useState } from 'react';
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
import { useProducts } from './hooks/useProducts';
import { dbPriceToPaise } from './lib/money';
import { toDateInputValue } from './lib/share';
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
    bills,
    loading: billsLoading,
    error: billsError,
    refreshBills,
    saveBill,
    deleteBill,
  } = useBills(user?.id);

  const [tab, setTab] = useState<AppTab>('new-bill');
  const [editingBillId, setEditingBillId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftDate, setDraftDate] = useState(() => toDateInputValue());
  const [draftItems, setDraftItems] = useState<Record<string, DraftBillItem>>({});
  const [selectedBill, setSelectedBill] = useState<BillWithItems | null>(null);
  const [printBill, setPrintBill] = useState<BillWithItems | null>(null);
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

  // Reset local draft state when logging out or switching users
  useEffect(() => {
    if (!user) {
      setEditingBillId(null);
      setDraftTitle('');
      setDraftDate(toDateInputValue());
      setDraftItems({});
      setSelectedBill(null);
      setPrintBill(null);
      setTab('new-bill');
    }
  }, [user]);

  const handleSetItemQty = useCallback((item: Omit<DraftBillItem, 'qty'>, qty: number) => {
    setDraftItems((prev) => {
      // Keep snapshot items in draft even when qty becomes 0 so user can raise them again
      // with their original saved price intact while editing/duplicating.
      if (qty === 0 && !item.is_snapshot) {
        const next = { ...prev };
        delete next[item.key];
        return next;
      }
      return {
        ...prev,
        [item.key]: { ...item, qty },
      };
    });
  }, []);

  const handleResetDraft = useCallback(() => {
    setEditingBillId(null);
    setDraftTitle('');
    setDraftDate(toDateInputValue());
    setDraftItems({});
  }, []);

  const handleEditBill = useCallback(
    (bill: BillWithItems) => {
      setEditingBillId(bill.id);
      setDraftTitle(bill.title);
      setDraftDate(toDateInputValue(bill.created_at));
      setDraftItems(buildDraftItemsFromBill(bill));
      setTab('new-bill');
      showToast('info', 'Editing bill. Saved item prices are preserved.');
    },
    [showToast]
  );

  const handleDuplicateBill = useCallback(
    (bill: BillWithItems) => {
      setEditingBillId(null);
      setDraftTitle(bill.title.trim() ? `${bill.title.trim()} (Copy)` : '');
      setDraftDate(toDateInputValue());
      setDraftItems(buildDraftItemsFromBill(bill));
      setTab('new-bill');
      showToast('info', 'Bill duplicated. Update quantities or save as new.');
    },
    [showToast]
  );

  const handleBillSaved = useCallback(
    (savedBill: BillWithItems, wasEdit: boolean) => {
      handleResetDraft();
      setTab('bills');
      setSelectedBill(savedBill);
      showToast('success', wasEdit ? 'Bill updated!' : 'Bill saved!');
    },
    [handleResetDraft, showToast]
  );

  const handlePrintBill = useCallback((bill: BillWithItems) => {
    setPrintBill(bill);
    // Let React render the dedicated print-only receipt before calling window.print()
    window.setTimeout(() => {
      window.print();
    }, 80);
  }, []);

  const handleSignOut = useCallback(async () => {
    const res = await signOut();
    if (res.error) {
      showToast('error', res.error);
    }
  }, [signOut, showToast]);

  // 1. Missing .env setup notice
  if (!isSupabaseConfigured) {
    return <SetupNotice />;
  }

  // 2. Checking existing session
  if (authLoading) {
    return (
      <div className="min-h-dvh bg-[#f6f5f1] flex flex-col items-center justify-center gap-3 text-slate-600">
        <Loader2 className="h-7 w-7 animate-spin text-teal-700" />
        <p className="text-sm font-medium">Loading Stock Bill...</p>
      </div>
    );
  }

  // 3. Login / Sign up screen
  if (!user) {
    return <AuthForm initialError={authError} onSignIn={signIn} onSignUp={signUp} />;
  }

  // Keep selected bill in sync if list refreshed
  const activeSelectedBill = selectedBill
    ? bills.find((b) => b.id === selectedBill.id) ?? selectedBill
    : null;

  const navItems: Array<{ id: AppTab; label: string; icon: typeof PlusCircle }> = [
    { id: 'new-bill', label: 'New Bill', icon: PlusCircle },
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
              productsLoading={productsLoading}
              productsError={productsError}
              onRefreshProducts={() => void refreshProducts()}
              onGoToProducts={() => setTab('products')}
              editingBillId={editingBillId}
              draftTitle={draftTitle}
              draftDate={draftDate}
              draftItems={draftItems}
              onChangeDraftTitle={setDraftTitle}
              onChangeDraftDate={setDraftDate}
              onSetItemQty={handleSetItemQty}
              onResetDraft={handleResetDraft}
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
              onStartNewBill={() => {
                if (editingBillId) handleResetDraft();
                setTab('new-bill');
              }}
            />
          )}

          {tab === 'products' && (
            <ProductsPage
              products={products}
              loading={productsLoading}
              error={productsError}
              onRefresh={() => void refreshProducts()}
              onAdd={addProduct}
              onUpdate={updateProduct}
              onDelete={deleteProduct}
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
      <PrintReceipt bill={printBill} />
    </>
  );
}

export default App;
