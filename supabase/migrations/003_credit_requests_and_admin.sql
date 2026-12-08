-- 003_credit_requests_and_admin.sql
-- Adds dynamic client credit_requests table and infinite application credits for admins.
-- Run this in Supabase Dashboard -> SQL Editor.

create table if not exists public.credit_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  requested_amount integer not null check (requested_amount > 0 and requested_amount <= 10000),
  note text not null default '',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_credit_requests_status_created
  on public.credit_requests (status, created_at desc);

create index if not exists idx_credit_requests_user_created
  on public.credit_requests (user_id, created_at desc);

grant all on table public.credit_requests to service_role;
grant select on table public.credit_requests to authenticated;

alter table public.credit_requests enable row level security;

drop policy if exists "credit_requests_select_own" on public.credit_requests;
create policy "credit_requests_select_own"
  on public.credit_requests
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- Update deduct_client_credits so admin accounts have infinite application credits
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
  v_role text;
  v_new_balance integer;
  v_tx_id uuid;
begin
  if p_cost is null or p_cost <= 0 then
    return query select false, 0, null::uuid, 'Invalid credit cost';
    return;
  end if;

  select credits, status, role
    into v_credits, v_status, v_role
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

  -- Admins have infinite application credits (no balance deduction or limit)
  if v_role = 'admin' then
    update public.profiles
       set generations_count = generations_count + 1,
           last_active_at = now()
     where id = p_user_id;

    return query select true, v_credits, null::uuid, 'Admin unlimited';
    return;
  end if;

  if v_credits < p_cost then
    return query select false, v_credits, null::uuid, 'Insufficient credits';
    return;
  end if;

  v_new_balance := v_credits - p_cost;

  update public.profiles
     set credits = v_new_balance,
         credits_used = credits_used + p_cost,
         generations_count = generations_count + 1,
         last_active_at = now()
   where id = p_user_id;

  insert into public.credit_transactions (user_id, amount, balance_after, type, description, job_id, created_by)
  values (p_user_id, -p_cost, v_new_balance, 'generation', coalesce(p_description, 'AI image generation'), p_job_id, p_user_id)
  returning id into v_tx_id;

  return query select true, v_new_balance, v_tx_id, 'OK';
end;
$$;
