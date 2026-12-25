#!/bin/sh
# Usage: open-backup.sh <backup.age> <key file> <new folder>
# Unlocks a backup and looks if everything is inside: it counts the rows of each table and compares them with the
# list from the night. It needs no database. The folder then holds real data: delete it when you're done.
set -eu
umask 077
folder=$3
mkdir "$folder"
age -d -i "$2" "$1" | tar -C "$folder" -xf - data.dump schema.sql counts.tsv

pg_restore --data-only -f - "$folder/data.dump" | awk '
  !table && /^COPY / { table = $2; gsub(/"/, "", table); rows = 0; next }
  table && $0 == "\\." { print table "\t" rows; table = ""; next }
  table { rows++ }' | LC_ALL=C sort > "$folder/found.tsv"
grep -v "^sequence \|^migration " "$folder/counts.tsv" | LC_ALL=C sort > "$folder/wanted.tsv"
if ! diff -u "$folder/wanted.tsv" "$folder/found.tsv"; then
  echo "This backup isn't complete. (-: there that night, +: in the backup)"
  exit 1
fi
echo "The backup opens, and all $(grep -c . "$folder/wanted.tsv") tables are complete."
