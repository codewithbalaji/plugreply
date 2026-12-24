-- The two emails to an owner and our own milestones: once each, never lost, never seen by a browser. All of this
-- runs in one transaction. scripts/at-once.mjs tries 50 at the same moment.
begin;
select plan(69);

-- Runs one statement as an owner and says how many rows it touched, or the error.
create function pg_temp.run(owner uuid, statement text) returns text language plpgsql as $$
declare touched integer;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', owner)::text, true);
  perform set_config('role', 'authenticated', true);
  execute statement;
  get diagnostics touched = row_count;
  perform set_config('role', 'none', true);
  return touched || ' rows';
exception when others then
  return case sqlstate when '42501' then 'refused' else sqlstate end;
end $$;
-- An answer that the owner typed is learned.
create function pg_temp.teach(account uuid, bot uuid, question text) returns boolean language plpgsql as $$
declare v_source uuid := public.save_faq(account, bot, null, question, 'Yes.');
begin
  return public.learn_faq(v_source, question, 'Yes.', 'test', 1,
    (select jsonb_agg((i = 1)::integer) from generate_series(1, 1024) i));
end $$;
-- "bot_live pending, learn_done sent"
create function pg_temp.alerts(bot uuid) returns text language sql as $$
  select coalesce(string_agg(kind || ' ' || status, ', ' order by kind), 'none') from public.alerts where bot_id = bot
$$;
create function pg_temp.alert(bot uuid, kind text) returns uuid language sql as $$
  select id from public.alerts a where a.bot_id = bot and a.kind = alert.kind
$$;
create function pg_temp.events(account uuid) returns text language sql as $$
  select string_agg(name, ' ' order by name) from public.product_events where account_id = account
$$;
-- The emails that may go now, in the queue or not.
create function pg_temp.waiting(account uuid) returns integer language sql as $$
  select count(*)::integer from public.alerts a
  where a.account_id = account and exists (select from public.waiting_alerts(a.id))
$$;
create function pg_temp.claim(alert uuid) returns text language plpgsql as $$
begin
  return (select concat_ws(' ', kind, attempts, email, store_name, website_url, pages, 'free in ' || wait_seconds)
    from public.claim_alert(alert));
end $$;
create function pg_temp.seen(bot uuid) returns integer language plpgsql as $$
begin
  return (select count(*) from public.mark_bot_seen(bot));
end $$;
-- And 10 minutes since its emails were given out for the queue.
create function pg_temp.ten_minutes_later(bot uuid) returns void language sql as $$
  update public.bots set last_seen_at = last_seen_at - interval '11 minutes' where id = bot;
  update public.alerts set queued_at = queued_at - interval '10 minutes' where bot_id = bot;
$$;
create function pg_temp.eight_days_later(bot uuid) returns void language sql as $$
  update public.alerts set fresh_until = now() - interval '1 day' where bot_id = bot
$$;
create function pg_temp.ask(account uuid, bot uuid, visitor text, preview boolean) returns text language plpgsql as $$
declare v_chat uuid;
begin
  select conversation_id into v_chat from public.start_conversation(account, bot, visitor, 'https://a.example/', preview);
  return (select state from public.begin_message(account, bot, v_chat, gen_random_uuid(), 'Do you deliver?'));
end $$;

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'a@example.com'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'b@example.com');
select id as a from public.accounts where owner_user_id = 'aaaaaaaa-0000-0000-0000-000000000000' \gset
select id as b from public.accounts where owner_user_id = 'bbbbbbbb-0000-0000-0000-000000000000' \gset
select is(pg_temp.events(:'a'), 'signed_up', 'signing up is a milestone');
insert into public.bots (account_id, name, store_name, website_url, allowed_domains)
values (:'a', 'Asha', 'Kaveri Crafts', 'https://a.example', '{a.example}') returning id as bot_a \gset
insert into public.bots (account_id, name, store_name, website_url, allowed_domains)
values (:'b', 'Bina', 'Bina Salon', 'https://b.example', '{b.example}') returning id as bot_b \gset
select is(pg_temp.events(:'a'), 'bot_created signed_up', 'so is a bot');
select is((select bot_id from public.product_events where account_id = :'a' and name = 'bot_created'), :'bot_a', 'with its number');

