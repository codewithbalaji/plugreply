-- Plans: moving between them, the month's messages, the emails about both, and old chats after a smaller plan. All of
-- this runs in one transaction, so now() stands still: the tests move the saved times. scripts/at-once.mjs tries 50 at
-- the same moment.
begin;
select plan(99);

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
-- What the owner's own screen gets, without the dates.
create function pg_temp.mine(owner uuid) returns text language plpgsql as $$
declare result text;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', owner)::text, true);
  perform set_config('role', 'authenticated', true);
  select concat_ws(' ', plan_id, plan_name, plan_source, used, msg_limit, ends_because, is_unpaid) into result from public.my_plan();
  perform set_config('role', 'none', true);
  return result;
end $$;
-- The day that old chats go, as the owner's own screen gets it.
create function pg_temp.goes_on(owner uuid) returns date language plpgsql as $$
declare result date;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', owner)::text, true);
  perform set_config('role', 'authenticated', true);
  select chats_go_on into result from public.my_plan();
  perform set_config('role', 'none', true);
  return result;
end $$;
-- "free default 3/100 waits": plan, source, messages, and how long old chats stay: "waits" for the email, or "30 days".
create function pg_temp.state(account uuid) returns text language sql as $$
  select concat_ws(' ', a.plan_id, a.plan_source, u.used || '/' || u.msg_limit,
    case when a.chats_kept_until = 'infinity' then 'waits'
      when a.chats_kept_until > now() then extract(day from a.chats_kept_until - now()) || ' days' end)
  from public.accounts a, public.peek_usage(a.id) u where a.id = account
$$;
create function pg_temp.move(account uuid, plan text) returns text language plpgsql as $$
begin
  perform public.move_plan(account, plan, 'subscription', null);
  return pg_temp.state(account);
end $$;
-- "usage_100 pending, usage_80 sent"
create function pg_temp.emails(account uuid, like_this text default '%') returns text language sql as $$
  select coalesce(string_agg(kind || ' ' || status, ', ' order by kind, status), 'none')
  from public.alerts where account_id = account and kind like like_this
$$;
-- The one that may still go.
create function pg_temp.email(account uuid, this_kind text) returns uuid language sql as $$
  select id from public.alerts where account_id = account and kind = this_kind and status = 'pending' and fresh_until > now()
$$;
create function pg_temp.waiting(account uuid) returns integer language sql as $$
  select count(*)::integer from public.alerts a
  where a.account_id = account and exists (select from public.waiting_alerts(a.id))
$$;
create function pg_temp.claim(alert uuid) returns text language plpgsql as $$
begin
  return (select concat_ws(' ', kind, attempts, email, store_name, website_url, pages, 'free in ' || wait_seconds,
      used, msg_limit, plan_name, resets_on, ends_at, chats_go_on)
    from public.claim_alert(alert));
end $$;
-- A worker takes the email about old chats, and it goes out (or is refused for ever).
create function pg_temp.send_smaller(account uuid, error text default null) returns text language plpgsql as $$
declare v_alert uuid := pg_temp.email(account, 'plan_smaller');
begin
  perform public.claim_alert(v_alert);
  perform public.finish_alert(v_alert, error, null);
  return pg_temp.state(account);
end $$;
create function pg_temp.set_used(account uuid, messages integer) returns void language sql as $$
  insert into public.usage (account_id, period_start, messages_used)
  values (account, public.current_period_start(account), messages)
  on conflict (account_id, period_start) do update set messages_used = excluded.messages_used
$$;
-- So many messages are used, and one more question ends. Gives the emails about messages.
create function pg_temp.answer_at(chat uuid, messages integer, outcome text default 'answered') returns text language plpgsql as $$
declare v_chat public.conversations; v_question bigint;
begin
  select * into v_chat from public.conversations where id = chat;
  perform pg_temp.set_used(v_chat.account_id, messages);
  select b.question_id into v_question
  from public.begin_message(v_chat.account_id, v_chat.bot_id, chat, gen_random_uuid(), 'Do you deliver?') b;
  perform public.save_answer(v_chat.account_id, v_chat.bot_id, chat, v_question, 'Yes.', outcome);
  return pg_temp.emails(v_chat.account_id, 'usage%');
