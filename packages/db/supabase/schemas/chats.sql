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
-- Nothing of a deleted bot, here and below: its owner sees no such row in bots.
create policy conversations_select on public.conversations for select to authenticated
  using (account_id = (select public.my_account_id()) and bot_id in (select b.id from public.bots b));
-- Only chats that were quiet for 24 hours. The day's limit counts the AI answers of the last 24 hours, and every one
-- of them, also one that is still being written, moves last_message_at. So deleting never gives an answer back.
create policy conversations_delete on public.conversations for delete to authenticated
  using (account_id = (select public.my_account_id()) and last_message_at < now() - interval '24 hours');
grant select, delete on public.conversations to authenticated;

-- The words of a message, for the search in Chats. Signs become spaces, so priya@shop.in is three words and 8-10 is
-- two, the same in a message and in what the owner types. The two hidden joiners go: phones write some Hindi words
-- with them and some without.
create or replace function public.chat_words(p_text text) returns tsvector
language sql immutable parallel safe set search_path = '' as $$
  select to_tsvector('pg_catalog.simple'::regconfig,
    translate(normalize(p_text, nfc), '.,:;/\@-_+&=%#?!*''"()[]{}<>|~^' || chr(8204) || chr(8205), repeat(' ', 30)))
$$;
revoke all on function public.chat_words(text) from public, anon, authenticated;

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
create index messages_words on public.messages using gin (public.chat_words(content)); -- see list_chats
create unique index messages_client_id on public.messages (conversation_id, client_message_id)
  where client_message_id is not null;

alter table public.messages enable row level security;
revoke all on public.messages from anon, authenticated;
revoke all on sequence public.messages_id_seq from anon, authenticated;
create policy messages_select on public.messages for select to authenticated
  using (account_id = (select public.my_account_id()) and bot_id in (select b.id from public.bots b));
grant select on public.messages to authenticated;

-- What a visitor left in the form: one row per chat. It outlives its chat, and stays until the owner deletes it.
create table public.leads (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts (id) on delete cascade,
  bot_id uuid not null references public.bots (id) on delete cascade,
  conversation_id uuid references public.conversations (id) on delete set null, -- null: the chat is deleted
  name text check (char_length(name) <= 80),
  -- With its country code. One from India is a mobile number. The same as savedPhone in packages/shared.
  phone text check (phone ~ '^\+(91[6-9][0-9]{9}|(?!91)[1-9][0-9]{7,14})$'),
  email text check (char_length(email) <= 254),
  consent_text text not null check (char_length(consent_text) <= 200), -- the exact sentence the visitor saw
  consent_at timestamptz not null default now(), -- when they agreed to it, the last time they sent the form
  created_at timestamptz not null default now(), -- the first time
  tries integer not null default 1, -- how often this chat sent the form
  check (phone is not null or email is not null)
);
create unique index leads_conversation on public.leads (conversation_id) where conversation_id is not null;
create index leads_bot_created on public.leads (bot_id, created_at desc);

alter table public.leads enable row level security;
revoke all on public.leads from anon, authenticated;
create policy leads_select on public.leads for select to authenticated
  using (account_id = (select public.my_account_id()) and bot_id in (select b.id from public.bots b));
create policy leads_delete on public.leads for delete to authenticated
  using (account_id = (select public.my_account_id()));
grant select, delete on public.leads to authenticated;

-- How the functions below stay correct when several run at once: like in knowledge.sql, each one locks the
-- account first, then the chat, and only then reads what it decides on. Each call is short: no lock is held
-- while the AI writes. So two chats of one account take turns, and a chat or an account that is deleted
-- meanwhile is simply not there any more.

-- What the visitor sees under an answer: up to 3 sources, the first ones first. Pages that the owner removed are
-- left out: they keep their row, so that learning again doesn't bring them back.
create or replace function public.answer_sources(p_bot_id uuid, p_source_ids uuid[]) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('title', shown.title, 'url', shown.url) order by shown.first), '[]')
  from (
    select coalesce(nullif(s.title, ''), s.faq_question, s.url, '') as title, s.url, min(used.position) as first
    from unnest(p_source_ids) with ordinality as used (id, position)
    join public.sources s on s.id = used.id and s.bot_id = p_bot_id
      and s.status_reason is distinct from 'removed'
    group by s.id
    order by first
    limit 3
  ) shown
$$;
revoke all on function public.answer_sources(uuid, uuid[]) from public, anon, authenticated;

