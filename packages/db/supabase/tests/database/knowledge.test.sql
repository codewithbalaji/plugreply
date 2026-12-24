-- Learning a website: runs, pages, limits, and everything that can arrive twice or too late.
begin;
select plan(96);

-- Runs one statement and gives its first value, or the error.
create function pg_temp.try(statement text) returns text language plpgsql as $$
declare result text;
begin
  execute statement into result;
  return result;
exception when others then
  return case sqlstate when 'P0001' then sqlerrm else sqlstate end;
end $$;
-- One piece of text, with numbers that point in one of 1,024 directions.
create function pg_temp.piece(content text, direction integer) returns jsonb language sql as $$
  select jsonb_build_object('heading', null, 'content', content, 'token_count', 3, 'embedding',
    (select jsonb_agg((i = direction)::integer order by i) from generate_series(1, 1024) i))
$$;
create function pg_temp.pages(variadic paths text[]) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('url', 'https://a.example' || path, 'priority', 100 - i, 'blocked', false) order by i)
  from unnest(paths) with ordinality p (path, i)
$$;
create function pg_temp.page(path text) returns uuid language sql as $$
  select id from public.sources where url = 'https://a.example' || path
$$;
create function pg_temp.learn(source uuid, content text) returns void language sql as $$
  select public.replace_source_chunks(source, null, md5(content), 'test', jsonb_build_array(pg_temp.piece(content, 1)))
$$;
-- "running 1+0+0 of 3, 0 left out"
create function pg_temp.progress(job uuid) returns text language sql as $$
  select concat(status, coalesce(' ' || error, ''), ' ', done, '+', skipped, '+', failed, ' of ', total, ', ', left_out, ' left out')
  from public.jobs where id = job
$$;
create function pg_temp.source(source uuid) returns text language sql as $$
  select concat_ws(' ', status, status_reason, (select count(*) from public.chunks where source_id = source) || ' pieces',
    case when job_id is not null then 'waiting' end)
  from public.sources where id = source
$$;

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'a@example.com'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'b@example.com');
insert into public.bots (account_id, name, store_name, website_url)
select a.id, w.name, w.store, w.url from public.accounts a join (values
  ('aaaaaaaa-0000-0000-0000-000000000000'::uuid, 'a.example Help', 'a.example', 'https://www.a.example'),
  ('bbbbbbbb-0000-0000-0000-000000000000'::uuid, 'b.example Help', 'b.example', 'https://b.example')
) w (owner, name, store, url) on w.owner = a.owner_user_id;
select account_id as a, id as bot_a from public.bots where website_url = 'https://www.a.example' \gset
select account_id as b, id as bot_b from public.bots where website_url = 'https://b.example' \gset
-- A plan with small limits, so the tests stay small.
insert into public.plans select 'tiny', 'Tiny', 0, 1, 3, 3, 1, 2, 1, '{en}', true, 'none', false, false, false;
update public.accounts set plan_id = 'tiny' where id = :'a';

-- No run before the owner said that we may use the website
select is(pg_temp.try(format('select public.create_job(%L, %L, %L)', :'a', :'bot_a', 'learn_site')), 'NOT_CONFIRMED', 'a run needs the owner''s word');
select is(pg_temp.try(format('select public.confirm_website(%L, %L)', :'a', :'bot_b')), 'NOT_FOUND', 'and only for the owner''s own bot');
select public.confirm_website(:'a', :'bot_a');
select public.confirm_website(:'b', :'bot_b');
select is((select concat_ws(' ', confirmed_url, confirmed_by, confirmed_at = now()) from public.bots where id = :'bot_a'), 'https://www.a.example aaaaaaaa-0000-0000-0000-000000000000 t', 'it is kept with the address, who and when');
update public.bots set confirmed_at = now() - interval '1 day' where id = :'bot_a';
select public.confirm_website(:'a', :'bot_a');
select is((select confirmed_at from public.bots where id = :'bot_a'), now() - interval '1 day', 'a second yes for the same address doesn''t move the first one''s date');

