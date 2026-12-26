create table public.plans (
  id text primary key, -- 'free' | 'starter' | 'growth'
  name text not null,
  price_inr_paise integer not null, -- open: final prices and GST
  messages_per_month integer not null,
  max_bots integer not null,
  max_pages integer not null, -- learned pages across the account
  max_pdfs integer not null,
  max_faqs integer not null,
  history_days integer not null,
  languages text[] not null, -- subset of {en,hi,ta}
  show_powered_by boolean not null,
  auto_relearn text not null check (auto_relearn in ('none', 'weekly', 'daily')),
  has_insights boolean not null,
  has_alerts boolean not null, -- lead, handover and daily summary emails
  is_active boolean not null default true,
  max_ai_a_day integer not null default 50 -- AI answers in 24 hours, counted for the month or not, see begin_message
);

alter table public.plans enable row level security;
revoke all on public.plans from anon, authenticated;
create policy plans_select on public.plans for select to anon, authenticated using (is_active);
grant select on public.plans to anon, authenticated;

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null unique references auth.users (id) on delete cascade,
  name text not null default '' check (char_length(name) <= 80),
  plan_id text not null default 'free' references public.plans (id), -- only move_plan changes it
  plan_source text not null default 'default'
    check (plan_source in ('default', 'subscription', 'beta')),
  plan_expires_at timestamptz, -- the plan becomes Free then (end_expired_plans); null = no end
  period_anchor timestamptz not null default now(), -- the usage month starts on this day
  alert_settings jsonb not null default '{"lead":true,"handover":true,"daily_summary":false}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz, -- set when the owner deletes the account
  pdf_uses timestamptz[] not null default '{}', -- PDFs started or read again in the last 24 hours, see use_pdf
  answer_uses timestamptz[] not null default '{}', -- answers saved or tried again in the last 24 hours, see use_answer
  -- Until then no chat is deleted for its age. infinity: the plan changed, and the email about old chats isn't out yet
  chats_kept_until timestamptz,
  let_in_at timestamptz, -- null: the owner waits, and can't make a bot or buy a plan. See let_in
  welcome_uses timestamptz[] not null default '{}' -- welcome page saved or news switched on in the last 24 hours, see set_yes
);
create trigger set_updated_at before update on public.accounts
  for each row execute function public.set_updated_at();

-- An owner sees only their own row and changes only the name and alerts, never the plan.
alter table public.accounts enable row level security;
revoke all on public.accounts from anon, authenticated;
create policy accounts_select on public.accounts for select to authenticated
  using (owner_user_id = (select auth.uid()));
create policy accounts_update on public.accounts for update to authenticated
  using (owner_user_id = (select auth.uid()))
  with check (owner_user_id = (select auth.uid()));
grant select on public.accounts to authenticated;
grant update (name, alert_settings) on public.accounts to authenticated;

-- The signed-in owner's account id. Every policy uses it.
create or replace function public.my_account_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.accounts
  where owner_user_id = (select auth.uid()) and deleted_at is null
$$;
revoke all on function public.my_account_id() from public, anon, authenticated;
grant execute on function public.my_account_id() to authenticated;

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

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
