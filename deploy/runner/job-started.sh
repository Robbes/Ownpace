#!/usr/bin/env bash
# job-started.sh — the self-hosted runner takes only the jobs it is for.
#
# WHY (an outside, read-only check of 2026-12-22, question 12; 0006 §AF; the
# owner, 2026-12-22: "A, B: yes."). The self-hosted runner holds the Docker
# socket of the machine live runs on, and the E2E lanes' stored configuration
# beside it. Every job on it runs as the same account. The workflows' own
# guards (`scripts/a-merge-that-ran-beside-the-socket.unit.test.ts`) keep a
# pull request off it, but they are files in the repository: a branch that
# adds a workflow with `runs-on: self-hosted` and `on: push` would run on the
# machine at its push, before any guard of the repository had read it. This
# hook is the runner's own answer, and a branch cannot change it: the runner
# runs it before every job (its `ACTIONS_RUNNER_HOOK_JOB_STARTED`, set in the
# runner's `.env` by `deploy/runner/install-job-hook.sh`), and a job it
# refuses runs no step.
#
# WHAT IT LETS THROUGH: a job named in ALLOWED below, of this repository's
# workflow file named there, for an event named there, on a ref named there.
# Anything else, a job it cannot read the names of included, is refused.
# `scripts/a-runner-that-takes-only-its-jobs.unit.test.ts` holds this list to
# the workflows: every job whose `runs-on` can name the self-hosted runner is
# here, nothing else is, and each event is one its workflow has.
#
# WHAT IT DOES NOT STOP: a dispatch of `e2e.yml` or `e2e-managed.yml` on a
# branch runs that branch's files, the workflow's own steps included, as the
# pull requests' E2E lanes must. A dispatch needs write access to the
# repository, which the owner alone holds. That is the trust this rests on,
# and it is written down in docs/operator-runbook.md ("The runner's own list").
#
# THIS JOB'S LOG IS PUBLIC. What this prints is the workflow file, the event,
# the ref and the job: all of them on the run's own page already. Nothing of
# the machine.
set -uo pipefail

REPOSITORY='robbes/ownpace'

# file | events | refs (main: refs/heads/main only; any: every branch) | jobs
ALLOWED='
e2e.yml|schedule,workflow_dispatch|any|e2e-selfhost
e2e-managed.yml|schedule,workflow_dispatch|any|e2e-managed
e2e-live-target.yml|schedule,workflow_dispatch|main|live-target
ci.yml|push|main|detect-changes,docs-hygiene,fixture-uuid-check,migration-lint,lint,unit-tests,ui-tests,integration-tests
security-scan.yml|push|main|security-scan
'

refuse() {
  printf 'job-started: refused, %s.\n' "$1" >&2
  printf 'job-started: this runner takes only the jobs listed in deploy/runner/job-started.sh (0006 §AF, question 12).\n' >&2
  exit 1
}

lower() { printf '%s' "$1" | tr '[:upper:]' '[:lower:]'; }

repo="${GITHUB_REPOSITORY:-}"
workflow_ref="${GITHUB_WORKFLOW_REF:-}"
event="${GITHUB_EVENT_NAME:-}"
ref="${GITHUB_REF:-}"
job="${GITHUB_JOB:-}"

if [ -z "$repo" ] || [ -z "$workflow_ref" ] || [ -z "$event" ] || [ -z "$ref" ] || [ -z "$job" ]; then
  refuse "a job whose GITHUB_REPOSITORY, GITHUB_WORKFLOW_REF, GITHUB_EVENT_NAME, GITHUB_REF or GITHUB_JOB is not set"
fi

# GITHUB_WORKFLOW_REF: <owner>/<repository>/.github/workflows/<file>@<ref>
case "$workflow_ref" in
  */.github/workflows/*@*) ;;
  *) refuse "a workflow reference that is not of the form <repository>/.github/workflows/<file>@<ref>" ;;
esac
workflow_repo="${workflow_ref%%/.github/workflows/*}"
file_at_ref="${workflow_ref#*/.github/workflows/}"
file="${file_at_ref%%@*}"

[ "$(lower "$repo")" = "$REPOSITORY" ] || refuse "a job of another repository"
[ "$(lower "$workflow_repo")" = "$REPOSITORY" ] || refuse "a workflow of another repository"
case "$file" in
  '' | */* | .* | *[!A-Za-z0-9._-]*) refuse "a workflow file name it cannot read" ;;
esac

while IFS='|' read -r allowed_file events refs jobs; do
  [ -n "$allowed_file" ] || continue
  [ "$allowed_file" = "$file" ] || continue
  case ",${events}," in *",${event},"*) ;; *) refuse "${file} for the event ${event}" ;; esac
  if [ "$refs" = main ] && [ "$ref" != refs/heads/main ]; then
    refuse "${file} on ${ref}: only main"
  fi
  case ",${jobs}," in *",${job},"*) ;; *) refuse "the job ${job} of ${file}" ;; esac
  printf 'job-started: %s, job %s, %s on %s: on the list.\n' "$file" "$job" "$event" "$ref"
  exit 0
done <<<"$ALLOWED"

refuse "${file}, a workflow not on the list"
