-- The email about a new enquiry, the numbers for the morning email, and reading the chats of the beta. Two enquiries at
-- the same moment are in scripts/at-once.mjs.
begin;
select plan(33);

-- A visitor's question in a chat of its own, and how it ended. No outcome: no answer.
create function pg_temp.ask(bot uuid, question text, how text, ai text, asked timestamptz, preview boolean default false) returns uuid language plpgsql as $$
declare v_chat uuid; v_question bigint;
begin
  insert into public.conversations (account_id, bot_id, visitor_id, is_preview, visitor_message_count, started_at, last_message_at)
  select b.account_id, b.id, 'v', preview, 1, asked, asked from public.bots b where b.id = bot returning id into v_chat;
  insert into public.messages (account_id, bot_id, conversation_id, role, content, created_at)
  select b.account_id, b.id, v_chat, 'visitor', question, asked from public.bots b where b.id = bot returning id into v_question;
  insert into public.messages (account_id, bot_id, conversation_id, question_id, role, content, outcome, model, created_at)
  select b.account_id, b.id, v_chat, v_question, 'bot', 'Reply', how, ai, asked from public.bots b where b.id = bot and how is not null;
  return v_chat;
end $$;
-- A new chat whose visitor sends the form.
create function pg_temp.enquire(bot uuid) returns uuid language plpgsql as $$
declare v_chat uuid := pg_temp.ask(bot, 'Do you deliver?', 'answered', null, now());
begin
  perform public.save_lead(b.account_id, b.id, v_chat, 'Priya', '+919876543210', null, 'I agree') from public.bots b where b.id = bot;
  return v_chat;
end $$;
-- "1 pending, 2 sent": today's emails about enquiries
create function pg_temp.emails(bot uuid) returns text language sql as $$
  select coalesce(string_agg(right(a.dedupe_key, 1) || ' ' || a.status, ', ' order by a.dedupe_key), 'none') from public.alerts a
  where a.bot_id = bot and a.kind = 'new_enquiry' and a.dedupe_key like '%:' || to_char(now() at time zone 'Asia/Kolkata', 'YYYY-MM-DD') || ':%'
$$;
create function pg_temp.email(bot uuid, number integer) returns uuid language sql as $$
  select a.id from public.alerts a
  where a.dedupe_key = concat_ws(':', 'new_enquiry', bot, to_char(now() at time zone 'Asia/Kolkata', 'YYYY-MM-DD'), number)
$$;
-- Emails about enquiries that may go now.
create function pg_temp.waiting(bot uuid) returns integer language sql as $$
  select count(*)::integer from public.alerts a
  where a.bot_id = bot and a.kind = 'new_enquiry' and exists (select from public.waiting_alerts(a.id))
$$;
create function pg_temp.claim(alert uuid) returns text language sql as $$
  select concat_ws(' ', kind, attempts, email, is_last, 'free in ' || wait_seconds) from public.claim_alert(alert)
$$;
create function pg_temp.numbers() returns text language sql as $$
  select concat_ws(' ', chats, answers, not_found, ai_answers, enquiries, failed_pages, failed_emails, database_mb > 0)
  from public.morning_numbers()
$$;
create function pg_temp.read_day(day date) returns text language sql as $$
  select coalesce(string_agg(concat_ws('/', r.business, r.outcome, r.question, r.answer, to_char(r.asked_at, 'HH24:MI')), ', ' order by r.n), 'nothing')
  from public.beta_chats(day) with ordinality r (business, outcome, question, answer, asked_at, chat, n)
$$;

-- The numbers of the morning count everything, so the made-up stores of seed.sql go first. The rollback brings them back.
delete from auth.users;
select is(pg_temp.numbers(), '0 0 0 0 0 0 0 t', 'without a business every number is 0, but the database has a size');

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'a@example.com'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'b@example.com');
select id as a from public.accounts where owner_user_id = 'aaaaaaaa-0000-0000-0000-000000000000' \gset
select id as b from public.accounts where owner_user_id = 'bbbbbbbb-0000-0000-0000-000000000000' \gset
select public.grant_beta(:'a', 'starter', now() + interval '3 months');
insert into public.bots (account_id, name, store_name, website_url)
values (:'a', 'Asha', 'Kaveri Crafts', 'https://a.example') returning id as bot_a \gset
insert into public.bots (account_id, name, store_name, website_url)
values (:'b', 'Bina', 'Bina Salon', 'https://b.example') returning id as bot_b \gset

-- Two businesses, with something old and something that doesn't count next to everything that does
select pg_temp.ask(:'bot_a', 'Do you deliver?', 'answered', 'ai', now()), pg_temp.ask(:'bot_a', 'Open on Sunday?', 'not_found', 'ai', now()),
  pg_temp.ask(:'bot_a', 'A try-out', 'answered', 'ai', now(), true), pg_temp.ask(:'bot_a', 'Long ago', 'answered', 'ai', now() - interval '25 hours'),
  pg_temp.ask(:'bot_b', 'How much?', 'limit_reached', null, now());
