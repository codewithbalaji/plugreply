-- Cleans website addresses to bare hosts and drops languages the plan doesn't have.
-- The chat window's security header is built from these hosts, so anything odd is refused. The last one stays: without
-- any, the button works nowhere. When one goes, we don't know if the button is on the others, so it has to be seen again.
create or replace function public.bots_normalize() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select coalesce(array_agg(host order by first), '{}') into new.allowed_domains
  from (
    select host, min(position) as first
    from unnest(new.allowed_domains) with ordinality as typed (address, position),
      regexp_replace(lower(trim(address)), '^(https?://)?(www\.)?([^/?#:]*).*$', '\3') as host
    group by host
  ) hosts;
  if exists (
    select from unnest(new.allowed_domains) host
    where coalesce(host, '') !~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$'
  ) then
    raise exception 'INVALID_WEBSITE';
  end if;
  if tg_op = 'UPDATE' then
    if new.allowed_domains = '{}' and old.allowed_domains <> '{}' then
      raise exception 'LAST_WEBSITE';
    end if;
    if not new.allowed_domains @> old.allowed_domains then
      new.last_seen_at := null;
    end if;
  end if;

  select coalesce(array_agg(lang), '{en}') into new.languages
  from unnest(new.languages) lang
  where lang = any (
    select unnest(p.languages) from public.accounts a join public.plans p on p.id = a.plan_id
    where a.id = new.account_id
  );
  return new;
end $$;
revoke all on function public.bots_normalize() from public, anon, authenticated;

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
