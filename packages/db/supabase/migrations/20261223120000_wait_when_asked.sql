-- When a website asks us to slow down, the whole run waits and then goes on (pause_job).
alter table public.jobs
  add column paused_until timestamptz, -- null when not waiting
  add column refusals integer not null default 0, -- in a row
  add column pauses integer not null default 0; -- also the number of the round

-- Closes a run early. What was learned stays. Does nothing when the run is already closed.
create or replace function public.fail_job(p_job_id uuid, p_error text, p_detail text default null)
returns void
language plpgsql security definer set search_path = public as $$
declare v_bot uuid;
begin
  perform from public.accounts
  where id = (select account_id from public.jobs where id = p_job_id) for no key update;

  update public.jobs
  set status = 'failed', error = p_error, error_detail = p_detail, finished_at = now(),
    paused_until = null
  where id = p_job_id and status in ('queued', 'running')
  returning bot_id into v_bot;
  if not found then
    return;
  end if;

  update public.sources
  set job_id = null,
    status = case when status = 'pending' then 'failed' else status end,
    status_reason = case
      when status <> 'pending' then status_reason
      when p_error = 'daily_limit' then 'daily_limit'
      else 'stopped'
    end
  where job_id = p_job_id;
  perform public.refresh_bot(v_bot);
end $$;
revoke all on function public.fail_job(uuid, text, text) from public, anon, authenticated;

