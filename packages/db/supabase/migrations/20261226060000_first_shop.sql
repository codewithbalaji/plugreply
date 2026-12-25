-- Phase 6: the email about a new enquiry, the numbers for the morning email, and reading the chats of the beta.

alter table public.alerts drop constraint alerts_kind_check;
alter table public.alerts add constraint alerts_kind_check check (kind in
  ('learn_done', 'bot_live', 'usage_80', 'usage_100', 'payment_failed', 'plan_smaller', 'new_enquiry'));
alter table public.alerts drop constraint alerts_bot;
alter table public.alerts add constraint alerts_bot
  check (bot_id is not null or kind not in ('learn_done', 'bot_live', 'new_enquiry'));

-- The oldest 10 emails that may go now and aren't in the queue, or only this one, in the queue or not.
-- An email that isn't true at the moment waits. About a bot: it is paused, hasn't learned anything yet, or got another
-- website address. About messages: some were given back, or a new month began. About old chats: claim_alert looks.
-- About an enquiry: the owner deleted it, or it is a week old, also when renew_alerts started the bot's week again.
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

-- It says more now, and the columns of a function can only change this way.
drop function public.claim_alert(uuid);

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
    case when a.kind = 'payment_failed' then c.plan_expires_at end,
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

-- Saves the form of a chat, with the sentence the visitor agreed to. Sent again, it takes the place of the first.
-- NOT_FOUND: no such chat of this bot and account, it was deleted, or it is a try-out. BOT_NOT_FOUND: paused.
-- TOO_SOON: 5 times in this chat, or 100 new ones for this bot in 24 hours, so that nobody can fill an owner's list.
-- A new one also writes the email "You have a new enquiry", on plans that have emails: at most 5 a day in India for
-- each bot. The account is locked here, so two at the same moment take turns. The caller puts it in the queue.
create or replace function public.save_lead(
  p_account_id uuid, p_bot_id uuid, p_conversation_id uuid, p_name text, p_phone text, p_email text,
  p_consent_text text)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_tries integer;
begin
  perform public.lock_account(p_account_id, p_bot_id);
  perform from public.conversations c
  where c.id = p_conversation_id and c.bot_id = p_bot_id and c.account_id = p_account_id and not c.is_preview
  for no key update;
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if not exists (
    select from public.bots b
    join public.accounts a on a.id = b.account_id
    join public.plans p on p.id = a.plan_id
    where b.id = p_bot_id and b.status <> 'paused' and p.is_active
  ) then
    raise exception 'BOT_NOT_FOUND';
  end if;

  -- Locked too: the owner can delete it at this moment, and then it is a new one.
  select l.tries into v_tries from public.leads l
  where l.conversation_id = p_conversation_id and l.bot_id = p_bot_id and l.account_id = p_account_id
  for update;
  if found then
    if v_tries >= 5 then
      raise exception 'TOO_SOON';
    end if;
    update public.leads
    set name = p_name, phone = p_phone, email = p_email, consent_text = p_consent_text, consent_at = now(),
      tries = tries + 1
    where conversation_id = p_conversation_id;
  else
    if (select count(*) from public.leads l
        where l.bot_id = p_bot_id and l.account_id = p_account_id
          and l.created_at > now() - interval '24 hours') >= 100 then
      raise exception 'TOO_SOON';
    end if;
    insert into public.leads (account_id, bot_id, conversation_id, name, phone, email, consent_text)
    values (p_account_id, p_bot_id, p_conversation_id, p_name, p_phone, p_email, p_consent_text);

    insert into public.alerts (account_id, bot_id, kind, dedupe_key)
    select a.id, p_bot_id, 'new_enquiry', k.dedupe_key
    from public.accounts a
    join public.plans p on p.id = a.plan_id
    cross join generate_series(1, 5) n
    cross join lateral (select concat_ws(':', 'new_enquiry', p_bot_id,
      to_char(now() at time zone 'Asia/Kolkata', 'YYYY-MM-DD'), n) as dedupe_key) k
    where a.id = p_account_id and p.has_alerts and a.alert_settings -> 'lead' is distinct from 'false'
      and not exists (select from public.alerts old where old.dedupe_key = k.dedupe_key)
    order by n limit 1;
  end if;
  update public.conversations set last_message_at = now() where id = p_conversation_id; -- so Chats shows it at once
end $$;
revoke all on function public.save_lead(uuid, uuid, uuid, text, text, text, text) from public, anon, authenticated;

-- What happened in the last 24 hours, for the morning email to the operator. Only numbers.
-- Try-outs count only for ai_answers: they use the free AI of the day too. failed_emails: refused for ever, or tried
-- without success and still waiting. One that wasn't needed any more doesn't count.
create or replace function public.morning_numbers()
returns table (chats integer, answers integer, not_found integer, ai_answers integer, enquiries integer,
               failed_pages integer, failed_emails integer, database_mb integer)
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
    (pg_database_size(current_database()) / 1048576)::integer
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
  join public.bots b on b.account_id = o.id
  join public.messages q on q.bot_id = b.id and q.role = 'visitor'
  join public.conversations c on c.id = q.conversation_id and not c.is_preview
  left join public.messages a on a.question_id = q.id
  where o.plan_source = 'beta' and (o.plan_expires_at is null or o.plan_expires_at > now()) and o.deleted_at is null
    and q.created_at >= p_day::timestamp at time zone 'Asia/Kolkata'
    and q.created_at < (p_day + 1)::timestamp at time zone 'Asia/Kolkata'
  order by a.outcome is not distinct from 'answered', b.store_name, q.conversation_id, q.id
$$;
revoke all on function public.beta_chats(date) from public, anon, authenticated, service_role;
