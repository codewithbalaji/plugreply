-- Changing an account's plan. The tables plans and accounts are in accounts.sql.

-- Has the account chats that its plan would have deleted by this moment? Only those the owner can see: not of a deleted
-- bot, not try-outs, and not chats where nobody asked anything or left their details.
create or replace function public.loses_chats(p_account_id uuid, p_at timestamptz) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from public.accounts a
    join public.plans p on p.id = a.plan_id
    join public.conversations c on c.account_id = a.id
    join public.bots b on b.id = c.bot_id and b.deleted_at is null
    where a.id = p_account_id and p.history_days > 0
      and c.started_at < p_at - make_interval(days => p.history_days)
      and c.last_message_at < p_at - make_interval(days => p.history_days)
      and not c.is_preview
      and (c.visitor_message_count > 0 or exists (select from public.leads l where l.conversation_id = c.id))
  )
$$;
revoke all on function public.loses_chats(uuid, timestamptz) from public, anon, authenticated;

-- The only one that writes plan_id. Who calls it decides if the account may have the plan: grant_beta, by hand,
-- end_expired_plans, which only gives Free, and settle_plan, for what is paid at Dodo. NOT_FOUND: no such account.
-- The same plan again only gets its new source and end. Another plan starts a new month of messages at 0. The month is
-- saved as a day, and a plan can end on the day its own month began: so what was used that day goes too.
-- Chats that the new plan would delete within the next 30 days stay until the owner was told and had 30 days, see
-- finish_alert. A chat that is too young today counts too: it would go a few nights later, without a word.
create or replace function public.move_plan(p_account_id uuid, p_plan_id text, p_source text, p_expires_at timestamptz)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_plan text; v_start timestamptz; v_loses boolean;
begin
  select a.plan_id into v_plan from public.accounts a where a.id = p_account_id for no key update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  update public.accounts set plan_source = p_source, plan_expires_at = p_expires_at where id = p_account_id;
  if v_plan = p_plan_id then
    return;
  end if;

  v_start := clock_timestamp(); -- not now(): it is part of the emails' keys, so it must differ each time
  update public.accounts set plan_id = p_plan_id, period_anchor = v_start where id = p_account_id;
  update public.usage set messages_used = 0
  where account_id = p_account_id and period_start = (v_start at time zone 'utc')::date;

  perform public.drop_alerts(p_account_id, array['usage_80', 'usage_100', 'plan_smaller']); -- about the plan before
  v_loses := public.loses_chats(p_account_id, now() + interval '30 days');
  -- Without such chats, a date that is running stays, and nothing waits for the dropped email.
  update public.accounts
  set chats_kept_until = case when v_loses then 'infinity' when chats_kept_until < 'infinity' then chats_kept_until end
  where id = p_account_id;
  if v_loses then
    insert into public.alerts (account_id, kind, dedupe_key, fresh_until)
    values (p_account_id, 'plan_smaller',
      concat_ws(':', 'plan_smaller', p_account_id, extract(epoch from v_start)), 'infinity');
  end if;
end $$;
revoke all on function public.move_plan(uuid, text, text, timestamptz) from public, anon, authenticated;

