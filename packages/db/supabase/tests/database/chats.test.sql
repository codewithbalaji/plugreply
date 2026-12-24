-- Visitors' chats: whose they are, resends, the month's messages and the day's AI answers. All of this runs in one
-- transaction, so two at the same moment are played one after the other. The locks make them take turns.
begin;
select plan(115);

-- Runs one statement and gives its first value, or the error.
create function pg_temp.try(statement text) returns text language plpgsql as $$
declare result text;
begin
  execute statement into result;
  return result;
exception when others then
  return case sqlstate when 'P0001' then sqlerrm else sqlstate end;
end $$;
-- Runs one statement as an owner (or signed out, for null) and says how many rows it touched, or the error.
create function pg_temp.run(owner uuid, statement text) returns text language plpgsql as $$
declare touched integer;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', owner)::text, true);
  perform set_config('role', case when owner is null then 'anon' else 'authenticated' end, true);
  execute statement;
  get diagnostics touched = row_count;
  perform set_config('role', 'none', true);
  return touched || ' rows';
exception when others then
  return case sqlstate when 'P0001' then sqlerrm when '42501' then 'refused' else sqlstate end;
end $$;
-- A visitor asks: the state, or the error. The same key is the same question, sent again.
create function pg_temp.ask(chat uuid, key text) returns text language plpgsql as $$
declare result text;
begin
  select b.state into result from public.conversations c,
    public.begin_message(c.account_id, c.bot_id, c.id, md5(key)::uuid, 'Question ' || key) b
  where c.id = chat;
  return result;
exception when raise_exception then
  return sqlerrm;
end $$;
create function pg_temp.question(chat uuid, key text) returns bigint language sql as $$
  select id from public.messages where conversation_id = chat and client_message_id = md5(key)::uuid
$$;
-- "t 1 100": allowed, used, limit
create function pg_temp.use(chat uuid, key text) returns text language plpgsql as $$
begin
  return (select concat_ws(' ', u.allowed, u.used, u.msg_limit)
    from public.use_message((select account_id from public.conversations where id = chat), pg_temp.question(chat, key)) u);
end $$;
create function pg_temp.release(chat uuid, key text) returns integer language plpgsql as $$
declare account uuid := (select account_id from public.conversations where id = chat);
begin
  perform public.release_message(account, pg_temp.question(chat, key));
  return (select used from public.peek_usage(account));
end $$;
-- "t f": saved, counted
create function pg_temp.answer(chat uuid, key text, outcome text, model text) returns text language plpgsql as $$
begin
  return (select concat_ws(' ', s.saved, s.counted) from public.conversations c,
    public.save_answer(c.account_id, c.bot_id, c.id, pg_temp.question(chat, key), 'Answer ' || key, outcome, '{}', model) s
    where c.id = chat);
end $$;
create function pg_temp.chat(account uuid, bot uuid, visitor text, preview boolean default false) returns uuid language sql as $$
  select conversation_id from public.start_conversation(account, bot, visitor, 'https://a.example/', preview)
$$;

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'a@example.com'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'b@example.com');
\set A '\'aaaaaaaa-0000-0000-0000-000000000000\'::uuid'
insert into public.bots (account_id, name, store_name, website_url, allowed_domains, rules)
select a.id, w.name, w.store, 'https://' || w.host, array[w.host], '{"tone": "formal"}'
from public.accounts a join (values
  ('aaaaaaaa-0000-0000-0000-000000000000'::uuid, 'Asha', 'Kaveri Crafts', 'a.example'),
  ('bbbbbbbb-0000-0000-0000-000000000000'::uuid, 'Bina', 'Bina Salon', 'b.example')
) w (owner, name, store, host) on w.owner = a.owner_user_id;
select account_id as a, id as bot_a, public_key as key_a from public.bots where website_url = 'https://a.example' \gset
select account_id as b, id as bot_b, public_key as key_b from public.bots where website_url = 'https://b.example' \gset

-- The plans
select is((select string_agg(id || ':' || max_ai_a_day, ' ' order by price_inr_paise) from public.plans), 'free:50 starter:150 growth:300', 'each plan has its AI answers for 24 hours');

