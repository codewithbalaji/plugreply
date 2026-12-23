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
  -- makes the new website wait an hour. Both still count for the 10 runs a day.
  update public.jobs set status = 'cancelled', finished_at = coalesce(finished_at, now())
  where bot_id = p_bot_id;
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
