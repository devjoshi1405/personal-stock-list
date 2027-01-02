import { useCallback, useEffect, useMemo, useState } from 'react';
import { getSupabaseErrorMessage, supabase } from '../lib/supabase';
import { DEFAULT_PRODUCT_CATEGORIES, type Category } from '../types/database';

export async function seedDefaultCategoriesForUser(userId: string): Promise<void> {
  if (!supabase) return;
  try {
    const rows = DEFAULT_PRODUCT_CATEGORIES.map((name) => ({
      user_id: userId,
      name,
    }));
    await supabase.from('categories').upsert(rows, { ignoreDuplicates: true });
  } catch {
    // Non-fatal: user can always add categories manually
  }
}

export function useCategories(userId: string | undefined) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchCategories = useCallback(async () => {
    if (!supabase || !userId) {
      setCategories([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    const { data, error: fetchError } = await supabase
      .from('categories')
      .select('id, user_id, name, created_at')
      .order('name', { ascending: true });

    if (fetchError) {
      setError(getSupabaseErrorMessage(fetchError, 'Could not load categories.'));
      setLoading(false);
      return;
    }

    setCategories((data as Category[]) ?? []);
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    void fetchCategories();
  }, [fetchCategories]);

  const addCategory = useCallback(
    async (rawName: string): Promise<{ data: Category | null; error: string | null }> => {
      if (!supabase || !userId) {
        return { data: null, error: 'You must be logged in to add categories.' };
      }

      const cleanName = rawName.trim();
      if (!cleanName) {
        return { data: null, error: 'Please enter a category name.' };
      }

      const duplicate = categories.some(
        (c) => c.name.trim().toLowerCase() === cleanName.toLowerCase()
      );
      if (duplicate) {
        return { data: null, error: 'A category with this name already exists.' };
      }

      const { data, error: insertError } = await supabase
        .from('categories')
        .insert({
          user_id: userId,
          name: cleanName,
        })
        .select('id, user_id, name, created_at')
        .single();

      if (insertError) {
        const errCode = (insertError as { code?: string }).code;
        if (errCode === '23505') {
          return { data: null, error: 'A category with this name already exists.' };
        }
        return {
          data: null,
          error: getSupabaseErrorMessage(insertError, 'Could not add category.'),
        };
      }

      const created = data as Category;
      setCategories((prev) =>
        [...prev, created].sort((a, b) => a.name.localeCompare(b.name))
      );
      return { data: created, error: null };
    },
    [categories, userId]
  );

  const deleteCategory = useCallback(
    async (
      category: Category,
      replacementCategory?: string
    ): Promise<{ error: string | null; reassigned: boolean }> => {
      if (!supabase || !userId) {
        return { error: 'You must be logged in to delete categories.', reassigned: false };
      }

      let reassigned = false;
      if (replacementCategory && replacementCategory.trim()) {
        const { error: reassignError } = await supabase
          .from('products')
          .update({ category: replacementCategory.trim() })
          .eq('category', category.name);

        if (reassignError) {
          return {
            error: getSupabaseErrorMessage(
              reassignError,
              'Could not move products to the new category.'
            ),
            reassigned: false,
          };
        }
        reassigned = true;
      }

      const { error: deleteError } = await supabase
        .from('categories')
        .delete()
        .eq('id', category.id);

      if (deleteError) {
        return {
          error: getSupabaseErrorMessage(deleteError, 'Could not delete category.'),
          reassigned,
        };
      }

      setCategories((prev) => prev.filter((c) => c.id !== category.id));
      return { error: null, reassigned };
    },
    [userId]
  );

  const categoryNames = useMemo(
    () => categories.map((c) => c.name),
    [categories]
  );

  return {
    categories,
    categoryNames,
    loading,
    error,
    refreshCategories: fetchCategories,
    addCategory,
    deleteCategory,
  };
}
