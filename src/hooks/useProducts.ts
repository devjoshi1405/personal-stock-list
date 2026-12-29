import { useCallback, useEffect, useState } from 'react';
import { paiseToDecimalString } from '../lib/money';
import { getSupabaseErrorMessage, supabase } from '../lib/supabase';
import {
  normalizeProductKey,
  type Product,
  type ProductInput,
} from '../types/database';

export function useProducts(userId: string | undefined) {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchProducts = useCallback(async () => {
    if (!supabase || !userId) {
      setProducts([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    const { data, error: fetchError } = await supabase
      .from('products')
      .select('id, user_id, name, variant, category, price, created_at')
      .order('name', { ascending: true })
      .order('variant', { ascending: true });

    if (fetchError) {
      setError(getSupabaseErrorMessage(fetchError, 'Could not load products.'));
      setLoading(false);
      return;
    }

    setProducts((data as Product[]) ?? []);
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    void fetchProducts();
  }, [fetchProducts]);

  const addProduct = useCallback(
    async (input: ProductInput): Promise<{ data: Product | null; error: string | null }> => {
      if (!supabase || !userId) {
        return { data: null, error: 'You must be logged in to add products.' };
      }

      const cleanName = input.name.trim();
      const cleanVariant = input.variant.trim();
      if (!cleanName) {
        return { data: null, error: 'Product name is required.' };
      }
      if (!Number.isSafeInteger(input.pricePaise) || input.pricePaise < 0) {
        return { data: null, error: 'Price cannot be negative.' };
      }

      const candidateKey = normalizeProductKey(cleanName, cleanVariant);
      const duplicate = products.some(
        (p) => normalizeProductKey(p.name, p.variant) === candidateKey
      );
      if (duplicate) {
        return {
          data: null,
          error: 'A product with this same name and variant already exists.',
        };
      }

      const { data, error: insertError } = await supabase
        .from('products')
        .insert({
          user_id: userId,
          name: cleanName,
          variant: cleanVariant,
          category: input.category,
          price: paiseToDecimalString(input.pricePaise),
        })
        .select('id, user_id, name, variant, category, price, created_at')
        .single();

      if (insertError) {
        return { data: null, error: getSupabaseErrorMessage(insertError, 'Could not add product.') };
      }

      const created = data as Product;
      setProducts((prev) =>
        [...prev, created].sort(
          (a, b) => a.name.localeCompare(b.name) || a.variant.localeCompare(b.variant)
        )
      );
      return { data: created, error: null };
    },
    [products, userId]
  );

  const updateProduct = useCallback(
    async (
      id: string,
      input: ProductInput
    ): Promise<{ data: Product | null; error: string | null }> => {
      if (!supabase || !userId) {
        return { data: null, error: 'You must be logged in to update products.' };
      }

      const cleanName = input.name.trim();
      const cleanVariant = input.variant.trim();
      if (!cleanName) {
        return { data: null, error: 'Product name is required.' };
      }
      if (!Number.isSafeInteger(input.pricePaise) || input.pricePaise < 0) {
        return { data: null, error: 'Price cannot be negative.' };
      }

      const candidateKey = normalizeProductKey(cleanName, cleanVariant);
      const duplicate = products.some(
        (p) => p.id !== id && normalizeProductKey(p.name, p.variant) === candidateKey
      );
      if (duplicate) {
        return {
          data: null,
          error: 'A product with this same name and variant already exists.',
        };
      }

      const { data, error: updateError } = await supabase
        .from('products')
        .update({
          name: cleanName,
          variant: cleanVariant,
          category: input.category,
          price: paiseToDecimalString(input.pricePaise),
        })
        .eq('id', id)
        .select('id, user_id, name, variant, category, price, created_at')
        .single();

      if (updateError) {
        return { data: null, error: getSupabaseErrorMessage(updateError, 'Could not update product.') };
      }

      const updated = data as Product;
      setProducts((prev) =>
        prev
          .map((p) => (p.id === id ? updated : p))
          .sort((a, b) => a.name.localeCompare(b.name) || a.variant.localeCompare(b.variant))
      );
      return { data: updated, error: null };
    },
    [products, userId]
  );

  const deleteProduct = useCallback(
    async (id: string): Promise<{ error: string | null }> => {
      if (!supabase || !userId) {
        return { error: 'You must be logged in to delete products.' };
      }

      const { error: deleteError } = await supabase.from('products').delete().eq('id', id);
      if (deleteError) {
        return { error: getSupabaseErrorMessage(deleteError, 'Could not delete product.') };
      }

      setProducts((prev) => prev.filter((p) => p.id !== id));
      return { error: null };
    },
    [userId]
  );

  return {
    products,
    loading,
    error,
    refreshProducts: fetchProducts,
    addProduct,
    updateProduct,
    deleteProduct,
  };
}
