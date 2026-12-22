#!/bin/sh
# Usage: check-live.sh <dashboard address> <chat address> <version>
# Waits up to a minute for both to answer with this version.
dashboard=$1 chat=$2 version=$3

for _ in 1 2 3 4 5 6 7 8 9 10 11 12; do
  page=$(curl -fsS -m 10 "$dashboard/")
  health=$(curl -fsS -m 10 "$chat/api/v1/health")
  case "$page" in *"Hello PlugReply"*) hello=yes ;; *) hello=no ;; esac
  case "$page" in *"content=\"$version\""*) page_ok=$hello ;; *) page_ok=no ;; esac
  case "$health" in *"\"ok\":true"*"\"version\":\"$version\""*) chat_ok=yes ;; *) chat_ok=no ;; esac
  echo "dashboard: $page_ok, chat: $chat_ok"
  [ "$page_ok$chat_ok" = yesyes ] && exit 0
  sleep "${WAIT:-5}"
done
echo "Version $version is not live."
exit 1
