#!/bin/sh
# Usage: RECIPIENT=age1... backup.sh <file>
# Writes one locked backup of the database that PGHOST, PGUSER, PGPASSWORD... name. Only the locked file ever leaves
# this script: the plain one lies in a folder that is deleted at the end, whatever happens.
#
# Inside: data.dump  every table in public, who can sign in (auth.users, auth.identities), and the list of files in
#                    Supabase's Storage. Not the files themselves, and not who is signed in now.
#         schema.sql the tables and functions, to look something up. A restore takes them from our migrations: a
#                    dump leaves out extensions and our trigger on auth.users.
#         counts.tsv what must be there afterwards
set -eu
umask 077
out=$1
case "${RECIPIENT:-}" in
  age1*) ;;
  *) echo "RECIPIENT must be the public key, which starts with age1."; exit 1 ;;
esac
here=$(cd "$(dirname "$0")" && pwd)
PLAIN=$(mktemp -d)
export PLAIN
trap 'rm -rf "$PLAIN"' EXIT
trap 'exit 1' HUP INT TERM

# One snapshot for the counts and the dump, so a chat that comes in meanwhile is in both or in none.
psql -X -q -At -F "$(printf '\t')" -v ON_ERROR_STOP=1 > "$PLAIN/counts.tsv" <<SQL
begin isolation level repeatable read read only;
select pg_export_snapshot() as snapshot \gset
\setenv SNAPSHOT :snapshot
\! pg_dump --snapshot="\$SNAPSHOT" --data-only -Fc -f "\$PLAIN/data.dump" -t 'public.*' -t auth.users -t auth.identities -t storage.buckets -t storage.objects
\if :SHELL_ERROR
  select 'the dump failed'::int;
\endif
\i $here/counts.sql
commit;
SQL
pg_dump --schema-only -f "$PLAIN/schema.sql" -n public

# A dump without the most important tables would be found out only on the day we need it.
pg_restore -l "$PLAIN/data.dump" > "$PLAIN/list"
ours="public.accounts public.bots"
if ! grep -q "^migration \|^public\." "$PLAIN/counts.tsv"; then
  ours= # before the first deploy there is nothing of ours yet
  echo "This database has none of our tables yet."
fi
for name in auth.users auth.identities storage.objects $ours; do
  table=$(echo "$name" | tr . ' ')
  grep -q "TABLE DATA $table " "$PLAIN/list" || { echo "Not in the dump: $name"; exit 1; }
done
sh "$here/check-dump.sh" "$PLAIN"

tar -C "$PLAIN" -cf "$PLAIN/all.tar" data.dump schema.sql counts.tsv
age -r "$RECIPIENT" -o "$out" "$PLAIN/all.tar"
chmod 644 "$out" # root made it in a container, and the next step of the workflow is somebody else
[ "$(head -c 21 "$out")" = "age-encryption.org/v1" ] || { rm -f "$out"; echo "The backup isn't locked."; exit 1; }
echo "Backup made: $(wc -c < "$out") bytes, locked."
