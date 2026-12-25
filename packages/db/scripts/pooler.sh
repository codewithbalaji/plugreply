#!/bin/sh
# Usage: PROJECT=... TOKEN=... pooler.sh
# Prints how to reach a Supabase project's database, as lines for GITHUB_ENV. GitHub's computers have no IPv6, and
# the database's own address has nothing else, so we go through Supabase's pooler. Port 5432 there gives a real
# connection of our own, which a dump needs. The password isn't asked for or printed here.
set -eu
host=$(printf 'Authorization: Bearer %s' "$TOKEN" |
  curl -fsS -m 30 -H @- "https://api.supabase.com/v1/projects/$PROJECT/config/database/pooler" |
  jq -er 'map(select(.database_type == "PRIMARY"))[0].db_host')
case "$host" in
  *[!a-z0-9.-]*) host= ;; # it is read by a shell later
esac
case "$host" in
  *.pooler.supabase.com) ;;
  *) echo "Supabase gave an address that isn't its pooler." >&2; exit 1 ;;
esac
printf 'PGHOST=%s\nPGPORT=5432\nPGUSER=postgres.%s\nPGDATABASE=postgres\nPGSSLMODE=require\n' "$host" "$PROJECT"