-- Finding the bot
select is((select concat_ws(' ', bot_id = :'bot_a', account_id = :'a', name, store_name, allowed_domains, rules, languages, status, show_powered_by) from public.resolve_bot(:'key_a')),
  't t Asha Kaveri Crafts {a.example} {"tone": "formal"} {en} learning t', 'the key in the website''s code finds the bot');
update public.accounts set plan_id = 'growth' where id = :'a';
select is((select concat_ws(' ', languages, show_powered_by) from public.resolve_bot(:'key_a')), '{en,hi,ta} f', 'a bigger plan brings its languages');
update public.accounts set plan_id = 'free' where id = :'a';
update public.bots set status = 'paused' where id = :'bot_a';
select is((select count(*)::int from public.resolve_bot(:'key_a')), 0, 'a paused bot isn''t found');
update public.bots set status = 'ready' where id = :'bot_a';
update public.accounts set deleted_at = now() where id = :'b';
select is((select count(*)::int from public.resolve_bot(:'key_b')), 0, 'or a deleted account''s');
update public.accounts set deleted_at = null where id = :'b';
select is((select count(*)::int from public.resolve_bot('pk_none')), 0, 'or an unknown key');
insert into public.plans select 'old', 'Old', 0, 100, 1, 50, 2, 50, 14, '{en}', true, 'none', false, false, false;
update public.accounts set plan_id = 'old' where id = :'a';
select is((select count(*)::int from public.resolve_bot(:'key_a')), 0, 'or a bot whose plan has ended');
update public.accounts set plan_id = 'free' where id = :'a';

-- Seen on the website
select public.mark_bot_seen(:'bot_a');
select is((select first_seen_at = now() and last_seen_at = now() from public.bots where id = :'bot_a'), true, 'the first time is noted');
update public.bots set first_seen_at = now() - interval '1 day', last_seen_at = now() - interval '9 minutes' where id = :'bot_a';
select public.mark_bot_seen(:'bot_a');
select is((select last_seen_at from public.bots where id = :'bot_a'), now() - interval '9 minutes', 'within 10 minutes nothing is written');
update public.bots set last_seen_at = now() - interval '11 minutes' where id = :'bot_a';
select public.mark_bot_seen(:'bot_a');
select is((select concat_ws(' ', first_seen_at = now() - interval '1 day', last_seen_at = now()) from public.bots where id = :'bot_a'), 't t', 'later the last time moves, and the first one stays');

-- The month
update public.accounts set period_anchor = now() - interval '240 hours' where id = :'a';
select is(public.current_period_start(:'a'), (now() at time zone 'utc')::date - 10, 'the month starts on the day of the account');
update public.accounts set period_anchor = now() - interval '960 hours' where id = :'a';
select is((select start > today - 40 and start <= today from (select public.current_period_start(:'a') as start, (now() at time zone 'utc')::date as today) d), true, 'and after a month a new one starts');
update public.accounts set period_anchor = '2026-01-31 12:00+00' where id = :'a';
select is((select start <= today and start > today - 32 and extract(day from start + 1) = 1 from (select public.current_period_start(:'a') as start, (now() at time zone 'utc')::date as today) d), true, 'an account that began on the 31st starts on the last day of every month');
update public.accounts set period_anchor = now() where id = :'a';
insert into public.usage (account_id, period_start, messages_used) values (:'a', (now() at time zone 'utc')::date - 31, 100);
select is((select used from public.peek_usage(:'a')), 0, 'a new month starts from zero, also after a full one');

