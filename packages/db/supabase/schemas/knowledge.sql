-- One learning run of a website. A PDF or an answer has no job: its own status is enough.
create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts (id) on delete cascade,
  bot_id uuid not null references public.bots (id) on delete cascade,
  type text not null check (type in ('learn_site', 'relearn_site')),
  status text not null default 'queued'
    check (status in ('queued', 'running', 'done', 'failed', 'cancelled')),
  total integer not null default 0,
  done integer not null default 0,
  skipped integer not null default 0,
  failed integer not null default 0,
  left_out integer not null default 0, -- pages over the plan's limit
  error text, -- a code: JobError in packages/shared
  error_detail text, -- for other_site: the website it opens as
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  updated_at timestamptz not null default now(), -- also the sign of life: 15 minutes old means dead
  -- When the website asks us to slow down, the whole run waits (pause_job).
  paused_until timestamptz, -- null when not waiting
  refusals integer not null default 0, -- in a row
  pauses integer not null default 0, -- also the number of the round, which every queue message carries
  -- The owner's word this run was started with, copied from the bot. It stays when the bot gets another address.
  confirmed_url text,
  confirmed_by uuid,
  confirmed_at timestamptz
);
create index jobs_bot_created on public.jobs (bot_id, created_at desc);
create unique index jobs_one_active on public.jobs (bot_id) where status in ('queued', 'running');
create trigger set_updated_at before update on public.jobs
  for each row execute function public.set_updated_at();

alter table public.jobs enable row level security;
revoke all on public.jobs from anon, authenticated;
create policy jobs_select on public.jobs for select to authenticated
  using (account_id = (select public.my_account_id()) and bot_id in (select b.id from public.bots b));
grant select on public.jobs to authenticated;

-- Everything a bot learns from: a page, a PDF or an answer.
create table public.sources (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts (id) on delete cascade,
  bot_id uuid not null references public.bots (id) on delete cascade,
  job_id uuid references public.jobs (id) on delete set null, -- the run this page is waiting in
  type text not null check (type in ('page', 'pdf', 'faq')),
  url text, -- pages only
  title text,
  file_key text, -- PDFs: where the file is stored
  file_size integer check (file_size <= 10485760),
  faq_question text check (char_length(faq_question) <= 300),
  faq_answer text check (char_length(faq_answer) <= 2000),
  content_hash text, -- of the text we saved, so an unchanged page isn't read into the AI again
  priority integer not null default 0, -- higher = learn first
  status text not null default 'pending'
    check (status in ('pending', 'learned', 'skipped', 'failed')),
  status_reason text, -- a code: SourceReason in packages/shared
  last_learned_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Notes to a chatbot that stood on the page or in the PDF. The bot doesn't know them, and the owner sees them.
  left_out text[] not null default '{}' check (cardinality(left_out) <= 5),
  unique (bot_id, url)
);
create index sources_bot_status on public.sources (bot_id, status);
create index sources_account_type on public.sources (account_id, type, status);
create index sources_job_id on public.sources (job_id);
create trigger set_updated_at before update on public.sources
  for each row execute function public.set_updated_at();

alter table public.sources enable row level security;
revoke all on public.sources from anon, authenticated;
create policy sources_select on public.sources for select to authenticated
  using (account_id = (select public.my_account_id()));
grant select on public.sources to authenticated;

-- The searchable pieces of a source. No policy and no grant: browsers never see them.
create table public.chunks (
  id bigint generated always as identity primary key,
  account_id uuid not null references public.accounts (id) on delete cascade,
  bot_id uuid not null references public.bots (id) on delete cascade,
  source_id uuid not null references public.sources (id) on delete cascade,
  chunk_index integer not null,
  heading text,
  content text not null,
  url text, -- the page's address; null for a PDF or an answer
  token_count integer not null,
  embedding extensions.halfvec(1024) not null,
  embedding_model text not null,
  fts tsvector generated always as
    (to_tsvector('simple', coalesce(heading, '') || ' ' || content)) stored,
  created_at timestamptz not null default now(),
  unique (source_id, chunk_index)
);
create index chunks_bot_id on public.chunks (bot_id);
create index chunks_embedding_hnsw on public.chunks using hnsw (embedding extensions.halfvec_cosine_ops);
create index chunks_fts on public.chunks using gin (fts);

