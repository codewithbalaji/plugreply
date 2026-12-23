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
  try_after timestamptz not null default now(), -- a worker is sending it, or it failed and rests until then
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

-- The oldest 10 emails that may go now, or only this one. Whoever calls it puts them in the queue.
-- An email that isn't true at the moment waits: the bot is paused, hasn't learned anything yet, or got another
-- website address. After a week it isn't news any more.
create or replace function public.waiting_alerts(p_alert_id uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select a.id from public.alerts a
  join public.bots b on b.id = a.bot_id
  join public.accounts c on c.id = a.account_id
  where a.status = 'pending' and a.try_after <= now() and a.created_at > now() - interval '7 days'
    and (p_alert_id is null or a.id = p_alert_id)
    and c.deleted_at is null and b.status = 'ready'
    and (a.kind <> 'bot_live' or b.first_seen_at is not null)
  order by a.created_at limit 10
$$;
revoke all on function public.waiting_alerts(uuid) from public, anon, authenticated;

-- Takes one email to send it, for 5 minutes. Nothing when it was sent, or when another worker has it: of two at
-- the same moment the second waits for the first one's row, and then try_after says no.
create or replace function public.claim_alert(p_alert_id uuid)
returns table (kind text, attempts integer, email text, store_name text, website_url text, pages integer)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  update public.alerts set attempts = attempts + 1, try_after = now() + interval '5 minutes'
  where id = p_alert_id and status = 'pending' and try_after <= now()
    and id in (select public.waiting_alerts(p_alert_id));
  if not found then
    return;
  end if;
  return query
  select a.kind, a.attempts, u.email::text, b.store_name, b.website_url,
    (select count(*)::integer from public.sources s
     where s.bot_id = b.id and s.type = 'page' and s.status = 'learned')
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
