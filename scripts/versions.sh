#!/bin/sh
# Usage: versions.sh save <env> <file>   writes down which version of each Worker is live
#        versions.sh back <env> <file>   puts those versions back
# deploy-prod.yml uses both, deploy-dev.yml only save: it stops when a Worker isn't there. The settings of the Worker's version come back with it. The database, the queues, the
# timer and the addresses stay as they are.
set -eu
what=$1 env=$2 file=$3

case "$what" in
  save)
    : > "$file"
    for name in learn chat-api dashboard; do
      # A Worker gets its secrets before its first deploy, so it is always there. If not, stop before anything changes.
      version=$(pnpm --silent --filter "@bellreply/$name" exec wrangler deployments status --env "$env" --json |
        jq -er '.versions | max_by(.percentage).version_id') || {
        echo "Cloudflare doesn't say which version of $name is live. Does it have the name from wrangler.jsonc, and its secrets?"
        exit 1
      }
      echo "$name $version" >> "$file"
    done
    cat "$file"
    ;;
  back)
    failed=
    # In the other order than a deploy. One that fails doesn't stop the others.
    for name in dashboard chat-api learn; do
      version=$(sed -n "s/^$name //p" "$file")
      echo "$name goes back to ${version:-?}"
      [ -n "$version" ] && pnpm --silent --filter "@bellreply/$name" exec wrangler rollback "$version" --env "$env" \
        --yes --message "The check after the deploy failed" || failed="$failed $name"
    done
    [ -z "$failed" ] || { echo "Still on the new version, put it back by hand:$failed"; exit 1; }
    ;;
  *) echo "save or back?"; exit 1 ;;
esac
