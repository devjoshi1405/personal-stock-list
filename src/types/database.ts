export type ProductCategory = string;

export const DEFAULT_PRODUCT_CATEGORIES = ['Cigarette', 'Tobacco', 'Other'] as const;

export interface Category {
  id: string;
  user_id: string;
  name: string;
  created_at: string;
}

export interface Product {
  id: string;
  user_id: string;
  name: string;
  variant: string;
  category: ProductCategory;
  price: string | number;
  created_at: string;
}

export interface ProductInput {
  name: string;
  variant: string;
  category: ProductCategory;
  pricePaise: number;
}

export interface Bill {
  id: string;
  user_id: string;
  title: string;
  total: string | number;
  created_at: string;
}

export interface BillItem {
  id: string;
  bill_id: string;
  product_id: string | null;
  product_name: string;
  unit_price: string | number;
  qty: number;
  amount: string | number;
}

export interface BillWithItems extends Bill {
  bill_items: BillItem[];
}

export interface DraftBillItem {
  key: string;
  product_id: string | null;
  product_name: string;
  unit_price_paise: number;
  qty: number;
  category?: ProductCategory;
  is_snapshot?: boolean;
  is_deleted_product?: boolean;
}

export interface SaveBillPayload {
  billId: string | null;
  title: string;
  createdAt: string;
  items: Array<{
    product_id: string | null;
    product_name: string;
    unit_price: string;
    qty: number;
  }>;
}

export type AppTab = 'new-bill' | 'bills' | 'products';

export function formatProductDisplayName(name: string, variant: string): string {
  const cleanName = name.trim();
  const cleanVariant = variant.trim();
  return cleanVariant ? `${cleanName} (${cleanVariant})` : cleanName;
}

export function normalizeProductKey(name: string, variant: string): string {
  return `${name.trim().toLowerCase()}::${variant.trim().toLowerCase()}`;
}