-- "Your bot is ready"
select public.confirm_website(:'a', :'bot_a');
select public.create_job(:'a', :'bot_a', 'learn_site') as job \gset
select is(pg_temp.teach(:'a', :'bot_a', 'Do you deliver?'), true, 'an answer is learned while a run is going');
select is(pg_temp.alerts(:'bot_a'), 'none', 'the bot isn''t ready yet, so there is no email');
select public.fail_job(:'job', 'website_closed');
select is(pg_temp.alerts(:'bot_a'), 'learn_done pending', 'the run ends, and the email is written with it');
select is(pg_temp.events(:'a'), 'bot_created learning_done signed_up', 'and the milestone');
select pg_temp.teach(:'a', :'bot_a', 'Are you open on Sunday?');
select public.refresh_bot(:'bot_a');
select is(pg_temp.alerts(:'bot_a'), 'learn_done pending', 'learning more writes no second one');
update public.bots set status = 'learning' where id = :'bot_a';
select public.refresh_bot(:'bot_a');
select is((select status from public.bots where id = :'bot_a'), 'ready', 'even a bot that becomes ready again');
select is(pg_temp.alerts(:'bot_a'), 'learn_done pending', 'has one email');
select is(pg_temp.events(:'a'), 'bot_created learning_done signed_up', 'and one milestone');

-- Sending it
select pg_temp.alert(:'bot_a', 'learn_done') as ready \gset
select is(pg_temp.waiting(:'a'), 1, 'it waits');
select is(pg_temp.claim(:'ready'), 'learn_done 1 a@example.com Kaveri Crafts https://a.example 0', 'a worker takes it, with the sign-in address and what the email says');
select is((select try_after from public.alerts where id = :'ready'), now() + interval '5 minutes', 'for 5 minutes');
select is(pg_temp.claim(:'ready'), 'free in 300', 'a second worker gets only the seconds until then');
select is(pg_temp.waiting(:'a'), 0, 'and nobody puts it in the queue again');
select public.finish_alert(:'ready', '500 application_error', 60);
select is((select concat_ws(' ', status, last_error, try_after = now() + interval '1 minute', sent_at) from public.alerts where id = :'ready'), 'pending 500 application_error t', 'when sending fails it waits a while');
select is(pg_temp.claim(:'ready'), 'free in 60', 'and can''t be taken before that');
update public.alerts set try_after = now() where id = :'ready';
insert into public.sources (account_id, bot_id, type, url, status) values
  (:'a', :'bot_a', 'page', 'https://a.example/', 'learned'), (:'a', :'bot_a', 'page', 'https://a.example/x', 'failed');
select is(pg_temp.claim(:'ready'), 'learn_done 2 a@example.com Kaveri Crafts https://a.example 1', 'then it can, and it counts the pages that were learned');
select public.finish_alert(:'ready', null, null);
select is((select concat_ws(' ', status, last_error, sent_at = now()) from public.alerts where id = :'ready'), 'sent t', 'it is sent');
update public.alerts set try_after = now() - interval '1 day' where id = :'ready';
select is(pg_temp.claim(:'ready'), null, 'and never taken again');
select public.finish_alert(:'ready', '500 application_error', 60);
select is(pg_temp.alerts(:'bot_a'), 'learn_done sent', 'a slow worker that failed changes nothing');
delete from public.sources where bot_id = :'bot_a' and type = 'page';

