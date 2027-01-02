import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  PackageOpen,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Share2,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CatalogImportResult,
  CatalogSharePreview,
  CatalogShareSummary,
} from '../hooks/useCatalogShare';
import { dbPriceToPaise, formatINR } from '../lib/money';
import type {
  Category,
  Product,
  ProductCategory,
  ProductInput,
} from '../types/database';
import { CatalogShareModal } from './CatalogShareModal';
import { CategoryBadge } from './CategoryBadge';
import { ConfirmDialog } from './ConfirmDialog';
import { ManageCategoriesModal } from './ManageCategoriesModal';
import { ProductFormModal } from './ProductFormModal';

interface ProductsPageProps {
  products: Product[];
  loading: boolean;
  error: string | null;
  categories: Category[];
  categoriesLoading: boolean;
  myShares: CatalogShareSummary[];
  loadingShares: boolean;
  onLoadMyShares: () => void;
  onCreateShare: (options: {
    label: string;
    categories: string[] | null;
    includePrices: boolean;
  }) => Promise<{ data: CatalogShareSummary | null; error: string | null }>;
  onDeleteShare: (id: string) => Promise<{ error: string | null }>;
  onPreviewShare: (
    code: string
  ) => Promise<{ data: CatalogSharePreview | null; error: string | null }>;
  onImportShare: (
    code: string,
    updateExisting: boolean
  ) => Promise<{ data: CatalogImportResult | null; error: string | null }>;
  onRefresh: () => void;
  onRefreshCategories: () => void;
  onAdd: (input: ProductInput) => Promise<{ data: Product | null; error: string | null }>;
  onUpdate: (
    id: string,
    input: ProductInput
  ) => Promise<{ data: Product | null; error: string | null }>;
  onDelete: (id: string) => Promise<{ error: string | null }>;
  onAddCategory: (name: string) => Promise<{ data: Category | null; error: string | null }>;
  onDeleteCategory: (
    category: Category,
    replacementCategory?: string
  ) => Promise<{ error: string | null; reassigned: boolean }>;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function ProductsPage({
  products,
  loading,
  error,
  categories,
  categoriesLoading,
  myShares,
  loadingShares,
  onLoadMyShares,
  onCreateShare,
  onDeleteShare,
  onPreviewShare,
  onImportShare,
  onRefresh,
  onRefreshCategories,
  onAdd,
  onUpdate,
  onDelete,
  onAddCategory,
  onDeleteCategory,
  onToast,
}: ProductsPageProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | ProductCategory>('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [categoriesModalOpen, setCategoriesModalOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [deletingProduct, setDeletingProduct] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);

  const categoryNames = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const c of categories) {
      const key = c.name.trim().toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        list.push(c.name);
      }
    }
    return list;
  }, [categories]);

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    return products.filter((p) => {
      if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
      if (!query) return true;
      return (
        p.name.toLowerCase().includes(query) ||
        p.variant.toLowerCase().includes(query) ||
        p.category.toLowerCase().includes(query)
      );
    });
  }, [products, search, categoryFilter]);

  const handleOpenAdd = () => {
    setEditingProduct(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (product: Product) => {
    setEditingProduct(product);
    setModalOpen(true);
  };

  const handleSave = async (input: ProductInput) => {
    if (editingProduct) {
      const res = await onUpdate(editingProduct.id, input);
      if (!res.error) onToast('success', 'Product updated.');
      return { error: res.error };
    }
    const res = await onAdd(input);
    if (!res.error) onToast('success', 'Product added.');
    return { error: res.error };
  };

  const handleConfirmDelete = async () => {
    if (!deletingProduct) return;
    setDeleting(true);
    try {
      const res = await onDelete(deletingProduct.id);
      if (res.error) {
        onToast('error', res.error);
        return;
      }
      onToast('success', 'Product deleted. Old bills remain unchanged.');
      setDeletingProduct(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4 pb-28">
      {/* Header row */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-xl font-bold tracking-tight text-slate-900">Products</h2>
          <p className="text-xs text-slate-500">
            {products.length} {products.length === 1 ? 'item' : 'items'} in your list
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShareModalOpen(true)}
            className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50"
            aria-label="Share or import product list"
            title="Share or import product list"
          >
            <Share2 className="h-4 w-4 text-teal-700" />
            <span className="hidden sm:inline">Share</span>
          </button>
          <button
            type="button"
            onClick={() => setCategoriesModalOpen(true)}
            className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50"
            aria-label="Manage categories"
            title="Manage categories"
          >
            <Tag className="h-4 w-4 text-teal-700" />
            <span className="hidden sm:inline">Categories</span>
          </button>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-800 active:bg-teal-900"
          >
            <Plus className="h-4.5 w-4.5" />
            Add
          </button>
        </div>
      </div>

      {/* Sticky search + category filter */}
      <div className="sticky top-[57px] z-20 -mx-4 bg-[#f6f5f1]/95 px-4 py-2 backdrop-blur-sm space-y-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products or variant..."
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
          {['All', ...categoryNames].map((cat) => {
            const active = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'border-teal-700 bg-teal-700 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setCategoriesModalOpen(true)}
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-dashed border-teal-400 bg-teal-50/70 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100"
            aria-label="Add or delete categories"
          >
            <Plus className="h-3 w-3" />
            Category
          </button>
        </div>
      </div>

      {/* Error banner */}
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

      {/* Loading */}
      {loading && products.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-slate-200/80 bg-white py-14 text-slate-500">
          <Loader2 className="h-6 w-6 animate-spin text-teal-700" />
          <p className="mt-2.5 text-sm font-medium">Loading your products...</p>
        </div>
      ) : products.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
            <PackageOpen className="h-7 w-7" />
          </div>
          <h3 className="mt-4 text-base font-bold text-slate-900">No products yet</h3>
          <p className="mt-1 max-w-xs text-sm text-slate-500">
            Add your own cigarettes, tobacco, pan masala, and other shop items with prices in ₹.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={handleOpenAdd}
              className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-teal-700 px-5 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-800"
            >
              <Plus className="h-4.5 w-4.5" />
              Add your first product
            </button>
            <button
              type="button"
              onClick={() => setShareModalOpen(true)}
              className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50"
            >
              <Share2 className="h-4 w-4 text-teal-700" />
              Import via code
            </button>
          </div>
        </div>
      ) : filteredProducts.length === 0 ? (
        <div className="rounded-3xl border border-slate-200/80 bg-white px-6 py-12 text-center">
          <p className="text-sm font-semibold text-slate-700">No matching products</p>
          <p className="mt-1 text-xs text-slate-500">
            Try clearing your search or changing the category filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCategoryFilter('All');
            }}
            className="mt-3 text-sm font-semibold text-teal-700 hover:text-teal-800"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <ul className="space-y-2">
          {filteredProducts.map((product) => {
            const pricePaise = dbPriceToPaise(product.price);
            return (
              <li
                key={product.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-sm font-bold text-slate-900">
                      {product.name}
                    </span>
                    {product.variant && (
                      <span className="inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700">
                        {product.variant}
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <CategoryBadge category={product.category} />
                    <span className="tabular-nums text-sm font-bold text-teal-800">
                      {formatINR(pricePaise)}
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(product)}
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-teal-700"
                    aria-label={`Edit ${product.name}`}
                  >
                    <Pencil className="h-4.5 w-4.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeletingProduct(product)}
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 transition hover:bg-rose-50 hover:text-rose-600"
                    aria-label={`Delete ${product.name}`}
                  >
                    <Trash2 className="h-4.5 w-4.5" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ProductFormModal
        open={modalOpen}
        editingProduct={editingProduct}
        categories={categoryNames}
        onOpenManageCategories={() => setCategoriesModalOpen(true)}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSave}
      />

      <ManageCategoriesModal
        open={categoriesModalOpen}
        categories={categories}
        products={products}
        loading={categoriesLoading}
        onClose={() => setCategoriesModalOpen(false)}
        onAdd={onAddCategory}
        onDelete={async (category, replacement) => {
          const res = await onDeleteCategory(category, replacement);
          if (!res.error) {
            if (categoryFilter === category.name) {
              setCategoryFilter('All');
            }
            if (res.reassigned) {
              onRefresh();
            }
          }
          return res;
        }}
        onToast={onToast}
      />

      <CatalogShareModal
        open={shareModalOpen}
        categories={categories}
        products={products}
        myShares={myShares}
        loadingShares={loadingShares}
        onLoadMyShares={onLoadMyShares}
        onCreateShare={onCreateShare}
        onDeleteShare={onDeleteShare}
        onPreviewShare={onPreviewShare}
        onImportShare={onImportShare}
        onImported={() => {
          onRefreshCategories();
          onRefresh();
        }}
        onClose={() => setShareModalOpen(false)}
        onToast={onToast}
      />

      <ConfirmDialog
        open={Boolean(deletingProduct)}
        title="Delete product?"
        description={
          deletingProduct
            ? `"${deletingProduct.name}${
                deletingProduct.variant ? ` (${deletingProduct.variant})` : ''
              }" will be removed from your product list. Saved bills will keep their original name and price.`
            : ''
        }
        confirmLabel="Delete"
        destructive
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          if (!deleting) setDeletingProduct(null);
        }}
      />
    </div>
  );
}
