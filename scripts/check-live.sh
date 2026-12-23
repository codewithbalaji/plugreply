#!/bin/sh
# Usage: check-live.sh <version> <dashboard address> <chat address>...
# Waits for all of them to answer with this version, at most 10 minutes: Cloudflare makes a certificate for a
# new address, and that can take a while the first time. deploy-dev.yml stops this step a little later.
version=$1 dashboard=$2
shift 2

end=$(($(date +%s) + ${LIMIT:-600}))
while [ "$(date +%s)" -lt "$end" ]; do
  page=$(curl -fsS -m 10 "$dashboard/")
  case "$page" in *"content=\"$version\""*) all=yes ;; *) all=no ;; esac
  echo "$dashboard: $all"
  for chat in "$@"; do
    health=$(curl -fsS -m 10 "$chat/api/v1/health")
    case "$health" in *"\"ok\":true"*"\"version\":\"$version\""*) ok=yes ;; *) ok=no all=no ;; esac
    echo "$chat: $ok"
  done
  [ "$all" = yes ] && exit 0
  sleep "${WAIT:-5}"
done
echo "Version $version is not live."
exit 1
