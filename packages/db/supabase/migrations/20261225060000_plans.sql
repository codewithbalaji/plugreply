-- Phase 5: moving between plans, the messages that are left, and the emails about both.

-- Until then no chat is deleted for its age. infinity: the plan changed, and the email about old chats isn't out yet.
alter table public.accounts add column chats_kept_until timestamptz;

-- Four more emails. They are about the account, so they have no bot.
alter table public.alerts alter column bot_id drop not null;
alter table public.alerts drop constraint alerts_kind_check;
alter table public.alerts add constraint alerts_kind_check check (kind in
  ('learn_done', 'bot_live', 'usage_80', 'usage_100', 'payment_failed', 'plan_smaller'));
alter table public.alerts add constraint alerts_bot check (bot_id is not null or kind not in ('learn_done', 'bot_live'));

-- The day the count starts again: the first one on which current_period_start gives another month. A month that began
-- on the 31st starts on the last day of a shorter one, but only the day after that sees it (that is how age() counts).
create or replace function public.next_period_start(p_account_id uuid) returns date
language sql stable security definer set search_path = '' as $$
  select m.starts::date + (extract(day from m.starts) < extract(day from m.anchor))::int
  from (
    select d.anchor, d.anchor + make_interval(months => 1 +
      (extract(year from age(d.today, d.anchor)) * 12 + extract(month from age(d.today, d.anchor)))::int) as starts
    from (select (a.period_anchor at time zone 'utc')::date as anchor, (now() at time zone 'utc')::date as today
          from public.accounts a where a.id = p_account_id) d
  ) m
$$;
revoke all on function public.next_period_start(uuid) from public, anon, authenticated;

-- Has the account chats that its plan would have deleted by this moment? Only those the owner can see: not try-outs, and
-- not chats where nobody asked anything or left their details.
create or replace function public.loses_chats(p_account_id uuid, p_at timestamptz) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from public.accounts a
    join public.plans p on p.id = a.plan_id
    join public.conversations c on c.account_id = a.id
    where a.id = p_account_id and p.history_days > 0
      and c.started_at < p_at - make_interval(days => p.history_days)
      and c.last_message_at < p_at - make_interval(days => p.history_days)
      and not c.is_preview
      and (c.visitor_message_count > 0 or exists (select from public.leads l where l.conversation_id = c.id))
  )
$$;
revoke all on function public.loses_chats(uuid, timestamptz) from public, anon, authenticated;

-- One month of messages: the day it began, and the moment the account got its plan. A new plan starts a new month, and
-- that can be on the same day.
create or replace function public.usage_alert_key(p_account_id uuid, p_kind text) returns text
language sql stable security definer set search_path = '' as $$
  select concat_ws(':', p_kind, a.id, to_char(public.current_period_start(a.id), 'YYYY-MM-DD'),
    extract(epoch from a.period_anchor))
  from public.accounts a where a.id = p_account_id
$$;
revoke all on function public.usage_alert_key(uuid, text) from public, anon, authenticated;

-- These waiting emails of an account aren't true any more, and never go. One that is being sent at this moment may
-- still end as sent, because the 50 of a day count it.
create or replace function public.drop_alerts(p_account_id uuid, p_kinds text[]) returns void
language sql security definer set search_path = '' as $$
  update public.alerts
  set fresh_until = '-infinity',
    status = case when last_error is null and try_after > now() then 'pending' else 'failed' end,
    last_error = case when last_error is null and try_after > now() then null else 'not_needed' end
  where account_id = p_account_id and kind = any (p_kinds) and status = 'pending' and fresh_until > '-infinity'
$$;
revoke all on function public.drop_alerts(uuid, text[]) from public, anon, authenticated;

