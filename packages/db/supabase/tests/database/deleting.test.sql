-- An owner deletes a bot, or the whole account and keeps it after all. Here both are only hidden: the night that deletes
-- them comes later. Many presses at the same moment are in scripts/at-once.mjs.
begin;
select plan(63);

-- Runs one statement and gives its first value, or the error.
create function pg_temp.try(statement text) returns text language plpgsql as $$
declare result text;
begin
  execute statement into result;
  return result;
exception when others then
  return case sqlstate when 'P0001' then sqlerrm else sqlstate end;
end $$;
-- The same as this owner, with the sign-in of a browser.
create function pg_temp.as_owner(who uuid, statement text) returns text language plpgsql as $$
declare result text;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', who)::text, true);
  perform set_config('role', 'authenticated', true);
  execute statement into result;
  perform set_config('role', 'none', true);
  return result;
exception when others then
  return case sqlstate when 'P0001' then sqlerrm when '42501' then 'refused' else sqlstate end;
end $$;
-- How many bots answer behind this key: 1 or 0.
create function pg_temp.answers(key text) returns integer language sql as $$
  select count(*)::integer from public.resolve_bot(key)
$$;
-- "test:enquiry failed not_needed"
create function pg_temp.emails(account uuid) returns text language sql as $$
  select string_agg(concat_ws(' ', case when dedupe_key like 'test:%' then dedupe_key else kind end, status, last_error), ', '
    order by kind, status)
  from public.alerts where account_id = account
$$;
-- The kinds that may go now.
create function pg_temp.waiting(account uuid) returns text language sql as $$
  select string_agg(a.kind, ', ' order by a.kind) from public.alerts a
  where a.account_id = account and exists (select from public.waiting_alerts(a.id))
$$;
-- What Dodo says about the subscription of business b, and what we make of it: "applied f", with t for a deleted account.
create function pg_temp.dodo(event text, status text, looked interval) returns text language sql as $$
  select concat_ws(' ', r.result, r.account_deleted) from public.apply_billing_event(event, 'subscription.updated',
    now() + looked, null, jsonb_build_object('id', 'sub_deleting', 'customer_id', 'cus_deleting', 'plan_id', 'starter',
      'status', status, 'is_paid', true, 'cancel_at_end', false, 'paid_until', now() + interval '30 days',
      'created_at', now() - interval '1 hour', 'next_plan_id', null, 'next_plan_at', null), null) r
$$;
create function pg_temp.plan_of(account uuid) returns text language sql as $$
  select concat_ws(' ', plan_id, plan_source) from public.accounts where id = account
$$;

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'a@example.com'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'b@example.com'),
  ('cccccccc-0000-0000-0000-000000000000', 'c@example.com');
\set A '\'aaaaaaaa-0000-0000-0000-000000000000\'::uuid'
\set B '\'bbbbbbbb-0000-0000-0000-000000000000\'::uuid'
\set C '\'cccccccc-0000-0000-0000-000000000000\'::uuid'
select id as a from public.accounts where owner_user_id = :A \gset
select id as b from public.accounts where owner_user_id = :B \gset
select id as c from public.accounts where owner_user_id = :C \gset
insert into public.bots (account_id, name, store_name, website_url)
values (:'a', 'Asha', 'Old', 'https://a.example') returning id as bot_a, public_key as key_a \gset
insert into public.bots (account_id, name, store_name, website_url)
values (:'b', 'Bina', 'Bina Salon', 'https://b.example') returning id as bot_b, public_key as key_b \gset