-- For the operator, by hand: a plan for free until this moment. Null: without an end. Again: a new end.
-- NOT_FOUND: no such account. HAS_SUBSCRIPTION: the business pays, so its plan is Dodo's. IN_THE_PAST: the end is over.
create or replace function public.grant_beta(p_account uuid, p_plan text, p_until timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare v_source text;
begin
  select a.plan_source into v_source from public.accounts a
  where a.id = p_account and a.deleted_at is null
  for no key update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if v_source = 'subscription' then
    raise exception 'HAS_SUBSCRIPTION';
  end if;
  if p_until <= now() then
    raise exception 'IN_THE_PAST';
  end if;
  perform public.move_plan(p_account, p_plan, 'beta', p_until);
end $$;
revoke all on function public.grant_beta(uuid, text, timestamptz) from public, anon, authenticated;

-- Each night: plans whose time is over become Free, or go to another subscription that is still paid. Says how many.
-- overdue: plans that go on, but whose payment date is 7 days past without news from Dodo. They are only counted: a
-- fault on our side must not take away a plan that is paid.
-- It also deletes sign-ins whose link nobody opened for 7 days, with their account: perhaps somebody typed the email of
-- another person. Here, because the night has few calls left. Never one that we let in. The table is Supabase's: if it
-- ever refuses, the plans above still end, and the logs of Postgres have a warning.
-- Each account is locked first and then looked at again, so a second run, or a plan that was made longer just now, is
-- safe. Always in the same order, so two runs can't block each other for ever.
create or replace function public.end_expired_plans() returns table (ended integer, overdue integer)
language plpgsql security definer set search_path = '' as $$
declare v_account uuid; v_source text; v_ended integer := 0;
begin
  for v_account in select a.id from public.accounts a where a.plan_expires_at <= now() order by a.id loop
    select a.plan_source into v_source from public.accounts a
    where a.id = v_account and a.plan_expires_at <= now()
    for no key update;
    if found then
      if v_source = 'subscription' then
        perform public.settle_plan(v_account);
      else
        perform public.move_plan(v_account, 'free', 'default', null);
      end if;
      v_ended := v_ended + 1;
    end if;
  end loop;
  begin
    delete from auth.users u using public.accounts a
    where a.owner_user_id = u.id and a.let_in_at is null and u.email_confirmed_at is null
      and greatest(u.created_at, u.confirmation_sent_at, u.recovery_sent_at) < now() - interval '7 days';
  exception when others then
    raise warning 'old sign-ins not deleted: %', sqlstate;
  end;
  return query select v_ended, (
    select count(*)::integer from public.accounts a
    join public.billing_accounts b on b.account_id = a.id
    join public.subscriptions s on s.id = b.subscription_id
    where a.plan_source = 'subscription' and a.plan_expires_at is null and s.paid_until <= now() - interval '7 days');
end $$;
revoke all on function public.end_expired_plans() from public, anon, authenticated;

-- The signed-in owner's plan and messages, in one row. A browser may call this one: the account comes from auth.uid().
-- myPlan in packages/shared says what each column means.
create or replace function public.my_plan()
returns table (plan_id text, plan_name text, plan_source text, used integer, msg_limit integer, resets_on date,
               chats_go_on date, ends_at timestamptz, ends_because text, is_unpaid boolean, pays_next_at timestamptz,
               next_plan_id text, next_plan_at timestamptz, has_bills boolean)
language sql stable security definer set search_path = '' as $$
  select a.plan_id, p.name, a.plan_source, u.used, u.msg_limit, public.next_period_start(a.id),
    case when a.chats_kept_until > now() and a.chats_kept_until < 'infinity'
        and public.loses_chats(a.id, a.chats_kept_until)
      then (a.chats_kept_until at time zone 'utc')::date end,
    a.plan_expires_at,
    case when a.plan_expires_at is null then null when a.plan_source = 'beta' then 'beta'
      when s.status in ('past_due', 'on_hold') then 'unpaid' else 'cancelled' end,
    a.plan_source <> 'beta' and coalesce(s.status in ('past_due', 'on_hold'), false),
    case when d.goes_on then s.paid_until end,
    case when d.goes_on and s.next_plan_id <> a.plan_id then s.next_plan_id end,
    case when d.goes_on and s.next_plan_id <> a.plan_id then s.next_plan_at end,
    exists (select from public.subscriptions o where o.account_id = a.id and o.is_paid)
  from public.accounts a
  join public.plans p on p.id = a.plan_id
  cross join lateral public.peek_usage(a.id) u
  left join public.subscriptions s on s.id = public.current_subscription(a.id) and s.is_paid
  cross join lateral (select s.status = 'active' and not s.cancel_at_end as goes_on) d
  where a.id = public.my_account_id()
$$;
revoke all on function public.my_plan() from public, anon, authenticated;
grant execute on function public.my_plan() to authenticated;
