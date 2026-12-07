-- 002_usage_tracking.sql
-- Adds O(1) aggregate credit & token usage columns on public.profiles and atomic tracking RPCs.
-- Run this in Supabase Dashboard -> SQL Editor.

alter table public.profiles
  add column if not exists credits_used integer not null default 0 check (credits_used >= 0),
  add column if not exists generations_count integer not null default 0 check (generations_count >= 0),
  add column if not exists tokens_prompt bigint not null default 0 check (tokens_prompt >= 0),
  add column if not exists tokens_completion bigint not null default 0 check (tokens_completion >= 0),
  add column if not exists tokens_total bigint not null default 0 check (tokens_total >= 0),
  add column if not exists last_active_at timestamptz;

-- Update deduct_client_credits to atomically track credits_used, generations_count, and last_active_at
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

-- Update allocate_client_credits so automatic refunds also reverse credits_used / generations_count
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
     set credits = v_new_balance,
         credits_used = case when p_type = 'refund' and p_amount > 0 then greatest(0, credits_used - p_amount) else credits_used end,
         generations_count = case when p_type = 'refund' and p_amount > 0 then greatest(0, generations_count - 1) else generations_count end
   where id = p_user_id;

  insert into public.credit_transactions (user_id, amount, balance_after, type, description, created_by)
  values (p_user_id, p_amount, v_new_balance, p_type, coalesce(p_description, ''), p_admin_id)
  returning id into v_tx_id;

  return query select true, v_new_balance, v_tx_id, 'OK';
end;
$$;

-- Atomic O(1) OpenAI token counter per client (callable ONLY by service_role)
create or replace function public.record_client_token_usage(
  p_user_id uuid,
  p_prompt_tokens integer,
  p_completion_tokens integer,
  p_total_tokens integer
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles
     set tokens_prompt = tokens_prompt + greatest(0, coalesce(p_prompt_tokens, 0)),
         tokens_completion = tokens_completion + greatest(0, coalesce(p_completion_tokens, 0)),
         tokens_total = tokens_total + greatest(0, coalesce(p_total_tokens, 0)),
         last_active_at = now()
   where id = p_user_id;
end;
$$;

revoke all on function public.record_client_token_usage(uuid, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.record_client_token_usage(uuid, integer, integer, integer) to service_role;
