import type { ProductCategory } from '../types/database';

const CATEGORY_STYLES: Record<ProductCategory, string> = {
  Cigarette: 'bg-sky-50 text-sky-800 border-sky-200/80',
  Tobacco: 'bg-amber-50 text-amber-800 border-amber-200/80',
  Other: 'bg-slate-100 text-slate-700 border-slate-200/80',
};

export function CategoryBadge({ category }: { category: ProductCategory }) {
  return (
    <span
      className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-semibold leading-none ${CATEGORY_STYLES[category]}`}
    >
      {category}
    </span>
  );
}