-- Business a has used up its 10 runs and its 50 AI answers of the day, and 3 messages of the month
select public.confirm_website(:'a', :'bot_a');
select public.create_job(:'a', :'bot_a', 'learn_site') as job \gset
insert into public.jobs (account_id, bot_id, type, status, finished_at)
select :'a', :'bot_a', 'learn_site', 'failed', now() from generate_series(1, 9);
insert into public.usage (account_id, period_start, messages_used) values (:'a', public.current_period_start(:'a'), 3);
insert into public.conversations (account_id, bot_id, visitor_id, visitor_message_count)
values (:'a', :'bot_a', 'v', 1) returning id as chat \gset
insert into public.messages (account_id, bot_id, conversation_id, role, content)
values (:'a', :'bot_a', :'chat', 'visitor', 'Do you deliver?') returning id as question \gset
insert into public.messages (account_id, bot_id, conversation_id, role, content, outcome, model)
select :'a', :'bot_a', :'chat', 'bot', 'Yes', 'answered', 'ai' from generate_series(1, 50);
insert into public.leads (account_id, bot_id, conversation_id, email, consent_text)
values (:'a', :'bot_a', :'chat', 'v@example.com', 'I agree');
insert into public.sources (account_id, bot_id, job_id, type, url)
values (:'a', :'bot_a', :'job', 'page', 'https://a.example/') returning id as page \gset
insert into public.sources (account_id, bot_id, type, title, file_key) values (:'a', :'bot_a', 'pdf', 'Prices', 'test/prices.pdf')
returning id as pdf \gset
insert into public.sources (account_id, bot_id, type, faq_question, faq_answer, status)
values (:'a', :'bot_a', 'faq', 'Open on Sunday?', 'No', 'learned') returning id as faq \gset
insert into public.chunks (account_id, bot_id, source_id, chunk_index, content, token_count, embedding, embedding_model)
values (:'a', :'bot_a', :'faq', 0, 'No', 1, ('[' || repeat('0,', 1023) || '1]')::extensions.halfvec(1024), 'test');
insert into public.alerts (account_id, bot_id, kind, dedupe_key, try_after) values
  (:'a', :'bot_a', 'bot_live', 'test:sending', now() + interval '5 minutes'),
  (:'a', :'bot_a', 'new_enquiry', 'test:enquiry', now()),
  (:'a', null, 'usage_80', 'test:usage', now());

create function pg_temp.seen(who uuid) returns text language sql as $$
  select concat_ws(' ', pg_temp.as_owner(who, 'select count(*) from public.conversations'),
    pg_temp.as_owner(who, 'select count(*) from public.messages'), pg_temp.as_owner(who, 'select count(*) from public.leads'),
    pg_temp.as_owner(who, 'select count(*) from public.jobs'))
$$;

-- Deleting a bot
select is(pg_temp.seen(:A), '1 51 1 10', 'the owner reads the chat, its messages, the enquiry and the runs');
select is(pg_temp.try(format('select public.delete_bot(%L, %L)', :'a', :'bot_b')), 'NOT_FOUND', 'nobody deletes the bot of another business');
select is((select deleted_at from public.bots where id = :'bot_b'), null, 'and it stays as it is');
select is(pg_temp.answers(:'key_a'), 1, 'the bot answers');
select lives_ok(format('select public.delete_bot(%L, %L)', :'a', :'bot_a'), 'an owner deletes their own bot');
select is(pg_temp.answers(:'key_a'), 0, 'it doesn''t answer any more');
select is((select count(*)::integer from public.sources where bot_id = :'bot_a') + (select count(*)::integer from public.chunks where bot_id = :'bot_a'), 0,
  'what it learned is gone');
select is((select string_agg(file_key, ', ') from public.removed_files where account_id = :'a'), 'test/prices.pdf', 'the file of its PDF is on the list');
select is((select concat_ws(' ', status, finished_at is not null) from public.jobs where id = :'job'), 'cancelled t', 'its run is stopped');
select is(concat_ws(' ', (select count(*) from public.conversations where bot_id = :'bot_a'), (select count(*) from public.leads where bot_id = :'bot_a')), '1 1',
  'its chats and enquiries wait for the night');
select is(pg_temp.emails(:'a'), 'test:sending pending, test:enquiry failed not_needed, test:usage pending', 'its waiting email never goes; one about the account does');
select is((select fresh_until from public.alerts where dedupe_key = 'test:sending'), '-infinity'::timestamptz, 'one that is being sent isn''t tried a second time');
update public.bots set deleted_at = now() - interval '1 hour' where id = :'bot_a';
select lives_ok(format('select public.delete_bot(%L, %L)', :'a', :'bot_a'), 'the same again is no mistake');
select is((select now() - deleted_at from public.bots where id = :'bot_a'), interval '1 hour', 'and changes nothing');

