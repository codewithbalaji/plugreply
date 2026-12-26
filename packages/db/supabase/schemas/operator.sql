-- For us, not for owners. grant_beta is in plans.sql.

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
