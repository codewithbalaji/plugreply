-- Enquiries, the list of chats, deleting a chat, and the clean-up at night. What happens at the same moment is in
-- scripts/at-once.mjs.
begin;
select plan(114);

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
-- The list as an owner sees it: the first questions, or the error. "-" is a chat without a question.
create function pg_temp.list(owner uuid, bot uuid, filter text default 'all', search text default '') returns text language plpgsql as $$
declare result text;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', owner)::text, true);
  perform set_config('role', case when owner is null then 'anon' else 'authenticated' end, true);
  select coalesce(string_agg(coalesce(l.first_question, '-'), ', ' order by l.last_message_at desc, l.id desc), 'none')
  into result from public.list_chats(bot, filter, search) l;
  perform set_config('role', 'none', true);
  return result;
exception when others then
  return case sqlstate when 'P0001' then sqlerrm when '42501' then 'refused' else sqlstate end;
end $$;
-- Sends the form of a chat: "saved", or the error.
create function pg_temp.lead(chat uuid, name text, phone text, email text) returns text language plpgsql as $$
begin
  perform public.save_lead(c.account_id, c.bot_id, c.id, name, phone, email, 'I agree') from public.conversations c where c.id = chat;
  return 'saved';
exception when raise_exception then
  return sqlerrm;
end $$;
-- A chat whose first question is this, and the answer to it, some time ago.
create function pg_temp.chat(bot uuid, question text, answer text, ago interval default '0') returns uuid language plpgsql as $$
declare v_id uuid;
begin
  insert into public.conversations (account_id, bot_id, visitor_id, visitor_message_count, started_at, last_message_at)
  select b.account_id, b.id, question, 1, now() - ago, now() - ago from public.bots b where b.id = bot returning id into v_id;
  insert into public.messages (account_id, bot_id, conversation_id, role, content, created_at)
  select b.account_id, b.id, v_id, m.role, m.content, now() - ago
  from public.bots b, (values (1, 'visitor', question), (2, 'bot', answer)) m (n, role, content) where b.id = bot order by m.n;
  return v_id;
end $$;

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'a@example.com'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'b@example.com');
\set A '\'aaaaaaaa-0000-0000-0000-000000000000\'::uuid'
\set B '\'bbbbbbbb-0000-0000-0000-000000000000\'::uuid'
insert into public.bots (account_id, name, store_name, website_url)
select a.id, w.name, w.store, w.url
from public.accounts a join (values
  ('aaaaaaaa-0000-0000-0000-000000000000'::uuid, 'Asha', 'Kaveri Crafts', 'https://a.example'),
  ('bbbbbbbb-0000-0000-0000-000000000000'::uuid, 'Bina', 'Bina Salon', 'https://b.example')
) w (owner, name, store, url) on w.owner = a.owner_user_id;
select account_id as a, id as bot_a from public.bots where website_url = 'https://a.example' \gset
select account_id as b, id as bot_b from public.bots where website_url = 'https://b.example' \gset

-- Saving an enquiry
select pg_temp.chat(:'bot_a', 'Do you ship to Madurai?', 'Yes.', '3 hours') as chat_a, pg_temp.chat(:'bot_b', 'Bridal make-up?', 'Yes.', '3 hours') as chat_b \gset
select is(pg_temp.lead(:'chat_a', 'Priya', '+919876543210', null), 'saved', 'a visitor leaves a name and a phone number');
select is((select concat_ws(' ', name, phone, email, consent_text, consent_at = now(), created_at = now(), tries, account_id = :'a', bot_id = :'bot_a') from public.leads where conversation_id = :'chat_a'),
  'Priya +919876543210 I agree t t 1 t t', 'it is saved with the sentence and the time, for this business');
