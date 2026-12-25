-- The messages an account used in one month. The month starts on the day of accounts.period_anchor.
create table public.usage (
  account_id uuid not null references public.accounts (id) on delete cascade,
  period_start date not null,
  messages_used integer not null default 0,
  primary key (account_id, period_start)
);

alter table public.usage enable row level security;
revoke all on public.usage from anon, authenticated;
create policy usage_select on public.usage for select to authenticated
  using (account_id = (select public.my_account_id()));
grant select on public.usage to authenticated;

create or replace function public.current_period_start(p_account_id uuid) returns date
language sql stable security definer set search_path = public as $$
  select (d.anchor + make_interval(months =>
    (extract(year from age(d.today, d.anchor)) * 12 + extract(month from age(d.today, d.anchor)))::int))::date
  from (select (period_anchor at time zone 'utc')::date as anchor, (now() at time zone 'utc')::date as today
        from accounts where id = p_account_id) d
$$;
revoke all on function public.current_period_start(uuid) from public, anon, authenticated;

-- The day the count starts again: the first one on which current_period_start gives another month. A month that began
-- on the 31st starts on the last day of a shorter one, but only the day after that sees it (that is how age() counts).
create or replace function public.next_period_start(p_account_id uuid) returns date
language sql stable security definer set search_path = '' as $$
  select m.starts::date + (extract(day from m.starts) < extract(day from m.anchor))::int
  from (
    select d.anchor, d.anchor + make_interval(months => 1 +
      (extract(year from age(d.today, d.anchor)) * 12 + extract(month from age(d.today, d.anchor)))::int) as starts
    from (select (a.period_anchor at time zone 'utc')::date as anchor, (now() at time zone 'utc')::date as today
          from public.accounts a where a.id = p_account_id) d
  ) m
$$;
revoke all on function public.next_period_start(uuid) from public, anon, authenticated;

-- This month's messages, without a change. Nothing for a deleted account.
create or replace function public.peek_usage(p_account_id uuid)
returns table (used integer, msg_limit integer)
language sql stable security definer set search_path = public as $$
  select coalesce(u.messages_used, 0), p.messages_per_month
  from public.accounts a
  join public.plans p on p.id = a.plan_id
  left join public.usage u on u.account_id = a.id and u.period_start = public.current_period_start(a.id)
  where a.id = p_account_id and a.deleted_at is null
$$;
revoke all on function public.peek_usage(uuid) from public, anon, authenticated;

-- Uses one message, if there is one left. With the question's id, a question uses one only once, also when
-- its first try died after this and the visitor sends it again. Nothing for a question that has its answer:
-- a slow first try was faster than this one.
create or replace function public.use_message(p_account_id uuid, p_question_id bigint default null)
returns table (allowed boolean, used integer, msg_limit integer)
language plpgsql security definer set search_path = public, extensions as $$
declare v_limit integer; v_period date; v_used integer; v_done boolean;
begin
  if p_question_id is not null then
    perform from accounts where id = p_account_id for no key update;
    select m.counted or exists (select from messages a where a.question_id = m.id) into v_done from messages m
    where m.id = p_question_id and m.account_id = p_account_id and m.role = 'visitor';
    if v_done is null then return query select false, 0, 0; return; end if; -- the chat was deleted
    if v_done then
      return query select true, p.used, p.msg_limit from peek_usage(p_account_id) p; return;
    end if;
  end if;

  select p.messages_per_month into v_limit
  from accounts a join plans p on p.id = a.plan_id
  where a.id = p_account_id and a.deleted_at is null;
  if v_limit is null then return query select false, 0, 0; return; end if;

  v_period := current_period_start(p_account_id);

  insert into usage as u (account_id, period_start, messages_used)
  values (p_account_id, v_period, 1)
  on conflict (account_id, period_start)
    do update set messages_used = u.messages_used + 1
    where u.messages_used < v_limit
  returning u.messages_used into v_used;

  if v_used is null then          -- the where clause blocked it: limit reached
    select u.messages_used into v_used from usage u
    where u.account_id = p_account_id and u.period_start = v_period;
    return query select false, v_used, v_limit; return;
  end if;
  update messages m set counted = true where m.id = p_question_id;
  return query select true, v_used, v_limit;
end $$;
revoke all on function public.use_message(uuid, bigint) from public, anon, authenticated;

-- Gives a message back when the AI failed or didn't know. With the question's id only once, and only before
-- its answer is saved. Never below zero. When the month has just changed, it comes off the new one.
create or replace function public.release_message(p_account_id uuid, p_question_id bigint default null)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_question_id is not null then
    perform from public.accounts where id = p_account_id for no key update;
    update public.messages q set counted = false
    where q.id = p_question_id and q.account_id = p_account_id and q.role = 'visitor' and q.counted
      and not exists (select from public.messages a where a.question_id = q.id);
    if not found then
      return;
    end if;
  end if;
  update public.usage set messages_used = messages_used - 1
  where account_id = p_account_id and period_start = public.current_period_start(p_account_id)
    and messages_used > 0;
end $$;
revoke all on function public.release_message(uuid, bigint) from public, anon, authenticated;
