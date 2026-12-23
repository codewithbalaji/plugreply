-- One email to an owner, waiting or sent. It is written in the same step as what it tells about, so it can't be
-- lost, and its dedupe_key makes a second one impossible. No policy and no grant: browsers never see them.
-- The rows hold ids only: the learning worker reads the address and the names when it sends.
create table public.alerts (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts (id) on delete cascade,
  bot_id uuid not null references public.bots (id) on delete cascade,
  kind text not null check (kind in ('learn_done', 'bot_live')), -- "Your bot is ready", "Your bot is live"
  dedupe_key text not null unique, -- learn_done:<bot>, bot_live:<bot>
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed')),
  attempts integer not null default 0,
  queued_at timestamptz, -- when it was last given out for the queue, see alerts_to_queue
  try_after timestamptz not null default now(), -- a worker is sending it, or it failed and rests until then
  fresh_until timestamptz not null default now() + interval '7 days', -- later it isn't news any more, see renew_alerts
  last_error text, -- codes only: the words of an error can hold the address
  created_at timestamptz not null default now(),
  sent_at timestamptz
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

-- The oldest 10 emails that may go now and aren't in the queue, or only this one, in the queue or not.
-- An email that isn't true at the moment waits: the bot is paused, hasn't learned anything yet, or got another
-- website address. So do all of them once 50 went in 24 hours, or are being sent now: sign-in emails share the
-- 100 a day of Resend's free plan, and nobody gets in without one.
create or replace function public.waiting_alerts(p_alert_id uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select a.id from public.alerts a
  join public.bots b on b.id = a.bot_id
  join public.accounts c on c.id = a.account_id
  where a.status = 'pending' and a.try_after <= now() and a.fresh_until > now()
    and case when p_alert_id is null then a.queued_at is null or a.queued_at <= now() - interval '10 minutes'
      else a.id = p_alert_id end
    and c.deleted_at is null and b.status = 'ready'
    and (a.kind <> 'bot_live' or b.first_seen_at is not null)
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
create or replace function public.claim_alert(p_alert_id uuid)
returns table (kind text, attempts integer, email text, store_name text, website_url text, pages integer,
               wait_seconds integer)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  -- One at a time, so that two can't both be the 50th of the day.
  perform pg_advisory_xact_lock(hashtext('claim_alert'));
  -- last_error is empty while it is being sent: that is how waiting_alerts counts it.
  update public.alerts set attempts = attempts + 1, last_error = null, try_after = now() + interval '5 minutes'
  where id = p_alert_id and id in (select public.waiting_alerts(p_alert_id))
    and status = 'pending' and try_after <= now(); -- again, for when a slow worker says "sent" right now
  if not found then
    return query
    select null::text, null::integer, null::text, null::text, null::text, null::integer,
      ceil(extract(epoch from a.try_after - now()))::integer
    from public.alerts a where a.id = p_alert_id and a.status = 'pending' and a.try_after > now();
    return;
  end if;
  return query
  select a.kind, a.attempts, u.email::text, b.store_name, b.website_url,
    (select count(*)::integer from public.sources s
     where s.bot_id = b.id and s.type = 'page' and s.status = 'learned'),
    null::integer
  from public.alerts a
  join public.bots b on b.id = a.bot_id
  join public.accounts c on c.id = a.account_id
  join auth.users u on u.id = c.owner_user_id
  where a.id = p_alert_id;
end $$;
revoke all on function public.claim_alert(uuid) from public, anon, authenticated;

-- How sending ended. No error: sent. An error with seconds: try again after them. An error alone: never again.
create or replace function public.finish_alert(p_alert_id uuid, p_error text, p_wait_seconds integer) returns void
language sql security definer set search_path = public as $$
  update public.alerts
  set status = case when p_error is null then 'sent' when p_wait_seconds is null then 'failed' else 'pending' end,
    last_error = p_error,
    sent_at = case when p_error is null then now() end,
    try_after = now() + make_interval(secs => coalesce(p_wait_seconds, 0))
  where id = p_alert_id and status = 'pending'
$$;
revoke all on function public.finish_alert(uuid, text, integer) from public, anon, authenticated;
