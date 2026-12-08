-- 004_token_billing.sql
-- Chat, catalogue listings, the prompt helper and photo analysis use OpenAI tokens. This bills them as credits:
-- every p_tokens_per_credit tokens cost 1 credit. Tokens below a full credit carry over (tokens_unbilled), so
-- nothing is lost or charged twice. Admins are never charged. Run in Supabase Dashboard -> SQL Editor.

alter table public.profiles
  add column if not exists tokens_unbilled bigint not null default 0 check (tokens_unbilled >= 0);

-- Ledger rows for token billing use their own type, so the activity feed can tell them apart from image runs.
alter table public.credit_transactions drop constraint if exists credit_transactions_type_check;
alter table public.credit_transactions
  add constraint credit_transactions_type_check check (type in ('allocation', 'generation', 'refund', 'adjustment', 'usage'));

create or replace function public.charge_client_token_usage(
  p_user_id uuid,
  p_prompt_tokens integer,
  p_completion_tokens integer,
  p_total_tokens integer,
  p_tokens_per_credit integer default 20000,
  p_bill boolean default true,
  p_description text default 'AI chat usage'
)
returns table (charged integer, new_balance integer, carry bigint)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_total bigint := greatest(0, coalesce(p_total_tokens, 0));
  v_rate integer := greatest(1000, coalesce(p_tokens_per_credit, 20000));
  v_role text;
  v_credits integer;
  v_unbilled bigint;
  v_due integer;
  v_charge integer;
begin
  select p.role, p.credits, p.tokens_unbilled
    into v_role, v_credits, v_unbilled
    from public.profiles p
   where p.id = p_user_id
   for update;

  if not found then
    return query select 0, 0, 0::bigint;
    return;
  end if;

  -- usage counters (always)
  update public.profiles
     set tokens_prompt = tokens_prompt + greatest(0, coalesce(p_prompt_tokens, 0)),
         tokens_completion = tokens_completion + greatest(0, coalesce(p_completion_tokens, 0)),
         tokens_total = tokens_total + v_total,
         last_active_at = now()
   where id = p_user_id;

  -- admins and record-only calls are never charged
  if v_role = 'admin' or not coalesce(p_bill, true) or v_total = 0 then
    return query select 0, v_credits, v_unbilled;
    return;
  end if;

  v_unbilled := v_unbilled + v_total;
  v_due := (v_unbilled / v_rate)::integer;
  -- never below 0: what cannot be charged is written off (the account is then locked at 0 anyway)
  v_charge := least(v_due, v_credits);
  v_unbilled := v_unbilled - (v_due::bigint * v_rate);

  update public.profiles
     set tokens_unbilled = v_unbilled,
         credits = credits - v_charge,
         credits_used = credits_used + v_charge
   where id = p_user_id;

  if v_charge > 0 then
    insert into public.credit_transactions (user_id, amount, balance_after, type, description, created_by)
    values (p_user_id, -v_charge, v_credits - v_charge, 'usage', coalesce(p_description, 'AI chat usage'), p_user_id);
  end if;

  return query select v_charge, v_credits - v_charge, v_unbilled;
end;
$$;

revoke all on function public.charge_client_token_usage(uuid, integer, integer, integer, integer, boolean, text) from public, anon, authenticated;
grant execute on function public.charge_client_token_usage(uuid, integer, integer, integer, integer, boolean, text) to service_role;
