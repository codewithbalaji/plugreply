-- A website that asks us to slow down: the whole run waits, goes on with the unread pages, or stops.
begin;
select plan(66);

-- "running refusals 1 waits 1 waiting 60s"
create function pg_temp.state(job uuid) returns text language sql as $$
  select concat_ws(' ', status, error, 'refusals ' || refusals, 'waits ' || pauses,
    'waiting ' || extract(epoch from paused_until - now())::integer || 's')
  from public.jobs where id = job
$$;
create function pg_temp.round(job uuid) returns text language sql as $$
  select concat_ws(' ', round, seconds_left) from public.get_round(job)
$$;
create function pg_temp.pages(variadic paths text[]) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('url', 'https://w.example/' || path, 'priority', 100 - i) order by i)
  from unnest(paths) with ordinality p (path, i)
$$;
-- The paths of the pages a run gives, in its order.
create function pg_temp.given(job uuid, pages jsonb) returns text language sql as $$
  select string_agg(replace(url, 'https://w.example/', '/'), ' ' order by place)
  from public.add_sources(job, pages) with ordinality s (id, url, place)
$$;
-- The worker reads a page, or can't, and counts it. 'gone' is a 404.
create function pg_temp.step(job uuid, path text, outcome text) returns boolean language plpgsql as $$
declare v_source uuid := (select id from public.sources where url = 'https://w.example/' || path);
begin
  if outcome = 'done' then
    perform public.replace_source_chunks(v_source, null, md5(path), 'test', jsonb_build_array(jsonb_build_object(
      'heading', null, 'content', 'words', 'token_count', 1, 'embedding',
      (select jsonb_agg((i = 1)::integer) from generate_series(1, 1024) i))));
  elsif outcome = 'gone' then
    perform public.set_source_status(v_source, 'skipped', 'gone');
  else
    perform public.set_source_status(v_source, 'failed', 'could_not_open');
  end if;
  return public.finish_job_step(job, v_source, case outcome when 'gone' then 'skipped' else outcome end);
end $$;
create function pg_temp.next_run(account uuid, bot uuid) returns text language plpgsql as $$
begin
  return public.create_job(account, bot, 'learn_site');
exception when others then
  return sqlerrm;
end $$;
-- An hour passes.
create function pg_temp.an_hour_later() returns void language sql as $$
  update public.jobs set finished_at = finished_at - interval '61 minutes';
  update public.sources set last_learned_at = last_learned_at - interval '61 minutes';
$$;

insert into auth.users (id, email) values ('cccccccc-0000-0000-0000-000000000000', 'w@example.com');
select id as w from public.accounts where owner_user_id = 'cccccccc-0000-0000-0000-000000000000' \gset
insert into public.plans select 'ten', 'Ten', 0, 1, 3, 10, 1, 2, 1, '{en}', true, 'none', false, false, false;
update public.accounts set plan_id = 'ten' where id = :'w';
insert into public.bots (account_id, name, store_name, website_url) values (:'w', 'Wait', 'Wait', 'https://w.example') returning id as bot \gset
insert into public.bots (account_id, name, store_name, website_url) values (:'w', 'Two', 'Two', 'https://two.example') returning id as bot_two \gset
update public.bots set confirmed_url = website_url where account_id = :'w';

