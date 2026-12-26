# BellReply database design

Dec 22, 2026 · @Balaji D

BellReply keeps all its data in one Supabase Postgres database with pgvector, and every row that belongs to a business carries `account_id` so row-level security (RLS) can keep businesses apart. This doc is the schema to build from: tables, indexes, RLS policies, database functions, retention and migration order. It extends the data model in Planning docs for the website chatbot SaaS (section 4) and wins where the two differ.

## Rules for every table

1. Every business-owned table has `account_id uuid not null`, and child tables of a bot also have `bot_id`. Yes, this repeats data on purpose: RLS policies stay one line and fast.
2. RLS is enabled in the same migration that creates the table. A table with RLS on and no policy is closed to the browser, which is the default we want.
3. The dashboard reads with the owner’s login (`authenticated` role). Workers use the Supabase secret key (`sb_secret_...`, the `service_role` database role), which skips RLS, so Workers only call the database functions in this doc, and each takes a `bot_id` or `account_id` worked out on the server.
4. Owners can only change the columns listed under “Owner can update”. Plan, status, keys and usage are never writable from the browser.
5. Names: `snake_case`, plural table names, `id uuid` primary keys (except high-volume tables, which use `bigint identity`), `created_at` and `updated_at` as `timestamptz` in UTC.
6. `packages/db/supabase/schemas/` shows the database as it is now. Change it there first, then generate the migration from it. Never edit a migration that has run, and never change the schema by clicking in the Supabase dashboard.

## Tables at a glance

| Table | One row is | Written by | Owner can |
| --- | --- | --- | --- |
| `plans` | A plan (free, starter, growth) | Migration seed | Read (also signed out) |
| `accounts` | One owner’s account | Sign-up trigger, server | Read, update name and alert settings |
| `bots` | One bot for one website | Dashboard, server | Read, create, update settings (delete through the server, so files go too) |
| `sources` | A page, PDF or FAQ the bot knows | Learning worker, server | Read (delete through the server, so files go too) |
| `chunks` | A searchable piece of a source with its embedding | Learning worker | Nothing |
| `jobs` | One learning run and its progress | Server, learning worker | Read |
| `conversations` | One visitor chat | Chat API | Read, and delete once it has been quiet for 24 hours; its messages go with it, its enquiry stays |
| `messages` | One visitor or bot message | Chat API | Read |
| `leads` | A visitor’s name and phone or email, one per chat | `save_lead()` | Read, delete |
| `handovers` | A visitor asking for the business | Chat API | Read |
| `usage` | Messages used by one account in one month | `use_message()` | Read |
| `subscriptions` | One Dodo subscription, as it was when we last looked. An account can have several | `apply_billing_event()` | Nothing: `my_plan` says what the owner needs |
| `billing_accounts` | An account that wanted to pay: its Dodo customer number, which subscription gives its plan, and the payment page opened last | Server routes, `apply_billing_event()` | Nothing |
| `webhook_events` | A message from Dodo that we had: id, kind, times and what we did, never its text | `apply_billing_event()` | Nothing |
| `alerts` | An email waiting to be sent, or sent | Database functions, in the same step as what it tells about | Nothing |
| `product_events` | A product milestone for your own metrics, without any text, email or phone | Database functions | Nothing |
| `welcome_answers` | The welcome page of one owner: website, kind of business, how they heard of us, and a WhatsApp number while they want news there. No row: not done yet | `save_welcome()`, `set_yes()` | Read |
| `owner_yeses` | One yes, or taking it back: what for (Terms, news by email, news on WhatsApp), the words, the time, and for the Terms their version. Rows are only added | `save_welcome()`, `set_yes()` | Read |
| `sign_up_rules` | The one row that says if new owners wait. No `account_id`: it is about all of BellReply, like `plans` | You, by SQL | Nothing |

`handovers`, `alerts` and `product_events` are new compared with the planning doc. `usage` has no `pages_used`: pages are a running total, so they are counted from `sources`.

## Extensions and helpers

```sql
-- first migration: extensions
create extension if not exists vector with schema extensions;   -- pgvector 0.8+ (halfvec, iterative scan)
create extension if not exists pgcrypto with schema extensions; -- gen_random_bytes

-- updated_at helper used by every table that has updated_at
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at := now(); return new; end $$;
revoke all on function public.set_updated_at() from public, anon, authenticated;

-- Nothing new is open to browsers unless a migration grants it.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
alter default privileges revoke execute on functions from public;
alter default privileges in schema public grant execute on functions to service_role;
```

The last five lines matter: Supabase can give the browser roles access to every new table and function by itself. They are a safety net only: the Supabase CLI chooses the order of the schema files itself, and in a test on 22 Dec 2026 it created `accounts` before these lines ran, which let an owner change their own plan. So every table and function also gets its own `revoke`, as shown in the next sections.

## Plans and accounts

```sql
create table public.plans (
  id text primary key,                         -- 'free' | 'starter' | 'growth'
  name text not null,
  price_inr_paise integer not null,            -- OPEN: final prices and GST
  messages_per_month integer not null,
  max_bots integer not null,
  max_pages integer not null,                  -- total learned pages across the account
  max_pdfs integer not null,
  max_faqs integer not null,
  history_days integer not null,
  languages text[] not null,                   -- subset of {en,hi,ta}
  show_powered_by boolean not null,
  auto_relearn text not null check (auto_relearn in ('none','weekly','daily')),
  has_insights boolean not null,
  has_alerts boolean not null,                 -- lead, handover and daily summary emails
  is_active boolean not null default true,
  max_ai_a_day integer not null default 50     -- AI answers in 24 hours, counted for the month or not: 50, 150, 300
);

insert into public.plans values
 ('free',    'Free',    0,      100,  1, 50,   2,   50,   14,  '{en}',       true,  'none',   false, false, true, 50),
 ('starter', 'Starter', 99900,  2000, 1, 500,  20,  500,  90,  '{en,hi,ta}', false, 'weekly', true,  true,  true, 150),
 ('growth',  'Growth',  249900, 6000, 3, 2000, 100, 2000, 365, '{en,hi,ta}', false, 'daily',  true,  true,  true, 300);

create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null unique references auth.users(id) on delete cascade,
  name text not null default '' check (char_length(name) <= 80),
  plan_id text not null default 'free' references public.plans(id),
  plan_source text not null default 'default'
    check (plan_source in ('default','subscription','beta')),
  plan_expires_at timestamptz,                 -- the plan becomes Free then (end_expired_plans); null = no end
  period_anchor timestamptz not null default now(), -- the usage month starts on this day. Another plan starts a new one
  alert_settings jsonb not null
    default '{"lead":true,"handover":true,"daily_summary":false}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,                      -- set when the owner deletes the account
  pdf_uses timestamptz[] not null default '{}', -- PDFs started or read again in the last 24 hours, see use_pdf
  answer_uses timestamptz[] not null default '{}', -- answers saved or tried again in the last 24 hours, see use_answer
  -- Until then no chat is deleted for its age. infinity: the plan changed, and the email about old chats isn't out yet
  chats_kept_until timestamptz,
  let_in_at timestamptz, -- null: the owner waits, and can't make a bot or buy a plan. See let_in
  welcome_uses timestamptz[] not null default '{}' -- welcome page saved or news switched on in the last 24 hours, see set_yes
);

-- The signed-in owner’s account id. Used by every RLS policy.
create or replace function public.my_account_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from public.accounts
  where owner_user_id = (select auth.uid()) and deleted_at is null
$$;
grant execute on function public.my_account_id() to authenticated;
```

Policies call it as `(select public.my_account_id())` so Postgres runs it once per query, not once per row. It lives in this migration, not the first one, because it can't be created before `accounts` exists.

The plan numbers are the planning doc’s suggested limits; prices and GST are still open, so change the seed, not the code, when they’re decided. One owner has one account at launch (no team logins). A trigger on `auth.users` creates the account at sign-up:

```sql
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.accounts (owner_user_id, name, let_in_at)
  values (new.id, left(coalesce(new.raw_user_meta_data->>'full_name', ''), 80),
    case when not (select r.everybody_waits from public.sign_up_rules r) then now() end);
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();
```

### Waiting, and the welcome page

The tables are in `schemas/welcome.sql`. Two things that don’t depend on each other:

- **Waiting:** `accounts.let_in_at` is empty until `let_in`. Until then `bots_enforce_limits` refuses a bot (`WAITING`), and without a bot there is no reading, no chat and no AI. `sign_up_rules` says that everybody waits, from the first day, and a missing row says the same. `seed.sql` switches it off for your computer and the tests. Everybody who was there before the migration `welcome` is in.
- **The welcome page is done** when the owner has a row in `welcome_answers`. Owners from before see it once too. No chat looks at either, so their bots go on answering.

An owner’s last row in `owner_yeses` for one kind is what counts. The words come from `packages/shared/src/yes-words.ts`, never from the browser. A no deletes the WhatsApp number in the same step.

**A second trigger on `auth.users`,** `on_auth_user_confirmed`: when a link that we sent confirms an email, a password set before is thrown away (docs/05, “Owner sign-in”). A user made by hand with “Auto Confirm User” keeps the password, because no link went out (`confirmation_sent_at`, `recovery_sent_at` and `invited_at` are empty).

**A third one,** `on_auth_user_email_change`: the email of an account never changes (docs/05, “Owner sign-in”). It refuses the wish for another email, and also a change that was asked for before the rule was there (`EMAIL_STAYS`). By hand, `update auth.users set email = …` still works; then change `email` in `auth.identities` too.

## Bots

