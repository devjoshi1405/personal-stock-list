import { useCallback, useEffect, useState } from 'react';
import { getSupabaseErrorMessage, supabase } from '../lib/supabase';
import type { BillWithItems, SaveBillPayload } from '../types/database';

function sortBillItems(bill: BillWithItems): BillWithItems {
  return {
    ...bill,
    bill_items: [...(bill.bill_items ?? [])].sort((a, b) =>
      a.product_name.localeCompare(b.product_name)
    ),
  };
}

export function useBills(userId: string | undefined) {
  const [bills, setBills] = useState<BillWithItems[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchBills = useCallback(async () => {
    if (!supabase || !userId) {
      setBills([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    const { data, error: fetchError } = await supabase
      .from('bills')
      .select(
        'id, user_id, title, total, created_at, bill_items ( id, bill_id, product_id, product_name, unit_price, qty, amount )'
      )
      .order('created_at', { ascending: false });

    if (fetchError) {
      setError(getSupabaseErrorMessage(fetchError, 'Could not load saved bills.'));
      setLoading(false);
      return;
    }

    const normalized = ((data as BillWithItems[]) ?? []).map(sortBillItems);
    setBills(normalized);
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    void fetchBills();
  }, [fetchBills]);

  const saveBill = useCallback(
    async (payload: SaveBillPayload): Promise<{ data: BillWithItems | null; error: string | null }> => {
      if (!supabase || !userId) {
        return { data: null, error: 'You must be logged in to save a bill.' };
      }

      if (payload.items.length === 0) {
        return { data: null, error: 'Add at least one item before saving the bill.' };
      }

      const { data: savedBillId, error: rpcError } = await supabase.rpc('save_bill', {
        p_bill_id: payload.billId,
        p_title: payload.title.trim(),
        p_created_at: payload.createdAt,
        p_items: payload.items,
      });

      if (rpcError) {
        return { data: null, error: getSupabaseErrorMessage(rpcError, 'Could not save bill.') };
      }

      const id = String(savedBillId);
      const { data: fetchedBill, error: fetchOneError } = await supabase
        .from('bills')
        .select(
          'id, user_id, title, total, created_at, bill_items ( id, bill_id, product_id, product_name, unit_price, qty, amount )'
        )
        .eq('id', id)
        .single();

      if (fetchOneError || !fetchedBill) {
        await fetchBills();
        return {
          data: null,
          error: fetchOneError
            ? getSupabaseErrorMessage(fetchOneError, 'Bill saved, but could not reload details.')
            : null,
        };
      }

      const saved = sortBillItems(fetchedBill as BillWithItems);
      setBills((prev) => {
        const without = prev.filter((b) => b.id !== saved.id);
        return [saved, ...without].sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
      });

      return { data: saved, error: null };
    },
    [fetchBills, userId]
  );

  const deleteBill = useCallback(
    async (id: string): Promise<{ error: string | null }> => {
      if (!supabase || !userId) {
        return { error: 'You must be logged in to delete bills.' };
      }

      const { error: deleteError } = await supabase.from('bills').delete().eq('id', id);
      if (deleteError) {
        return { error: getSupabaseErrorMessage(deleteError, 'Could not delete bill.') };
      }

      setBills((prev) => prev.filter((b) => b.id !== id));
      return { error: null };
    },
    [userId]
  );

  return {
    bills,
    loading,
    error,
    refreshBills: fetchBills,
    saveBill,
    deleteBill,
  };
}
