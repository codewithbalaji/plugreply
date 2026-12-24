-- Two stores that must never touch each other. Each check runs with that owner's own sign-in.
begin;
select plan(46);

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

insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'a@example.com', '{"full_name":"Priya"}'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'b@example.com', json_build_object('full_name', repeat('x', 200)));
create temp table t as select
  (select id from public.accounts where owner_user_id = 'aaaaaaaa-0000-0000-0000-000000000000') as a,
  (select id from public.accounts where owner_user_id = 'bbbbbbbb-0000-0000-0000-000000000000') as b;
\set A '\'aaaaaaaa-0000-0000-0000-000000000000\'::uuid'
\set B '\'bbbbbbbb-0000-0000-0000-000000000000\'::uuid'

-- Signing up
select is((select plan_id || ':' || plan_source from public.accounts where id = (select a from t)), 'free:default', 'a new owner gets a free account');
select is((select name from public.accounts where id = (select a from t)), 'Priya', 'with the name from the sign-in');
select is((select char_length(name) from public.accounts where id = (select b from t)), 80, 'a very long name is cut, not refused');

-- Plans
select is((select string_agg(id, ' ' order by price_inr_paise) from public.plans), 'free starter growth', 'the three plans are there');
select is(pg_temp.run(null, 'select * from public.plans'), '3 rows', 'signed-out visitors can read the plans');
select is(pg_temp.run(null, 'select * from public.accounts'), 'refused', 'signed-out visitors can''t read accounts');
select is(pg_temp.run(null, 'select * from public.bots'), 'refused', 'signed-out visitors can''t read bots');
select is(pg_temp.run(null, 'select public.my_account_id()'), 'refused', 'signed-out visitors can''t call functions');
select is(pg_temp.run(:A, 'update public.plans set max_bots = 99'), 'refused', 'an owner can''t change a plan');

-- Creating a bot
select is(pg_temp.run(:A, format($$insert into public.bots (account_id, name, store_name, website_url, allowed_domains)
  values (%L, 'A Help', 'A', 'https://a.example', '{"https://WWW.A.example:443/shop?x=1", "a.example", "staging.a.example"}')$$, (select a from t))),
  '1 rows', 'Store A creates a bot');
select is(pg_temp.run(:B, format($$insert into public.bots (account_id, name, store_name, website_url)
  values (%L, 'B Help', 'B', 'https://b.example')$$, (select b from t))), '1 rows', 'Store B creates a bot');
select is((select allowed_domains from public.bots where store_name = 'A'), '{a.example,staging.a.example}', 'website addresses are cleaned and not repeated');
select matches((select public_key from public.bots where store_name = 'A'), '^pk_[0-9a-f]{36}$', 'the bot gets a public key');
select is(pg_temp.run(:A, format($$insert into public.bots (account_id, name, store_name, website_url)
  values (%L, 'A Two', 'A2', 'https://a2.example')$$, (select a from t))), 'LIMIT_REACHED', 'a second bot on Free is refused');
update public.accounts set plan_id = 'growth' where id = (select a from t);
select is(pg_temp.run(:A, format($$insert into public.bots (account_id, name, store_name, website_url, languages)
  values (%L, 'A Two', 'A2', 'https://a2.example', '{en,ta,fr}')$$, (select a from t))), '1 rows', 'a second bot on Growth is fine');
select is((select languages from public.bots where store_name = 'A2'), '{en,ta}', 'languages the plan doesn''t have are dropped');
update public.accounts set plan_id = 'free' where id = (select a from t);

-- Bad website addresses, sent straight to the database
select is(pg_temp.run(:A, format($$insert into public.bots (account_id, name, store_name, website_url)
  values (%L, 'Bad', 'Bad', 'javascript:alert(1)')$$, (select a from t))), '23514', 'a website must be https');
select is(pg_temp.run(:A, format($$insert into public.bots (account_id, name, store_name, website_url)
  values (%L, 'Bad', 'Bad', 'https://a.example/path')$$, (select a from t))), '23514', 'a website has no path');