-- Refused before a page was found: 1, 2, then 4 minutes, and the 4th refusal ends the run
select public.create_job(:'w', :'bot', 'learn_site') as job \gset
select is(pg_temp.round(:'job'), '0', 'a new run is in round 0 and doesn''t wait');
select is(public.pause_job(:'job', 0, 0), 60, 'the first wait is a minute, also when the website names no time');
select is(pg_temp.state(:'job'), 'queued refusals 1 waits 1 waiting 60s', 'the owner can see it');
select is(public.pause_job(:'job', 0, 30), null, 'a second refusal at the same moment starts no wait');
select is(pg_temp.state(:'job'), 'queued refusals 1 waits 1 waiting 60s', 'and changes nothing');
select is(pg_temp.round(:'job'), '1 60', 'the worker sees the new round and the seconds left');
select is(public.resume_job(:'job', 0), false, 'a message of an older round can''t end the wait');
select is(public.resume_job(:'job', 1), true, 'the wake-up does');
select is(public.resume_job(:'job', 1), false, 'once');
select is(pg_temp.state(:'job'), 'queued refusals 1 waits 1', 'then the run doesn''t wait any more');
select is(public.pause_job(:'job', 1, 45), 120, 'the second wait is 2 minutes');
select from public.resume_job(:'job', 2);
select is(public.pause_job(:'job', 2, 0), 240, 'the third is 4');
select from public.resume_job(:'job', 3);
select is(public.pause_job(:'job', 3, 0), null, 'the 4th refusal starts none');
select is(pg_temp.state(:'job'), 'failed refused refusals 4 waits 3', 'and ends the run with its reason');
select is(pg_temp.round(:'job'), null, 'a run that has ended has no round');
select is(public.pause_job(:'job', 3, 0), null, 'and can''t wait');
select is(pg_temp.next_run(:'w', :'bot'), 'TOO_SOON', 'after a refusal the website rests for an hour');

-- Too long
select pg_temp.an_hour_later();
select public.create_job(:'w', :'bot', 'learn_site') as job \gset
select is(public.pause_job(:'job', 0, 301), null, 'more than 5 minutes is too long');
select is(pg_temp.state(:'job'), 'failed refused refusals 1 waits 0', 'so the run ends at once');

-- Halfway
select pg_temp.an_hour_later();
select public.create_job(:'w', :'bot', 'learn_site') as job \gset
select is(pg_temp.given(:'job', pg_temp.pages('', '1', '2', '3', '4', '5', '6', '7')), '/ /1 /2 /3 /4 /5 /6 /7', 'a run with 8 pages');
alter table public.jobs disable trigger set_updated_at;
update public.jobs set updated_at = now() - interval '14 minutes' where id = :'job';
alter table public.jobs enable trigger set_updated_at;
select is(public.pause_job(:'job', 0, 300), 300, '5 minutes is the longest wait');
select is((select updated_at from public.jobs where id = :'job'), now(), 'starting to wait is a sign of life');
select is(pg_temp.next_run(:'w', :'bot'), 'JOB_RUNNING', 'so no second run can start meanwhile');
select is(pg_temp.step(:'job', '', 'done'), false, 'a visit that was on its way still counts');
select is(pg_temp.state(:'job'), 'running refusals 1 waits 1 waiting 300s', 'but the wait goes on');
select from public.resume_job(:'job', 1);
select is(pg_temp.given(:'job', '[]'), '/1 /2 /3 /4 /5 /6 /7', 'after the wait the run gives the unread pages');
select from pg_temp.step(:'job', '1', 'done');
select is(pg_temp.state(:'job'), 'running refusals 0 waits 1', 'a page that was read sets the count back');
select from pg_temp.step(:'job', '2', 'failed');
select from pg_temp.step(:'job', '3', 'refused');
select from pg_temp.step(:'job', '4', 'refused');
select is(pg_temp.step(:'job', '5', 'refused'), false, 'the website says no to 3 pages');
select is(pg_temp.step(:'job', '6', 'refused'), true, 'the 4th in a row ends the run');
select is(pg_temp.state(:'job'), 'failed refused refusals 4 waits 1', 'as refused');
select is((select concat_ws(' ', done, skipped, failed, total) from public.jobs where id = :'job'), '2 0 5 8', 'done holds the pages read in this run, each once');
select is((select concat_ws(' ', status, status_reason) from public.sources where url = 'https://w.example/7'), 'failed stopped', 'the page we didn''t reach says so');

-- The next run starts with the others
select pg_temp.an_hour_later();
select public.create_job(:'w', :'bot', 'learn_site') as job \gset
select is(pg_temp.given(:'job', pg_temp.pages('', '1', '2', '3', '4', '5', '6', '7')), '/7 /2 /3 /4 /5 /6', 'the next run leaves the pages we just read alone, and those we couldn''t read go last');
select is(public.pause_job(:'job', 0, 0), 60, 'it waits once');
select pg_temp.step(:'job', path, 'done') from unnest('{2,3,4,5,6}'::text[]) path;
select is(pg_temp.step(:'job', '7', 'done'), true, 'and its last page was on its way');
select is(pg_temp.state(:'job'), 'done refusals 1 waits 1', 'a run that is done doesn''t wait');