-- Starting a run
select is(pg_temp.try(format('select public.create_job(%L, %L, %L)', :'a', :'bot_b', 'learn_site')), 'NOT_FOUND', 'an account can''t start a run for another account''s bot');
select is(pg_temp.try(format('select public.create_job(%L, %L, %L)', :'a', :'bot_a', 'learn_pdf')), '23514', 'only websites have runs');
select public.create_job(:'a', :'bot_a', 'learn_site') as job \gset
select is((select concat_ws(' ', account_id = :'a', bot_id = :'bot_a', type, status, website_url) from public.get_job(:'job')), 't t learn_site queued https://www.a.example', 'the worker sees whose run it is');
select is((select concat_ws(' ', confirmed_url, confirmed_by, confirmed_at = now() - interval '1 day') from public.jobs where id = :'job'), 'https://www.a.example aaaaaaaa-0000-0000-0000-000000000000 t', 'and the run keeps the word it was started with');
select is(pg_temp.try(format('select public.create_job(%L, %L, %L)', :'a', :'bot_a', 'learn_site')), 'JOB_RUNNING', 'a second run at the same time is refused');
select is(pg_temp.try(format('insert into public.jobs (account_id, bot_id, type) values (%L, %L, %L)', :'a', :'bot_a', 'learn_site')), '23505', 'and the table itself refuses it too');

-- From here the bot is like one made before we asked: its run goes on
update public.bots set confirmed_url = null where id = :'bot_a';

-- Saving the pages. The plan allows 3
select results_eq(
  format($$ select url from public.add_sources(%L, pg_temp.pages('/', '/shipping', '/returns', '/blog', '/about', '/') || '[{"url": "https://a.example/cart", "blocked": true}]') $$, :'job'),
  $$ values ('https://a.example/'), ('https://a.example/shipping'), ('https://a.example/returns') $$,
  'the best pages are chosen, up to the plan''s limit');
select is(pg_temp.progress(:'job'), 'running 0+1+0 of 4, 2 left out', 'the pages over the limit and the blocked one are counted');
select is(pg_temp.source(pg_temp.page('/cart')), 'skipped blocked 0 pieces', 'a page the website closes to readers is listed as blocked');
select is((select count(*)::int from public.sources where bot_id = :'bot_a'), 4, 'pages over the limit are not saved');

-- Reading them, with every message delivered twice
select pg_temp.learn(pg_temp.page('/'), 'welcome');
select pg_temp.learn(pg_temp.page('/'), 'welcome');
select is(pg_temp.source(pg_temp.page('/')), 'learned 1 pieces waiting', 'saving a page twice keeps one set of pieces');
select is(public.finish_job_step(:'job', pg_temp.page('/'), 'done'), false, 'the run goes on after the first page');
select is(public.finish_job_step(:'job', pg_temp.page('/'), 'done'), false, 'the same page again');
select is(pg_temp.progress(:'job'), 'running 1+1+0 of 4, 2 left out', 'is counted once');
select is((select count(*)::int from public.add_sources(:'job', pg_temp.pages('/', '/shipping', '/returns', '/blog'))), 2, 'finding the pages again gives only the ones still waiting');
select is(pg_temp.progress(:'job'), 'running 1+1+0 of 4, 2 left out', 'and doubles nothing');
select is((select status from public.bots where id = :'bot_a'), 'learning', 'the bot isn''t ready while a run is going');
select is(public.finish_job_step(:'job', (select id from public.sources where url = 'https://a.example/cart'), 'done'), false, 'a page that isn''t waiting in the run isn''t counted');

-- The owner removes a page while it is being read
select is(public.delete_source(:'a', pg_temp.page('/shipping')), null, 'a removed page has no file');
select is(pg_temp.progress(:'job'), 'running 1+2+0 of 4, 2 left out', 'removing a waiting page counts it as skipped');
select is(pg_temp.try(format('select pg_temp.learn(%L, %L)', pg_temp.page('/shipping'), 'late')), 'REMOVED', 'the worker can''t bring it back');
select public.set_source_status(pg_temp.page('/shipping'), 'failed', 'could_not_open');
select is(pg_temp.source(pg_temp.page('/shipping')), 'skipped removed 0 pieces', 'or change what the list says');
select is(public.finish_job_step(:'job', pg_temp.page('/shipping'), 'skipped'), false, 'or count it again');

-- The last page
select public.set_source_status(pg_temp.page('/returns'), 'failed', 'could_not_open');
select is(public.finish_job_step(:'job', pg_temp.page('/returns'), 'failed'), true, 'the last page closes the run');
select is(pg_temp.progress(:'job'), 'done 1+2+1 of 4, 2 left out', 'the run is done');
select isnt((select finished_at from public.jobs where id = :'job'), null, 'with the time it finished');
select is((select status from public.bots where id = :'bot_a'), 'ready', 'and the bot is ready');
select is((select count(*)::int from public.add_sources(:'job', pg_temp.pages('/late'))), 0, 'a late message for a closed run finds nothing to do');
select is(public.account_page_count(:'a'), 1, 'only learned pages count for the plan');
select is(pg_temp.try(format('select pg_temp.learn(%L, %L)', pg_temp.page('/returns'), 'late')), 'REMOVED', 'a page of a closed run can''t be saved late, past the limit');