```sql
create table public.bots (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 40), -- the bot's name in the chat window
  store_name text not null check (char_length(store_name) between 1 and 60), -- the business’s name: from the website (docs/01, Look), else its address
  website_url text not null                    -- https://store.example, no path
    check (website_url ~ '^https://[a-z0-9-]+(\.[a-z0-9-]+)+$' and char_length(website_url) <= 261),
  public_key text not null unique
    default ('pk_' || encode(extensions.gen_random_bytes(18), 'hex')),
  allowed_domains text[] not null default '{}'
    check (cardinality(allowed_domains) <= 3), -- bare hosts: 'store.example', 'staging.store.example'
  look jsonb not null default '{}' check (pg_column_size(look) < 8192),   -- shape: BotLook in packages/shared
  rules jsonb not null default '{}' check (pg_column_size(rules) < 16384), -- shape: BotRules in packages/shared
  languages text[] not null default '{en}',
  status text not null default 'learning'
    check (status in ('learning','ready','paused')),
  first_seen_at timestamptz,                   -- first load on a real allowed site = Live on your website
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  confirmed_url text, -- the address for which the owner said that we may use it. Another website_url asks again
  confirmed_by uuid,  -- the user in auth.users who said so
  confirmed_at timestamptz,
  deleted_at timestamptz -- set when the owner deletes the bot, see delete_bot. It never comes back
);
create index bots_account_id on public.bots (account_id);
```

The JSON shapes live as zod schemas in `packages/shared/src/schemas/bot-settings.ts`, and the dashboard and Workers both validate with them. `botLook` and `botRules` check them before they are saved. Owners save them straight from the browser, so the Workers read them with `readLook` and `readRules`, which use the default for each field that is missing or invalid:

| Field | Type | Default |
| --- | --- | --- |
| `look.color` | hex colour | `#0F766E` |
| `look.logoUrl` | `/logo/<bot>/<random>.png`, a path on the chat server, or null | null (shows the first letters of the business) |
| `look.welcome` | text, max 200 | “Hi! How can I help you?” |
| `look.suggestions` | 0 to 3 texts, max 60 each | “What do you offer?”, “What are your prices?”, “How can I contact you?” |
| `look.position` | `right` or `left` | `right` |
| `look.buttonText` | text, max 20, or null | null (icon only) |
| `look.theme` | `auto`, `light` or `dark`, for the button and the chat window | `auto` (like the visitor’s phone). Looks saved before 24 Dec 2026 don’t have it and count as `auto` |
| `look.design` | `classic`, `clean`, `friendly` or `bold`, for the button and the chat window | `classic`. Looks saved before there were four don’t have it and count as `classic` |
| `rules.tone` | `friendly` or `formal` | `friendly` |
| `rules.avoidTopics` | up to 10 texts, max 60 each | empty |
| `rules.unknownReply` | text, max 300 | “I’m not sure about that. You can ask us directly.” |
| `rules.whatsappNumber` | E.164: `+` and 8 to 15 digits. India: `+91` and a mobile number, 10 digits from 6 to 9 | null |
| `rules.contactEmail` | email | null. Never the sign-in email by itself, because visitors see it |
| `rules.leaveMessage` | boolean | true |
| `rules.leadMode` | `off`, `start`, `after_3`, `when_stuck` | `when_stuck` |
| `rules.leadRequired` | boolean | false |

Triggers on `bots`:

- `bots_enforce_limits` (after insert, so RLS has already refused other owners’ accounts): locks the account row (`for no key update`), then refuses the bot with `WAITING` while the owner isn’t let in, with `LIMIT_REACHED` when the account now has more than `plans.max_bots`. After 5 deleted bots in 24 hours the next one is `TOO_SOON`: each bot writes emails, and all businesses share 50 a day. Without the lock, two requests at the same moment could both pass; 8 at once let exactly one through on 22 Dec 2026.
- `bots_normalize` (before insert or update): lower-cases `allowed_domains`, strips `https://`, a leading `www.`, paths and ports, removes repeats, and refuses anything else that isn’t a plain host with `INVALID_WEBSITE`, because the chat window’s security header is built from them. Refuses to take away the last one with `LAST_WEBSITE`. When an address is taken away it empties `last_seen_at`: we don’t know on which address the button was seen, so it has to be seen again (`first_seen_at` stays). Drops `languages` the plan doesn’t include.
- `set_updated_at` (before update).

## What the bot knows: sources, chunks, jobs

```sql
create table public.sources (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id) on delete cascade,
  bot_id uuid not null references public.bots(id) on delete cascade,
  job_id uuid references public.jobs(id) on delete set null, -- the run this page is waiting in
  type text not null check (type in ('page','pdf','faq')),
  url text,                                    -- pages only
  title text,
  file_key text,                               -- PDFs: key in the private Supabase Storage bucket, pdf/<account>/<random>.pdf. Null once nothing needs the file
  file_size integer check (file_size <= 10485760),
  faq_question text check (char_length(faq_question) <= 300),
  faq_answer text check (char_length(faq_answer) <= 2000),
  content_hash text,                           -- sha-256 of the cleaned text; skip re-learning if unchanged
  priority integer not null default 0,         -- higher = learn first (home, policies, other pages, products, posts, copies in other languages)
  status text not null default 'pending'
    check (status in ('pending','learned','skipped','failed')),
  status_reason text,                          -- a code (SourceReason or PdfReason in packages/shared); the screens turn it into words
  last_learned_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  left_out text[] not null default '{}'        -- notes to a chatbot that aren’t in the chunks; the owner sees them
    check (cardinality(left_out) <= 5),
  unique (bot_id, url)
);
create index sources_bot_status on public.sources (bot_id, status);
create index sources_account_type on public.sources (account_id, type, status);
create index sources_job_id on public.sources (job_id);

create table public.chunks (
  id bigint generated always as identity primary key,
  account_id uuid not null references public.accounts(id) on delete cascade,
  bot_id uuid not null references public.bots(id) on delete cascade,
  source_id uuid not null references public.sources(id) on delete cascade,
  chunk_index integer not null,
  heading text,
  content text not null,
  url text,                                    -- page URL, or null for PDF and FAQ
  token_count integer not null,
  embedding extensions.halfvec(1024) not null, -- bge-m3
  embedding_model text not null,               -- '@cf/baai/bge-m3'
  fts tsvector generated always as
    (to_tsvector('simple', coalesce(heading,'') || ' ' || content)) stored,
  created_at timestamptz not null default now(),
  unique (source_id, chunk_index)
);
create index chunks_bot_id on public.chunks (bot_id);
create index chunks_embedding_hnsw on public.chunks
  using hnsw (embedding extensions.halfvec_cosine_ops);
create index chunks_fts on public.chunks using gin (fts);

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id) on delete cascade,
  bot_id uuid not null references public.bots(id) on delete cascade,
  type text not null check (type in ('learn_site','relearn_site')),
  status text not null default 'queued'
    check (status in ('queued','running','done','failed','cancelled')),
  total integer not null default 0,
  done integer not null default 0,
  skipped integer not null default 0,
  failed integer not null default 0,
  left_out integer not null default 0,         -- pages over the plan’s limit
  error text,                                  -- a code (JobError in packages/shared)
  error_detail text,                           -- for other_site: the website it opens as
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  paused_until timestamptz,                    -- the website asked us to wait until then; null when not waiting
  refusals integer not null default 0,         -- in a row; an ordinary answer sets it back
  pauses integer not null default 0,           -- waits in this run, at most 6; also the round’s number
  confirmed_url text,                          -- the owner’s word this run was started with, copied from the bot
  confirmed_by uuid,
  confirmed_at timestamptz,
  updated_at timestamptz not null default now()
);
create index jobs_bot_created on public.jobs (bot_id, created_at desc);
create unique index jobs_one_active on public.jobs (bot_id) where status in ('queued','running');
```

`removed_files` (`file_key`, `account_id`, `created_at`) remembers the files that nothing needs any more: of removed PDFs, of learned ones, and of those that reading again can’t help. Browsers have no rights on it. Supabase can’t take an upload address back, and it works for 2 hours, so a file could come after its PDF was removed. That is why the file is deleted at once, and again each time the same owner adds a PDF, removes anything, or says that a removed one has arrived. The worker deletes the file of a finished PDF itself, twice if it must. A name goes 3 hours after it was written here, once a deletion worked. If a deletion fails, the name is still there for the next time. An owner who never comes back leaves the name there: the nightly clean-up of phase 4 must take all old ones, and `delete_bot` must write its PDFs in this table.

A job is one run over a website. A PDF or an answer has no job, because its own status is enough. `sources.job_id` says which run is waiting for a page and is cleared when the page is counted, so a repeated message is never counted twice. A run with no change for 15 minutes counts as dead. `create_job` refuses with `TOO_SOON` within an hour of a run that worked or that ended as `refused`, and after 10 runs in 24 hours for one account, because all businesses share the day’s free AI. A run that failed for any other reason can be tried again at once.

`pause_job` writes a refusal on the run and starts the wait, or ends the run as `refused`. A page that is refused again right after a wait goes behind the others: its `priority` drops below 0, as `add_sources` does for pages that couldn’t be used in an earlier run. `get_round` tells the worker which round the run is in and how long it still waits, and `resume_job` ends the wait, once. `paused_until` is null again when the run goes on or ends in any way. `finish_job_step` with `refused` counts a page that got a 403, and ends the run at the 4th refusal in a row. A page that was read, is gone, is too big, has no text, isn’t a page or leads to another website sets the count back; one that the owner removed or `robots.txt` closes doesn’t. A waiting run keeps its status, and starting the wait counts as a sign of life, so it isn’t dead: one wait is 5 minutes at most.

