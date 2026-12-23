-- What a bot knows: answers, PDFs, their pieces and the search. Two businesses that must never mix.
begin;
select plan(147);

-- Runs one statement as an owner (or signed out, for null) and says how many rows it touched, or the error.
create function pg_temp.run(owner uuid, statement text) returns text language plpgsql as $$
declare touched integer;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', owner)::text, true);
  perform set_config('role', case when owner is null then 'anon' else 'authenticated' end, true);
  execute statement;
  get diagnostics touched = row_count;
  perform set_config('role', 'none', true);
  return touched || ' rows';
exception when others then
  return case sqlstate when 'P0001' then sqlerrm when '42501' then 'refused' else sqlstate end;
end $$;
-- Runs one statement as our servers and gives its first value, or the error.
create function pg_temp.try(statement text) returns text language plpgsql as $$
declare result text;
begin
  perform set_config('role', 'service_role', true);
  execute statement into result;
  perform set_config('role', 'none', true);
  return result;
exception when others then
  return case sqlstate when 'P0001' then sqlerrm else sqlstate end;
end $$;
-- Numbers that point in one of 1,024 directions, with a little of the next one.
create function pg_temp.numbers(direction integer) returns jsonb language sql as $$
  select jsonb_agg(case i when direction then 1 when direction + 1 then 0.5 else 0 end order by i) from generate_series(1, 1024) i
$$;
create function pg_temp.piece(content text, direction integer) returns jsonb language sql as $$
  select jsonb_build_object('heading', 'Help', 'content', content, 'token_count', 3, 'embedding', pg_temp.numbers(direction))
$$;
create function pg_temp.search(bot uuid, direction integer, words text) returns setof text language sql as $$
  select content from public.match_chunks(bot, pg_temp.numbers(direction)::text::extensions.halfvec(1024), words)
$$;

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000000', 'a@example.com'),
  ('bbbbbbbb-0000-0000-0000-000000000000', 'b@example.com');
insert into public.bots (account_id, name, store_name, website_url)
select id, 'Help', 'Shop', 'https://' || left(owner_user_id::text, 1) || '.example' from public.accounts
where owner_user_id in ('aaaaaaaa-0000-0000-0000-000000000000', 'bbbbbbbb-0000-0000-0000-000000000000');
update public.bots set confirmed_url = website_url where name = 'Help';
select account_id as a, id as bot_a from public.bots where website_url = 'https://a.example' \gset
select account_id as b, id as bot_b from public.bots where website_url = 'https://b.example' \gset
\set A '\'aaaaaaaa-0000-0000-0000-000000000000\'::uuid'
\set B '\'bbbbbbbb-0000-0000-0000-000000000000\'::uuid'
-- A plan with small limits, so the tests stay small.
insert into public.plans select 'tiny', 'Tiny', 0, 1, 2, 3, 1, 2, 1, '{en}', true, 'none', false, false, false;
update public.accounts set plan_id = 'tiny' where id in (:'a', :'b');

-- Answers
select is(pg_temp.try(format('select public.save_faq(%L, %L, null, %L, %L)', :'a', :'bot_b', 'Q', 'A')), 'NOT_FOUND', 'an answer can''t go to another account''s bot');
select public.save_faq(:'a', :'bot_a', null, 'Do you deliver on Sunday?', 'Yes, before noon.') as faq \gset
select is((select concat_ws(' ', type, status, faq_question, faq_answer) from public.sources where id = :'faq'), 'faq pending Do you deliver on Sunday? Yes, before noon.', 'a new answer waits to be learned');
select is((select status from public.bots where id = :'bot_a'), 'learning', 'so the bot isn''t ready yet');
select public.replace_source_chunks(:'faq', null, 'h1', 'test', jsonb_build_array(pg_temp.piece('Sunday yes', 1), pg_temp.piece('before noon', 2)));
select is((select status from public.bots where id = :'bot_a'), 'ready', 'a bot taught only by hand gets ready');
select results_eq(format('select chunk_index, content, account_id, bot_id, url from public.chunks where source_id = %L order by 1', :'faq'),
  format($$ values (0, 'Sunday yes', %1$L::uuid, %2$L::uuid, null::text), (1, 'before noon', %1$L, %2$L, null) $$, :'a', :'bot_a'),
  'its pieces are saved in order, under the right business');
