create table public.bots (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 40), -- the bot's name in the chat window
  store_name text not null check (char_length(store_name) between 1 and 60),
  website_url text not null -- https://store.example, with no path
    check (website_url ~ '^https://[a-z0-9-]+(\.[a-z0-9-]+)+$' and char_length(website_url) <= 261),
  public_key text not null unique
    default ('pk_' || encode(extensions.gen_random_bytes(18), 'hex')),
  allowed_domains text[] not null default '{}'
    check (cardinality(allowed_domains) <= 3), -- bare hosts: store.example, staging.store.example
  look jsonb not null default '{}' check (pg_column_size(look) < 8192), -- shape: BotLook in packages/shared
  rules jsonb not null default '{}' check (pg_column_size(rules) < 16384), -- shape: BotRules in packages/shared
  languages text[] not null default '{en}',
  status text not null default 'learning' check (status in ('learning', 'ready', 'paused')),
  first_seen_at timestamptz, -- first load on a real allowed site = Live on your website
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  confirmed_url text, -- the address for which the owner said that we may use it. Another website_url asks again
  confirmed_by uuid, -- the user in auth.users who said so
  confirmed_at timestamptz
);
create index bots_account_id on public.bots (account_id);
create trigger set_updated_at before update on public.bots
  for each row execute function public.set_updated_at();

-- An owner sees and changes only their own bots. RLS picks the rows, the grants pick the columns.
-- Not confirmed_*, and no other website_url later: the tick box can't be skipped.
alter table public.bots enable row level security;
revoke all on public.bots from anon, authenticated;
create policy bots_select on public.bots for select to authenticated
  using (account_id = (select public.my_account_id()));
create policy bots_insert on public.bots for insert to authenticated
  with check (account_id = (select public.my_account_id()));
create policy bots_update on public.bots for update to authenticated
  using (account_id = (select public.my_account_id()))
  with check (account_id = (select public.my_account_id()));
grant select on public.bots to authenticated;
grant insert (account_id, name, store_name, website_url, allowed_domains, look, rules, languages)
  on public.bots to authenticated;
grant update (name, store_name, allowed_domains, look, rules, languages)
  on public.bots to authenticated;

-- Cleans website addresses to bare hosts and drops languages the plan doesn't have.
-- The chat window's security header is built from these hosts, so anything odd is refused.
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

  select coalesce(array_agg(lang), '{en}') into new.languages
  from unnest(new.languages) lang
  where lang = any (
    select unnest(p.languages) from public.accounts a join public.plans p on p.id = a.plan_id
    where a.id = new.account_id
  );
  return new;
end $$;
revoke all on function public.bots_normalize() from public, anon, authenticated;
create trigger bots_normalize before insert or update on public.bots
  for each row execute function public.bots_normalize();

-- Refuses a bot over the plan's limit. The lock makes two requests at the same moment take turns.
-- Runs after the insert, so RLS has already refused other owners' accounts.
create or replace function public.bots_enforce_limits() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_max integer;
begin
  select p.max_bots into v_max
  from public.accounts a join public.plans p on p.id = a.plan_id
  where a.id = new.account_id
  for no key update of a;
  if (select count(*) from public.bots where account_id = new.account_id) > v_max then
    raise exception 'LIMIT_REACHED';
  end if;
  return null;
end $$;
revoke all on function public.bots_enforce_limits() from public, anon, authenticated;
create trigger bots_enforce_limits after insert on public.bots
  for each row execute function public.bots_enforce_limits();