`confirm_website(p_account_id, p_bot_id)` keeps the owner’s word that we may use the website (the tick box): for which address, who and when. `create_job` refuses with `NOT_CONFIRMED` while `confirmed_url` isn’t the bot’s `website_url`, so a new address asks again, and a bot made before we asked is asked at its next start. A run that is already going isn’t stopped, and what the bot knows stays. The first yes for an address stays: a second one, from an old tab for example, doesn’t move its date. `create_job` copies the word onto the run, so when the bot moves to another address we can still show who said yes, when, and for which website we read. The owner can read these columns, as in `bots`, and never write them. They go when the bot or the account is deleted.

`change_website(p_account_id, p_bot_id, p_host)` points a bot at another website. `POST /api/bots/:botId/learn` calls it before `create_job`. It refuses with `NOT_FOUND` for another account’s bot, `JOB_RUNNING` while a live run is going, and `HAS_PAGES` once a page is learned. It deletes the pages the bot couldn’t read, swaps the old address in `allowed_domains` (or adds the new one when the owner had removed the old one, and refuses with `LIMIT_REACHED` when 3 others are there), and sets both names back to the address, because they came from the old website. The bot’s earlier runs become `cancelled`: a run that died is closed, so its late worker can’t bring back old pages, and the new website doesn’t wait an hour for the old one. When the same address is typed again, with or without `www.`, runs that had ended stay as they are, so the hour’s rest stays too. All of them still count for the 10 runs a day. In phase 4, when owners can type their own names in Look, that reset must keep a name the owner typed. It also empties `first_seen_at` and `last_seen_at`, so the bot isn’t “Live” on a website where nobody put the button.

One known gap, only inside the owner’s own bot: `name_business` doesn’t check which run calls it, so a worker that was quiet for over 15 minutes could still put the old website’s name on a bot whose address just changed.

When there are more pages than the plan allows, pages that couldn’t be read last time go behind pages never tried, so they don’t hold a place for ever.

When a page can’t be opened during “Learn again”, what the bot knew from it stays. When the page is gone, blocked or removed, its pieces are deleted. A page the owner removed keeps its row, so “Learn again” doesn’t bring it back.

Re-learning a page replaces its chunks in one transaction (delete by `source_id`, insert new), so a retried queue message never leaves duplicates. Each bot has at most about 8,000 chunks (2,000 pages), so if HNSW with a `bot_id` filter returns too few rows, an exact scan on `chunks_bot_id` is fast enough too; check with `explain analyze` on seeded data.

## Chats, leads and handovers

```sql
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id) on delete cascade,
  bot_id uuid not null references public.bots(id) on delete cascade,
  visitor_id text not null,                    -- random id kept in the chat window’s storage
  page_url text check (page_url !~ '[?#]'),    -- what comes after ? can hold a name or an email
  is_preview boolean not null default false,   -- the owner’s try-out: not counted for the month, never in Chats
  visitor_message_count integer not null default 0,
  unanswered_count integer not null default 0, -- questions the bot didn’t know (not_found)
  started_at timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);
create index conversations_bot_last on public.conversations (bot_id, last_message_at desc) where not is_preview;
create index conversations_account_started on public.conversations (account_id, started_at);

create table public.messages (
  id bigint generated always as identity primary key,
  account_id uuid not null references public.accounts(id) on delete cascade,
  bot_id uuid not null references public.bots(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  client_message_id uuid,                      -- questions: makes a resend safe
  question_id bigint unique,                   -- answers: the question’s id, so a question has one answer
  role text not null check (role in ('visitor','bot')),
  content text not null check (char_length(content) <= 4000),
  source_ids uuid[] not null default '{}',
  outcome text check (outcome in ('answered','not_found','limit_reached','ai_unavailable')), -- answers
  counted boolean not null default false,      -- it used one of the month’s messages: the question and its answer
  model text,                                  -- the AI that was asked, also when it didn’t know. Null: no AI
  tokens_in integer,
  tokens_out integer,
  latency_ms integer,
  answering_since timestamptz,                 -- questions: an answer is being written. Null again once it is saved
  created_at timestamptz not null default now()
);
create index messages_conversation on public.messages (conversation_id, id);
create index messages_bot_created on public.messages (bot_id, created_at);
create index messages_account_created on public.messages (account_id, created_at);
create index messages_answering on public.messages (account_id, answering_since) where answering_since is not null;
create index messages_words on public.messages using gin (public.chat_words(content)); -- the search in Chats
create unique index messages_client_id on public.messages (conversation_id, client_message_id)
  where client_message_id is not null;

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id) on delete cascade,
  bot_id uuid not null references public.bots(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete set null, -- null: the chat is deleted
  name text check (char_length(name) <= 80),   -- may be missing
  phone text check (phone ~ '^\+(91[6-9][0-9]{9}|(?!91)[1-9][0-9]{7,14})$'),
  email text check (char_length(email) <= 254),
  consent_text text not null check (char_length(consent_text) <= 200), -- the exact sentence the visitor saw
  consent_at timestamptz not null default now(), -- when they agreed to it, the last time they sent the form
  created_at timestamptz not null default now(), -- the first time
  tries integer not null default 1,            -- how often this chat sent the form
  check (phone is not null or email is not null)
);
create unique index leads_conversation on public.leads (conversation_id) where conversation_id is not null;
create index leads_bot_created on public.leads (bot_id, created_at desc);

create table public.handovers (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id) on delete cascade,
  bot_id uuid not null references public.bots(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete set null,
  channel text not null check (channel in ('whatsapp','email','message')),
  visitor_name text,
  visitor_contact text,
  message text check (char_length(message) <= 500),
  created_at timestamptz not null default now()
);
create index handovers_bot_created on public.handovers (bot_id, created_at desc);
```

`handovers` isn’t built yet: it comes in phase 7, with `conversations.handed_over` and `conversations.language`. A trigger then sets `handed_over`, so the filter in Chats stays correct without extra code. “With an enquiry” has no column: it looks in `leads`, so it is right again when an enquiry is deleted. Nothing uses Supabase Realtime: screens ask every 3 seconds.

### Who calls what for chats and enquiries

**A screen of the dashboard**, as the signed-in owner. Row-level security keeps to their own rows, so one more `eq` for the bot is enough.

| To | Call |
| --- | --- |
| List, filter and search chats | `listChats(supabase(), { botId, filter, search, after }, signal)` from `@bellreply/db/functions`. It gives `{ chats, older }`: up to 30, and where the next 30 begin (`after`), or null. Give `older` back unchanged: a `Date` would cut the time short and skip chats. Raises `DbError` with `NOT_FOUND` for a bot that isn’t theirs, `NO_ANSWER` without internet |
| Ask “is there anything new?” | `from("conversations").select("last_message_at").eq("bot_id", botId).eq("is_preview", false).order("last_message_at", { ascending: false }).limit(1)`. When it changed, load the first 30 again. An enquiry changes it too |
| Read one chat | `conversations` by `id` (with `is_preview` false), `messages` by `conversation_id` in the order of `id`, `leads` by `conversation_id`, and `sources` by the `source_ids` of the answers. A removed page has `status_reason` `removed`: no “From:” |
| Delete a chat | `from("conversations").delete().eq("id", id).select("id")`. An empty list means that nothing was deleted: it isn’t there any more, or it was used less than 24 hours ago. Compare `last_message_at` to say which |
| Read enquiries | `from("leads").select("id, conversation_id, name, phone, email, consent_text, consent_at, created_at").eq("bot_id", botId)`, newest first by `created_at`. `name`, `phone` and `email` can each be null, but never phone and email both. `conversation_id` is null when the chat is deleted. `readablePhone` in `packages/shared/src/phone.ts` writes `98765 43210` |
| Delete an enquiry | `from("leads").delete().eq("id", id).select("id")`. No waiting. The chat stays |

**The chat worker.** `POST /api/v1/session` answers with `leadForm: { when, consentText }` (`schemas/chat.ts`), and without it when `leadMode` is `off` or it is a try-out. `consentText(storeName)` in `schemas/leads.ts` makes the sentence. `POST /api/v1/leads` checks the body with `leadRequest`, then calls `saveLead(db, { accountId, botId, conversationId, name, phone, email, consentText })`: the three ids and the sentence from the pass, the rest from the form. It answers `{ saved: true }`. Errors: `NOT_FOUND` (no such chat any more, a try-out, a deleted account), `BOT_NOT_FOUND` (paused), `TOO_SOON` (the 6th time in this chat, or the 101st new enquiry of this bot in 24 hours).

**The learning worker**, each night. `purgeExpiredHistory(db)` deletes up to 200 chats and gives their number: again until it gives 0, at most 20 times. `listExpiredFiles(db)` gives up to 100 names of files in the store of PDFs: delete them there, and only when that worked call `forgetExpiredFiles(db, { keys })`. Again until the list is empty; stop at the first failure, the next night does the rest.

## Usage, billing and outbox