-- A new chat. Or the old one with its last 30 messages, when it is of the same browser and bot, and its last
-- message is less than 24 hours old. `outcome` says how an answer ended: old "I'm not sure" get their buttons again.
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
    'sources', public.answer_sources(p_bot_id, m.source_ids), 'outcome', m.outcome,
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
      -- Also when an old question is sent again: a chat with an answer on its way can't be deleted.
      update public.conversations set last_message_at = now()
      where id = p_conversation_id and last_message_at < now();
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
-- It also writes the emails about the month's messages. Not for a try-out, which uses none.
create or replace function public.save_answer(
  p_account_id uuid, p_bot_id uuid, p_conversation_id uuid, p_question_id bigint, p_text text, p_outcome text,
  p_source_ids uuid[] default '{}', p_model text default null, p_tokens_in integer default null,
  p_tokens_out integer default null, p_latency_ms integer default null)
returns table (saved boolean, counted boolean, sources jsonb)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare v_counted boolean; v_saved boolean; v_is_preview boolean;
begin
  perform from public.accounts where id = p_account_id for no key update;
  select c.is_preview into v_is_preview from public.conversations c
  where c.id = p_conversation_id and c.bot_id = p_bot_id and c.account_id = p_account_id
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
  if not v_is_preview then
    perform public.write_usage_alerts(p_account_id);
  end if;

  return query select v_saved, m.counted, public.answer_sources(p_bot_id, m.source_ids)
  from public.messages m where m.question_id = p_question_id;
end $$;
revoke all on function public.save_answer(uuid, uuid, uuid, bigint, text, text, uuid[], text, integer, integer, integer)
  from public, anon, authenticated;

-- Saves the form of a chat, with the sentence the visitor agreed to. Sent again, it takes the place of the first.
-- NOT_FOUND: no such chat of this bot and account, it was deleted, or it is a try-out. BOT_NOT_FOUND: paused.
-- TOO_SOON: 5 times in this chat, or 100 new ones for this bot in 24 hours, so that nobody can fill an owner's list.
-- A new one also writes the email "You have a new enquiry", on plans that have emails: at most 5 a day in India for
-- each bot. The account is locked here, so two at the same moment take turns. The caller puts it in the queue.
create or replace function public.save_lead(
  p_account_id uuid, p_bot_id uuid, p_conversation_id uuid, p_name text, p_phone text, p_email text,
  p_consent_text text)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_tries integer;
begin
  perform public.lock_account(p_account_id, p_bot_id);
  perform from public.conversations c
  where c.id = p_conversation_id and c.bot_id = p_bot_id and c.account_id = p_account_id and not c.is_preview
  for no key update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if not exists (
    select from public.bots b
    join public.accounts a on a.id = b.account_id
    join public.plans p on p.id = a.plan_id
    where b.id = p_bot_id and b.status <> 'paused' and p.is_active
  ) then
    raise exception 'BOT_NOT_FOUND';
  end if;

  -- Locked too: the owner can delete it at this moment, and then it is a new one.
  select l.tries into v_tries from public.leads l
  where l.conversation_id = p_conversation_id and l.bot_id = p_bot_id and l.account_id = p_account_id
  for update;
  if found then
    if v_tries >= 5 then
      raise exception 'TOO_SOON';
    end if;
    update public.leads
    set name = p_name, phone = p_phone, email = p_email, consent_text = p_consent_text, consent_at = now(),
      tries = tries + 1
    where conversation_id = p_conversation_id;
  else
    if (select count(*) from public.leads l
        where l.bot_id = p_bot_id and l.account_id = p_account_id
          and l.created_at > now() - interval '24 hours') >= 100 then
      raise exception 'TOO_SOON';
    end if;
    insert into public.leads (account_id, bot_id, conversation_id, name, phone, email, consent_text)
    values (p_account_id, p_bot_id, p_conversation_id, p_name, p_phone, p_email, p_consent_text);

    insert into public.alerts (account_id, bot_id, kind, dedupe_key)
    select a.id, p_bot_id, 'new_enquiry', k.dedupe_key
    from public.accounts a
    join public.plans p on p.id = a.plan_id
    cross join generate_series(1, 5) n
    cross join lateral (select concat_ws(':', 'new_enquiry', p_bot_id,
      to_char(now() at time zone 'Asia/Kolkata', 'YYYY-MM-DD'), n) as dedupe_key) k
    where a.id = p_account_id and p.has_alerts and a.alert_settings -> 'lead' is distinct from 'false'
      and not exists (select from public.alerts old where old.dedupe_key = k.dedupe_key)
    order by n limit 1;
  end if;
  update public.conversations set last_message_at = now() where id = p_conversation_id; -- so Chats shows it at once
end $$;
revoke all on function public.save_lead(uuid, uuid, uuid, text, text, text, text) from public, anon, authenticated;

