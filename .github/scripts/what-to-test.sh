#!/bin/sh
# Prints what CI has to test: db=true|false, app=true|false, and tree=<git's id of exactly these files>.
# ci.yml runs it with GH_TOKEN, and with BASE (the commit to compare with) in a pull request.
#
# On main two questions decide, both answered by GitHub's own records. When an answer is missing, everything runs.
# 1. What changed since the last commit that went to dev with green tests? Not since the last push: that one may have
#    failed, and then its changes would go out with the next push without a test.
# 2. Did a green pull request run already test exactly these files? The tree's id is made from the content of every
#    file, also of ci.yml, so another id means other files. Only runs from this repo count, never from a fork.
set -eu
tree=$(git rev-parse 'HEAD^{tree}')
base=${BASE:-}
passed=

if [ "$GITHUB_EVENT_NAME" = push ]; then
  api="repos/$GITHUB_REPOSITORY/actions/workflows"
  base=$(gh api "$api/deploy-dev.yml/runs?branch=main&event=push&status=success&per_page=1" \
    --jq '.workflow_runs[].head_sha') || base=
  runs=$(gh api "$api/ci.yml/runs?event=pull_request&status=success&per_page=20" \
    --jq ".workflow_runs[] | select(.head_repository.full_name == \"$GITHUB_REPOSITORY\") | .id") || runs=
  for run in $runs; do
    # The last step of a job with tests has the tree's id in its name, and runs only when all before it passed.
    passed=$(gh api "repos/$GITHUB_REPOSITORY/actions/runs/$run/jobs" --jq ".jobs[] | select(.conclusion == \"success\")
      | select(any(.steps[]; .name == \"Passed with files $tree\" and .conclusion == \"success\")) | .name") || passed=
    if [ -n "$passed" ]; then
      echo "Run $run already passed with exactly these files:" $passed >&2
      break
    fi
  done
fi

# needed <job> <path>...
needed() {
  job=$1
  shift
  # When the base commit can't be compared, git fails, and the tests run to be safe.
  if git diff --quiet "$base" HEAD -- "$@"; then
    echo false
  elif echo "$passed" | grep -qx "$job"; then
    echo false
  else
    echo true
  fi
}

db=$(needed database packages/db)
app=$(needed browser apps packages workers evals/store e2e pnpm-lock.yaml .github)
echo "Compared with ${base:-nothing}. Database tests: $db. Browser tests: $app." >&2
echo "db=$db"
echo "app=$app"
echo "tree=$tree"
