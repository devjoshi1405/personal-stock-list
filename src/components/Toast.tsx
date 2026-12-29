import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'info';

export interface ToastMessage {
  id: number;
  type: ToastType;
  text: string;
}

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  if (!toast) return null;

  const styles = {
    success: 'bg-slate-900 text-white border-slate-800',
    error: 'bg-rose-700 text-white border-rose-800',
    info: 'bg-teal-800 text-white border-teal-900',
  }[toast.type];

  const Icon = {
    success: CheckCircle2,
    error: AlertCircle,
    info: Info,
  }[toast.type];

  return (
    <div
      className="no-print fixed inset-x-0 bottom-24 z-50 flex justify-center px-4 pointer-events-none sm:bottom-6"
      role="status"
      aria-live="polite"
    >
      <div
        className={`pointer-events-auto flex max-w-md w-full items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm font-medium shadow-xl ${styles}`}
      >
        <Icon className="h-4.5 w-4.5 shrink-0" />
        <span className="flex-1 leading-snug">{toast.text}</span>
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-lg p-1 opacity-80 transition hover:opacity-100"
          aria-label="Dismiss message"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
