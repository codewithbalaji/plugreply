#!/bin/sh
# Usage: open-backup.sh <backup.age> <key file> <new folder>
# Unlocks a backup and looks if everything is inside (check-dump.sh). It needs no database. The folder then
# holds real data: delete it when you're done.
set -eu
umask 077
folder=$3
mkdir "$folder"
age -d -i "$2" "$1" | tar -C "$folder" -xf - data.dump schema.sql counts.tsv

sh "$(dirname "$0")/check-dump.sh" "$folder"
echo "The backup opens, and all $(grep -c . "$folder/wanted.tsv") tables are complete."
