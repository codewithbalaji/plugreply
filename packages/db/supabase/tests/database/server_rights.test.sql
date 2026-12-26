-- Hard rule 2: our server works only through functions, so it must be allowed to call them.
-- On a computer Supabase gives this right to everything new by itself, so this can't show that a migration forgot it.
begin;
select plan(2);

select is((select string_agg(p.proname, ' ' order by p.proname) from pg_proc p
    where p.pronamespace = 'public'::regnamespace and not has_function_privilege('service_role', p.oid, 'execute')),
  'beta_chats let_in waiting_list', 'our server may call every function but those that only we use, by hand');
select ok(exists(select from pg_default_acl d, aclexplode(d.defaclacl) a
    where d.defaclnamespace = 'public'::regnamespace and d.defaclobjtype = 'f' and d.defaclrole = 'postgres'::regrole
      and a.grantee = 'service_role'::regrole and a.privilege_type = 'EXECUTE'),
  'and every function that comes later');

select * from finish();
rollback;