end $$;
create function pg_temp.old(bot uuid, visitor text, ago interval, questions integer default 1, preview boolean default false) returns uuid language sql as $$
  insert into public.conversations (account_id, bot_id, visitor_id, started_at, last_message_at, visitor_message_count, is_preview)
  select b.account_id, b.id, visitor, now() - ago, now() - ago, questions, preview from public.bots b where b.id = bot returning id
$$;
-- The clean-up at night, and which chats are left.
create function pg_temp.night(bot uuid) returns text language plpgsql as $$
begin
  perform public.purge_expired_history(1000);
  return (select coalesce(string_agg(visitor_id, ', ' order by visitor_id), 'none') from public.conversations where bot_id = bot);
end $$;
create function pg_temp.days_later(account uuid, days integer) returns void language sql as $$
  update public.accounts set chats_kept_until = chats_kept_until - make_interval(days => days) where id = account
$$;

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'a@example.com'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'b@example.com'),
  ('cccccccc-0000-0000-0000-000000000000', 'c@example.com');
\set A '\'aaaaaaaa-0000-0000-0000-000000000000\'::uuid'
\set B '\'bbbbbbbb-0000-0000-0000-000000000000\'::uuid'
\set C '\'cccccccc-0000-0000-0000-000000000000\'::uuid'
insert into public.bots (account_id, name, store_name, website_url)
select a.id, 'Help', 'Store ' || left(u.email, 1), 'https://' || left(u.email, 1) || '.example'
from public.accounts a join auth.users u on u.id = a.owner_user_id where a.owner_user_id in (:A, :B, :C);
select account_id as a, id as bot_a from public.bots where website_url = 'https://a.example' \gset
select account_id as b, id as bot_b from public.bots where website_url = 'https://b.example' \gset
select account_id as c, id as bot_c from public.bots where website_url = 'https://c.example' \gset
select (now() at time zone 'utc')::date as today \gset

-- The day the count starts again, for a month that began on each of the last 400 days: the first day that
-- current_period_start would give another month for.
create function pg_temp.months(until date, since date) returns integer language sql as $$
  select (extract(year from age(until, since)) * 12 + extract(month from age(until, since)))::integer
$$;
create function pg_temp.wrong_days(account uuid) returns integer language plpgsql as $$
declare v_today date := (now() at time zone 'utc')::date; v_first date; v_wrong integer := 0;
begin
  for n in 0..400 loop
    update public.accounts set period_anchor = now() - n * interval '24 hours' where id = account;
    select min(v_today + k) into v_first from generate_series(1, 40) k
    where pg_temp.months(v_today + k, v_today - n) > pg_temp.months(v_today, v_today - n);
    v_wrong := v_wrong + (public.next_period_start(account) is distinct from v_first)::integer;
  end loop;
  update public.accounts set period_anchor = now() where id = account;
  return v_wrong;
end $$;
select is(pg_temp.wrong_days(:'a'), 0, 'the day of the new messages is right, whenever the month began');

