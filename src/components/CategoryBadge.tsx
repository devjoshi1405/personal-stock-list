import type { ProductCategory } from '../types/database';

const KNOWN_CATEGORY_STYLES: Record<string, string> = {
  cigarette: 'bg-sky-50 text-sky-800 border-sky-200/80',
  tobacco: 'bg-amber-50 text-amber-800 border-amber-200/80',
  other: 'bg-slate-100 text-slate-700 border-slate-200/80',
};

const PALETTE = [
  'bg-violet-50 text-violet-800 border-violet-200/80',
  'bg-emerald-50 text-emerald-800 border-emerald-200/80',
  'bg-rose-50 text-rose-800 border-rose-200/80',
  'bg-indigo-50 text-indigo-800 border-indigo-200/80',
  'bg-orange-50 text-orange-800 border-orange-200/80',
  'bg-cyan-50 text-cyan-800 border-cyan-200/80',
];

function getCategoryStyle(category: string): string {
  const key = category.trim().toLowerCase();
  if (KNOWN_CATEGORY_STYLES[key]) return KNOWN_CATEGORY_STYLES[key];

  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) | 0;
  }
  return PALETTE[Math.abs(hash) % PALETTE.length];
}

export function CategoryBadge({ category }: { category: ProductCategory }) {
  return (
    <span
      className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-semibold leading-none ${getCategoryStyle(
        category
      )}`}
    >
      {category}
    </span>
  );
}