```sql
create table public.usage (
  account_id uuid not null references public.accounts(id) on delete cascade,
  period_start date not null,
  messages_used integer not null default 0,
  primary key (account_id, period_start)
);

create table public.subscriptions (
  id text primary key, -- Dodo's number
  account_id uuid not null references public.accounts (id) on delete cascade,
  plan_id text not null references public.plans (id), -- of its product
  status text not null check (status in
    ('pending', 'active', 'past_due', 'on_hold', 'paused', 'cancelled', 'failed', 'expired')),
  is_paid boolean not null, -- one of its payments came, ever. Until then it gives no plan, whatever its status
  cancel_at_end boolean not null,
  -- The next payment date. No proof of a payment: Dodo moves it a month on before the money for that month is there.
  -- Null while it is pending: then Dodo gives the moment it was made
  paid_until timestamptz check (paid_until is not null or status = 'pending'),
  next_plan_id text references public.plans (id), -- a planned move to a smaller plan
  next_plan_at timestamptz,
  -- A later payment failed and is still open: the plan stays until then. Set once for each failed payment
  unpaid_until timestamptz,
  -- It gives no plan from then on. infinity: it goes on. -infinity: it is over, or was never paid
  ends_at timestamptz not null,
  created_at timestamptz not null,
  looked_at timestamptz not null -- an older look at Dodo changes nothing any more
);

create table public.billing_accounts (
  account_id uuid primary key references public.accounts (id) on delete cascade,
  customer_id text not null unique, -- Dodo's number. It says which account a message is about
  -- The one that gives the account its plan, as long as plan_source is 'subscription'. After that the last one that did
  subscription_id text references public.subscriptions (id) on delete set null,
  checkout_plan_id text references public.plans (id), -- the payment page that was opened last, see billing_of
  checkout_url text,
  checkout_at timestamptz
);

create table public.webhook_events (
  id text primary key, -- Dodo's webhook-id, the same each time it is sent again
  type text not null, -- subscription.renewed, ...
  received_at timestamptz not null default now(),
  looked_at timestamptz, -- when we asked Dodo for the subscription
  result text not null check (result in
    ('applied', 'older', 'ignored', 'unknown_customer', 'unknown_product', 'not_at_dodo'))
);

create table public.alerts (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts (id) on delete cascade,
  bot_id uuid references public.bots (id) on delete cascade, -- null: it is about the account
  kind text not null check (kind in
    ('learn_done', 'bot_live', 'usage_80', 'usage_100', 'payment_failed', 'plan_smaller', 'new_enquiry',
     'account_deleted', 'let_in')),
  -- learn_done:<bot>, bot_live:<bot>, usage_80:<account>:..., plan_smaller:<account>:..., new_enquiry:<bot>:<day>:<1 to 5>,
  -- account_deleted:<account>:..., let_in:<account>
  dedupe_key text not null unique,
  status text not null default 'pending' check (status in ('pending', 'sent', 'failed')),
  attempts integer not null default 0,
  queued_at timestamptz, -- when it was last given out for the queue, see alerts_to_queue
  try_after timestamptz not null default now(), -- a worker is sending it, or it failed and rests until then
  -- Later it isn't news any more, see renew_alerts. infinity: it always is. -infinity: it was dropped, see drop_alerts
  fresh_until timestamptz not null default now() + interval '7 days',
  last_error text, -- codes only: the words of an error can hold the address
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  constraint alerts_bot check (bot_id is not null or kind not in ('learn_done', 'bot_live', 'new_enquiry'))
);
create index alerts_pending on public.alerts (created_at) where status = 'pending';

create table public.product_events (
  id bigint generated always as identity primary key,
  account_id uuid not null references public.accounts (id) on delete cascade,
  bot_id uuid, -- null for signed_up. No reference: a deleted bot still happened
  name text not null check (name in
    ('signed_up', 'bot_created', 'learning_done', 'preview_question', 'bot_live', 'first_visitor_message')),
  created_at timestamptz not null default now(),
  unique (account_id, bot_id, name)
);
```

The unique `dedupe_key` is what makes “no alert is sent twice” true: inserting the same alert again does nothing (`on conflict do nothing`).

`alerts` and `product_events` are built with only what the phases so far need. Later phases add their part when they need it:

- **`alerts.kind`:** later also `handover`, `daily_summary`, `payment_method`. The key of the summary: `daily:<account>:<date>`.
- **`new_enquiry`** (phase 6): one for each new enquiry on a plan with `has_alerts`, at most 5 a day in India for each bot. The day and the number are in the key, so the database itself can’t hold a sixth. The row says nothing about the visitor. An owner who has `lead: false` in `alert_settings` gets none; there is no screen for it yet.
- **Emails about the account, not a bot** (phase 5): `usage_80`, `usage_100`, `payment_failed`, `plan_smaller`. They have no `bot_id`, and go out also while a bot learns or is paused. The key of the two about messages names the month’s first day **and** the moment the account got its plan: a new plan can start a new month on the same day. The key of `payment_failed` names the subscription and the last day of that failed payment, so each failed payment has one.
- **`account_deleted`** (deleting an account): the only email of a deleted account. Its key names the moment, so deleting, keeping and deleting again writes a second one. At most 3 in 24 hours, because all businesses share the 50 of a day.
- **`let_in`** (the welcome page): “You can start”, once for each account. It says that the website is filled in only when the owner gave us one.
- **`product_events.name`:** the rest of the list in BellReply product spec, “What we measure”. An event that may happen many times, like `lead_captured`, doesn’t fit the unique rule: limit the rule to the six names of now.

### Changing the plan

`move_plan` is the only function that writes `plan_id`. `grant_beta` (you, by hand), `end_expired_plans` (each night, and only to Free) and `settle_plan` (what is paid at Dodo) call it. The same plan again only gets its new source and end. Another plan does all of this in one step:

- **A new month of messages at 0.** `period_anchor` is now. The month is saved as a day, and a plan often ends on the day its month began, so what was used that day is set back to 0 too.
- **Emails that wait** about the old plan's messages or chats are dropped.
- **Old chats stay for now**, when the new plan would delete some of them within the next 30 days. It looks 30 days ahead, and not only at today: a chat of 13 days would go one night after a move to Free, without a word to the owner. Only chats that the owner can see count.

| `accounts.chats_kept_until` | Means | Becomes |
| --- | --- | --- |
| empty, or over | Chats go after the days of the plan | `infinity`, when the plan changes and old chats would go |
| `infinity` | The email `plan_smaller` isn't out yet. No chat goes for its age, however long that takes | 30 days from the moment the email is sent, or refused for ever. Empty, when the email isn't needed any more: the owner deleted those chats, or the next plan keeps them |
| a day to come | The owner was told. No chat goes for its age before it | Over. Or `infinity` again with the next change, so it never gets earlier |

An email that is on its way while the plan changes again doesn't start the 30 days: they belong to the new email. Empty chats go after 2 days all the time.

### What is paid at Dodo

`apply_billing_event` saves how a subscription is now, and `settle_plan` works the plan out from all subscriptions of the account. The account’s row is locked first, and everything is one transaction: if a step fails, nothing is kept, and Dodo sends the message again.

`subscriptions.ends_at` says until when a subscription may give a plan:

| Dodo says | `ends_at` |
| --- | --- |
| Any state, but no payment of it ever came (`is_paid` is false) | `-infinity`: no plan, no 3 days and no email. Dodo can say `active` before the money is there. Once paid it stays paid |
| `active` | `infinity`. With a planned end: the paid day |
| `past_due`, `on_hold` | `unpaid_until`: Dodo’s day (`past_due_ends_at`), or 3 days after we first saw it. It is set once for each failed payment, and only `active` clears it |
| `cancelled` with a planned end | The paid day, but not later than the end we knew, or than `unpaid_until` when a payment is still open. A safety net: when Dodo carries out a planned end, it says `cancelled` without one (seen in test mode, 25 Dec 2026) |
| `cancelled`, `expired`, `failed` | `-infinity`: over |
| `pending`, `paused` | `infinity`, or `unpaid_until` when a payment is still open. They never start a plan. For `pending`, `paid_until` stays empty: Dodo gives the moment it was made, not a paid day |

`paid_until` is the next payment date, and no proof of a payment: Dodo moves it a month on within seconds, and says `active` while the money is still on its way. So the days after a failed payment never count from it.

Then, in this order:

1. **The newest active one that was ever paid counts**, by Dodo’s `created_at`. It also takes the place of Free or a beta. Two active ones: the answer says `two_subscriptions`.
2. **The one that gives the plan today goes on until its `ends_at`**, with the plan the account has: a failed payment never moves up or down. Only a newer active one takes its place before that. An older active one waits until it is over.
3. **Else, when the plan came from a subscription, it is Free.** A beta or Free stays as it is. So the end of an old subscription changes nothing, and a plan that has ended comes back only with `active`.

A month that is paid on time, or late but before the plan ended, keeps `period_anchor`: the count of messages began by itself on its day, and doesn’t begin again. When the plan had ended, paying brings it back with a new month.

## Row-level security policies

In the same schema file as each table, right after it: turn RLS on, `revoke all` from `anon` and `authenticated`, then grant only what this table lists. Everything else stays closed.

| Table | Select | Insert | Update | Delete |
| --- | --- | --- | --- | --- |
| `plans` | Everyone, `is_active` rows (also `anon`, for the pricing page) | No | No | No |
| `accounts` | `owner_user_id = auth.uid()` | No (trigger) | Columns `name`, `alert_settings` | No (server route) |
| `bots` | Own account, not deleted | Own account, limit trigger. Deleted ones don’t count | Columns `name`, `store_name`, `allowed_domains`, `look`, `rules`, `languages` | No (server route) |
| `welcome_answers`, `owner_yeses` | Own account | No | No | No |
| `sources`, `jobs`, `messages`, `handovers`, `usage` | Own account. `jobs` and `messages`: not of a deleted bot | No | No | No (sources: server route) |
| `conversations` | Own account, not of a deleted bot | No | No | Own account, when `last_message_at` is more than 24 hours ago. The day’s limit counts the AI answers of the last 24 hours, and each of them moves `last_message_at`, also one that is only being written. So deleting never takes one off that count |
| `leads` | Own account, not of a deleted bot | No | No | Own account |
| `chunks`, `subscriptions`, `billing_accounts`, `webhook_events`, `alerts`, `product_events`, `sign_up_rules` | No | No | No | No |

