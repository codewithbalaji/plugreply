-- Emails to owners and our own milestones, and the functions that write them.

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

-- Every new sign-in user gets an account on the free plan.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_account uuid;
begin
  insert into public.accounts (owner_user_id, name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 80))
  returning id into v_account;
  perform public.add_event(v_account, null, 'signed_up');
  return new;
end $$;
revoke all on function public.handle_new_user() from public, anon, authenticated;

-- Refuses a bot over the plan's limit. The lock makes two requests at the same moment take turns.
-- Runs after the insert, so RLS has already refused other owners' accounts.
create or replace function public.bots_enforce_limits() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_max integer;
begin
  select p.max_bots into v_max
  from public.accounts a join public.plans p on p.id = a.plan_id
  where a.id = new.account_id
  for no key update of a;
  if (select count(*) from public.bots where account_id = new.account_id) > v_max then
    raise exception 'LIMIT_REACHED';
  end if;
  perform public.add_event(new.account_id, new.id, 'bot_created');
  return null;
end $$;
revoke all on function public.bots_enforce_limits() from public, anon, authenticated;

-- It returns something else now, so it can't be replaced. The chat worker that is online ignores what it returns.
drop function public.mark_bot_seen(uuid);

-- The button was seen on one of the owner's websites. Writes at most every 10 minutes. The first time also
-- writes the email "Your bot is live". When it wrote something, it returns the emails that the caller
-- has to put in the queue (alerts_to_queue), of any owner. So one whose message got lost goes with a later visit.
create or replace function public.mark_bot_seen(p_bot_id uuid) returns setof uuid
language plpgsql security definer set search_path = public as $$
declare v_bot public.bots;
begin
  -- Most calls end here, without a lock.
  if exists (select from public.bots where id = p_bot_id and last_seen_at >= now() - interval '10 minutes') then
    return;
  end if;
  perform from public.accounts where id = (select account_id from public.bots where id = p_bot_id) for no key update;
  select * into v_bot from public.bots
  where id = p_bot_id and (last_seen_at is null or last_seen_at < now() - interval '10 minutes');
  if not found then
    return;
  end if;

  update public.bots set first_seen_at = coalesce(first_seen_at, now()), last_seen_at = now() where id = p_bot_id;
  if v_bot.first_seen_at is null then
    perform public.add_event(v_bot.account_id, p_bot_id, 'bot_live');
    perform public.enqueue_alert(v_bot.account_id, p_bot_id, 'bot_live');
  end if;
  return query select public.alerts_to_queue();
end $$;
revoke all on function public.mark_bot_seen(uuid) from public, anon, authenticated;

