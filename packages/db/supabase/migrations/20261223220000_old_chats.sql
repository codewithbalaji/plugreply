-- What the visitor sees under an answer: up to 3 sources, the first ones first. Pages that the owner removed are
-- left out: they keep their row, so that learning again doesn't bring them back.
create or replace function public.answer_sources(p_bot_id uuid, p_source_ids uuid[]) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('title', shown.title, 'url', shown.url) order by shown.first), '[]')
  from (
    select coalesce(nullif(s.title, ''), s.faq_question, s.url, '') as title, s.url, min(used.position) as first
    from unnest(p_source_ids) with ordinality as used (id, position)
    join public.sources s on s.id = used.id and s.bot_id = p_bot_id
      and s.status_reason is distinct from 'removed'
    group by s.id
    order by first
    limit 3
  ) shown
$$;

-- A new chat. Or the old one with its last 30 messages, when it is of the same browser and bot, and its last
-- message is less than 24 hours old. `outcome` says how an answer ended: old "I'm not sure" get their buttons again.
create or replace function public.start_conversation(
  p_account_id uuid, p_bot_id uuid, p_visitor_id text, p_page_url text,
  p_is_preview boolean default false, p_conversation_id uuid default null)
returns table (conversation_id uuid, history jsonb)
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  perform public.lock_account(p_account_id, p_bot_id);

  select c.id into v_id from public.conversations c
  where c.id = p_conversation_id and c.account_id = p_account_id and c.bot_id = p_bot_id
    and c.visitor_id = p_visitor_id and c.is_preview = p_is_preview
    and c.last_message_at > now() - interval '24 hours';
  if not found then
    insert into public.conversations (account_id, bot_id, visitor_id, page_url, is_preview)
    values (p_account_id, p_bot_id, p_visitor_id, left(substring(p_page_url from '^[^?#]*'), 2000), p_is_preview)
    returning id into v_id;
  end if;

  return query
  select v_id, coalesce(jsonb_agg(jsonb_build_object(
    'id', m.id::text, 'role', m.role, 'text', m.content,
    'sources', public.answer_sources(p_bot_id, m.source_ids), 'outcome', m.outcome,
    'createdAt', to_char(m.created_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')) order by m.id), '[]')
  from (
    select * from public.messages old where old.conversation_id = v_id order by old.id desc limit 30
  ) m;
end $$;