```sql
alter table public.bots enable row level security;
revoke all on public.bots from anon, authenticated;

create policy bots_select on public.bots for select to authenticated
  using (account_id = (select public.my_account_id()));
create policy bots_insert on public.bots for insert to authenticated
  with check (account_id = (select public.my_account_id()));
create policy bots_update on public.bots for update to authenticated
  using (account_id = (select public.my_account_id()))
  with check (account_id = (select public.my_account_id()));

-- Column-level limits: RLS decides which rows, grants decide which columns.
grant select on public.bots to authenticated;
grant insert (account_id, name, store_name, website_url, allowed_domains, look, rules, languages)
  on public.bots to authenticated;
grant update (name, store_name, allowed_domains, look, rules, languages)
  on public.bots to authenticated;

revoke all on public.accounts from anon, authenticated;
grant select on public.accounts to authenticated;
grant update (name, alert_settings) on public.accounts to authenticated;

-- Signed-out visitors can read plans and nothing else.
revoke all on public.plans from anon, authenticated;
grant select on public.plans to anon, authenticated;
```

Write the other tables’ policies and grants in the same pattern; a table with a policy but no grant stays closed. The column grants matter as much as the policies: without them an owner could set their own `plan_id` to growth from the browser console.

## Database functions

All functions below are `security definer` with a fixed `search_path` (not `chat_words`, which reads no table). After each function, write `revoke all on function public.<name>(<argument types>) from public, anon, authenticated;` so only `service_role` (Workers and server routes) can call it. Four exceptions may be called by a signed-in owner: `my_account_id`, which the policies need, `list_chats`, `my_plan` and `has_password`. Trigger functions get the `revoke` too.

