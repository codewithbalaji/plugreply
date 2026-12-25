#!/bin/sh
# Usage: restore.sh <folder made by open-backup.sh>
# Puts a backup into the EMPTY database that PGHOST, PGUSER, PGPASSWORD... name, then counts everything again.
# The database must have the same migrations as the backup, and nobody's data. All or nothing: when a step fails,
# it stays as it was. No row is ever printed, because a backup holds real names and numbers.
#
# FILES=yes also brings back the list of files in Storage. Only when the files themselves are still there: with a
# new Supabase project they aren't, and the list would name files that nobody can open.
set -eu
folder=$1
here=$(cd "$(dirname "$0")" && pwd)
now=$(mktemp)
trap 'rm -f "$now"' EXIT
tab=$(printf '\t')
sql() { psql -X -q -At -F "$tab" -v ON_ERROR_STOP=1 -v VERBOSITY=sqlstate -v SHOW_CONTEXT=never "$@"; }

only() { grep "^$1" "$2" || true; }
sql -f "$here/counts.sql" > "$now"
if [ "$(only 'migration ' "$folder/counts.tsv")" != "$(only 'migration ' "$now")" ]; then
  echo "This database has other migrations. The backup's newest one is" \
    "$(only 'migration ' "$folder/counts.tsv" | tail -1 | cut -f1 | cut -d' ' -f2)."
  exit 1
fi
people=$(sql -c "select (select count(*) from auth.users) + (select count(*) from public.accounts)")
if [ "$people" != 0 ]; then
  echo "This database isn't empty: $people people or accounts are in it. Nothing was changed."
  exit 1
fi

if [ "${FILES:-}" = yes ]; then
  skip='^$'
else
  skip=' TABLE DATA storage '
fi
pg_restore -l "$folder/data.dump" | grep -v "$skip" > "$folder/list"
{
  # Our migrations put the plans in. Triggers stay asleep, or each new sign-in user would get a second account.
  cat <<'SQL'
begin;
set local session_replication_role = replica;
select 'truncate ' || string_agg(format('%I.%I', schemaname, tablename), ', ') from pg_tables where schemaname = 'public' \gexec
SQL
  # A new project has our two buckets already, made by hand (docs/production-setup.md) or by the local settings.
  [ "${FILES:-}" != yes ] || echo "delete from storage.objects; delete from storage.buckets;"
  pg_restore --data-only -L "$folder/list" -f - "$folder/data.dump" && echo "commit;"
} | sql > /dev/null

sql -f "$here/counts.sql" > "$now"
if [ "${FILES:-}" = yes ]; then
  cp "$folder/counts.tsv" "$folder/wanted.tsv"
else
  grep -v '^storage\.' "$folder/counts.tsv" > "$folder/wanted.tsv"
  grep -v '^storage\.' "$now" > "$now.rest" && mv "$now.rest" "$now"
fi
if ! diff -u "$folder/wanted.tsv" "$now"; then
  echo "The counts differ. (-: in the backup, +: in the database now)"
  exit 1
fi
echo "Restored. All $(grep -c . "$now") counts are the same."

# Does the search that answers visitors find a learned piece again?
if [ "$(sql -c "select count(*) from public.chunks")" = 0 ]; then
  echo "No bot has learned anything in this backup, so the search wasn't tried."
elif [ "$(sql -c "select bool_or(found.chunk_id = c.id)
  from (select id, bot_id, embedding, content from public.chunks order by id limit 1) c,
  lateral public.match_chunks(c.bot_id, c.embedding, left(c.content, 100)) found")" = t ]; then
  echo "The bots' search works on it."
else
  echo "The bots' search doesn't find a piece that is there."
  exit 1
fi