-- "Your bot is live"
select is(pg_temp.seen(:'bot_a'), 1, 'the button is seen for the first time, and the caller gets the email to put in the queue');
select is(pg_temp.alerts(:'bot_a'), 'bot_live pending, learn_done sent', 'it was written with it');
select is(pg_temp.events(:'a'), 'bot_created bot_live learning_done signed_up', 'and the milestone');
select is(pg_temp.seen(:'bot_a'), 0, 'the next visitor writes nothing, and gets nothing');
select pg_temp.ten_minutes_later(:'bot_a');
select is(pg_temp.seen(:'bot_a'), 1, 'after 10 minutes an email whose message got lost is found again');
update public.bots set last_seen_at = now() - interval '11 minutes' where id = :'bot_a';
select is(pg_temp.seen(:'bot_a'), 0, 'but one that is in the queue already isn''t queued twice');
select is((select count(*)::integer from public.alerts where bot_id = :'bot_a'), 2, 'the same one');
select pg_temp.alert(:'bot_a', 'bot_live') as live \gset
update public.bots set status = 'paused' where id = :'bot_a';
select is(pg_temp.waiting(:'a'), 0, 'while the bot is paused it isn''t sent');
select is(pg_temp.claim(:'live'), null, 'also when its message is in the queue already');
update public.bots set status = 'ready' where id = :'bot_a';
update public.accounts set deleted_at = now() where id = :'a';
select is(pg_temp.waiting(:'a'), 0, 'nor to a deleted account');
update public.accounts set deleted_at = null where id = :'a';
select public.change_website(:'a', :'bot_a', 'new.example');
select is(pg_temp.waiting(:'a'), 0, 'nor after the owner changed the website address: the button isn''t there yet');
select pg_temp.ten_minutes_later(:'bot_a');
select is(pg_temp.seen(:'bot_a'), 1, 'it goes when the button is seen on the new one');
select is(pg_temp.claim(:'live'), 'bot_live 1 a@example.com new.example https://new.example 0', 'and names the new one');
select public.finish_alert(:'live', null, null);
select public.change_website(:'a', :'bot_a', 'newer.example');
select is(pg_temp.seen(:'bot_a'), 0, 'once it is sent, another address brings no second one');
update public.bots set allowed_domains = '{newer.example,blog.example}' where id = :'bot_a';
update public.bots set allowed_domains = '{newer.example}' where id = :'bot_a';
select is((select concat_ws(' ', first_seen_at is null, last_seen_at is null) from public.bots where id = :'bot_a'), 'f t', 'the owner removes an address, so the button has to be seen again');
select is(pg_temp.seen(:'bot_a'), 0, 'it is, and that brings no second one either');
select is((select last_seen_at = now() from public.bots where id = :'bot_a'), true, 'and the bot is live again');
select is(pg_temp.alerts(:'bot_a') || ' / ' || pg_temp.events(:'a'), 'bot_live sent, learn_done sent / bot_created bot_live learning_done signed_up', 'two emails for each bot, ever');

-- The button is there before the bot knows anything
select is(pg_temp.seen(:'bot_b'), 0, 'a bot that has learned nothing can''t answer, so "live" isn''t sent');
select is(pg_temp.alerts(:'bot_b'), 'bot_live pending', 'it is written');
select pg_temp.eight_days_later(:'bot_b');
select pg_temp.teach(:'b', :'bot_b', 'Are you open?');
select is(pg_temp.waiting(:'b'), 2, 'and both go when the bot is ready, also more than a week later');
select public.finish_alert(pg_temp.alert(:'bot_b', 'learn_done'), '422 validation_error', null);
select is(pg_temp.alerts(:'bot_b'), 'bot_live pending, learn_done failed', 'an address that is refused is marked');
select is(pg_temp.claim(pg_temp.alert(:'bot_b', 'learn_done')), null, 'and not tried again');
select pg_temp.eight_days_later(:'bot_b');
select is(pg_temp.waiting(:'b'), 0, 'after a week it isn''t news any more');
update public.bots set status = 'paused' where id = :'bot_b';
update public.bots set status = 'ready' where id = :'bot_b';
select is(pg_temp.waiting(:'b'), 1, 'but the week starts again after a pause');
select pg_temp.eight_days_later(:'bot_b');
update public.bots set first_seen_at = null, last_seen_at = null where id = :'bot_b';
select is(pg_temp.seen(:'bot_b'), 1, 'and when the button is seen on another website address');
select is((select fresh_until from public.alerts where id = pg_temp.alert(:'bot_b', 'learn_done')), now() - interval '1 day', 'a refused one stays as it was');
insert into public.alerts (account_id, bot_id, kind, dedupe_key)
select :'b', :'bot_b', 'bot_live', 'test:' || n from generate_series(1, 12) n;
select is((select count(*)::integer from public.alerts_to_queue()), 10, 'at most 10 are given out for the queue at a time');
select is((select count(*)::integer from public.alerts_to_queue()), 2, 'then the others');
select is((select count(*)::integer from public.alerts_to_queue()), 0, 'and none of them again');