-- 80% and all of the messages
select conversation_id as chat from public.start_conversation(:'a', :'bot_a', 'v1', null) \gset
select conversation_id as chat_b from public.start_conversation(:'b', :'bot_b', 'v1', null) \gset
select conversation_id as chat_c from public.start_conversation(:'c', :'bot_c', 'v1', null) \gset
select conversation_id as preview from public.start_conversation(:'a', :'bot_a', 'owner', null, true) \gset
select is(pg_temp.answer_at(:'preview', 100), 'none', 'a try-out writes no email');
select is(pg_temp.answer_at(:'chat', 79), 'none', '79 of 100: no email');
select question_id as question from public.begin_message(:'a', :'bot_a', :'chat', md5('back')::uuid, 'And abroad?') \gset
select is((select used from public.use_message(:'a', :'question')), 80, 'the 80th message');
select public.save_answer(:'a', :'bot_a', :'chat', :'question', 'I don''t know.', 'not_found');
select is(pg_temp.emails(:'a'), 'none', 'is given back, so still no email');
select is(pg_temp.answer_at(:'chat', 80), 'usage_80 pending', '80: the first email');
select is(pg_temp.answer_at(:'chat', 99), 'usage_80 pending', '99: no second one');
select is(pg_temp.emails(:'b'), 'none', 'and none for Store B');
select is((select status from public.bots where id = :'bot_a'), 'learning', 'the bot isn''t ready');
select is(pg_temp.waiting(:'a'), 1, 'and still the email may go');
update public.bots set status = 'paused' where id = :'bot_a';
select is(pg_temp.waiting(:'a'), 1, 'also when it is paused');
update public.bots set status = 'learning' where id = :'bot_a';
select is((select count(*)::integer from public.alerts_to_queue() q join public.alerts l on l.id = q where l.account_id = :'a'), 1, 'and it is given out for the queue');
select pg_temp.set_used(:'a', 79);
select is(pg_temp.claim(pg_temp.email(:'a', 'usage_80')), null, 'when a message was given back, it isn''t true and waits');
select pg_temp.set_used(:'a', 81);
select pg_temp.email(:'a', 'usage_80') as eighty \gset
select is(pg_temp.claim(:'eighty'), concat_ws(' ', 'usage_80 1 a@example.com 81 100 Free', public.next_period_start(:'a')), 'a worker takes it, with the count of now');
select is(pg_temp.claim(:'eighty'), 'free in 300', 'a second one doesn''t');
select public.finish_alert(:'eighty', null, null);
select is(pg_temp.answer_at(:'chat', 85), 'usage_80 sent', 'sent, and never again this month');
select is(pg_temp.answer_at(:'chat', 100), 'usage_100 pending, usage_80 sent', '100: the second email');
select is(pg_temp.answer_at(:'chat', 100, 'limit_reached'), 'usage_100 pending, usage_80 sent', 'once, also for the visitors after that');
select is(pg_temp.claim(pg_temp.email(:'a', 'usage_100')), concat_ws(' ', 'usage_100 1 a@example.com 100 100 Free', public.next_period_start(:'a')), 'a worker takes it');
select public.finish_alert((select id from public.alerts where account_id = :'a' and kind = 'usage_100'), null, null);

update public.accounts set period_anchor = now() - interval '40 days' where id = :'a';
select is(pg_temp.answer_at(:'chat', 80), 'usage_100 sent, usage_80 pending, usage_80 sent', 'a new month has its own emails');
select is(pg_temp.answer_at(:'chat', 100), 'usage_100 pending, usage_100 sent, usage_80 failed, usage_80 sent', 'all are used before the first one went: only the second one goes');
select is((select last_error from public.alerts where account_id = :'a' and kind = 'usage_80' and status = 'failed'), 'not_needed', 'and the row says why');
select pg_temp.email(:'a', 'usage_100') as last_month \gset
update public.accounts set period_anchor = now() - interval '75 days' where id = :'a';
select is(pg_temp.claim(:'last_month'), null, 'an email that waited until the next month isn''t sent');
select pg_temp.set_used(:'a', 100);
select is(pg_temp.claim(:'last_month'), null, 'also when that one is used up too');

select is(pg_temp.answer_at(:'chat_b', 100), 'usage_100 pending, usage_80 failed', 'from under 80 to 100 at once: one email');
select is(pg_temp.answer_at(:'chat_b', 99), 'usage_100 pending, usage_80 failed', 'and the first one doesn''t come later');
select is(pg_temp.waiting(:'b'), 0, 'at 99 the other one waits');
update public.accounts set period_anchor = now() - interval '40 days' where id = :'b';
delete from public.alerts where account_id = :'b';
select pg_temp.answer_at(:'chat_b', 80);
select pg_temp.email(:'b', 'usage_80') as on_its_way \gset
select pg_temp.claim(:'on_its_way');
select is(pg_temp.answer_at(:'chat_b', 100), 'usage_100 pending, usage_80 pending', 'an email that is being sent at that moment');
select public.finish_alert(:'on_its_way', null, null);
select is(pg_temp.emails(:'b'), 'usage_100 pending, usage_80 sent', 'still counts as sent');
select is(pg_temp.try(format('insert into public.alerts (account_id, kind, dedupe_key) values (%L, %L, %L)', :'a', 'bot_live', 'no bot')), '23514', 'an email about a bot needs its bot');

