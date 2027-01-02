import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Loader2,
  MessageCircle,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatShareCode,
  type CatalogImportResult,
  type CatalogSharePreview,
  type CatalogShareSummary,
} from '../hooks/useCatalogShare';
import { dbPriceToPaise, formatINR } from '../lib/money';
import { buildWhatsAppUrl, copyTextToClipboard, formatBillDate } from '../lib/share';
import type { Category, Product } from '../types/database';
import { CategoryBadge } from './CategoryBadge';

interface CatalogShareModalProps {
  open: boolean;
  categories: Category[];
  products: Product[];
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
  onImported: () => void;
  onClose: () => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function CatalogShareModal({
  open,
  categories,
  products,
  myShares,
  loadingShares,
  onLoadMyShares,
  onCreateShare,
  onDeleteShare,
  onPreviewShare,
  onImportShare,
  onImported,
  onClose,
  onToast,
}: CatalogShareModalProps) {
  const [mode, setMode] = useState<'share' | 'import'>('share');

  // Share state
  const [label, setLabel] = useState('');
  const [selectedCats, setSelectedCats] = useState<string[]>([]); // empty = all
  const [includePrices, setIncludePrices] = useState(true);
  const [creating, setCreating] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [latestShare, setLatestShare] = useState<CatalogShareSummary | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  // Import state
  const [codeInput, setCodeInput] = useState('');
  const [previewing, setPreviewing] = useState(false);
  const [preview, setPreview] = useState<CatalogSharePreview | null>(null);
  const [updateExisting, setUpdateExisting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const onLoadMySharesRef = useRef(onLoadMyShares);
  onLoadMySharesRef.current = onLoadMyShares;

  useEffect(() => {
    if (!open) return;
    setShareError(null);
    setImportError(null);
    setLatestShare(null);
    setPreview(null);
    setCodeInput('');
    onLoadMySharesRef.current();
  }, [open]);

  if (!open) return null;

  const canShareAny = categories.length > 0 || products.length > 0;

  const toggleCategory = (name: string) => {
    setSelectedCats((prev) =>
      prev.includes(name) ? prev.filter((c) => c !== name) : [...prev, name]
    );
  };

  const buildShareMessage = (share: CatalogShareSummary) => {
    const formatted = formatShareCode(share.code);
    const titlePart = share.label ? ` "${share.label}"` : '';
    return [
      `Stock Bill product list${titlePart}`,
      `Includes ${share.category_count} ${
        share.category_count === 1 ? 'category' : 'categories'
      } & ${share.product_count} ${share.product_count === 1 ? 'product' : 'products'}${
        share.include_prices ? ' (with prices)' : ' (without prices)'
      }.`,
      '',
      `Import code: ${formatted}`,
      '',
      'Open Stock Bill -> Products -> Share / Import -> paste this code.',
    ].join('\n');
  };

  const handleCopyCode = async (code: string) => {
    const formatted = formatShareCode(code);
    const ok = await copyTextToClipboard(formatted);
    onToast(
      ok ? 'success' : 'error',
      ok ? `Code ${formatted} copied.` : 'Could not copy code.'
    );
  };

  const handleShareCodeMessage = async (share: CatalogShareSummary) => {
    const text = buildShareMessage(share);
    if (Capacitor.isNativePlatform()) {
      try {
        await Share.share({
          title: 'Stock Bill Product List Code',
          text,
          dialogTitle: 'Share Catalog Code',
        });
      } catch {
        // User cancelled
      }
      return;
    }
    window.open(buildWhatsAppUrl(text), '_blank', 'noopener,noreferrer');
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setShareError(null);
    setCreating(true);
    try {
      const res = await onCreateShare({
        label,
        categories: selectedCats.length > 0 ? selectedCats : null,
        includePrices,
      });
      if (res.error) {
        setShareError(res.error);
        return;
      }
      if (res.data) {
        setLatestShare(res.data);
        setLabel('');
        onToast('success', 'Share code created! Valid for 7 days.');
      }
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (id: string) => {
    setRevokingId(id);
    try {
      const res = await onDeleteShare(id);
      if (res.error) {
        onToast('error', res.error);
        return;
      }
      if (latestShare?.id === id) setLatestShare(null);
      onToast('info', 'Share code deleted.');
    } finally {
      setRevokingId(null);
    }
  };

  const handlePreview = async (e: FormEvent) => {
    e.preventDefault();
    setImportError(null);
    setPreview(null);

    const cleaned = codeInput.replace(/[^A-Za-z0-9]/g, '');
    if (cleaned.length !== 8) {
      setImportError('Please enter the 8-character share code (e.g. 7K4M-2X9P).');
      return;
    }

    setPreviewing(true);
    try {
      const res = await onPreviewShare(cleaned);
      if (res.error) {
        setImportError(res.error);
        return;
      }
      setPreview(res.data);
    } finally {
      setPreviewing(false);
    }
  };

  const handleConfirmImport = async () => {
    if (!preview) return;
    setImportError(null);
    setImporting(true);
    try {
      const res = await onImportShare(preview.code, updateExisting);
      if (res.error) {
        setImportError(res.error);
        return;
      }
      if (res.data) {
        const parts: string[] = [];
        if (res.data.categories_added > 0) {
          parts.push(
            `${res.data.categories_added} ${
              res.data.categories_added === 1 ? 'category' : 'categories'
            } added`
          );
        }
        if (res.data.products_added > 0) {
          parts.push(`${res.data.products_added} added`);
        }
        if (res.data.products_updated > 0) {
          parts.push(`${res.data.products_updated} updated`);
        }
        if (res.data.products_skipped > 0) {
          parts.push(`${res.data.products_skipped} skipped`);
        }
        onToast('success', parts.length > 0 ? `Imported: ${parts.join(', ')}.` : 'Already up to date.');
        onImported();
        onClose();
      }
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="catalog-share-title"
      onClick={() => {
        if (!creating && !importing && !previewing) onClose();
      }}
    >
      <div
        className="flex max-h-[90dvh] w-full max-w-md flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <Share2 className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 id="catalog-share-title" className="text-lg font-bold text-slate-900">
                Share / Import List
              </h2>
              <p className="text-xs text-slate-500">
                Share categories & products with another user
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={creating || importing}
            onClick={onClose}
            className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode switch */}
        <div className="px-5 pt-4">
          <div className="grid grid-cols-2 rounded-2xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('share');
                setImportError(null);
              }}
              className={`flex h-9 items-center justify-center gap-1.5 rounded-xl text-sm font-semibold transition ${
                mode === 'share'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Share2 className="h-4 w-4" />
              Share
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('import');
                setShareError(null);
              }}
              className={`flex h-9 items-center justify-center gap-1.5 rounded-xl text-sm font-semibold transition ${
                mode === 'import'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Download className="h-4 w-4" />
              Import
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 safe-pb space-y-4">
          {mode === 'share' ? (
            <>
              {latestShare && (
                <div className="rounded-2xl border border-teal-300 bg-teal-50 p-4 text-center space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-teal-800">
                    Share this code with the other user
                  </p>
                  <p className="font-mono text-3xl font-extrabold tracking-widest text-slate-900">
                    {formatShareCode(latestShare.code)}
                  </p>
                  <p className="text-xs text-teal-900/80">
                    {latestShare.category_count}{' '}
                    {latestShare.category_count === 1 ? 'category' : 'categories'} ·{' '}
                    {latestShare.product_count}{' '}
                    {latestShare.product_count === 1 ? 'product' : 'products'} ·{' '}
                    {latestShare.include_prices ? 'With prices' : 'Without prices'}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyCode(latestShare.code)}
                      className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-teal-300 bg-white text-xs font-bold text-teal-900 hover:bg-teal-100/50"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Copy Code
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleShareCodeMessage(latestShare)}
                      className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      {Capacitor.isNativePlatform() ? 'Share' : 'WhatsApp'}
                    </button>
                  </div>
                </div>
              )}

              <form onSubmit={handleCreate} className="space-y-4">
                <div>
                  <label
                    htmlFor="share-label"
                    className="block text-sm font-semibold text-slate-700"
                  >
                    List label <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  <input
                    id="share-label"
                    type="text"
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    placeholder="e.g. Full shop list, Cigarettes"
                    className="mt-1.5 h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <span className="block text-sm font-semibold text-slate-700">
                      Categories to share
                    </span>
                    {selectedCats.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedCats([])}
                        className="text-xs font-semibold text-teal-700 hover:text-teal-800"
                      >
                        Select all
                      </button>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {selectedCats.length === 0
                      ? 'All categories and products will be shared.'
                      : `${selectedCats.length} selected`}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {categories.map((cat) => {
                      const active = selectedCats.includes(cat.name);
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => toggleCategory(cat.name)}
                          className={`inline-flex h-9 items-center gap-1 rounded-xl border px-3 text-xs font-semibold transition ${
                            active
                              ? 'border-teal-700 bg-teal-700 text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {active && <Check className="h-3.5 w-3.5" />}
                          {cat.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={includePrices}
                  onClick={() => setIncludePrices((prev) => !prev)}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-left"
                >
                  <div>
                    <p className="text-xs font-semibold text-slate-900">Include prices (₹)</p>
                    <p className="text-[11px] text-slate-500">
                      {includePrices
                        ? 'Receiver gets product prices too'
                        : 'Items are imported with ₹0 price'}
                    </p>
                  </div>
                  <span
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      includePrices ? 'bg-teal-700' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-4.5 w-4.5 rounded-full bg-white shadow-sm transition-transform ${
                        includePrices ? 'translate-x-5.5' : 'translate-x-0.5'
                      }`}
                    />
                  </span>
                </button>

                {shareError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{shareError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={creating || !canShareAny}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-teal-700 text-sm font-bold text-white shadow-xs transition hover:bg-teal-800 disabled:opacity-50"
                >
                  {creating ? (
                    <Loader2 className="h-4.5 w-4.5 animate-spin" />
                  ) : (
                    <Share2 className="h-4.5 w-4.5" />
                  )}
                  Create Share Code
                </button>
              </form>

              {/* Active share codes */}
              {(loadingShares || myShares.length > 0) && (
                <div className="border-t border-slate-100 pt-4 space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Your active codes
                  </p>
                  {loadingShares && myShares.length === 0 ? (
                    <div className="flex items-center gap-2 py-3 text-xs text-slate-500">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Loading codes...
                    </div>
                  ) : (
                    <ul className="space-y-2">
                      {myShares.map((s) => (
                        <li
                          key={s.id}
                          className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3"
                        >
                          <div className="min-w-0">
                            <p className="font-mono text-sm font-bold text-slate-900">
                              {formatShareCode(s.code)}
                            </p>
                            <p className="truncate text-[11px] text-slate-500">
                              {s.label ? `${s.label} · ` : ''}
                              {s.category_count} cat · {s.product_count} items · exp{' '}
                              {formatBillDate(s.expires_at)}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleCopyCode(s.code)}
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                              aria-label="Copy share code"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleShareCodeMessage(s)}
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-emerald-600 hover:bg-emerald-50"
                              aria-label="Share code"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={revokingId === s.id}
                              onClick={() => void handleRevoke(s.id)}
                              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                              aria-label="Delete share code"
                            >
                              {revokingId === s.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              <form onSubmit={handlePreview} className="space-y-3">
                <div>
                  <label
                    htmlFor="import-code"
                    className="block text-sm font-semibold text-slate-700"
                  >
                    Enter share code
                  </label>
                  <div className="mt-1.5 flex gap-2">
                    <input
                      id="import-code"
                      type="text"
                      value={codeInput}
                      onChange={(e) => {
                        setCodeInput(e.target.value.toUpperCase());
                        if (importError) setImportError(null);
                      }}
                      placeholder="7K4M-2X9P"
                      className="h-12 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 font-mono text-base font-bold uppercase tracking-wider text-slate-900 outline-none placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
                    />
                    <button
                      type="submit"
                      disabled={previewing}
                      className="inline-flex h-12 shrink-0 items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                    >
                      {previewing && <Loader2 className="h-4 w-4 animate-spin" />}
                      Preview
                    </button>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Ask the other user to tap <strong>Share / Import → Share</strong> to get a code.
                  </p>
                </div>

                {importError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800"
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{importError}</span>
                  </div>
                )}
              </form>

              {preview && (
                <div className="space-y-3 rounded-2xl border border-teal-200 bg-teal-50/40 p-4">
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      {preview.label || `Shared List (${formatShareCode(preview.code)})`}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {preview.categories.length}{' '}
                      {preview.categories.length === 1 ? 'category' : 'categories'} ·{' '}
                      {preview.products.length}{' '}
                      {preview.products.length === 1 ? 'product' : 'products'} ·{' '}
                      {preview.include_prices ? 'Prices included' : 'Prices set to ₹0'}
                    </p>
                  </div>

                  {preview.categories.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {preview.categories.map((cat) => (
                        <CategoryBadge key={cat} category={cat} />
                      ))}
                    </div>
                  )}

                  {preview.products.length > 0 && (
                    <ul className="max-h-44 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white px-3">
                      {preview.products.map((p, idx) => (
                        <li
                          key={`${p.name}-${p.variant}-${idx}`}
                          className="flex items-center justify-between gap-2 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <span className="font-semibold text-slate-900">{p.name}</span>
                            {p.variant && (
                              <span className="ml-1 text-slate-500">({p.variant})</span>
                            )}
                            <span className="ml-1.5 text-[10px] text-slate-400">
                              {p.category}
                            </span>
                          </div>
                          <span className="tabular-nums shrink-0 font-bold text-teal-800">
                            {preview.include_prices
                              ? formatINR(dbPriceToPaise(p.price))
                              : '₹0'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="space-y-1.5">
                    <span className="block text-xs font-semibold text-slate-700">
                      If a product already exists in your list:
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setUpdateExisting(false)}
                        className={`h-9 rounded-xl border text-xs font-semibold transition ${
                          !updateExisting
                            ? 'border-teal-700 bg-teal-700 text-white'
                            : 'border-slate-200 bg-white text-slate-700'
                        }`}
                      >
                        Skip existing
                      </button>
                      <button
                        type="button"
                        onClick={() => setUpdateExisting(true)}
                        className={`h-9 rounded-xl border text-xs font-semibold transition ${
                          updateExisting
                            ? 'border-teal-700 bg-teal-700 text-white'
                            : 'border-slate-200 bg-white text-slate-700'
                        }`}
                      >
                        Update prices
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={importing}
                    onClick={() => void handleConfirmImport()}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-teal-700 text-sm font-bold text-white shadow-xs transition hover:bg-teal-800 disabled:opacity-60"
                  >
                    {importing ? (
                      <Loader2 className="h-4.5 w-4.5 animate-spin" />
                    ) : (
                      <Download className="h-4.5 w-4.5" />
                    )}
                    Import to My List
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
