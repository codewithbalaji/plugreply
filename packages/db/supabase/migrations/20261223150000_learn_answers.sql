create or replace function public.save_faq(
  p_account_id uuid, p_bot_id uuid, p_source_id uuid, p_question text, p_answer text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  perform public.lock_account(p_account_id, p_bot_id);

  -- The same text again is the same answer: the phone lost our reply, and the owner pressed Save again.
  if p_source_id is null then
    select id into p_source_id from public.sources
    where account_id = p_account_id and bot_id = p_bot_id and type = 'faq'
      and faq_question = p_question and faq_answer = p_answer
    limit 1;
  end if;
  if p_source_id is not null then
    update public.sources
    set faq_question = p_question, faq_answer = p_answer,
      status = 'pending', status_reason = null, content_hash = null
    where id = p_source_id and account_id = p_account_id and bot_id = p_bot_id and type = 'faq'
    returning id into v_id;
    if not found then
      raise exception 'NOT_FOUND';
    end if;
    return v_id;
  end if;

  if (select count(*) from public.sources where account_id = p_account_id and type = 'faq') >=
    (select p.max_faqs from public.accounts a join public.plans p on p.id = a.plan_id
     where a.id = p_account_id) then
    raise exception 'LIMIT_REACHED';
  end if;
  insert into public.sources (account_id, bot_id, type, faq_question, faq_answer)
  values (p_account_id, p_bot_id, 'faq', p_question, p_answer)
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.save_faq(uuid, uuid, uuid, text, text)
  from public, anon, authenticated;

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