| Function | Called by | Does |
| --- | --- | --- |
| `resolve_bot(p_public_key)` | Chat API, session start | Returns bot id, account id, names, allowed domains, look, rules, languages, status and `show_powered_by`, or nothing if the bot, account or plan is not active. `languages` are the plan’s: `bots.languages` is `{en}` for everybody until a screen lets the owner choose |
| `current_period_start(p_account_id)` | Usage functions | The latest monthly anniversary of `period_anchor` (UTC), for every plan. `move_plan` moves `period_anchor` when a plan starts, so yearly plans still get their messages monthly |
| `next_period_start(p_account_id)` | Only inside `my_plan` and `claim_alert` | The day the count starts again. For a month that began on the 31st it is the 1st after a shorter month, because `current_period_start` sees the change only then |
| `peek_usage(p_account_id)` | `begin_message` | Returns used and limit, no change (cheap early exit) |
| `use_message(p_account_id, p_question_id)` | Chat API, before calling the AI. Not for a try-out | Adds one message if under the limit, in one atomic step; returns allowed, used, limit. With the question’s id a question uses one only once, also when its first try died and it is sent again, and none when it has its answer already. A deleted chat: not allowed |
| `release_message(p_account_id, p_question_id)` | Chat API, when the AI fails or doesn’t know, and `save_answer` | Gives the message back (minus one, never below zero). With the question’s id only once, and not after its answer is saved. When the month has just changed, the message comes off the new month: rare, and good for the owner, so we accept it |
| `start_conversation(p_account_id, p_bot_id, p_visitor_id, p_page_url, p_is_preview, p_conversation_id)` | Chat API, session | A new chat. Or the one with this id and its last 30 messages, when it is of the same visitor and bot and its last message is under 24 hours old. A try-out goes on only as a try-out. Cuts what comes after `?` or `#` from the page’s address. Each message has its `outcome`, so an old fallback gets its buttons again |
| `begin_message(p_account_id, p_bot_id, p_conversation_id, p_client_message_id, p_text)` | Chat API, right after the speed limits | Saves the question once and says what to do: see below |
| `save_answer(p_account_id, p_bot_id, p_conversation_id, p_question_id, p_text, p_outcome, p_source_ids, p_model, p_tokens_in, p_tokens_out, p_latency_ms)` | Chat API | Saves how a question ended, once. Any outcome other than `answered` gives the question’s message back, also one that a dead first try used. So an answer that was cut short halfway is saved as `answered`, and counts. Returns saved, counted, and up to 3 sources with title and address. A second call changes nothing. No row when the chat was deleted meanwhile. Except for a try-out it ends with `write_usage_alerts` |
| `answer_sources(p_bot_id, p_source_ids)` | Only inside the three above | Title and address of up to 3 sources of this bot. An answer’s title is its question. A page that the owner removed is left out |
| `match_chunks(p_bot_id, p_embedding, p_query, p_match_count, p_candidates)` | Chat API | Hybrid search inside one bot; returns chunk, source, url, heading, content, similarity, whether a keyword matched, score |
| `replace_source_chunks(p_source_id, p_title, p_content_hash, p_embedding_model, p_chunks jsonb, p_left_out)` | Learning worker | Deletes and re-inserts a source’s chunks in one transaction, sets status learned. `p_left_out`: the notes to a chatbot that aren’t in the chunks, at most 5; without it the source has none any more. They also go when a page is skipped or removed. Raises `REMOVED` when the page is no longer wanted |
| `save_faq(p_account_id, p_bot_id, p_source_id, p_question, p_answer)` | Server route | Changes the answer with this id, or adds it when there is none, and leaves it `pending`. The browser picks the id of a new one, so a lost reply doesn’t make two. `NOT_FOUND` when the id is another owner’s, another bot’s, a page’s or a PDF’s. `LIMIT_REACHED` over the plan’s number across the account. Null, and no change, when the same text is learned already. `TOO_SOON` over the day’s number |
| `retry_faq(p_account_id, p_source_id)` | Server route | Leaves an answer `pending` again, with the text it has. False when it is learned already. Counts for the day (`TOO_SOON`) |
| `use_answer(p_account_id)` | Only inside `save_faq` and `retry_faq` | Counts a save in `accounts.answer_uses`. `TOO_SOON` after 100 in 24 hours, because all businesses share the learning queue and the free AI. This is the only place with that number |
| `count_use(p_uses, p_max)` | Only inside `use_answer` and `use_pdf` | Drops what is older than 24 hours, and adds now or raises `TOO_SOON` |
| `fail_faq(p_source_id, p_reason)` | Learning worker, server route | Marks an answer failed; an older text stays in use. False when a newer message has learned it |
| `get_faq(p_source_id)` | Learning worker | The question, the answer, and whether this text is learned. Nothing for a deleted account |
| `learn_faq(p_source_id, p_question, p_answer, p_embedding_model, p_token_count, p_embedding)` | Learning worker | Saves the answer as one chunk. Returns false, and saves nothing, when the text changed or is gone |
| `add_pdf(p_account_id, p_bot_id, p_source_id, p_title, p_file_key, p_file_size)` | Server route | Makes the row of a PDF before its file is there: `pending`, `uploading`, with the id the browser picked. Returns the key for the file; asked again with the same id while it uploads, the first key. First removes this account’s uploads older than 2 hours. `LIMIT_REACHED` over the plan’s number across the account, `TOO_SOON` over the day’s |
| `use_pdf(p_account_id)` | Only inside `add_pdf` and `retry_pdf` | Counts a PDF that is started or tried again in `accounts.pdf_uses`. `TOO_SOON` after `max_pdfs` + 20 in 24 hours, removed ones included, because all businesses share the space, the downloads and the free AI. This is the only place with that number |
| `retry_pdf(p_account_id, p_source_id)` | Server route | The file came, or the owner tries again: `pending` without a reason. False when it is finished, or has waited for less than 2 minutes. Trying again counts for the day (`TOO_SOON`) |
| `get_pdf(p_source_id)` | Learning worker | The file’s key (null when the PDF is finished), the title, and whether it is learned or still waits. Nothing for a deleted account |
| `learn_pdf(p_source_id, p_reason, p_embedding_model, p_chunks, p_left_out)` | Learning worker | Saves the chunks and the notes that were left out. `p_reason` is `cut_short` or null. Lets go of the file (`release_file`). Returns false when the PDF is gone |
| `fail_pdf(p_source_id, p_reason)` | Learning worker, server route | Marks a PDF failed. Lets go of the file for `not_a_pdf` and `no_text`. False when it is finished already |
| `release_file(p_source_id)` | Only inside `learn_pdf` and `fail_pdf` | Moves the file’s key from `sources` to `removed_files` |
| `delete_source(p_account_id, p_source_id)` | Server route | Forgets a page (its row stays), an answer or a PDF. Gives a PDF’s file key back and writes it in `removed_files`; null when its file has gone already |
| `files_to_remove(p_account_id)`, `forget_files(p_account_id, p_file_keys)` | Server route | The keys in `removed_files`, and taking those older than 3 hours off when the files are really gone |
| `account_page_count(p_account_id)` | Learning worker | Learned pages across the account, for the plan’s page limit |
| `mark_bot_seen(p_bot_id)` | Chat API, config request | Sets `first_seen_at` once and `last_seen_at` at most every 10 minutes. The first time writes `bot_live`, the alert and the event. When it wrote something it returns `alerts_to_queue`, else nothing |
| `refresh_bot(p_bot_id)` | Only inside the learning functions | Makes a bot `ready` once it has learned something and no run is going. Writes the `learn_done` alert and the `learning_done` event |
| `enqueue_alert(p_account_id, p_bot_id, p_kind)`, `add_event(p_account_id, p_bot_id, p_name)` | Only inside other functions | One row in `alerts` or `product_events`; nothing when it is there already |
| `write_usage_alerts(p_account_id)` | Only inside `save_answer` | At 80% or more of the month’s messages the email `usage_80`, at 100% `usage_100`, each once a month. Below 80% it only reads the count. At 100% a waiting `usage_80` is dropped, because the other email says it all |
| `usage_alert_key(p_account_id, p_kind)` | Only inside the two around it | The `dedupe_key` of this month’s email about messages |
| `drop_alerts(p_account_id, p_kinds)` | Only inside `write_usage_alerts`, `move_plan`, `settle_plan`, `keep_account` and `claim_alert` | Waiting emails that aren’t true any more: `failed`, with `not_needed`. One that is being sent right now may still end as sent |
| `alerts_to_queue()` | Learning worker, the chat API after an enquiry, the door for Dodo’s messages, and inside `mark_bot_seen` | At most 10 emails that the caller puts in the queue. Each is given out once in 10 minutes |
| `waiting_alerts(p_alert_id)` | Only inside `alerts_to_queue` and `claim_alert` | The oldest 10 emails that may go now and aren’t in the queue, or only this one. About a bot: not when it isn’t `ready` (paused, or nothing learned), or when a “live” bot got another website address and wasn’t seen there yet. About messages: only while the count still says so, in the same month and plan. About a payment: only before the plan ends. About an enquiry: for a week, while an enquiry since then is still there. Never when the account is deleted, after its week (`fresh_until`), or when 50 went in 24 hours for all accounts. This is the only place with that number |
| `renew_alerts()` | Trigger on `bots` | Starts the week of the bot’s waiting emails again when it becomes `ready` or its button is first seen |
| `claim_alert(p_alert_id)` | Learning worker | Takes one email for 5 minutes, and gives the sign-in address and what the email says: about a bot the business’s name, the website and the number of learned pages, else the plan’s name with the messages and the day of the new ones, the plan’s end, or the day old chats go. For `let_in` the website is the one from the welcome page, or nothing. About an enquiry only `is_last`: it is the fifth of its day. Drops the email about old chats when none would go. When another worker has it or it rests after a failure: only the seconds until it is free. Nothing when it is sent or may not go. One claim at a time, so the 50 are never passed |
| `finish_alert(p_alert_id, p_error, p_wait_seconds)` | Learning worker | No error: `sent`. An error with seconds: waits so long. An error alone: `failed`. The error is a code, never Resend’s words. For `plan_smaller`, sent or failed: starts the 30 days, see “Changing the plan” |
| `list_chats(p_bot_id, p_filter, p_search, p_before, p_before_id)` | **The owner’s browser** | The bot’s chats, newest first by `last_message_at`, up to 31: the 31st only says that there are more. Returns id, first question (200 letters), `last_message_at`, `unanswered_count`, `has_lead`. Filters: `all`, `lead`, `unanswered`. Leaves out try-outs, and chats without a question or an enquiry. `p_before` and `p_before_id` are the last chat seen. `NOT_FOUND` for a bot that isn’t the owner’s. More about it below |
| `chat_words(p_text)` | Only inside `list_chats`, and the index `messages_words` | The words of a message for the search |
| `save_lead(p_account_id, p_bot_id, p_conversation_id, p_name, p_phone, p_email, p_consent_text)` | Chat API | One enquiry per chat, with the sentence the visitor agreed to and the time. Sent again, the new one takes the place of the old. Moves the chat’s `last_message_at`. `NOT_FOUND` when the ids don’t belong together, for a try-out, and when the chat or account was deleted. `BOT_NOT_FOUND` when the bot is paused. `TOO_SOON` after 5 times in one chat, or 100 new ones for the bot in 24 hours. A new one writes the email `new_enquiry`, up to 5 a day; the caller then asks `alerts_to_queue`. `limits.ts` has the same three numbers, and a test compares them |
| `morning_numbers()` | Learning worker, at night | The numbers of the last 24 hours for the morning email, of all accounts together. No text and no names. Also `new_accounts`, counted when the email is confirmed, and `waiting`: all who did the welcome page and aren’t let in yet |
| `save_welcome(p_account_id, p_website, p_kind, p_heard_from, p_terms_words, p_terms_version, p_email_words, p_whatsapp_words, p_whatsapp)` | Server route | The welcome page in one step: the answers, and a yes for each box that was ticked. Without words: only the answers, changed later. `NOT_FOUND` when the page isn’t done yet, or for a deleted account. Again: no second yes. `TOO_SOON` after 20 changes in 24 hours, together with `set_yes` |
| `set_yes(p_account_id, p_what, p_is_yes, p_words, p_whatsapp)` | Server route, and inside `save_welcome` | News by `email` or `whatsapp`, on or off. Gives the moment of the yes, or null. The same again adds no row, another number is a new yes. A no always counts, also after 20 changes |
| `has_password()` | **The owner’s browser** | Whether the signed-in owner has a password. For “Set” or “Change” in Settings, and whether a new owner sees the password screen. An owner who came by our link before this function was there can read yes: Supabase had made up a password that nobody knows |
| `waiting_list()`, `let_in(p_email)` | You, by SQL. Not even our server may call them | See “Operator tools” |
| `forget_early_password()`, `refuse_email_change()` | Triggers on `auth.users` | See “Waiting, and the welcome page” |
| `beta_chats(p_day)` | You, by SQL. Not even our server may call it | See “Operator tools” |
| `purge_expired_history(p_limit)` | Nightly clean-up | Deletes up to 200 chats, messages included, and gives their number. A chat goes when it was started and last used before the plan’s `history_days`, or after 2 days when it has no question and no enquiry. Skips a chat that is in use at that moment. An account without a readable plan loses nothing. Until `chats_kept_until` only the empty ones go |
| `move_plan(p_account_id, p_plan_id, p_source, p_expires_at)` | Only inside `grant_beta`, `end_expired_plans` and `settle_plan` | Changes the plan, see “Changing the plan”. `NOT_FOUND` for an unknown account |
| `loses_chats(p_account_id, p_at)` | Only inside `move_plan`, `claim_alert` and `my_plan` | Whether the account has chats, visible to the owner, that its plan would have deleted by then |
| `grant_beta(p_account, p_plan, p_until)` | You, by SQL | See “Operator tools” |
| `end_expired_plans()` | Nightly, before the clean-up | Accounts whose `plan_expires_at` is over go to Free, or to another subscription that is active. Returns `ended`, how many, and `overdue`: plans that go on, but whose payment date is 7 days past without news from Dodo. Those are only counted. Twice at once is safe. Also deletes sign-ins, with their account, whose link nobody opened for 7 days, counted from the last link; never one that is let in. If Supabase ever refuses that, the plans still end, and only Postgres’s logs have a warning (“old sign-ins not deleted”) |
| `my_plan()` | **The owner’s browser** | One row: plan, messages used and left, the day of the new ones, the day old chats go (only when there are such chats and the email is out), when the plan ends and why, whether a payment is open, the next payment, a planned smaller plan, and whether there are bills at Dodo (`has_bills`, also after the plan has ended). The account comes from `auth.uid()`. `packages/shared/src/schemas/plan.ts` says what each column means |
| `apply_billing_event(p_event_id, p_type, p_looked_at, p_past_due_ends_at, p_subscription, p_problem)` | The door for Dodo’s messages | One message, see “What is paid at Dodo”. `p_subscription` is what Dodo said when we asked, at `p_looked_at`; null for a message about something else. Returns `result`: `applied`, `repeated` (we had this message), `older` (a newer look was faster), `ignored`, `unknown_customer`, `unknown_product`, `not_at_dodo` (as `p_problem`: Dodo doesn’t know the subscription that its message names). The last three change no plan, and the same message may be sent again after it is put right. A subscription that we know can fail and end also when its product has left our settings. Also returns `two_subscriptions`, and `account_deleted`: the owner deleted this account, so the webhook must end the plan at Dodo. That one also with `repeated` |
| `settle_plan(p_account_id)` | Only inside `apply_billing_event` and `end_expired_plans` | Gives the account the plan its subscriptions say. Writes the email `payment_failed`, or drops it when nothing is open |
| `current_subscription(p_account_id)` | Only inside `billing_of` and `my_plan` | The subscription that gives the plan, or else the newest with an open payment, also after the plan ended because of it. Else the newest that was never paid and isn’t over. Null when there is none: the owner can buy |
| `billing_of(p_account_id)` | Server routes for paying | The customer number, that subscription, and the payment page with its time, for the 20 minutes it can be paid at Dodo, unless a subscription was made after it was opened. A subscription with `is_paid` false gives no plan, but its money can still come: the door must end it at Dodo before it opens a new payment page |
| `save_customer(p_account_id, p_customer_id)` | Server route | Saves Dodo’s customer number. The first one stays and is returned |
| `save_checkout(p_account_id, p_plan_id, p_url, p_replaces)` | Server route | Keeps the payment page opened last, and returns the one to use: a page for the same plan that is under 15 minutes old wins over the new one, but not `p_replaces`, the page that the door found used up or closed. `NOT_FOUND` before the customer is saved, and for a deleted account |
| `list_expired_files(p_limit)`, `forget_expired_files(p_file_keys)` | Nightly clean-up | Up to 100 keys in `removed_files` older than 3 hours, of all accounts, and taking them off when the files are really gone |
| `delete_bot(p_account_id, p_bot_id)` | Server route | Hides a bot for good. Stops its run (`cancelled`), deletes its pages, PDFs and answers, writes the names of PDF files in `removed_files`, and drops its waiting emails. Runs, chats and enquiries stay for the night. Again: nothing happens. `NOT_FOUND` for another account’s bot, and for a deleted account |
| `delete_account(p_account_id)` | Server route, after the plans ended at Dodo | Hides the account, ends its runs with `stopped`, and writes the email `account_deleted`. Never touches the plan. Gives the moment; again: the same moment, and no second email |
| `keep_account(p_account_id)` | Server route | Undoes that until the end of the 7th day in India, and drops the email if it still waits. True when the account ever paid for a plan and has no free offer: it is on Free now. `TOO_LATE` after that |
| `purge_deleted_accounts()` | **Not built**, see below | Deletes the sign-in user of accounts with `deleted_at` older than 7 days (assumption; must be within 30). Everything else goes with it. Deleting only the `accounts` row would leave the owner’s email behind |

