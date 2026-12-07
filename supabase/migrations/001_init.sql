-- DaevoraVton Supabase Schema: Profiles, Credit Ledger, RLS & Atomic Credit RPCs
-- Run this in your Supabase Dashboard -> SQL Editor (or via `supabase db push`).

-- 1. User profiles (linked 1:1 with Supabase auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  username text not null unique,
  name text not null,
  role text not null default 'client' check (role in ('admin', 'client')),
  status text not null default 'pending' check (status in ('pending', 'active', 'suspended')),
  credits integer not null default 0 check (credits >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_username on public.profiles (lower(username));
create index if not exists idx_profiles_role_status on public.profiles (role, status);

-- 2. Immutable credit transaction ledger
create table if not exists public.credit_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  amount integer not null,
  balance_after integer not null check (balance_after >= 0),
  type text not null check (type in ('allocation', 'generation', 'refund', 'adjustment')),
  description text not null default '',
  job_id text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_credit_tx_user_created
  on public.credit_transactions (user_id, created_at desc);

-- 3. Auto-update updated_at trigger
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 4. Row Level Security (RLS) & Grants
grant usage on schema public to anon, authenticated, service_role;
grant all on table public.profiles, public.credit_transactions to service_role;
grant select on table public.profiles, public.credit_transactions to authenticated;

alter table public.profiles enable row level security;
alter table public.credit_transactions enable row level security;

-- Authenticated users can read only their own profile; all mutations happen server-side via service_role.
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "credit_tx_select_own" on public.credit_transactions;
create policy "credit_tx_select_own"
  on public.credit_transactions
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- 5. Atomic credit operations (callable ONLY by service_role)
create or replace function public.deduct_client_credits(
  p_user_id uuid,
  p_cost integer,
  p_description text default 'AI image generation',
  p_job_id text default null
)
returns table (ok boolean, balance integer, tx_id uuid, message text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_credits integer;
  v_status text;
  v_new_balance integer;
  v_tx_id uuid;
begin
  if p_cost is null or p_cost <= 0 then
    return query select false, 0, null::uuid, 'Invalid credit cost';
    return;
  end if;

  select credits, status
    into v_credits, v_status
    from public.profiles
   where id = p_user_id
   for update;

  if not found then
    return query select false, 0, null::uuid, 'Account not found';
    return;
  end if;

  if v_status <> 'active' then
    return query select false, v_credits, null::uuid, 'Account is not active';
    return;
  end if;

  if v_credits < p_cost then
    return query select false, v_credits, null::uuid, 'Insufficient credits';
    return;
  end if;

  v_new_balance := v_credits - p_cost;

  update public.profiles
     set credits = v_new_balance
   where id = p_user_id;

  insert into public.credit_transactions (user_id, amount, balance_after, type, description, job_id, created_by)
  values (p_user_id, -p_cost, v_new_balance, 'generation', coalesce(p_description, 'AI image generation'), p_job_id, p_user_id)
  returning id into v_tx_id;

  return query select true, v_new_balance, v_tx_id, 'OK';
end;
$$;

create or replace function public.allocate_client_credits(
  p_user_id uuid,
  p_amount integer,
  p_admin_id uuid,
  p_description text default 'Admin credit distribution',
  p_type text default 'allocation'
)
returns table (ok boolean, balance integer, tx_id uuid, message text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_credits integer;
  v_new_balance integer;
  v_tx_id uuid;
begin
  if p_amount is null or p_amount = 0 then
    return query select false, 0, null::uuid, 'Amount must be non-zero';
    return;
  end if;

  if p_type not in ('allocation', 'refund', 'adjustment') then
    return query select false, 0, null::uuid, 'Invalid transaction type';
    return;
  end if;

  select credits
    into v_credits
    from public.profiles
   where id = p_user_id
   for update;

  if not found then
    return query select false, 0, null::uuid, 'Client not found';
    return;
  end if;

  v_new_balance := v_credits + p_amount;
  if v_new_balance < 0 then
    return query select false, v_credits, null::uuid, 'Resulting balance cannot be negative';
    return;
  end if;

  update public.profiles
     set credits = v_new_balance
   where id = p_user_id;

  insert into public.credit_transactions (user_id, amount, balance_after, type, description, created_by)
  values (p_user_id, p_amount, v_new_balance, p_type, coalesce(p_description, ''), p_admin_id)
  returning id into v_tx_id;

  return query select true, v_new_balance, v_tx_id, 'OK';
end;
$$;

-- Lock down RPC execution strictly to server-side service_role
revoke all on function public.deduct_client_credits(uuid, integer, text, text) from public, anon, authenticated;
grant execute on function public.deduct_client_credits(uuid, integer, text, text) to service_role;

revoke all on function public.allocate_client_credits(uuid, integer, uuid, text, text) from public, anon, authenticated;
grant execute on function public.allocate_client_credits(uuid, integer, uuid, text, text) to service_role;