-- Two stores
select pg_temp.chat(:'a', :'bot_a', 'v1') as chat, pg_temp.chat(:'b', :'bot_b', 'v1') as chat_b \gset
select is(pg_temp.ask(:'chat', 'mine') || ' ' || pg_temp.ask(:'chat_b', 'theirs'), 'new new', 'a visitor of each store asks');
select is(pg_temp.use(:'chat', 'mine') || ', ' || pg_temp.use(:'chat_b', 'theirs'), 't 1 100, t 1 100', 'and each uses a message');
select is((select messages_used from public.usage where account_id = :'a' and period_start <> public.current_period_start(:'a')), 100, 'the old month stays as it was');
delete from public.usage where account_id = :'a' and period_start <> public.current_period_start(:'a');
select is(pg_temp.run(:A, 'select * from public.conversations'), '1 rows', 'Store A reads its own chat');
select is(pg_temp.run(:A, 'select * from public.messages'), '1 rows', 'its own messages');
select is(pg_temp.run(:A, 'select * from public.usage'), '1 rows', 'and its own month');
select is(pg_temp.run(:A, format('select * from public.conversations where account_id = %L', :'b')), '0 rows', 'not Store B''s chats');
select is(pg_temp.run(:A, format('select * from public.messages where account_id = %L', :'b')), '0 rows', 'or messages');
select is(pg_temp.run(:A, format('select * from public.usage where account_id = %L', :'b')), '0 rows', 'or month');
select is(pg_temp.run(null, 'select * from public.conversations'), 'refused', 'signed-out visitors can''t read chats');
select is(pg_temp.run(null, 'select * from public.messages'), 'refused', 'or messages');
select is(pg_temp.run(null, 'select * from public.usage'), 'refused', 'or months');
select is(pg_temp.run(:A, format($$insert into public.conversations (account_id, bot_id, visitor_id) values (%L, %L, 'x')$$, :'a', :'bot_a')), 'refused', 'nobody adds a chat from a browser');
select is(pg_temp.run(:A, format($$insert into public.messages (account_id, bot_id, conversation_id, role, content) values (%L, %L, %L, 'bot', 'x')$$, :'a', :'bot_a', :'chat')), 'refused', 'or a message');
select is(pg_temp.run(:A, format('insert into public.usage (account_id, period_start) values (%L, now())', :'a')), 'refused', 'or a month');
select is(pg_temp.run(:A, 'update public.usage set messages_used = 0'), 'refused', 'or gives messages back');
select is(pg_temp.run(:A, $$update public.messages set content = 'x'$$), 'refused', 'or changes a message');
select is(pg_temp.run(:A, 'delete from public.usage'), 'refused', 'or removes the month');
select is(pg_temp.run(:A, format('select public.use_message(%L)', :'b')), 'refused', 'or calls the functions');

-- Starting a chat
select conversation_id as chat, history from public.start_conversation(:'a', :'bot_a', 'v1', 'https://a.example/shipping?email=x@y.in#top') \gset
select is((select page_url || ' ' || :'history' from public.conversations where id = :'chat'), 'https://a.example/shipping []', 'the page is kept without what comes after ?');
select is(pg_temp.try(format('update public.conversations set page_url = %L where id = %L', 'https://a.example/?q=1', :'chat')), '23514', 'and the table refuses it too');
select is((select conversation_id::text from public.start_conversation(:'a', :'bot_a', 'v1', null, false, :'chat')), :'chat', 'the same browser goes on with its chat');
select isnt((select conversation_id::text from public.start_conversation(:'a', :'bot_a', 'v2', null, false, :'chat')), :'chat', 'another browser doesn''t');
select isnt((select conversation_id::text from public.start_conversation(:'b', :'bot_b', 'v1', null, false, :'chat')), :'chat', 'or the same one at another bot');
select isnt((select conversation_id::text from public.start_conversation(:'a', :'bot_a', 'v1', null, true, :'chat')), :'chat', 'or a try-out');
select isnt((select conversation_id::text from public.start_conversation(:'a', :'bot_a', 'v1', null)), :'chat', 'without the chat''s id a new one starts');
update public.conversations set last_message_at = now() - interval '24 hours' where id = :'chat';
select isnt((select conversation_id::text from public.start_conversation(:'a', :'bot_a', 'v1', null, false, :'chat')), :'chat', 'and after 24 hours too');
update public.conversations set last_message_at = now() where id = :'chat';
select is(pg_temp.try(format('select public.start_conversation(%L, %L, %L, null)', :'a', :'bot_b', 'v1')), 'NOT_FOUND', 'an account can''t start a chat with another account''s bot');