-- After a complete run
select pg_temp.an_hour_later();
select public.create_job(:'w', :'bot', 'learn_site') as job \gset
select is(pg_temp.given(:'job', pg_temp.pages('', '1', 'new')), '/new / /1 /7 /2 /3 /4 /5 /6', 'every page is read again, the new one first');
select from public.pause_job(:'job', 0, 0);
select public.fail_job(:'job', 'stopped');
select is(pg_temp.state(:'job'), 'failed stopped refusals 1 waits 1', 'a run that is stopped doesn''t wait');

-- Everything was read by runs that ended early
update public.sources set last_learned_at = now() where bot_id = :'bot' and status = 'learned';
select public.create_job(:'w', :'bot', 'learn_site') as job \gset
select is(pg_temp.given(:'job', pg_temp.pages('', '1')), null, 'nothing is left to read');
select is(pg_temp.state(:'job'), 'done refusals 0 waits 0', 'so the run is done, not failed');

-- Six waits in one run, with pages read in between
create function pg_temp.wait_and_read(job uuid, round integer) returns integer language plpgsql as $$
declare v_wait integer := public.pause_job(job, round, 0);
begin
  perform public.resume_job(job, round + 1);
  update public.jobs set refusals = 0 where id = job;
  return v_wait;
end $$;
select pg_temp.an_hour_later();
select public.create_job(:'w', :'bot', 'learn_site') as job \gset
select is((select array_agg(pg_temp.wait_and_read(:'job', i)) from generate_series(0, 5) i), '{60,60,60,60,60,60}', 'a run may wait 6 times');
select is(public.pause_job(:'job', 6, 0), null, 'not 7');
select is(pg_temp.state(:'job'), 'failed refused refusals 1 waits 6', 'then it ends as refused');

-- Typing the same address again is no way around the hour
select public.create_job(:'w', :'bot_two', 'learn_site') as job \gset
select from public.pause_job(:'job', 0, 301);
select public.change_website(:'w', :'bot_two', 'two.example');
select is(pg_temp.next_run(:'w', :'bot_two'), 'TOO_SOON', 'the same address still rests');
select public.change_website(:'w', :'bot_two', 'www.two.example');
select public.confirm_website(:'w', :'bot_two');
select is(pg_temp.next_run(:'w', :'bot_two'), 'TOO_SOON', 'also with www');
select public.change_website(:'w', :'bot_two', 'other.example');
select public.confirm_website(:'w', :'bot_two');
select public.create_job(:'w', :'bot_two', 'learn_site') as job \gset
select is(pg_temp.round(:'job'), '0', 'another website starts at once');
select from public.pause_job(:'job', 0, 0);
alter table public.jobs disable trigger set_updated_at;
update public.jobs set updated_at = now() - interval '16 minutes' where id = :'job';
alter table public.jobs enable trigger set_updated_at;
select public.change_website(:'w', :'bot_two', 'www.other.example');
select is(pg_temp.state(:'job'), 'cancelled refusals 1 waits 1', 'a waiting run that died is closed and doesn''t wait');