select is((select last_message_at = now() from public.conversations where id = :'chat_a'), true, 'and the chat is the newest again');
update public.leads set created_at = now() - interval '1 hour', consent_at = now() - interval '1 hour' where conversation_id = :'chat_a';
select is(pg_temp.lead(:'chat_a', null, null, 'priya@example.com'), 'saved', 'sent again');
select is((select string_agg(concat_ws(' ', coalesce(name, '-'), coalesce(phone, '-'), email, consent_at = now(), created_at = now() - interval '1 hour', tries), ', ') from public.leads where conversation_id = :'chat_a'),
  '- - priya@example.com t t 2', 'it is corrected, not added');
select pg_temp.lead(:'chat_a', 'Priya', '+919876543210', null) from generate_series(3, 5);
select is(pg_temp.lead(:'chat_a', 'Sixth', '+919876543210', null), 'TOO_SOON', 'the 6th time in one chat is refused');
select is((select name || ' ' || tries from public.leads where conversation_id = :'chat_a'), 'Priya 5', 'and changes nothing');

-- What the table refuses
select is(pg_temp.try(format($$insert into public.leads (account_id, bot_id, consent_text) values (%L, %L, 'I agree')$$, :'a', :'bot_a')), '23514', 'an enquiry needs a phone number or an email');
select is(pg_temp.try(format($$insert into public.leads (account_id, bot_id, phone, consent_text) values (%L, %L, '9876543210', 'I agree')$$, :'a', :'bot_a')), '23514', 'a phone number needs +91');
select is(pg_temp.try(format($$insert into public.leads (account_id, bot_id, phone, consent_text) values (%L, %L, '+915876543210', 'I agree')$$, :'a', :'bot_a')), '23514', 'and must be a mobile number');
select is(pg_temp.try(format($$insert into public.leads (account_id, bot_id, phone, consent_text) values (%L, %L, '+91987654321', 'I agree')$$, :'a', :'bot_a')), '23514', 'with all its digits');
select lives_ok(format($$insert into public.leads (account_id, bot_id, name, phone, consent_text)
  select %L, %L, 'Abroad', number, 'I agree' from unnest(array['+14155550100', '+6591234567', '+68340021', '+123456789012345']) number$$, :'a', :'bot_a'), 'other countries: 8 to 15 digits');
delete from public.leads where name = 'Abroad';
select is(pg_temp.try(format($$insert into public.leads (account_id, bot_id, phone, consent_text) values (%L, %L, '+1234567890123456', 'I agree')$$, :'a', :'bot_a')), '23514', '16 digits are too many');
select is(pg_temp.try(format($$insert into public.leads (account_id, bot_id, phone, consent_text) values (%L, %L, '+0415555010', 'I agree')$$, :'a', :'bot_a')), '23514', 'no country code starts with 0');
select is(pg_temp.try(format($$insert into public.leads (account_id, bot_id, email) values (%L, %L, 'p@example.com')$$, :'a', :'bot_a')), '23502', 'nothing is saved without the sentence');

-- Ids that don't belong together, try-outs, paused
select is(pg_temp.try(format($$select public.save_lead(%L, %L, %L, null, null, 'p@example.com', 'I agree')$$, :'b', :'bot_b', :'chat_a')), 'NOT_FOUND', 'a chat of another account takes no enquiry');
select is(pg_temp.try(format($$select public.save_lead(%L, %L, %L, null, null, 'p@example.com', 'I agree')$$, :'a', :'bot_b', :'chat_b')), 'NOT_FOUND', 'or a bot of another account');
insert into public.conversations (account_id, bot_id, visitor_id, is_preview, visitor_message_count) values (:'a', :'bot_a', 'owner', true, 1) returning id as preview \gset
select is(pg_temp.lead(:'preview', 'Me', null, 'p@example.com'), 'NOT_FOUND', 'or a try-out');
update public.bots set status = 'paused' where id = :'bot_b';
select is(pg_temp.lead(:'chat_b', 'Ravi', null, 'r@example.com'), 'BOT_NOT_FOUND', 'or a paused bot');
update public.bots set status = 'ready' where id = :'bot_b';
insert into public.plans select 'old', 'Old', 0, 100, 1, 50, 2, 50, 14, '{en}', true, 'none', false, false, false;
update public.accounts set plan_id = 'old' where id = :'b';
select is(pg_temp.lead(:'chat_b', 'Ravi', null, 'r@example.com'), 'BOT_NOT_FOUND', 'or a plan that has ended');
update public.accounts set plan_id = 'free', deleted_at = now() where id = :'b';
select is(pg_temp.lead(:'chat_b', 'Ravi', null, 'r@example.com'), 'NOT_FOUND', 'or a deleted account');
update public.accounts set deleted_at = null where id = :'b';
select is(pg_temp.lead(:'chat_b', 'Ravi', null, 'r@example.com'), 'saved', 'and then it works');

