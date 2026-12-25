#!/bin/sh
# Usage: check-dump.sh <folder with data.dump and counts.tsv>
# Counts the rows of each table inside the dump, and compares them with what the database had at that moment.
# backup.sh asks before it locks, so a dump that isn't complete is a red run that night, not a surprise later.
set -eu
folder=$1
pg_restore --data-only -f - "$folder/data.dump" | awk '
  !table && /^COPY / { table = $2; gsub(/"/, "", table); rows = 0; next }
  table && $0 == "\\." { print table "\t" rows; table = ""; next }
  table { rows++ }' | LC_ALL=C sort > "$folder/found.tsv"
grep -v "^sequence \|^migration " "$folder/counts.tsv" | LC_ALL=C sort > "$folder/wanted.tsv"
if ! diff -u "$folder/wanted.tsv" "$folder/found.tsv"; then
  echo "This backup isn't complete. (-: there at that moment, +: in the backup)"
  exit 1
fi