-- The chats of one bot for its owner, the newest first: 30, and one more when there are older ones. p_before and
-- p_before_id are the last chat the owner has, so a new chat never moves the pages. Leaves out try-outs, and chats
-- where nobody asked anything or left their details.
-- p_filter: all, lead (with an enquiry), unanswered (the bot didn't know).
-- p_search: messages with all these words, or their beginnings. Only signs: nothing is found.
--
-- A browser may call this one. It goes around row-level security, because Postgres can't use the index of the
-- search under it: @@ isn't "leakproof". So it finds the account of the signed-in owner itself, and every read
-- below asks for the bot AND that account.
create or replace function public.list_chats(
  p_bot_id uuid, p_filter text default 'all', p_search text default '',
  p_before timestamptz default null, p_before_id uuid default null)
returns table (id uuid, first_question text, last_message_at timestamptz, unanswered_count integer, has_lead boolean)
language plpgsql stable security definer set search_path = '' set plan_cache_mode = force_custom_plan as $$
#variable_conflict use_column
declare
  v_account_id uuid := public.my_account_id(); -- from auth.uid(). Null when signed out or deleted
  v_words tsquery; -- null: no search
begin
  if v_account_id is null or not exists (
    select from public.bots b where b.id = p_bot_id and b.account_id = v_account_id and b.deleted_at is null
  ) then
    raise exception 'NOT_FOUND';
  end if;

  if p_search ~ '\S' then
    -- The same function as for the messages, so the words are cut the same way. Quoted, so no word is a command.
    -- The 6 longest: a short beginning is in many messages, and costs the most.
    select string_agg('''' || replace(replace(w.word, '\', '\\'), '''', '''''') || ''':*', ' & ')::tsquery into v_words
    from (
      select typed.word from unnest(tsvector_to_array(public.chat_words(left(p_search, 100)))) as typed (word)
      order by char_length(typed.word) desc, typed.word limit 6
    ) w;
    if v_words is null then
      return;
    end if;
  end if;

  return query
  -- Found first and on its own. Otherwise Postgres may go through all chats and read every message of each.
  with hits as materialized (
    select distinct m.conversation_id from public.messages m
    where m.bot_id = p_bot_id and m.account_id = v_account_id and public.chat_words(m.content) @@ v_words
  ),
  page as materialized (
    select c.id, c.last_message_at, c.unanswered_count from public.conversations c
    where c.bot_id = p_bot_id and c.account_id = v_account_id and not c.is_preview
      and (p_before is null or (c.last_message_at, c.id) < (p_before, p_before_id))
      and (v_words is null or c.id in (select hits.conversation_id from hits))
      and (c.visitor_message_count > 0 or exists (
        select from public.leads l
        where l.conversation_id = c.id and l.bot_id = p_bot_id and l.account_id = v_account_id))
      and case p_filter
        when 'all' then true
        when 'unanswered' then c.unanswered_count > 0
        when 'lead' then exists (
          select from public.leads l
          where l.conversation_id = c.id and l.bot_id = p_bot_id and l.account_id = v_account_id)
        else false
      end
    order by c.last_message_at desc, c.id desc
    limit 31
  )
  select page.id,
    (select left(m.content, 200) from public.messages m
     where m.conversation_id = page.id and m.bot_id = p_bot_id and m.account_id = v_account_id and m.role = 'visitor'
     order by m.id limit 1),
    page.last_message_at, page.unanswered_count,
    exists (
      select from public.leads l
      where l.conversation_id = page.id and l.bot_id = p_bot_id and l.account_id = v_account_id)
  from page
  order by page.last_message_at desc, page.id desc;
end $$;
revoke all on function public.list_chats(uuid, text, text, timestamptz, uuid) from public, anon, authenticated;
grant execute on function public.list_chats(uuid, text, text, timestamptz, uuid) to authenticated;

-- Each night: deletes some old chats with their messages, and says how many. A chat is old when it was started and
-- last used before the days of its account's plan, or after 2 days when nobody asked anything or left their details.
-- An account whose plan can't be read loses nothing, and one whose plan just changed only the empty ones: its owner is
-- told first, and then has 30 days (chats_kept_until). A chat that is in use now is left for the next night, and two at
-- the same moment take different chats. A visitor who writes in such an old chat just then waits until this step is
-- done, and hears that the chat is gone. That is why the steps are small. Enquiries stay.
create or replace function public.purge_expired_history(p_limit integer default 200) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  with old as materialized (
    select c.id from public.conversations c
    join public.accounts a on a.id = c.account_id
    join public.plans p on p.id = a.plan_id
    where p.history_days > 0 and (
      (c.started_at < now() - make_interval(days => p.history_days)
        and c.last_message_at < now() - make_interval(days => p.history_days)
        and (a.chats_kept_until is null or a.chats_kept_until <= now()))
      or (c.visitor_message_count = 0
        and c.started_at < now() - interval '2 days' and c.last_message_at < now() - interval '2 days'
        and not exists (select from public.leads l where l.conversation_id = c.id)))
    limit p_limit
    for update of c skip locked
  )
  delete from public.conversations c using old where c.id = old.id;
  get diagnostics v_count = row_count;
  return v_count;
end $$;
revoke all on function public.purge_expired_history(integer) from public, anon, authenticated;
