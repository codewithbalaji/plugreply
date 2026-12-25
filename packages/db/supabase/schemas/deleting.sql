-- Deleting a bot or a whole account (plans/delete-account.md). Here it is only hidden: at once, and in one short step. The
-- night deletes the rows, which isn't built yet. Nothing here touches the plan: the door ends it at Dodo first.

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