-- What its owner, a visitor and a late message still reach
select is(pg_temp.as_owner(:A, 'select count(*) from public.bots'), '0', 'its owner doesn''t see it');
select is(pg_temp.as_owner(:A, format('with x as (update public.bots set name = %L where id = %L returning 1) select count(*) from x', 'Nope', :'bot_a')), '0', 'nor changes it');
select is(pg_temp.as_owner(:A, format('select count(*) from public.list_chats(%L)', :'bot_a')), 'NOT_FOUND', 'nor lists its chats');
select is(concat_ws(' ',
  pg_temp.try(format('select public.start_conversation(%L, %L, %L, null)', :'a', :'bot_a', 'v')),
  pg_temp.try(format('select public.begin_message(%L, %L, %L, gen_random_uuid(), %L)', :'a', :'bot_a', :'chat', 'Hi')),
  pg_temp.try(format('select public.save_lead(%L, %L, %L, null, null, %L, %L)', :'a', :'bot_a', :'chat', 'v@example.com', 'I agree')),
  pg_temp.try(format('select public.save_faq(%L, %L, null, %L, %L)', :'a', :'bot_a', 'Q', 'A'))),
  'NOT_FOUND NOT_FOUND NOT_FOUND NOT_FOUND', 'no new chat, no question, no enquiry, no answer to learn');
select ok((select s.saved from public.save_answer(:'a', :'bot_a', :'chat', :question, 'Yes, to all of India', 'answered') s), 'an answer that is being written still arrives');
select public.mark_bot_seen(:'bot_a');
select is((select last_seen_at from public.bots where id = :'bot_a'), null, 'its button isn''t seen any more');
select is((select count(*)::integer from public.get_source(:'page')), 0, 'a late message finds no page');
select is(concat_ws(' ',
  pg_temp.try(format('select public.replace_source_chunks(%L, null, %L, %L, %L, %L)', :'page', 'h', 'test', '[]', '{Bots}')),
  pg_temp.try(format('select public.learn_pdf(%L, null, %L, %L, %L)', :'pdf', 'test', '[]', '{Bots}'))),
  'REMOVED false', 'nothing is saved of a page or PDF whose check was still going on');
select is((select count(*)::integer from public.add_sources(:'job', '[{"url": "https://a.example/new", "priority": 1, "blocked": false}]')), 0, 'and a late run no work');
select is((select count(*)::integer from public.sources where bot_id = :'bot_a'), 0, 'and saves no page');

select is(pg_temp.seen(:A), '0 0 0 0', 'its owner can''t read what waits for the night either, also past our screens');

-- The next bot. Deleting gives no free AI
select is(pg_temp.as_owner(:A, format('insert into public.bots (account_id, name, store_name, website_url) values (%L, %L, %L, %L) returning store_name',
  :'a', 'Asha', 'New', 'https://new.example')), 'New', 'on Free there is room for one again');
select is(pg_temp.as_owner(:A, format('insert into public.bots (account_id, name, store_name, website_url) values (%L, %L, %L, %L) returning store_name',
  :'a', 'Asha', 'Third', 'https://third.example')), 'LIMIT_REACHED', 'but only one');
select id as bot_new, public_key as key_new from public.bots where account_id = :'a' and deleted_at is null \gset
select is((select u.used || '/' || u.msg_limit from public.peek_usage(:'a') u), '3/100', 'used messages stay used');
select public.confirm_website(:'a', :'bot_new');
select is(pg_temp.try(format('select public.create_job(%L, %L, %L)', :'a', :'bot_new', 'learn_site')), 'TOO_SOON', 'the runs of the deleted bot count for today');
select conversation_id as chat_new from public.start_conversation(:'a', :'bot_new', 'w', null) \gset
select is((select b.state from public.begin_message(:'a', :'bot_new', :'chat_new', gen_random_uuid(), 'Hi') b), 'day_limit', 'and so do its AI answers');

-- The chats of a deleted bot
insert into public.conversations (account_id, bot_id, visitor_id, visitor_message_count, started_at, last_message_at)
values (:'a', :'bot_a', 'old', 1, now() - interval '20 days', now() - interval '20 days');
select is(public.loses_chats(:'a', now()), false, 'nobody is warned about old chats that they can''t see');
insert into public.conversations (account_id, bot_id, visitor_id, visitor_message_count, started_at, last_message_at)
values (:'a', :'bot_new', 'old', 1, now() - interval '20 days', now() - interval '20 days');
select is(public.loses_chats(:'a', now()), true, 'only about those of the bot that is there');
delete from public.conversations where visitor_id = 'old' and account_id = :'a';
select public.grant_beta(:'a', 'starter', null);
select is((select string_agg(distinct r.business, ', ') from public.beta_chats((now() at time zone 'Asia/Kolkata')::date) r
  where r.business in ('Old', 'New')), 'New', 'in the beta we don''t read them either');

