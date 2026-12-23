#!/usr/bin/env bash
# restore-drill.sh — the app's database dumped, restored beside itself and
# compared, every night on the test stack (workplan 0134 T5, *A drill in the
# managed gate*).
#
# WHY IT EXISTS. The copy live takes right before each update
# (copy-before-update.sh) is the one way back from an update that goes wrong,
# and no gate had ever restored one of the app's database. The copy is read
# back by its list of entries, the gate's other drill is the identity
# provider's (dump-idp.sh --drill), and the migration chains are proved from an
# empty database and from the releases before. A dump whose list reads back can
# still fail to restore, over an owner, a grant, an extension or a row, and the
# day that shows is the day it is needed.
#
# WHAT IT DOES, after the smoke has used the database:
#
#   1. `pg_dump --format=custom`, the command the copy before an update runs,
#      and the number of rows of every table IN THE SAME SNAPSHOT. The stack
#      goes on working meanwhile: a count taken a moment later would differ
#      through no fault of the dump.
#   2. `pg_restore --list`, as the copy is read back.
#   3. Restored into a second database on the same server, with its owners and
#      grants, stopping at the first error.
#   4. Both migration chains, run on it from the stack's own API image. The
#      right answer is that there is nothing to do.
#   5. Compared: the same tables, and in each as many rows.
#   6. The second database dropped and the dump removed, whatever happened.
#
# WHAT IT NEVER TOUCHES. The database in use is only read. The second one has a
# name of its own that is no stack's, and a stack whose database is called that
# is refused. `pg_restore --create`, which the way back uses, takes the
# database's name from the dump and would replace the one in use, so it is
# never used here. That leaves one step of the way back undrilled: the drop,
# and the new database under the old name, with the stack stopped
# (docs/operator-runbook.md, *Rolling back from it*, step 5).
#
# THE GATE'S LOG IS PUBLIC. It says how many tables were compared, and names
# one that differs with the difference: never how many rows the stack holds.
#
# ON LIVE IT IS REFUSED, as the other drill is: the dump and the second
# database would be copies outside the copy before an update (workplan 0139,
# rec-drill (a)).
#
# Usage:  ./deploy/compose/restore-drill.sh
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=deploy/compose/env-read.sh
. "${SCRIPT_DIR}/env-read.sh"
# Live's marker, named once.
# shellcheck source=deploy/compose/stack-kind.sh
. "${SCRIPT_DIR}/stack-kind.sh"
ENV_FILE="${SCRIPT_DIR}/.env"

# The second database. Not made from the first one's name, so that no slip of
# the one is the other.
DRILL_DB=ownpace_restore_drill

say() { echo "restore-drill: $*"; }
fail() {
  echo "restore-drill: $*" >&2
  exit 1
}

if [ "$#" -gt 0 ]; then
  echo "Usage: ./deploy/compose/restore-drill.sh   (no arguments; the test stack only)" >&2
  exit 2
fi
if stack_may_be_live "$ENV_FILE"; then
  fail "refused: this drill runs on the test stack only, in the nightly gate. On live its dump and its second database would be copies outside the copy before an update (workplan 0139, rec-drill (a)). Nothing was dumped."
fi

# The stack comes from this checkout, never from the shell: see env-read.sh.
COMPOSE_PROJECT="$(compose_project "${SCRIPT_DIR}")" || exit 1
DB_CONTAINER="${COMPOSE_PROJECT}-db"
API_CONTAINER="${COMPOSE_PROJECT}-api"
DB_NAME="$(env_value "$ENV_FILE" POSTGRES_DB)"
DB_NAME="${DB_NAME:-openmigrate}"
case "$DB_NAME" in
  *[!A-Za-z0-9_]*) fail "POSTGRES_DB in ${ENV_FILE} is not a plain database name. Its value is not printed." ;;
  "$DRILL_DB") fail "refused: this stack's own database is called ${DRILL_DB}, the name this drill makes and drops. Nothing was dumped." ;;
