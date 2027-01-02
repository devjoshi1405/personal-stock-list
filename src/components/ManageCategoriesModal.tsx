import { useMemo, useState, type FormEvent } from 'react';
import { AlertCircle, Loader2, Plus, Tag, Trash2, X } from 'lucide-react';
import type { Category, Product } from '../types/database';
import { CategoryBadge } from './CategoryBadge';

interface ManageCategoriesModalProps {
  open: boolean;
  categories: Category[];
  products: Product[];
  loading: boolean;
  onClose: () => void;
  onAdd: (name: string) => Promise<{ data: Category | null; error: string | null }>;
  onDelete: (
    category: Category,
    replacementCategory?: string
  ) => Promise<{ error: string | null; reassigned: boolean }>;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function ManageCategoriesModal({
  open,
  categories,
  products,
  loading,
  onClose,
  onAdd,
  onDelete,
  onToast,
}: ManageCategoriesModalProps) {
  const [newName, setNewName] = useState('');
  const [adding, setAdding] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Category | null>(null);
  const [replacement, setReplacement] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const usageCount = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of products) {
      const key = p.category.trim().toLowerCase();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }, [products]);

  if (!open) return null;

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const clean = newName.trim();
    if (!clean) {
      setFormError('Please enter a category name.');
      return;
    }

    setAdding(true);
    try {
      const res = await onAdd(clean);
      if (res.error) {
        setFormError(res.error);
        return;
      }
      setNewName('');
      onToast('success', `Category "${clean}" added.`);
    } finally {
      setAdding(false);
    }
  };

  const handleStartDelete = (cat: Category) => {
    setFormError(null);
    const count = usageCount.get(cat.name.trim().toLowerCase()) ?? 0;
    const alternatives = categories.filter((c) => c.id !== cat.id);
    setPendingDelete(cat);
    if (count > 0 && alternatives.length > 0) {
      const otherCat = alternatives.find((c) => c.name.toLowerCase() === 'other');
      setReplacement(otherCat?.name ?? alternatives[0].name);
    } else {
      setReplacement('');
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    const count = usageCount.get(pendingDelete.name.trim().toLowerCase()) ?? 0;
    const alternatives = categories.filter((c) => c.id !== pendingDelete.id);

    if (count > 0 && alternatives.length === 0) {
      setFormError(
        `Add another category first or delete the ${count} product${
          count === 1 ? '' : 's'
        } in "${pendingDelete.name}" before removing it.`
      );
      setPendingDelete(null);
      return;
    }

    setDeletingId(pendingDelete.id);
    setFormError(null);
    try {
      const res = await onDelete(
        pendingDelete,
        count > 0 ? replacement : undefined
      );
      if (res.error) {
        setFormError(res.error);
        return;
      }
      onToast(
        'success',
        res.reassigned
          ? `Category deleted and ${count} product${count === 1 ? '' : 's'} moved to "${replacement}".`
          : `Category "${pendingDelete.name}" deleted.`
      );
      setPendingDelete(null);
    } finally {
      setDeletingId(null);
    }
  };

  const pendingCount = pendingDelete
    ? usageCount.get(pendingDelete.name.trim().toLowerCase()) ?? 0
    : 0;
  const pendingAlternatives = pendingDelete
    ? categories.filter((c) => c.id !== pendingDelete.id)
    : [];

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="manage-categories-title"
      onClick={() => {
        if (!adding && !deletingId) onClose();
      }}
    >
      <div
        className="flex max-h-[88dvh] w-full max-w-md flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <Tag className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 id="manage-categories-title" className="text-lg font-bold text-slate-900">
                Categories
              </h2>
              <p className="text-xs text-slate-500">Add or remove product categories</p>
            </div>
          </div>
          <button
            type="button"
            disabled={adding || Boolean(deletingId)}
            onClick={onClose}
            className="rounded-xl p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Add form */}
        <form onSubmit={handleAdd} className="border-b border-slate-100 px-5 py-4 space-y-2.5">
          <div className="flex gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => {
                setNewName(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder="e.g. Pan Masala, Cold Drink"
              aria-label="New category name"
              className="h-11 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
            />
            <button
              type="submit"
              disabled={adding}
              className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white shadow-xs transition hover:bg-teal-800 disabled:opacity-60"
            >
              {adding ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              Add
            </button>
          </div>

          {formError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{formError}</span>
            </div>
          )}
        </form>

        {/* List */}
        <div className="flex-1 overflow-y-auto px-5 py-3 safe-pb">
          {loading && categories.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-teal-700" />
              Loading categories...
            </div>
          ) : categories.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">
              No categories yet. Add your first category above (for example: Cigarette, Tobacco, Pan Masala).
            </p>
          ) : (
            <ul className="space-y-2">
              {categories.map((cat) => {
                const count = usageCount.get(cat.name.trim().toLowerCase()) ?? 0;
                const isConfirming = pendingDelete?.id === cat.id;
                const isDeleting = deletingId === cat.id;

                return (
                  <li
                    key={cat.id}
                    className={`rounded-2xl border p-3 transition ${
                      isConfirming
                        ? 'border-rose-300 bg-rose-50/60'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex items-center gap-2">
                        <CategoryBadge category={cat.name} />
                        <span className="text-xs text-slate-500">
                          {count} {count === 1 ? 'product' : 'products'}
                        </span>
                      </div>

                      {!isConfirming && (
                        <button
                          type="button"
                          disabled={Boolean(deletingId)}
                          onClick={() => handleStartDelete(cat)}
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                          aria-label={`Delete category ${cat.name}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>

                    {isConfirming && (
                      <div className="mt-2.5 space-y-2.5 border-t border-rose-200/80 pt-2.5">
                        {pendingCount > 0 ? (
                          pendingAlternatives.length > 0 ? (
                            <div className="space-y-1.5">
                              <p className="text-xs font-medium text-rose-900">
                                {pendingCount} {pendingCount === 1 ? 'product uses' : 'products use'}{' '}
                                <strong>{cat.name}</strong>. Move them to:
                              </p>
                              <select
                                value={replacement}
                                onChange={(e) => setReplacement(e.target.value)}
                                className="h-10 w-full rounded-xl border border-rose-200 bg-white px-3 text-sm font-medium text-slate-900 outline-none focus:border-teal-600"
                              >
                                {pendingAlternatives.map((alt) => (
                                  <option key={alt.id} value={alt.name}>
                                    {alt.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                          ) : (
                            <p className="text-xs font-medium text-rose-900">
                              Add another category first or delete the {pendingCount}{' '}
                              {pendingCount === 1 ? 'product' : 'products'} using{' '}
                              <strong>{cat.name}</strong>.
                            </p>
                          )
                        ) : (
                          <p className="text-xs font-medium text-rose-900">
                            Delete category <strong>{cat.name}</strong>?
                          </p>
                        )}

                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => setPendingDelete(null)}
                            className="h-9 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={isDeleting || (pendingCount > 0 && pendingAlternatives.length === 0)}
                            onClick={() => void handleConfirmDelete()}
                            className="flex h-9 items-center justify-center gap-1.5 rounded-xl bg-rose-600 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                          >
                            {isDeleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                            {pendingCount > 0 ? 'Move & Delete' : 'Delete'}
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