-- Business b pays, and its bot is learning: one page is read, one waits
select public.save_customer(:'b', 'cus_deleting');
select is(pg_temp.dodo('evt_deleting_1', 'active', '0 minutes'), 'applied f', 'a payment for an account that is there');
select public.confirm_website(:'b', :'bot_b');
select public.create_job(:'b', :'bot_b', 'learn_site') as job_b \gset
select count(*) from public.add_sources(:'job_b', '[{"url": "https://b.example/1", "priority": 2, "blocked": false}, {"url": "https://b.example/2", "priority": 1, "blocked": false}]');
update public.sources set status = 'learned', last_learned_at = now() where bot_id = :'bot_b' and url = 'https://b.example/1';

-- Deleting the account
select public.delete_account(:'b') as deleted \gset
select is(public.delete_account(:'b'), :'deleted'::timestamptz, 'deleting twice keeps the first moment');
select is((select deleted_at from public.accounts where id = :'b'), :'deleted'::timestamptz, 'which is saved');
select is(pg_temp.emails(:'b'), 'account_deleted pending, learn_done pending', 'with one email about it');
select is(pg_temp.waiting(:'b'), 'account_deleted', 'and only that one goes');
select id as email from public.alerts where account_id = :'b' and kind = 'account_deleted' \gset
select is((select concat_ws(' ', c.kind, c.email, c.ends_at = :'deleted'::timestamptz + interval '7 days') from public.claim_alert(:'email') c),
  'account_deleted b@example.com t', 'to the sign-in address, with the last day');
select public.finish_alert(:'email', null, null);
select is((select concat_ws(' ', status, error) from public.jobs where id = :'job_b'), 'failed stopped', 'its run is stopped');
select is((select string_agg(concat_ws(' ', status, status_reason, job_id is null), ', ' order by url) from public.sources where bot_id = :'bot_b'),
  'learned t, failed stopped t', 'what it read stays');
select is(concat_ws(' ', pg_temp.answers(:'key_b'), pg_temp.answers(:'key_new')), '0 1', 'its bot doesn''t answer, and the one of the other business does');
select is(concat_ws(' ',
  pg_temp.as_owner(:B, 'select count(*) from public.bots'), pg_temp.as_owner(:B, 'select count(*) from public.sources'),
  pg_temp.as_owner(:B, 'select count(*) from public.my_plan()'),
  pg_temp.as_owner(:B, 'select case when deleted_at is null then ''here'' else ''deleted'' end from public.accounts')),
  '0 0 0 deleted', 'its owner sees only that it is deleted');
select is(concat_ws(' ',
  pg_temp.as_owner(:B, format('insert into public.bots (account_id, name, store_name, website_url) values (%L, %L, %L, %L) returning id', :'b', 'Bina', 'New', 'https://b2.example')),
  pg_temp.try(format('select public.save_checkout(%L, %L, %L, null)', :'b', 'starter', 'https://pay.example/1')),
  pg_temp.try(format('select public.delete_bot(%L, %L)', :'b', :'bot_b'))),
  'refused NOT_FOUND NOT_FOUND', 'no new bot, no payment page, and nothing else to delete');

-- Its plan changes only through Dodo, and the webhook hears that the account is deleted
select is(pg_temp.plan_of(:'b'), 'starter subscription', 'deleting doesn''t touch the plan');
select is(pg_temp.dodo('evt_deleting_2', 'active', '1 minute'), 'applied t', 'a payment that comes after all is noticed');
select is(pg_temp.dodo('evt_deleting_2', 'active', '2 minutes'), 'repeated t', 'also when Dodo has to say it twice');
select is(pg_temp.dodo('evt_deleting_3', 'cancelled', '3 minutes'), 'applied t', 'the plan ends at Dodo');
select is(pg_temp.plan_of(:'b'), 'free default', 'and then here');

