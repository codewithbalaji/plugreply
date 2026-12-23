-- Visitors' chats, the month's messages, and a limit on the free AI for each account.
alter table public.plans add column max_ai_a_day integer not null default 50; -- AI answers in 24 hours, counted for the month or not, see begin_message
update public.plans set max_ai_a_day = 150 where id = 'starter';
update public.plans set max_ai_a_day = 300 where id = 'growth';

-- The bot behind the key in a website's code. Nothing when the bot is paused, or its account or plan has ended.
-- languages: what the plan allows. bots.languages waits for a screen where the owner can choose.
create or replace function public.resolve_bot(p_public_key text)
returns table (bot_id uuid, account_id uuid, name text, store_name text, allowed_domains text[],
               look jsonb, rules jsonb, languages text[], status text, show_powered_by boolean)
language sql stable security definer set search_path = public as $$
  select b.id, b.account_id, b.name, b.store_name, b.allowed_domains,
         b.look, b.rules, p.languages, b.status, p.show_powered_by
  from public.bots b
  join public.accounts a on a.id = b.account_id
  join public.plans p on p.id = a.plan_id
  where b.public_key = p_public_key and b.status <> 'paused' and a.deleted_at is null and p.is_active
$$;
revoke all on function public.resolve_bot(text) from public, anon, authenticated;

-- The button was seen on one of the owner's websites. Writes at most every 10 minutes.
create or replace function public.mark_bot_seen(p_bot_id uuid) returns void
language sql security definer set search_path = public as $$
  update public.bots set first_seen_at = coalesce(first_seen_at, now()), last_seen_at = now()
  where id = p_bot_id and (last_seen_at is null or last_seen_at < now() - interval '10 minutes')
$$;
revoke all on function public.mark_bot_seen(uuid) from public, anon, authenticated;

-- Points a bot at another website, only while it has learned no page: pages of two websites must never mix.
-- The pages it couldn't read and the names go too, because they came from the old website. So does "Live": nobody
-- has put the button on the new one yet.
create or replace function public.change_website(p_account_id uuid, p_bot_id uuid, p_host text) returns void
language plpgsql security definer set search_path = public as $$
declare v_name text := regexp_replace(p_host, '^www\.', '');
begin
  perform public.lock_account(p_account_id, p_bot_id);
  if exists (
    select from public.jobs where bot_id = p_bot_id and status in ('queued', 'running')
      and updated_at >= now() - interval '15 minutes'
  ) then
    raise exception 'JOB_RUNNING';
  end if;
  if exists (
    select from public.sources where bot_id = p_bot_id and type = 'page' and status = 'learned'
  ) then
    raise exception 'HAS_PAGES';
  end if;

  -- Closes a run that died, so a late worker can't bring back the old pages. A finished one no longer
  -- makes the new website wait an hour, but the same address typed again (with or without www) does
  -- wait. Both still count for the 10 runs a day.
  update public.jobs
  set status = 'cancelled', finished_at = coalesce(finished_at, now()), paused_until = null
  where bot_id = p_bot_id and (status in ('queued', 'running') or v_name <> (
    select regexp_replace(website_url, '^https://(www\.)?', '') from public.bots where id = p_bot_id));
  delete from public.sources where bot_id = p_bot_id and type = 'page';
  update public.bots
  set website_url = 'https://' || p_host,
    allowed_domains = array_replace(
      allowed_domains, regexp_replace(website_url, '^https://(www\.)?', ''), v_name),
    store_name = left(v_name, 60),
    name = left(v_name, 35) || ' Help',
    first_seen_at = null,
    last_seen_at = null
  where id = p_bot_id;
end $$;
revoke all on function public.change_website(uuid, uuid, text) from public, anon, authenticated;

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

-- One visitor's chat.
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts (id) on delete cascade,
  bot_id uuid not null references public.bots (id) on delete cascade,
  visitor_id text not null, -- a random id kept in the chat window's storage
  page_url text check (page_url !~ '[?#]'), -- what comes after ? can hold a name or an email
  is_preview boolean not null default false, -- the owner's try-out: not counted for the month, never in Chats
  visitor_message_count integer not null default 0,
  unanswered_count integer not null default 0, -- questions the bot didn't know
  started_at timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);
create index conversations_bot_last on public.conversations (bot_id, last_message_at desc) where not is_preview;
create index conversations_account_started on public.conversations (account_id, started_at);

alter table public.conversations enable row level security;
revoke all on public.conversations from anon, authenticated;
create policy conversations_select on public.conversations for select to authenticated
  using (account_id = (select public.my_account_id()));
grant select on public.conversations to authenticated;

-- One question, or one answer.
create table public.messages (
  id bigint generated always as identity primary key,
  account_id uuid not null references public.accounts (id) on delete cascade,
  bot_id uuid not null references public.bots (id) on delete cascade,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  client_message_id uuid, -- questions: makes a resend safe
  question_id bigint unique, -- answers: the question's id, so a question has one answer
  role text not null check (role in ('visitor', 'bot')),
  content text not null check (char_length(content) <= 4000),
  source_ids uuid[] not null default '{}',
  outcome text check (outcome in ('answered', 'not_found', 'limit_reached', 'ai_unavailable')), -- answers
  counted boolean not null default false, -- it used one of the month's messages: the question and its answer
  model text, -- the AI that was asked, also when it didn't know. Null: no AI
  tokens_in integer,
  tokens_out integer,
  latency_ms integer,
  answering_since timestamptz, -- questions: an answer is being written. Null again once it is saved
  created_at timestamptz not null default now()
);
create index messages_conversation on public.messages (conversation_id, id);
create index messages_bot_created on public.messages (bot_id, created_at);
create index messages_account_created on public.messages (account_id, created_at);
create index messages_answering on public.messages (account_id, answering_since) where answering_since is not null;
create unique index messages_client_id on public.messages (conversation_id, client_message_id)
  where client_message_id is not null;

