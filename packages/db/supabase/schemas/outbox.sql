-- One email to an owner, waiting or sent. It is written in the same step as what it tells about, so it can't be
-- lost, and its dedupe_key makes a second one impossible. No policy and no grant: browsers never see them.
-- The rows hold ids only: the learning worker reads the address and the names when it sends.
create table public.alerts (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts (id) on delete cascade,
  bot_id uuid references public.bots (id) on delete cascade, -- null: it is about the account
  -- "Your bot is ready", "Your bot is live", 80% and all of the month's messages, a payment, old chats that will go,
  -- an enquiry, the owner deleted the account, the owner may start
  kind text not null check (kind in ('learn_done', 'bot_live', 'usage_80', 'usage_100', 'payment_failed', 'plan_smaller',
    'new_enquiry', 'account_deleted', 'let_in')),
  -- learn_done:<bot>, bot_live:<bot>, usage_80:<account>:..., plan_smaller:<account>:..., new_enquiry:<bot>:<day>:<1 to 5>,
  -- account_deleted:<account>:..., let_in:<account>
  dedupe_key text not null unique,
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed')),
  attempts integer not null default 0,
  queued_at timestamptz, -- when it was last given out for the queue, see alerts_to_queue
  try_after timestamptz not null default now(), -- a worker is sending it, or it failed and rests until then
  -- Later it isn't news any more, see renew_alerts. infinity: it always is. -infinity: it was dropped, see drop_alerts
  fresh_until timestamptz not null default now() + interval '7 days',
  last_error text, -- codes only: the words of an error can hold the address
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  constraint alerts_bot check (bot_id is not null or kind not in ('learn_done', 'bot_live', 'new_enquiry'))
);
create index alerts_pending on public.alerts (created_at) where status = 'pending';

alter table public.alerts enable row level security;
revoke all on public.alerts from anon, authenticated;

-- A milestone, for our own numbers (docs/01, What we measure). Each one once. No text, email or phone, ever.
create table public.product_events (
  id bigint generated always as identity primary key,
  account_id uuid not null references public.accounts (id) on delete cascade,
  bot_id uuid, -- null for signed_up. No reference: a deleted bot still happened
  name text not null check (name in
    ('signed_up', 'bot_created', 'learning_done', 'preview_question', 'bot_live', 'first_visitor_message')),
  created_at timestamptz not null default now(),
  unique (account_id, bot_id, name)
);

alter table public.product_events enable row level security;
revoke all on public.product_events from anon, authenticated;
revoke all on sequence public.product_events_id_seq from anon, authenticated;

create or replace function public.add_event(p_account_id uuid, p_bot_id uuid, p_name text) returns void
language sql security definer set search_path = public as $$
  insert into public.product_events (account_id, bot_id, name) values (p_account_id, p_bot_id, p_name)
  on conflict do nothing
$$;
revoke all on function public.add_event(uuid, uuid, text) from public, anon, authenticated;

create or replace function public.enqueue_alert(p_account_id uuid, p_bot_id uuid, p_kind text) returns void
language sql security definer set search_path = public as $$
  insert into public.alerts (account_id, bot_id, kind, dedupe_key)
  values (p_account_id, p_bot_id, p_kind, p_kind || ':' || p_bot_id)
  on conflict do nothing
$$;
revoke all on function public.enqueue_alert(uuid, uuid, text) from public, anon, authenticated;

-- A pause, another website address, or a bot that learned nothing yet can hold an email back for longer than its
-- week. So the week starts again when the bot becomes ready, or its button is seen for the first time.
create or replace function public.renew_alerts() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.alerts set fresh_until = now() + interval '7 days' where bot_id = new.id and status = 'pending';
  return null;
end $$;
revoke all on function public.renew_alerts() from public, anon, authenticated;
create trigger renew_alerts after update on public.bots
  for each row
  when ((new.status = 'ready' and old.status <> 'ready') or (new.first_seen_at is not null and old.first_seen_at is null))
  execute function public.renew_alerts();

-- One month of messages: the day it began, and the moment the account got its plan. A new plan starts a new month, and
-- that can be on the same day.
create or replace function public.usage_alert_key(p_account_id uuid, p_kind text) returns text
language sql stable security definer set search_path = '' as $$
  select concat_ws(':', p_kind, a.id, to_char(public.current_period_start(a.id), 'YYYY-MM-DD'),
    extract(epoch from a.period_anchor))
  from public.accounts a where a.id = p_account_id
