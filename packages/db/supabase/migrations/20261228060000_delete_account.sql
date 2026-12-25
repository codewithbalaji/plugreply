-- Phase 6: an owner deletes a bot or the whole account. Here both are only hidden; the night that deletes them comes later.

alter table public.bots add column deleted_at timestamptz;
alter policy bots_select on public.bots using (account_id = (select public.my_account_id()) and deleted_at is null);
alter policy bots_update on public.bots using (account_id = (select public.my_account_id()) and deleted_at is null);
-- What waits for the night is hidden too: its owner sees no deleted bot in bots.
alter policy conversations_select on public.conversations
  using (account_id = (select public.my_account_id()) and bot_id in (select b.id from public.bots b));
alter policy messages_select on public.messages
  using (account_id = (select public.my_account_id()) and bot_id in (select b.id from public.bots b));
alter policy leads_select on public.leads
  using (account_id = (select public.my_account_id()) and bot_id in (select b.id from public.bots b));
alter policy jobs_select on public.jobs
  using (account_id = (select public.my_account_id()) and bot_id in (select b.id from public.bots b));

alter table public.alerts drop constraint alerts_kind_check;
alter table public.alerts add constraint alerts_kind_check check (kind in ('learn_done', 'bot_live', 'usage_80', 'usage_100',
  'payment_failed', 'plan_smaller', 'new_enquiry', 'account_deleted'));

-- What looks at a deleted bot now.

-- Refuses a bot over the plan's limit. Deleted ones don't count, but after 5 in 24 hours the next one waits (TOO_SOON):
-- each bot writes emails, and all businesses share 50 a day. The lock makes two requests at the same moment take turns.
-- Runs after the insert, so RLS has already refused other owners' accounts.
create or replace function public.bots_enforce_limits() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_max integer;
begin
  select p.max_bots into v_max
  from public.accounts a join public.plans p on p.id = a.plan_id
  where a.id = new.account_id
  for no key update of a;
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

-- Locks the account, and refuses a bot that isn't its own, or that is deleted.
create or replace function public.lock_account(p_account_id uuid, p_bot_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform from public.accounts a join public.bots b on b.account_id = a.id
  where a.id = p_account_id and b.id = p_bot_id and a.deleted_at is null and b.deleted_at is null
  for no key update of a;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
end $$;
revoke all on function public.lock_account(uuid, uuid) from public, anon, authenticated;

-- What the owner typed, for the learning worker. is_learned: this text needs no more work. Nothing for a deleted
-- account: when its owner keeps it, the screen offers "Try again".
create or replace function public.get_faq(p_source_id uuid)
returns table (question text, answer text, is_learned boolean)
language sql stable security definer set search_path = public as $$
  select s.faq_question, s.faq_answer, s.status = 'learned' and s.status_reason is null
  from public.sources s join public.accounts a on a.id = s.account_id and a.deleted_at is null
  where s.id = p_source_id and s.type = 'faq'
$$;
revoke all on function public.get_faq(uuid) from public, anon, authenticated;

-- A PDF for the learning worker. No file_key when it is finished. is_waiting: false when it is learned, or already says why it can't be.
-- Nothing for a deleted account, as in get_faq.
create or replace function public.get_pdf(p_source_id uuid)
returns table (file_key text, title text, is_learned boolean, is_waiting boolean)
language sql stable security definer set search_path = public as $$
  select s.file_key, s.title, s.status = 'learned', s.status = 'pending'
  from public.sources s join public.accounts a on a.id = s.account_id and a.deleted_at is null
  where s.id = p_source_id and s.type = 'pdf'
$$;
revoke all on function public.get_pdf(uuid) from public, anon, authenticated;

-- Has the account chats that its plan would have deleted by this moment? Only those the owner can see: not of a deleted
-- bot, not try-outs, and not chats where nobody asked anything or left their details.
create or replace function public.loses_chats(p_account_id uuid, p_at timestamptz) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from public.accounts a
    join public.plans p on p.id = a.plan_id
    join public.conversations c on c.account_id = a.id
    join public.bots b on b.id = c.bot_id and b.deleted_at is null
    where a.id = p_account_id and p.history_days > 0
      and c.started_at < p_at - make_interval(days => p.history_days)
      and c.last_message_at < p_at - make_interval(days => p.history_days)
      and not c.is_preview
      and (c.visitor_message_count > 0 or exists (select from public.leads l where l.conversation_id = c.id))
  )