esac

umask 077
WORK="$(mktemp -d "${TMPDIR:-/tmp}/restore-drill.XXXXXX")"
MADE=''

# As the server's own user, over its socket. The database's name is an
# argument, never part of the command.
drop_the_second() {
  docker exec "$DB_CONTAINER" sh -c 'psql -X -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d postgres -c "SET client_min_messages = warning" -c "DROP DATABASE IF EXISTS \"$1\" WITH (FORCE)"' sh "$DRILL_DB"
}
on_exit() {
  local rc=$?
  trap - EXIT
  if [ -n "$MADE" ] && ! drop_the_second; then
    echo "restore-drill: ${DRILL_DB} could not be dropped (above), and it holds a copy of this stack's data. The next drill drops it first; by hand: docker exec ${DB_CONTAINER} sh -c 'psql -U \"\$POSTGRES_USER\" -d postgres -c \"DROP DATABASE IF EXISTS ${DRILL_DB} WITH (FORCE)\"'" >&2
    [ "$rc" -ne 0 ] || rc=1
  fi
  rm -rf -- "$WORK"
  exit "$rc"
}
trap on_exit EXIT

# Every table of every schema but the server's own, one a line with its rows.
# A partitioned table's rows are its partitions', which are tables here.
ROWS_SQL="SELECT 'rows ' || n.nspname || '.' || c.relname || ' ' || (xpath('/row/n/text()', query_to_xml(format('SELECT count(*) AS n FROM ONLY %I.%I', n.nspname, c.relname), false, true, '')))[1]::text FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE c.relkind = 'r' AND c.relpersistence <> 't' AND n.nspname NOT IN ('pg_catalog', 'information_schema')"

# 1. THE DUMP, AND THE ROWS IT WAS TAKEN FROM. One transaction of its own holds
# the snapshot while pg_dump, handed that snapshot, writes the dump to standard
# output; the rows, counted in it too, go to standard error.
say "dumping '${DB_NAME}' from ${DB_CONTAINER}, with the rows of every table in the same snapshot"
if ! docker exec -i "$DB_CONTAINER" sh -c 'DRILL_OF="$1" psql -X -q -At -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$1"' sh "$DB_NAME" >"$WORK/app.dump" 2>"$WORK/said" <<SQL
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT pg_export_snapshot() AS snapshot \gset
\setenv SNAPSHOT :snapshot
\! pg_dump -U "\$POSTGRES_USER" -d "\$DRILL_OF" --format=custom --snapshot="\$SNAPSHOT" && echo dumped >&2
\o |cat >&2
${ROWS_SQL};
\o
COMMIT;
SQL
then
  grep -v '^rows ' "$WORK/said" >&2 || true
  fail "'${DB_NAME}' could not be read in ${DB_CONTAINER} (above); is the stack's database running?"
fi
if ! grep -qx dumped "$WORK/said" || [ ! -s "$WORK/app.dump" ]; then
  grep -v '^rows ' "$WORK/said" >&2 || true
  fail "pg_dump of '${DB_NAME}' failed (above), or wrote nothing."
fi
grep '^rows ' "$WORK/said" | LC_ALL=C sort >"$WORK/dumped" || true
# A drill of an empty database would pass and prove nothing.
for table in tenant mailbox_mapping item run; do
  grep -qE "^rows public\.${table} [1-9]" "$WORK/dumped" ||
    fail "'${DB_NAME}' has no row in public.${table}, so it is not the database the smoke has used, and this drill would prove nothing."
done

# 2. READ BACK by the server's own pg_restore, as the copy is.
listing="$(docker exec -i "$DB_CONTAINER" pg_restore --list <"$WORK/app.dump")" ||
  fail "the dump does not read back (pg_restore --list failed). It is NOT a way back."