-- 50 emails in 24 hours for everybody. Two went to Store A already
create function pg_temp.claim_test(n integer) returns text language sql as $$
  select pg_temp.claim(id) from public.alerts where dedupe_key = 'test:' || n
$$;
insert into public.alerts (account_id, bot_id, kind, dedupe_key, status, sent_at)
select :'b', :'bot_b', 'bot_live', 'sent:' || n, 'sent', now() - interval '23 hours' from generate_series(1, 47) n;
select is(pg_temp.claim_test(1), 'bot_live 1 b@example.com Bina Salon https://b.example 0', 'the 50th may go');
select is(pg_temp.claim_test(2), null, 'while it is being sent there is no 51st');
select is(pg_temp.waiting(:'b'), 0, 'so none is put in the queue');
select public.finish_alert((select id from public.alerts where dedupe_key = 'test:1'), '500 application_error', 60);
select isnt(pg_temp.claim_test(2), null, 'one that failed gives its place back');
select public.finish_alert((select id from public.alerts where dedupe_key = 'test:2'), null, null);
select is(pg_temp.claim_test(3), null, 'one that went doesn''t');
update public.alerts set sent_at = now() - interval '24 hours' where dedupe_key like 'sent:%';
select isnt(pg_temp.claim_test(3), null, 'a day later there is room again');

-- Questions
select is(pg_temp.ask(:'a', :'bot_a', 'owner', true), 'new', 'the owner tries the bot');
select is(pg_temp.events(:'a'), 'bot_created bot_live learning_done preview_question signed_up', 'which isn''t a visitor');
select is(pg_temp.ask(:'a', :'bot_a', 'v1', false), 'new', 'a visitor asks');
select pg_temp.ask(:'a', :'bot_a', 'v2', false), pg_temp.ask(:'a', :'bot_a', 'owner2', true);
select is(pg_temp.events(:'a'), 'bot_created bot_live first_visitor_message learning_done preview_question signed_up', 'each is a milestone once');
select is((select string_agg(attname, ' ' order by attnum) from pg_attribute where attrelid = 'public.product_events'::regclass and attnum > 0 and not attisdropped),
  'id account_id bot_id name created_at', 'a milestone has no place for text, an email or a phone number');

-- Browsers
\set A '\'aaaaaaaa-0000-0000-0000-000000000000\'::uuid'
select is(pg_temp.run(:A, 'select * from public.alerts') || ', ' || pg_temp.run(:A, 'select * from public.product_events'), 'refused, refused', 'an owner can''t read either table');
select is(pg_temp.run(:A, format('insert into public.alerts (account_id, bot_id, kind, dedupe_key) values (%L, %L, %L, %L)', :'a', :'bot_a', 'bot_live', 'x')), 'refused', 'or write an email');
select is(pg_temp.run(:A, format('select * from public.claim_alert(%L)', :'live')) || ', ' || pg_temp.run(:A, format('select * from public.mark_bot_seen(%L)', :'bot_a')), 'refused, refused', 'or call the functions');

-- What goes with what
delete from public.bots where id = :'bot_a';
select is(pg_temp.alerts(:'bot_a'), 'none', 'a deleted bot''s emails go');
select is(pg_temp.events(:'a'), 'bot_created bot_live first_visitor_message learning_done preview_question signed_up', 'its milestones stay');
delete from auth.users where id = :A;
select is((select count(*)::integer from public.product_events where account_id = :'a'), 0, 'until the account goes');

select * from finish();
rollback;