select is(pg_temp.try(format('select public.save_faq(%L, %L, %L, %L, %L)', :'a', :'bot_a', :'faq', 'Do you deliver on Sunday?', 'No.')), :'faq', 'an answer can be changed');
select is((select concat_ws(' ', status, faq_answer, content_hash, (select count(*) from public.chunks where source_id = :'faq')) from public.sources where id = :'faq'), 'pending No. 2', 'it waits again and keeps its old pieces until then');
select public.replace_source_chunks(:'faq', 'Sunday', 'h2', 'test', jsonb_build_array(pg_temp.piece('Sunday no', 1)));
select is((select string_agg(content, ', ') from public.chunks where source_id = :'faq'), 'Sunday no', 'the new pieces replace all the old ones');
select is((select concat_ws(' ', title, status, content_hash) from public.sources where id = :'faq'), 'Sunday learned h2', 'and it is learned');
select is(pg_temp.try(format('select public.replace_source_chunks(%L, null, %L, %L, %L)', :'faq', 'h3', 'test', '[{"content": "new", "token_count": 1, "embedding": [1, 2]}]')), '22000', 'pieces with the wrong amount of numbers are refused');
select is((select string_agg(content, ', ') from public.chunks where source_id = :'faq'), 'Sunday no', 'and the old ones are still there');
select is(pg_temp.try(format('select public.save_faq(%L, %L, %L, %L, %L)', :'b', :'bot_b', :'faq', 'Q', 'Bad')), 'NOT_FOUND', 'another account can''t change it');
select is(pg_temp.try(format('select public.save_faq(%L, %L, %L, %L, %L)', :'b', :'bot_a', :'faq', 'Q', 'Bad')), 'NOT_FOUND', 'also not with the right bot');
select isnt(pg_temp.try(format('select public.save_faq(%L, %L, null, %L, %L)', :'a', :'bot_a', 'Q2', 'A2')), 'LIMIT_REACHED', 'a second answer fits the plan');
select is(pg_temp.try(format('select public.save_faq(%L, %L, null, %L, %L)', :'a', :'bot_a', 'Q3', 'A3')), 'LIMIT_REACHED', 'a third doesn''t');
select is(pg_temp.try(format('select public.save_faq(%L, %L, %L, %L, %L)', :'a', :'bot_a', :'faq', 'Q', 'No.')), :'faq', 'a full plan can still change an answer');

