-- The welcome page: who may start, the owner's answers, and what the owner said yes to (plans/sign-up-and-welcome.md).

-- One row for the whole of BellReply, so without an account, like plans. On: a new account waits until let_in. Only by
-- hand, and off on your computer and in tests (seed.sql).
create table public.sign_up_rules (
  id boolean primary key default true check (id), -- there is no second row
  everybody_waits boolean not null default true
);

alter table public.sign_up_rules enable row level security;
revoke all on public.sign_up_rules from anon, authenticated;

-- The answers of one owner. Without a row the owner hasn't done the welcome page yet.
create table public.welcome_answers (
  account_id uuid primary key references public.accounts (id) on delete cascade,
  website text check (website ~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$' and char_length(website) <= 253), -- a host. null: none yet
  -- The lists are in packages/shared/src/schemas/welcome.ts, and a test compares them
  kind text check (kind in
    ('online_shop', 'shop', 'food_travel', 'services', 'factory', 'clinic', 'school', 'other')),
  heard_from text check (heard_from in
    ('google', 'friend', 'whatsapp', 'social', 'saw_chat', 'wrote_to_me', 'other')),
  whatsapp text check (whatsapp ~ '^\+(91[6-9][0-9]{9}|(?!91)[1-9][0-9]{7,14})$'), -- only for news, and only while the owner says yes to it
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

-- The email of an account never changes: that isn't in the product. But anybody who is signed in can ask Supabase for it
-- from their own browser. A stranger could name a customer's email, and when the customer opens Supabase's link, the
-- stranger's password and sign-ins would open the account that now has the customer's email. So the wish is refused, and
-- so is a change that was asked for before this rule was there. By hand, in SQL, an email can still be corrected.
-- deleted_at: when Supabase deletes a user but keeps the row ("soft delete"), it scrambles email_change too, also an
-- empty one. That isn't a wish.
create or replace function public.refuse_email_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'EMAIL_STAYS';
end $$;
revoke all on function public.refuse_email_change() from public, anon, authenticated;
create trigger on_auth_user_email_change before update on auth.users
  for each row
  when (new.deleted_at is null and (coalesce(new.email_change, '') not in ('', coalesce(old.email_change, ''))
    or (new.email is distinct from old.email and new.email = old.email_change)))
  execute function public.refuse_email_change();
