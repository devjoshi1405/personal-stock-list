import { useEffect, useState, type FormEvent } from 'react';
import { Calendar, X } from 'lucide-react';
import { formatShortDate, offsetDateInputValue } from '../lib/share';

interface ListMetaModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialTitle: string;
  initialDate: string;
  onClose: () => void;
  onSubmit: (title: string, date: string) => void;
}

export function ListMetaModal({
  open,
  mode,
  initialTitle,
  initialDate,
  onClose,
  onSubmit,
}: ListMetaModalProps) {
  const [title, setTitle] = useState(initialTitle);
  const [date, setDate] = useState(initialDate);

  useEffect(() => {
    if (!open) return;
    setTitle(initialTitle);
    setDate(initialDate);
  }, [open, initialTitle, initialDate]);

  if (!open) return null;

  const quickDates = [
    { label: 'Today', value: offsetDateInputValue(0) },
    { label: 'Tomorrow', value: offsetDateInputValue(1) },
    { label: 'Day after', value: offsetDateInputValue(2) },
  ];

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!date) return;
    onSubmit(title.trim(), date);
    onClose();
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="list-meta-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-3xl bg-white p-5 pb-7 shadow-2xl sm:rounded-3xl sm:pb-6 safe-pb"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 id="list-meta-title" className="text-lg font-bold text-slate-900">
            {mode === 'create' ? 'Create New List' : 'List Name & Date'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <span className="block text-sm font-semibold text-slate-700">Quick date</span>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {quickDates.map((q) => {
                const active = date === q.value;
                return (
                  <button
                    key={q.label}
                    type="button"
                    onClick={() => setDate(q.value)}
                    className={`rounded-xl border px-2 py-2.5 text-center transition ${
                      active
                        ? 'border-teal-700 bg-teal-700 text-white shadow-xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="block text-xs font-bold leading-tight">{q.label}</span>
                    <span
                      className={`mt-0.5 block text-[11px] ${
                        active ? 'text-teal-100' : 'text-slate-400'
                      }`}
                    >
                      {formatShortDate(q.value)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="list-meta-date" className="block text-sm font-semibold text-slate-700">
              Or pick any date
            </label>
            <div className="relative mt-1.5">
              <Calendar className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-slate-400" />
              <input
                id="list-meta-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="h-12 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 text-base text-slate-900 outline-none transition focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
              />
            </div>
          </div>

          <div>
            <label htmlFor="list-meta-name" className="block text-sm font-semibold text-slate-700">
              List name <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="list-meta-name"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Tomorrow morning, Distributor A"
              className="mt-1.5 h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-base text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/20"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-12 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-12 rounded-xl bg-teal-700 text-sm font-bold text-white shadow-xs transition hover:bg-teal-800 active:bg-teal-900"
            >
              {mode === 'create' ? 'Create List' : 'Save Details'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