-- A plan for free, by hand. The month of Store C began today
update public.accounts set period_anchor = date_trunc('day', now(), 'utc') where id = :'c';
select is(pg_temp.answer_at(:'chat_c', 100), 'usage_100 pending, usage_80 failed', 'Store C has used all its messages today');
select public.grant_beta(:'c', 'growth', now() + interval '30 days');
select is(pg_temp.state(:'c'), 'growth beta 0/6000', 'it gets Growth, and a new month at 0, also on the same day');
select is((select period_anchor >= now() from public.accounts where id = :'c'), true, 'which begins now');
select is(pg_temp.emails(:'c'), 'usage_100 failed, usage_80 failed', 'the email about the old month is dropped');
select is(pg_temp.answer_at(:'chat_c', 4800), 'usage_100 failed, usage_80 failed, usage_80 pending', 'and the new month has its own, also on the same day');
select is(pg_temp.mine(:C), 'growth Growth beta 4800 6000 beta f', 'the owner sees all of it');
select is((select (public.next_period_start(:'c') > :'today'::date)), true, 'with the day of the new messages');
select period_anchor as anchor from public.accounts where id = :'c' \gset
select public.grant_beta(:'c', 'growth', now() + interval '60 days');
select is(pg_temp.state(:'c') || ' ' || (select concat_ws(' ', period_anchor = :'anchor', plan_expires_at = now() + interval '60 days') from public.accounts where id = :'c'),
  'growth beta 4800/6000 t t', 'a longer time for the same plan starts no new month');
select is(pg_temp.try(format('select public.grant_beta(%L, %L, now())', :'c', 'growth')), 'IN_THE_PAST', 'an end that is over is refused');
select is(pg_temp.try(format('select public.grant_beta(%L, %L, null)', gen_random_uuid(), 'growth')), 'NOT_FOUND', 'an unknown account too');
select is(pg_temp.try(format('select public.grant_beta(%L, %L, null)', :'c', 'gold')), '23503', 'and an unknown plan');
select is(pg_temp.state(:'c'), 'growth beta 4800/6000', 'nothing changed');
select is((select concat_ws(' ', ended, overdue) from public.end_expired_plans()), '0 0', 'its time isn''t over');

-- It ends on the day its month began, with 150 messages used that day
select pg_temp.set_used(:'c', 150);
select pg_temp.old(:'bot_c', 'a year', '300 days'), pg_temp.old(:'bot_c', 'a month', '40 days'), pg_temp.old(:'bot_c', 'empty', '5 days', 0);
update public.accounts set plan_expires_at = now() where id = :'c';
select is((select concat_ws(' ', ended, overdue) from public.end_expired_plans()), '1 0', 'its time is over');
select is(pg_temp.state(:'c'), 'free default 0/100 waits', 'it is Free, with all of the 100 messages, and old chats wait for the email');
select is((select plan_expires_at from public.accounts where id = :'c'), null, 'which has no end');
select is((select concat_ws(' ', ended, overdue) from public.end_expired_plans()), '0 0', 'a second run changes nothing');
select is(pg_temp.emails(:'c', 'plan%'), 'plan_smaller pending', 'the email about old chats is written');
select is(pg_temp.night(:'bot_c'), 'a month, a year, v1', 'the same night only empty chats go');
select is(pg_temp.goes_on(:C), null, 'the owner''s screen has no day yet');
select pg_temp.email(:'c', 'plan_smaller') as smaller \gset
select is((select fresh_until from public.alerts where id = :'smaller'), 'infinity'::timestamptz, 'the email never gets too old');
insert into public.alerts (account_id, bot_id, kind, dedupe_key, status, sent_at)
select :'a', :'bot_a', 'bot_live', 'full day:' || n, 'sent', now() from generate_series(1, 50) n;
select is(pg_temp.claim(:'smaller'), null, 'on a day with 50 emails it waits');
delete from public.alerts where dedupe_key like 'full day:%';
select is(pg_temp.state(:'c'), 'free default 0/100 waits', 'and so do the chats');
select is(pg_temp.claim(:'smaller'), 'plan_smaller 1 c@example.com Free ' || (:'today'::date + 30), 'a worker takes it, with the day');
select public.finish_alert(:'smaller', '500 application_error', 60);
select is(pg_temp.state(:'c'), 'free default 0/100 waits', 'it fails, and the chats go on waiting');
update public.alerts set try_after = now() where id = :'smaller';
select pg_temp.claim(:'smaller');
select public.finish_alert(:'smaller', null, null);
select is(pg_temp.state(:'c'), 'free default 0/100 30 days', 'it is sent, and the 30 days begin');
select is(pg_temp.goes_on(:C), :'today'::date + 30, 'the owner''s screen has the same day');
select pg_temp.days_later(:'c', 29);
select is(pg_temp.night(:'bot_c'), 'a month, a year, v1', 'after 29 days they are still there');
select public.finish_alert(:'smaller', null, null);
select is(pg_temp.state(:'c'), 'free default 0/100 1 days', 'a slow worker doesn''t start the days again');
select pg_temp.days_later(:'c', 2);
select is(pg_temp.night(:'bot_c'), 'v1', 'after 31 days old chats go');
select is(pg_temp.goes_on(:C), null, 'and the day leaves the screen');

