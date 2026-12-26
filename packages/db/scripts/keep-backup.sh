#!/bin/sh
# Usage: keep-backup.sh put <prod or dev> <locked file>    puts it into our private repo, and fetches it once to compare
#        keep-backup.sh tidy <prod or dev>                 deletes that database's backups older than 14 days
# One release for each backup, named by database and UTC time: prod-2026-12-27T0230Z. gh reads GH_TOKEN, which may
# only write to that one repo. Call "tidy" only after a "put" that worked: then a new backup is always there.
set -eu
repo=codewithbalaji/bellreply-backups
form=%Y-%m-%dT%H%MZ
database=$2

case $1 in
  put)
    file=$3
    tag=$database-$(date -u +$form)
    # A release needs a commit to hang on, and a new repo has none. Whether this worked shows at the next command.
    if ! gh api "repos/$repo/contents/README.md" --silent 2> /dev/null; then
      text='Locked backups of BellReply, one release each. How to open one: docs/07-operations.md in the repo bellreply.'
      gh api -X PUT "repos/$repo/contents/README.md" --silent -f message='docs: what lies here' \
        -f content="$(echo "$text" | base64 -w 0)" || true
    fi
    gh release create "$tag" "$file" --repo "$repo" --title "$tag" --notes 'Locked with age.' --latest
    back=$(mktemp -d)
    trap 'rm -rf "$back"' EXIT
    gh release download "$tag" --repo "$repo" --dir "$back"
    cmp "$file" "$back/$(basename "$file")"
    echo "In the private repo: $tag"
    ;;
  tidy)
    # The age comes from the name: GitHub's created_at is the day of the commit, the same for all of them.
    limit=$database-$(date -u -d '14 days ago' +$form)
    tags=$(gh api --paginate "repos/$repo/releases?per_page=100" --jq '.[].tag_name')
    old=$(echo "$tags" | awk -v limit="$limit" -v ours="^$database-20[0-9-]+T[0-9]+Z\$" '$0 ~ ours && $0 < limit')
    for tag in $old; do
      gh release delete "$tag" --repo "$repo" --yes --cleanup-tag
      echo "Deleted, older than 14 days: $tag"
    done
    ;;
  *) echo "put or tidy?"; exit 1 ;;
esac
