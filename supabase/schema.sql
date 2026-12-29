-- Stock Bill - Supabase Database Schema & Security Policies
-- Run this entire file in Supabase Dashboard -> SQL Editor -> New query -> Run.

-- Enable UUID generation (available by default in Supabase)
create extension if not exists pgcrypto;

-- ============================================================================
-- 1. TABLES
-- ============================================================================

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  variant text not null default '',
  category text not null check (category in ('Cigarette', 'Tobacco', 'Other')),
  price numeric(12, 2) not null check (price >= 0),
  created_at timestamptz not null default now(),
  constraint products_name_not_blank check (char_length(btrim(name)) > 0)
);

create table if not exists public.bills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null default '',
  total numeric(12, 2) not null default 0 check (total >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.bill_items (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references public.bills(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null check (char_length(btrim(product_name)) > 0),
  unit_price numeric(12, 2) not null check (unit_price >= 0),
  qty integer not null check (qty >= 0),
  amount numeric(12, 2) not null check (amount >= 0),
  constraint bill_items_amount_matches check (amount = round(unit_price * qty, 2))
);

-- ============================================================================
-- 2. INDEXES & DUPLICATE PROTECTION
-- ============================================================================

-- Prevent duplicate name + variant per user (case-insensitive, trimmed).
create unique index if not exists products_user_name_variant_unique
  on public.products (user_id, lower(btrim(name)), lower(btrim(variant)));

create index if not exists products_user_id_name_idx
  on public.products (user_id, name);

create index if not exists bills_user_id_created_at_idx
  on public.bills (user_id, created_at desc);

create index if not exists bill_items_bill_id_idx
  on public.bill_items (bill_id);

create index if not exists bill_items_product_id_idx
  on public.bill_items (product_id);

-- Normalize product name/variant and bill title whitespace on write.
create or replace function public.trim_product_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.name := btrim(new.name);
  new.variant := btrim(coalesce(new.variant, ''));
  return new;
end;
$$;

drop trigger if exists trg_trim_product_fields on public.products;
create trigger trg_trim_product_fields
  before insert or update on public.products
  for each row execute function public.trim_product_fields();

create or replace function public.trim_bill_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.title := btrim(coalesce(new.title, ''));
  return new;
end;
$$;

drop trigger if exists trg_trim_bill_fields on public.bills;
create trigger trg_trim_bill_fields
  before insert or update on public.bills
  for each row execute function public.trim_bill_fields();

-- ============================================================================
-- 3. ROW LEVEL SECURITY (RLS)
-- ============================================================================

alter table public.products enable row level security;
alter table public.bills enable row level security;
alter table public.bill_items enable row level security;

-- Products: users can only access their own products
drop policy if exists "products_select_own" on public.products;
create policy "products_select_own"
  on public.products for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "products_insert_own" on public.products;
create policy "products_insert_own"
  on public.products for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "products_update_own" on public.products;
create policy "products_update_own"
  on public.products for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "products_delete_own" on public.products;
create policy "products_delete_own"
  on public.products for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Bills: users can only access their own bills
drop policy if exists "bills_select_own" on public.bills;
create policy "bills_select_own"
  on public.bills for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "bills_insert_own" on public.bills;
create policy "bills_insert_own"
  on public.bills for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "bills_update_own" on public.bills;
create policy "bills_update_own"
  on public.bills for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "bills_delete_own" on public.bills;
create policy "bills_delete_own"
  on public.bills for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- Bill items: users can only access items belonging to their own bills
drop policy if exists "bill_items_select_own" on public.bill_items;
create policy "bill_items_select_own"
  on public.bill_items for select
  to authenticated
  using (
    exists (
      select 1 from public.bills b
      where b.id = bill_items.bill_id
        and b.user_id = (select auth.uid())
    )
  );

drop policy if exists "bill_items_insert_own" on public.bill_items;
create policy "bill_items_insert_own"
  on public.bill_items for insert
  to authenticated
  with check (
    exists (
      select 1 from public.bills b
      where b.id = bill_items.bill_id
        and b.user_id = (select auth.uid())
    )
  );

drop policy if exists "bill_items_update_own" on public.bill_items;
create policy "bill_items_update_own"
  on public.bill_items for update
  to authenticated
  using (
    exists (
      select 1 from public.bills b
      where b.id = bill_items.bill_id
        and b.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.bills b
      where b.id = bill_items.bill_id
        and b.user_id = (select auth.uid())
    )
  );

drop policy if exists "bill_items_delete_own" on public.bill_items;
create policy "bill_items_delete_own"
  on public.bill_items for delete
  to authenticated
  using (
    exists (
      select 1 from public.bills b
      where b.id = bill_items.bill_id
        and b.user_id = (select auth.uid())
    )
  );

-- ============================================================================
-- 4. TRANSACTIONAL BILL SAVE / UPDATE RPC
-- ============================================================================
-- Saves a bill and replaces its line items atomically in one transaction.
-- Runs as SECURITY INVOKER so all RLS policies remain strictly enforced.
-- Computes every line amount and the grand total using exact NUMERIC math.

create or replace function public.save_bill(
  p_bill_id uuid default null,
  p_title text default '',
  p_created_at timestamptz default now(),
  p_items jsonb default '[]'::jsonb
)
returns uuid
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_bill_id uuid;
  v_item jsonb;
  v_product_id_raw text;
  v_product_id uuid;
  v_product_name text;
  v_unit_price numeric(12, 2);
  v_qty_numeric numeric;
  v_qty integer;
  v_amount numeric(12, 2);
  v_total numeric(12, 2) := 0;
  v_clean_title text := btrim(coalesce(p_title, ''));
  v_created_at timestamptz := coalesce(p_created_at, now());
begin
  if v_user_id is null then
    raise exception 'You must be logged in to save a bill.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Add at least one item before saving the bill.';
  end if;

  -- First pass: validate all items and compute the exact grand total
  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_product_name := btrim(coalesce(v_item->>'product_name', ''));
    if char_length(v_product_name) = 0 then
      raise exception 'Each bill item must have a product name.';
    end if;

    v_unit_price := round((v_item->>'unit_price')::numeric, 2);
    if v_unit_price is null or v_unit_price < 0 then
      raise exception 'Unit price cannot be negative.';
    end if;

    v_qty_numeric := (v_item->>'qty')::numeric;
    if v_qty_numeric is null or v_qty_numeric <= 0 or v_qty_numeric <> trunc(v_qty_numeric) then
      raise exception 'Quantity must be a positive whole number.';
    end if;
    v_qty := v_qty_numeric::integer;

    v_amount := round(v_unit_price * v_qty, 2);
    v_total := v_total + v_amount;
  end loop;

  -- Create or update the bill header
  if p_bill_id is null then
    insert into public.bills (user_id, title, total, created_at)
    values (v_user_id, v_clean_title, v_total, v_created_at)
    returning id into v_bill_id;
  else
    update public.bills
    set title = v_clean_title,
        total = v_total,
        created_at = v_created_at
    where id = p_bill_id
      and user_id = v_user_id
    returning id into v_bill_id;

    if v_bill_id is null then
      raise exception 'Bill not found or you do not have permission to edit it.';
    end if;

    delete from public.bill_items
    where bill_id = v_bill_id;
  end if;

  -- Second pass: insert snapshot line items
  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_product_id_raw := nullif(btrim(coalesce(v_item->>'product_id', '')), '');
    v_product_id := null;

    if v_product_id_raw is not null then
      -- Only link product_id if it still exists and belongs to the current user
      select p.id into v_product_id
      from public.products p
      where p.id = v_product_id_raw::uuid
        and p.user_id = v_user_id;
    end if;

    v_product_name := btrim(v_item->>'product_name');
    v_unit_price := round((v_item->>'unit_price')::numeric, 2);
    v_qty := (v_item->>'qty')::numeric::integer;
    v_amount := round(v_unit_price * v_qty, 2);

    insert into public.bill_items (bill_id, product_id, product_name, unit_price, qty, amount)
    values (v_bill_id, v_product_id, v_product_name, v_unit_price, v_qty, v_amount);
  end loop;

  return v_bill_id;
end;
$$;

revoke all on function public.save_bill(uuid, text, timestamptz, jsonb) from public, anon;
grant execute on function public.save_bill(uuid, text, timestamptz, jsonb) to authenticated;

-- Ensure Data API grants match our auth model (authenticated only; RLS still enforces ownership)
revoke all on table public.products, public.bills, public.bill_items from anon;
grant select, insert, update, delete on table public.products, public.bills, public.bill_items to authenticated;
