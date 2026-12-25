#!/bin/sh
# Backs up the database that PGHOST, PGUSER, PGPASSWORD... name, brings the backup back into an empty one, and
# compares. The empty one is our local Supabase, which must run (pnpm db:start) and is WIPED for it.
#
# The key pair is made for this run and dies with it: the key that opens the real backups is only with Balaji, so
# it can't be used on GitHub. That his key opens a real backup is checked on his computer (docs/07).
set -eu
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
in_postgres() { sh "$here/in-postgres.sh" "$work" "$@"; }
# The files belong to the container's root, so it also has to delete them.
trap 'in_postgres sh -c "rm -rf /work/*"; rmdir "$work"' EXIT

in_postgres age-keygen -o key 2> /dev/null
RECIPIENT=$(in_postgres age-keygen -y key)
export RECIPIENT
in_postgres sh /scripts/backup.sh backup.age
in_postgres sh /scripts/open-backup.sh backup.age key open

newest=$(in_postgres sed -n 's/^migration \([0-9]*\).*/\1/p' open/counts.tsv | tail -1)
echo "An empty database with the migrations up to $newest:"
# Without the address of the database that we backed up: what wipes one must not even know the other.
(cd "$here/.." && env -u PGHOST -u PGPORT -u PGUSER -u PGPASSWORD -u PGDATABASE -u PGSSLMODE \
  pnpm exec supabase db reset --no-seed --version "$newest")

export PGHOST=127.0.0.1 PGPORT=54622 PGUSER=postgres PGPASSWORD=postgres PGDATABASE=postgres PGSSLMODE=disable
FILES=yes in_postgres sh /scripts/restore.sh open