-- Another day. Four important pages always say no, and don't stop the others from being read
select pg_temp.an_hour_later();
update public.jobs set created_at = now() - interval '25 hours';
delete from public.sources where account_id = :'w';
select public.create_job(:'w', :'bot', 'learn_site') as job \gset
select is(pg_temp.given(:'job', pg_temp.pages('', 'a', 'b', 'c', 'd', 'e', 'f')), '/ /a /b /c /d /e /f', 'a run with 4 closed pages near the top');
select from pg_temp.step(:'job', '', 'done');
select pg_temp.step(:'job', path, 'refused') from unnest('{a,b,c,d}'::text[]) path;
select is(pg_temp.state(:'job'), 'failed refused refusals 4 waits 0', 'which end it');
select pg_temp.an_hour_later();
select public.create_job(:'w', :'bot', 'learn_site') as job \gset
select is(pg_temp.given(:'job', pg_temp.pages('', 'a', 'b', 'c', 'd', 'e', 'f')), '/e /f /a /b /c /d', 'the next run starts with the pages never tried');
select pg_temp.step(:'job', path, 'done') from unnest('{e,f}'::text[]) path;
select pg_temp.step(:'job', path, 'refused') from unnest('{a,b,c,d}'::text[]) path;
select is(pg_temp.state(:'job'), 'done refusals 4 waits 0', 'and is complete');
select pg_temp.an_hour_later();
select public.create_job(:'w', :'bot', 'learn_site') as job \gset
select is(pg_temp.given(:'job', pg_temp.pages('', 'a', 'b', 'c', 'd', 'e', 'f')), '/ /e /f /a /b /c /d', 'closed pages go behind the learned ones too, or those would never be read again');

-- In a row: an ordinary answer in between counts, a page the owner removes doesn't
select pg_temp.step(:'job', path, 'refused') from unnest('{a,b,c}'::text[]) path;
select is(pg_temp.state(:'job'), 'running refusals 3 waits 0', '3 refusals');
select public.delete_source(:'w', (select id from public.sources where url = 'https://w.example/f'));
select is(pg_temp.state(:'job'), 'running refusals 3 waits 0', 'a page the owner removes says nothing about the website');
select from pg_temp.step(:'job', 'e', 'gone');
select is(pg_temp.state(:'job'), 'running refusals 0 waits 0', 'a page that is gone means the website lets us in');
select public.fail_job(:'job', 'stopped');

-- Pages learned by a run that ended early are left alone for a day
update public.sources set last_learned_at = now() - interval '23 hours' where url = 'https://w.example/';
update public.jobs set finished_at = now() - interval '2 days' where account_id = :'w' and status = 'done';
select public.create_job(:'w', :'bot', 'learn_site') as job \gset
select is(pg_temp.given(:'job', pg_temp.pages('')), null, 'a page we read 23 hours ago is left alone');
update public.jobs set finished_at = now() - interval '2 days' where account_id = :'w' and status = 'done';
update public.sources set last_learned_at = now() - interval '25 hours' where url = 'https://w.example/';
select public.create_job(:'w', :'bot', 'learn_site') as job \gset
select is(pg_temp.given(:'job', pg_temp.pages('')), '/', 'after 25 hours it is read again');
select public.fail_job(:'job', 'stopped');

-- One page that asks us to wait again and again goes behind the others
delete from public.sources where account_id = :'w';
select public.create_job(:'w', :'bot', 'learn_site') as job \gset
select is(pg_temp.given(:'job', pg_temp.pages('', 'slow', 'x')), '/ /slow /x', 'a run with a page that asks us to wait');
select id as slow from public.sources where url = 'https://w.example/slow' \gset
select is(public.pause_job(:'job', 0, 0, :'slow'), 60, 'once');
select from public.resume_job(:'job', 1);
select is(pg_temp.given(:'job', '[]'), '/ /slow /x', 'keeps its place');
select is(public.pause_job(:'job', 1, 0, :'slow'), 120, 'and again');
select from public.resume_job(:'job', 2);
select is(pg_temp.given(:'job', '[]'), '/ /x /slow', 'goes last');
select public.fail_job(:'job', 'stopped');
select public.create_job(:'w', :'bot', 'learn_site') as job \gset
select is(pg_temp.given(:'job', pg_temp.pages('', 'slow', 'x')), '/ /x /slow', 'also in the next run');
select public.fail_job(:'job', 'stopped');

-- A website of one page that says no
delete from public.sources where account_id = :'w';
select public.create_job(:'w', :'bot', 'learn_site') as job \gset
select is(pg_temp.given(:'job', pg_temp.pages('')), '/', 'a website of one page');
select is(pg_temp.step(:'job', '', 'refused'), true, 'says no');
select is(pg_temp.state(:'job'), 'failed refused refusals 1 waits 0', 'so the run is refused, not nothing_read');

select * from finish();
rollback;
