-- Waiting to be let in, the welcome page, every yes and no, and the rules for sign-ins that nobody has confirmed. Many
-- at the same moment are in scripts/at-once.mjs.
begin;
select plan(77);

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
-- A sign-in with a confirmed email, as Google makes it. Gives the account.
create function pg_temp.sign_up(who uuid, address text) returns uuid language plpgsql as $$
begin
  insert into auth.users (id, email, email_confirmed_at, created_at) values (who, address, now(), now());
  return (select id from public.accounts where owner_user_id = who);
end $$;
-- A bot, made in the browser of this owner: "1", or the error.
create function pg_temp.make_bot(who uuid, account uuid) returns text language sql as $$
  select pg_temp.as_owner(who, format('insert into public.bots (account_id, name, store_name, website_url)
    values (%L, ''Asha'', ''Kaveri Crafts'', ''https://a.example'') returning 1', account))
$$;
-- "terms t, email f": every yes and no, in their order
create function pg_temp.yeses(account uuid) returns text language sql as $$
  select coalesce(string_agg(concat_ws(' ', what, is_yes), ', ' order by id), 'none') from public.owner_yeses where account_id = account
$$;
create function pg_temp.answers(account uuid) returns text language sql as $$
  select concat_ws(' / ', website, kind, heard_from, whatsapp) from public.welcome_answers where account_id = account
$$;
create function pg_temp.numbers() returns text language sql as $$
  select concat_ws(' ', new_accounts, waiting) from public.morning_numbers()
$$;
create function pg_temp.claim(account uuid) returns text language sql as $$
  select concat_ws(' ', c.kind, c.attempts, c.email, c.website_url) from public.alerts a, public.claim_alert(a.id) c
  where a.account_id = account and a.kind = 'let_in'
$$;

-- The numbers count everybody, so the made-up stores of seed.sql go first. The rollback brings them back.
delete from auth.users;
update public.sign_up_rules set everybody_waits = true; -- seed.sql switched it off
\set A '\'aaaaaaaa-0000-0000-0000-000000000000\'::uuid'
\set B '\'bbbbbbbb-0000-0000-0000-000000000000\'::uuid'
\set C '\'cccccccc-0000-0000-0000-000000000000\'::uuid'
\set D '\'dddddddd-0000-0000-0000-000000000000\'::uuid'
\set E '\'eeeeeeee-0000-0000-0000-000000000000\'::uuid'
select pg_temp.sign_up(:A, 'a@example.com') as a \gset
select pg_temp.sign_up(:B, 'b@example.com') as b \gset

-- Who waits
select is((select let_in_at from public.accounts where id = :'a'), null, 'a new owner waits');
select is(pg_temp.make_bot(:A, :'a'), 'WAITING', 'and the database refuses a bot');
select is((select count(*)::integer from public.bots), 0, 'so there is none');
update public.sign_up_rules set everybody_waits = false;
select pg_temp.sign_up(:C, 'c@example.com') as c \gset
select isnt((select let_in_at from public.accounts where id = :'c'), null, 'when nobody has to wait, a new owner is in');
delete from public.sign_up_rules;
select pg_temp.sign_up(:D, 'd@example.com') as d \gset
select is((select let_in_at from public.accounts where id = :'d'), null, 'without the rule, a new owner waits');
insert into public.sign_up_rules default values;
select is((select everybody_waits from public.sign_up_rules), true, 'and waiting is what the rule says by itself');
select is(pg_temp.try('insert into public.sign_up_rules (id) values (false) returning 1'), '23514', 'there is only one rule');

-- What a waiting owner can try from the browser
select is(pg_temp.as_owner(:A, 'update public.accounts set let_in_at = now() returning 1'), 'refused', 'nobody lets themselves in');
select is(pg_temp.as_owner(:A, 'select public.let_in(''a@example.com'')'), 'refused', 'not with our function either');
select is(pg_temp.as_owner(:A, 'select count(*) from public.waiting_list()'), 'refused', 'nor sees who else waits');
select is(pg_temp.as_owner(:A, 'select count(*) from public.sign_up_rules'), 'refused', 'nor reads the rule');
select is(pg_temp.as_owner(:A, 'update public.sign_up_rules set everybody_waits = false returning 1'), 'refused', 'nor changes it');
select is(pg_temp.as_owner(:A, format('select public.save_welcome(%L, null, null, null, ''x'', ''v1'', null, null, null)', :'b')), 'refused',
  'nor answers for somebody else');
select is(pg_temp.as_owner(:A, format('select public.save_welcome(%L, null, null, null, ''x'', ''v1'', null, null, null)', :'a')), 'refused',
  'nor for themselves with other words than ours');
select is(pg_temp.as_owner(:A, format('select public.set_yes(%L, ''email'', true, ''x'', null)', :'b')), 'refused', 'nor says yes for somebody else');
select is(pg_temp.as_owner(:A, format('insert into public.owner_yeses (account_id, what, is_yes, words) values (%L, ''email'', true, ''x'') returning 1', :'a')),
  'refused', 'nor writes a yes');
select is(pg_temp.as_owner(:A, format('insert into public.welcome_answers (account_id) values (%L) returning 1', :'a')), 'refused', 'nor answers past us');

-- The welcome page
select is(pg_temp.try(format('select public.save_welcome(%L, ''a.example'', null, null, null, null, null, null, null)', :'a')), 'NOT_FOUND',
  'without the Terms the page isn''t done');
select is(pg_temp.try(format('select public.set_yes(%L, ''email'', true, ''Email me'', null)', :'a')), 'NOT_FOUND', 'and nothing can be switched');
select is(pg_temp.numbers(), '4 0', 'the morning: four new accounts, and nobody waits for us before the page is done');
select lives_ok(format('select public.save_welcome(%L, ''www.a.example'', ''services'', null, ''I accept'', ''v1'', null, null, null)', :'a'), 'the page with only what is needed');
select is(pg_temp.answers(:'a'), 'www.a.example / services', 'the answers are saved');
select is(pg_temp.yeses(:'a'), 'terms t', 'and one yes: boxes that weren''t ticked are no answer');
select is((select concat_ws(' / ', words, terms_version) from public.owner_yeses where account_id = :'a'), 'I accept / v1', 'with its words and the version');
select is(pg_temp.numbers(), '4 1', 'now one waits for us');
select lives_ok(format('select public.save_welcome(%L, ''www.a.example'', ''services'', null, ''I accept'', ''v1'', null, null, null)', :'a'), 'the same again');
select is(pg_temp.yeses(:'a'), 'terms t', 'is no second yes');
select lives_ok(format('select public.save_welcome(%L, null, ''clinic'', ''google'', null, null, null, null, null)', :'a'), 'the owner changes the answers');
select is(pg_temp.answers(:'a') || ', ' || pg_temp.yeses(:'a'), 'clinic / google, terms t', 'no website yet, and still one yes');
select lives_ok(format('select public.save_welcome(%L, ''d.example'', null, null, ''I accept'', ''v1'', ''Email me'', ''Send me'', ''+919876543210'')', :'d'), 'another owner ticks everything');
select is(pg_temp.answers(:'d') || ', ' || pg_temp.yeses(:'d'), 'd.example / +919876543210, terms t, email t, whatsapp t', 'three yeses and a number');
select lives_ok(format('update public.welcome_answers set whatsapp = ''+14155550100'' where account_id = %L', :'d'), 'a number of another country fits too');
update public.welcome_answers set whatsapp = '+919876543210' where account_id = :'d';

-- What the tables refuse
select is(pg_temp.try(format('select public.save_welcome(%L, ''a.example'', ''bank'', null, null, null, null, null, null)', :'a')), '23514', 'a kind that isn''t on the list');
select is(pg_temp.try(format('select public.save_welcome(%L, ''a.example/<b>'', null, null, null, null, null, null, null)', :'a')), '23514', 'a website that isn''t an address');
select is(pg_temp.try(format('select public.set_yes(%L, ''whatsapp'', true, ''Send me'', ''12345'')', :'a')), '23514', 'a number that isn''t one');
select is(pg_temp.try(format('select public.set_yes(%L, ''whatsapp'', true, ''Send me'', null)', :'a')), 'NO_NUMBER', 'a yes to WhatsApp without a number');
select is(pg_temp.try(format('select public.set_yes(%L, ''terms'', false, ''I accept'', null)', :'a')), '23514', 'taking back the Terms');

-- The switches
select public.set_yes(:'a', 'whatsapp', true, 'Send me', '+919876543210') as first_yes \gset
select is(pg_temp.answers(:'a') || ', ' || pg_temp.yeses(:'a'), 'clinic / google / +919876543210, terms t, whatsapp t', 'a yes to WhatsApp saves the number');
select is(public.set_yes(:'a', 'whatsapp', true, 'Send me', '+919876543210'), :'first_yes'::timestamptz, 'the same again keeps its moment');
select ok(public.set_yes(:'a', 'whatsapp', true, 'Send me', '+919876543211') > :'first_yes'::timestamptz, 'another number is a new yes');
select is(public.set_yes(:'a', 'whatsapp', false, 'Send me', null), null, 'a no has no moment');
select is(pg_temp.answers(:'a') || ', ' || pg_temp.yeses(:'a'), 'clinic / google, terms t, whatsapp t, whatsapp t, whatsapp f', 'it deletes the number, and the rows before stay');
select public.set_yes(:'a', 'whatsapp', false, 'Send me', null);
select public.set_yes(:'a', 'email', false, 'Email me', null);
select is((select count(*)::integer from public.owner_yeses where account_id = :'a'), 4, 'a second no, and a no without a yes, are nothing new');
update public.accounts set welcome_uses = array_fill(now(), array[20]) where id = :'d';
select is(pg_temp.try(format('select public.set_yes(%L, ''whatsapp'', true, ''Send me'', ''+919876543212'')', :'d')), 'TOO_SOON', 'the 21st change of a day is refused');
select is(pg_temp.try(format('select public.save_welcome(%L, null, null, null, null, null, null, null, null)', :'d')), 'TOO_SOON', 'for the answers too');
select is(pg_temp.try(format('select public.set_yes(%L, ''whatsapp'', false, ''Send me'', null)', :'d')), null, 'but a no always counts');
select is(pg_temp.answers(:'d'), 'd.example', 'and the number is gone');

-- Two businesses
select is(pg_temp.as_owner(:A, 'select concat_ws('' '', (select count(*) from public.welcome_answers), (select count(*) from public.owner_yeses))'), '1 4', 'an owner reads only their own answers and yeses');
select is(pg_temp.as_owner(:B, 'select concat_ws('' '', (select count(*) from public.welcome_answers), (select count(*) from public.owner_yeses))'), '0 0', 'somebody without any reads none');

-- The operator
update public.accounts set created_at = now() - interval '3 days 1 hour' where id = :'d';
select is((select string_agg(concat_ws(' ', w.email, w.website, w.kind, w.days_waiting), ', ' order by w.n)
    from public.waiting_list() with ordinality w (email, website, kind, heard_from, days_waiting, n)),
  'd@example.com d.example 3, a@example.com (no website yet) clinic 0, b@example.com (welcome page not done) 0', 'who waits, the longest first');
select is(pg_temp.try('select public.let_in(''nobody@example.com'')'), 'NOT_FOUND', 'a wrong email says so');
select is(public.let_in(' D@Example.com '), 'can start now', 'one line lets an owner in');
select is(public.let_in('d@example.com'), 'was in already', 'the same again does nothing');
select is(pg_temp.claim(:'d'), 'let_in 1 d@example.com d.example', 'one email, which knows the website');
select is(pg_temp.make_bot(:D, :'d'), '1', 'the bot can be made now');
select is(public.let_in('b@example.com'), 'can start now', 'also somebody who hasn''t done the welcome page');
select is(pg_temp.claim(:'b'), 'let_in 1 b@example.com', 'their email names no website');
select pg_temp.make_bot(:B, :'b');
select is((select count(*)::integer from public.bots b, public.resolve_bot(b.public_key) where b.account_id = :'b'), 1, 'and their bot answers, with or without that page');

-- A deleted account
update public.accounts set deleted_at = now() where id = :'a';
select is(pg_temp.as_owner(:A, 'select concat_ws('' '', (select count(*) from public.welcome_answers), (select count(*) from public.owner_yeses))'), '0 0', 'a deleted account shows nothing');
select is(concat_ws(' ', pg_temp.try(format('select public.set_yes(%L, ''email'', true, ''Email me'', null)', :'a')),
  pg_temp.try(format('select public.save_welcome(%L, null, null, null, ''I accept'', ''v1'', null, null, null)', :'a')),
  pg_temp.try('select public.let_in(''a@example.com'')')), 'NOT_FOUND NOT_FOUND NOT_FOUND', 'saves nothing, and isn''t let in');
delete from auth.users where id = :A;
select is((select count(*)::integer from public.owner_yeses where account_id = :'a') + (select count(*)::integer from public.welcome_answers where account_id = :'a'), 0,
  'and answers and yeses go with the account');

-- Links that nobody opened
insert into auth.users (id, email, created_at, confirmation_sent_at, email_confirmed_at) values
  (gen_random_uuid(), 'never@example.com', now() - interval '8 days', now() - interval '8 days', null),
  (gen_random_uuid(), 'asked-again@example.com', now() - interval '8 days', now() - interval '2 days', null),
  (gen_random_uuid(), 'let-in@example.com', now() - interval '8 days', now() - interval '8 days', null),
  (gen_random_uuid(), 'waits@example.com', now() - interval '80 days', now() - interval '80 days', now() - interval '80 days');
insert into auth.users (id, email, created_at, confirmation_sent_at, recovery_sent_at) values
  (gen_random_uuid(), 'forgot-it@example.com', now() - interval '8 days', now() - interval '8 days', now() - interval '1 hour');
select public.let_in('let-in@example.com');
select lives_ok('select public.end_expired_plans()', 'the night');
select is((select string_agg(split_part(email, '@', 1), ', ' order by email) from auth.users where email like '%-%' or email like 'never%' or email like 'waits%'),
  'asked-again, forgot-it, let-in, waits', 'deletes only a sign-in whose last link is 7 days old, never confirmed and not let in');

-- A password from before the email was confirmed
insert into auth.users (id, email, encrypted_password, confirmation_sent_at) values
  (:E, 'e@example.com', 'of a stranger', now());
update auth.users set email_confirmed_at = now(), confirmation_token = '' where id = :E;
select is((select encrypted_password::text from auth.users where id = :E), null, 'is thrown away when our link confirms it');
select is(pg_temp.as_owner(:E, 'select public.has_password()'), 'false', 'so the owner has none');
update auth.users set encrypted_password = 'my own' where id = :E;
update auth.users set last_sign_in_at = now(), confirmation_sent_at = now() where id = :E;
select is(pg_temp.as_owner(:E, 'select public.has_password()'), 'true', 'one that is chosen later stays');
insert into auth.users (id, email, encrypted_password) values (:A, 'by-hand@example.com', 'by the operator');
update auth.users set email_confirmed_at = now() where id = :A;
select is((select encrypted_password::text from auth.users where id = :A), 'by the operator', 'and so does one of a user that we make by hand, where no link went out');

-- Opening an invitation: first Supabase makes up a password, which also empties confirmation_sent_at, then it confirms
insert into auth.users (id, email, invited_at, confirmation_sent_at) values (gen_random_uuid(), 'invited@example.com', now(), now());
update auth.users set encrypted_password = 'made up', confirmation_sent_at = null where email = 'invited@example.com';
update auth.users set email_confirmed_at = now() where email = 'invited@example.com';
select is((select encrypted_password::text from auth.users where email = 'invited@example.com'), null, 'nor is one kept that Supabase made up for an invitation');

-- Changing the email, as Supabase does it: first the wish, then the change when both links are opened
insert into auth.users (id, email, email_confirmed_at, encrypted_password) values
  (gen_random_uuid(), 'stranger@example.com', now(), 'of a stranger');
select is(pg_temp.try('update auth.users set email_change = ''customer@example.com'', email_change_sent_at = now() where email = ''stranger@example.com'' returning 1'),
  'EMAIL_STAYS', 'nobody can ask for another email');
select is(pg_temp.try('update auth.users set email_change = '''', last_sign_in_at = now() where email = ''stranger@example.com'' returning 1'), '1',
  'everything else at Supabase goes on');
insert into auth.users (id, email, email_change, email_confirmed_at) values
  (gen_random_uuid(), 'asked-before@example.com', 'customer@example.com', now());
select is(pg_temp.try('update auth.users set email = ''customer@example.com'', email_change = '''' where email = ''asked-before@example.com'' returning 1'),
  'EMAIL_STAYS', 'a change that was asked for before this rule is refused too');
select is(pg_temp.try('update auth.users set email_change = '''' where email = ''asked-before@example.com'' returning 1'), '1', 'the old wish can be taken back');
select is((select count(*)::integer from auth.users where email = 'customer@example.com'), 0, 'and nobody has the email of the customer');
select is(pg_temp.try('update auth.users set email = ''right@example.com'' where email = ''stranger@example.com'' returning 1'), '1',
  'by hand an email can be corrected');
select is(pg_temp.try('update auth.users set email = ''scrambled'', email_change = ''scrambled too'', deleted_at = now() where email = ''right@example.com'' returning 1'), '1',
  'Supabase can delete a user and keep the row');

-- When Supabase doesn't let us delete a sign-in. Last, because only Supabase could take this trigger away again
create function pg_temp.refuse() returns trigger language plpgsql as $$ begin raise exception 'REFUSED'; end $$;
create trigger refuse before delete on auth.users for each row execute function pg_temp.refuse();
insert into auth.users (id, email, created_at) values (gen_random_uuid(), 'stays@example.com', now() - interval '8 days');
select public.grant_beta(:'b', 'starter', now() + interval '1 day');
update public.accounts set plan_expires_at = now() where id = :'b';
select is((select ended from public.end_expired_plans()), 1, 'the night still ends a plan whose time is over');
select is((select plan_id from public.accounts where id = :'b') || ' ' || (select count(*) from auth.users where email = 'stays@example.com'), 'free 1',
  'and only the old sign-in stays');

select * from finish();
rollback;
