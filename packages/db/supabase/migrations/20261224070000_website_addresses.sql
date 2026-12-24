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
