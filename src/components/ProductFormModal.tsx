import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Loader2, Tag, X } from 'lucide-react';
import { paiseToInputString, dbPriceToPaise, parsePriceToPaise } from '../lib/money';
import type { Product, ProductCategory, ProductInput } from '../types/database';

interface ProductFormModalProps {
  open: boolean;
  editingProduct: Product | null;
  categories: ProductCategory[];
  onOpenManageCategories: () => void;
  onClose: () => void;
  onSubmit: (input: ProductInput) => Promise<{ error: string | null }>;
}

export function ProductFormModal({
  open,
  editingProduct,
  categories,
  onOpenManageCategories,
  onClose,
  onSubmit,
}: ProductFormModalProps) {
  const [name, setName] = useState('');
  const [variant, setVariant] = useState('');
  const [category, setCategory] = useState<ProductCategory>('');
  const [price, setPrice] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSaving(false);
    if (editingProduct) {
      setName(editingProduct.name);
      setVariant(editingProduct.variant);
      setCategory(editingProduct.category);
      setPrice(paiseToInputString(dbPriceToPaise(editingProduct.price)));
    } else {
      setName('');
      setVariant('');
      setCategory((prev) =>
        prev && categories.some((c) => c.toLowerCase() === prev.toLowerCase())
          ? prev
          : categories[0] ?? 'Other'
      );
      setPrice('');
    }
    // Intentionally exclude `categories` so managing categories mid-form never wipes typed fields.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingProduct]);

  useEffect(() => {
    if (!open || editingProduct) return;
    if (!category && categories.length > 0) {
      setCategory(categories[0]);
    }
  }, [open, editingProduct, category, categories]);

  if (!open) return null;

  const selectableCategories =
    editingProduct &&
    editingProduct.category &&
    !categories.some((c) => c.toLowerCase() === editingProduct.category.toLowerCase())
      ? [editingProduct.category, ...categories]
      : categories;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanName = name.trim();
    if (!cleanName) {
      setError('Please enter a product name.');
      return;
    }

    const cleanCategory = category.trim();
    if (!cleanCategory) {
      setError('Please select or add a category.');
      return;
    }

    const pricePaise = parsePriceToPaise(price);
    if (pricePaise === null) {
      setError('Enter a valid price in ₹ (0 or more, up to 2 decimal places).');
      return;
    }

    setSaving(true);
    try {
      const result = await onSubmit({
        name: cleanName,
        variant: variant.trim(),
        category: cleanCategory,
        pricePaise,
      });
      if (result.error) {
        setError(result.error);
        return;
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-form-title"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <div
        className="w-full max-w-md rounded-t-3xl bg-white p-5 pb-7 shadow-2xl sm:rounded-3xl sm:pb-6 safe-pb"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 id="product-form-title" className="text-lg font-bold text-slate-900">
            {editingProduct ? 'Edit Product' : 'Add Product'}
          </h2>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="rounded-xl p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
          <div>
            <label htmlFor="product-name" className="block text-sm font-semibold text-slate-700">
              Product name <span className="text-rose-600">*</span>
            </label>
            <input
              id="product-name"
              type="text"
              autoFocus
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Product name"
              className="mt-1.5 h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
            />
          </div>

          <div>
            <label htmlFor="product-variant" className="block text-sm font-semibold text-slate-700">
              Variant <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="product-variant"
              type="text"
              value={variant}
              onChange={(e) => setVariant(e.target.value)}
              placeholder="e.g. 5 wali, 10 wali, 20 wali"
              className="mt-1.5 h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
            />
          </div>

          <div>
            <div className="flex items-center justify-between">
              <span className="block text-sm font-semibold text-slate-700">Category</span>
              <button
                type="button"
                onClick={onOpenManageCategories}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-teal-700 transition hover:bg-teal-50"
              >
                <Tag className="h-3.5 w-3.5" />
                Add / delete
              </button>
            </div>

            {selectableCategories.length === 0 ? (
              <button
                type="button"
                onClick={onOpenManageCategories}
                className="mt-1.5 flex h-11 w-full items-center justify-center rounded-xl border border-dashed border-teal-400 bg-teal-50/70 text-sm font-semibold text-teal-800 hover:bg-teal-100"
              >
                + Add your first category
              </button>
            ) : (
              <div className="mt-1.5 flex flex-wrap gap-2">
                {selectableCategories.map((cat) => {
                  const active = category === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`h-10 rounded-xl border px-3.5 text-sm font-semibold transition ${
                        active
                          ? 'border-teal-700 bg-teal-700 text-white shadow-xs'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <label htmlFor="product-price" className="block text-sm font-semibold text-slate-700">
              Price (₹) <span className="text-rose-600">*</span>
            </label>
            <div className="relative mt-1.5">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-base font-semibold text-slate-500">
                ₹
              </span>
              <input
                id="product-price"
                type="text"
                inputMode="decimal"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="0.00"
                className="tabular-nums h-12 w-full rounded-xl border border-slate-300 bg-white pl-8 pr-3.5 text-base font-semibold text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
              />
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Updating a price will not change previously saved bills.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="h-12 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex h-12 items-center justify-center gap-2 rounded-xl bg-teal-700 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-800 active:bg-teal-900 disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingProduct ? 'Save Changes' : 'Add Product'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
