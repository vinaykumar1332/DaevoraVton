-- 005_fashn_settlement.sql
-- Image jobs are charged an estimate when they start. The render service reports what a job really cost
-- once it finishes (an agent job can run several steps, up to 32 credits). This settles each job to the
-- real cost: the client pays the difference if it cost more, and gets the rest back if it cost less or failed.
-- Run in Supabase Dashboard -> SQL Editor (after 004).

create table if not exists public.fashn_jobs (
  job_id text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null default '',
  charged integer not null default 0 check (charged >= 0),
  actual integer check (actual >= 0),
  settled_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_fashn_jobs_user_created on public.fashn_jobs (user_id, created_at desc);

-- Server only: no browser access.
alter table public.fashn_jobs enable row level security;
revoke all on table public.fashn_jobs from public, anon, authenticated;
grant all on table public.fashn_jobs to service_role;

-- Remember a started job and what was charged for it. A second call for the same job does nothing.
create or replace function public.register_fashn_job(
  p_job_id text,
  p_user_id uuid,
  p_charged integer,
  p_kind text default ''
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_job_id is null or p_user_id is null then
    return;
  end if;
  insert into public.fashn_jobs (job_id, user_id, kind, charged)
  values (p_job_id, p_user_id, coalesce(p_kind, ''), greatest(0, coalesce(p_charged, 0)))
  on conflict (job_id) do nothing;
end;
$$;

-- Settle a finished job once. p_actual is the real cost (0 for a failed job).
-- Returns the difference applied (+ charged more, - refunded) and the new balance.
-- Extra cost never takes the balance below 0: what cannot be charged is written off.
create or replace function public.settle_fashn_job(
  p_job_id text,
  p_user_id uuid,
  p_actual integer
)
returns table (applied integer, new_balance integer, was_settled boolean)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job public.fashn_jobs%rowtype;
  v_role text;
  v_credits integer;
  v_actual integer := least(64, greatest(0, coalesce(p_actual, 0)));
  v_diff integer;
  v_apply integer := 0;
begin
  select * into v_job from public.fashn_jobs j where j.job_id = p_job_id for update;
  if not found or v_job.user_id <> p_user_id then
    return query select 0, null::integer, false;
    return;
  end if;
  if v_job.settled_at is not null then
    return query select 0, null::integer, true;
    return;
  end if;

  select p.role, p.credits into v_role, v_credits from public.profiles p where p.id = p_user_id for update;

  v_diff := v_actual - v_job.charged;

  if v_role <> 'admin' and v_diff > 0 then
    v_apply := least(v_diff, v_credits);
    if v_apply > 0 then
      update public.profiles
         set credits = credits - v_apply,
             credits_used = credits_used + v_apply
       where id = p_user_id;
      v_credits := v_credits - v_apply;
      insert into public.credit_transactions (user_id, amount, balance_after, type, description, job_id, created_by)
      values (p_user_id, -v_apply, v_credits, 'generation',
              format('Extra cost: job used %s credits, %s were charged at start', v_actual, v_job.charged),
              p_job_id, p_user_id);
    end if;
  elsif v_role <> 'admin' and v_diff < 0 then
    v_apply := v_diff; -- negative: money back
    update public.profiles
       set credits = credits - v_apply,
           credits_used = greatest(0, credits_used + v_apply)
     where id = p_user_id;
    v_credits := v_credits - v_apply;
    insert into public.credit_transactions (user_id, amount, balance_after, type, description, job_id, created_by)
    values (p_user_id, -v_apply, v_credits, 'refund',
            case when v_actual = 0
                 then 'Refund: image job failed'
                 else format('Refund: job used %s credits, %s were charged at start', v_actual, v_job.charged)
            end,
            p_job_id, p_user_id);
  end if;

  update public.fashn_jobs set actual = v_actual, settled_at = now() where job_id = p_job_id;

  return query select v_apply, v_credits, false;
end;
$$;

revoke all on function public.register_fashn_job(text, uuid, integer, text) from public, anon, authenticated;
grant execute on function public.register_fashn_job(text, uuid, integer, text) to service_role;
revoke all on function public.settle_fashn_job(text, uuid, integer) from public, anon, authenticated;
grant execute on function public.settle_fashn_job(text, uuid, integer) to service_role;