entries="$(sed -n '/^;[[:space:]]*TOC Entries:/{s/^;[[:space:]]*TOC Entries:[[:space:]]*\([0-9]*\).*/\1/p;q;}' <<<"$listing")"
if [ -z "$entries" ] || [ "$entries" -eq 0 ]; then
  fail "the dump reads back with no entries. It is NOT a way back."
fi

# 3. RESTORED BESIDE IT. An earlier drill's leftover goes first.
say "restoring it into ${DRILL_DB} on the same server; '${DB_NAME}' is only read"
MADE=1
drop_the_second || fail "an earlier ${DRILL_DB} could not be dropped (above); nothing was restored."
docker exec "$DB_CONTAINER" sh -c 'psql -X -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d postgres -c "CREATE DATABASE \"$1\" TEMPLATE template0"' sh "$DRILL_DB" ||
  fail "could not make ${DRILL_DB} (above); nothing was restored."
docker exec -i "$DB_CONTAINER" sh -c 'pg_restore -U "$POSTGRES_USER" -d "$1" --exit-on-error' sh "$DRILL_DB" <"$WORK/app.dump" ||
  fail "the dump would not restore (above). It is NOT a way back."

# 4. BOTH MIGRATION CHAINS, as the API runs them when it starts: from its own
# image, as the owner, straight to Postgres. Only the database's name is
# another. The URL stays inside the container.
if ! chains="$(
  docker exec -w /app/apps/api "$API_CONTAINER" /nodejs/bin/node --input-type=module -e '
    const { migrationConnectionString, runMigrations } = await import("@openmig/ledger");
    const { runManagedMigrations } = await import("@openmig/managed");
    const url = new URL(migrationConnectionString(process.env));
    url.pathname = `/${process.argv[1]}`;
    const applied = [];
    for (const run of [runMigrations, runManagedMigrations]) {
      applied.push(...(await run({ connectionString: url.href, logger: () => {} })).applied);
    }
    console.log(`applied: ${applied.join(" ") || "nothing"}`);
  ' "$DRILL_DB" 2>"$WORK/chains"
)"; then
  tail -n 5 "$WORK/chains" >&2
  fail "the migration chains do not run on the restored database (above): the release that is running would not start on it."
fi
if [ "$chains" != "applied: nothing" ]; then
  fail "the migration chains found something to do on the restored database (${chains}), and the stack that was dumped had applied them all. The dump lost part of the schema's own record."
fi

# 5. COMPARED, table by table.
docker exec "$DB_CONTAINER" sh -c 'psql -X -q -At -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$1" -c "$2"' sh "$DRILL_DB" "$ROWS_SQL" >"$WORK/unsorted" ||
  fail "the rows of ${DRILL_DB} could not be counted (above)."
LC_ALL=C sort "$WORK/unsorted" >"$WORK/restored"
if ! cmp -s "$WORK/dumped" "$WORK/restored"; then
  awk 'NR == FNR { had[$2] = $3; next } { got[$2] = $3 }
       END {
         for (t in had) if (!(t in got)) print "  " t ": not in the restore"
         for (t in got) if (!(t in had)) print "  " t ": only in the restore"
         for (t in had) if ((t in got) && had[t] != got[t]) print "  " t ": " (got[t] > had[t] ? got[t] - had[t] " row(s) more" : had[t] - got[t] " row(s) fewer")
       }' "$WORK/dumped" "$WORK/restored" | LC_ALL=C sort >&2
  fail "the restore is not what was dumped (above). It is NOT a way back."
fi
say "round trip proved in ${SECONDS}s: ${entries} entries dumped, read back and restored; $(wc -l <"$WORK/dumped" | tr -d ' ') tables, each with as many rows as when it was dumped; both migration chains had nothing to do"
drop_the_second || fail "the round trip held, and the second database is still there."
MADE=''
rm -rf -- "$WORK"
say "${DRILL_DB} and the dump are removed"