-- From Growth to Free, and then up to Starter
select is(pg_temp.move(:'c', 'growth'), 'growth subscription 0/6000', 'a bigger plan: no chats go, so no email');
select pg_temp.old(:'bot_c', 'a year', '300 days'), pg_temp.old(:'bot_c', 'two months', '70 days'), pg_temp.old(:'bot_c', 'a month', '40 days');
select is(pg_temp.move(:'c', 'free'), 'free subscription 0/100 waits', 'down to Free');
select is(pg_temp.send_smaller(:'c'), 'free subscription 0/100 30 days', 'the email goes');
select pg_temp.days_later(:'c', 5);
select is(pg_temp.move(:'c', 'starter'), 'starter subscription 0/2000 waits', 'up to Starter, which would still delete some');
select is(pg_temp.emails(:'c', 'plan%'), 'plan_smaller pending, plan_smaller sent, plan_smaller sent', 'so there is another email');
select is(pg_temp.night(:'bot_c'), 'a month, a year, two months, v1', 'and nothing goes before it');
delete from public.conversations where bot_id = :'bot_c' and visitor_id in ('a year', 'two months');
select pg_temp.email(:'c', 'plan_smaller') as smaller \gset
select is(pg_temp.claim(:'smaller'), null, 'the owner deleted those chats, so the email isn''t sent');
select is((select concat_ws(' ', status, last_error) from public.alerts where id = :'smaller'), 'failed not_needed', 'it is dropped');
select is(pg_temp.state(:'c'), 'starter subscription 0/2000', 'and nothing waits for it for ever');
select is(pg_temp.move(:'c', 'free'), 'free subscription 0/100 waits', 'down to Free again');
select is(pg_temp.move(:'c', 'growth'), 'growth subscription 0/6000', 'and at once back to Growth: nothing goes, nothing waits');
select is(pg_temp.waiting(:'c'), 0, 'and no email is sent');

-- The plan changes again while the email is being sent
select pg_temp.move(:'c', 'free');
select pg_temp.email(:'c', 'plan_smaller') as smaller \gset
select pg_temp.claim(:'smaller');
select pg_temp.old(:'bot_c', 'two months', '70 days');
select is(pg_temp.move(:'c', 'starter'), 'starter subscription 0/2000 waits', 'a second change');
select public.finish_alert(:'smaller', null, null);
select is((select status from public.alerts where id = :'smaller') || ', ' || pg_temp.state(:'c'), 'sent, starter subscription 0/2000 waits', 'the first email doesn''t start the days of the second');
select is(pg_temp.send_smaller(:'c'), 'starter subscription 0/2000 30 days', 'the second does');
select pg_temp.days_later(:'c', 5);
select is(pg_temp.move(:'c', 'growth'), 'growth subscription 0/6000 25 days', 'a day that is running stays when nothing would go');
select is(pg_temp.goes_on(:C), null, 'but the screen doesn''t speak of it');
select pg_temp.move(:'c', 'free');
select is(pg_temp.send_smaller(:'c', '422 validation_error'), 'free subscription 0/100 30 days', 'an address that is refused for ever starts the 30 days too');
select is(pg_temp.try(format('select public.grant_beta(%L, %L, null)', :'c', 'growth')), 'HAS_SUBSCRIPTION', 'a business that pays gets no free plan');

