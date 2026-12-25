#!/bin/sh
# Usage: in-postgres.sh <folder> <command>...
# Runs a command in a small throwaway machine (Docker) that has Postgres's own tools, age, and our scripts under
# /scripts. It sees the folder as /work and starts there. Everything it writes elsewhere is gone afterwards.
# The database is the one that PGHOST, PGUSER, PGPASSWORD... name here. Its version must be ours or newer.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
folder=$(cd "$1" && pwd)
shift
exec docker run --rm -i --network host \
  -e PGHOST -e PGPORT -e PGUSER -e PGPASSWORD -e PGDATABASE -e PGSSLMODE -e RECIPIENT -e FILES \
  -v "$here:/scripts:ro" -v "$folder:/work" -w /work \
  postgres:17-alpine@sha256:84962f84a57fd2e6333de040999ad81cb6497e10bbf428579955fec06c5db325 \
  sh -c 'apk add --no-cache age > /dev/null && exec "$@"' sh "$@"
