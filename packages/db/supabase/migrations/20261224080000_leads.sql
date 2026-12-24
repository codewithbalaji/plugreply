-- Phase 4: enquiries, the search in chats, deleting a chat, and the clean-up at night.

-- Only chats that were quiet for 24 hours. The day's limit counts the AI answers of the last 24 hours, and every one
-- of them, also one that is still being written, moves last_message_at. So deleting never gives an answer back.
create policy conversations_delete on public.conversations for delete to authenticated
  using (account_id = (select public.my_account_id()) and last_message_at < now() - interval '24 hours');
grant delete on public.conversations to authenticated;

-- The words of a message, for the search in Chats. Signs become spaces, so priya@shop.in is three words and 8-10 is
-- two, the same in a message and in what the owner types. The two hidden joiners go: phones write some Hindi words
-- with them and some without.
create or replace function public.chat_words(p_text text) returns tsvector
language sql immutable parallel safe set search_path = '' as $$
  select to_tsvector('pg_catalog.simple'::regconfig,
    translate(normalize(p_text, nfc), '.,:;/\@-_+&=%#?!*''"()[]{}<>|~^' || chr(8204) || chr(8205), repeat(' ', 30)))
$$;
revoke all on function public.chat_words(text) from public, anon, authenticated;
create index messages_words on public.messages using gin (public.chat_words(content));

-- What a visitor left in the form: one row per chat. It outlives its chat, and stays until the owner deletes it.
create table public.leads (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts (id) on delete cascade,
  bot_id uuid not null references public.bots (id) on delete cascade,
  conversation_id uuid references public.conversations (id) on delete set null, -- null: the chat is deleted
  name text check (char_length(name) <= 80),
  phone text check (phone ~ '^\+91[6-9][0-9]{9}$'),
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
  using (account_id = (select public.my_account_id()));
create policy leads_delete on public.leads for delete to authenticated
  using (account_id = (select public.my_account_id()));
grant select, delete on public.leads to authenticated;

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

-- Saves the form of a chat, with the sentence the visitor agreed to. Sent again, it takes the place of the first.
-- NOT_FOUND: no such chat of this bot and account, it was deleted, or it is a try-out. BOT_NOT_FOUND: paused.
-- TOO_SOON: 5 times in this chat, or 100 new ones for this bot in 24 hours, so that nobody can fill an owner's list.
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
    select from public.bots b where b.id = p_bot_id and b.account_id = v_account_id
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
-- An account whose plan can't be read loses nothing. A chat that is in use now is left for the next night, and two at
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
        and c.last_message_at < now() - make_interval(days => p.history_days))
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

-- For the clean-up at night: files of any account that can't arrive again. They were deleted when they went on the
-- list. This is the last time, for one that came later or couldn't be deleted then.
create or replace function public.list_expired_files(p_limit integer default 100) returns setof text
language sql stable security definer set search_path = '' as $$
  select file_key from public.removed_files
  where created_at < now() - interval '3 hours' order by created_at, file_key limit p_limit
$$;
revoke all on function public.list_expired_files(integer) from public, anon, authenticated;

-- Call it when these files are really gone.
create or replace function public.forget_expired_files(p_file_keys text[]) returns void
language sql security definer set search_path = '' as $$
  delete from public.removed_files
  where file_key = any (p_file_keys) and created_at < now() - interval '3 hours'
$$;
revoke all on function public.forget_expired_files(text[]) from public, anon, authenticated;