$$;
revoke all on function public.usage_alert_key(uuid, text) from public, anon, authenticated;

-- These waiting emails of an account aren't true any more, and never go. One that is being sent at this moment may
-- still end as sent, because the 50 of a day count it.
create or replace function public.drop_alerts(p_account_id uuid, p_kinds text[]) returns void
language sql security definer set search_path = '' as $$
  update public.alerts
  set fresh_until = '-infinity',
    status = case when last_error is null and try_after > now() then 'pending' else 'failed' end,
    last_error = case when last_error is null and try_after > now() then null else 'not_needed' end
  where account_id = p_account_id and kind = any (p_kinds) and status = 'pending' and fresh_until > '-infinity'
$$;
revoke all on function public.drop_alerts(uuid, text[]) from public, anon, authenticated;

-- Writes the emails "80% used" and "All used", each once for a month of messages. Every saved answer calls it, so an
-- answer that broke off can't make us miss one. Mostly it only reads the count. When all are used, that email says it
-- all, so the one about 80% is dropped. It is written all the same: then it can't come later, when a message was given
-- back.
create or replace function public.write_usage_alerts(p_account_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_used integer; v_limit integer;
begin
  select u.used, u.msg_limit into v_used, v_limit from public.peek_usage(p_account_id) u;
  if v_used is null or v_used < v_limit * 0.8 then
    return;
  end if;
  insert into public.alerts (account_id, kind, dedupe_key)
  select p_account_id, k.kind, public.usage_alert_key(p_account_id, k.kind)
  from unnest(case when v_used < v_limit then array['usage_80'] else array['usage_80', 'usage_100'] end) as k (kind)
  on conflict do nothing;
  if v_used >= v_limit then
    perform public.drop_alerts(p_account_id, array['usage_80']);
  end if;
end $$;
revoke all on function public.write_usage_alerts(uuid) from public, anon, authenticated;

-- The oldest 10 emails that may go now and aren't in the queue, or only this one, in the queue or not.
-- An email that isn't true at the moment waits. About a bot: it is paused, hasn't learned anything yet, or got another
-- website address. About messages: some were given back, or a new month began. About old chats: claim_alert looks.
-- About an enquiry: the owner deleted it, or it is a week old, also when renew_alerts started the bot's week again.
-- So do all of them once 50 went in 24 hours, or are being sent now: sign-in emails share the
-- 100 a day of Resend's free plan, and nobody gets in without one.
-- For a deleted account only the email that says so may go. All others wait, for an owner who keeps the account.
create or replace function public.waiting_alerts(p_alert_id uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select a.id from public.alerts a
  join public.accounts c on c.id = a.account_id
  left join public.bots b on b.id = a.bot_id
  where a.status = 'pending' and a.try_after <= now() and a.fresh_until > now()
    and case when p_alert_id is null then a.queued_at is null or a.queued_at <= now() - interval '10 minutes'
      else a.id = p_alert_id end
    and (c.deleted_at is not null) = (a.kind = 'account_deleted')
    and case a.kind
      when 'learn_done' then b.status = 'ready'
      when 'bot_live' then b.status = 'ready' and b.first_seen_at is not null
      when 'plan_smaller' then true
      when 'account_deleted' then true
      when 'let_in' then c.let_in_at is not null
      when 'new_enquiry' then a.created_at > now() - interval '7 days' and exists (
        select from public.leads l where l.bot_id = a.bot_id and l.created_at >= a.created_at)
      when 'payment_failed' then c.plan_source = 'subscription' and c.plan_expires_at > now()
      else a.dedupe_key = public.usage_alert_key(a.account_id, a.kind) and exists (
        select from public.peek_usage(a.account_id) u
        where case a.kind when 'usage_80' then u.used >= u.msg_limit * 0.8 and u.used < u.msg_limit
          else u.used >= u.msg_limit end)
    end
    and (
      select count(*) from public.alerts other
      where other.sent_at > now() - interval '24 hours'
        or (other.status = 'pending' and other.last_error is null and other.try_after > now())
    ) < 50
  order by a.created_at limit 10
$$;
revoke all on function public.waiting_alerts(uuid) from public, anon, authenticated;

-- The emails that the caller has to put in the queue now. Each one is given out once in 10 minutes, or every
-- message about learning would queue it again. One whose message got lost is given out again after that.
create or replace function public.alerts_to_queue() returns setof uuid
language sql security definer set search_path = public as $$
  update public.alerts set queued_at = now()
  where id in (
    select a.id from public.alerts a
    where a.id in (select public.waiting_alerts(null))
      and (a.queued_at is null or a.queued_at <= now() - interval '10 minutes')
    for update skip locked -- somebody else gives it out right now
  )
  returning id
$$;
revoke all on function public.alerts_to_queue() from public, anon, authenticated;

-- Takes one email to send it, for 5 minutes. When another worker has it, or it rests after a failure: only the
-- seconds until it is free. Nothing when it is sent, refused, or may not go now.
-- The email about old chats is dropped when the plan wouldn't delete any after all, because the owner deleted them.
-- Then nothing has to wait for it any more.
-- is_last: the fifth email about enquiries of a day. After it no more come that day, see save_lead.
-- website_url: of the bot. For let_in the host that the owner gave us, or nothing.
create or replace function public.claim_alert(p_alert_id uuid)
returns table (kind text, attempts integer, email text, store_name text, website_url text, pages integer,
               wait_seconds integer, used integer, msg_limit integer, plan_name text, resets_on date,
               ends_at timestamptz, chats_go_on date, is_last boolean)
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
      null::integer, null::integer, null::text, null::date, null::timestamptz, null::date, null::boolean
    from public.alerts a where a.id = p_alert_id and a.status = 'pending' and a.try_after > now();
    return;
  end if;
  return query
  select a.kind, a.attempts, u.email::text, b.store_name,
    case when a.kind = 'let_in' then w.website else b.website_url end,
    case when b.id is not null then (
      select count(*)::integer from public.sources s
      where s.bot_id = b.id and s.type = 'page' and s.status = 'learned') end,
    null::integer,
    n.used, n.msg_limit,
    case when b.id is null then p.name end,
    case when n.used is not null then public.next_period_start(c.id) end,
    case a.kind when 'payment_failed' then c.plan_expires_at
      when 'account_deleted' then c.deleted_at + interval '7 days' end, -- as in keep_account
    case when a.kind = 'plan_smaller' then ((now() + interval '30 days') at time zone 'utc')::date end,
    case when a.kind = 'new_enquiry' then a.dedupe_key like '%:5' end
  from public.alerts a
  join public.accounts c on c.id = a.account_id
  join public.plans p on p.id = c.plan_id
  join auth.users u on u.id = c.owner_user_id
  left join public.bots b on b.id = a.bot_id
  left join public.welcome_answers w on w.account_id = c.id
  left join lateral public.peek_usage(c.id) n on a.kind in ('usage_80', 'usage_100')
  where a.id = p_alert_id;
end $$;
revoke all on function public.claim_alert(uuid) from public, anon, authenticated;

-- How sending ended. No error: sent. An error with seconds: try again after them. An error alone: never again.
-- The 30 days of old chats start when their email is sent, or refused for ever: then we can't reach the owner, and the
-- banner says it. Not when the plan changed again meanwhile: then another email is on its way.
create or replace function public.finish_alert(p_alert_id uuid, p_error text, p_wait_seconds integer) returns void
language plpgsql security definer set search_path = public as $$
declare v_account uuid;
begin
  select a.account_id into v_account from public.alerts a where a.id = p_alert_id and a.kind = 'plan_smaller';
  if v_account is not null then
    perform from public.accounts where id = v_account for no key update; -- before anything else, as everywhere
  end if;
  update public.alerts
  set status = case when p_error is null then 'sent' when p_wait_seconds is null then 'failed' else 'pending' end,
    last_error = p_error,
    sent_at = case when p_error is null then now() end,
    try_after = now() + make_interval(secs => coalesce(p_wait_seconds, 0))
  where id = p_alert_id and status = 'pending';
  if found and v_account is not null and (p_error is null or p_wait_seconds is null) then
    update public.accounts set chats_kept_until = now() + interval '30 days'
    where id = v_account and chats_kept_until = 'infinity'
      and exists (select from public.alerts where id = p_alert_id and fresh_until = 'infinity');
  end if;
end $$;
revoke all on function public.finish_alert(uuid, text, integer) from public, anon, authenticated;
