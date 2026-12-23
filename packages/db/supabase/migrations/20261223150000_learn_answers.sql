create or replace function public.save_faq(
  p_account_id uuid, p_bot_id uuid, p_source_id uuid, p_question text, p_answer text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_old public.sources; v_id uuid;
begin
  perform public.lock_account(p_account_id, p_bot_id);

  select * into v_old from public.sources where id = p_source_id;
  if found then
    if v_old.account_id <> p_account_id or v_old.bot_id <> p_bot_id or v_old.type <> 'faq' then
      raise exception 'NOT_FOUND';
    end if;
    if v_old.faq_question = p_question and v_old.faq_answer = p_answer
      and v_old.status = 'learned' and v_old.status_reason is null then
      return null;
    end if;
    update public.sources
    set faq_question = p_question, faq_answer = p_answer,
      status = 'pending', status_reason = null, content_hash = null
    where id = p_source_id;
    return p_source_id;
  end if;

  if (select count(*) from public.sources where account_id = p_account_id and type = 'faq') >=
    (select p.max_faqs from public.accounts a join public.plans p on p.id = a.plan_id
     where a.id = p_account_id) then
    raise exception 'LIMIT_REACHED';
  end if;
  insert into public.sources (id, account_id, bot_id, type, faq_question, faq_answer)
  values (coalesce(p_source_id, gen_random_uuid()), p_account_id, p_bot_id, 'faq', p_question, p_answer)
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.save_faq(uuid, uuid, uuid, text, text)
  from public, anon, authenticated;

-- Try again, with the text the database holds: the phone may show an older one.
-- False when it is learned already, so there is nothing to do.
create or replace function public.retry_faq(p_account_id uuid, p_source_id uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_learned boolean;
begin
  perform from public.accounts where id = p_account_id for no key update;
  select status = 'learned' and status_reason is null into v_learned from public.sources
  where id = p_source_id and account_id = p_account_id and type = 'faq';
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if v_learned then
    return false;
  end if;
  update public.sources set status = 'pending', status_reason = null where id = p_source_id;
  return true;
end $$;
revoke all on function public.retry_faq(uuid, uuid) from public, anon, authenticated;

-- An answer that couldn't be learned. False when a newer message was faster and it is learned.
create or replace function public.fail_faq(p_source_id uuid, p_reason text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  perform from public.accounts
  where id = (select account_id from public.sources where id = p_source_id) for no key update;
  if not exists (
    select from public.sources where id = p_source_id and type = 'faq'
      and not (status = 'learned' and status_reason is null)
  ) then
    return false;
  end if;
  perform public.set_source_status(p_source_id, 'failed', p_reason);
  return true;
end $$;
revoke all on function public.fail_faq(uuid, text) from public, anon, authenticated;

-- What the owner typed, for the learning worker. is_learned: this text needs no more work.
create or replace function public.get_faq(p_source_id uuid)
returns table (question text, answer text, is_learned boolean)
language sql stable security definer set search_path = public as $$
  select faq_question, faq_answer, status = 'learned' and status_reason is null
  from public.sources where id = p_source_id and type = 'faq'
$$;
revoke all on function public.get_faq(uuid) from public, anon, authenticated;

-- Saves an answer as one piece. False when the owner changed or removed it meanwhile: a changed answer has
-- a message of its own, and the old text must not come after the new one.
create or replace function public.learn_faq(
  p_source_id uuid, p_question text, p_answer text, p_embedding_model text, p_token_count integer,
  p_embedding jsonb)
returns boolean
language plpgsql security definer set search_path = public as $$
begin
  perform from public.accounts
  where id = (select account_id from public.sources where id = p_source_id) for no key update;
  if not exists (
    select from public.sources where id = p_source_id and type = 'faq'
      and faq_question = p_question and faq_answer = p_answer
  ) then
    return false;
  end if;
  perform public.replace_source_chunks(p_source_id, null, null, p_embedding_model,
    jsonb_build_array(jsonb_build_object('heading', p_question, 'content', p_answer,
      'token_count', p_token_count, 'embedding', p_embedding)));
  return true;
end $$;
revoke all on function public.learn_faq(uuid, text, text, text, integer, jsonb)
  from public, anon, authenticated;
