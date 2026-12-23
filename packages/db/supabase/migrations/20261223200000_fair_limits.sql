alter table public.accounts
  add column answer_uses timestamptz[] not null default '{}'; -- answers saved or tried again in the last 24 hours, see use_answer

-- Adds one use to a list, and leaves out those of more than 24 hours ago. TOO_SOON when the list is full.
create or replace function public.count_use(p_uses timestamptz[], p_max integer) returns timestamptz[]
language plpgsql stable security definer set search_path = public as $$
begin
  p_uses := array(select used_at from unnest(p_uses) used_at where used_at > now() - interval '24 hours');
  if cardinality(p_uses) >= p_max then
    raise exception 'TOO_SOON';
  end if;
  return p_uses || now();
end $$;
revoke all on function public.count_use(timestamptz[], integer) from public, anon, authenticated;

-- All businesses share the learning queue and the free AI. So in 24 hours one account may save an answer, or try
-- one again, 100 times. Lock the account first.
create or replace function public.use_answer(p_account_id uuid) returns void
language sql security definer set search_path = public as $$
  update public.accounts set answer_uses = public.count_use(answer_uses, 100) where id = p_account_id
$$;
revoke all on function public.use_answer(uuid) from public, anon, authenticated;

-- Adds an answer, or changes one. A changed answer keeps its old pieces until the new ones are saved.
-- The browser picks the id of a new one, so a save whose reply got lost can't make two.
-- Null: the same text is learned already, so there is nothing to do.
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
    perform public.use_answer(p_account_id);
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
  perform public.use_answer(p_account_id);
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
  perform public.use_answer(p_account_id);
  update public.sources set status = 'pending', status_reason = null where id = p_source_id;
  return true;
end $$;
revoke all on function public.retry_faq(uuid, uuid) from public, anon, authenticated;

-- All businesses share the space for files, the downloads and the free AI. So in 24 hours one account may start
-- a PDF, or have one read again, 20 times more than its plan holds PDFs. Removed ones count too. Lock the account first.
create or replace function public.use_pdf(p_account_id uuid) returns void
language sql security definer set search_path = public as $$
  update public.accounts a set pdf_uses = public.count_use(a.pdf_uses, p.max_pdfs + 20)
  from public.plans p where a.id = p_account_id and p.id = a.plan_id
$$;
revoke all on function public.use_pdf(uuid) from public, anon, authenticated;

-- The file came, or the owner tries again. False when there is nothing to do: it is finished, or it has waited
-- for less than 2 minutes, so the worker still has its message.
create or replace function public.retry_pdf(p_account_id uuid, p_source_id uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_old public.sources;
begin
  perform from public.accounts where id = p_account_id for no key update;
  select * into v_old from public.sources
  where id = p_source_id and account_id = p_account_id and type = 'pdf';
  if not found then
    raise exception 'NOT_FOUND';
  end if;
  if v_old.status = 'learned' or v_old.file_key is null or (v_old.status = 'pending' and v_old.status_reason is null
    and v_old.updated_at > now() - interval '2 minutes') then
    return false;
  end if;
  if v_old.status_reason is distinct from 'uploading' then
    perform public.use_pdf(p_account_id); -- the first time counted when it was started
  end if;
  update public.sources set status = 'pending', status_reason = null where id = p_source_id;
  return true;
end $$;
revoke all on function public.retry_pdf(uuid, uuid) from public, anon, authenticated;

-- Nothing needs a PDF's file any more. Its name goes on the list in the same step, so a file that can't be
-- deleted now isn't forgotten. No file_key means: this PDF is finished.
create or replace function public.release_file(p_source_id uuid) returns void
language sql security definer set search_path = public as $$
  insert into public.removed_files (file_key, account_id)
  select file_key, account_id from public.sources where id = p_source_id and file_key is not null
  on conflict do nothing;
  update public.sources set file_key = null where id = p_source_id;
$$;
revoke all on function public.release_file(uuid) from public, anon, authenticated;

-- A PDF that couldn't be learned. Its file goes when reading it again can't help: the screen then offers no
-- "Try again". Not for 'locked': when the reader is down for a moment, such a PDF looks the same. False when it is finished already: an older message must not change what the owner reads.
create or replace function public.fail_pdf(p_source_id uuid, p_reason text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  perform from public.accounts
  where id = (select account_id from public.sources where id = p_source_id) for no key update;
  if not exists (
    select from public.sources where id = p_source_id and type = 'pdf' and status <> 'learned' and file_key is not null
  ) then
    return false;
  end if;
  perform public.set_source_status(p_source_id, 'failed', p_reason);
  if p_reason in ('not_a_pdf', 'no_text') then
    perform public.release_file(p_source_id);
  end if;
  return true;
end $$;
revoke all on function public.fail_pdf(uuid, text) from public, anon, authenticated;

-- Saves the pieces of a PDF, and lets go of its file in the same step. p_reason: 'cut_short' when it was too
-- long, else null. False when the owner removed it meanwhile.
create or replace function public.learn_pdf(
  p_source_id uuid, p_reason text, p_embedding_model text, p_chunks jsonb)
returns boolean
language plpgsql security definer set search_path = public as $$
begin
  perform from public.accounts
  where id = (select account_id from public.sources where id = p_source_id) for no key update;
  if not exists (select from public.sources where id = p_source_id and type = 'pdf') then
    return false;
  end if;
  perform public.replace_source_chunks(p_source_id, null, null, p_embedding_model, p_chunks);
  update public.sources set status_reason = p_reason where id = p_source_id;
  perform public.release_file(p_source_id);
  return true;
end $$;
revoke all on function public.learn_pdf(uuid, text, text, jsonb) from public, anon, authenticated;