-- Learning an answer, with the other one
select id as faq2 from public.sources where account_id = :'a' and faq_question = 'Q2' \gset
select is(pg_temp.try(format('select public.save_faq(%L, %L, %L, %L, %L)', :'a', :'bot_a', :'faq2', 'Q2', 'A2')), :'faq2', 'the same id again is the same answer, also when the plan is full');
select results_eq(format('select * from public.get_faq(%L)', :'faq2'), $$ values ('Q2', 'A2', false) $$, 'the worker sees the text, and that it isn''t learned');
select is(public.learn_faq(:'faq2', 'Q2', 'Old text', 'test', 1, pg_temp.numbers(9)), false, 'a text that has changed since isn''t saved');
select is(public.learn_faq(:'faq2', 'Old question', 'A2', 'test', 1, pg_temp.numbers(9)), false, 'also when only the question has');
select is(public.learn_faq(:'faq2', 'Q2', 'A2', 'test', 1, pg_temp.numbers(9)), true, 'the text of now is');
select is((select string_agg(concat_ws(' ', chunk_index, heading, content, token_count, embedding_model, url), ', ') from public.chunks where source_id = :'faq2'), '0 Q2 A2 1 test', 'as one piece, with the question above it');
select results_eq(format('select is_learned from public.get_faq(%L)', :'faq2'), array[true], 'then it is learned');
select is(pg_temp.try(format('select public.save_faq(%L, %L, %L, %L, %L)', :'a', :'bot_a', :'faq2', 'Q2', 'A2')), null, 'saving it unchanged leaves nothing to do');
select is(public.retry_faq(:'a', :'faq2'), false, 'nor does trying it again');
select is(public.fail_faq(:'faq2', 'stopped'), false, 'a late failure doesn''t touch it');
select results_eq(format('select is_learned from public.get_faq(%L)', :'faq2'), array[true], 'and it is still learned');
select public.set_source_status(:'faq2', 'failed', 'stopped');
select results_eq(format('select is_learned from public.get_faq(%L)', :'faq2'), array[false], 'an old text that stays after a failure doesn''t count as learned');
select is(public.fail_faq(:'faq2', 'daily_limit'), true, 'a failure is saved while it isn''t up to date');
select is((select concat_ws(' ', status, status_reason) from public.sources where id = :'faq2'), 'learned daily_limit', 'with its reason, and the old text stays in use');
select is(pg_temp.try(format('select public.retry_faq(%L, %L)', :'b', :'faq2')), 'NOT_FOUND', 'another account can''t try it again');
select is(public.retry_faq(:'a', :'faq2'), true, 'its owner can');
select is((select concat_ws(' ', status, status_reason, faq_answer) from public.sources where id = :'faq2'), 'pending A2', 'and it waits, with the text we have');
select public.delete_source(:'a', :'faq2');
select is(public.learn_faq(:'faq2', 'Q2', 'A2', 'test', 1, pg_temp.numbers(9)), false, 'an answer that was removed doesn''t come back');
select is(pg_temp.try(format('select public.save_faq(%L, %L, %L, %L, %L)', :'a', :'bot_a', 'cccccccc-0000-0000-0000-000000000001', 'Q3', 'A3')), 'cccccccc-0000-0000-0000-000000000001', 'there is room again, and a new answer gets the id the browser picked');
select is(pg_temp.try(format('select public.save_faq(%L, %L, %L, %L, %L)', :'a', :'bot_a', 'cccccccc-0000-0000-0000-000000000002', 'Q4', 'A4')), 'LIMIT_REACHED', 'which doesn''t get past the plan''s limit');

-- How often in a day: 100 times
select is((select cardinality(answer_uses) from public.accounts where id = :'a'), 7, 'every save and every new try counted, but none that changed nothing or was refused');
update public.accounts set answer_uses = array_fill(now() - interval '25 hours', array[30]) || array_fill(now() - interval '23 hours', array[99]) where id = :'a';
select is(pg_temp.try(format('select public.save_faq(%L, %L, %L, %L, %L)', :'a', :'bot_a', :'faq', 'Q', 'Yes.')), :'faq', 'an answer can be saved for the 100th time in a day');
select is((select cardinality(answer_uses) from public.accounts where id = :'a'), 100, 'what was more than 24 hours ago doesn''t count any more');
select is(pg_temp.try(format('select public.save_faq(%L, %L, %L, %L, %L)', :'a', :'bot_a', :'faq', 'Q', 'Maybe.')), 'TOO_SOON', 'the next one is refused');
select is((select faq_answer from public.sources where id = :'faq'), 'Yes.', 'and changes nothing');
select is(pg_temp.try(format('select public.retry_faq(%L, %L)', :'a', :'faq')), 'TOO_SOON', 'trying again is refused too');
insert into public.bots (account_id, name, store_name, website_url) values (:'a', 'Second', 'Second', 'https://a2.example') returning id as bot_a2 \gset
update public.plans set max_faqs = 3 where id = 'tiny';
select is(pg_temp.try(format('select public.save_faq(%L, %L, null, %L, %L)', :'a', :'bot_a2', 'Q', 'A')), 'TOO_SOON', 'a second bot gives no more, though the plan has room');
update public.plans set max_faqs = 2 where id = 'tiny';
update public.sources set status = 'learned' where id = :'faq';
select is(pg_temp.try(format('select public.save_faq(%L, %L, %L, %L, %L)', :'a', :'bot_a', :'faq', 'Q', 'Yes.')), null, 'saving a learned answer unchanged is always fine');
select public.use_answer(:'b');
select is((select cardinality(answer_uses) from public.accounts where id = :'b'), 1, 'another account has a count of its own');
update public.accounts set answer_uses = array_fill(now() - interval '24 hours', array[100]) where id = :'a';
select is(pg_temp.try(format('select public.save_faq(%L, %L, %L, %L, %L)', :'a', :'bot_a', :'faq', 'Q', 'No.')), :'faq', 'a day later this one can go on');

