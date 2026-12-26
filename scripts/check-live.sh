#!/bin/sh
# Usage: check-live.sh <version> "<dashboard address>..." "<chat address>..."
# Waits for all of them to answer with this version, at most 10 minutes: Cloudflare makes a certificate for a
# new address, and that can take a while the first time. An address of the dashboard may lead to the main one: then
# the version there counts. The chat never leads anywhere, because websites load it from the address in their line.
# The workflows stop this step a little later.
version=$1 dashboards=$2 chats=$3
if [ -z "$version" ] || [ -z "$dashboards" ] || [ -z "$chats" ]; then
  echo "Nothing to check: a version or an address is missing."
  exit 1
fi

end=$(($(date +%s) + ${LIMIT:-600}))
while [ "$(date +%s)" -lt "$end" ]; do
  all=yes
  for dashboard in $dashboards; do
    page=$(curl -fsSL --max-redirs 3 -m 10 "$dashboard/")
    case "$page" in *"content=\"$version\""*) ok=yes ;; *) ok=no all=no ;; esac
    echo "$dashboard: $ok"
  done
  for chat in $chats; do
    health=$(curl -fsS -m 10 "$chat/api/v1/health")
    case "$health" in *"\"ok\":true"*"\"version\":\"$version\""*) ok=yes ;; *) ok=no all=no ;; esac
    echo "$chat: $ok"
  done
  [ "$all" = yes ] && exit 0
  sleep "${WAIT:-5}"
done
echo "Version $version is not live."
exit 1
