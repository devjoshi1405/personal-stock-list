import { useCallback, useState } from 'react';
import { getSupabaseErrorMessage, supabase } from '../lib/supabase';

export interface CatalogShareSummary {
  id: string;
  code: string;
  label: string;
  include_prices: boolean;
  category_count: number;
  product_count: number;
  created_at: string;
  expires_at: string;
}

export interface CatalogShareProduct {
  name: string;
  variant: string;
  category: string;
  price: string;
}

export interface CatalogSharePreview {
  code: string;
  label: string;
  include_prices: boolean;
  expires_at: string;
  categories: string[];
  products: CatalogShareProduct[];
}

export interface CatalogImportResult {
  categories_added: number;
  products_added: number;
  products_updated: number;
  products_skipped: number;
}

export function formatShareCode(code: string): string {
  const clean = code.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  if (clean.length === 8) {
    return `${clean.slice(0, 4)}-${clean.slice(4)}`;
  }
  return clean;
}

export function useCatalogShare(userId: string | undefined) {
  const [myShares, setMyShares] = useState<CatalogShareSummary[]>([]);
  const [loadingShares, setLoadingShares] = useState(false);

  const loadMyShares = useCallback(async () => {
    if (!supabase || !userId) {
      setMyShares([]);
      return;
    }

    setLoadingShares(true);
    const { data, error } = await supabase
      .from('catalog_shares')
      .select('id, code, label, include_prices, payload, created_at, expires_at')
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false });

    setLoadingShares(false);
    if (error || !data) return;

    const mapped: CatalogShareSummary[] = data.map((row) => {
      const payload = (row.payload ?? {}) as {
        categories?: unknown[];
        products?: unknown[];
      };
      return {
        id: row.id as string,
        code: row.code as string,
        label: (row.label as string) ?? '',
        include_prices: Boolean(row.include_prices),
        category_count: Array.isArray(payload.categories) ? payload.categories.length : 0,
        product_count: Array.isArray(payload.products) ? payload.products.length : 0,
        created_at: row.created_at as string,
        expires_at: row.expires_at as string,
      };
    });
    setMyShares(mapped);
  }, [userId]);

  const createShare = useCallback(
    async (options: {
      label: string;
      categories: string[] | null;
      includePrices: boolean;
    }): Promise<{ data: CatalogShareSummary | null; error: string | null }> => {
      if (!supabase || !userId) {
        return { data: null, error: 'You must be logged in to share a catalog.' };
      }

      const { data, error } = await supabase.rpc('create_catalog_share', {
        p_label: options.label.trim(),
        p_categories: options.categories && options.categories.length > 0 ? options.categories : null,
        p_include_prices: options.includePrices,
      });

      if (error) {
        return {
          data: null,
          error: getSupabaseErrorMessage(error, 'Could not create share code.'),
        };
      }

      const created = data as CatalogShareSummary;
      setMyShares((prev) => [created, ...prev.filter((s) => s.id !== created.id)]);
      return { data: created, error: null };
    },
    [userId]
  );

  const deleteShare = useCallback(
    async (id: string): Promise<{ error: string | null }> => {
      if (!supabase || !userId) {
        return { error: 'You must be logged in.' };
      }
      const { error } = await supabase.from('catalog_shares').delete().eq('id', id);
      if (error) {
        return { error: getSupabaseErrorMessage(error, 'Could not remove share code.') };
      }
      setMyShares((prev) => prev.filter((s) => s.id !== id));
      return { error: null };
    },
    [userId]
  );

  const previewShare = useCallback(
    async (
      code: string
    ): Promise<{ data: CatalogSharePreview | null; error: string | null }> => {
      if (!supabase || !userId) {
        return { data: null, error: 'You must be logged in to preview a shared list.' };
      }

      const { data, error } = await supabase.rpc('preview_catalog_share', {
        p_code: code.trim(),
      });

      if (error) {
        return {
          data: null,
          error: getSupabaseErrorMessage(error, 'Could not find that share code.'),
        };
      }

      return { data: data as CatalogSharePreview, error: null };
    },
    [userId]
  );

  const importShare = useCallback(
    async (
      code: string,
      updateExisting: boolean
    ): Promise<{ data: CatalogImportResult | null; error: string | null }> => {
      if (!supabase || !userId) {
        return { data: null, error: 'You must be logged in to import a shared list.' };
      }

      const { data, error } = await supabase.rpc('import_catalog_share', {
        p_code: code.trim(),
        p_update_existing: updateExisting,
      });

      if (error) {
        return {
          data: null,
          error: getSupabaseErrorMessage(error, 'Could not import shared list.'),
        };
      }

      return { data: data as CatalogImportResult, error: null };
    },
    [userId]
  );

  return {
    myShares,
    loadingShares,
    loadMyShares,
    createShare,
    deleteShare,
    previewShare,
    importShare,
  };
}
