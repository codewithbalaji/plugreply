#!/bin/sh
# Usage: check-live.sh <version> <dashboard address> <chat address>...
# Waits up to 3 minutes for all of them to answer with this version. A new address needs a while the first time.
version=$1 dashboard=$2
shift 2

try=0
while [ "$try" -lt 36 ]; do
  page=$(curl -fsS -m 10 "$dashboard/")
  case "$page" in *"content=\"$version\""*) all=yes ;; *) all=no ;; esac
  echo "$dashboard: $all"
  for chat in "$@"; do
    health=$(curl -fsS -m 10 "$chat/api/v1/health")
    case "$health" in *"\"ok\":true"*"\"version\":\"$version\""*) ok=yes ;; *) ok=no all=no ;; esac
    echo "$chat: $ok"
  done
  [ "$all" = yes ] && exit 0
  try=$((try + 1))
  sleep "${WAIT:-5}"
done
echo "Version $version is not live."
exit 1
