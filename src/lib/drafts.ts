import { formatShortDate, getRelativeDateLabel, toDateInputValue } from './share';
import type { DraftBillItem } from '../types/database';

export interface DraftList {
  id: string;
  editingBillId: string | null;
  title: string;
  date: string; // YYYY-MM-DD
  items: Record<string, DraftBillItem>;
  updatedAt: number;
}

export interface DraftStoreState {
  activeId: string;
  lists: DraftList[];
}

function generateDraftId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `draft-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createDraftList(options?: {
  title?: string;
  date?: string;
  editingBillId?: string | null;
  items?: Record<string, DraftBillItem>;
}): DraftList {
  return {
    id: generateDraftId(),
    editingBillId: options?.editingBillId ?? null,
    title: options?.title ?? '',
    date: options?.date ?? toDateInputValue(),
    items: options?.items ?? {},
    updatedAt: Date.now(),
  };
}

export function getDraftListLabel(list: DraftList): string {
  const cleanTitle = list.title.trim();
  if (cleanTitle) return cleanTitle;
  const rel = getRelativeDateLabel(list.date);
  if (rel) return rel;
  return formatShortDate(list.date);
}

export function getDraftStorageKey(userId: string): string {
  return `stock-bill:drafts:v1:${userId}`;
}

export function createInitialDraftStore(): DraftStoreState {
  const first = createDraftList();
  return {
    activeId: first.id,
    lists: [first],
  };
}

export function loadDraftStore(userId: string): DraftStoreState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return createInitialDraftStore();
  }

  try {
    const raw = window.localStorage.getItem(getDraftStorageKey(userId));
    if (!raw) return createInitialDraftStore();

    const parsed = JSON.parse(raw) as Partial<DraftStoreState>;
    if (!Array.isArray(parsed.lists) || parsed.lists.length === 0) {
      return createInitialDraftStore();
    }

    const validLists: DraftList[] = parsed.lists
      .filter((item): item is DraftList => Boolean(item && typeof item.id === 'string'))
      .map((item) => ({
        id: item.id,
        editingBillId: typeof item.editingBillId === 'string' ? item.editingBillId : null,
        title: typeof item.title === 'string' ? item.title : '',
        date:
          typeof item.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date)
            ? item.date
            : toDateInputValue(),
        items: item.items && typeof item.items === 'object' ? item.items : {},
        updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : Date.now(),
      }));

    if (validLists.length === 0) {
      return createInitialDraftStore();
    }

    const activeId = validLists.some((l) => l.id === parsed.activeId)
      ? (parsed.activeId as string)
      : validLists[0].id;

    return { activeId, lists: validLists };
  } catch {
    return createInitialDraftStore();
  }
}

export function saveDraftStore(userId: string, state: DraftStoreState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(getDraftStorageKey(userId), JSON.stringify(state));
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

export function getDraftItemCount(list: DraftList): number {
  let count = 0;
  for (const item of Object.values(list.items)) {
    if (item.qty > 0) count += 1;
  }
  return count;
}
