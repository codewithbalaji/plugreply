#!/bin/sh
# Fails when schemas/ and migrations/ describe different databases.
set -e
supabase db schema declarative sync --no-apply -f schema_check
new=$(find supabase/migrations -name '*_schema_check.sql')
if [ -n "$new" ]; then
  cat "$new"
  rm "$new"
  echo "schemas/ and migrations/ don't match. Run: pnpm db:new <name>"
  exit 1
fi