-- PDFs
\set pdf dddddddd-0000-0000-0000-000000000001
select is(pg_temp.try(format('select public.add_pdf(%L, %L, %L, %L, %L, 10)', :'a', :'bot_b', :'pdf', 'Prices', 'a/1.pdf')), 'NOT_FOUND', 'a PDF can''t go to another account''s bot');
select is(pg_temp.try(format('select public.add_pdf(%L, %L, %L, %L, %L, 10485761)', :'a', :'bot_a', :'pdf', 'Prices', 'a/1.pdf')), '23514', 'a PDF over 10 MB is refused');
select is(pg_temp.try(format('select public.add_pdf(%L, %L, %L, %L, %L, 10485760)', :'a', :'bot_a', :'pdf', 'Prices', 'a/1.pdf')), 'a/1.pdf', 'a PDF of 10 MB gets the id the browser picked, and a key for its file');
select is(pg_temp.try(format('select public.add_pdf(%L, %L, %L, %L, %L, 10)', :'a', :'bot_a', :'pdf', 'Prices', 'a/9.pdf')), 'a/1.pdf', 'asking again after a lost reply is the same PDF, with the same file');
select is((select cardinality(pdf_uses) from public.accounts where id = :'a'), 1, 'and counts once');
select is(pg_temp.try(format('select public.add_pdf(%L, %L, %L, %L, %L, 10)', :'b', :'bot_b', :'pdf', 'Bad', 'b/1.pdf')), 'NOT_FOUND', 'another account can''t use its id');
select is(pg_temp.try(format('select public.add_pdf(%L, %L, %L, %L, %L, 10)', :'a', :'bot_a', :'faq', 'Bad', 'a/9.pdf')), 'NOT_FOUND', 'nor can a PDF take an answer''s');
select is(pg_temp.try(format('select public.add_pdf(%L, %L, %L, %L, %L, 10)', :'a', :'bot_a', 'dddddddd-0000-0000-0000-000000000002', 'More', 'a/2.pdf')), 'LIMIT_REACHED', 'a PDF over the plan''s limit is refused');
select is(pg_temp.try(format('select public.save_faq(%L, %L, %L, %L, %L)', :'a', :'bot_a', :'pdf', 'Q', 'A')), 'NOT_FOUND', 'a PDF can''t be changed into an answer');
select is(pg_temp.try(format('select public.delete_source(%L, %L)', :'b', :'pdf')), 'NOT_FOUND', 'another account can''t remove it');
select is(pg_temp.try(format('select public.delete_source(%L, %L)', :'a', :'pdf')), 'a/1.pdf', 'removing a PDF gives back its file');
select is((select count(*)::int from public.sources where id = :'pdf'), 0, 'and its row is gone');
select is(pg_temp.try(format('select public.replace_source_chunks(%L, null, %L, %L, %L)', :'pdf', 'h', 'test', '[]')), 'REMOVED', 'a PDF removed while it was read isn''t saved');
select is(pg_temp.try(format('select public.add_pdf(%L, %L, %L, %L, %L, 10)', :'a', :'bot_a', 'dddddddd-0000-0000-0000-000000000002', 'More', 'a/2.pdf')), 'a/2.pdf', 'which makes room for another');