-- A question, and the same one again
update public.usage set messages_used = 0 where account_id = :'a';
select state, question_id as question, concat_ws(' ', name, store_name, rules, languages, recent, used, msg_limit) as about
from public.begin_message(:'a', :'bot_a', :'chat', md5('1')::uuid, 'Do you deliver?') \gset
select is(:'state' || ' ' || :'about', 'new Asha Kaveri Crafts {"tone": "formal"} {en} [] 0 100', 'a new question comes back with all that its answer needs');
select is(pg_temp.ask(:'chat', '1'), 'writing', 'sent again at once: please wait');
select is((select visitor_message_count || ' ' || (select count(*) from public.messages where conversation_id = :'chat') from public.conversations where id = :'chat'), '1 1', 'and it is saved once');
update public.messages set answering_since = now() - interval '59 seconds' where id = :'question';
select is(pg_temp.ask(:'chat', '1'), 'writing', 'a slow answer is still waited for');
update public.messages set answering_since = now() - interval '61 seconds' where id = :'question';
select is(pg_temp.ask(:'chat', '1'), 'new', 'after 60 seconds the resend takes over');
select is(pg_temp.ask(:'chat', '1'), 'writing', 'only one of them');
select is(pg_temp.use(:'chat', '1'), 't 1 100', 'the question uses a message');
select is(pg_temp.use(:'chat', '1'), 't 1 100', 'once, also when the first try had used it');
select public.release_message(:'b', :'question');
select is((select a.used || ' ' || b.used from public.peek_usage(:'a') a, public.peek_usage(:'b') b), '1 1', 'another account can''t give it back');

-- Its answer
insert into public.sources (account_id, bot_id, type, url, title, faq_question) values
  (:'a', :'bot_a', 'page', 'https://a.example/shipping', 'Shipping', null),
  (:'a', :'bot_a', 'faq', null, null, 'Do you deliver?'),
  (:'a', :'bot_a', 'page', 'https://a.example/', null, null),
  (:'a', :'bot_a', 'page', 'https://a.example/fourth', 'Fourth', null),
  (:'b', :'bot_b', 'page', 'https://b.example/', 'Theirs', null);
select array_agg(s.id order by u.n) as sources from unnest(array['Theirs', 'Shipping', 'Do you deliver?', 'Shipping', 'https://a.example/', 'Fourth']) with ordinality u (label, n)
join public.sources s on coalesce(s.title, s.faq_question, s.url) = u.label and s.bot_id in (:'bot_a', :'bot_b') \gset
select saved, counted, sources as shown from public.save_answer(:'a', :'bot_a', :'chat', :'question', 'Yes, everywhere.', 'answered', :'sources', 'test-ai', 900, 40, 1200) \gset
select is(concat_ws(' ', :'saved', :'counted'), 't t', 'the answer is saved, and counted');
select is(:'shown'::jsonb, '[{"title": "Shipping", "url": "https://a.example/shipping"}, {"title": "Do you deliver?", "url": null}, {"title": "https://a.example/", "url": "https://a.example/"}]'::jsonb, 'with up to 3 sources, each once, never another bot''s');
select is((select concat_ws(' ', outcome, model, tokens_in, tokens_out, latency_ms) from public.messages where question_id = :'question'), 'answered test-ai 900 40 1200', 'and what the AI needed');
select is(pg_temp.answer(:'chat', '1', 'not_found', null), 'f t', 'a second answer to it isn''t saved');
select is((select string_agg(content || ' ' || outcome, ', ') from public.messages where question_id = :'question'), 'Yes, everywhere. answered', 'and changes nothing');
select is((select unanswered_count from public.conversations where id = :'chat'), 0, 'also not in the chat');
select is(pg_temp.release(:'chat', '1'), 1, 'a message with a saved answer isn''t given back');
select state, answer from public.begin_message(:'a', :'bot_a', :'chat', md5('1')::uuid, 'Do you deliver?') \gset
select is(:'state' || ' ' || (:'answer'::jsonb - 'sources')::text, 'saved {"text": "Yes, everywhere.", "counted": true, "outcome": "answered"}', 'sent again later, it finds that answer');
select is(:'answer'::jsonb -> 'sources', :'shown'::jsonb, 'with the same sources');
select is((select used from public.peek_usage(:'a')), 1, 'and the month still has one');