insert into public.leads (account_id, bot_id, email, consent_text, created_at) values
  (:'b', :'bot_b', 'v@example.com', 'I agree', now()), (:'b', :'bot_b', 'v@example.com', 'I agree', now() - interval '25 hours');
insert into public.sources (account_id, bot_id, type, url, status, updated_at) values
  (:'a', :'bot_a', 'page', 'https://a.example/1', 'failed', now()), (:'a', :'bot_a', 'page', 'https://a.example/2', 'learned', now()),
  (:'a', :'bot_a', 'page', 'https://a.example/3', 'failed', now() - interval '25 hours');
insert into public.alerts (account_id, bot_id, kind, dedupe_key, status, last_error, try_after, fresh_until) values
  (:'b', :'bot_b', 'bot_live', 'test:refused', 'failed', '422 validation_error', now(), now() + interval '7 days'),
  (:'b', :'bot_b', 'bot_live', 'test:refused long ago', 'failed', '422 validation_error', now() - interval '25 hours', now()),
  (:'b', :'bot_b', 'bot_live', 'test:not needed', 'failed', 'not_needed', now(), '-infinity'),
  (:'b', :'bot_b', 'bot_live', 'test:wrong key', 'pending', '401 validation_error', now() + interval '6 hours', now() + interval '7 days'),
  (:'b', :'bot_b', 'bot_live', 'test:given up long ago', 'pending', '401 validation_error', now(), now() - interval '2 days'),
  (:'b', :'bot_b', 'bot_live', 'test:not tried', 'pending', null, now(), now() + interval '7 days');
select is(pg_temp.numbers(), '3 1 1 3 1 1 2 t', 'with two: chats, answers, not known, by the AI with try-outs, enquiries, pages, emails refused or stuck');
delete from public.alerts where bot_id = :'bot_b';
delete from public.leads where bot_id = :'bot_b';

-- "You have a new enquiry"
select pg_temp.enquire(:'bot_a') as chat \gset
select is(pg_temp.emails(:'bot_a'), '1 pending', 'an enquiry writes one email in the same step');
select is((select concat_ws(' ', account_id = :'a', bot_id = :'bot_a', last_error) || ' ' || dedupe_key from public.alerts where id = pg_temp.email(:'bot_a', 1)),
  't t new_enquiry:' || :'bot_a' || ':' || to_char(now() at time zone 'Asia/Kolkata', 'YYYY-MM-DD') || ':1', 'with ids and the day in India, and nothing about the visitor');
select public.save_lead(:'a', :'bot_a', :'chat', 'Priya', '+919876543211', null, 'I agree');
select is(pg_temp.emails(:'bot_a'), '1 pending', 'the same visitor corrects the number: no second email');
select is((select count(*)::integer from public.alerts_to_queue() q where q = pg_temp.email(:'bot_a', 1)), 1, 'the chat worker gets it for the queue, also while the bot is learning');
select is((select count(*)::integer from public.alerts_to_queue() q where q = pg_temp.email(:'bot_a', 1)), 0, 'once');
select is(pg_temp.claim(pg_temp.email(:'bot_a', 1)), 'new_enquiry 1 a@example.com f', 'the learning worker sends it to the sign-in address');
select is(pg_temp.claim(pg_temp.email(:'bot_a', 1)), 'free in 300', 'a second worker waits');
select public.finish_alert(pg_temp.email(:'bot_a', 1), null, null);
select is(pg_temp.emails(:'bot_a'), '1 sent', 'it is sent');

select pg_temp.enquire(:'bot_a') from generate_series(2, 4);
select is(pg_temp.emails(:'bot_a'), '1 sent, 2 pending, 3 pending, 4 pending', 'the next ones each have an email');
select pg_temp.enquire(:'bot_a');
select is(pg_temp.emails(:'bot_a'), '1 sent, 2 pending, 3 pending, 4 pending, 5 pending', 'so has the fifth of the day');
select pg_temp.enquire(:'bot_a');
select is(pg_temp.emails(:'bot_a'), '1 sent, 2 pending, 3 pending, 4 pending, 5 pending', 'the sixth has none');
select is((select count(*)::integer from public.leads where bot_id = :'bot_a'), 6, 'but it is saved');
select is(pg_temp.claim(pg_temp.email(:'bot_a', 4)), 'new_enquiry 1 a@example.com f', 'the fourth email is like the others');
select is(pg_temp.claim(pg_temp.email(:'bot_a', 5)), 'new_enquiry 1 a@example.com t', 'the fifth knows that it is the last');

-- The 50 emails of a day are for everybody
insert into public.alerts (account_id, bot_id, kind, dedupe_key, status, sent_at)
select :'b', :'bot_b', 'bot_live', 'test:sent ' || n, 'sent', now() from generate_series(1, 50) n;
select is(pg_temp.waiting(:'bot_a'), 0, 'when 50 emails went in 24 hours, these wait too');
delete from public.alerts where bot_id = :'bot_b';
select is(pg_temp.waiting(:'bot_a'), 2, 'and go when there is room');

