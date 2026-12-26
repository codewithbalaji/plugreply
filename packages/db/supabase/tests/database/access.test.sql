-- What browsers may touch. Anything opened by mistake makes these lists differ.
begin;
select plan(5);

select is_empty(
  $$ select relname from pg_class
     where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') and not relrowsecurity $$,
  'every table has row-level security on'
);

select is(
  (select coalesce(string_agg(concat_ws(':', grantee, table_name, privilege_type), ' '
                              order by grantee, table_name, privilege_type), '')
   from information_schema.role_table_grants
   where table_schema = 'public' and grantee in ('PUBLIC', 'anon', 'authenticated')),
  array_to_string(array[
    'anon:plans:SELECT',
    'authenticated:accounts:SELECT',
    'authenticated:bots:SELECT',
    'authenticated:conversations:DELETE',
    'authenticated:conversations:SELECT',
    'authenticated:jobs:SELECT',
    'authenticated:leads:DELETE',
    'authenticated:leads:SELECT',
    'authenticated:messages:SELECT',
    'authenticated:owner_yeses:SELECT',
    'authenticated:plans:SELECT',
    'authenticated:sources:SELECT',
    'authenticated:usage:SELECT',
    'authenticated:welcome_answers:SELECT'
  ], ' '),
  'browsers have only these rights on whole tables'
);

select is(
  (select coalesce(string_agg(concat_ws(':', c.grantee, c.table_name, c.column_name, c.privilege_type), ' '
                              order by c.grantee, c.table_name, c.column_name, c.privilege_type), '')
   from information_schema.role_column_grants c
   where c.table_schema = 'public' and c.grantee in ('PUBLIC', 'anon', 'authenticated')
     and not exists (
       select from information_schema.role_table_grants t
       where t.table_schema = 'public' and t.table_name = c.table_name
         and t.grantee = c.grantee and t.privilege_type = c.privilege_type)),
  array_to_string(array[
    'authenticated:accounts:alert_settings:UPDATE',
    'authenticated:accounts:name:UPDATE',
    'authenticated:bots:account_id:INSERT',
    'authenticated:bots:allowed_domains:INSERT',
    'authenticated:bots:allowed_domains:UPDATE',
    'authenticated:bots:languages:INSERT',
    'authenticated:bots:languages:UPDATE',
    'authenticated:bots:look:INSERT',
    'authenticated:bots:look:UPDATE',
    'authenticated:bots:name:INSERT',
    'authenticated:bots:name:UPDATE',
    'authenticated:bots:rules:INSERT',
    'authenticated:bots:rules:UPDATE',
    'authenticated:bots:store_name:INSERT',
    'authenticated:bots:store_name:UPDATE',
    'authenticated:bots:website_url:INSERT'
  ], ' '),
  'browsers have only these rights on single columns'
);

select is(
  (select coalesce(string_agg(r.rolname || ':' || p.proname, ' ' order by r.rolname, p.proname), '')
   from pg_proc p, pg_roles r
   where p.pronamespace = 'public'::regnamespace and r.rolname in ('anon', 'authenticated')
     and has_function_privilege(r.oid, p.oid, 'execute')),
  array_to_string(array[
    'authenticated:has_password',
    'authenticated:list_chats',
    'authenticated:my_account_id',
    'authenticated:my_plan'
  ], ' '),
  'browsers can call only these functions'
);

create table public.made_by_a_test (id int);
select ok(
  not has_table_privilege('anon', 'public.made_by_a_test', 'select, insert, update, delete')
  and not has_table_privilege('authenticated', 'public.made_by_a_test', 'select, insert, update, delete'),
  'a new table starts closed to browsers'
);

select * from finish();
rollback;