-- A PDF waits for its file, then for the worker
\set pdf dddddddd-0000-0000-0000-000000000002
select is((select concat_ws(' ', status, status_reason) from public.sources where id = :'pdf'), 'pending uploading', 'a new PDF waits for its file');
select is(pg_temp.try(format('select public.retry_pdf(%L, %L)', :'b', :'pdf')), 'NOT_FOUND', 'another account can''t have it read');
select is(pg_temp.try(format('select public.retry_faq(%L, %L)', :'a', :'pdf')), 'NOT_FOUND', 'a PDF isn''t learned as an answer');
select is(pg_temp.try(format('select public.retry_pdf(%L, %L)', :'a', :'faq')), 'NOT_FOUND', 'nor an answer as a PDF');
select is(public.retry_pdf(:'a', :'pdf'), true, 'its owner says that the file is there');
select is((select concat_ws(' ', status, status_reason) from public.sources where id = :'pdf'), 'pending', 'then it waits for the worker');
select is(public.retry_pdf(:'a', :'pdf'), false, 'said twice, nothing more is to do: the first message is on its way');
select is((select cardinality(pdf_uses) from public.accounts where id = :'a'), 2, 'and the first reading counts with the upload');
select is(pg_temp.try(format('select public.add_pdf(%L, %L, %L, %L, %L, 10)', :'a', :'bot_a', :'pdf', 'More', 'a/9.pdf')), 'NOT_FOUND', 'a PDF whose file came gets no new address');
select results_eq(format('select * from public.get_pdf(%L)', :'pdf'), $$ values ('a/2.pdf', 'More', false, true) $$, 'the worker sees the file and its name');
select is_empty(format('select * from public.get_pdf(%L)', :'faq'), 'but no answer');
select is(public.fail_pdf(:'pdf', 'unreadable'), true, 'a PDF that can''t be read');
select is((select concat_ws(' ', status, status_reason) from public.sources where id = :'pdf'), 'failed unreadable', 'says why');
select is((select is_waiting from public.get_pdf(:'pdf')), false, 'and the worker sees that it was said');
select is(public.fail_pdf(:'faq', 'no_text'), false, 'an answer isn''t closed as a PDF');
select is(public.learn_pdf(:'faq', null, 'test', '[]'), false, 'nor overwritten as one');
select is(public.retry_pdf(:'a', :'pdf'), true, 'a PDF that failed can be tried again');
select is((select cardinality(pdf_uses) from public.accounts where id = :'a'), 3, 'which counts');
select is(public.learn_pdf(:'pdf', 'cut_short', 'test', jsonb_build_array(pg_temp.piece('Tyre 450', 3), pg_temp.piece('Bell 90', 4))), true, 'the first part of a long PDF is learned');
select is((select concat_ws(' ', status, status_reason, title) from public.sources where id = :'pdf'), 'learned cut_short More', 'and the owner can see that');
select is((select count(*)::int from public.chunks where source_id = :'pdf'), 2, 'its pieces are saved');
select is(public.retry_pdf(:'a', :'pdf'), false, 'a learned PDF needs no more work');
select is(public.fail_pdf(:'pdf', 'stopped'), false, 'and an older message can''t close it');
select is((select is_learned from public.get_pdf(:'pdf')), true, 'the worker sees that too');
select is((select file_key from public.get_pdf(:'pdf')), null, 'and that nothing needs its file any more');

-- The files of removed and of learned PDFs
select is((select string_agg(file_key, ' ' order by file_key) from public.removed_files where account_id = :'a'), 'a/1.pdf a/2.pdf', 'the files of the removed and of the learned PDF are remembered');
select is((select string_agg(k, ' ' order by k) from public.files_to_remove(:'a') k), 'a/1.pdf a/2.pdf', 'to be deleted at once');
select public.forget_files(:'a', '{a/1.pdf,a/2.pdf}');
update public.removed_files set created_at = now() - interval '179 minutes';
select public.forget_files(:'a', '{a/1.pdf,a/2.pdf}');
select is((select string_agg(k, ' ' order by k) from public.files_to_remove(:'a') k), 'a/1.pdf a/2.pdf', 'and again, for as long as an upload could bring it back');
update public.removed_files set created_at = now() - interval '181 minutes';
select is_empty(format('select public.files_to_remove(%L)', :'b'), 'by its own account only');
select public.forget_files(:'b', '{a/1.pdf,a/2.pdf}');
select is((select count(*)::int from public.removed_files where account_id = :'a'), 2, 'another account can''t forget them');
select public.forget_files(:'a', '{a/1.pdf,a/2.pdf}');
select is((select count(*)::int from public.removed_files where account_id = :'a'), 0, 'its own can, after 3 hours');
select is(public.delete_source(:'a', :'pdf'), null, 'a learned PDF can be removed, and has no file left');
select is((select count(*)::int from public.chunks where source_id = :'pdf'), 0, 'with its pieces');
select is(public.learn_pdf(:'pdf', null, 'test', '[]'), false, 'and doesn''t come back');
select is_empty(format('select * from public.get_pdf(%L)', :'pdf'), 'the worker doesn''t find it');