The rule that server code touches data only through functions means each phase also adds the ones it needs. Write them with the migration for that phase:

| Phase | Functions to add |
| --- | --- |
| 2 | `create_job`, `get_job`, `add_sources`, `get_source`, `set_source_status`, `finish_job_step`, `fail_job`, `get_round`, `pause_job`, `resume_job`, `name_business`, `confirm_website`, `change_website`, `save_faq`, `retry_faq`, `fail_faq`, `get_faq`, `learn_faq`, `add_pdf`, `retry_pdf`, `get_pdf`, `learn_pdf`, `fail_pdf`, `delete_source`, `files_to_remove`, `forget_files`, and six used only inside these: `lock_account`, `refresh_bot`, `count_use`, `use_answer`, `use_pdf`, `release_file` |
| 3 | `start_conversation`, `begin_message`, `save_answer`, `answer_sources`, and with the emails `enqueue_alert`, `add_event`, `alerts_to_queue`, `waiting_alerts`, `claim_alert`, `finish_alert`, `renew_alerts` |
| 4 | `list_chats`, `chat_words`, `save_lead`, `purge_expired_history`, `list_expired_files`, `forget_expired_files` |
| Deleting | `delete_bot`, `delete_account`, `keep_account`. The ones for the night come with the second part of [the plan](../plans/delete-account.md), and replace `purge_deleted_accounts` here |
| 5 | `move_plan`, `loses_chats`, `grant_beta`, `end_expired_plans`, `my_plan`, `next_period_start`, `write_usage_alerts`, `usage_alert_key`, `drop_alerts`. With buying: `apply_billing_event` (one transaction per message), `settle_plan`, `current_subscription`, `billing_of`, `save_customer`, `save_checkout` |
| 6 | `morning_numbers`, `beta_chats`. `db_ping` for the deep health check |
| After 6 | `save_welcome`, `set_yes`, `has_password`, `waiting_list`, `let_in`, `forget_early_password`, `refuse_email_change` |
| 7 | `save_handover` |

Every phase 2 function that writes locks the account’s row first and only then reads what it decides on, so two at the same moment take turns. Later functions that touch bots, sources, jobs or chats must do the same, `delete_bot` too. The nightly clean-up is the exception: it locks only the chats it deletes, and skips those that are locked.

