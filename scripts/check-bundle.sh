#!/bin/sh
# Usage: check-bundle.sh <folder>...
# Fails when files that browsers can read contain a Supabase secret key, name the role that skips all rules, or
# name the setting with the key: then server code got into the browser.
# A whole key, because Supabase's own library contains the bare word sb_secret_.
found=$(grep -rlE 'sb_secret_[A-Za-z0-9_-]{10,}|service_role|SUPABASE_SECRET_KEY' "$@")
case $? in
  0) echo "Secret key, its name or service_role in browser files:"; echo "$found"; exit 1 ;;
  1) echo "No secrets in browser files." ;;
  *) exit 1 ;; # a folder is missing: nothing was checked
esac