-- A question that ends without an answer
select is((select recent from public.begin_message(:'a', :'bot_a', :'chat', md5('2')::uuid, 'And abroad?')), '[{"role": "visitor", "text": "Do you deliver?"}, {"role": "bot", "text": "Yes, everywhere."}]'::jsonb, 'the next question comes with the talk before it');
select is(pg_temp.use(:'chat', '2'), 't 2 100', 'it uses a message');
select is(pg_temp.release(:'chat', '2'), 1, 'which is given back when the AI doesn''t know');
select is(pg_temp.release(:'chat', '2'), 1, 'once');
select is(pg_temp.answer(:'chat', '2', 'not_found', 'test-ai'), 't f', 'and its answer isn''t counted');
select is((select unanswered_count from public.conversations where id = :'chat'), 1, 'the chat knows how many the bot didn''t know');

-- A first try that used a message and died, or was only slow
select pg_temp.chat(:'a', :'bot_a', 'v4') as slow \gset
select pg_temp.ask(:'slow', '1'), pg_temp.use(:'slow', '1');
update public.messages set answering_since = now() - interval '61 seconds' where id = pg_temp.question(:'slow', '1');
select pg_temp.ask(:'slow', '1');
select is(pg_temp.answer(:'slow', '1', 'ai_unavailable', 'test-ai'), 't f', 'it died, and the resend has no answer: not counted');
select is((select used from public.peek_usage(:'a')), 1, 'and the message is given back');
select pg_temp.ask(:'slow', '2');
update public.messages set answering_since = now() - interval '61 seconds' where id = pg_temp.question(:'slow', '2');
select pg_temp.ask(:'slow', '2');
select is(pg_temp.answer(:'slow', '2', 'not_found', 'test-ai'), 't f', 'it was slow, and ends while the resend is still searching');
select is(pg_temp.use(:'slow', '2'), 't 1 100', 'the resend then uses no message');
select is(pg_temp.answer(:'slow', '2', 'answered', 'test-ai'), 'f f', 'and changes nothing');
update public.usage set messages_used = 0 where account_id = :'a';
select public.release_message(:'a');
select is((select used from public.peek_usage(:'a')), 0, 'the month never goes below zero');

-- An old chat comes back
select is((select string_agg(concat_ws(' ', item ->> 'role', item ->> 'text'), ', ' order by n) from public.start_conversation(:'a', :'bot_a', 'v1', null, false, :'chat'), jsonb_array_elements(history) with ordinality h (item, n)),
  'visitor Do you deliver?, bot Yes, everywhere., visitor And abroad?, bot Answer 2', 'a chat that goes on brings its messages');
select matches((select history -> 1 ->> 'createdAt' from public.start_conversation(:'a', :'bot_a', 'v1', null, false, :'chat')), '^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$', 'with their times in UTC');
select is((select string_agg(coalesce(item ->> 'outcome', '-'), ' ' order by n) from public.start_conversation(:'a', :'bot_a', 'v1', null, false, :'chat'), jsonb_array_elements(history) with ordinality h (item, n)),
  '- answered - not_found', 'and how each answer ended');
