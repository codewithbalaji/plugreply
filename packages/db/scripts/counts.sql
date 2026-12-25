-- What a backup must hold: the rows of each table, the last number of each sequence, and the migrations. backup.sh
-- counts inside the dump's own snapshot, restore.sh counts again. \gexec runs the lines that the query before it made.
-- Sorted by names as Postgres has them, not as text: that order is the same on every server, and restore.sh compares
-- line by line.
select format('select %L, count(*) from %I.%I', n.nspname || '.' || c.relname, n.nspname, c.relname)
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relkind = 'r' and (n.nspname = 'public' or n.nspname || '.' || c.relname
  in ('auth.users', 'auth.identities', 'storage.buckets', 'storage.objects'))
order by n.nspname, c.relname
\gexec
select 'sequence ' || schemaname || '.' || sequencename, coalesce(last_value, 0)
from pg_sequences where schemaname = 'public' order by sequencename;
-- A project before its first deploy has no such table.
select 'select ''migration '' || version, 1 from supabase_migrations.schema_migrations order by 1'
where to_regclass('supabase_migrations.schema_migrations') is not null
\gexec