-- A bot is ready once it has learned something and no run is going, also when taught only by hand.
-- That happens once in its life, and writes the email "Your bot is ready".
create or replace function public.refresh_bot(p_bot_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_account uuid;
begin
  update public.bots set status = 'ready'
  where id = p_bot_id and status = 'learning'
    and exists (select from public.sources where bot_id = p_bot_id and status = 'learned')
    and not exists (
      select from public.jobs where bot_id = p_bot_id and status in ('queued', 'running')
    )
  returning account_id into v_account;
  if not found then
    return;
  end if;
  perform public.add_event(v_account, p_bot_id, 'learning_done');
  perform public.enqueue_alert(v_account, p_bot_id, 'learn_done');
end $$;
revoke all on function public.refresh_bot(uuid) from public, anon, authenticated;

-- Everything between the speed limits and the search, in one call. Saves the question once, and says what to do:
--   new          search, and answer
--   writing      this question is being answered now: please wait
--   saved        `answer` holds the answer from before
--   month_limit  the month's messages are used up. Not for a try-out
--   day_limit    the account's AI answers of 24 hours are used up. All businesses share the free AI
-- NOT_FOUND: no such chat of this bot and account, or it was deleted. BOT_NOT_FOUND: paused.
-- CHAT_TOO_LONG: 30 questions.
create or replace function public.begin_message(
  p_account_id uuid, p_bot_id uuid, p_conversation_id uuid, p_client_message_id uuid, p_text text)
returns table (state text, question_id bigint, answer jsonb, name text, store_name text, rules jsonb,
               languages text[], recent jsonb, used integer, msg_limit integer)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  -- After this a try counts as dead, and a resend may answer. The worker ends every try within 40 seconds, so
  -- with 20 to spare two never write at once.
  v_dead_after constant interval := '60 seconds';
  v_chat public.conversations; v_question public.messages; v_answer public.messages;
  v_bot record; v_state text; v_recent jsonb; v_used integer; v_limit integer;
begin
  perform public.lock_account(p_account_id, p_bot_id);
  select c.* into v_chat from public.conversations c
  where c.id = p_conversation_id and c.bot_id = p_bot_id and c.account_id = p_account_id
  for no key update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  select b.name, b.store_name, b.rules, p.languages, p.max_ai_a_day into v_bot
  from public.bots b
  join public.accounts a on a.id = b.account_id
  join public.plans p on p.id = a.plan_id
  where b.id = p_bot_id and b.status <> 'paused' and p.is_active;
  if not found then
    raise exception 'BOT_NOT_FOUND';
  end if;

  select m.* into v_question from public.messages m
  where m.conversation_id = p_conversation_id and m.client_message_id = p_client_message_id;
  if found then
    select m.* into v_answer from public.messages m where m.question_id = v_question.id;
  else
    if v_chat.visitor_message_count >= 30 then
      raise exception 'CHAT_TOO_LONG';
    end if;
    insert into public.messages (account_id, bot_id, conversation_id, client_message_id, role, content)
    values (p_account_id, p_bot_id, p_conversation_id, p_client_message_id, 'visitor', p_text)
    returning * into v_question;
    update public.conversations
    set visitor_message_count = visitor_message_count + 1, last_message_at = now()
    where id = p_conversation_id;
    if v_chat.visitor_message_count = 0 then
      perform public.add_event(p_account_id, p_bot_id,
        case when v_chat.is_preview then 'preview_question' else 'first_visitor_message' end);
    end if;
  end if;

  v_state := case
    when v_answer.id is not null then 'saved'
    when v_question.answering_since > now() - v_dead_after then 'writing'
    else 'new'
  end;
  if v_state = 'new' and not v_chat.is_preview then
    select u.used, u.msg_limit into v_used, v_limit from public.peek_usage(p_account_id) u;
    if v_used >= v_limit and not v_question.counted then -- counted: its first try used a message already
      v_state := 'month_limit';
    end if;
  end if;
  if v_state = 'new' then
    if (select count(*) from public.messages m
        where m.account_id = p_account_id and m.model is not null and m.created_at > now() - interval '24 hours')
      -- Answers being written count too, so many questions at once can't pass the limit.
      + (select count(*) from public.messages m
         where m.account_id = p_account_id and m.answering_since > now() - v_dead_after)
      >= v_bot.max_ai_a_day then
      v_state := 'day_limit';
    else
      update public.messages set answering_since = now() where id = v_question.id;
    end if;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('role', m.role, 'text', m.content) order by m.id), '[]')
  into v_recent
  from (
    select old.id, old.role, old.content from public.messages old
    where old.conversation_id = p_conversation_id and old.id < v_question.id
    order by old.id desc limit 6
  ) m;

  return query select v_state, v_question.id,
    case when v_state = 'saved' then jsonb_build_object(
      'text', v_answer.content, 'outcome', v_answer.outcome, 'counted', v_answer.counted,
      'sources', public.answer_sources(p_bot_id, v_answer.source_ids)) end,
    v_bot.name, v_bot.store_name, v_bot.rules, v_bot.languages, v_recent, v_used, v_limit;
end $$;
revoke all on function public.begin_message(uuid, uuid, uuid, uuid, text) from public, anon, authenticated;