-- A PDF that failed keeps its file only when reading it again can help
create function pg_temp.file_after(pdf uuid, reason text) returns text language plpgsql as $$
begin
  update public.sources set status = 'pending', status_reason = null, file_key = 'a/7.pdf' where id = pdf;
  perform public.fail_pdf(pdf, reason);
  return (select case when file_key is null then 'gone' else 'kept' end from public.sources where id = pdf);
end $$;
\set pdf dddddddd-0000-0000-0000-000000000007
select from public.add_pdf(:'a', :'bot_a', :'pdf', 'Photo', 'a/7.pdf', 10);
select public.retry_pdf(:'a', :'pdf');
select is(public.fail_pdf(:'pdf', 'stopped'), true, 'a PDF the worker couldn''t finish');
select is((select file_key from public.get_pdf(:'pdf')), 'a/7.pdf', 'keeps its file');
select is(public.fail_pdf(:'pdf', 'no_text'), true, 'a PDF with only pictures');
select is((select concat_ws(' ', status, status_reason, file_key) from public.sources where id = :'pdf'), 'failed no_text', 'doesn''t');
select is((select string_agg(file_key, ' ') from public.removed_files where account_id = :'a'), 'a/7.pdf', 'that file has to be deleted');
select is(public.fail_pdf(:'pdf', 'not_uploaded'), false, 'an older message that finds no file any more');
select is((select status_reason from public.sources where id = :'pdf'), 'no_text', 'doesn''t change what the owner reads');
select is(public.retry_pdf(:'a', :'pdf'), false, 'there is nothing to try again');
select is((select cardinality(pdf_uses) from public.accounts where id = :'a'), 4, 'so it doesn''t count');
select is(
  (select string_agg(reason || ' ' || pg_temp.file_after(:'pdf', reason), ', ' order by n)
   from unnest('{not_a_pdf,locked,no_text,unreadable,daily_limit,stopped,not_uploaded}'::text[]) with ordinality r (reason, n)),
  'not_a_pdf gone, locked kept, no_text gone, unreadable kept, daily_limit kept, stopped kept, not_uploaded kept',
  'each reason decides about the file');
select is(public.delete_source(:'a', :'pdf'), 'a/7.pdf', 'removing one that kept its file gives it back');

-- An upload that never finished gives its place back after 2 hours
\set pdf dddddddd-0000-0000-0000-000000000003
select from public.add_pdf(:'a', :'bot_a', :'pdf', 'Stuck', 'a/3.pdf', 10);
update public.sources set created_at = now() - interval '119 minutes' where id = :'pdf';
select is(pg_temp.try(format('select public.add_pdf(%L, %L, %L, %L, %L, 10)', :'a', :'bot_a', 'dddddddd-0000-0000-0000-000000000004', 'Next', 'a/4.pdf')), 'LIMIT_REACHED', 'an upload that can still finish keeps its place');
update public.sources set created_at = now() - interval '121 minutes' where id = :'pdf';
select is(pg_temp.try(format('select public.add_pdf(%L, %L, %L, %L, %L, 10)', :'a', :'bot_a', 'dddddddd-0000-0000-0000-000000000004', 'Next', 'a/4.pdf')), 'a/4.pdf', 'after that it makes room');
select is((select string_agg(title, ' ') from public.sources where account_id = :'a' and type = 'pdf'), 'Next', 'and is gone');
select is((select string_agg(file_key, ' ' order by file_key) from public.removed_files where account_id = :'a'), 'a/3.pdf a/7.pdf', 'its file is remembered, because it may have arrived');
update public.sources set status_reason = null, created_at = now() - interval '3 hours' where account_id = :'a' and type = 'pdf';
select is(pg_temp.try(format('select public.add_pdf(%L, %L, %L, %L, %L, 10)', :'a', :'bot_a', 'dddddddd-0000-0000-0000-000000000005', 'More', 'a/5.pdf')), 'LIMIT_REACHED', 'an older PDF whose file came keeps its place');