-- Learning again
select is(pg_temp.try(format('select public.create_job(%L, %L, %L)', :'a', :'bot_a', 'relearn_site')), 'NOT_CONFIRMED', 'an older bot is asked at its next start');
select public.confirm_website(:'a', :'bot_a');
select is(pg_temp.try(format('select public.create_job(%L, %L, %L)', :'a', :'bot_a', 'relearn_site')), 'TOO_SOON', 'learning again within an hour is refused');
select is(pg_temp.try(format('select public.create_job(%L, %L, %L)', :'a', :'bot_a', 'learn_site')), 'TOO_SOON', 'also when it is called the first time');
update public.jobs set finished_at = now() - interval '61 minutes' where id = :'job';
update public.sources set last_learned_at = now() - interval '62 minutes' where bot_id = :'bot_a' and status = 'learned';
select public.create_job(:'a', :'bot_a', 'relearn_site') as job \gset
select results_eq(
  format($$ select url from public.add_sources(%L, pg_temp.pages('/shipping', '/faq', '/returns', '/blog')) order by url $$, :'job'),
  $$ values ('https://a.example/'), ('https://a.example/blog'), ('https://a.example/faq') $$,
  'the learned page is read again though it isn''t listed, the removed one never, and the failed one waits behind the new ones');
select is(pg_temp.progress(:'job'), 'running 0+0+0 of 3, 1 left out', 'the learned page counts toward the limit, the removed one doesn''t');
select is(pg_temp.source(pg_temp.page('/')), 'learned 1 pieces waiting', 'the old text keeps answering while the page is read again');
select public.set_source_status(pg_temp.page('/'), 'failed', 'could_not_open');
select is(pg_temp.source(pg_temp.page('/')), 'learned could_not_open 1 pieces waiting', 'and stays when the page can''t be read this time');
select public.set_source_status(pg_temp.page('/'), 'learned', null);
select is(pg_temp.source(pg_temp.page('/')), 'learned 1 pieces waiting', 'an unchanged page is simply learned');
select public.set_source_status(pg_temp.page('/faq'), 'learned', null);
select is(pg_temp.source(pg_temp.page('/faq')), 'pending 0 pieces waiting', 'a page without pieces can''t be called learned');
select public.set_source_status(pg_temp.page('/'), 'skipped', 'gone');
select is((select concat_ws(' ', pg_temp.source(id), content_hash) from public.sources where id = pg_temp.page('/')), 'skipped gone 0 pieces waiting', 'a page that is gone is forgotten');

-- A run that stops halfway
select pg_temp.learn(pg_temp.page('/faq'), 'questions');
select public.fail_job(:'job', 'daily_limit');
select is(pg_temp.progress(:'job'), 'failed daily_limit 0+0+0 of 3, 1 left out', 'a run can stop early');
select is(pg_temp.source(pg_temp.page('/blog')), 'failed daily_limit 0 pieces', 'its waiting pages say why');
select is(pg_temp.source(pg_temp.page('/faq')), 'learned 1 pieces', 'what was learned stays');
select is(public.finish_job_step(:'job', pg_temp.page('/blog'), 'done'), false, 'a late page isn''t counted in a closed run');
select public.fail_job(:'job', 'stopped');
select is((select error from public.jobs where id = :'job'), 'daily_limit', 'closing a closed run changes nothing');

-- A run that died: no sign of life for 15 minutes
select public.create_job(:'a', :'bot_a', 'relearn_site') as job \gset
select from public.add_sources(:'job', pg_temp.pages('/blog'));
alter table public.jobs disable trigger set_updated_at;
update public.jobs set updated_at = now() - interval '14 minutes' where id = :'job';
select is(pg_temp.try(format('select public.create_job(%L, %L, %L)', :'a', :'bot_a', 'relearn_site')), 'JOB_RUNNING', 'after 14 quiet minutes a run still counts');
update public.jobs set updated_at = now() - interval '16 minutes' where id = :'job';
alter table public.jobs enable trigger set_updated_at;
select public.create_job(:'a', :'bot_a', 'relearn_site') as next_job \gset
select is(pg_temp.progress(:'job'), 'failed timed_out 0+0+0 of 1, 0 left out', 'after 16 a new run closes it');
select is(pg_temp.source(pg_temp.page('/blog')), 'failed stopped 0 pieces', 'and lets its pages go');