**`list_chats`** goes around row-level security, so it checks the owner itself: the account comes from `auth.uid()`, the bot must be that account’s, and every read inside asks for both. Why around it: the search operator `@@` isn’t marked `leakproof` in Postgres, and [only leakproof functions may run before the check of the row](https://www.postgresql.org/docs/17/ddl-rowsecurity.html). So with row-level security the index can’t be used, and every message would be read.

- **Search** finds messages that have all the typed words. Each one may be only the beginning of a word, in any language. It reads the first 100 letters and the 6 longest words. Signs split words, as in `priya@shop.in`, both in the messages and in what is typed, so nothing typed can be a command to the search. Only spaces: all chats. Only signs, like `?!`: none.
- **Paging** goes on after the last chat seen, not after a number of rows. So new chats don’t move the pages. A chat that gets a new message meanwhile goes to the top, and is there when the list loads again.

**`begin_message`** gives one of these states, with the question’s id, the bot’s and business’s names, rules, languages, the 6 messages before, and the month’s used and limit:

| State | Means |
| --- | --- |
| `new` | Search, and answer. The question is marked as being answered (`answering_since`) |
| `writing` | It is being answered now: please wait |
| `saved` | `answer` holds the text, outcome, counted and sources from before |
| `month_limit` | The month’s messages are used up. Not looked at for a try-out |
| `day_limit` | The account’s AI answers of the last 24 hours reached `plans.max_ai_a_day` |

It raises `NOT_FOUND` (the ids don’t belong together, or the chat or account was deleted), `BOT_NOT_FOUND` (paused) and `CHAT_TOO_LONG` (the 31st question).

- **60 seconds** after a try started it counts as dead, and a resend may answer. **The chat worker must end every try within 40 seconds**, saving included, so two never write at once. If it happens all the same, the first answer saved wins, and the question counts once at most.
- **The day’s limit** counts saved answers with a `model`, try-outs too, plus every question marked as being answered in the last 60 seconds. So many questions at once can’t pass it. `model` must be saved whenever the AI was asked, also for `not_found`.
- `latency_ms` is the time from the request to the first words for the visitor.
- No call holds a lock while the AI writes: each one is short, and a chat deleted between two of them is simply not there any more.
- It waits for the account’s row, so also while the same account’s learning saves the pieces of a page. How long that is, is measured when the chat worker answers (pull request F of phase 3).

The three that must be exactly right. All of them were run against Supabase Postgres 17 on 22 Dec 2026, including 50 calls at once to `use_message` at 99 of 100 (one got through). `use_message` got its second argument on 23 Dec 2026; the counting itself is the same, and `packages/db/scripts/at-once.mjs` repeats that test in CI:

```sql
create or replace function public.current_period_start(p_account_id uuid) returns date
language sql stable security definer set search_path = public as $$
  select (d.anchor + make_interval(months =>
    (extract(year from age(d.today, d.anchor)) * 12 + extract(month from age(d.today, d.anchor)))::int))::date
  from (select (period_anchor at time zone 'utc')::date as anchor, (now() at time zone 'utc')::date as today
        from accounts where id = p_account_id) d
$$;

-- Uses one message, if there is one left. With the question's id, a question uses one only once, also when
-- its first try died after this and the visitor sends it again. Nothing for a question that has its answer:
-- a slow first try was faster than this one.
create or replace function public.use_message(p_account_id uuid, p_question_id bigint default null)
returns table (allowed boolean, used integer, msg_limit integer)
language plpgsql security definer set search_path = public, extensions as $$
declare v_limit integer; v_period date; v_used integer; v_done boolean;
begin
  if p_question_id is not null then
    perform from accounts where id = p_account_id for no key update;
    select m.counted or exists (select from messages a where a.question_id = m.id) into v_done from messages m
    where m.id = p_question_id and m.account_id = p_account_id and m.role = 'visitor';
    if v_done is null then return query select false, 0, 0; return; end if; -- the chat was deleted
    if v_done then
      return query select true, p.used, p.msg_limit from peek_usage(p_account_id) p; return;
    end if;
  end if;

  select p.messages_per_month into v_limit
  from accounts a join plans p on p.id = a.plan_id
  where a.id = p_account_id and a.deleted_at is null;
  if v_limit is null then return query select false, 0, 0; return; end if;

  v_period := current_period_start(p_account_id);

  insert into usage as u (account_id, period_start, messages_used)
  values (p_account_id, v_period, 1)
  on conflict (account_id, period_start)
    do update set messages_used = u.messages_used + 1
    where u.messages_used < v_limit
  returning u.messages_used into v_used;

  if v_used is null then          -- the where clause blocked it: limit reached
    select u.messages_used into v_used from usage u
    where u.account_id = p_account_id and u.period_start = v_period;
    return query select false, v_used, v_limit; return;
  end if;
  update messages m set counted = true where m.id = p_question_id;
  return query select true, v_used, v_limit;
end $$;

create or replace function public.match_chunks(
  p_bot_id uuid,
  p_embedding extensions.halfvec(1024),
  p_query text,
  p_match_count integer default 5,
  p_candidates integer default 20)
returns table (chunk_id bigint, source_id uuid, url text, heading text,
               content text, similarity real, keyword_match boolean, score real)
language plpgsql security definer set search_path = public, extensions as $$
#variable_conflict use_column
begin
  perform set_config('hnsw.iterative_scan', 'relaxed_order', true); -- this call only
  return query
  with vec as (
    select c.id, 1 - (c.embedding <=> p_embedding) as similarity,
           row_number() over (order by c.embedding <=> p_embedding) as rnk
    from chunks c
    where c.bot_id = p_bot_id
    order by c.embedding <=> p_embedding
    limit p_candidates
  ),
  kw as (
    select c.id, row_number() over (order by ts_rank_cd(c.fts, q) desc) as rnk
    from chunks c, websearch_to_tsquery('simple', p_query) q
    where c.bot_id = p_bot_id and c.fts @@ q
    order by ts_rank_cd(c.fts, q) desc
    limit p_candidates
  )
  select c.id, c.source_id, c.url, c.heading, c.content,
         coalesce(vec.similarity, 0)::real,
         kw.id is not null,
         (coalesce(1.0 / (60 + vec.rnk), 0) + coalesce(1.0 / (60 + kw.rnk), 0))::real
  from vec full outer join kw on kw.id = vec.id
  join chunks c on c.id = coalesce(vec.id, kw.id)
  where c.bot_id = p_bot_id
  order by 8 desc
  limit p_match_count;
end $$;

create or replace function public.purge_deleted_accounts() returns integer
language plpgsql security definer set search_path = public as $$
declare v_count integer;
begin
  delete from auth.users u using accounts a
  where a.owner_user_id = u.id and a.deleted_at < now() - interval '7 days';
  get diagnostics v_count = row_count; return v_count;
end $$;
```

`match_chunks` merges vector and keyword results with reciprocal rank fusion (k = 60). The Chat API treats the result as “not found” when the best `similarity` is under 0.5 (`limits.similar` in `packages/shared`, which the evals use too) and `keyword_match` is false on every row. The keyword search needs every word to match, so a full question rarely matches on its own; strip common words before passing `p_query` and tune it in phase 2. That 0.5 was kept after the first search score on 22 Dec 2026 (`docs/decisions/tech.md`): it catches about half of the questions a business can’t answer, so the AI’s own instructions must catch the rest. When nothing is found, the Chat API searches once more with the question in simple English (docs/02, flow 4). The 0.5 is the same, but then `keyword_match` doesn’t count.

## How much fits in the free 500 MB

Rough estimate, to check against real data in the beta: a 400-token chunk is about 1.6 KB of text, 2 KB of halfvec embedding and about 2 KB of index, so about 6 KB in all. A 200-page website is about 800 chunks, or about 5 MB. Chats add about 1 KB per message with indexes, so 2,000 messages a month is about 2 MB. That puts the free database at roughly 30 to 50 active businesses, in line with the R&D doc’s 30 to 35. Check the size weekly with `select pg_size_pretty(pg_database_size(current_database()))`.

## Keeping and deleting data

| Data | Kept for | Removed by |
| --- | --- | --- |
| Conversations and messages | Plan’s `history_days` (14, 90 or 365) after the last use. The owner can delete one earlier. Without a question and an enquiry: 2 days. After a change of plan: at least 30 days more, from the email about it | `purge_expired_history()`, nightly, at most 4,000 |
| Names of removed files | Until the file is gone, at least 3 hours | Server route, and the nightly clean-up |
| Leads | Until the owner deletes them or the account | Owner, or account purge |
| Handovers | Same as conversations | Daily cleanup |
| Sources, chunks, PDFs | Until the owner removes them or the bot | Owner. A PDF’s file goes as soon as its text is saved, see `removed_files` |
| The owner’s yes for a website, after the account is deleted | 12 months: only the website’s address, the date and an account number, without name or email | Not built: it comes with deleting an account. Check the length with someone who knows the law |
| Jobs | 30 days | Daily cleanup |
| Alerts | 30 days after sending. `learn_done` and `bot_live` stay as long as the bot, `usage_80` and `usage_100` until their month is over, `new_enquiry` until its day is over: the row is what stops a second email | Not built: they stay |
| Webhook events | 90 days | Daily cleanup |
| Product events | 1 year | Daily cleanup |
| A sign-in whose link nobody opened | 7 days after the last link | `end_expired_plans()`, nightly |
| An owner who waits | 90 days at most | **You, by hand** (docs/07, “New owners”) |
| Answers of the welcome page, each yes and no | As long as the account | Go with the account |
| The WhatsApp number for news | Until the owner says no | `set_yes()`, at once. The locked backups keep it for up to 14 days more |
| A deleted account | 7 days, the last one to its end in India. Then everything; the promise is within 30 days | **Not built:** it stays hidden until the second part of [the plan](../plans/delete-account.md), which waits for the lawyer |
| A deleted bot: chats, enquiries, runs | At least 24 hours, because the day’s limits count them | Not built, the same |

Old chats are deleted, not archived to R2, at launch. That keeps the privacy story simple; the planning doc’s mention of old chats in R2 is dropped.

## Migration order

### The schemas folder

```text
packages/db/supabase/
  schemas/       the database as it is now: read and change this
    extensions.sql  accounts.sql  bots.sql  knowledge.sql  outbox.sql
    chats.sql  usage.sql  plans.sql  billing.sql  operator.sql
    deleting.sql  welcome.sql
  migrations/    the steps that got it there, generated, never edited after they run
  tests/database/  pgTAP tests
  seed.sql       made-up businesses for local use only
```

To change the database:

1. Edit the file in `schemas/`. A table, its indexes, triggers, RLS, `revoke` and grants stay together in one file.
2. Run `pnpm db:new <name>`. It compares the files with the migrations (`supabase db schema declarative sync -f <name> --no-apply`) and writes the migration, with a timestamp in its name.
3. Read the generated SQL. Delete any `COMMENT ON EXTENSION` line (Postgres sets it, and the online database may refuse it). A rename can come out as a drop and an add, which loses data; write that migration by hand.
4. Run `pnpm db:reset`, `pnpm test:db` and `pnpm db:types`, and commit the schema file, migration, tests and types together.

Rows can’t go in `schemas/` (the tool refuses them). Rows that every environment needs, the plans and the global switches, go in a hand-written migration made with `supabase migration new <name>`. CI runs the comparison too and fails if the folder and the migrations don’t match.

Tested with Supabase CLI 3.7.0 on 22 Dec 2026 using all the SQL in this doc: column grants, RLS and functions come through, a new column gives a two-statement migration, and no change gives no migration.

Each migration is written in the phase that first needs it:

| Order | Name | Holds | Phase |
| --- | --- | --- | --- |
| 1 | `extensions` | Extensions, `set_updated_at`, closed-by-default privileges | 0 |
| 2 | `plans_accounts`, `plans_rows` | Plans and their rows, accounts, `my_account_id`, sign-up trigger, RLS | 1 |
| 3 | `bots` | Bots, triggers, RLS, column grants | 1 |
| 4 | `knowledge` | Sources, chunks, jobs, indexes, `replace_source_chunks`, `match_chunks`, `account_page_count` | 2 |
| 5 | `chats` | Conversations, messages, usage and their functions, `resolve_bot`, `mark_bot_seen`, `plans.max_ai_a_day` | 3 |
| 6 | `outbox` | Alerts, product events | 3 |
| 7 | `leads` | Leads, the search in chats, and the clean-up of chats and files | 4 |
| | | Handovers in phase 7 | 7 |
| 8 | `cleanup` | `purge_deleted_accounts` and the other purge functions | With deleting an account |
| 9 | `plans` | `move_plan` and the functions around it, `chats_kept_until`, the emails about messages and plans | 5 |
| 10 | `billing` | Subscriptions, billing accounts, webhook events, and the functions around them | 5 |
| 11 | `first_shop` | The email about an enquiry, `morning_numbers`, `beta_chats` | 6 |
| 12 | `server_rights` | Our server (`service_role`) may call every function but `beta_chats` (and since `welcome` not `let_in` and `waiting_list`). A new Supabase project no longer gives this right by itself | 6 |
| 13 | `page_check` | `sources.left_out`, and the functions that save and clear it | 6 |
| 14 | `delete_account` | `bots.deleted_at`, `delete_bot`, `delete_account`, `keep_account`, and all that must look at a deleted bot | 6 |
| 15 | `welcome` | `accounts.let_in_at`, the three tables of the welcome page and their functions, `waiting_list`, `let_in`, the rule for early passwords, and two more numbers in `morning_numbers` | After 6 |
| 16 | `sign_up` | `refuse_email_change`: nobody changes the email of an account | After 6 |

After each migration, run `supabase gen types typescript --local > packages/db/src/database.types.ts` and commit the result. The RLS tests in the Testing doc run against these migrations in CI.

## Seed data for development

`packages/db/supabase/seed.sql` switches the waiting off, and creates two test owners, Store A and Store B, each with a bot and a finished welcome page. 20 made-up answers are split between them, still waiting to be learned. There are no chats in it. The speed check of the list makes its own 10,000 chats (`leads.test.sql`). Seed data is made up and never copied from a real business.

## Operator tools

Four functions for you as the operator: `waiting_list`, `let_in`, `grant_beta` and `beta_chats`. None has an endpoint; run them from the Supabase SQL editor. A table `settings` and a screen `/app/ops` were planned and are **not built**: the morning email goes to a secret at Cloudflare instead (docs/02, “Scheduled jobs”).

See who waits, and let one in:

```sql
select * from public.waiting_list();              -- the longest wait first
select public.let_in('owner@example.com');        -- "can start now", or "was in already"
```

`NOT_FOUND`: no such email, or the account is deleted. It works in small or big letters, and also for somebody who hasn’t done the welcome page: then they do that first. The owner can start at once. The email about it leaves with the next activity of any visitor or owner, at the latest at 3 at night, because Supabase can’t wake our email worker.

Give a beta business a paid plan until a date, or without an end with `null`:

```sql
select public.grant_beta(
  (select a.id from public.accounts a join auth.users u on u.id = a.owner_user_id where u.email = '<the owner>'),
  'starter', '2027-05-01');
```

Again with another date changes only the end. It says `HAS_SUBSCRIPTION` for a business that pays, `IN_THE_PAST` for a date that is over, and `NOT_FOUND` for an unknown account. To end an offer, give it a date a few minutes from now.

The timer at night (3:00) moves accounts to Free when their `plan_expires_at` is over.

Read what visitors asked the beta businesses, and what the bot said:

```sql
select * from public.beta_chats();              -- yesterday, in India
select * from public.beta_chats('2027-01-14');  -- another day
```

The questions without a good answer come first (`not_found`, `no_answer`, `ai_unavailable`, `limit_reached`), then the answered ones. A beta business is one whose offer from `grant_beta` is running (`plan_source` is `beta`), so **give an offer only to an owner who said yes in writing to us reading the chats**. It doesn’t know when the offer began: **don’t ask for a day before the owner’s yes**. Try-outs and enquiries aren’t in it. But a visitor can type a name or a phone number into the chat itself, and then you see it: don’t copy it anywhere. Only the owner of the database may call it, which is who you are in the SQL editor.
