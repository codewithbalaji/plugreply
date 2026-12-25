#!/bin/sh
# Usage: check-bundle.sh <folder>...
# Fails when files that browsers can read contain a secret key of Supabase or Dodo, name the role that skips all
# rules, or name a setting that only our server has: then server code got into the browser.
# Whole keys, because libraries contain the bare words sb_secret_ and whsec_.
keys='sb_secret_[A-Za-z0-9_-]{10,}|dodo_(test|live)_[A-Za-z0-9._-]{10,}|whsec_[A-Za-z0-9+/=_-]{20,}'
names='service_role|SUPABASE_SECRET_KEY|DODO_[A-Z]+|BILLING_ACCOUNTS'
found=$(grep -rlE "$keys|$names" "$@")
case $? in
  0) echo "A secret key, a setting of our server or service_role in browser files:"; echo "$found"; exit 1 ;;
  1) echo "No secrets in browser files." ;;
  *) exit 1 ;; # a folder is missing: nothing was checked
esac