select is(pg_temp.run(:A, $$update public.bots set allowed_domains = '{a.example,b.example,c.example,d.example}'$$), '23514', 'a fourth website address is refused');
select is(pg_temp.run(:A, $$update public.bots set allowed_domains = '{"a.example; script-src *"}'$$), 'INVALID_WEBSITE', 'nothing can be added to the security header');
select is(pg_temp.run(:A, $$update public.bots set allowed_domains = '{NULL}'$$), 'INVALID_WEBSITE', 'an empty website address is refused');
select is(pg_temp.run(:A, $$update public.bots set allowed_domains = '{}'$$), 'LAST_WEBSITE', 'the last website address stays');
update public.bots set first_seen_at = now(), last_seen_at = now() where store_name = 'A';
select is(pg_temp.run(:A, $$update public.bots set allowed_domains = '{new.example,staging.a.example,a.example}' where store_name = 'A'$$), '1 rows', 'an owner adds a website address');
select is((select num_nulls(first_seen_at, last_seen_at) from public.bots where store_name = 'A'), 0, 'and the bot stays live');
update public.bots set allowed_domains = '{a.example,new.example}' where store_name = 'A';
select is((select concat_ws(' ', first_seen_at is null, last_seen_at is null) from public.bots where store_name = 'A'), 'f t', 'without one of them, the button has to be seen again, and that isn''t the first time');

-- Reading
select is(pg_temp.run(:A, 'select * from public.accounts'), '1 rows', 'Store A reads one account');
select is(pg_temp.run(:A, format('select * from public.accounts where id = %L', (select b from t))), '0 rows', 'not Store B''s');
select is(pg_temp.run(:B, 'select * from public.bots'), '1 rows', 'Store B reads only its own bot');
select is(pg_temp.run(:A, format('select * from public.bots where account_id = %L', (select b from t))), '0 rows', 'Store A can''t read Store B''s bot');

-- Writing to the other store
select is(pg_temp.run(:A, format($$insert into public.bots (account_id, name, store_name, website_url)
  values (%L, 'Bad', 'Bad', 'https://bad.example')$$, (select b from t))), 'refused', 'Store A can''t add a bot to Store B');
select is(pg_temp.run(:A, format($$update public.bots set name = 'Bad' where account_id = %L$$, (select b from t))), '0 rows', 'or change Store B''s bot');
select is(pg_temp.run(:A, format($$update public.accounts set name = 'Bad' where id = %L$$, (select b from t))), '0 rows', 'or change Store B''s account');

-- The tick box "This is my website, or I'm allowed to use it for my bot" can't be skipped
select is((select count(*)::int from public.bots where confirmed_url is not null and account_id in ((select a from t), (select b from t))), 0, 'a bot made in the browser isn''t confirmed');
select is(pg_temp.run(:A, format($$insert into public.bots (account_id, name, store_name, website_url, confirmed_url)
  values (%L, 'Bad', 'Bad', 'https://a3.example', 'https://a3.example')$$, (select a from t))), 'refused', 'and can''t say that it is');
select is(pg_temp.run(:A, 'update public.bots set confirmed_url = website_url'), 'refused', 'also not later');
select is(pg_temp.run(:A, $$update public.bots set website_url = 'https://a4.example'$$), 'refused', 'or move to another address without the question');

-- Own rows, forbidden columns
select is(pg_temp.run(:A, $$update public.accounts set name = 'New'$$), '1 rows', 'an owner can change their name');
select is(pg_temp.run(:A, $$update public.accounts set plan_id = 'growth'$$), 'refused', 'but not the plan');
select is(pg_temp.run(:A, $$update public.accounts set plan_source = 'beta'$$), 'refused', 'or where the plan came from');
select is(pg_temp.run(:A, 'update public.accounts set plan_expires_at = null'), 'refused', 'or when it ends');
select is(pg_temp.run(:A, format('update public.bots set account_id = %L', (select b from t))), 'refused', 'a bot can''t move to another store');
select is(pg_temp.run(:A, $$update public.bots set status = 'ready'$$), 'refused', 'or change its status');
select is(pg_temp.run(:A, $$update public.bots set public_key = 'pk_x'$$), 'refused', 'or its public key');
select is(pg_temp.run(:A, 'delete from public.bots'), 'refused', 'or be deleted from the browser');

-- Leaving
update public.accounts set deleted_at = now() where id = (select a from t);
select is(pg_temp.run(:A, 'select * from public.bots'), '0 rows', 'a deleted account reads no bots');
delete from auth.users where id = :B;
select is((select count(*)::int from public.bots where store_name = 'B'), 0, 'deleting the sign-in user deletes the account and its bots');

select * from finish();
rollback;