update public.sources set status = 'skipped', status_reason = 'removed' where bot_id = :'bot_a' and title = 'Shipping';
select is((select string_agg(source ->> 'title', ', ' order by n) from public.start_conversation(:'a', :'bot_a', 'v1', null, false, :'chat'), jsonb_array_elements(history -> 1 -> 'sources') with ordinality s (source, n)), 'Do you deliver?, https://a.example/, Fourth', 'a page that the owner removed is no source any more');
select pg_temp.chat(:'a', :'bot_a', 'v3') as long_chat \gset
insert into public.messages (account_id, bot_id, conversation_id, role, content)
select :'a', :'bot_a', :'long_chat', case when n % 2 = 1 then 'visitor' else 'bot' end, 'm' || n from generate_series(1, 40) n order by n;
select is((select concat_ws(' ', jsonb_array_length(history), history -> 0 ->> 'text', history -> -1 ->> 'text') from public.start_conversation(:'a', :'bot_a', 'v3', null, false, :'long_chat')), '30 m11 m40', 'of a long chat the last 30');
select is((select concat_ws(' ', jsonb_array_length(recent), recent -> 0 ->> 'text', recent -> -1 ->> 'text') from public.begin_message(:'a', :'bot_a', :'long_chat', md5('1')::uuid, 'Next')), '6 m35 m40', 'and the AI gets the last 6');

-- 30 questions in one chat
update public.conversations set visitor_message_count = 29 where id = :'long_chat';
select is(pg_temp.ask(:'long_chat', '30'), 'new', 'the 30th question passes');
select is(pg_temp.ask(:'long_chat', '31'), 'CHAT_TOO_LONG', 'the 31st doesn''t');
select is(pg_temp.question(:'long_chat', '31'), null, 'and isn''t saved');
select is(pg_temp.ask(:'long_chat', '30'), 'writing', 'the 30th can still be sent again');

-- The month's last message
update public.usage set messages_used = 99 where account_id = :'a';
select is(pg_temp.ask(:'chat', '3') || ' ' || pg_temp.ask(:'chat', '4'), 'new new', 'two ask at the same moment, with one message left');
select is(pg_temp.use(:'chat', '3') || ', ' || pg_temp.use(:'chat', '4'), 't 100 100, f 100 100', 'the 100th passes and the 101st doesn''t');
select is(pg_temp.ask(:'chat', '5'), 'month_limit', 'the next question stops before the search');
select is(pg_temp.answer(:'chat', '5', 'limit_reached', null), 't f', 'and is saved with the contact buttons'' words');
update public.messages set answering_since = now() - interval '61 seconds' where id = pg_temp.question(:'chat', '3');
select is(pg_temp.ask(:'chat', '3') || ' ' || pg_temp.use(:'chat', '3'), 'new t 100 100', 'a question that used the last message may still be answered');
select pg_temp.chat(:'a', :'bot_a', 'owner', true) as preview \gset
select is(pg_temp.ask(:'preview', '1'), 'new', 'a try-out doesn''t need the month');
select is(pg_temp.answer(:'preview', '1', 'answered', 'test-ai') || ' ' || (select used from public.peek_usage(:'a')), 't f 100', 'and isn''t counted for it');

-- Ids that don't belong together
select is(pg_temp.try(format('select public.begin_message(%L, %L, %L, %L, %L)', :'b', :'bot_b', :'chat', md5('x'), 'Hi')), 'NOT_FOUND', 'a chat of another account is refused');
select is(pg_temp.try(format('select public.begin_message(%L, %L, %L, %L, %L)', :'a', :'bot_b', :'chat', md5('x'), 'Hi')), 'NOT_FOUND', 'and a bot of another account');
select is((select count(*)::int from public.save_answer(:'b', :'bot_b', :'chat', pg_temp.question(:'chat', '4'), 'x', 'answered')), 0, 'an answer isn''t saved in another account''s chat');
select is((select count(*)::int from public.save_answer(:'a', :'bot_a', :'long_chat', pg_temp.question(:'chat', '4'), 'x', 'answered')), 0, 'or for a question of another chat');
select is((select concat_ws(' ', allowed, used) from public.use_message(:'b', pg_temp.question(:'chat', '4'))), 'f 0', 'and another account''s question uses nothing');