-- The late worker of the dead run meets the new run
select from public.add_sources(:'next_job', pg_temp.pages('/blog'));
select is(public.finish_job_step(:'job', pg_temp.page('/blog'), 'done'), false, 'the old run can''t count a page of the new run');
select is(pg_temp.source(pg_temp.page('/blog')), 'pending 0 pieces waiting', 'or take it away');

-- A learned page that the website now closes to readers
select public.fail_job(:'next_job', 'stopped');
select public.create_job(:'a', :'bot_a', 'relearn_site') as job \gset
select is((select count(*)::int from public.add_sources(:'job', '[{"url": "https://a.example/faq", "blocked": true}, {"url": "https://a.example/shipping", "blocked": true}]')), 0, 'nothing is left to read');
select is(pg_temp.progress(:'job'), 'failed nothing_read 0+1+0 of 1, 0 left out', 'so the run ends');
select is(pg_temp.source(pg_temp.page('/faq')), 'skipped blocked 0 pieces', 'the blocked page is forgotten');
select is(pg_temp.source(pg_temp.page('/shipping')), 'skipped removed 0 pieces', 'a removed page stays removed');

-- A run where no page could be read
select public.create_job(:'b', :'bot_b', 'learn_site') as job \gset
select source_id as page_b from public.add_sources(:'job', '[{"url": "https://b.example/", "priority": 9}]') \gset
select public.set_source_status(:'page_b', 'failed', 'no_text');
select is(public.finish_job_step(:'job', :'page_b', 'failed'), true, 'the only page closes the run');
select is(pg_temp.progress(:'job'), 'failed nothing_read 0+0+1 of 1, 0 left out', 'which failed');
select is((select status from public.bots where id = :'bot_b'), 'learning', 'and the bot isn''t ready');
select matches(pg_temp.try(format('select public.create_job(%L, %L, %L)', :'b', :'bot_b', 'relearn_site')), '^[0-9a-f-]{36}$', 'a run that failed can be tried again at once');

-- Pages that can't be read don't keep their places for ever. Six pages, room for 3
update public.accounts set plan_id = 'tiny' where id = :'b';
create function pg_temp.next_pages(job uuid) returns text language sql as $$
  select string_agg(url, ' ' order by url) from public.add_sources(job, (
    select jsonb_agg(jsonb_build_object('url', 'https://b.example/' || path, 'priority', 1) order by i)
    from unnest('{"",1,2,3,4,5}'::text[]) with ordinality p (path, i)))
$$;
create function pg_temp.end_step(job uuid, page text, state text, reason text) returns boolean language sql as $$
  select public.set_source_status(id, state, reason) from public.sources where url = 'https://b.example/' || page;
  select public.finish_job_step(job, id, state) from public.sources where url = 'https://b.example/' || page
$$;
select id as job from public.jobs where bot_id = :'bot_b' and status = 'queued' \gset
select is(pg_temp.next_pages(:'job'), 'https://b.example/ https://b.example/1 https://b.example/2', 'the home page keeps its place though it failed before');
select from pg_temp.end_step(:'job', '', 'failed', 'could_not_open');
select from pg_temp.end_step(:'job', '1', 'failed', 'could_not_open');
select from pg_temp.end_step(:'job', '2', 'skipped', 'gone');
select public.create_job(:'b', :'bot_b', 'learn_site') as job \gset
select is(pg_temp.next_pages(:'job'), 'https://b.example/ https://b.example/3 https://b.example/4', 'pages that failed or were skipped make room for pages never tried');
select is(pg_temp.progress(:'job'), 'running 0+0+0 of 3, 3 left out', 'and are counted as left out');
select public.fail_job(:'job', 'stopped');
select public.create_job(:'b', :'bot_b', 'learn_site') as job \gset
select is(pg_temp.next_pages(:'job'), 'https://b.example/ https://b.example/3 https://b.example/4', 'pages of a run that stopped keep their places');
select public.fail_job(:'job', 'daily_limit');
select public.create_job(:'b', :'bot_b', 'learn_site') as job \gset
select is(pg_temp.next_pages(:'job'), 'https://b.example/ https://b.example/3 https://b.example/4', 'also when the day''s free AI ran out');
select public.fail_job(:'job', 'stopped');