-- Keeping it
select is(public.keep_account(:'b'), true, 'an owner who paid before keeps the account, on Free');
select is(concat_ws(' ', pg_temp.answers(:'key_b'), pg_temp.waiting(:'b')), '1 learn_done', 'the bot answers again, and what waited goes');
select is(public.keep_account(:'b'), true, 'the same again is no mistake');
select public.delete_account(:'b');
select public.keep_account(:'b');
select is(pg_temp.emails(:'b'), 'account_deleted failed not_needed, account_deleted sent, learn_done pending', 'deleting again writes a new email, and keeping drops one that still waits');

-- Until the end of the seventh day in India
update public.accounts set deleted_at = ((now() at time zone 'Asia/Kolkata')::date - 7)::timestamp at time zone 'Asia/Kolkata' where id = :'b';
select is(pg_temp.try(format('select case when public.keep_account(%L) then %L end', :'b', 'kept')), 'kept', 'on the last day it is not too late');
update public.accounts set deleted_at = ((now() at time zone 'Asia/Kolkata')::date - 7)::timestamp at time zone 'Asia/Kolkata' - interval '1 microsecond' where id = :'b';
select is(pg_temp.try(format('select public.keep_account(%L)', :'b')), 'TOO_LATE', 'a moment later it is');
insert into public.sources (account_id, bot_id, type, title, file_key)
values (:'a', :'bot_new', 'pdf', 'Prices', 'test/new.pdf') returning id as pdf_new \gset
insert into public.sources (account_id, bot_id, type, faq_question, faq_answer)
values (:'a', :'bot_new', 'faq', 'Open on Sunday?', 'No') returning id as faq_new \gset
prepare waits as select concat_ws(' ', (select count(*) from public.get_pdf(:'pdf_new')), (select count(*) from public.get_faq(:'faq_new')));
select results_eq('waits', array['1 1'], 'a PDF and an answer wait to be learned');
select public.delete_account(:'a');
select results_eq('waits', array['0 0'], 'not for a deleted account');
select is(public.keep_account(:'a'), false, 'an offer that costs nothing is still there');
select results_eq('waits', array['1 1'], 'and what waited can be learned after all');

-- Again and again: all businesses share 50 emails a day
select public.delete_account(:'c'), public.keep_account(:'c') from generate_series(1, 5);
select is((select count(*)::integer from public.alerts where account_id = :'c' and kind = 'account_deleted'), 3, 'an account writes 3 emails a day about deleting it');
insert into public.bots (account_id, name, store_name, website_url, deleted_at)
select :'c', 'Gone', 'Gone', 'https://gone.example', now() - interval '25 hours' from generate_series(1, 5);
update public.bots set deleted_at = now() where account_id = :'c';
prepare next_bot as insert into public.bots (account_id, name, store_name, website_url) values (:'c', 'Next', 'Next', 'https://next.example');
select throws_ok('next_bot', 'TOO_SOON', 'after 5 deleted bots the next one waits');
update public.bots set deleted_at = now() - interval '25 hours' where account_id = :'c';
select lives_ok('next_bot', 'for a day');
update public.bots set deleted_at = now() - interval '25 hours' where account_id = :'c';

-- A year of a big business. Deleting never touches the index for meaning, which is slow to fill
drop index public.chunks_embedding_hnsw;
insert into public.bots (account_id, name, store_name, website_url)
values (:'c', 'Big', 'Big', 'https://big.example') returning id as bot_c \gset
insert into public.sources (account_id, bot_id, type, url, status)
select :'c', :'bot_c', 'page', 'https://big.example/' || n, 'learned' from generate_series(1, 2000) n;
insert into public.chunks (account_id, bot_id, source_id, chunk_index, content, token_count, embedding, embedding_model)
select s.account_id, s.bot_id, s.id, n, repeat('brass lamps and sarees ', 60), 400, ('[' || repeat('0.5,', 1023) || '1]')::extensions.halfvec(1024), 'test'
from public.sources s, generate_series(1, 4) n where s.bot_id = :'bot_c';
select performs_ok(format('select public.delete_bot(%L, %L)', :'c', :'bot_c'), 2000, 'a bot with 2,000 pages is deleted in under 2 seconds');

select * from finish();
rollback;
