-- The page check: notes to a chatbot that stood in a page or a PDF aren't learned, and the owner sees them.
alter table public.sources
  add column left_out text[] not null default '{}' check (cardinality(left_out) <= 5);

-- Both get one more input. A second function with the same name would make the old call unclear, so the old ones go.
-- The Worker from before the deploy leaves the new input out, and that works.
drop function public.learn_pdf(uuid, text, text, jsonb);
drop function public.replace_source_chunks(uuid, text, text, text, jsonb);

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

-- The notes go with the page: when it is closed to us, gone, or removed by its owner.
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