create or replace function public.create_job(p_account_id uuid, p_bot_id uuid, p_type text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_updated timestamptz;
begin
  perform public.lock_account(p_account_id, p_bot_id);

  select id, updated_at into v_id, v_updated from public.jobs
  where bot_id = p_bot_id and status in ('queued', 'running');
  if found then
    if v_updated >= now() - interval '15 minutes' then
      raise exception 'JOB_RUNNING';
    end if;
    perform public.fail_job(v_id, 'timed_out');
  end if;

  -- All businesses share one day of free AI, so one account may not use it up:
  -- an hour's rest after a run that worked, and 10 runs a day for the account, whatever their result.
  -- A website that refused us gets the hour's rest too.
  if exists (
    select from public.jobs
    where bot_id = p_bot_id and (status = 'done' or (status = 'failed' and error = 'refused'))
      and finished_at > now() - interval '1 hour'
  ) or (
    select count(*) from public.jobs j join public.bots b on b.id = j.bot_id
    where b.account_id = p_account_id and j.created_at > now() - interval '24 hours'
  ) >= 10 then
    raise exception 'TOO_SOON';
  end if;

  insert into public.jobs (account_id, bot_id, type) values (p_account_id, p_bot_id, p_type)
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.create_job(uuid, uuid, text) from public, anon, authenticated;

-- Which round a run is in, and the seconds it still has to wait: null when it isn't waiting.
-- Nothing at all when the run has ended.
create or replace function public.get_round(p_job_id uuid)
returns table (round integer, seconds_left integer)
language sql stable security definer set search_path = public as $$
  select pauses, case when paused_until is not null
    then greatest(ceil(extract(epoch from paused_until - now())), 0)::integer end
  from public.jobs
  where id = p_job_id and status in ('queued', 'running')
$$;
revoke all on function public.get_round(uuid) from public, anon, authenticated;

-- The website asked us to slow down: the whole run waits, at least 1, 2, then 4 minutes, and a new
-- round starts. Returns the seconds to wait. Null when another message of this round did it already,
-- and when the run ends here: refused 4 times in a row, waited 6 times, or asked for over 5 minutes.
-- A page (p_source_id) that is refused again right after a wait goes behind the others: perhaps only it is closed.
create or replace function public.pause_job(
  p_job_id uuid, p_round integer, p_seconds integer, p_source_id uuid default null)
returns integer
language plpgsql security definer set search_path = public as $$
declare v_refusals integer; v_wait integer;
begin
  perform from public.accounts
  where id = (select account_id from public.jobs where id = p_job_id) for no key update;

  update public.jobs set refusals = refusals + 1
  where id = p_job_id and pauses = p_round and status in ('queued', 'running')
  returning refusals into v_refusals;
  if not found then
    return null;
  end if;
  update public.sources set priority = priority - 1000
  where id = p_source_id and job_id = p_job_id and priority >= 0 and v_refusals > 1;
  if v_refusals >= 4 or p_round >= 6 or p_seconds > 300 then
    perform public.fail_job(p_job_id, 'refused');
    return null;
  end if;

  v_wait := greatest(p_seconds, 60 * 2 ^ (v_refusals - 1));
  update public.jobs
  set pauses = pauses + 1, paused_until = now() + make_interval(secs => v_wait)
  where id = p_job_id;
  return v_wait;
end $$;
revoke all on function public.pause_job(uuid, integer, integer, uuid) from public, anon, authenticated;

-- Ends the wait. True only for the first message that asks, so one that arrives twice does nothing.
create or replace function public.resume_job(p_job_id uuid, p_round integer) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  perform from public.accounts
  where id = (select account_id from public.jobs where id = p_job_id) for no key update;

  update public.jobs set paused_until = null
  where id = p_job_id and pauses = p_round and paused_until is not null
    and status in ('queued', 'running');
  return found;
end $$;
revoke all on function public.resume_job(uuid, integer) from public, anon, authenticated;

-- Saves the pages a run found and says which ones to read: the unread ones first, and last the ones we
-- tried before and couldn't use. Those have a priority below 0.
-- p_pages, best first: [{"url": "https://...", "priority": 100, "blocked": false}]
create or replace function public.add_sources(p_job_id uuid, p_pages jsonb)
returns table (source_id uuid, url text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_account uuid; v_bot uuid; v_status text; v_free integer;
  v_blocked integer; v_known integer; v_new integer; v_left_out integer;
begin
  perform from public.accounts
  where id = (select account_id from public.jobs where id = p_job_id) for no key update;

  select account_id, bot_id, status into v_account, v_bot, v_status
  from public.jobs where id = p_job_id and status in ('queued', 'running');
  if not found then
    return;
  end if;

  -- Only this function makes a run 'running', so for a repeated message the pages are already saved.
  if v_status = 'queued' then
    insert into public.sources as s (account_id, bot_id, type, url, status, status_reason)
    select distinct v_account, v_bot, 'page', p.url, 'skipped', 'blocked'
    from jsonb_to_recordset(p_pages) as p (url text, blocked boolean)
    where p.blocked and octet_length(p.url) <= 2000 -- a longer address doesn't fit in the index
    on conflict (bot_id, url) do update
      set status = 'skipped', status_reason = 'blocked', content_hash = null
      where s.status_reason is distinct from 'removed';
    get diagnostics v_blocked = row_count;
    delete from public.chunks c using public.sources s
    where s.id = c.source_id and s.bot_id = v_bot and s.status = 'skipped';

    -- A learned page is read again even when the website no longer lists it: it may be gone.
    -- It stays learned meanwhile, so its old text keeps answering.
    -- Not the pages learned since the last complete run: a run that ended early has just read them.
    -- After a day they may have changed, so then they are read again too.
    update public.sources set job_id = p_job_id
    where bot_id = v_bot and type = 'page' and status = 'learned'
      and (last_learned_at < now() - interval '1 day' or last_learned_at <= (
        select max(finished_at) from public.jobs where bot_id = v_bot and status = 'done'
      ));
    get diagnostics v_known = row_count;

    select greatest(p.max_pages - (
        select count(*) from public.sources s
        where s.account_id = v_account and s.type = 'page'
          and (s.status = 'learned' or s.job_id is not null)
      ), 0) into v_free
    from public.accounts a join public.plans p on p.id = a.plan_id
    where a.id = v_account;

    -- A page we tried before and couldn't use goes behind the ones never tried, or it would keep its
    -- place for ever. Not the first one, the home page, and not one whose run ended before its turn.
    with listed as (
      select p.page ->> 'url' as url,
        coalesce(max((p.page ->> 'priority')::integer), 0) as priority,
        min(p.position) as first,
        min(p.position) > 1 and coalesce(bool_or(s.priority < 0 or (
          s.status in ('failed', 'skipped')
          and coalesce(s.status_reason, '') not in ('stopped', 'daily_limit'))), false) as tried
      from jsonb_array_elements(p_pages) with ordinality as p (page, position)
      left join public.sources s on s.bot_id = v_bot and s.url = p.page ->> 'url'
      where octet_length(p.page ->> 'url') <= 2000
        and s.status is distinct from 'learned' and s.status_reason is distinct from 'removed'
      group by p.page ->> 'url'
      having not bool_or(coalesce((p.page ->> 'blocked')::boolean, false))
    ), wanted as (
      select l.url, l.priority - 1000 * l.tried::integer as priority,
        row_number() over (order by l.tried, l.first) as place
      from listed l
    ), chosen as (
      insert into public.sources (account_id, bot_id, job_id, type, url, priority)
      select v_account, v_bot, p_job_id, 'page', w.url, w.priority
      from wanted w where w.place <= v_free
      on conflict (bot_id, url) do update
        set job_id = excluded.job_id, priority = excluded.priority,
          status = 'pending', status_reason = null
      returning 1
    )
    select (select count(*) from chosen), (select count(*) from wanted) - (select count(*) from chosen)
    into v_new, v_left_out;

    update public.jobs
    set status = 'running', started_at = now(), total = v_blocked + v_known + v_new,
      skipped = v_blocked, left_out = v_left_out
    where id = p_job_id;
    if v_known + v_new = 0 then
      if exists (
        select from public.sources where bot_id = v_bot and type = 'page' and status = 'learned'
      ) then
        -- The runs that ended early had read everything already.
        update public.jobs set status = 'done', finished_at = now(), paused_until = null
        where id = p_job_id;
        perform public.refresh_bot(v_bot);
      else
        perform public.fail_job(p_job_id, 'nothing_read');
      end if;
    end if;
  end if;

  return query
    select s.id, s.url from public.sources s where s.job_id = p_job_id
    order by s.priority < 0, s.status = 'learned', s.priority desc;
end $$;
revoke all on function public.add_sources(uuid, jsonb) from public, anon, authenticated;

-- Counts one page of a run. True when it was the last one, which closes the run.
-- 'refused' is a page the website said no to (403). It counts as failed, and the 4th refusal in a row ends the run.
-- An ordinary answer in between, also "no such page", means that the website lets us in.
create or replace function public.finish_job_step(p_job_id uuid, p_source_id uuid, p_outcome text)
returns boolean
language plpgsql security definer set search_path = public as $$
declare v_bot uuid; v_last boolean; v_learned boolean; v_refusals integer; v_reason text;
begin
  perform from public.accounts
  where id = (select account_id from public.jobs where id = p_job_id) for no key update;

  -- Counted and let go in one step, so the same message again finds nothing to count.
  update public.sources set job_id = null where id = p_source_id and job_id = p_job_id
  returning status_reason into v_reason;
  if not found then
    return false;
  end if;

  update public.jobs
  set done = done + (p_outcome = 'done')::integer,
    skipped = skipped + (p_outcome = 'skipped')::integer,
    failed = failed + (p_outcome not in ('done', 'skipped'))::integer,
    refusals = case
      when p_outcome = 'refused' then refusals + 1
      when paused_until is null -- not for a visit from before the wait
        and (p_outcome = 'done'
          or v_reason in ('gone', 'other_site', 'not_a_page', 'too_big', 'no_text')) then 0
      else refusals end
  where id = p_job_id
  returning bot_id, done + skipped + failed >= total, refusals into v_bot, v_last, v_refusals;
  if not v_last then
    if p_outcome = 'refused' and v_refusals >= 4 then
      perform public.fail_job(p_job_id, 'refused');
      return true;
    end if;
    return false;
  end if;

  v_learned := exists (
    select from public.sources where bot_id = v_bot and type = 'page' and status = 'learned'
  );
  update public.jobs
  set status = case when v_learned then 'done' else 'failed' end,
    error = case when v_learned then null when p_outcome = 'refused' then 'refused' else 'nothing_read' end,
    finished_at = now(), paused_until = null
  where id = p_job_id;
  perform public.refresh_bot(v_bot);
  return true;
end $$;
revoke all on function public.finish_job_step(uuid, uuid, text) from public, anon, authenticated;

-- Points a bot at another website, only while it has learned no page: pages of two websites must never mix.
-- The pages it couldn't read and the names go too, because they came from the old website.
create or replace function public.change_website(p_account_id uuid, p_bot_id uuid, p_host text) returns void
language plpgsql security definer set search_path = public as $$
declare v_name text := regexp_replace(p_host, '^www\.', '');
begin
  perform public.lock_account(p_account_id, p_bot_id);
  if exists (
    select from public.jobs where bot_id = p_bot_id and status in ('queued', 'running')
      and updated_at >= now() - interval '15 minutes'
  ) then
    raise exception 'JOB_RUNNING';
  end if;
  if exists (
    select from public.sources where bot_id = p_bot_id and type = 'page' and status = 'learned'
  ) then
    raise exception 'HAS_PAGES';
  end if;

  -- Closes a run that died, so a late worker can't bring back the old pages. A finished one no longer
  -- makes the new website wait an hour, but the same address typed again (with or without www) does
  -- wait. Both still count for the 10 runs a day.
  update public.jobs
  set status = 'cancelled', finished_at = coalesce(finished_at, now()), paused_until = null
  where bot_id = p_bot_id and (status in ('queued', 'running') or v_name <> (
    select regexp_replace(website_url, '^https://(www\.)?', '') from public.bots where id = p_bot_id));
  delete from public.sources where bot_id = p_bot_id and type = 'page';
  update public.bots
  set website_url = 'https://' || p_host,
    allowed_domains = array_replace(
      allowed_domains, regexp_replace(website_url, '^https://(www\.)?', ''), v_name),
    store_name = left(v_name, 60),
    name = left(v_name, 35) || ' Help'
  where id = p_bot_id;
end $$;
revoke all on function public.change_website(uuid, uuid, text) from public, anon, authenticated;