-- A payment that failed. Only pull request B writes this email
update public.accounts set plan_id = 'starter', plan_expires_at = now() + interval '3 days' where id = :'c';
insert into public.alerts (account_id, kind, dedupe_key) values (:'c', 'payment_failed', 'payment_failed:test') returning id as payment \gset
update public.accounts set plan_expires_at = now() where id = :'c';
select is(pg_temp.claim(:'payment'), null, 'the email about a payment isn''t sent when the plan''s time is over');
update public.accounts set plan_expires_at = now() + interval '3 days' where id = :'c';
select is(pg_temp.claim(:'payment'), concat_ws(' ', 'payment_failed 1 c@example.com Starter', now() + interval '3 days'), 'before that it is, with the end');

-- Young chats, and no chats
delete from public.conversations where bot_id = :'bot_b';
select pg_temp.old(:'bot_b', 'young', '13 days');
select pg_temp.move(:'b', 'growth');
select is(pg_temp.move(:'b', 'free'), 'free subscription 0/100 waits', 'a chat of 13 days would go the night after, so its owner is told first');
select is(pg_temp.night(:'bot_b'), 'young', 'and it stays');
delete from public.conversations where bot_id = :'bot_a';
select pg_temp.old(:'bot_a', 'owner', '40 days', 1, true), pg_temp.old(:'bot_a', 'empty', '40 days', 0);
select pg_temp.move(:'a', 'growth');
select is(pg_temp.move(:'a', 'free'), 'free subscription 0/100', 'try-outs and empty chats aren''t worth an email');
select is(pg_temp.emails(:'a', 'plan%') || ', ' || pg_temp.night(:'bot_a'), 'none, none', 'and go the same night');

-- More pages and answers than the smaller plan has
select pg_temp.move(:'a', 'growth');
insert into public.sources (account_id, bot_id, type, url, status)
select :'a', :'bot_a', 'page', 'https://a.example/' || n, 'learned' from generate_series(1, 500) n;
insert into public.sources (account_id, bot_id, type, faq_question, faq_answer, status)
select :'a', :'bot_a', 'faq', 'Question ' || n, 'Yes.', 'learned' from generate_series(1, 51) n;
select pg_temp.move(:'a', 'free');
select is((select count(*)::integer from public.sources where bot_id = :'bot_a' and status = 'learned'), 551, 'Free with 500 pages: the bot keeps all it knows');
select is(pg_temp.try(format('select public.save_faq(%L, %L, null, %L, %L)', :'a', :'bot_a', 'One more?', 'No.')), 'LIMIT_REACHED', 'but learns nothing new until there is room');

-- Browsers
select is(pg_temp.mine(:A) || ', ' || pg_temp.mine(:B), 'free Free subscription 0 100 f, free Free subscription 0 100 f', 'each owner sees one plan');
select pg_temp.set_used(:'b', 7);
select is(pg_temp.mine(:A) || ', ' || pg_temp.mine(:B), 'free Free subscription 0 100 f, free Free subscription 7 100 f', 'their own');
select is(pg_temp.run(null, 'select * from public.my_plan()'), 'refused', 'signed-out visitors see none');
select is(pg_temp.run(gen_random_uuid(), 'select * from public.my_plan()'), '0 rows', 'nor somebody without an account');
select is(pg_temp.run(:A, format('select public.move_plan(%L, %L, %L, null)', :'a', 'growth', 'beta')), 'refused', 'an owner can''t change the plan');
select is(pg_temp.run(:A, format('select public.grant_beta(%L, %L, null)', :'a', 'growth')), 'refused', 'or give one for free');
select is(pg_temp.run(:A, 'select * from public.end_expired_plans()'), 'refused', 'or end plans');
select is(pg_temp.run(:A, format('select public.finish_alert(%L, null, null)', :'smaller')), 'refused', 'or say that an email went');
select is(pg_temp.run(:A, 'update public.accounts set chats_kept_until = null'), 'refused', 'or say how long chats stay');
select is(pg_temp.run(:A, 'update public.accounts set period_anchor = now()'), 'refused', 'or start a new month');
update public.accounts set deleted_at = now() where id = :'a';
select is(pg_temp.run(:A, 'select * from public.my_plan()'), '0 rows', 'a deleted account has no plan');

select * from finish();
rollback;
