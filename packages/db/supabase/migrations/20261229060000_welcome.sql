-- The welcome page: a new owner answers three questions, and waits until we let them in (plans/sign-up-and-welcome.md).

alter table public.accounts add column let_in_at timestamptz;
alter table public.accounts add column welcome_uses timestamptz[] not null default '{}';
-- Everybody who is here today is in.
update public.accounts set let_in_at = now();

-- One row for the whole of PlugReply, so without an account, like plans. On: a new account waits until let_in. Only by
-- hand, and off on your computer and in tests (seed.sql).
create table public.sign_up_rules (
  id boolean primary key default true check (id), -- there is no second row
  everybody_waits boolean not null default true
);

alter table public.sign_up_rules enable row level security;
revoke all on public.sign_up_rules from anon, authenticated;

-- From the start, so that forgetting it is harmless.
insert into public.sign_up_rules default values;

-- Every new sign-in user gets an account on the free plan. It waits until let_in, unless sign_up_rules says that nobody
-- has to. When that row is missing, it waits.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_account uuid;
begin
  insert into public.accounts (owner_user_id, name, let_in_at)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 80),
    case when not (select r.everybody_waits from public.sign_up_rules r) then now() end)
  returning id into v_account;
  perform public.add_event(v_account, null, 'signed_up');
  return new;
end $$;
revoke all on function public.handle_new_user() from public, anon, authenticated;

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