-- Two businesses
select is(pg_temp.run(:A, 'select * from public.leads'), '1 rows', 'Store A reads its own enquiry');
select is(pg_temp.run(:A, format('select * from public.leads where account_id = %L', :'b')), '0 rows', 'not Store B''s');
select is(pg_temp.run(:A, format('delete from public.leads where account_id = %L', :'b')), '0 rows', 'and can''t delete it');
select is(pg_temp.run(null, 'select * from public.leads'), 'refused', 'signed-out visitors can''t read enquiries');
select is(pg_temp.run(null, 'delete from public.leads'), 'refused', 'or delete them');
select is(pg_temp.run(:A, format($$insert into public.leads (account_id, bot_id, email, consent_text) values (%L, %L, 'x@example.com', 'x')$$, :'a', :'bot_a')), 'refused', 'nobody adds one from a browser');
select is(pg_temp.run(:A, $$update public.leads set name = 'x'$$), 'refused', 'or changes one');
select is(pg_temp.run(:A, format($$select public.save_lead(%L, %L, %L, null, null, 'x@example.com', 'x')$$, :'a', :'bot_a', :'chat_a')), 'refused', 'or calls the worker''s function');
select is(pg_temp.run(:A, 'select public.purge_expired_history()'), 'refused', 'or the clean-up');
select is(pg_temp.run(:A, 'select public.list_expired_files()'), 'refused', 'or reads the names of files');
select is(pg_temp.list(:A, :'bot_a'), 'Do you ship to Madurai?', 'Store A lists its own chats');
select is(pg_temp.list(:A, :'bot_b'), 'NOT_FOUND', 'not Store B''s');
select is(pg_temp.list(:A, :'bot_b', 'lead', 'bridal'), 'NOT_FOUND', 'also not with a filter and a search');
select is(pg_temp.list(:A, :'bot_a', 'all', 'bridal'), 'none', 'and a search finds nothing of Store B');
select is(pg_temp.list(:B, :'bot_b'), 'Bridal make-up?', 'Store B lists its own');
select is(pg_temp.list(null, :'bot_a'), 'refused', 'a signed-out visitor can''t list chats');
select is(pg_temp.list('cccccccc-0000-0000-0000-000000000000', :'bot_a'), 'NOT_FOUND', 'or somebody without an account');
select is(pg_temp.list(:A, null), 'NOT_FOUND', 'a list needs a bot');
update public.accounts set deleted_at = now() where id = :'b';
select is(pg_temp.list(:B, :'bot_b'), 'NOT_FOUND', 'a deleted account lists nothing');
update public.accounts set deleted_at = null where id = :'b';
select is(pg_temp.run(:A, format('delete from public.leads where conversation_id = %L', :'chat_a')), '1 rows', 'Store A deletes its own enquiry');
select is(pg_temp.list(:A, :'bot_a', 'lead') || ', ' || pg_temp.list(:A, :'bot_a'), 'none, Do you ship to Madurai?', 'the chat stays, and is no longer under "With an enquiry"');

