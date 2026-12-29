import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Loader2, X } from 'lucide-react';
import { paiseToInputString, dbPriceToPaise, parsePriceToPaise } from '../lib/money';
import {
  PRODUCT_CATEGORIES,
  type Product,
  type ProductCategory,
  type ProductInput,
} from '../types/database';

interface ProductFormModalProps {
  open: boolean;
  editingProduct: Product | null;
  onClose: () => void;
  onSubmit: (input: ProductInput) => Promise<{ error: string | null }>;
}

export function ProductFormModal({
  open,
  editingProduct,
  onClose,
  onSubmit,
}: ProductFormModalProps) {
  const [name, setName] = useState('');
  const [variant, setVariant] = useState('');
  const [category, setCategory] = useState<ProductCategory>('Cigarette');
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
      setCategory('Cigarette');
      setPrice('');
    }
  }, [open, editingProduct]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanName = name.trim();
    if (!cleanName) {
      setError('Please enter a product name.');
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
        category,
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
            <span className="block text-sm font-semibold text-slate-700">Category</span>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {PRODUCT_CATEGORIES.map((cat) => {
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`h-11 rounded-xl border text-sm font-semibold transition ${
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