alter table public.messages enable row level security;
revoke all on public.messages from anon, authenticated;
revoke all on sequence public.messages_id_seq from anon, authenticated;
create policy messages_select on public.messages for select to authenticated
  using (account_id = (select public.my_account_id()));
grant select on public.messages to authenticated;

-- How the functions below stay correct when several run at once: like in knowledge.sql, each one locks the
-- account first, then the chat, and only then reads what it decides on. Each call is short: no lock is held
-- while the AI writes. So two chats of one account take turns, and a chat or an account that is deleted
-- meanwhile is simply not there any more.

-- What the visitor sees under an answer: up to 3 sources, the first ones first. Removed ones are left out.
create or replace function public.answer_sources(p_bot_id uuid, p_source_ids uuid[]) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('title', shown.title, 'url', shown.url) order by shown.first), '[]')
  from (
    select coalesce(nullif(s.title, ''), s.faq_question, s.url, '') as title, s.url, min(used.position) as first
    from unnest(p_source_ids) with ordinality as used (id, position)
    join public.sources s on s.id = used.id and s.bot_id = p_bot_id
    group by s.id
    order by first
    limit 3
  ) shown
$$;
revoke all on function public.answer_sources(uuid, uuid[]) from public, anon, authenticated;

-- A new chat. Or the old one with its last 30 messages, when it is of the same browser and bot, and its last
-- message is less than 24 hours old.
create or replace function public.start_conversation(
  p_account_id uuid, p_bot_id uuid, p_visitor_id text, p_page_url text,
  p_is_preview boolean default false, p_conversation_id uuid default null)
returns table (conversation_id uuid, history jsonb)
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  perform public.lock_account(p_account_id, p_bot_id);

  select c.id into v_id from public.conversations c
  where c.id = p_conversation_id and c.account_id = p_account_id and c.bot_id = p_bot_id
    and c.visitor_id = p_visitor_id and c.is_preview = p_is_preview
    and c.last_message_at > now() - interval '24 hours';
  if not found then
    insert into public.conversations (account_id, bot_id, visitor_id, page_url, is_preview)
    values (p_account_id, p_bot_id, p_visitor_id, left(substring(p_page_url from '^[^?#]*'), 2000), p_is_preview)
    returning id into v_id;
  end if;

  return query
  select v_id, coalesce(jsonb_agg(jsonb_build_object(
    'id', m.id::text, 'role', m.role, 'text', m.content,
    'sources', public.answer_sources(p_bot_id, m.source_ids),
    'createdAt', to_char(m.created_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')) order by m.id), '[]')
  from (
    select * from public.messages old where old.conversation_id = v_id order by old.id desc limit 30
  ) m;
end $$;
revoke all on function public.start_conversation(uuid, uuid, text, text, boolean, uuid)
  from public, anon, authenticated;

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

-- Saves how a question ended, once. `saved` is false when another try was faster: then nothing changes.
-- Whether it counted for the month is what use_message left on the question. An outcome other than 'answered'
-- gives the message back here, also one that a dead first try used: nobody pays for contact buttons. So an answer
-- that was cut short halfway is 'answered'. No row: the chat was deleted meanwhile, or the ids don't belong together.
create or replace function public.save_answer(
  p_account_id uuid, p_bot_id uuid, p_conversation_id uuid, p_question_id bigint, p_text text, p_outcome text,
  p_source_ids uuid[] default '{}', p_model text default null, p_tokens_in integer default null,
  p_tokens_out integer default null, p_latency_ms integer default null)
returns table (saved boolean, counted boolean, sources jsonb)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare v_counted boolean; v_saved boolean;
begin
  perform from public.accounts where id = p_account_id for no key update;
  perform from public.conversations
  where id = p_conversation_id and bot_id = p_bot_id and account_id = p_account_id
  for no key update;
  if not found then
    return;
  end if;
  if not exists (
    select from public.messages m
    where m.id = p_question_id and m.conversation_id = p_conversation_id and m.role = 'visitor'
  ) then
    return;
  end if;
  if p_outcome <> 'answered' then
    perform public.release_message(p_account_id, p_question_id); -- nothing when it has its answer already
  end if;
  select m.counted into v_counted from public.messages m where m.id = p_question_id;

  insert into public.messages (account_id, bot_id, conversation_id, question_id, role, content, outcome,
    source_ids, counted, model, tokens_in, tokens_out, latency_ms)
  values (p_account_id, p_bot_id, p_conversation_id, p_question_id, 'bot', left(p_text, 4000), p_outcome,
    p_source_ids, v_counted, p_model, p_tokens_in, p_tokens_out, p_latency_ms)
  on conflict (question_id) do nothing;
  v_saved := found;
  if v_saved then
    update public.messages set answering_since = null where id = p_question_id;
    update public.conversations
    set last_message_at = now(), unanswered_count = unanswered_count + (p_outcome = 'not_found')::integer
    where id = p_conversation_id;
  end if;

  return query select v_saved, m.counted, public.answer_sources(p_bot_id, m.source_ids)
  from public.messages m where m.question_id = p_question_id;
end $$;
revoke all on function public.save_answer(uuid, uuid, uuid, bigint, text, text, uuid[], text, integer, integer, integer)
  from public, anon, authenticated;