-- How often in a day: 20 more than the plan holds, so 21 here
\set pdf dddddddd-0000-0000-0000-000000000004
update public.accounts set pdf_uses = array_fill(now() - interval '25 hours', array[30]) || array_fill(now() - interval '23 hours', array[20]) where id = :'a';
alter table public.sources disable trigger set_updated_at;
update public.sources set updated_at = now() - interval '119 seconds' where id = :'pdf';
select is(public.retry_pdf(:'a', :'pdf'), false, 'for 2 minutes a PDF that waits isn''t sent again');
update public.sources set updated_at = now() - interval '121 seconds' where id = :'pdf';
alter table public.sources enable trigger set_updated_at;
select is(public.retry_pdf(:'a', :'pdf'), true, 'then its message counts as lost');
select is((select cardinality(pdf_uses) from public.accounts where id = :'a'), 21, 'what was more than 24 hours ago doesn''t count any more');
select public.fail_pdf(:'pdf', 'stopped');
select is(pg_temp.try(format('select public.retry_pdf(%L, %L)', :'a', :'pdf')), 'TOO_SOON', 'after 21 in a day trying again is refused');
select is((select concat_ws(' ', status, status_reason) from public.sources where id = :'pdf'), 'failed stopped', 'and changes nothing');
select public.delete_source(:'a', :'pdf');
select is(pg_temp.try(format('select public.add_pdf(%L, %L, %L, %L, %L, 10)', :'a', :'bot_a', 'dddddddd-0000-0000-0000-000000000005', 'More', 'a/5.pdf')), 'TOO_SOON', 'a new PDF is refused too, though there is room: removed ones count');
select is(pg_temp.try(format('select public.add_pdf(%L, %L, %L, %L, %L, 10)', :'a', :'bot_a2', 'dddddddd-0000-0000-0000-000000000005', 'More', 'a/5.pdf')), 'TOO_SOON', 'also for a second bot');
select is(pg_temp.try(format('select public.add_pdf(%L, %L, %L, %L, %L, 10)', :'b', :'bot_b', 'dddddddd-0000-0000-0000-000000000006', 'Menu', 'b/1.pdf')), 'b/1.pdf', 'another account can go on');
update public.accounts set pdf_uses = array_fill(now() - interval '24 hours', array[21]) where id = :'a';
select is(pg_temp.try(format('select public.add_pdf(%L, %L, %L, %L, %L, 10)', :'a', :'bot_a', 'dddddddd-0000-0000-0000-000000000005', 'More', 'a/5.pdf')), 'a/5.pdf', 'and this one can again, a day later');

-- Search: both businesses have the same text, with the same numbers
select public.save_faq(:'b', :'bot_b', null, 'Q', 'A') as faq_b \gset
select public.replace_source_chunks(:'faq_b', null, 'h', 'test', jsonb_build_array(pg_temp.piece('Sunday no', 1), pg_temp.piece('Refund in 7 days', 5)));
select results_eq(format('select source_id, content, similarity > 0.99, keyword_match from public.match_chunks(%L, %L, %L)', :'bot_a', pg_temp.numbers(1), 'sunday'),
  format($$ values (%L::uuid, 'Sunday no', true, true) $$, :'faq'), 'A''s search finds A''s piece, by meaning and by word');