-- Another day
update public.alerts set dedupe_key = replace(dedupe_key, to_char(now() at time zone 'Asia/Kolkata', 'YYYY-MM-DD'), 'yesterday') where bot_id = :'bot_a';
select pg_temp.enquire(:'bot_a');
select is(pg_temp.emails(:'bot_a'), '1 pending', 'the next day starts again at the first');

-- Who gets none
select pg_temp.enquire(:'bot_b');
select is((select count(*)::integer from public.leads where bot_id = :'bot_b') || ', ' || pg_temp.emails(:'bot_b'), '1, none', 'on Free an enquiry is saved without an email');
update public.accounts set alert_settings = '{"lead": false}' where id = :'a';
select pg_temp.enquire(:'bot_a');
select is(pg_temp.emails(:'bot_a'), '1 pending', 'nor does an owner who doesn''t want them');
update public.accounts set alert_settings = '"nonsense"' where id = :'a';
select pg_temp.enquire(:'bot_a');
select is(pg_temp.emails(:'bot_a'), '1 pending, 2 pending', 'an owner''s own mistake in that setting never costs an enquiry');

-- An email that isn't true any more
select is(pg_temp.waiting(:'bot_a'), 4, 'all of these may go');
update public.alerts set created_at = now() - interval '8 days' where id = pg_temp.email(:'bot_a', 1);
select is(pg_temp.waiting(:'bot_a'), 3, 'one that is a week old doesn''t, whatever starts the week of the bot again');
delete from public.leads where bot_id = :'bot_a';
select is(pg_temp.waiting(:'bot_a'), 0, 'nor any, when the owner has deleted the enquiries');
select throws_ok(format('insert into public.alerts (account_id, kind, dedupe_key) values (%L, %L, %L)', :'a', 'new_enquiry', 'no bot'), '23514', null, 'it always names a bot');

-- Reading the chats of the beta. One visitor asks three things yesterday at noon in India
delete from public.conversations where bot_id in (:'bot_a', :'bot_b');
select (now() at time zone 'Asia/Kolkata')::date as today \gset
select (:'today'::date - 1 + time '12:00') at time zone 'Asia/Kolkata' as noon, :'today'::timestamp at time zone 'Asia/Kolkata' as midnight \gset
select pg_temp.ask(:'bot_a', 'Do you deliver?', 'answered', 'ai', :'noon') as chat \gset
insert into public.messages (account_id, bot_id, conversation_id, role, content, created_at)
values (:'a', :'bot_a', :'chat', 'visitor', 'Open on Sunday?', :'noon') returning id as sunday \gset
insert into public.messages (account_id, bot_id, conversation_id, question_id, role, content, outcome, created_at)
values (:'a', :'bot_a', :'chat', :sunday, 'bot', 'Not sure', 'not_found', :'noon');
insert into public.messages (account_id, bot_id, conversation_id, role, content, created_at)
values (:'a', :'bot_a', :'chat', 'visitor', 'Hello?', :'noon');
select public.save_lead(:'a', :'bot_a', :'chat', 'Priya', '+919876543210', null, 'I agree');
select pg_temp.ask(:'bot_a', 'A try-out', 'not_found', 'ai', :'noon', true), pg_temp.ask(:'bot_b', 'Not in the beta', 'not_found', 'ai', :'noon'),
  pg_temp.ask(:'bot_a', 'Today', 'answered', 'ai', :'midnight'), pg_temp.ask(:'bot_a', 'Two days ago', 'answered', 'ai', :'midnight'::timestamptz - interval '24 hours 1 second');
\set yesterday 'Kaveri Crafts/not_found/Open on Sunday?/Not sure/12:00, Kaveri Crafts/no_answer/Hello?/12:00, Kaveri Crafts/answered/Do you deliver?/Reply/12:00'
select is(pg_temp.read_day(:'today'::date - 1), :'yesterday', 'the questions without a good answer come first; no try-out, no other business, no enquiry');
select is((select count(*)::integer from public.beta_chats()), 3, 'without a day it is yesterday');
select is(pg_temp.read_day(:'today'), 'Kaveri Crafts/answered/Today/Reply/00:00', 'the day starts at midnight in India');
update public.accounts set plan_expires_at = now() where id = :'a';
select is(pg_temp.read_day(:'today'::date - 1), 'nothing', 'when the offer is over we don''t read them any more');
update public.accounts set plan_expires_at = null where id = :'a';
select is(pg_temp.read_day(:'today'::date - 1), :'yesterday', 'an offer without an end goes on');

-- Who may call them
select is((select string_agg(r.rolname, ' ' order by r.rolname) from pg_roles r where r.rolname in ('anon', 'authenticated', 'service_role') and has_function_privilege(r.oid, 'public.morning_numbers()', 'execute')),
  'service_role', 'only our server reads the numbers');
select is((select string_agg(r.rolname, ' ') from pg_roles r where r.rolname in ('anon', 'authenticated', 'service_role') and has_function_privilege(r.oid, 'public.beta_chats(date)', 'execute')),
  null, 'and nobody but the owner of the database reads the chats, not even our server');

select * from finish();
rollback;
