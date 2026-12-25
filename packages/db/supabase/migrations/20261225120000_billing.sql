-- Phase 5: paying for a plan at Dodo. No policy and no grant on the three tables: only our server comes here, and an
-- owner's browser has my_plan. Nothing about cards, bills or addresses is kept: that is all at Dodo.

-- One subscription at Dodo, as it was when we last looked. An account can have several: ended ones, and by mistake two
-- at once. Dates are Dodo's.
create table public.subscriptions (
  id text primary key, -- Dodo's number
  account_id uuid not null references public.accounts (id) on delete cascade,
  plan_id text not null references public.plans (id), -- of its product
  status text not null check (status in
    ('pending', 'active', 'past_due', 'on_hold', 'paused', 'cancelled', 'failed', 'expired')),
  is_paid boolean not null, -- one of its payments came, ever. Until then it gives no plan, whatever its status
  cancel_at_end boolean not null,
  -- The next payment date. No proof of a payment: Dodo moves it a month on before the money for that month is there.
  -- Null while it is pending: then Dodo gives the moment it was made
  paid_until timestamptz check (paid_until is not null or status = 'pending'),
  next_plan_id text references public.plans (id), -- a planned move to a smaller plan
  next_plan_at timestamptz,
  -- A later payment failed and is still open: the plan stays until then. Set once for each failed payment
  unpaid_until timestamptz,
  -- It gives no plan from then on. infinity: it goes on. -infinity: it is over, or was never paid
  ends_at timestamptz not null,
  created_at timestamptz not null,
  looked_at timestamptz not null -- an older look at Dodo changes nothing any more
);
create index subscriptions_account on public.subscriptions (account_id);

alter table public.subscriptions enable row level security;
revoke all on public.subscriptions from anon, authenticated;

-- An account that wanted to pay at least once.
create table public.billing_accounts (
  account_id uuid primary key references public.accounts (id) on delete cascade,
  customer_id text not null unique, -- Dodo's number. It says which account a message is about
  -- The one that gives the account its plan, as long as plan_source is 'subscription'. After that the last one that did
  subscription_id text references public.subscriptions (id) on delete set null,
  checkout_plan_id text references public.plans (id), -- the payment page that was opened last, see billing_of
  checkout_url text,
  checkout_at timestamptz
);

alter table public.billing_accounts enable row level security;
revoke all on public.billing_accounts from anon, authenticated;

-- Each message from Dodo, so that the same one twice changes nothing. Never its text: that holds the owner's email.
create table public.webhook_events (
  id text primary key, -- Dodo's webhook-id, the same each time it is sent again
  type text not null, -- subscription.renewed, ...
  received_at timestamptz not null default now(),
  looked_at timestamptz, -- when we asked Dodo for the subscription
  result text not null check (result in
    ('applied', 'older', 'ignored', 'unknown_customer', 'unknown_product', 'not_at_dodo'))
);

alter table public.webhook_events enable row level security;
revoke all on public.webhook_events from anon, authenticated;