-- 100 new enquiries for one bot in 24 hours
insert into public.leads (account_id, bot_id, email, consent_text)
select :'a', :'bot_a', n || '@example.com', 'I agree' from generate_series(1, 99) n;
select is(pg_temp.lead(:'chat_a', 'Priya', '+919876543210', null), 'saved', 'the 100th of the day is saved');
select pg_temp.chat(:'bot_a', 'One more', 'Yes.', '2 hours') as chat_more \gset
select is(pg_temp.lead(:'chat_more', 'Ravi', null, 'r@example.com'), 'TOO_SOON', 'the 101st is refused');
select is(pg_temp.lead(:'chat_a', 'Priya K', '+919876543210', null), 'saved', 'one of the 100 can still be corrected');
select is(pg_temp.lead(:'chat_b', 'Ravi', null, 'r@example.com'), 'saved', 'and another bot isn''t full');
update public.leads set created_at = now() - interval '24 hours' where bot_id = :'bot_a' and email = '1@example.com';
select is(pg_temp.lead(:'chat_more', 'Ravi', null, 'r@example.com'), 'saved', 'after 24 hours there is room again');

-- What is in the list
delete from public.leads where bot_id = :'bot_a';
delete from public.conversations where bot_id = :'bot_a' and not is_preview;
select pg_temp.chat(:'bot_a', 'साड़ी की कीमत क्या है?', '₹1,299. Write to priya@shop.in', '1 hour') as hindi,
  pg_temp.chat(:'bot_a', 'போச்சம்பள்ளி சேலை உள்ளதா?', 'Yes, O''Neil\back & co.', '2 hours') as tamil,
  pg_temp.chat(:'bot_a', 'Do you deliver on Sunday?', 'I''m not sure about that.', '3 hours') as english \gset
update public.conversations set unanswered_count = 1 where id = :'english';
insert into public.conversations (account_id, bot_id, visitor_id) values (:'a', :'bot_a', 'nothing asked');
insert into public.conversations (account_id, bot_id, visitor_id, last_message_at) values (:'a', :'bot_a', 'only details', now() - interval '4 hours') returning id as details \gset
select is(pg_temp.lead(:'details', 'Meena', null, 'm@example.com'), 'saved', 'a visitor leaves only the details');
update public.conversations set last_message_at = now() - interval '4 hours' where id = :'details';
select is(pg_temp.list(:A, :'bot_a'), 'साड़ी की कीमत क्या है?, போச்சம்பள்ளி சேலை உள்ளதா?, Do you deliver on Sunday?, -', 'newest first, without the try-out and the chat where nothing was asked');
select is(pg_temp.list(:A, :'bot_a', 'lead'), '-', 'with an enquiry');
select is(pg_temp.list(:A, :'bot_a', 'unanswered'), 'Do you deliver on Sunday?', 'couldn''t answer');
select is(pg_temp.list(:A, :'bot_a', 'other'), 'none', 'a filter we don''t know finds nothing');