$$;
revoke all on function public.loses_chats(uuid, timestamptz) from public, anon, authenticated;

-- The chats of one bot for its owner, the newest first: 30, and one more when there are older ones. p_before and
-- p_before_id are the last chat the owner has, so a new chat never moves the pages. Leaves out try-outs, and chats
-- where nobody asked anything or left their details.
-- p_filter: all, lead (with an enquiry), unanswered (the bot didn't know).
-- p_search: messages with all these words, or their beginnings. Only signs: nothing is found.
--
-- A browser may call this one. It goes around row-level security, because Postgres can't use the index of the
-- search under it: @@ isn't "leakproof". So it finds the account of the signed-in owner itself, and every read
-- below asks for the bot AND that account.
create or replace function public.list_chats(
  p_bot_id uuid, p_filter text default 'all', p_search text default '',
  p_before timestamptz default null, p_before_id uuid default null)
returns table (id uuid, first_question text, last_message_at timestamptz, unanswered_count integer, has_lead boolean)
language plpgsql stable security definer set search_path = '' set plan_cache_mode = force_custom_plan as $$
#variable_conflict use_column
declare
  v_account_id uuid := public.my_account_id(); -- from auth.uid(). Null when signed out or deleted
  v_words tsquery; -- null: no search
begin
  if v_account_id is null or not exists (
    select from public.bots b where b.id = p_bot_id and b.account_id = v_account_id and b.deleted_at is null
  ) then
    raise exception 'NOT_FOUND';
  end if;

  if p_search ~ '\S' then
    -- The same function as for the messages, so the words are cut the same way. Quoted, so no word is a command.
    -- The 6 longest: a short beginning is in many messages, and costs the most.
    select string_agg('''' || replace(replace(w.word, '\', '\\'), '''', '''''') || ''':*', ' & ')::tsquery into v_words
    from (
      select typed.word from unnest(tsvector_to_array(public.chat_words(left(p_search, 100)))) as typed (word)
      order by char_length(typed.word) desc, typed.word limit 6
    ) w;
    if v_words is null then
      return;
    end if;
  end if;

  return query
  -- Found first and on its own. Otherwise Postgres may go through all chats and read every message of each.
  with hits as materialized (
    select distinct m.conversation_id from public.messages m
    where m.bot_id = p_bot_id and m.account_id = v_account_id and public.chat_words(m.content) @@ v_words
  ),
  page as materialized (
    select c.id, c.last_message_at, c.unanswered_count from public.conversations c
    where c.bot_id = p_bot_id and c.account_id = v_account_id and not c.is_preview
      and (p_before is null or (c.last_message_at, c.id) < (p_before, p_before_id))
      and (v_words is null or c.id in (select hits.conversation_id from hits))
      and (c.visitor_message_count > 0 or exists (
        select from public.leads l
        where l.conversation_id = c.id and l.bot_id = p_bot_id and l.account_id = v_account_id))
      and case p_filter
        when 'all' then true
        when 'unanswered' then c.unanswered_count > 0
        when 'lead' then exists (
          select from public.leads l
          where l.conversation_id = c.id and l.bot_id = p_bot_id and l.account_id = v_account_id)
        else false
      end
    order by c.last_message_at desc, c.id desc
    limit 31
  )
  select page.id,
    (select left(m.content, 200) from public.messages m
     where m.conversation_id = page.id and m.bot_id = p_bot_id and m.account_id = v_account_id and m.role = 'visitor'
     order by m.id limit 1),
    page.last_message_at, page.unanswered_count,
    exists (
      select from public.leads l
      where l.conversation_id = page.id and l.bot_id = p_bot_id and l.account_id = v_account_id)
  from page
  order by page.last_message_at desc, page.id desc;
end $$;
revoke all on function public.list_chats(uuid, text, text, timestamptz, uuid) from public, anon, authenticated;
grant execute on function public.list_chats(uuid, text, text, timestamptz, uuid) to authenticated;

-- For the operator, by hand: what visitors asked the beta businesses on one day in India, and what the bot said. The
-- questions without a good answer come first. Without a day: yesterday. No try-outs, and nothing of the enquiries.
-- Only for owners who said yes in writing, so give grant_beta to nobody else.
-- Not even our own server may call it, and it reads with the rights of who calls it.
create or replace function public.beta_chats(p_day date default (now() at time zone 'Asia/Kolkata')::date - 1)
returns table (business text, outcome text, question text, answer text, asked_at timestamp, chat uuid)
language sql stable set search_path = '' as $$
  select b.store_name, coalesce(a.outcome, 'no_answer'), q.content, a.content,
    q.created_at at time zone 'Asia/Kolkata', q.conversation_id
  from public.accounts o
  join public.bots b on b.account_id = o.id and b.deleted_at is null
  join public.messages q on q.bot_id = b.id and q.role = 'visitor'
  join public.conversations c on c.id = q.conversation_id and not c.is_preview
  left join public.messages a on a.question_id = q.id
  where o.plan_source = 'beta' and (o.plan_expires_at is null or o.plan_expires_at > now()) and o.deleted_at is null
    and q.created_at >= p_day::timestamp at time zone 'Asia/Kolkata'
    and q.created_at < (p_day + 1)::timestamp at time zone 'Asia/Kolkata'
  order by a.outcome is not distinct from 'answered', b.store_name, q.conversation_id, q.id
$$;
revoke all on function public.beta_chats(date) from public, anon, authenticated, service_role;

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
  select a.kind, a.attempts, u.email::text, b.store_name, b.website_url,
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
  left join lateral public.peek_usage(c.id) n on a.kind in ('usage_80', 'usage_100')
  where a.id = p_alert_id;
end $$;
revoke all on function public.claim_alert(uuid) from public, anon, authenticated;

-- Keeps the payment page, and gives the one to use: a page for the same plan that is under 15 minutes old wins over the
-- new one. So pressing twice, also in the same moment, gives one page. p_replaces: a page that the door found used up
-- or closed, so that one never wins. NOT_FOUND: the customer isn't saved yet, or the account was deleted meanwhile.
create or replace function public.save_checkout(p_account_id uuid, p_plan_id text, p_url text, p_replaces text)
returns text
language plpgsql security definer set search_path = '' as $$
declare v_url text;
begin
  perform from public.accounts a where a.id = p_account_id and a.deleted_at is null for no key update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  update public.billing_accounts set checkout_plan_id = p_plan_id, checkout_url = p_url, checkout_at = now()
  where account_id = p_account_id and (checkout_url is null or checkout_plan_id is distinct from p_plan_id
    or checkout_at <= now() - interval '15 minutes' or checkout_url = p_replaces);
  select b.checkout_url into v_url from public.billing_accounts b where b.account_id = p_account_id;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  return v_url;
end $$;
revoke all on function public.save_checkout(uuid, text, text, text) from public, anon, authenticated;

-- It says more now, and the columns of a function can only change this way.
drop function public.apply_billing_event(text, text, timestamptz, timestamptz, jsonb, text);

-- One message from Dodo, all in one step. What counts is not the message but p_subscription: what Dodo said when we
-- asked, at p_looked_at. Null: the message is about something else, or p_problem says why there is none. not_at_dodo:
-- Dodo doesn't know the one that its message names. The account comes from Dodo's customer number.
-- repeated: we had this message already. One that we couldn't place may come again, after the operator put it right.
-- account_deleted: the owner deleted the account that pays, whatever the result is. So the webhook can end the plan at
-- Dodo, and try that again when the same message comes again.
create or replace function public.apply_billing_event(p_event_id text, p_type text, p_looked_at timestamptz,
  p_past_due_ends_at timestamptz, p_subscription jsonb, p_problem text)
returns table (result text, two_subscriptions boolean, account_deleted boolean)
language plpgsql security definer set search_path = '' as $$
declare
  v_about boolean := coalesce(jsonb_typeof(p_subscription) = 'object', false);
  v_new record; v_old public.subscriptions; v_account uuid; v_result text;
  v_paid boolean; v_unpaid timestamptz; v_two boolean := false; v_deleted boolean := false;
begin
  if v_about then
    select s.* into v_new from jsonb_to_record(p_subscription) as s (id text, customer_id text, plan_id text,
      status text, is_paid boolean, cancel_at_end boolean, paid_until timestamptz, created_at timestamptz,
      next_plan_id text, next_plan_at timestamptz);
    select b.account_id into v_account from public.billing_accounts b where b.customer_id = v_new.customer_id;
    select a.deleted_at is not null into v_deleted from public.accounts a
    where a.id = v_account for no key update; -- before anything else, as everywhere
    v_deleted := coalesce(v_deleted, false);
  end if;

  insert into public.webhook_events as e (id, type, looked_at, result)
  values (p_event_id, p_type, p_looked_at, coalesce(p_problem, 'ignored'))
  on conflict (id) do update set looked_at = excluded.looked_at, result = excluded.result
    where e.result in ('unknown_customer', 'unknown_product', 'not_at_dodo');
  if not found then
    return query select 'repeated', false, v_deleted;
    return;
  end if;
  if not v_about then
    return query select coalesce(p_problem, 'ignored'), false, false;
    return;
  end if;

  select s.* into v_old from public.subscriptions s where s.id = v_new.id;
  v_result := case
    when v_account is null or v_old.account_id <> v_account then 'unknown_customer'
    -- One that we know may end with a product that isn't in our settings any more
    when v_new.plan_id is null and (v_old.id is null or v_new.status = 'active') then 'unknown_product'
    when p_looked_at < v_old.looked_at then 'older'
    else 'applied' end;
  update public.webhook_events e set result = v_result where e.id = p_event_id;

  if v_result = 'applied' then
    v_paid := coalesce(v_old.is_paid, false) or v_new.is_paid;
    v_unpaid := case
      when not v_paid then null -- its first payment didn't come: there is no plan to keep for some days
      when v_new.status in ('past_due', 'on_hold')
        then coalesce(v_old.unpaid_until, p_past_due_ends_at, p_looked_at + interval '3 days')
      when v_new.status <> 'active' then v_old.unpaid_until end;
    insert into public.subscriptions (id, account_id, plan_id, status, is_paid, cancel_at_end, paid_until,
      next_plan_id, next_plan_at, unpaid_until, ends_at, created_at, looked_at)
    values (v_new.id, v_account, coalesce(v_new.plan_id, v_old.plan_id), v_new.status, v_paid, v_new.cancel_at_end,
      case when v_new.status <> 'pending' then v_new.paid_until end, v_new.next_plan_id, v_new.next_plan_at, v_unpaid,
      case
        when not v_paid then '-infinity'
        when v_new.status in ('past_due', 'on_hold') then v_unpaid
        -- When a planned end is carried out, Dodo's date may be a month later already: the day we knew counts
        when v_new.status = 'cancelled' and v_new.cancel_at_end
          then least(v_new.paid_until, v_unpaid, case when v_old.cancel_at_end then v_old.ends_at end)
        when v_new.status in ('cancelled', 'expired', 'failed') then '-infinity'
        when v_new.status <> 'pending' and v_new.cancel_at_end then least(v_new.paid_until, v_unpaid)
        else coalesce(v_unpaid, 'infinity') end,
      v_new.created_at, p_looked_at)
    on conflict (id) do update set plan_id = excluded.plan_id, status = excluded.status,
      is_paid = excluded.is_paid, cancel_at_end = excluded.cancel_at_end, paid_until = excluded.paid_until,
      next_plan_id = excluded.next_plan_id, next_plan_at = excluded.next_plan_at, unpaid_until = excluded.unpaid_until,
      ends_at = excluded.ends_at, looked_at = excluded.looked_at;
    if v_old.id is null then -- it came from the payment page that was open when it was made, so that one is used up
      update public.billing_accounts set checkout_plan_id = null, checkout_url = null, checkout_at = null
      where account_id = v_account and checkout_at <= v_new.created_at;
    end if;
    perform public.settle_plan(v_account);
    v_two := (select count(*) > 1 from public.subscriptions s
      where s.account_id = v_account and s.status = 'active' and s.ends_at > now());
  end if;
  return query select v_result, v_two, v_deleted;
end $$;
revoke all on function public.apply_billing_event(text, text, timestamptz, timestamptz, jsonb, text)
  from public, anon, authenticated;

-- Hides a bot for good, and deletes what it learned, so that its places in the plan are free. Its runs and chats stay:
-- the day's limits count them, or deleting a bot would give free AI again. Its enquiries wait for the night too.
-- Again: nothing happens. NOT_FOUND: no such bot of this account, or the account is deleted.
create or replace function public.delete_bot(p_account_id uuid, p_bot_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- Not lock_account: that one refuses a bot that is deleted already.
  perform from public.accounts a join public.bots b on b.account_id = a.id
  where a.id = p_account_id and b.id = p_bot_id and a.deleted_at is null
  for no key update of a;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  update public.bots set deleted_at = now() where id = p_bot_id and deleted_at is null;
  if not found then
    return;
  end if;

  update public.jobs set status = 'cancelled', finished_at = now(), paused_until = null
  where bot_id = p_bot_id and status in ('queued', 'running');
  insert into public.removed_files (file_key, account_id)
  select s.file_key, s.account_id from public.sources s where s.bot_id = p_bot_id and s.file_key is not null
  on conflict do nothing;
  delete from public.sources where bot_id = p_bot_id; -- with their pieces

  -- The same as drop_alerts, but only for this bot.
  update public.alerts
  set fresh_until = '-infinity',
    status = case when last_error is null and try_after > now() then 'pending' else 'failed' end,
    last_error = case when last_error is null and try_after > now() then null else 'not_needed' end
  where bot_id = p_bot_id and status = 'pending' and fresh_until > '-infinity';
end $$;
revoke all on function public.delete_bot(uuid, uuid) from public, anon, authenticated;

-- Hides the account with everything in it, and writes the email about it. Its runs end as when they stop early: the bot
-- keeps what it has read, for an owner who keeps the account. Says since when it is deleted. Again: that moment stays,
-- and there is no second email. Deleting and keeping again and again writes 3 a day: all businesses share 50.
-- NOT_FOUND: no such account.
create or replace function public.delete_account(p_account_id uuid) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare v_at timestamptz; v_job uuid;
begin
  select a.deleted_at into v_at from public.accounts a where a.id = p_account_id for no key update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if v_at is not null then
    return v_at;
  end if;

  for v_job in
    select j.id from public.jobs j where j.account_id = p_account_id and j.status in ('queued', 'running')
  loop
    perform public.fail_job(v_job, 'stopped');
  end loop;
  v_at := clock_timestamp(); -- not now(): it is part of the email's key, so it must differ each time
  update public.accounts set deleted_at = v_at where id = p_account_id;
  insert into public.alerts (account_id, kind, dedupe_key)
  select p_account_id, 'account_deleted', concat_ws(':', 'account_deleted', p_account_id, extract(epoch from v_at))
  where (select count(*) from public.alerts a where a.account_id = p_account_id and a.kind = 'account_deleted'
    and a.created_at > now() - interval '24 hours') < 3;
  return v_at;
end $$;
revoke all on function public.delete_account(uuid) from public, anon, authenticated;

-- Brings the account back, until 7 days later in India, that whole day included: "after 8 January" is after the 8th
-- there. True when the account ever paid for a plan: deleting ended it, so it is Free now, or in some seconds, when Dodo
-- has told us. Not with a free offer: that is still there. Again: nothing changes, and the answer is the same.
-- NOT_FOUND: no such account. TOO_LATE: the night may be deleting it.
create or replace function public.keep_account(p_account_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_at timestamptz; v_source text;
begin
  select a.deleted_at, a.plan_source into v_at, v_source from public.accounts a
  where a.id = p_account_id for no key update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if now() >= (((v_at at time zone 'Asia/Kolkata')::date + 7 + 1)::timestamp at time zone 'Asia/Kolkata') then
    raise exception 'TOO_LATE';
  end if;
  if v_at is not null then
    update public.accounts set deleted_at = null where id = p_account_id;
    perform public.drop_alerts(p_account_id, array['account_deleted']);
  end if;
  return v_source <> 'beta' and exists (
    select from public.subscriptions s where s.account_id = p_account_id and s.is_paid);
end $$;
revoke all on function public.keep_account(uuid) from public, anon, authenticated;