-- Dodo makes a new customer each time it is asked. The first one saved stays, and is given back.
create or replace function public.save_customer(p_account_id uuid, p_customer_id text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.billing_accounts (account_id, customer_id) values (p_account_id, p_customer_id)
  on conflict (account_id) do nothing;
  return (select b.customer_id from public.billing_accounts b where b.account_id = p_account_id);
end $$;
revoke all on function public.save_customer(uuid, text) from public, anon, authenticated;

-- Keeps the payment page, and gives the one to use: a page for the same plan that is under 15 minutes old wins over the
-- new one. So pressing twice, also in the same moment, gives one page. p_replaces: a page that the door found used up
-- or closed, so that one never wins. NOT_FOUND: the customer isn't saved yet.
create or replace function public.save_checkout(p_account_id uuid, p_plan_id text, p_url text, p_replaces text)
returns text
language plpgsql security definer set search_path = '' as $$
declare v_url text;
begin
  update public.billing_accounts set checkout_plan_id = p_plan_id, checkout_url = p_url, checkout_at = now()
  where account_id = p_account_id and (checkout_url is null or checkout_plan_id is distinct from p_plan_id
    or checkout_at <= now() - interval '15 minutes' or checkout_url = p_replaces);
  select b.checkout_url into v_url from public.billing_accounts b where b.account_id = p_account_id;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  return v_url;
end $$;
revoke all on function public.save_checkout(uuid, text, text, text) from public, anon, authenticated;

-- The subscription the owner has now: the one that gives the plan, or else the newest with an open payment, also when
-- the plan ended because of it. Else the newest that was never paid and isn't over: its money can still come, so the
-- door ends it at Dodo before the owner buys another one. Null: nothing, or it is over.
create or replace function public.current_subscription(p_account_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select s.id
  from public.subscriptions s
  join public.accounts a on a.id = s.account_id
  join public.billing_accounts b on b.account_id = s.account_id
  cross join lateral (
    select a.plan_source = 'subscription' and s.id is not distinct from b.subscription_id and s.ends_at > now() as gives
  ) p
  where s.account_id = p_account_id and (p.gives or s.status in ('past_due', 'on_hold')
    or (not s.is_paid and s.status in ('pending', 'active', 'paused')))
  order by p.gives desc, s.is_paid desc, s.created_at desc, s.id desc
  limit 1
$$;
revoke all on function public.current_subscription(uuid) from public, anon, authenticated;

-- What the doors for paying need to know. No row: the account has no customer number yet. A payment page can be paid at
-- Dodo for 20 minutes, so it is given for as long.
create or replace function public.billing_of(p_account_id uuid)
returns table (customer_id text, subscription_id text, plan_id text, status text, cancel_at_end boolean,
               next_plan_id text, is_paid boolean, checkout_plan_id text, checkout_url text,
               checkout_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select b.customer_id, s.id, s.plan_id, s.status, s.cancel_at_end, s.next_plan_id, s.is_paid,
    c.checkout_plan_id, c.checkout_url, c.checkout_at
  from public.billing_accounts b
  left join public.subscriptions s on s.id = public.current_subscription(b.account_id)
  left join lateral (
    select b.checkout_plan_id, b.checkout_url, b.checkout_at where b.checkout_at > now() - interval '20 minutes'
  ) c on true
  where b.account_id = p_account_id
$$;
revoke all on function public.billing_of(uuid) from public, anon, authenticated;

-- Gives the account the plan that its subscriptions say today. The caller has locked the account.
-- The newest counts, of the active ones that were ever paid, also over a beta, and the one that gives the plan today.
-- That one keeps the plan as it is until it is over: a failed payment or an ending never changes to another plan, and
-- never brings one back. An older one that is active takes over only then. Without one, it is Free.
-- A plan that isn't from a subscription stays untouched.
-- The same plan again only gets its end: a payment on time, or a few days late, starts no new month of messages.
create or replace function public.settle_plan(p_account_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_plan text; v_source text; v_gives text; v_sub public.subscriptions;
begin
  select a.plan_id, a.plan_source, b.subscription_id into v_plan, v_source, v_gives
  from public.accounts a left join public.billing_accounts b on b.account_id = a.id
  where a.id = p_account_id;

  select s.* into v_sub from public.subscriptions s
  where s.account_id = p_account_id and s.ends_at > now()
    and (s.status = 'active' or (v_source = 'subscription' and s.id = v_gives))
  order by s.created_at desc, s.id desc
  limit 1;

  if v_sub.id is not null then
    update public.billing_accounts set subscription_id = v_sub.id where account_id = p_account_id;
    perform public.move_plan(p_account_id, case when v_sub.status = 'active' then v_sub.plan_id else v_plan end,
      'subscription', nullif(v_sub.ends_at, 'infinity'));
  elsif v_source = 'subscription' then
    perform public.move_plan(p_account_id, 'free', 'default', null);
  end if;

  if v_sub.status in ('past_due', 'on_hold') then
    insert into public.alerts (account_id, kind, dedupe_key, fresh_until)
    values (p_account_id, 'payment_failed',
      concat_ws(':', 'payment_failed', v_sub.id, extract(epoch from v_sub.unpaid_until)), v_sub.unpaid_until)
    on conflict do nothing;
  else
    perform public.drop_alerts(p_account_id, array['payment_failed']); -- it is paid, or too late
  end if;
end $$;
revoke all on function public.settle_plan(uuid) from public, anon, authenticated;

-- One message from Dodo, all in one step. What counts is not the message but p_subscription: what Dodo said when we
-- asked, at p_looked_at. Null: the message is about something else, or p_problem says why there is none. not_at_dodo:
-- Dodo doesn't know the one that its message names. The account comes from Dodo's customer number.
-- repeated: we had this message already. One that we couldn't place may come again, after the operator put it right.
create or replace function public.apply_billing_event(p_event_id text, p_type text, p_looked_at timestamptz,
  p_past_due_ends_at timestamptz, p_subscription jsonb, p_problem text)
returns table (result text, two_subscriptions boolean)
language plpgsql security definer set search_path = '' as $$
declare
  v_about boolean := coalesce(jsonb_typeof(p_subscription) = 'object', false);
  v_new record; v_old public.subscriptions; v_account uuid; v_result text;
  v_paid boolean; v_unpaid timestamptz; v_two boolean := false;
begin
  if v_about then
    select s.* into v_new from jsonb_to_record(p_subscription) as s (id text, customer_id text, plan_id text,
      status text, is_paid boolean, cancel_at_end boolean, paid_until timestamptz, created_at timestamptz,
      next_plan_id text, next_plan_at timestamptz);
    select b.account_id into v_account from public.billing_accounts b where b.customer_id = v_new.customer_id;
    perform from public.accounts a where a.id = v_account for no key update; -- before anything else, as everywhere
  end if;

  insert into public.webhook_events as e (id, type, looked_at, result)
  values (p_event_id, p_type, p_looked_at, coalesce(p_problem, 'ignored'))
  on conflict (id) do update set looked_at = excluded.looked_at, result = excluded.result
    where e.result in ('unknown_customer', 'unknown_product', 'not_at_dodo');
  if not found then
    return query select 'repeated', false;
    return;
  end if;
  if not v_about then
    return query select coalesce(p_problem, 'ignored'), false;
    return;
  end if;

  select s.* into v_old from public.subscriptions s where s.id = v_new.id;
  v_result := case
    when v_account is null or v_old.account_id <> v_account then 'unknown_customer'
    -- One that we know may end with a product that isn't in our settings any more
    when v_new.plan_id is null and (v_old.id is null or v_new.status = 'active') then 'unknown_product'
    when p_looked_at < v_old.looked_at then 'older'
    else 'applied' end;
  update public.webhook_events e set result = v_result where e.id = p_event_id;

  if v_result = 'applied' then
    v_paid := coalesce(v_old.is_paid, false) or v_new.is_paid;
    v_unpaid := case
      when not v_paid then null -- its first payment didn't come: there is no plan to keep for some days
      when v_new.status in ('past_due', 'on_hold')
        then coalesce(v_old.unpaid_until, p_past_due_ends_at, p_looked_at + interval '3 days')
      when v_new.status <> 'active' then v_old.unpaid_until end;
    insert into public.subscriptions (id, account_id, plan_id, status, is_paid, cancel_at_end, paid_until,
      next_plan_id, next_plan_at, unpaid_until, ends_at, created_at, looked_at)
    values (v_new.id, v_account, coalesce(v_new.plan_id, v_old.plan_id), v_new.status, v_paid, v_new.cancel_at_end,
      case when v_new.status <> 'pending' then v_new.paid_until end, v_new.next_plan_id, v_new.next_plan_at, v_unpaid,
      case
        when not v_paid then '-infinity'
        when v_new.status in ('past_due', 'on_hold') then v_unpaid
        -- When a planned end is carried out, Dodo's date may be a month later already: the day we knew counts
        when v_new.status = 'cancelled' and v_new.cancel_at_end
          then least(v_new.paid_until, v_unpaid, case when v_old.cancel_at_end then v_old.ends_at end)
        when v_new.status in ('cancelled', 'expired', 'failed') then '-infinity'
        when v_new.status <> 'pending' and v_new.cancel_at_end then least(v_new.paid_until, v_unpaid)
        else coalesce(v_unpaid, 'infinity') end,
      v_new.created_at, p_looked_at)
    on conflict (id) do update set plan_id = excluded.plan_id, status = excluded.status,
      is_paid = excluded.is_paid, cancel_at_end = excluded.cancel_at_end, paid_until = excluded.paid_until,
      next_plan_id = excluded.next_plan_id, next_plan_at = excluded.next_plan_at, unpaid_until = excluded.unpaid_until,
      ends_at = excluded.ends_at, looked_at = excluded.looked_at;
    if v_old.id is null then -- it came from the payment page that was open when it was made, so that one is used up
      update public.billing_accounts set checkout_plan_id = null, checkout_url = null, checkout_at = null
      where account_id = v_account and checkout_at <= v_new.created_at;
    end if;
    perform public.settle_plan(v_account);
    v_two := (select count(*) > 1 from public.subscriptions s
      where s.account_id = v_account and s.status = 'active' and s.ends_at > now());
  end if;
  return query select v_result, v_two;
end $$;
revoke all on function public.apply_billing_event(text, text, timestamptz, timestamptz, jsonb, text)
  from public, anon, authenticated;

-- Takes one email to send it, for 5 minutes. When another worker has it, or it rests after a failure: only the
-- seconds until it is free. Nothing when it is sent, refused, or may not go now.
-- The email about old chats is dropped when the plan wouldn't delete any after all, because the owner deleted them.
-- Then nothing has to wait for it any more.
create or replace function public.claim_alert(p_alert_id uuid)
returns table (kind text, attempts integer, email text, store_name text, website_url text, pages integer,
               wait_seconds integer, used integer, msg_limit integer, plan_name text, resets_on date,
               ends_at timestamptz, chats_go_on date)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare v_account uuid; v_kind text;
begin
  -- An email about the account: a change of its plan can drop it, so take turns with that.
  select a.account_id, a.kind into v_account, v_kind from public.alerts a where a.id = p_alert_id and a.bot_id is null;
  if v_account is not null then
    perform from public.accounts where id = v_account for no key update; -- before anything else, as everywhere
  end if;
  -- One at a time, so that two can't both be the 50th of the day.
  perform pg_advisory_xact_lock(hashtext('claim_alert'));
  if v_kind = 'plan_smaller' and exists (select from public.waiting_alerts(p_alert_id))
    and not public.loses_chats(v_account, now() + interval '30 days') then
    perform public.drop_alerts(v_account, array['plan_smaller']);
    update public.accounts set chats_kept_until = null where id = v_account and chats_kept_until = 'infinity';
    return;
  end if;
  -- last_error is empty while it is being sent: that is how waiting_alerts counts it.
  update public.alerts set attempts = attempts + 1, last_error = null, try_after = now() + interval '5 minutes'
  where id = p_alert_id and id in (select public.waiting_alerts(p_alert_id))
    and status = 'pending' and try_after <= now(); -- again, for when a slow worker says "sent" right now
  if not found then
    return query
    select null::text, null::integer, null::text, null::text, null::text, null::integer,
      ceil(extract(epoch from a.try_after - now()))::integer,
      null::integer, null::integer, null::text, null::date, null::timestamptz, null::date
    from public.alerts a where a.id = p_alert_id and a.status = 'pending' and a.try_after > now();
    return;
  end if;
  return query
  select a.kind, a.attempts, u.email::text, b.store_name, b.website_url,
    case when b.id is not null then (
      select count(*)::integer from public.sources s
      where s.bot_id = b.id and s.type = 'page' and s.status = 'learned') end,
    null::integer,
    n.used, n.msg_limit,
    case when b.id is null then p.name end,
    case when n.used is not null then public.next_period_start(c.id) end,
    case when a.kind = 'payment_failed' then c.plan_expires_at end,
    case when a.kind = 'plan_smaller' then ((now() + interval '30 days') at time zone 'utc')::date end
  from public.alerts a
  join public.accounts c on c.id = a.account_id
  join public.plans p on p.id = c.plan_id
  join auth.users u on u.id = c.owner_user_id
  left join public.bots b on b.id = a.bot_id
  left join lateral public.peek_usage(c.id) n on a.kind in ('usage_80', 'usage_100')
  where a.id = p_alert_id;
end $$;
revoke all on function public.claim_alert(uuid) from public, anon, authenticated;

-- Each night: plans whose time is over become Free, or go to another subscription that is still paid. Says how many.
-- overdue: plans that go on, but whose payment date is 7 days past without news from Dodo. They are only counted: a
-- fault on our side must not take away a plan that is paid.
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
  return query select v_ended, (
    select count(*)::integer from public.accounts a
    join public.billing_accounts b on b.account_id = a.id
    join public.subscriptions s on s.id = b.subscription_id
    where a.plan_source = 'subscription' and a.plan_expires_at is null and s.paid_until <= now() - interval '7 days');
end $$;
revoke all on function public.end_expired_plans() from public, anon, authenticated;

-- The signed-in owner's plan and messages, in one row. A browser may call this one: the account comes from auth.uid().
-- myPlan in packages/shared says what each column means.
drop function public.my_plan(); -- it gives one more column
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