-- The answers of one owner. Without a row the owner hasn't done the welcome page yet.
create table public.welcome_answers (
  account_id uuid primary key references public.accounts (id) on delete cascade,
  website text check (website ~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$' and char_length(website) <= 253), -- a host. null: none yet
  -- The lists are in packages/shared/src/schemas/welcome.ts, and a test compares them
  kind text check (kind in
    ('online_shop', 'shop', 'food_travel', 'services', 'factory', 'clinic', 'school', 'other')),
  heard_from text check (heard_from in
    ('google', 'friend', 'whatsapp', 'social', 'saw_chat', 'wrote_to_me', 'other')),
  whatsapp text check (whatsapp ~ '^\+91[6-9][0-9]{9}$'), -- only for news, and only while the owner says yes to it
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger set_updated_at before update on public.welcome_answers
  for each row execute function public.set_updated_at();

alter table public.welcome_answers enable row level security;
revoke all on public.welcome_answers from anon, authenticated;
create policy welcome_answers_select on public.welcome_answers for select to authenticated
  using (account_id = (select public.my_account_id()));
grant select on public.welcome_answers to authenticated;

-- Every yes, and every time one was taken back, with the words that the owner saw. Rows are only added: the last one of
-- a kind counts.
create table public.owner_yeses (
  id bigint generated always as identity primary key,
  account_id uuid not null references public.accounts (id) on delete cascade,
  what text not null check (what in ('terms', 'email', 'whatsapp')), -- the last two: news and offers
  is_yes boolean not null,
  words text not null check (char_length(words) between 1 and 200),
  terms_version text,
  created_at timestamptz not null default clock_timestamp(), -- not now(): of two at once, the one that waited is later
  constraint owner_yeses_terms check ((what = 'terms') = (terms_version is not null))
);
create index owner_yeses_account_id on public.owner_yeses (account_id);

alter table public.owner_yeses enable row level security;
revoke all on public.owner_yeses from anon, authenticated;
revoke all on sequence public.owner_yeses_id_seq from anon, authenticated;
create policy owner_yeses_select on public.owner_yeses for select to authenticated
  using (account_id = (select public.my_account_id()));
grant select on public.owner_yeses to authenticated;

-- Switches news by email or WhatsApp on or off. Gives the moment of the yes, or null after a no. The same again changes
-- nothing. A yes to WhatsApp needs a number (NO_NUMBER), and another number is a new yes. A no deletes the number.
-- NOT_FOUND: no such account, it is deleted, or its welcome page isn't done. TOO_SOON: 20 changes in 24 hours. A no
-- always counts, and it can only follow a yes, so the rows stay few.
create or replace function public.set_yes(p_account_id uuid, p_what text, p_is_yes boolean, p_words text, p_whatsapp text)
returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare v_number text; v_since timestamptz;
begin
  perform from public.accounts where id = p_account_id and deleted_at is null for no key update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  select w.whatsapp into v_number from public.welcome_answers w where w.account_id = p_account_id;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if p_is_yes and p_what = 'whatsapp' and p_whatsapp is null then
    raise exception 'NO_NUMBER';
  end if;

  select case when y.is_yes then y.created_at end into v_since from public.owner_yeses y
  where y.account_id = p_account_id and y.what = p_what
  order by y.id desc limit 1;
  if p_is_yes = (v_since is not null)
    and not (p_is_yes and p_what = 'whatsapp' and p_whatsapp is distinct from v_number) then
    return v_since;
  end if;

  if p_is_yes then
    update public.accounts set welcome_uses = public.count_use(welcome_uses, 20) where id = p_account_id;
  end if;
  if p_what = 'whatsapp' then
    update public.welcome_answers set whatsapp = case when p_is_yes then p_whatsapp end where account_id = p_account_id;
  end if;
  insert into public.owner_yeses (account_id, what, is_yes, words) values (p_account_id, p_what, p_is_yes, p_words)
  returning created_at into v_since;
  return case when p_is_yes then v_since end;
end $$;
revoke all on function public.set_yes(uuid, text, boolean, text, text) from public, anon, authenticated;

-- Saves the welcome page, or later only its three answers: then no words come along. The first time the Terms must be
-- accepted. Words of null: that box wasn't ticked, and nothing is saved or taken back. Again: no second yes.
-- NOT_FOUND: no such account, it is deleted, or only answers while the page isn't done. TOO_SOON: as in set_yes.
create or replace function public.save_welcome(p_account_id uuid, p_website text, p_kind text, p_heard_from text,
  p_terms_words text, p_terms_version text, p_email_words text, p_whatsapp_words text, p_whatsapp text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform from public.accounts where id = p_account_id and deleted_at is null for no key update;
  if not found or (p_terms_words is null
    and not exists (select from public.welcome_answers w where w.account_id = p_account_id)) then
    raise exception 'NOT_FOUND';
  end if;
  update public.accounts set welcome_uses = public.count_use(welcome_uses, 20) where id = p_account_id;

  insert into public.welcome_answers (account_id, website, kind, heard_from)
  values (p_account_id, p_website, p_kind, p_heard_from)
  on conflict (account_id) do update
  set website = excluded.website, kind = excluded.kind, heard_from = excluded.heard_from;
  if p_terms_words is null then
    return;
  end if;

  insert into public.owner_yeses (account_id, what, is_yes, words, terms_version)
  select p_account_id, 'terms', true, p_terms_words, p_terms_version
  where not exists (select from public.owner_yeses y
    where y.account_id = p_account_id and y.what = 'terms' and y.terms_version = p_terms_version);
  if p_email_words is not null then
    perform public.set_yes(p_account_id, 'email', true, p_email_words, null);
  end if;
  if p_whatsapp_words is not null then
    perform public.set_yes(p_account_id, 'whatsapp', true, p_whatsapp_words, p_whatsapp);
  end if;
end $$;
revoke all on function public.save_welcome(uuid, text, text, text, text, text, text, text, text)
  from public, anon, authenticated;

-- Has the signed-in owner a password? Only yes or no, and only about themselves, so a browser may call it. Somebody who
-- got in by our link before forget_early_password was there can have one that nobody knows: Supabase made it up.
create or replace function public.has_password() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select u.encrypted_password <> '' from auth.users u where u.id = auth.uid()), false)
$$;
revoke all on function public.has_password() from public, anon, authenticated;
grant execute on function public.has_password() to authenticated;

-- Anybody can sign up with somebody else's email and a password of their own, and wait until that person opens our link.
-- So the moment a link confirms an email, a password from before is thrown away. Not for a user that we make by hand
-- (Auto Confirm User): Supabase confirms that one too, but no email with a link ever went out. invited_at: opening an
-- invitation makes up a password that nobody knows, and empties the other two just before.
create or replace function public.forget_early_password() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.encrypted_password := null;
  return new;
end $$;
revoke all on function public.forget_early_password() from public, anon, authenticated;
create trigger on_auth_user_confirmed before update on auth.users
  for each row
  when (old.email_confirmed_at is null and new.email_confirmed_at is not null
    and coalesce(new.confirmation_sent_at, new.recovery_sent_at, new.invited_at) is not null)
  execute function public.forget_early_password();

-- The email "You can start with PlugReply now"

alter table public.alerts drop constraint alerts_kind_check;
alter table public.alerts add constraint alerts_kind_check check (kind in ('learn_done', 'bot_live', 'usage_80', 'usage_100',
  'payment_failed', 'plan_smaller', 'new_enquiry', 'account_deleted', 'let_in'));

-- The oldest 10 emails that may go now and aren't in the queue, or only this one, in the queue or not.
-- An email that isn't true at the moment waits. About a bot: it is paused, hasn't learned anything yet, or got another
-- website address. About messages: some were given back, or a new month began. About old chats: claim_alert looks.
-- About an enquiry: the owner deleted it, or it is a week old, also when renew_alerts started the bot's week again.
-- So do all of them once 50 went in 24 hours, or are being sent now: sign-in emails share the
-- 100 a day of Resend's free plan, and nobody gets in without one.
-- For a deleted account only the email that says so may go. All others wait, for an owner who keeps the account.
create or replace function public.waiting_alerts(p_alert_id uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select a.id from public.alerts a
  join public.accounts c on c.id = a.account_id
  left join public.bots b on b.id = a.bot_id
  where a.status = 'pending' and a.try_after <= now() and a.fresh_until > now()
    and case when p_alert_id is null then a.queued_at is null or a.queued_at <= now() - interval '10 minutes'
      else a.id = p_alert_id end
    and (c.deleted_at is not null) = (a.kind = 'account_deleted')
    and case a.kind
      when 'learn_done' then b.status = 'ready'
      when 'bot_live' then b.status = 'ready' and b.first_seen_at is not null
      when 'plan_smaller' then true
      when 'account_deleted' then true
      when 'let_in' then c.let_in_at is not null
      when 'new_enquiry' then a.created_at > now() - interval '7 days' and exists (
        select from public.leads l where l.bot_id = a.bot_id and l.created_at >= a.created_at)
      when 'payment_failed' then c.plan_source = 'subscription' and c.plan_expires_at > now()
      else a.dedupe_key = public.usage_alert_key(a.account_id, a.kind) and exists (
        select from public.peek_usage(a.account_id) u
        where case a.kind when 'usage_80' then u.used >= u.msg_limit * 0.8 and u.used < u.msg_limit
          else u.used >= u.msg_limit end)
    end
    and (
      select count(*) from public.alerts other
      where other.sent_at > now() - interval '24 hours'
        or (other.status = 'pending' and other.last_error is null and other.try_after > now())
    ) < 50
  order by a.created_at limit 10
$$;
revoke all on function public.waiting_alerts(uuid) from public, anon, authenticated;

-- Takes one email to send it, for 5 minutes. When another worker has it, or it rests after a failure: only the
-- seconds until it is free. Nothing when it is sent, refused, or may not go now.
-- The email about old chats is dropped when the plan wouldn't delete any after all, because the owner deleted them.
-- Then nothing has to wait for it any more.
-- is_last: the fifth email about enquiries of a day. After it no more come that day, see save_lead.
-- website_url: of the bot. For let_in the host that the owner gave us, or nothing.
create or replace function public.claim_alert(p_alert_id uuid)
returns table (kind text, attempts integer, email text, store_name text, website_url text, pages integer,
               wait_seconds integer, used integer, msg_limit integer, plan_name text, resets_on date,
               ends_at timestamptz, chats_go_on date, is_last boolean)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare v_account uuid; v_kind text;
begin
  -- An email about the account: a change of its plan can drop it, so take turns with that.
  select a.account_id, a.kind into v_account, v_kind from public.alerts a where a.id = p_alert_id and a.bot_id is null;
  if v_account is not null then
    perform from public.accounts where id = v_account for no key update; -- before anything else, as everywhere
  end if;
  -- One at a time, so that two can't both be the 50th of the day.
  perform pg_advisory_xact_lock(hashtext('claim_alert'));
  if v_kind = 'plan_smaller' and exists (select from public.waiting_alerts(p_alert_id))
    and not public.loses_chats(v_account, now() + interval '30 days') then
    perform public.drop_alerts(v_account, array['plan_smaller']);
    update public.accounts set chats_kept_until = null where id = v_account and chats_kept_until = 'infinity';
    return;
  end if;
  -- last_error is empty while it is being sent: that is how waiting_alerts counts it.
  update public.alerts set attempts = attempts + 1, last_error = null, try_after = now() + interval '5 minutes'
  where id = p_alert_id and id in (select public.waiting_alerts(p_alert_id))
    and status = 'pending' and try_after <= now(); -- again, for when a slow worker says "sent" right now
  if not found then
    return query
    select null::text, null::integer, null::text, null::text, null::text, null::integer,
      ceil(extract(epoch from a.try_after - now()))::integer,
      null::integer, null::integer, null::text, null::date, null::timestamptz, null::date, null::boolean
    from public.alerts a where a.id = p_alert_id and a.status = 'pending' and a.try_after > now();
    return;
  end if;
  return query
  select a.kind, a.attempts, u.email::text, b.store_name,
    case when a.kind = 'let_in' then w.website else b.website_url end,
    case when b.id is not null then (
      select count(*)::integer from public.sources s
      where s.bot_id = b.id and s.type = 'page' and s.status = 'learned') end,
    null::integer,
    n.used, n.msg_limit,
    case when b.id is null then p.name end,
    case when n.used is not null then public.next_period_start(c.id) end,
    case a.kind when 'payment_failed' then c.plan_expires_at
      when 'account_deleted' then c.deleted_at + interval '7 days' end, -- as in keep_account
    case when a.kind = 'plan_smaller' then ((now() + interval '30 days') at time zone 'utc')::date end,
    case when a.kind = 'new_enquiry' then a.dedupe_key like '%:5' end
  from public.alerts a
  join public.accounts c on c.id = a.account_id
  join public.plans p on p.id = c.plan_id
  join auth.users u on u.id = c.owner_user_id
  left join public.bots b on b.id = a.bot_id
  left join public.welcome_answers w on w.account_id = c.id
  left join lateral public.peek_usage(c.id) n on a.kind in ('usage_80', 'usage_100')
  where a.id = p_alert_id;
end $$;
revoke all on function public.claim_alert(uuid) from public, anon, authenticated;

-- The night, and what the operator does by hand

-- Each night: plans whose time is over become Free, or go to another subscription that is still paid. Says how many.
-- overdue: plans that go on, but whose payment date is 7 days past without news from Dodo. They are only counted: a
-- fault on our side must not take away a plan that is paid.
-- It also deletes sign-ins whose link nobody opened for 7 days, with their account: perhaps somebody typed the email of
-- another person. Here, because the night has few calls left. Never one that we let in. The table is Supabase's: if it
-- ever refuses, the plans above still end, and the logs of Postgres have a warning.
-- Each account is locked first and then looked at again, so a second run, or a plan that was made longer just now, is
-- safe. Always in the same order, so two runs can't block each other for ever.
create or replace function public.end_expired_plans() returns table (ended integer, overdue integer)
language plpgsql security definer set search_path = '' as $$
declare v_account uuid; v_source text; v_ended integer := 0;
begin
  for v_account in select a.id from public.accounts a where a.plan_expires_at <= now() order by a.id loop
    select a.plan_source into v_source from public.accounts a
    where a.id = v_account and a.plan_expires_at <= now()
    for no key update;
    if found then
      if v_source = 'subscription' then
        perform public.settle_plan(v_account);
      else
        perform public.move_plan(v_account, 'free', 'default', null);
      end if;
      v_ended := v_ended + 1;
    end if;
  end loop;
  begin
    delete from auth.users u using public.accounts a
    where a.owner_user_id = u.id and a.let_in_at is null and u.email_confirmed_at is null
      and greatest(u.created_at, u.confirmation_sent_at, u.recovery_sent_at) < now() - interval '7 days';
  exception when others then
    raise warning 'old sign-ins not deleted: %', sqlstate;
  end;
  return query select v_ended, (
    select count(*)::integer from public.accounts a
    join public.billing_accounts b on b.account_id = a.id
    join public.subscriptions s on s.id = b.subscription_id
    where a.plan_source = 'subscription' and a.plan_expires_at is null and s.paid_until <= now() - interval '7 days');
end $$;
revoke all on function public.end_expired_plans() from public, anon, authenticated;

-- Two more numbers: Postgres can't add columns to what a function returns, so it is made again.
drop function public.morning_numbers();
-- What happened in the last 24 hours, for the morning email to the operator. Only numbers.
-- Try-outs count only for ai_answers: they use the free AI of the day too. failed_emails: refused for ever, or tried
-- without success and still waiting. One that wasn't needed any more doesn't count.
-- new_accounts: counted when the email is confirmed. waiting: did the welcome page, and we haven't let them in yet.
create or replace function public.morning_numbers()
returns table (chats integer, answers integer, not_found integer, ai_answers integer, enquiries integer,
               failed_pages integer, failed_emails integer, database_mb integer, new_accounts integer,
               waiting integer)
language sql stable security definer set search_path = '' as $$
  select
    (select count(*)::integer from public.conversations c
     where not c.is_preview and c.visitor_message_count > 0 and c.started_at > now() - interval '24 hours'),
    m.answers, m.not_found, m.ai_answers,
    (select count(*)::integer from public.leads l where l.created_at > now() - interval '24 hours'),
    (select count(*)::integer from public.sources s
     where s.type = 'page' and s.status = 'failed' and s.updated_at > now() - interval '24 hours'),
    (select count(*)::integer from public.alerts a
     where case a.status
       when 'failed' then a.last_error <> 'not_needed' and a.try_after > now() - interval '24 hours'
       when 'pending' then a.last_error is not null and a.fresh_until > now() - interval '24 hours'
     end),
    (pg_database_size(current_database()) / 1048576)::integer,
    (select count(*)::integer from auth.users u where u.email_confirmed_at > now() - interval '24 hours'),
    (select count(*)::integer from public.accounts a join public.welcome_answers w on w.account_id = a.id
     where a.let_in_at is null and a.deleted_at is null)
  from (
    select count(*) filter (where m.outcome = 'answered' and not c.is_preview)::integer as answers,
      count(*) filter (where m.outcome = 'not_found' and not c.is_preview)::integer as not_found,
      count(m.model)::integer as ai_answers
    from public.messages m
    join public.conversations c on c.id = m.conversation_id
    where m.role = 'bot' and m.created_at > now() - interval '24 hours'
  ) m
$$;
revoke all on function public.morning_numbers() from public, anon, authenticated;
-- The default for new functions says this too. Here it must hold, or no morning email comes.
grant execute on function public.morning_numbers() to service_role;

-- For the operator, by hand: who waits. First those who did the welcome page, the longest wait first. The others have
-- only opened our link. Not even our own server may call it, and it reads with the rights of who calls it.
create or replace function public.waiting_list()
returns table (email text, website text, kind text, heard_from text, days_waiting integer)
language sql stable set search_path = '' as $$
  select u.email::text,
    case when w.account_id is null then '(welcome page not done)' else coalesce(w.website, '(no website yet)') end,
    w.kind, w.heard_from, floor(extract(epoch from now() - a.created_at) / 86400)::integer
  from public.accounts a
  join auth.users u on u.id = a.owner_user_id and u.email_confirmed_at is not null
  left join public.welcome_answers w on w.account_id = a.id
  where a.let_in_at is null and a.deleted_at is null
  order by w.account_id is null, a.created_at
$$;
revoke all on function public.waiting_list() from public, anon, authenticated, service_role;

-- For the operator, by hand: this owner may start, and gets the email that says so. Works before the welcome page too:
-- then the owner does that first. Again: nothing happens. NOT_FOUND: no such email, or the account is deleted.
create or replace function public.let_in(p_email text) returns text
language plpgsql set search_path = '' as $$
declare v_account uuid; v_let_in_at timestamptz;
begin
  select a.id, a.let_in_at into v_account, v_let_in_at
  from public.accounts a join auth.users u on u.id = a.owner_user_id
  where lower(u.email) = lower(trim(p_email)) and a.deleted_at is null
  for no key update of a;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if v_let_in_at is not null then
    return 'was in already';
  end if;
  update public.accounts set let_in_at = now() where id = v_account;
  insert into public.alerts (account_id, kind, dedupe_key) values (v_account, 'let_in', 'let_in:' || v_account)
  on conflict do nothing;
  return 'can start now';
end $$;
revoke all on function public.let_in(text) from public, anon, authenticated, service_role;