-- Search
select is(pg_temp.list(:A, :'bot_a', 'all', word), found, format('a search for %L', word))
from (values
  ('deliv', 'Do you deliver on Sunday?'),
  ('SUNDAY  deliver', 'Do you deliver on Sunday?'),
  ('sunday madurai', 'none'),
  ('eliver', 'none'),
  ('not sure', 'Do you deliver on Sunday?'),
  ('साड़', 'साड़ी की कीमत क्या है?'),
  ('कीमत', 'साड़ी की कीमत क्या है?'),
  ('போச்ச', 'போச்சம்பள்ளி சேலை உள்ளதா?'),
  ('சேலை', 'போச்சம்பள்ளி சேலை உள்ளதா?'),
  ('priya@shop', 'साड़ी की कीमत क्या है?'),
  ('1,299', 'साड़ी की कीमत क्या है?'),
  ('o''neil\back', 'போச்சம்பள்ளி சேலை உள்ளதா?'),
  (''' | sunday:*', 'Do you deliver on Sunday?'),
  ('!sunday', 'Do you deliver on Sunday?'),
  ('?!', 'none'),
  ('🙂', 'none'),
  (repeat('sunday ', 1000), 'Do you deliver on Sunday?'),
  (repeat('x', 5000), 'none')
) s (word, found);
select is(pg_temp.list(:A, :'bot_a', 'all', '  '), pg_temp.list(:A, :'bot_a'), 'only spaces are no search');
select is(pg_temp.list(:A, :'bot_a', 'unanswered', 'yes'), 'none', 'a search keeps to the filter');
select is(pg_temp.list(:A, :'bot_a', 'unanswered', 'sunday'), 'Do you deliver on Sunday?', 'and works with one');

-- Pages. All 70 chats have only 7 different times
delete from public.conversations where bot_id = :'bot_a' and not is_preview;
select count(pg_temp.chat(:'bot_a', 'q' || n, 'Yes.', make_interval(hours => 1 + n % 7))) from generate_series(1, 70) n;
create temp table seen (page integer, position integer, id uuid);
grant all on seen to authenticated;
create function pg_temp.next_page(owner uuid, bot uuid, number integer) returns integer language plpgsql as $$
declare v_time timestamptz; v_id uuid; v_rows integer;
begin
  select c.last_message_at, c.id into v_time, v_id from seen s join public.conversations c on c.id = s.id
  order by s.page desc, s.position desc limit 1;
  perform set_config('request.jwt.claims', json_build_object('sub', owner)::text, true);
  perform set_config('role', 'authenticated', true);
  insert into seen select number, l.n, l.id
  from public.list_chats(bot, 'all', '', v_time, v_id) with ordinality l (id, question, at, unanswered, has_lead, n) where l.n <= 30;
  get diagnostics v_rows = row_count;
  perform set_config('role', 'none', true);
  return v_rows;
end $$;
select is((select count(*)::int from (select set_config('request.jwt.claims', json_build_object('sub', :A)::text, true)) s, public.list_chats(:'bot_a')), 31, 'one more than a page says that there are older ones');
select is(pg_temp.next_page(:A, :'bot_a', 1), 30, 'the first page');
select pg_temp.chat(:'bot_a', 'new', 'Yes.');
select is(pg_temp.next_page(:A, :'bot_a', 2), 30, 'a new chat arrives, then the second page');
select is(pg_temp.next_page(:A, :'bot_a', 3), 10, 'the last page');
select is((select count(distinct id) || ' ' || count(*) from seen), '70 70', 'no chat is there twice, and none is missing');

-- Deleting a chat, and the day's AI answers
delete from public.conversations where bot_id = :'bot_a' and not is_preview;
update public.plans set max_ai_a_day = 1 where id = 'free';
select conversation_id as chat from public.start_conversation(:'a', :'bot_a', 'v1', null) \gset
select question_id as question from public.begin_message(:'a', :'bot_a', :'chat', md5('1')::uuid, 'Hi') \gset
select public.save_answer(:'a', :'bot_a', :'chat', :'question', 'Hello', 'answered', '{}', 'test-ai');
select is((select state from public.begin_message(:'a', :'bot_a', :'chat', md5('2')::uuid, 'And?')), 'day_limit', 'the day''s AI answers are used up');
select is(pg_temp.run(:A, format('delete from public.conversations where id = %L', :'chat')), '0 rows', 'a chat of today can''t be deleted');
update public.conversations set last_message_at = now() - interval '24 hours' where id = :'chat';
select is(pg_temp.run(:A, format('delete from public.conversations where id = %L', :'chat')), '0 rows', 'or one of exactly 24 hours ago');
select is((select state from public.begin_message(:'a', :'bot_a', :'chat', md5('3')::uuid, 'And?')), 'day_limit', 'so the day is still full');
update public.messages set created_at = now() - interval '25 hours' where conversation_id = :'chat';
update public.conversations set last_message_at = now() - interval '25 hours' where id = :'chat';
select is((select state from public.begin_message(:'a', :'bot_a', :'chat', md5('2')::uuid, 'And?')), 'new', 'an old question is sent again, and is being answered');
select is(pg_temp.run(:A, format('delete from public.conversations where id = %L', :'chat')), '0 rows', 'then its chat can''t be deleted either');
select is(pg_temp.lead(:'chat', 'Priya', '+919876543210', null), 'saved', 'it has an enquiry');
update public.conversations set last_message_at = now() - interval '25 hours' where id = :'chat';
select is(pg_temp.run(:B, format('delete from public.conversations where id = %L', :'chat')), '0 rows', 'Store B can''t delete it');
select is(pg_temp.run(null, 'delete from public.conversations'), 'refused', 'or a signed-out visitor');
select is(pg_temp.run(:A, 'delete from public.messages'), 'refused', 'and nobody deletes single messages');
select is(pg_temp.run(:A, format('delete from public.conversations where id = %L', :'chat')), '1 rows', 'its owner can, a day after the last message');
select is((select count(*)::int from public.messages where conversation_id = :'chat'), 0, 'its messages go with it');
select is((select concat_ws(' ', name, phone, coalesce(conversation_id::text, 'no chat')) from public.leads where bot_id = :'bot_a' and name = 'Priya'), 'Priya +919876543210 no chat', 'its enquiry stays');

-- The clean-up at night
create function pg_temp.old(bot uuid, visitor text, started interval, used interval, questions integer default 1) returns uuid language sql as $$
  insert into public.conversations (account_id, bot_id, visitor_id, started_at, last_message_at, visitor_message_count)
  select b.account_id, b.id, visitor, now() - started, now() - used, questions from public.bots b where b.id = bot returning id
$$;
create function pg_temp.left_over(bot uuid) returns text language sql as $$
  select coalesce(string_agg(visitor_id, ', ' order by visitor_id), 'none') from public.conversations where bot_id = bot and not is_preview
$$;
select pg_temp.old(:'bot_a', 'older', '15 days', '15 days') as old_a, pg_temp.old(:'bot_a', 'younger', '13 days', '13 days'),
  pg_temp.old(:'bot_a', 'used today', '40 days', '1 hour'), pg_temp.old(:'bot_a', 'empty', '3 days', '3 days', 0),
  pg_temp.old(:'bot_a', 'empty, new', '1 day', '1 day', 0), pg_temp.old(:'bot_a', 'empty, with an enquiry', '3 days', '3 days', 0) as only_lead \gset
insert into public.messages (account_id, bot_id, conversation_id, role, content) values (:'a', :'bot_a', :'old_a', 'visitor', 'Hi');
insert into public.leads (account_id, bot_id, conversation_id, email, consent_text) values
  (:'a', :'bot_a', :'old_a', 'old@example.com', 'I agree'), (:'a', :'bot_a', :'only_lead', 'only@example.com', 'I agree');
select public.purge_expired_history(1000);
select is(pg_temp.left_over(:'bot_a'), 'empty, new, empty, with an enquiry, used today, younger', 'Free: chats older than 14 days go, and empty ones after 2 days');
select is((select count(*)::int from public.messages where conversation_id = :'old_a'), 0, 'their messages go too');
select is((select coalesce(conversation_id::text, 'no chat') from public.leads where email = 'old@example.com'), 'no chat', 'their enquiries stay');
select is(public.purge_expired_history(1000), 0, 'starting it again deletes nothing more');
update public.accounts set plan_id = 'starter' where id = :'a';
delete from public.conversations where bot_id = :'bot_a';
select pg_temp.old(:'bot_a', 'older', '91 days', '91 days'), pg_temp.old(:'bot_a', 'younger', '89 days', '89 days');
select public.purge_expired_history(1000);
select is(pg_temp.left_over(:'bot_a'), 'younger', 'Starter: after 90 days');
update public.accounts set plan_id = 'growth' where id = :'a';
select pg_temp.old(:'bot_a', 'older', '366 days', '366 days'), pg_temp.old(:'bot_a', 'one year', '364 days', '364 days');
select public.purge_expired_history(1000);
select is(pg_temp.left_over(:'bot_a'), 'one year, younger', 'Growth: after 365 days');
insert into public.plans select 'odd', 'Odd', 0, 100, 1, 50, 2, 50, 0, '{en}', true, 'none', false, false;
update public.accounts set plan_id = 'odd' where id = :'a';
select pg_temp.old(:'bot_a', 'empty', '900 days', '900 days', 0);
select public.purge_expired_history(1000);
select is(pg_temp.left_over(:'bot_a'), 'empty, one year, younger', 'a plan without days deletes nothing');
update public.accounts set plan_id = 'free' where id = :'a';
select is(public.purge_expired_history(2), 2, 'it deletes in small steps');
select is(pg_temp.left_over(:'bot_a') ~ '^[a-z ]+$', true, 'and leaves the rest for the next one');

-- Files of removed PDFs
insert into public.removed_files (file_key, account_id, created_at) values
  ('test/a-old', :'a', now() - interval '4 hours'), ('test/b-old', :'b', now() - interval '3 hours 1 minute'), ('test/a-new', :'a', now() - interval '2 hours');
select is((select string_agg(f, ' ' order by f) from public.list_expired_files(1000) f where f like 'test/%'), 'test/a-old test/b-old', 'files of all accounts that can''t arrive again');
select is((select count(*)::int from public.list_expired_files(1)), 1, 'only so many at a time');
select public.forget_expired_files(array['test/a-old', 'test/a-new']);
select is((select string_agg(file_key, ' ' order by file_key) from public.removed_files where file_key like 'test/%'), 'test/a-new test/b-old', 'one that can still arrive isn''t forgotten');

-- 10,000 chats with 60,000 messages for Store B
delete from public.conversations where bot_id = :'bot_b';
with chats as (
  insert into public.conversations (account_id, bot_id, visitor_id, visitor_message_count, unanswered_count, started_at, last_message_at)
  select :'b', :'bot_b', n, 3, (n % 10 = 0)::int, now() - make_interval(mins => n), now() - make_interval(mins => n) from generate_series(1, 10000) n
  returning id, visitor_id::int as n
)
insert into public.messages (account_id, bot_id, conversation_id, role, content)
select :'b', :'bot_b', c.id, case when m % 2 = 1 then 'visitor' else 'bot' end,
  format('Message %s about delivery, %s days and the price of a %s for a wedding in Chennai. %s', m, n % 9, (array['haircut', 'facial', 'colour'])[1 + n % 3],
    case when n > 9990 and m = 6 then 'mehendi' end)
from chats c, generate_series(1, 6) m order by c.n, m;
insert into public.leads (account_id, bot_id, conversation_id, email, consent_text)
select account_id, bot_id, id, 'v@example.com', 'I agree' from public.conversations where bot_id = :'bot_b' and visitor_id::int % 100 = 0;
analyze public.conversations, public.messages, public.leads;
create function pg_temp.timed(owner uuid, bot uuid, filter text, search text, before timestamptz) returns text language plpgsql as $$
declare v_start timestamptz := clock_timestamp(); v_rows integer; v_ms numeric;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', owner)::text, true);
  perform set_config('role', 'authenticated', true);
  select count(*) into v_rows from public.list_chats(bot, filter, search, before, bot);
  perform set_config('role', 'none', true);
  v_ms := extract(epoch from clock_timestamp() - v_start) * 1000;
  return v_rows || case when v_ms < 1000 then ' in time' else ' in ' || round(v_ms) || ' ms' end;
end $$;
select is(pg_temp.timed(:B, :'bot_b', filter, search, now() - make_interval(mins => skip)), rows || ' in time', format('10,000 chats within 1 second: %s, %L, after %s', filter, search, skip))
from (values
  ('all', '', 0, 31), ('all', '', 9000, 31), ('lead', '', 0, 31), ('unanswered', '', 9000, 31),
  ('all', 'mehendi', 0, 10), ('all', 'delivery wedding', 0, 31), ('all', 'd', 9000, 31), ('lead', 'm a d w p i', 0, 31), ('all', 'nothing', 0, 0)
) t (filter, search, skip, rows);
-- Postgres counts how often each index is used in this transaction, also inside the function.
select pg_stat_get_xact_numscans('public.messages_words'::regclass) as before \gset
select pg_temp.timed(:B, :'bot_b', 'all', 'mehendi', now());
select is(pg_stat_get_xact_numscans('public.messages_words'::regclass) > :before, true, 'the search uses its index');

select * from finish();
rollback;
