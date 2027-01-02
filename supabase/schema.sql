-- Stock Bill - Supabase Database Schema & Security Policies
-- Run this entire file in Supabase Dashboard -> SQL Editor -> New query -> Run.

-- Enable UUID generation (available by default in Supabase)
create extension if not exists pgcrypto;

-- ============================================================================
-- 1. TABLES
-- ============================================================================

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  constraint categories_name_not_blank check (char_length(btrim(name)) > 0)
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  variant text not null default '',
  category text not null,
  price numeric(12, 2) not null check (price >= 0),
  created_at timestamptz not null default now(),
  constraint products_name_not_blank check (char_length(btrim(name)) > 0),
  constraint products_category_not_blank check (char_length(btrim(category)) > 0)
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

create unique index if not exists categories_user_name_unique
  on public.categories (user_id, lower(btrim(name)));

create index if not exists categories_user_id_name_idx
  on public.categories (user_id, name);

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

create or replace function public.trim_category_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.name := btrim(new.name);
  return new;
end;
$$;

drop trigger if exists trg_trim_category_fields on public.categories;
create trigger trg_trim_category_fields
  before insert or update on public.categories
  for each row execute function public.trim_category_fields();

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

alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.bills enable row level security;
alter table public.bill_items enable row level security;

-- Categories: users can only access their own categories
drop policy if exists "categories_select_own" on public.categories;
create policy "categories_select_own"
  on public.categories for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "categories_insert_own" on public.categories;
create policy "categories_insert_own"
  on public.categories for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "categories_update_own" on public.categories;
create policy "categories_update_own"
  on public.categories for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "categories_delete_own" on public.categories;
create policy "categories_delete_own"
  on public.categories for delete
  to authenticated
  using ((select auth.uid()) = user_id);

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
revoke all on table public.categories, public.products, public.bills, public.bill_items from anon;
grant select, insert, update, delete on table public.categories, public.products, public.bills, public.bill_items to authenticated;

-- ============================================================================
-- 5. SHAREABLE PRODUCT & CATEGORY CATALOG SNAPSHOTS
-- ============================================================================

create table if not exists public.catalog_shares (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  label text not null default '',
  include_prices boolean not null default true,
  payload jsonb not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  constraint catalog_shares_code_format check (code ~ '^[A-Z0-9]{8}$'),
  constraint catalog_shares_payload_object check (jsonb_typeof(payload) = 'object')
);

create unique index if not exists catalog_shares_code_unique
  on public.catalog_shares (code);

create index if not exists catalog_shares_created_by_idx
  on public.catalog_shares (created_by, created_at desc);

alter table public.catalog_shares enable row level security;

drop policy if exists "catalog_shares_select_own" on public.catalog_shares;
create policy "catalog_shares_select_own"
  on public.catalog_shares for select
  to authenticated
  using ((select auth.uid()) = created_by);

drop policy if exists "catalog_shares_insert_own" on public.catalog_shares;
create policy "catalog_shares_insert_own"
  on public.catalog_shares for insert
  to authenticated
  with check ((select auth.uid()) = created_by);

drop policy if exists "catalog_shares_delete_own" on public.catalog_shares;
create policy "catalog_shares_delete_own"
  on public.catalog_shares for delete
  to authenticated
  using ((select auth.uid()) = created_by);

revoke all on table public.catalog_shares from anon;
grant select, insert, delete on table public.catalog_shares to authenticated;

create or replace function public.create_catalog_share(
  p_label text default '',
  p_categories text[] default null,
  p_include_prices boolean default true
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_filter_cats text[];
  v_cats jsonb;
  v_products jsonb;
  v_cat_count integer;
  v_prod_count integer;
  v_code text;
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea;
  v_i integer;
  v_attempt integer := 0;
  v_share public.catalog_shares;
begin
  if v_user_id is null then
    raise exception 'You must be logged in to share a catalog.';
  end if;

  if p_categories is not null and array_length(p_categories, 1) > 0 then
    select array_agg(distinct lower(btrim(c)))
    into v_filter_cats
    from unnest(p_categories) as c
    where char_length(btrim(c)) > 0;
  end if;

  select coalesce(jsonb_agg(c.name order by c.name), '[]'::jsonb), count(*)
  into v_cats, v_cat_count
  from public.categories c
  where c.user_id = v_user_id
    and (v_filter_cats is null or lower(btrim(c.name)) = any(v_filter_cats));

  select
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'name', p.name,
          'variant', p.variant,
          'category', p.category,
          'price', case when coalesce(p_include_prices, true) then to_char(p.price, 'FM9999999990.00') else '0.00' end
        )
        order by p.category, p.name, p.variant
      ),
      '[]'::jsonb
    ),
    count(*)
  into v_products, v_prod_count
  from public.products p
  where p.user_id = v_user_id
    and (v_filter_cats is null or lower(btrim(p.category)) = any(v_filter_cats));

  if v_cat_count = 0 and v_prod_count = 0 then
    raise exception 'No categories or products found to share.';
  end if;

  select coalesce(jsonb_agg(distinct name order by name), '[]'::jsonb), count(distinct name)
  into v_cats, v_cat_count
  from (
    select jsonb_array_elements_text(v_cats) as name
    union
    select elem->>'category' as name from jsonb_array_elements(v_products) as elem
  ) s
  where char_length(btrim(name)) > 0;

  loop
    v_attempt := v_attempt + 1;
    if v_attempt > 10 then
      raise exception 'Could not generate a unique share code. Please try again.';
    end if;

    v_bytes := extensions.gen_random_bytes(8);
    v_code := '';
    for v_i in 0..7 loop
      v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, v_i) % length(v_alphabet)) + 1, 1);
    end loop;

    begin
      insert into public.catalog_shares (code, created_by, label, include_prices, payload)
      values (
        v_code,
        v_user_id,
        btrim(coalesce(p_label, '')),
        coalesce(p_include_prices, true),
        jsonb_build_object('categories', v_cats, 'products', v_products)
      )
      returning * into v_share;
      exit;
    exception when unique_violation then
    end;
  end loop;

  return jsonb_build_object(
    'id', v_share.id,
    'code', v_share.code,
    'label', v_share.label,
    'include_prices', v_share.include_prices,
    'category_count', v_cat_count,
    'product_count', v_prod_count,
    'expires_at', v_share.expires_at,
    'created_at', v_share.created_at
  );
