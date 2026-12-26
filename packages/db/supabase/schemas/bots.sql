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
  confirmed_at timestamptz,
  deleted_at timestamptz -- set when the owner deletes the bot, see delete_bot. It never comes back
);
create index bots_account_id on public.bots (account_id);
create trigger set_updated_at before update on public.bots
  for each row execute function public.set_updated_at();

-- An owner sees and changes only their own bots. RLS picks the rows, the grants pick the columns.
-- Not confirmed_*, and no other website_url later: the tick box can't be skipped.
alter table public.bots enable row level security;
revoke all on public.bots from anon, authenticated;
create policy bots_select on public.bots for select to authenticated
  using (account_id = (select public.my_account_id()) and deleted_at is null);
create policy bots_insert on public.bots for insert to authenticated
  with check (account_id = (select public.my_account_id()));
create policy bots_update on public.bots for update to authenticated
  using (account_id = (select public.my_account_id()) and deleted_at is null)
  with check (account_id = (select public.my_account_id()));
grant select on public.bots to authenticated;
grant insert (account_id, name, store_name, website_url, allowed_domains, look, rules, languages)
  on public.bots to authenticated;
grant update (name, store_name, allowed_domains, look, rules, languages)
  on public.bots to authenticated;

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
create trigger bots_normalize before insert or update on public.bots
  for each row execute function public.bots_normalize();

-- Refuses a bot while the owner waits (WAITING, see let_in), and one over the plan's limit. Deleted ones don't count, but
-- after 5 in 24 hours the next one waits (TOO_SOON): each bot writes emails, and all businesses share 50 a day. The lock
-- makes two requests at the same moment take turns. Runs after the insert, so RLS has already refused other owners'
-- accounts.
create or replace function public.bots_enforce_limits() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_max integer; v_let_in_at timestamptz;
begin
  select p.max_bots, a.let_in_at into v_max, v_let_in_at
  from public.accounts a join public.plans p on p.id = a.plan_id
  where a.id = new.account_id
  for no key update of a;
  if v_let_in_at is null then
    raise exception 'WAITING';
  end if;
  if (select count(*) from public.bots where account_id = new.account_id and deleted_at is null) > v_max then
    raise exception 'LIMIT_REACHED';
  end if;
  if (select count(*) from public.bots
      where account_id = new.account_id and deleted_at > now() - interval '24 hours') >= 5 then
    raise exception 'TOO_SOON';
  end if;
  perform public.add_event(new.account_id, new.id, 'bot_created');
  return null;
end $$;
revoke all on function public.bots_enforce_limits() from public, anon, authenticated;
create trigger bots_enforce_limits after insert on public.bots
  for each row execute function public.bots_enforce_limits();

-- The bot behind the key in a website's code. Nothing when the bot is paused or deleted, or its account or plan has ended.
-- languages: what the plan allows. bots.languages waits for a screen where the owner can choose.
create or replace function public.resolve_bot(p_public_key text)
returns table (bot_id uuid, account_id uuid, name text, store_name text, allowed_domains text[],
               look jsonb, rules jsonb, languages text[], status text, show_powered_by boolean)
language sql stable security definer set search_path = public as $$
  select b.id, b.account_id, b.name, b.store_name, b.allowed_domains,
         b.look, b.rules, p.languages, b.status, p.show_powered_by
  from public.bots b
  join public.accounts a on a.id = b.account_id
  join public.plans p on p.id = a.plan_id
  where b.public_key = p_public_key and b.status <> 'paused' and b.deleted_at is null and a.deleted_at is null
    and p.is_active
$$;
revoke all on function public.resolve_bot(text) from public, anon, authenticated;

-- The button was seen on one of the owner's websites. Writes at most every 10 minutes. The first time also
-- writes the email "Your bot is live". When it wrote something, it returns the emails that the caller
-- has to put in the queue (alerts_to_queue), of any owner. So one whose message got lost goes with a later visit.
create or replace function public.mark_bot_seen(p_bot_id uuid) returns setof uuid
language plpgsql security definer set search_path = public as $$
declare v_bot public.bots;
begin
  -- Most calls end here, without a lock.
  if exists (select from public.bots where id = p_bot_id and last_seen_at >= now() - interval '10 minutes') then
    return;
  end if;
  perform from public.accounts where id = (select account_id from public.bots where id = p_bot_id) for no key update;
  select * into v_bot from public.bots
  where id = p_bot_id and (last_seen_at is null or last_seen_at < now() - interval '10 minutes')
    and deleted_at is null; -- the chat worker can have found it just before
  if not found then
    return;
  end if;

  update public.bots set first_seen_at = coalesce(first_seen_at, now()), last_seen_at = now() where id = p_bot_id;
  if v_bot.first_seen_at is null then
    perform public.add_event(v_bot.account_id, p_bot_id, 'bot_live');
    perform public.enqueue_alert(v_bot.account_id, p_bot_id, 'bot_live');
  end if;
  return query select public.alerts_to_queue();
end $$;
revoke all on function public.mark_bot_seen(uuid) from public, anon, authenticated;