-- Ten runs a day for one account. Store B had 5, all failed
insert into public.bots (account_id, name, store_name, website_url) values (:'b', 'Two', 'Two', 'https://b2.example')
returning id as bot_b2 \gset
select public.confirm_website(:'b', :'bot_b2');
insert into public.jobs (account_id, bot_id, type, status) select :'b', :'bot_b', 'learn_site', 'failed' from generate_series(1, 4);
select public.create_job(:'b', :'bot_b2', 'learn_site') as job \gset
select public.fail_job(:'job', 'website_closed');
select is(pg_temp.try(format('select public.create_job(%L, %L, %L)', :'b', :'bot_b', 'learn_site')), 'TOO_SOON', 'the eleventh run in a day is refused, also when all ten failed');
select is(pg_temp.try(format('select public.create_job(%L, %L, %L)', :'b', :'bot_b2', 'relearn_site')), 'TOO_SOON', 'and a second bot gives no more');
update public.jobs set created_at = now() - interval '25 hours' where id = :'job';
select matches(pg_temp.try(format('select public.create_job(%L, %L, %L)', :'b', :'bot_b', 'learn_site')), '^[0-9a-f-]{36}$', 'a run of the day before doesn''t count');

-- Two bots share one account's limit of 3 pages
insert into public.bots (account_id, name, store_name, website_url) values (:'a', 'Two', 'Two', 'https://two.example')
returning id as bot_two \gset
select public.confirm_website(:'a', :'bot_two');
select public.create_job(:'a', :'bot_a', 'learn_site') as job \gset
select from public.add_sources(:'job', pg_temp.pages('/one', '/two'));
select public.create_job(:'a', :'bot_two', 'learn_site') as job_two \gset
select is((select count(*)::int from public.add_sources(:'job_two', '[{"url": "https://two.example/"}, {"url": "https://two.example/x"}]')), 1, 'pages waiting in another run take up the limit too');
select is(pg_temp.try(format('select public.delete_source(%L, %L)', :'b', pg_temp.page('/one'))), 'NOT_FOUND', 'an account can''t remove another account''s page');
select is(public.finish_job_step(:'job_two', pg_temp.page('/one'), 'done'), false, 'a run can''t count another bot''s page');

-- The business's name
select public.name_business(:'bot_a', E'  Kaveri \n Crafts  ');
select is((select store_name || ' / ' || name from public.bots where id = :'bot_a'), 'Kaveri Crafts / Kaveri Crafts Help', 'the real name replaces the website address');
select public.name_business(:'bot_a', 'Other');
select is((select store_name from public.bots where id = :'bot_a'), 'Kaveri Crafts', 'once');
update public.bots set name = 'Asha' where id = :'bot_b';
select public.name_business(:'bot_b', '   ');
select is((select store_name || ' / ' || name from public.bots where id = :'bot_b'), 'b.example / Asha', 'an empty name is ignored');
select public.name_business(:'bot_b', repeat('long ', 50));
select is((select char_length(store_name) || ' / ' || name from public.bots where id = :'bot_b'), '59 / Asha', 'a long one is cut, and the name the owner chose stays');

-- Paused stays paused
update public.bots set status = 'paused' where id = :'bot_a';
select pg_temp.learn(pg_temp.page('/one'), 'one');
select from public.finish_job_step(:'job', pg_temp.page('/one'), 'done');
select public.delete_source(:'a', pg_temp.page('/two'));
select is(pg_temp.progress(:'job'), 'done 1+1+0 of 2, 0 left out', 'removing the last waiting page closes the run');
select is((select status from public.bots where id = :'bot_a'), 'paused', 'a paused bot stays paused');

