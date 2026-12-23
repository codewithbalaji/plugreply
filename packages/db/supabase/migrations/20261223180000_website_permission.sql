alter table public.bots
  add column confirmed_url text, -- the address for which the owner said that we may use it. Another website_url asks again
  add column confirmed_by uuid, -- the user in auth.users who said so
  add column confirmed_at timestamptz;
-- The owner's word a run was started with. It stays when the bot gets another address.
alter table public.jobs
  add column confirmed_url text,
  add column confirmed_by uuid,
  add column confirmed_at timestamptz;
-- Nothing in the app used it: the learn route changes the address, and asks first.
revoke update (website_url) on public.bots from authenticated;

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