alter table public.chunks enable row level security;
revoke all on public.chunks from anon, authenticated;
revoke all on sequence public.chunks_id_seq from anon, authenticated;

-- Files of PDFs that were removed. Supabase can't take back an upload address, and it works for 2 hours, plus
-- the time a slow upload needs. So a file is deleted at once, and again for 3 hours. No policy and no grant:
-- browsers never see them.
create table public.removed_files (
  file_key text primary key,
  account_id uuid not null references public.accounts (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index removed_files_account on public.removed_files (account_id, created_at);

alter table public.removed_files enable row level security;
revoke all on public.removed_files from anon, authenticated;

-- How the functions below stay correct when several run at once:
-- each one that writes locks the account row first and only then reads what it decides on.
-- One lock, always the same one first, so they take turns and can't block each other forever.

-- Locks the account, and refuses a bot that isn't its own, or that is deleted.
create or replace function public.lock_account(p_account_id uuid, p_bot_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform from public.accounts a join public.bots b on b.account_id = a.id
  where a.id = p_account_id and b.id = p_bot_id and a.deleted_at is null and b.deleted_at is null
  for no key update of a;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
end $$;
revoke all on function public.lock_account(uuid, uuid) from public, anon, authenticated;

-- A bot is ready once it has learned something and no run is going, also when taught only by hand.
-- That happens once in its life, and writes the email "Your bot is ready".
create or replace function public.refresh_bot(p_bot_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_account uuid;
begin
  update public.bots set status = 'ready'
  where id = p_bot_id and status = 'learning'
    and exists (select from public.sources where bot_id = p_bot_id and status = 'learned')
    and not exists (
      select from public.jobs where bot_id = p_bot_id and status in ('queued', 'running')
    )
  returning account_id into v_account;
  if not found then
    return;
  end if;
  perform public.add_event(v_account, p_bot_id, 'learning_done');
  perform public.enqueue_alert(v_account, p_bot_id, 'learn_done');
end $$;
revoke all on function public.refresh_bot(uuid) from public, anon, authenticated;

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

-- The owner said "This is my website, or I'm allowed to use it for my bot". create_job needs it.
-- The first yes for an address stays: a later one would look as if it came after we read the website.
create or replace function public.confirm_website(p_account_id uuid, p_bot_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.lock_account(p_account_id, p_bot_id);
  update public.bots
  set confirmed_url = website_url, confirmed_at = now(),
    confirmed_by = (select owner_user_id from public.accounts where id = p_account_id)
  where id = p_bot_id and confirmed_url is distinct from website_url;
end $$;
revoke all on function public.confirm_website(uuid, uuid) from public, anon, authenticated;

create or replace function public.create_job(p_account_id uuid, p_bot_id uuid, p_type text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_updated timestamptz;
begin
  perform public.lock_account(p_account_id, p_bot_id);
  if exists (
    select from public.bots where id = p_bot_id and confirmed_url is distinct from website_url
  ) then
    raise exception 'NOT_CONFIRMED';
  end if;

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

  insert into public.jobs (account_id, bot_id, type, confirmed_url, confirmed_by, confirmed_at)
  select p_account_id, p_bot_id, p_type, confirmed_url, confirmed_by, confirmed_at
  from public.bots where id = p_bot_id
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.create_job(uuid, uuid, text) from public, anon, authenticated;

create or replace function public.get_job(p_job_id uuid)
returns table (job_id uuid, account_id uuid, bot_id uuid, type text, status text,
               website_url text, updated_at timestamptz)
language sql stable security definer set search_path = public as $$
  select j.id, j.account_id, j.bot_id, j.type, j.status, b.website_url, j.updated_at
  from public.jobs j join public.bots b on b.id = j.bot_id
  where j.id = p_job_id
$$;
revoke all on function public.get_job(uuid) from public, anon, authenticated;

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
      set status = 'skipped', status_reason = 'blocked', content_hash = null, left_out = '{}'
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

create or replace function public.get_source(p_source_id uuid)
returns table (source_id uuid, account_id uuid, bot_id uuid, job_id uuid, type text, url text,
               title text, status text, content_hash text, website_url text)
language sql stable security definer set search_path = public as $$
  select s.id, s.account_id, s.bot_id, s.job_id, s.type, s.url,
    s.title, s.status, s.content_hash, b.website_url
  from public.sources s join public.bots b on b.id = s.bot_id
  where s.id = p_source_id
$$;
revoke all on function public.get_source(uuid) from public, anon, authenticated;

-- Swaps a source's pieces for new ones in one step, so a repeated message never doubles them.
-- p_chunks: [{"heading": null, "content": "...", "token_count": 350, "embedding": [1024 numbers]}]
-- p_left_out: the notes to a chatbot that aren't in the pieces. None means that the source has none any more.
create or replace function public.replace_source_chunks(
  p_source_id uuid, p_title text, p_content_hash text, p_embedding_model text, p_chunks jsonb,
  p_left_out text[] default '{}')
returns void
language plpgsql security definer set search_path = public as $$
declare v_account uuid; v_bot uuid; v_url text;
begin
  perform from public.accounts
  where id = (select account_id from public.sources where id = p_source_id) for no key update;

  -- A page is wanted while it waits in a run, or when it is learned already. Anything else means the
  -- owner removed it or its run was closed, and saving it would bring it back or pass the plan's limit.
  select account_id, bot_id, url into v_account, v_bot, v_url from public.sources
  where id = p_source_id and (type <> 'page' or status = 'learned' or job_id is not null);
  if not found then
    raise exception 'REMOVED';
  end if;

  delete from public.chunks where source_id = p_source_id;
  insert into public.chunks
    (account_id, bot_id, source_id, chunk_index, heading, content, url, token_count,
     embedding, embedding_model)
  select v_account, v_bot, p_source_id, c.position - 1, c.chunk ->> 'heading', c.chunk ->> 'content',
    v_url, (c.chunk ->> 'token_count')::integer,
    (c.chunk ->> 'embedding')::extensions.halfvec(1024), p_embedding_model
  from jsonb_array_elements(p_chunks) with ordinality as c (chunk, position);

  update public.sources
  set status = 'learned', status_reason = null, last_learned_at = now(),
    title = coalesce(p_title, title), content_hash = p_content_hash, left_out = coalesce(p_left_out, '{}')
  where id = p_source_id;
  perform public.refresh_bot(v_bot);
end $$;
revoke all on function public.replace_source_chunks(uuid, text, text, text, jsonb, text[])
  from public, anon, authenticated;

-- For a source whose pieces don't change: learned (same text as before), skipped or failed.
create or replace function public.set_source_status(p_source_id uuid, p_status text, p_reason text)
returns void
language plpgsql security definer set search_path = public as $$
declare v_bot uuid; v_has_chunks boolean;
begin
  perform from public.accounts
  where id = (select account_id from public.sources where id = p_source_id) for no key update;

  select bot_id, exists (select from public.chunks where source_id = p_source_id)
  into v_bot, v_has_chunks from public.sources
  where id = p_source_id and status_reason is distinct from 'removed';
  if not found then
    return;
  end if;

  if p_status = 'learned' and v_has_chunks then
    update public.sources
    set status = 'learned', status_reason = null, last_learned_at = now()
    where id = p_source_id;
  elsif p_status = 'skipped' then
    delete from public.chunks where source_id = p_source_id;
    update public.sources
    set status = 'skipped', status_reason = p_reason, content_hash = null, left_out = '{}'
    where id = p_source_id;
  elsif p_status = 'failed' then
    -- What it knew from last time stays.
    update public.sources
    set status = case when v_has_chunks then 'learned' else 'failed' end, status_reason = p_reason
    where id = p_source_id;
  end if;
  perform public.refresh_bot(v_bot);
end $$;
revoke all on function public.set_source_status(uuid, text, text) from public, anon, authenticated;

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

-- Swaps the website address for the business's real name, but never what the owner typed.
-- POST /api/bots writes the two starting names this compares with.
create or replace function public.name_business(p_bot_id uuid, p_name text) returns void
language plpgsql security definer set search_path = public as $$
declare v_name text := trim(regexp_replace(p_name, '\s+', ' ', 'g'));
begin
  update public.bots
  set store_name = case
      when store_name = left(regexp_replace(website_url, '^https://(www\.)?', ''), 60)
      then rtrim(left(v_name, 60)) else store_name end,
    name = case
      when name = left(regexp_replace(website_url, '^https://(www\.)?', ''), 35) || ' Help'
      then rtrim(left(v_name, 35)) || ' Help' else name end
  where id = p_bot_id and v_name <> '';
end $$;
revoke all on function public.name_business(uuid, text) from public, anon, authenticated;

-- Points a bot at another website, only while it has learned no page: pages of two websites must never mix.
-- The pages it couldn't read and the names go too, because they came from the old website. So does "Live": nobody
-- has put the button on the new one yet. In the list of addresses the new one takes the place of the old one, or joins
-- when the owner had removed that.
create or replace function public.change_website(p_account_id uuid, p_bot_id uuid, p_host text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_name text := regexp_replace(p_host, '^www\.', '');
  v_websites text[];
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
  select array_replace(allowed_domains, regexp_replace(website_url, '^https://(www\.)?', ''), v_name)
  into v_websites from public.bots where id = p_bot_id;
  if v_name <> all (v_websites) then
    if cardinality(v_websites) >= 3 then
      raise exception 'LIMIT_REACHED';
    end if;
    v_websites := v_websites || v_name;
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
    allowed_domains = v_websites,
    store_name = left(v_name, 60),
    name = left(v_name, 35) || ' Help',
    first_seen_at = null,
    last_seen_at = null
  where id = p_bot_id;
end $$;
revoke all on function public.change_website(uuid, uuid, text) from public, anon, authenticated;

-- Adds one use to a list, and leaves out those of more than 24 hours ago. TOO_SOON when the list is full.
create or replace function public.count_use(p_uses timestamptz[], p_max integer) returns timestamptz[]
language plpgsql stable security definer set search_path = public as $$
begin
  p_uses := array(select used_at from unnest(p_uses) used_at where used_at > now() - interval '24 hours');
  if cardinality(p_uses) >= p_max then
    raise exception 'TOO_SOON';
  end if;
  return p_uses || now();
end $$;
revoke all on function public.count_use(timestamptz[], integer) from public, anon, authenticated;

-- All businesses share the learning queue and the free AI. So in 24 hours one account may save an answer, or try
-- one again, 100 times. Lock the account first.
create or replace function public.use_answer(p_account_id uuid) returns void
language sql security definer set search_path = public as $$
  update public.accounts set answer_uses = public.count_use(answer_uses, 100) where id = p_account_id
$$;
revoke all on function public.use_answer(uuid) from public, anon, authenticated;

-- Adds an answer, or changes one. A changed answer keeps its old pieces until the new ones are saved.
-- The browser picks the id of a new one, so a save whose reply got lost can't make two.
-- Null: the same text is learned already, so there is nothing to do.
create or replace function public.save_faq(
  p_account_id uuid, p_bot_id uuid, p_source_id uuid, p_question text, p_answer text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_old public.sources; v_id uuid;
begin
  perform public.lock_account(p_account_id, p_bot_id);

  select * into v_old from public.sources where id = p_source_id;
  if found then
    if v_old.account_id <> p_account_id or v_old.bot_id <> p_bot_id or v_old.type <> 'faq' then
      raise exception 'NOT_FOUND';
    end if;
    if v_old.faq_question = p_question and v_old.faq_answer = p_answer
      and v_old.status = 'learned' and v_old.status_reason is null then
      return null;
    end if;
    perform public.use_answer(p_account_id);
    update public.sources
    set faq_question = p_question, faq_answer = p_answer,
      status = 'pending', status_reason = null, content_hash = null
    where id = p_source_id;
    return p_source_id;
  end if;

  if (select count(*) from public.sources where account_id = p_account_id and type = 'faq') >=
    (select p.max_faqs from public.accounts a join public.plans p on p.id = a.plan_id
     where a.id = p_account_id) then
    raise exception 'LIMIT_REACHED';
  end if;
  perform public.use_answer(p_account_id);
  insert into public.sources (id, account_id, bot_id, type, faq_question, faq_answer)
  values (coalesce(p_source_id, gen_random_uuid()), p_account_id, p_bot_id, 'faq', p_question, p_answer)
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.save_faq(uuid, uuid, uuid, text, text)
  from public, anon, authenticated;

-- Try again, with the text the database holds: the phone may show an older one.
-- False when it is learned already, so there is nothing to do.
create or replace function public.retry_faq(p_account_id uuid, p_source_id uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_learned boolean;
begin
  perform from public.accounts where id = p_account_id for no key update;
  select status = 'learned' and status_reason is null into v_learned from public.sources
  where id = p_source_id and account_id = p_account_id and type = 'faq';
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if v_learned then
    return false;
  end if;
  perform public.use_answer(p_account_id);
  update public.sources set status = 'pending', status_reason = null where id = p_source_id;
  return true;
end $$;
revoke all on function public.retry_faq(uuid, uuid) from public, anon, authenticated;

-- An answer that couldn't be learned. False when a newer message was faster and it is learned.
create or replace function public.fail_faq(p_source_id uuid, p_reason text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  perform from public.accounts
  where id = (select account_id from public.sources where id = p_source_id) for no key update;
  if not exists (
    select from public.sources where id = p_source_id and type = 'faq'
      and not (status = 'learned' and status_reason is null)
  ) then
    return false;
  end if;
  perform public.set_source_status(p_source_id, 'failed', p_reason);
  return true;
end $$;
revoke all on function public.fail_faq(uuid, text) from public, anon, authenticated;

-- What the owner typed, for the learning worker. is_learned: this text needs no more work. Nothing for a deleted
-- account: when its owner keeps it, the screen offers "Try again".
create or replace function public.get_faq(p_source_id uuid)
returns table (question text, answer text, is_learned boolean)
language sql stable security definer set search_path = public as $$
  select s.faq_question, s.faq_answer, s.status = 'learned' and s.status_reason is null
  from public.sources s join public.accounts a on a.id = s.account_id and a.deleted_at is null
  where s.id = p_source_id and s.type = 'faq'
$$;
revoke all on function public.get_faq(uuid) from public, anon, authenticated;

-- Saves an answer as one piece. False when the owner changed or removed it meanwhile: a changed answer has
-- a message of its own, and the old text must not come after the new one.
create or replace function public.learn_faq(
  p_source_id uuid, p_question text, p_answer text, p_embedding_model text, p_token_count integer,
  p_embedding jsonb)
returns boolean
language plpgsql security definer set search_path = public as $$
begin
  perform from public.accounts
  where id = (select account_id from public.sources where id = p_source_id) for no key update;
  if not exists (
    select from public.sources where id = p_source_id and type = 'faq'
      and faq_question = p_question and faq_answer = p_answer
  ) then
    return false;
  end if;
  perform public.replace_source_chunks(p_source_id, null, null, p_embedding_model,
    jsonb_build_array(jsonb_build_object('heading', p_question, 'content', p_answer,
      'token_count', p_token_count, 'embedding', p_embedding)));
  return true;
end $$;
revoke all on function public.learn_faq(uuid, text, text, text, integer, jsonb)
  from public, anon, authenticated;

-- All businesses share the space for files, the downloads and the free AI. So in 24 hours one account may start
-- a PDF, or have one read again, 20 times more than its plan holds PDFs. Removed ones count too. Lock the account first.
create or replace function public.use_pdf(p_account_id uuid) returns void
language sql security definer set search_path = public as $$
  update public.accounts a set pdf_uses = public.count_use(a.pdf_uses, p.max_pdfs + 20)
  from public.plans p where a.id = p_account_id and p.id = a.plan_id
$$;
revoke all on function public.use_pdf(uuid) from public, anon, authenticated;

-- Makes the row before the file is there. It waits as 'uploading' until retry_pdf says that the file came.
-- The browser picks the id, so asking again after a lost reply is the same PDF. Returns the key for its file.
create or replace function public.add_pdf(
  p_account_id uuid, p_bot_id uuid, p_source_id uuid, p_title text, p_file_key text, p_file_size integer)
returns text
language plpgsql security definer set search_path = public as $$
declare v_old public.sources;
begin
  perform public.lock_account(p_account_id, p_bot_id);

  select * into v_old from public.sources where id = p_source_id;
  if found then
    if v_old.account_id <> p_account_id or v_old.bot_id <> p_bot_id or v_old.type <> 'pdf'
      or v_old.status_reason is distinct from 'uploading' then
      raise exception 'NOT_FOUND';
    end if;
    return v_old.file_key;
  end if;

  -- After 2 hours an upload can't start any more, so it gives its place back.
  with gone as (
    delete from public.sources
    where account_id = p_account_id and type = 'pdf' and status = 'pending'
      and status_reason = 'uploading' and created_at < now() - interval '2 hours'
    returning file_key
  )
  insert into public.removed_files (file_key, account_id)
  select file_key, p_account_id from gone where file_key is not null
  on conflict do nothing;

  if (select count(*) from public.sources where account_id = p_account_id and type = 'pdf') >=
    (select p.max_pdfs from public.accounts a join public.plans p on p.id = a.plan_id
     where a.id = p_account_id) then
    raise exception 'LIMIT_REACHED';
  end if;
  perform public.use_pdf(p_account_id);
  insert into public.sources (id, account_id, bot_id, type, title, file_key, file_size, status_reason)
  values (p_source_id, p_account_id, p_bot_id, 'pdf', p_title, p_file_key, p_file_size, 'uploading');
  return p_file_key;
end $$;
revoke all on function public.add_pdf(uuid, uuid, uuid, text, text, integer)
  from public, anon, authenticated;

-- The file came, or the owner tries again. False when there is nothing to do: it is finished, or it has waited
-- for less than 2 minutes, so the worker still has its message.
create or replace function public.retry_pdf(p_account_id uuid, p_source_id uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_old public.sources;
begin
  perform from public.accounts where id = p_account_id for no key update;
  select * into v_old from public.sources
  where id = p_source_id and account_id = p_account_id and type = 'pdf';
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if v_old.status = 'learned' or v_old.file_key is null or (v_old.status = 'pending' and v_old.status_reason is null
    and v_old.updated_at > now() - interval '2 minutes') then
    return false;
  end if;
  if v_old.status_reason is distinct from 'uploading' then
    perform public.use_pdf(p_account_id); -- the first time counted when it was started
  end if;
  update public.sources set status = 'pending', status_reason = null where id = p_source_id;
  return true;
end $$;
revoke all on function public.retry_pdf(uuid, uuid) from public, anon, authenticated;

-- Nothing needs a PDF's file any more. Its name goes on the list in the same step, so a file that can't be
-- deleted now isn't forgotten. No file_key means: this PDF is finished.
create or replace function public.release_file(p_source_id uuid) returns void
language sql security definer set search_path = public as $$
  insert into public.removed_files (file_key, account_id)
  select file_key, account_id from public.sources where id = p_source_id and file_key is not null
  on conflict do nothing;
  update public.sources set file_key = null where id = p_source_id;
$$;
revoke all on function public.release_file(uuid) from public, anon, authenticated;

-- A PDF for the learning worker. No file_key when it is finished. is_waiting: false when it is learned, or already says why it can't be.
-- Nothing for a deleted account, as in get_faq.
create or replace function public.get_pdf(p_source_id uuid)
returns table (file_key text, title text, is_learned boolean, is_waiting boolean)
language sql stable security definer set search_path = public as $$
  select s.file_key, s.title, s.status = 'learned', s.status = 'pending'
  from public.sources s join public.accounts a on a.id = s.account_id and a.deleted_at is null
  where s.id = p_source_id and s.type = 'pdf'
$$;
revoke all on function public.get_pdf(uuid) from public, anon, authenticated;

-- A PDF that couldn't be learned. Its file goes when reading it again can't help: the screen then offers no
-- "Try again". Not for 'locked': when the reader is down for a moment, such a PDF looks the same. False when it is finished already: an older message must not change what the owner reads.
create or replace function public.fail_pdf(p_source_id uuid, p_reason text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  perform from public.accounts
  where id = (select account_id from public.sources where id = p_source_id) for no key update;
  if not exists (
    select from public.sources where id = p_source_id and type = 'pdf' and status <> 'learned' and file_key is not null
  ) then
    return false;
  end if;
  perform public.set_source_status(p_source_id, 'failed', p_reason);
  if p_reason in ('not_a_pdf', 'no_text') then
    perform public.release_file(p_source_id);
  end if;
  return true;
end $$;
revoke all on function public.fail_pdf(uuid, text) from public, anon, authenticated;

-- Saves the pieces of a PDF, and lets go of its file in the same step. p_reason: 'cut_short' when it was too
-- long, else null. False when the owner removed it meanwhile.
create or replace function public.learn_pdf(
  p_source_id uuid, p_reason text, p_embedding_model text, p_chunks jsonb, p_left_out text[] default '{}')
returns boolean
language plpgsql security definer set search_path = public as $$
begin
  perform from public.accounts
  where id = (select account_id from public.sources where id = p_source_id) for no key update;
  if not exists (select from public.sources where id = p_source_id and type = 'pdf') then
    return false;
  end if;
  perform public.replace_source_chunks(p_source_id, null, null, p_embedding_model, p_chunks, p_left_out);
  update public.sources set status_reason = p_reason where id = p_source_id;
  perform public.release_file(p_source_id);
  return true;
end $$;
revoke all on function public.learn_pdf(uuid, text, text, jsonb, text[]) from public, anon, authenticated;

-- Every file of this account that has to be gone. One can arrive after it was deleted, so each is deleted again.
create or replace function public.files_to_remove(p_account_id uuid) returns setof text
language sql stable security definer set search_path = public as $$
  select file_key from public.removed_files
  where account_id = p_account_id order by created_at limit 1000
$$;
revoke all on function public.files_to_remove(uuid) from public, anon, authenticated;

-- Call it when these files are really gone. A name stays for as long as its file can still arrive.
create or replace function public.forget_files(p_account_id uuid, p_file_keys text[]) returns void
language sql security definer set search_path = public as $$
  delete from public.removed_files
  where account_id = p_account_id and file_key = any (p_file_keys)
    and created_at < now() - interval '3 hours'
$$;
revoke all on function public.forget_files(uuid, text[]) from public, anon, authenticated;

-- For the clean-up at night: files of any account that can't arrive again. They were deleted when they went on the
-- list. This is the last time, for one that came later or couldn't be deleted then.
create or replace function public.list_expired_files(p_limit integer default 100) returns setof text
language sql stable security definer set search_path = '' as $$
  select file_key from public.removed_files
  where created_at < now() - interval '3 hours' order by created_at, file_key limit p_limit
$$;
revoke all on function public.list_expired_files(integer) from public, anon, authenticated;

-- Call it when these files are really gone.
create or replace function public.forget_expired_files(p_file_keys text[]) returns void
language sql security definer set search_path = '' as $$
  delete from public.removed_files
  where file_key = any (p_file_keys) and created_at < now() - interval '3 hours'
$$;
revoke all on function public.forget_expired_files(text[]) from public, anon, authenticated;

-- Removes what the bot learned from a source. Returns the PDF's file key, so the caller deletes the file.
create or replace function public.delete_source(p_account_id uuid, p_source_id uuid) returns text
language plpgsql security definer set search_path = public as $$
declare v_type text; v_job uuid; v_file text;
begin
  perform from public.accounts where id = p_account_id for no key update;

  select type, job_id, file_key into v_type, v_job, v_file from public.sources
  where id = p_source_id and account_id = p_account_id;
  if not found then
    raise exception 'NOT_FOUND';
  end if;

  if v_type <> 'page' then
    delete from public.sources where id = p_source_id;
    if v_file is not null then
      insert into public.removed_files (file_key, account_id) values (v_file, p_account_id)
      on conflict do nothing;
    end if;
    return v_file;
  end if;

  -- A page's row stays, so that learning again doesn't bring it back.
  delete from public.chunks where source_id = p_source_id;
  update public.sources
  set status = 'skipped', status_reason = 'removed', content_hash = null, left_out = '{}'
  where id = p_source_id;
  if v_job is not null then
    perform public.finish_job_step(v_job, p_source_id, 'skipped');
  end if;
  return null;
end $$;
revoke all on function public.delete_source(uuid, uuid) from public, anon, authenticated;

create or replace function public.account_page_count(p_account_id uuid) returns integer
language sql stable security definer set search_path = public as $$
  select count(*)::integer from public.sources
  where account_id = p_account_id and type = 'page' and status = 'learned'
$$;
revoke all on function public.account_page_count(uuid) from public, anon, authenticated;

-- Finds the closest pieces by meaning and by words, inside one bot only, and merges the two lists
-- (reciprocal rank fusion, k = 60).
create or replace function public.match_chunks(
  p_bot_id uuid,
  p_embedding extensions.halfvec(1024),
  p_query text,
  p_match_count integer default 5,
  p_candidates integer default 20)
returns table (chunk_id bigint, source_id uuid, url text, heading text,
               content text, similarity real, keyword_match boolean, score real)
language plpgsql security definer set search_path = public, extensions as $$
#variable_conflict use_column
begin
  perform set_config('hnsw.iterative_scan', 'relaxed_order', true); -- this call only
  return query
  with vec as (
    select c.id, 1 - (c.embedding <=> p_embedding) as similarity,
           row_number() over (order by c.embedding <=> p_embedding) as rnk
    from chunks c
    where c.bot_id = p_bot_id
    order by c.embedding <=> p_embedding
    limit p_candidates
  ),
  kw as (
    select c.id, row_number() over (order by ts_rank_cd(c.fts, q) desc) as rnk
    from chunks c, websearch_to_tsquery('simple', p_query) q
    where c.bot_id = p_bot_id and c.fts @@ q
    order by ts_rank_cd(c.fts, q) desc
    limit p_candidates
  )
  select c.id, c.source_id, c.url, c.heading, c.content,
         coalesce(vec.similarity, 0)::real,
         kw.id is not null,
         (coalesce(1.0 / (60 + vec.rnk), 0) + coalesce(1.0 / (60 + kw.rnk), 0))::real
  from vec full outer join kw on kw.id = vec.id
  join chunks c on c.id = coalesce(vec.id, kw.id)
  where c.bot_id = p_bot_id
  order by 8 desc
  limit p_match_count;
end $$;
revoke all on function public.match_chunks(uuid, extensions.halfvec, text, integer, integer)
  from public, anon, authenticated;