-- Another website, while no page is learned
insert into public.bots (account_id, name, store_name, website_url, allowed_domains)
values (:'a', 'Old Shop Help', 'Old Shop', 'https://www.old.example', '{old.example,extra.example}')
returning id as bot_c \gset
select public.confirm_website(:'a', :'bot_c');
insert into public.sources (account_id, bot_id, type, url, status) values (:'a', :'bot_c', 'page', 'https://www.old.example/', 'failed');
insert into public.jobs (account_id, bot_id, type) values (:'a', :'bot_c', 'learn_site') returning id as job \gset
select is(pg_temp.try(format('select public.change_website(%L, %L, %L)', :'a', :'bot_c', 'new.example')), 'JOB_RUNNING', 'the address can''t change while a run is going');
alter table public.jobs disable trigger set_updated_at;
update public.jobs set updated_at = now() - interval '16 minutes' where id = :'job';
alter table public.jobs enable trigger set_updated_at;
select is(pg_temp.try(format('select public.change_website(%L, %L, %L)', :'b', :'bot_c', 'new.example')), 'NOT_FOUND', 'an account can''t change another account''s bot');
update public.bots set first_seen_at = now(), last_seen_at = now() where id = :'bot_c';
select public.change_website(:'a', :'bot_c', 'www.new.example');
select is((select num_nulls(first_seen_at, last_seen_at) from public.bots where id = :'bot_c'), 2, 'the bot isn''t live on the new website yet');
select is((select concat_ws(' / ', website_url, allowed_domains, store_name, name) from public.bots where id = :'bot_c'), 'https://www.new.example / {new.example,extra.example} / new.example / new.example Help', 'the new address replaces the old one and its names');
select is((select count(*)::int from public.sources where bot_id = :'bot_c'), 0, 'the old website''s pages are gone');
select is(pg_temp.progress(:'job'), 'cancelled 0+0+0 of 0, 0 left out', 'a run that died is closed');
select is((select count(*)::int from public.add_sources(:'job', '[{"url": "https://www.old.example/"}]')), 0, 'so its late worker can''t bring them back');
update public.jobs set created_at = now() - interval '25 hours' where account_id = :'a'; -- room for one more today
insert into public.jobs (account_id, bot_id, type, status, finished_at) values (:'a', :'bot_c', 'learn_site', 'done', now());
select is(pg_temp.try(format('select public.create_job(%L, %L, %L)', :'a', :'bot_c', 'learn_site')), 'NOT_CONFIRMED', 'another address asks again');
select public.confirm_website(:'a', :'bot_c');
select is(pg_temp.try(format('select public.create_job(%L, %L, %L)', :'a', :'bot_c', 'learn_site')), 'TOO_SOON', 'the same website waits an hour after a run that worked');
select public.change_website(:'a', :'bot_c', 'www.newer.example');
select public.confirm_website(:'a', :'bot_c');
select matches(pg_temp.try(format('select public.create_job(%L, %L, %L)', :'a', :'bot_c', 'learn_site')), '^[0-9a-f-]{36}$', 'another website doesn''t');
select public.fail_job(id, 'stopped') from public.jobs where bot_id = :'bot_c' and status = 'queued';
select public.change_website(:'a', :'bot_c', 'www.last.example');
select public.confirm_website(:'a', :'bot_c');
select is((select count(*)::int from public.jobs where bot_id = :'bot_c' and confirmed_url = 'https://www.newer.example' and confirmed_by is not null and confirmed_at is not null), 1, 'the word for an earlier address stays with its run');
insert into public.sources (account_id, bot_id, type, url, status) values (:'a', :'bot_c', 'page', 'https://www.new.example/', 'learned');
select is(pg_temp.try(format('select public.change_website(%L, %L, %L)', :'a', :'bot_c', 'other.example')), 'HAS_PAGES', 'after a page is learned the address stays');
select is((select website_url from public.bots where id = :'bot_c'), 'https://www.last.example', 'and nothing changed');
delete from public.sources where bot_id = :'bot_c';
update public.bots set allowed_domains = '{x.example,y.example,z.example}' where id = :'bot_c'; -- without its own website
select is(pg_temp.try(format('select public.change_website(%L, %L, %L)', :'a', :'bot_c', 'www.next.example')), 'LIMIT_REACHED', 'with three other addresses there is no place for a new website');
select is((select concat_ws(' / ', website_url, allowed_domains) from public.bots where id = :'bot_c'), 'https://www.last.example / {x.example,y.example,z.example}', 'and nothing changed');
update public.bots set allowed_domains = '{x.example,y.example}' where id = :'bot_c';
select public.change_website(:'a', :'bot_c', 'www.next.example');
select is((select allowed_domains::text from public.bots where id = :'bot_c'), '{x.example,y.example,next.example}', 'a new website joins the list when the old one isn''t there');

-- A deleted account
update public.accounts set deleted_at = now() where id = :'b';
select is(pg_temp.try(format('select public.create_job(%L, %L, %L)', :'b', :'bot_b', 'learn_site')), 'NOT_FOUND', 'a deleted account can''t start a run');

select * from finish();
rollback;