-- Two bots of one account
update public.accounts set plan_id = 'growth' where id = :'a';
insert into public.bots (account_id, name, store_name, website_url) values (:'a', 'Asha Two', 'Kaveri Two', 'https://a2.example') returning id as bot_two \gset
insert into public.sources (account_id, bot_id, type, url, title) values (:'a', :'bot_two', 'page', 'https://a2.example/', 'Second') returning id as second \gset
update public.accounts set plan_id = 'free' where id = :'a';
select isnt((select conversation_id::text from public.start_conversation(:'a', :'bot_two', 'v1', null, false, :'chat')), :'chat', 'a chat doesn''t go on at the account''s other bot');
select is(pg_temp.try(format('select public.begin_message(%L, %L, %L, %L, %L)', :'a', :'bot_two', :'chat', md5('x'), 'Hi')), 'NOT_FOUND', 'or take its questions');
select is((select count(*)::int from public.save_answer(:'a', :'bot_two', :'chat', pg_temp.question(:'chat', '4'), 'x', 'answered')), 0, 'or its answers');
select is(public.answer_sources(:'bot_a', array[:'second']::uuid[]), '[]'::jsonb, 'or show its sources');

-- Paused or deleted in the middle
update public.accounts set plan_id = 'old' where id = :'a';
select is(pg_temp.ask(:'chat', '6'), 'BOT_NOT_FOUND', 'a plan that has ended takes no question');
update public.accounts set plan_id = 'free' where id = :'a';
update public.bots set status = 'paused' where id = :'bot_a';
select is(pg_temp.ask(:'chat', '6'), 'BOT_NOT_FOUND', 'a paused bot takes no question');
select is(pg_temp.answer(:'chat', '4', 'answered', 'test-ai'), 't f', 'but what was being written is saved');
delete from public.conversations where id = :'chat';
select is((select count(*)::int from public.save_answer(:'a', :'bot_a', :'chat', :'question', 'x', 'answered')), 0, 'the answer of a deleted chat goes nowhere, without an error');
select is((select allowed from public.use_message(:'a', :'question')), false, 'and uses no message');

-- The day's AI answers, on a plan with 3. Store B has none yet, and one question from above
update public.plans set max_ai_a_day = 3 where id = 'free';
select pg_temp.chat(:'b', :'bot_b', 'v2') as chat_two, pg_temp.chat(:'b', :'bot_b', 'owner', true) as preview \gset
select pg_temp.answer(:'chat_b', 'theirs', 'answered', 'test-ai');
select pg_temp.ask(:'preview', '1');
select pg_temp.answer(:'preview', '1', 'not_found', 'test-ai');
select is(pg_temp.ask(:'chat_b', '2') || ' ' || pg_temp.ask(:'chat_two', '1'), 'new day_limit', 'answers, try-outs, and an answer being written count for the day');
select pg_temp.answer(:'chat_b', '2', 'answered', null);
select is(pg_temp.ask(:'chat_two', '1'), 'new', 'an answer without AI doesn''t');
select pg_temp.answer(:'chat_two', '1', 'answered', 'test-ai');
select is(pg_temp.ask(:'chat_two', '2'), 'day_limit', 'the fourth is refused');
update public.messages set created_at = now() - interval '24 hours' where conversation_id = :'preview';
select is(pg_temp.ask(:'chat_two', '2'), 'new', 'until 24 hours have passed');
select is(pg_temp.use(:'chat_two', '2'), 't 2 100', 'it uses a message, and its try dies');
update public.messages set answering_since = now() - interval '61 seconds' where id = pg_temp.question(:'chat_two', '2');
update public.messages set created_at = now() where conversation_id = :'preview';
select is(pg_temp.ask(:'chat_two', '2'), 'day_limit', 'sent again, the day is full');
select is(pg_temp.answer(:'chat_two', '2', 'ai_unavailable', null), 't f', 'so it isn''t counted for the month');
select is((select used from public.peek_usage(:'b')), 1, 'and the message is given back');

-- A deleted account
update public.accounts set deleted_at = now() where id = :'b';
select is(pg_temp.ask(:'chat_b', '3'), 'NOT_FOUND', 'a deleted account takes no question');
select is((select allowed from public.use_message(:'b')), false, 'and uses no message');
delete from auth.users where id = 'bbbbbbbb-0000-0000-0000-000000000000';
select is((select count(*)::int from public.messages where account_id = :'b'), 0, 'its chats go with it');

select * from finish();
rollback;
