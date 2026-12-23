-- Files of PDFs that were removed. Supabase can't take back an upload address, and it works for 2 hours. So a
-- file is deleted at once, and once more after that. No policy and no grant: browsers never see them.
create table public.removed_files (
  file_key text primary key,
  account_id uuid not null references public.accounts (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index removed_files_account on public.removed_files (account_id, created_at);

alter table public.removed_files enable row level security;
revoke all on public.removed_files from anon, authenticated;

-- Makes the row before the file is there. It waits as 'uploading' until retry_pdf says that the file came.
create or replace function public.add_pdf(
  p_account_id uuid, p_bot_id uuid, p_title text, p_file_key text, p_file_size integer)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  perform public.lock_account(p_account_id, p_bot_id);

  -- After 2 hours an upload can't finish any more, so it gives its place back.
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
  insert into public.sources (account_id, bot_id, type, title, file_key, file_size, status_reason)
  values (p_account_id, p_bot_id, 'pdf', p_title, p_file_key, p_file_size, 'uploading')
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.add_pdf(uuid, uuid, text, text, integer)
  from public, anon, authenticated;

-- The file came, or the owner tries again. False when it is learned already, so there is nothing to do.
create or replace function public.retry_pdf(p_account_id uuid, p_source_id uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_status text;
begin
  perform from public.accounts where id = p_account_id for no key update;
  select status into v_status from public.sources
  where id = p_source_id and account_id = p_account_id and type = 'pdf';
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if v_status = 'learned' then
    return false;
  end if;
  update public.sources set status = 'pending', status_reason = null where id = p_source_id;
  return true;
end $$;
revoke all on function public.retry_pdf(uuid, uuid) from public, anon, authenticated;

-- A PDF for the learning worker.
create or replace function public.get_pdf(p_source_id uuid)
returns table (file_key text, title text, is_learned boolean)
language sql stable security definer set search_path = public as $$
  select file_key, title, status = 'learned' from public.sources
  where id = p_source_id and type = 'pdf'
$$;
revoke all on function public.get_pdf(uuid) from public, anon, authenticated;

-- A PDF that couldn't be learned. False when a newer message was faster and it is learned.
create or replace function public.fail_pdf(p_source_id uuid, p_reason text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  perform from public.accounts
  where id = (select account_id from public.sources where id = p_source_id) for no key update;
  if not exists (
    select from public.sources where id = p_source_id and type = 'pdf' and status <> 'learned'
  ) then
    return false;
  end if;
  perform public.set_source_status(p_source_id, 'failed', p_reason);
  return true;
end $$;
revoke all on function public.fail_pdf(uuid, text) from public, anon, authenticated;

-- Saves the pieces of a PDF. p_reason: 'cut_short' when it was too long, else null.
-- False when the owner removed it meanwhile.
create or replace function public.learn_pdf(
  p_source_id uuid, p_reason text, p_embedding_model text, p_chunks jsonb)
returns boolean
language plpgsql security definer set search_path = public as $$
begin
  perform from public.accounts
  where id = (select account_id from public.sources where id = p_source_id) for no key update;
  if not exists (select from public.sources where id = p_source_id and type = 'pdf') then
    return false;
  end if;
  perform public.replace_source_chunks(p_source_id, null, null, p_embedding_model, p_chunks);
  update public.sources set status_reason = p_reason where id = p_source_id;
  return true;
end $$;
revoke all on function public.learn_pdf(uuid, text, text, jsonb) from public, anon, authenticated;

-- The files to delete once more, because their upload address doesn't work any longer.
create or replace function public.old_files(p_account_id uuid) returns setof text
language sql stable security definer set search_path = public as $$
  select file_key from public.removed_files
  where account_id = p_account_id and created_at < now() - interval '2 hours'
  order by created_at limit 100
$$;
revoke all on function public.old_files(uuid) from public, anon, authenticated;

-- Call it when these files are really gone.
create or replace function public.forget_files(p_account_id uuid, p_file_keys text[]) returns void
language sql security definer set search_path = public as $$
  delete from public.removed_files
  where account_id = p_account_id and file_key = any (p_file_keys)
    and created_at < now() - interval '2 hours'
$$;
revoke all on function public.forget_files(uuid, text[]) from public, anon, authenticated;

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
  set status = 'skipped', status_reason = 'removed', content_hash = null
  where id = p_source_id;
  if v_job is not null then
    perform public.finish_job_step(v_job, p_source_id, 'skipped');
  end if;
  return null;
end $$;
revoke all on function public.delete_source(uuid, uuid) from public, anon, authenticated;