end;
$$;

revoke all on function public.create_catalog_share(text, text[], boolean) from public, anon;
grant execute on function public.create_catalog_share(text, text[], boolean) to authenticated;

create or replace function public.preview_catalog_share(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_share public.catalog_shares;
begin
  if v_user_id is null then
    raise exception 'You must be logged in to preview a shared list.';
  end if;

  if char_length(v_code) <> 8 then
    raise exception 'Please enter a valid 8-character share code.';
  end if;

  select * into v_share
  from public.catalog_shares
  where code = v_code
    and expires_at > now();

  if v_share.id is null then
    raise exception 'Share code not found or it has expired.';
  end if;

  return jsonb_build_object(
    'code', v_share.code,
    'label', v_share.label,
    'include_prices', v_share.include_prices,
    'expires_at', v_share.expires_at,
    'categories', coalesce(v_share.payload->'categories', '[]'::jsonb),
    'products', coalesce(v_share.payload->'products', '[]'::jsonb)
  );
end;
$$;

revoke all on function public.preview_catalog_share(text) from public, anon;
grant execute on function public.preview_catalog_share(text) to authenticated;

create or replace function public.import_catalog_share(
  p_code text,
  p_update_existing boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_share public.catalog_shares;
  v_cat text;
  v_item jsonb;
  v_name text;
  v_variant text;
  v_category text;
  v_price numeric(12, 2);
  v_existing_id uuid;
  v_cats_added integer := 0;
  v_prods_added integer := 0;
  v_prods_updated integer := 0;
  v_prods_skipped integer := 0;
begin
  if v_user_id is null then
    raise exception 'You must be logged in to import a shared list.';
  end if;

  if char_length(v_code) <> 8 then
    raise exception 'Please enter a valid 8-character share code.';
  end if;

  select * into v_share
  from public.catalog_shares
  where code = v_code
    and expires_at > now();

  if v_share.id is null then
    raise exception 'Share code not found or it has expired.';
  end if;

  for v_cat in select jsonb_array_elements_text(coalesce(v_share.payload->'categories', '[]'::jsonb))
  loop
    v_cat := btrim(coalesce(v_cat, ''));
    if char_length(v_cat) = 0 then
      continue;
    end if;

    insert into public.categories (user_id, name)
    values (v_user_id, v_cat)
    on conflict (user_id, lower(btrim(name))) do nothing;

    if found then
      v_cats_added := v_cats_added + 1;
    end if;
  end loop;

  for v_item in select * from jsonb_array_elements(coalesce(v_share.payload->'products', '[]'::jsonb))
  loop
    v_name := btrim(coalesce(v_item->>'name', ''));
    v_variant := btrim(coalesce(v_item->>'variant', ''));
    v_category := btrim(coalesce(v_item->>'category', 'Other'));

    if char_length(v_name) = 0 then
      continue;
    end if;
    if char_length(v_category) = 0 then
      v_category := 'Other';
    end if;

    v_price := greatest(0, round(coalesce((v_item->>'price')::numeric, 0), 2));
    if not v_share.include_prices then
      v_price := 0.00;
    end if;

    insert into public.categories (user_id, name)
    values (v_user_id, v_category)
    on conflict (user_id, lower(btrim(name))) do nothing;
    if found then
      v_cats_added := v_cats_added + 1;
    end if;

    select p.id into v_existing_id
    from public.products p
    where p.user_id = v_user_id
      and lower(btrim(p.name)) = lower(v_name)
      and lower(btrim(p.variant)) = lower(v_variant)
    limit 1;

    if v_existing_id is null then
      insert into public.products (user_id, name, variant, category, price)
      values (v_user_id, v_name, v_variant, v_category, v_price);
      v_prods_added := v_prods_added + 1;
    elsif coalesce(p_update_existing, false) then
      update public.products
      set category = v_category,
          price = case when v_share.include_prices then v_price else price end
      where id = v_existing_id
        and user_id = v_user_id;
      v_prods_updated := v_prods_updated + 1;
    else
      v_prods_skipped := v_prods_skipped + 1;
    end if;
  end loop;

  return jsonb_build_object(
    'categories_added', v_cats_added,
    'products_added', v_prods_added,
    'products_updated', v_prods_updated,
    'products_skipped', v_prods_skipped
  );
end;
$$;

revoke all on function public.import_catalog_share(text, boolean) from public, anon;
grant execute on function public.import_catalog_share(text, boolean) to authenticated;