select is_empty(format('select * from public.match_chunks(%L, %L, %L) where source_id <> %L', :'bot_a', pg_temp.numbers(5), 'refund OR sunday', :'faq'), 'and never B''s, even when B''s fits better');
select results_eq(format('select pg_temp.search(%L, 5, %L)', :'bot_b', 'nothing'), $$ values ('Refund in 7 days'), ('Sunday no') $$, 'the closest meaning comes first');
select results_eq(format('select pg_temp.search(%L, 9, %L)', :'bot_b', 'refund'), $$ values ('Refund in 7 days'), ('Sunday no') $$, 'and a word that matches lifts its piece');
select is((select count(*)::int from public.match_chunks(:'bot_b', pg_temp.numbers(1)::text::extensions.halfvec(1024), '', 1)), 1, 'no words and a smaller number of results are fine');
select is((select count(*)::int from public.match_chunks(:'bot_a', pg_temp.numbers(5)::text::extensions.halfvec(1024), '', 5, 1)), 1, 'B''s closer piece doesn''t push A''s out');
select is_empty(format('select pg_temp.search(%L, 1, %L)', gen_random_uuid(), 'sunday'), 'a bot that doesn''t exist finds nothing');

-- What a browser can reach
select from public.create_job(:'a', :'bot_a', 'learn_site');
select from public.create_job(:'b', :'bot_b', 'learn_site');
select is(pg_temp.run(:A, 'select * from public.sources'), '3 rows', 'Store A reads its own answers and PDF');
select is(pg_temp.run(:A, 'select * from public.jobs'), '1 rows', 'and its own run');
select is(pg_temp.run(:A, format('select * from public.sources where account_id = %L or bot_id = %L or id = %L', :'b', :'bot_b', :'faq_b')), '0 rows', 'but not Store B''s sources');
select is(pg_temp.run(:A, format('select * from public.jobs where account_id = %L or bot_id = %L', :'b', :'bot_b')), '0 rows', 'or Store B''s runs');
select is(pg_temp.run(null, 'select * from public.sources'), 'refused', 'signed-out visitors can''t read sources');
select is(pg_temp.run(null, 'select * from public.jobs'), 'refused', 'or runs');
select is(pg_temp.run(:A, 'select id from public.chunks'), 'refused', 'nobody reads the pieces from a browser');
select is(pg_temp.run(null, 'select id from public.chunks'), 'refused', 'signed out neither');
select is(pg_temp.run(:A, 'select * from public.removed_files'), 'refused', 'or the names of removed files');
select is(pg_temp.run(:A, $$update public.accounts set pdf_uses = '{}'$$), 'refused', 'or starts their day''s count of PDFs again');
select is(pg_temp.run(:A, $$update public.accounts set answer_uses = '{}'$$), 'refused', 'or of answers');
select ok(not has_sequence_privilege('anon', 'public.chunks_id_seq', 'usage, select, update') and not has_sequence_privilege('authenticated', 'public.chunks_id_seq', 'usage, select, update'), 'or touches their numbering');
select is(pg_temp.run(:A, format($$insert into public.sources (account_id, bot_id, type) values (%L, %L, 'faq')$$, :'a', :'bot_a')), 'refused', 'an owner can''t add a source past the limits');
select is(pg_temp.run(:A, $$update public.sources set status = 'learned'$$), 'refused', 'or change one');
select is(pg_temp.run(:A, 'delete from public.sources'), 'refused', 'or delete one');
select is(pg_temp.run(:A, $$update public.jobs set status = 'done'$$), 'refused', 'or change a run');
select is(pg_temp.run(:A, format('select pg_temp.search(%L, 1, %L)', :'bot_b', 'sunday')), 'refused', 'or search a bot from the browser');
select is(pg_temp.run(:A, format('select public.delete_source(%L, %L)', :'b', :'faq_b')), 'refused', 'or remove another business''s answer');

-- Leaving
update public.accounts set deleted_at = now() where id = :'a';
select is(pg_temp.run(:A, 'select * from public.sources'), '0 rows', 'a deleted account reads no sources');
delete from auth.users where id = :B;
select is((select count(*)::int from public.chunks where account_id = :'b'), 0, 'deleting the sign-in user deletes everything the bot knew');

select * from finish();
rollback;