-- Writes the emails "80% used" and "All used", each once for a month of messages. Every saved answer calls it, so an
-- answer that broke off can't make us miss one. Mostly it only reads the count. When all are used, that email says it
-- all, so the one about 80% is dropped. It is written all the same: then it can't come later, when a message was given
-- back.
create or replace function public.write_usage_alerts(p_account_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_used integer; v_limit integer;
begin
  select u.used, u.msg_limit into v_used, v_limit from public.peek_usage(p_account_id) u;
  if v_used is null or v_used < v_limit * 0.8 then
    return;
  end if;
  insert into public.alerts (account_id, kind, dedupe_key)
  select p_account_id, k.kind, public.usage_alert_key(p_account_id, k.kind)
  from unnest(case when v_used < v_limit then array['usage_80'] else array['usage_80', 'usage_100'] end) as k (kind)
  on conflict do nothing;
  if v_used >= v_limit then
    perform public.drop_alerts(p_account_id, array['usage_80']);
  end if;
end $$;
revoke all on function public.write_usage_alerts(uuid) from public, anon, authenticated;

-- The oldest 10 emails that may go now and aren't in the queue, or only this one, in the queue or not.
-- An email that isn't true at the moment waits. About a bot: it is paused, hasn't learned anything yet, or got another
-- website address. About messages: some were given back, or a new month began. About old chats: claim_alert looks.
-- So do all of them once 50 went in 24 hours, or are being sent now: sign-in emails share the
-- 100 a day of Resend's free plan, and nobody gets in without one.
create or replace function public.waiting_alerts(p_alert_id uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  select a.id from public.alerts a
  join public.accounts c on c.id = a.account_id
  left join public.bots b on b.id = a.bot_id
  where a.status = 'pending' and a.try_after <= now() and a.fresh_until > now()
    and case when p_alert_id is null then a.queued_at is null or a.queued_at <= now() - interval '10 minutes'
      else a.id = p_alert_id end
    and c.deleted_at is null
    and case a.kind
      when 'learn_done' then b.status = 'ready'
      when 'bot_live' then b.status = 'ready' and b.first_seen_at is not null
      when 'plan_smaller' then true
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

-- It says more now, and the columns of a function can only change this way.
drop function public.claim_alert(uuid);

-- Takes one email to send it, for 5 minutes. When another worker has it, or it rests after a failure: only the
-- seconds until it is free. Nothing when it is sent, refused, or may not go now.
-- The email about old chats is dropped when the plan wouldn't delete any after all, because the owner deleted them.
-- Then nothing has to wait for it any more.
create or replace function public.claim_alert(p_alert_id uuid)
returns table (kind text, attempts integer, email text, store_name text, website_url text, pages integer,
               wait_seconds integer, used integer, msg_limit integer, plan_name text, resets_on date,
               ends_at timestamptz, chats_go_on date)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare v_account uuid;
begin
  select a.account_id into v_account from public.alerts a where a.id = p_alert_id and a.kind = 'plan_smaller';
  if v_account is not null then
    perform from public.accounts where id = v_account for no key update; -- before anything else, as everywhere
  end if;
  -- One at a time, so that two can't both be the 50th of the day.
  perform pg_advisory_xact_lock(hashtext('claim_alert'));
  if v_account is not null and exists (select from public.waiting_alerts(p_alert_id))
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
      null::integer, null::integer, null::text, null::date, null::timestamptz, null::date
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
    case when a.kind = 'payment_failed' then c.plan_expires_at end,
    case when a.kind = 'plan_smaller' then ((now() + interval '30 days') at time zone 'utc')::date end
  from public.alerts a
  join public.accounts c on c.id = a.account_id
  join public.plans p on p.id = c.plan_id
  join auth.users u on u.id = c.owner_user_id
  left join public.bots b on b.id = a.bot_id
  left join lateral public.peek_usage(c.id) n on a.kind in ('usage_80', 'usage_100')
  where a.id = p_alert_id;
end $$;
revoke all on function public.claim_alert(uuid) from public, anon, authenticated;

-- How sending ended. No error: sent. An error with seconds: try again after them. An error alone: never again.
-- The 30 days of old chats start when their email is sent, or refused for ever: then we can't reach the owner, and the
-- banner says it. Not when the plan changed again meanwhile: then another email is on its way.
create or replace function public.finish_alert(p_alert_id uuid, p_error text, p_wait_seconds integer) returns void
language plpgsql security definer set search_path = public as $$
declare v_account uuid;
begin
  select a.account_id into v_account from public.alerts a where a.id = p_alert_id and a.kind = 'plan_smaller';
  if v_account is not null then
    perform from public.accounts where id = v_account for no key update; -- before anything else, as everywhere
  end if;
  update public.alerts
  set status = case when p_error is null then 'sent' when p_wait_seconds is null then 'failed' else 'pending' end,
    last_error = p_error,
    sent_at = case when p_error is null then now() end,
    try_after = now() + make_interval(secs => coalesce(p_wait_seconds, 0))
  where id = p_alert_id and status = 'pending';
  if found and v_account is not null and (p_error is null or p_wait_seconds is null) then
    update public.accounts set chats_kept_until = now() + interval '30 days'
    where id = v_account and chats_kept_until = 'infinity'
      and exists (select from public.alerts where id = p_alert_id and fresh_until = 'infinity');
  end if;
end $$;
revoke all on function public.finish_alert(uuid, text, integer) from public, anon, authenticated;

-- Saves how a question ended, once. `saved` is false when another try was faster: then nothing changes.
-- Whether it counted for the month is what use_message left on the question. An outcome other than 'answered'
-- gives the message back here, also one that a dead first try used: nobody pays for contact buttons. So an answer
-- that was cut short halfway is 'answered'. No row: the chat was deleted meanwhile, or the ids don't belong together.
-- It also writes the emails about the month's messages. Not for a try-out, which uses none.
create or replace function public.save_answer(
  p_account_id uuid, p_bot_id uuid, p_conversation_id uuid, p_question_id bigint, p_text text, p_outcome text,
  p_source_ids uuid[] default '{}', p_model text default null, p_tokens_in integer default null,
  p_tokens_out integer default null, p_latency_ms integer default null)
returns table (saved boolean, counted boolean, sources jsonb)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare v_counted boolean; v_saved boolean; v_is_preview boolean;
begin
  perform from public.accounts where id = p_account_id for no key update;
  select c.is_preview into v_is_preview from public.conversations c
  where c.id = p_conversation_id and c.bot_id = p_bot_id and c.account_id = p_account_id
  for no key update;
  if not found then
    return;
  end if;
  if not exists (
    select from public.messages m
    where m.id = p_question_id and m.conversation_id = p_conversation_id and m.role = 'visitor'
  ) then
    return;
  end if;
  if p_outcome <> 'answered' then
    perform public.release_message(p_account_id, p_question_id); -- nothing when it has its answer already
  end if;
  select m.counted into v_counted from public.messages m where m.id = p_question_id;

  insert into public.messages (account_id, bot_id, conversation_id, question_id, role, content, outcome,
    source_ids, counted, model, tokens_in, tokens_out, latency_ms)
  values (p_account_id, p_bot_id, p_conversation_id, p_question_id, 'bot', left(p_text, 4000), p_outcome,
    p_source_ids, v_counted, p_model, p_tokens_in, p_tokens_out, p_latency_ms)
  on conflict (question_id) do nothing;
  v_saved := found;
  if v_saved then
    update public.messages set answering_since = null where id = p_question_id;
    update public.conversations
    set last_message_at = now(), unanswered_count = unanswered_count + (p_outcome = 'not_found')::integer
    where id = p_conversation_id;
  end if;
  if not v_is_preview then
    perform public.write_usage_alerts(p_account_id);
  end if;

  return query select v_saved, m.counted, public.answer_sources(p_bot_id, m.source_ids)
  from public.messages m where m.question_id = p_question_id;
end $$;
revoke all on function public.save_answer(uuid, uuid, uuid, bigint, text, text, uuid[], text, integer, integer, integer)
  from public, anon, authenticated;

-- Each night: deletes some old chats with their messages, and says how many. A chat is old when it was started and
-- last used before the days of its account's plan, or after 2 days when nobody asked anything or left their details.
-- An account whose plan can't be read loses nothing, and one whose plan just changed only the empty ones: its owner is
-- told first, and then has 30 days (chats_kept_until). A chat that is in use now is left for the next night, and two at
-- the same moment take different chats. A visitor who writes in such an old chat just then waits until this step is
-- done, and hears that the chat is gone. That is why the steps are small. Enquiries stay.
create or replace function public.purge_expired_history(p_limit integer default 200) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_count integer;
begin
  with old as materialized (
    select c.id from public.conversations c
    join public.accounts a on a.id = c.account_id
    join public.plans p on p.id = a.plan_id
    where p.history_days > 0 and (
      (c.started_at < now() - make_interval(days => p.history_days)
        and c.last_message_at < now() - make_interval(days => p.history_days)
        and (a.chats_kept_until is null or a.chats_kept_until <= now()))
      or (c.visitor_message_count = 0
        and c.started_at < now() - interval '2 days' and c.last_message_at < now() - interval '2 days'
        and not exists (select from public.leads l where l.conversation_id = c.id)))
    limit p_limit
    for update of c skip locked
  )
  delete from public.conversations c using old where c.id = old.id;
  get diagnostics v_count = row_count;
  return v_count;
end $$;
revoke all on function public.purge_expired_history(integer) from public, anon, authenticated;

-- The only one that writes plan_id. Who calls it decides if the account may have the plan: grant_beta, by hand, and
-- end_expired_plans, which only gives Free. NOT_FOUND: no such account.
-- The same plan again only gets its new source and end. Another plan starts a new month of messages at 0. The month is
-- saved as a day, and a plan can end on the day its own month began: so what was used that day goes too.
-- Chats that the new plan would delete within the next 30 days stay until the owner was told and had 30 days, see
-- finish_alert. A chat that is too young today counts too: it would go a few nights later, without a word.
create or replace function public.move_plan(p_account_id uuid, p_plan_id text, p_source text, p_expires_at timestamptz)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_plan text; v_start timestamptz; v_loses boolean;
begin
  select a.plan_id into v_plan from public.accounts a where a.id = p_account_id for no key update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  update public.accounts set plan_source = p_source, plan_expires_at = p_expires_at where id = p_account_id;
  if v_plan = p_plan_id then
    return;
  end if;

  v_start := clock_timestamp(); -- not now(): it is part of the emails' keys, so it must differ each time
  update public.accounts set plan_id = p_plan_id, period_anchor = v_start where id = p_account_id;
  update public.usage set messages_used = 0
  where account_id = p_account_id and period_start = (v_start at time zone 'utc')::date;

  perform public.drop_alerts(p_account_id, array['usage_80', 'usage_100', 'plan_smaller']); -- about the plan before
  v_loses := public.loses_chats(p_account_id, now() + interval '30 days');
  -- Without such chats, a date that is running stays, and nothing waits for the dropped email.
  update public.accounts
  set chats_kept_until = case when v_loses then 'infinity' when chats_kept_until < 'infinity' then chats_kept_until end
  where id = p_account_id;
  if v_loses then
    insert into public.alerts (account_id, kind, dedupe_key, fresh_until)
    values (p_account_id, 'plan_smaller',
      concat_ws(':', 'plan_smaller', p_account_id, extract(epoch from v_start)), 'infinity');
  end if;
end $$;
revoke all on function public.move_plan(uuid, text, text, timestamptz) from public, anon, authenticated;

-- For the operator, by hand: a plan for free until this moment. Null: without an end. Again: a new end.
-- NOT_FOUND: no such account. HAS_SUBSCRIPTION: the business pays, so its plan is Dodo's. IN_THE_PAST: the end is over.
create or replace function public.grant_beta(p_account uuid, p_plan text, p_until timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare v_source text;
begin
  select a.plan_source into v_source from public.accounts a
  where a.id = p_account and a.deleted_at is null
  for no key update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if v_source = 'subscription' then
    raise exception 'HAS_SUBSCRIPTION';
  end if;
  if p_until <= now() then
    raise exception 'IN_THE_PAST';
  end if;
  perform public.move_plan(p_account, p_plan, 'beta', p_until);
end $$;
revoke all on function public.grant_beta(uuid, text, timestamptz) from public, anon, authenticated;

-- Each night: plans whose time is over become Free. Says how many. overdue: always 0 until plans can be bought.
-- Each account is locked first and then looked at again, so a second run, or a plan that was made longer just now, is
-- safe. Always in the same order, so two runs can't block each other for ever.
create or replace function public.end_expired_plans() returns table (ended integer, overdue integer)
language plpgsql security definer set search_path = '' as $$
declare v_account uuid; v_ended integer := 0;
begin
  for v_account in select a.id from public.accounts a where a.plan_expires_at <= now() order by a.id loop
    perform from public.accounts a where a.id = v_account and a.plan_expires_at <= now() for no key update;
    if found then
      perform public.move_plan(v_account, 'free', 'default', null);
      v_ended := v_ended + 1;
    end if;
  end loop;
  return query select v_ended, 0;
end $$;
revoke all on function public.end_expired_plans() from public, anon, authenticated;

-- The signed-in owner's plan and messages, in one row. A browser may call this one: the account comes from auth.uid().
-- myPlan in packages/shared says what each column means.
create or replace function public.my_plan()
returns table (plan_id text, plan_name text, plan_source text, used integer, msg_limit integer, resets_on date,
               chats_go_on date, ends_at timestamptz, ends_because text, is_unpaid boolean, pays_next_at timestamptz,
               next_plan_id text, next_plan_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.plan_id, p.name, a.plan_source, u.used, u.msg_limit, public.next_period_start(a.id),
    case when a.chats_kept_until > now() and a.chats_kept_until < 'infinity'
        and public.loses_chats(a.id, a.chats_kept_until)
      then (a.chats_kept_until at time zone 'utc')::date end,
    case when a.plan_source = 'beta' then a.plan_expires_at end,
    case when a.plan_source = 'beta' and a.plan_expires_at is not null then 'beta' end,
    false, null::timestamptz, null::text, null::timestamptz
  from public.accounts a
  join public.plans p on p.id = a.plan_id
  cross join lateral public.peek_usage(a.id) u
  where a.id = public.my_account_id()
$$;
revoke all on function public.my_plan() from public, anon, authenticated;
grant execute on function public.my_plan() to authenticated;
