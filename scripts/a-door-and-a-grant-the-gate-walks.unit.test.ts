// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A DOOR AND A GRANT THE GATE WALKS (workplan 0179 T2, T3 and T4; the
 * maintainer's D1 (a) of 2026-11-27: new sections of the managed smoke).
 *
 * Three sections of `deploy/compose/smoke-managed.sh`:
 *
 *  - *a recommendation's code, at its own door* (T2): the demo owner makes a
 *    recommendation, the door checks its code and refuses one nobody made,
 *    lets an address in with it (the request granted, an organisation with an
 *    owner's invitation, the gift spent, together), and refuses the spent code;
 *  - *a person's one link, from their first grant to a password that stopped
 *    working* (T3, T4; 0176 T4): the owner starts a person's first migration
 *    and makes their one link. The person types their destination's password on
 *    it, their second migration starts by itself and its pass completes, and
 *    the link is their page. On it, in *je*, they stop copying: the migration is
 *    held, the owner's Start says why, a second stop is refused in the *je* twin
 *    of its sentence, and the link asks nothing. Asked again on the same link,
 *    they connect and the migration goes on at once (0153 T5 (b)). Then the
 *    password stops working by itself: the pass says so, the link asks again
 *    with nobody pressing anything, and with a new password what waited is
 *    copied;
 *  - *an account its owner reconnects, and what was failing on it carries on*
 *    (0094 T5; 2026-12-30): the same end of a password, on an account of the
 *    owner's own. *Accounts* says it of that account and of no other, and once
 *    the owner replaces the password there it says it no more, and the migration
 *    carries on;
 *  - *a new account that fills up after the first copy, and has room again*
 *    (0110; 2026-12-30): two accounts of the run's own, and the new one's quota
 *    is taken to nothing. Each pass says so, *Accounts* says it, its owners get
 *    one mail of it, *Finish* is refused, and one of the letters that wait is
 *    left behind. With room again the others go along with nobody pressing
 *    anything. The check passes without the one left behind. Then *Finish* ends
 *    the migration: it holds no place any more, a mail says that one item was not
 *    copied, the report names that one with the reason, and what comes in
 *    afterwards is not copied;
 *  - *what is moved and what is deleted in the old account after it was copied*
 *    (T11; 2026-12-30): two accounts of the run's own with a mail address
 *    for a name, and a migration of one folder into another. Two letters move in
 *    the old account and two are thrown away. The owner is asked about all four,
 *    has two removed and keeps two, the worker carries it out, and the next pass
 *    undoes nothing and asks nothing again;
 *  - *a data type that is added later, and one that stops for a while* (0125 T6,
 *    0128 T4; 2026-12-31): a migration of a calendar alone, to which the tasks are
 *    added. Then the tasks stop, the calendar goes on and cannot be stopped too, and
 *    the tasks go on where they were.
 *
 * No pull request runs the gate (the maintainer dispatches it), so a section
 * that cannot pass, or one that passes whatever the stack does, would merge
 * green. These run each section exactly as the script has it, against a fake
 * API, a fake database and a fake DAV server, as
 * `a-password-link-the-gate-types.unit.test.ts` runs the section before them:
 *
 *  - it passes against a stack that answers as the API does;
 *  - it fails on each answer the section exists to catch;
 *  - a code and a password are never on a command line, and never printed;
 *  - it takes back what it added, and an earlier run's leftovers, first and
 *    after, the copies before the rows.
 */

import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const SMOKE = join(dirname(fileURLToPath(import.meta.url)), '..', 'deploy', 'compose', 'smoke-managed.sh');
const script = readFileSync(SMOKE, 'utf8');

/** A function the smoke defines, exactly as written there. */
function defined(name: string): string {
  const oneLine = new RegExp(`^${name}\\(\\) \\{.*\\}$`, 'm').exec(script);
  if (oneLine) return oneLine[0];
  const block = new RegExp(`^${name}\\(\\) \\{[\\s\\S]*?^\\}$`, 'm').exec(script);
  if (!block) throw new Error(`smoke-managed.sh no longer defines ${name}()`);
  return block[0];
}

/** A section, from its banner to the next one. */
function sectionAt(banner: string): string {
  const start = script.indexOf(banner);
  return start < 0 ? '' : script.slice(start, script.indexOf('# ---------- ', start + banner.length));
}
const DOOR = sectionAt("# ---------- a recommendation's code, at its own door (workplan 0177; 0179 T2)");
const GRANT = sectionAt(
  "# ---------- a person's one link, from their first grant to a password that stopped working (workplans 0179 T3, T4; 0176 T4)",
);

const INVITE = sectionAt('# ---------- an owner invites somebody by mail, and they join (workplan 0156 T3) ----------');

const RECONNECT = sectionAt(
  '# ---------- an account its owner reconnects, and what was failing on it carries on (workplan 0094 T5) ----------',
);

const FULL = sectionAt(
  '# ---------- a new account that fills up after the first copy, and has room again (workplan 0110) ----------',
);

const TIDIED = sectionAt(
  '# ---------- what is moved and what is deleted in the old account after it was copied (workplan 0179 T11; ADR-0024, ADR-0030) ----------',
);

const STOPPED = sectionAt(
  '# ---------- a data type that is added later, and one that stops for a while (workplans 0125 T6, 0128 T4; 0179 T11) ----------',
);

const API = 'http://api.test';
const NC = 'http://nc.test';
const TENANT = 'b0000000-0000-4000-8000-000000000002';
const SUB = 'seed:demo-owner-b';
/**
 * The subject the gate signs the owner in as on the real stack: a fresh one
 * from the identity provider each run (smoke-managed.sh, `sign_in_as`), and so
 * NOT the seed's `APPLY_SUB`, which is the giver only on the mint path. E2E
 * (managed) 45976766670 asked about the gift by `APPLY_SUB` and found none.
 */
const SUBJECT = '330194772417845251';
const TARGET_PASSWORD = 'fixture-not-a-password-target';
/** The app password that the demo Nextcloud makes for this run. */
const APP_PASSWORD = 'fixture-not-an-app-password';
/**
 * Who the gate signs the owner in as on the real stack: a person it makes for
 * that run, as SUBJECT is, and so NOT the demo owner of `APPLY_EMAIL`. E2E
 * (managed) #814 compared with that one, and called a report that was right wrong.
 */
const REPORTER = 'smoke-apply-7@smoke.example.test';
const DEMO_OWNER = 'owner-b@demo.example.test';
/** The run's person who is a member of nothing: the clock in their address keeps an older mail from answering. */
const INVITEE = 'smoke-invitee-20261230120000-7@smoke.example.test';
/** What this run's own mails are found by. */
const MAIL_RUN = '20261230120000-7';
/** The report's picture here: small, because each case sends one. The gate's own size is held apart. */
const PICTURE_BYTES = 2000;
/** A code as the API mints one: shown once, never to be printed or passed as an argument. */
const CODE = 'K7QM-3XPD-W9RT-HC4N';

/** One canned answer: an HTTP code (or 0, for a query) and a one-line body. */
type Answer = readonly [number, unknown];
/** Answers per key; a list is answered in turn, its last answer repeating. */
type Api = Record<string, Answer | readonly Answer[]>;

const keyFile = (key: string): string => createHash('md5').update(key).digest('hex').slice(0, 16);

/**
 * Run `section` against `api`. `http`, `curl` and `q` are fakes that log each
 * call and answer from `api`, in turn, through files, because each call runs
 * in a subshell that cannot hand a variable back. `jq`, `sed` and `date` are
 * the real ones, as the gate's; `sleep` waits for nothing.
 */
function run(
  section: string,
  api: Api,
): { out: string; calls: string[]; argv: string; stdin: string; sql: string[]; fail: boolean; leftInTmp: string[] } {
  const dir = mkdtempSync(join(tmpdir(), 'smoke-door-grant-'));
  mkdirSync(join(dir, 'tmp'));
  try {
    for (const [key, value] of Object.entries(api)) {
      const answers = (Array.isArray(value[0]) ? value : [value]) as readonly Answer[];
      const at = join(dir, 'answers', keyFile(key));
      mkdirSync(at, { recursive: true });
      answers.forEach(([code, body], i) =>
        writeFileSync(join(at, String(i + 1)), `${code} ${typeof body === 'string' ? body : JSON.stringify(body)}`),
      );
    }
    const program = [
      'set -uo pipefail',
      'fail=0',
      'SECTION=""',
      'FAIL_REASONS=""',
      'NOT_PROVEN=""',
      `API="${API}"`,
      `NC="${NC}"`,
      'WEB="http://web.test"',
      'MAILPIT="http://mail.test"',
      `SMOKE_MAIL_RUN="${MAIL_RUN}"`,
      `RC_PICTURE_BYTES=${PICTURE_BYTES}`,
      `export TMPDIR="${join(dir, 'tmp')}"`,
      `SENT="${join(dir, 'sent')}"`,
      `APPLY_EMAIL="${DEMO_OWNER}"`,
      'APPLY_TOKEN="aaaa.bbbb.cccc"',
      `INV_EMAIL="${INVITEE}"`,
      'INV_TOKEN="dddd.eeee.ffff"',
      `APPLY_TENANT="${TENANT}"`,
      `APPLY_SUB="${SUB}"`,
      `APPLY_SUBJECT="${SUBJECT}"`,
      'TARGET_DAV_USER="tenant-b-target"',
      `TARGET_DAV_PASSWORD="${TARGET_PASSWORD}"`,
      'COMPOSE_PROJECT="stack"',
      'POLLS=3',
      'POLL_SLEEP=0',
      'sleep() { :; }',
      `ANSWERS="${join(dir, 'answers')}"`,
      `CALLS="${join(dir, 'calls')}"`,
      `ARGV="${join(dir, 'argv')}"`,
      `STDIN="${join(dir, 'stdin')}"`,
      `SQL="${join(dir, 'sql')}"`,
      ': > "$CALLS"; : > "$ARGV"; : > "$STDIN"; : > "$SQL"',
      'answer() {',
      '  local d n',
      `  d="$ANSWERS/$(printf '%s' "$1" | md5sum | cut -c1-16)"`,
      '  [ -d "$d" ] || { echo "599 {\\"error\\":\\"no answer for $1\\"}"; return 0; }',
      '  n="$(cat "$d/next" 2>/dev/null || echo 1)"',
      '  if [ -f "$d/$n" ]; then echo $((n + 1)) > "$d/next"; cat "$d/$n"; else cat "$d/$((n - 1))"; fi',
      '}',
      'argv() { printf "%s\\n" "$@" >> "$ARGV"; }',
      // The smoke's `http`: "<code> <body>" on one line, keyed by what is asked.
      'http() {',
      '  argv "$@"',
      '  local path="${2#"$API"}" key',
      // The web app's own server, which a browser talks to; what it is asked with stays in argv.
      '  case "$path" in "$WEB"/*) path="web ${path#"$WEB"}"; path="${path%%\\?*}" ;; esac',
      '  key="$1 $path"',
      '  case "$1 $path ${4:-}" in',
      '    "POST /api/migrations "*"(first)"*) key="$key first" ;;',
      '    "POST /api/migrations "*"(second)"*) key="$key second" ;;',
      '    "POST /api/people/"*"/links "*\'"one"\'*) key="$key one" ;;',
      '  esac',
      '  printf "%s\\n" "$key" >> "$CALLS"',
      '  answer "$key"',
      '}',
      // `docker`, for the demo Nextcloud's own administration alone. What it is asked is logged without
      // the run's clock, and a new account's password as it was given.
      'docker() {',
      '  argv "docker $*"',
      '  [ "$1 $2 $3 $4 $5 $6 $7 $8" = "exec -e OC_PASS -u www-data stack-nextcloud php /var/www/html/occ" ] || return 125',
      '  shift 8',
      '  local key got; key="occ $(sed -E "s/openmig-gate-(full|tidied|stopped)-[0-9]+-[0-9]+-[0-9]+/<\\1>/g" <<<"$*")"',
      '  printf "%s\\n" "$key" >> "$CALLS"',
      '  [ "$1" != user:add ] || printf "OC_PASS %s\\n" "$OC_PASS" >> "$STDIN"',
      '  got="$(answer "$key")"',
      '  printf "%s\\n" "${got#* }"',
      '  [ "${got%% *}" = 0 ]',
      '}',
      // `curl` for what has no session: the door, the person's pages, and DAV.
      // Answers "<body>\\n<code>", or the code alone under `-o /dev/null`.
      'curl() {',
      '  argv "$@"',
      '  local url="${*: -1}" method=GET prev="" a body="" key got quiet="" into=""',
      '  for a in "$@"; do',
      '    [ "$prev" = "-X" ] && method="$a"',
      '    [ "$prev" = "-o" ] && into="$a"',
      '    case "$a" in "$MAILPIT"/*) url="$a" ;; esac',
      '    [ "$a" = "/dev/null" ] && quiet=1',
      '    case "$a" in Authorization:*) echo "OPEN-WITH-A-SESSION" >> "$CALLS" ;; esac',
      '    prev="$a"',
      '  done',
      '  case " $* " in *" @- "* | *" -K - "*) body="$(cat)"; printf "%s\\n" "$body" >> "$STDIN" ;; esac',
      '  case "$url" in',
      '    "$API"/api/gifts/*)',
      '      local class=other',
      `      [ "$(jq -r .code <<<"$body")" = "${CODE}" ] && class=made`,
      '      [ "$(jq -r .code <<<"$body")" = "ZZZZ-ZZZZ-ZZZZ-ZZZZ" ] && class=nobody',
      '      key="POST ${url#"$API"} $class" ;;',
      '    "$API"*) key="$method ${url#"$API"}" ;;',
      // The report, and its picture as it left.
      '    "$WEB"/*)',
      '      key="$method web ${url#"$WEB"}"',
      '      jq -r ".screenshot.data // empty" <<<"$body" | base64 -d > "$SENT" ;;',
      // The mail catcher, which answers a body and no code, and fails as curl -f does.
      '    "$MAILPIT"/*)',
      '      case "${url#"$MAILPIT"/api/v1/}" in',
      '        search) key="mail found" ;;',
      '        message/*/part/*) key="mail picture" ;;',
      '        message/*) key="mail read" ;;',
      '        *) key="mail $method" ;;',
      '      esac',
      '      printf "%s\\n" "$key" >> "$CALLS"',
      '      got="$(answer "$key")"',
      '      [ "${got%% *}" = 200 ] || return 22',
      '      if [ "$key" = "mail picture" ] && [ "${got#* }" = "as it was sent" ]; then cat "$SENT" > "$into"',
      '      elif [ -n "$into" ] && [ -z "$quiet" ]; then printf "%s" "${got#* }" > "$into"',
      '      elif [ -z "$quiet" ]; then printf "%s" "${got#* }"; fi',
      '      return 0 ;;',
      // This run's own event has the clock in its name.
      '    "$NC"*/openmig-gate-journey-*) key="$method the event" ;;',
      // So have the accounts that the gate fills up; what the new one holds is what was put in the old one.
      '    "$NC"/remote.php/dav/files/openmig-gate-full-* | "$NC"/remote.php/dav/files/openmig-gate-tidied-*)',
      '      key="$method $(sed -E "s/openmig-gate-(full|tidied|stopped)-[0-9]+-[0-9]+-[0-9]+/<\\1>/; s#/remote.php/dav/files/##" <<<"${url#"$NC"}")"',
      '      if [ "$method" = GET ]; then',
      '        printf "%s\\n" "$key" >> "$CALLS"',
      '        got="$(answer "$key")"; a="${url##*/letter-}"',
      '        [ "${got#* }" != "as it was" ] || got="200 $(fu_letter "${a%.txt}")"',
      '        printf "%s\\n%s" "${got#* }" "${got%% *}"',
      '        return 0',
      '      fi ;;',
      // And those of the data type that stops.
      '    "$NC"/remote.php/dav/*openmig-gate-stopped-*)',
      '      key="$method $(sed -E "s/openmig-gate-stopped-[0-9]+-[0-9]+-[0-9]+/<stopped>/g; s#/remote.php/dav/##" <<<"${url#"$NC"}")" ;;',
      '    "$NC"*) key="$method ${url#"$NC"}" ;;',
      '    *) key="$method $url" ;;',
      '  esac',
      '  printf "%s\\n" "$key" >> "$CALLS"',
      '  got="$(answer "$key")"',
      // A calendar's object, which has the run's clock in its UID.
      '  case "$got" in "200 holds "*) got="$(printf "200 BEGIN:VCALENDAR\\r\\nUID:%s-%s\\r\\nEND:VCALENDAR\\r" "$FU_RUN" "${got##* }")" ;; esac',
      '  if [ -n "$quiet" ]; then printf "%s" "${got%% *}"; else printf "%s\\n%s" "${got#* }" "${got%% *}"; fi',
      '}',
      // `q` by what it asks, its answer the body after the code.
      'q() {',
      '  argv "$@"',
      // Each query whole, as one record: a query spans lines.
      '  printf "%s\\0" "$1" >> "$SQL"',
      '  local key',
      '  case "$1" in',
      '    *"SELECT tenant_id FROM access_request"*) key=gift-tenants ;;',
      '    "DELETE FROM gift"*) key=del-gift ;;',
      '    "DELETE FROM access_request"*) key=del-request ;;',
      '    "DELETE FROM tenant"*) key=del-tenant ;;',
      '    *"+ (SELECT count(*) FROM access_request"*) key=gift-left ;;',
      '    *"SELECT id || \' \' || state"*) key=gift-request ;;',
      '    *"(SELECT count(*) FROM tenant WHERE id"*) key=gift-made ;;',
      '    *"SELECT count(*) FROM access_request WHERE email ="*) key=gift-requests ;;',
      '    *"AND status <> \'paused\'"*) key=gc-running ;;',
      '    *"FROM migration_status WHERE"*"in_progress"*) key=gc-inprogress ;;',
      '    *"FROM pgboss.job j WHERE j.state IN"*) key=gc-queued ;;',
      '    *"SELECT coalesce(target_ref"*) key=gc-copies ;;',
      '    *"SELECT m.status"*) key=gc-state ;;',
      '    *"SELECT target_ref->>"*"FROM item WHERE mapping_id"*) key=sr-copies ;;',
      '    *"SELECT coalesce((SELECT s.state FROM migration_status s"*) key=sr-state ;;',
      '    *"SELECT s.state"*"last_error_category"*) key=gc-ended ;;',
      '    "SELECT status FROM run WHERE"*"finished_at IS NOT NULL"*) key=fu-over ;;',
      '    "SELECT last_error_reference"*) key=gc-reference ;;',
      '    *"FROM path_lifecycle WHERE"*"ended_at IS NULL"*) key=fu-held ;;',
      '    *"SELECT count(*) FROM item WHERE"*"openmig-gate-journey-"*) key=gc-copied ;;',
      '    *"string_agg"*) key=gc-met ;;',
      '    *"grant_withdrawn_at IS NOT NULL"*) key=gc-held ;;',
      '    *"grant_withdrawn_at IS NULL"*"FROM run r"*) key=gc-goes-on ;;',
      '    *"SELECT id FROM mailbox_mapping WHERE tenant_id"*) key=gc-mappings ;;',
      '    *"FROM connection WHERE tenant_id"*) key=gc-connections ;;',
      '    *"FROM person WHERE"*) key=gc-people ;;',
      '    *) key=unknown ;;',
      '  esac',
      '  printf "q %s\\n" "$key" >> "$CALLS"',
      // On the real stack the owner is signed in, so a gift asked for by the
      // seed's subject is nobody's: the spent-gift count is 0, as run
      // 45976766670 read it.
      `  case "$1" in *"giver_user_id = '${SUB}'"*) [ "$key" = gift-made ] && { printf "1/1/0\\n"; return 0; } ;; esac`,
      '  local got; got="$(answer "q $key")"',
      '  [ "${got%% *}" = 599 ] && { printf "\\n"; return 0; }',
      '  printf "%s\\n" "${got#* }"',
      '}',
      /^HREF_EXPR=.*$/m.exec(script)![0],
      defined('note'),
      defined('fail_at'),
      defined('not_proven'),
      defined('to_fail_on_purpose'),
      defined('mail_came'),
      section,
      'echo "fail=$fail"',
      'printf "%s" "$FAIL_REASONS"',
    ].join('\n');
    const file = join(dir, 'run.sh');
    writeFileSync(file, program);
    const out = execFileSync('bash', [file], { encoding: 'utf8' });
    const calls = readFileSync(join(dir, 'calls'), 'utf8').split('\n').filter(Boolean);
    const argv = readFileSync(join(dir, 'argv'), 'utf8');
    const stdin = readFileSync(join(dir, 'stdin'), 'utf8');
    const sql = readFileSync(join(dir, 'sql'), 'utf8').split('\0').filter(Boolean);
    return { out, calls, argv, stdin, sql, fail: out.includes('fail=1'), leftInTmp: readdirSync(join(dir, 'tmp')) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// ------------------------------------------------------------------ the door --

const GIFT_ID = '01790000-e29b-41d4-a716-446655440001';
const REQUEST = '01790000-e29b-41d4-a716-446655440002';
const LET_IN = '01790000-e29b-41d4-a716-446655440003';

/** The door, as alpha.21 built it. */
function door(over: Api = {}): Api {
  return {
    'q gift-tenants': [[0, ''], [0, LET_IN]],
    'q del-gift': [0, 'DELETE 0'],
    'q del-request': [0, 'DELETE 0'],
    'q del-tenant': [0, 'DELETE 1'],
    'q gift-left': [0, '0'],
    'q gift-request': [0, `${REQUEST} granted ${LET_IN}`],
    'q gift-made': [0, '1/1/1'],
    'q gift-requests': [0, '1'],
    'POST /api/gifts': [201, { id: GIFT_ID, code: CODE, expiresAt: '2028-11-27T00:00:00.000Z' }],
    'POST /api/gifts/check made': [[200, { ok: true, until: '2028-11-27T00:00:00.000Z' }], [410, { error: 'gift_refused' }]],
    'POST /api/gifts/check nobody': [410, { error: 'gift_refused' }],
    'POST /api/gifts/redeem made': [[201, { letIn: true, mailed: true }], [410, { error: 'gift_refused' }]],
    ...over,
  };
}

describe("the gate walks a recommendation's code through its own door (0179 T2)", () => {
  it('found the section, so the rest of this file is not vacuous', () => {
    expect(DOOR).toContain(`note "a recommendation's code at its own door (0177; 0179 T2)"`);
    expect(DOOR.length).toBeGreaterThan(3000);
  });

  it('passes against a stack that answers as alpha.21 built it', () => {
    const { out, fail } = run(DOOR, door());
    expect(fail, out).toBe(false);
    for (const said of [
      'the demo owner made a recommendation, and was answered its code once',
      "the door's check says the code can be used",
      'a code nobody made is refused with the one refusal (410)',
      'the door let the address in (201)',
      'the three writes landed together: organisation/owner-invitation/spent-gift = 1/1/1',
      'the spent code is refused at the check and at the door, and no second request was made',
      'the recommendation, its request and its organisation are taken back',
    ]) {
      expect(out).toContain(said);
    }
  });

  it('asks the door with no session, in its order: check, a bad check, use, use again, check again', () => {
    const { calls } = run(DOOR, door());
    expect(calls.filter((c) => c.startsWith('POST /api/gifts/'))).toEqual([
      'POST /api/gifts/check made',
      'POST /api/gifts/check nobody',
      'POST /api/gifts/redeem made',
      'POST /api/gifts/redeem made',
      'POST /api/gifts/check made',
    ]);
    expect(calls).not.toContain('OPEN-WITH-A-SESSION');
  });

  it('never puts the code on a command line, and never prints it', () => {
    const { argv, out, stdin } = run(DOOR, door());
    expect(stdin).toContain(CODE); // vacuity: the code was sent, on stdin
    expect(argv).not.toContain(CODE);
    expect(out).not.toContain(CODE);
  });

  it('fails when the owner cannot make one, and does not print the code a refusal carried', () => {
    const { out, fail } = run(DOOR, door({ 'POST /api/gifts': [409, { error: 'gift_limit', code: CODE }] }));
    expect(fail).toBe(true);
    expect(out).toContain('the demo owner could not make a recommendation');
    expect(out).not.toContain(CODE);
  });

  it('fails when the door refuses its own code, or lets in a code nobody made', () => {
    const a = run(DOOR, door({ 'POST /api/gifts/redeem made': [410, { error: 'gift_refused' }] }));
    expect(a.fail).toBe(true);
    expect(a.out).toContain("the door did not let the code's person in");

    const b = run(DOOR, door({ 'POST /api/gifts/check nobody': [200, { ok: true }] }));
    expect(b.fail).toBe(true);
    expect(b.out).toContain('the door did not refuse a code nobody made');
  });

  it('fails when the three writes are not together, or the request is not granted', () => {
    const a = run(DOOR, door({ 'q gift-made': [0, '1/0/1'] }));
    expect(a.fail).toBe(true);
    expect(a.out).toContain('without the organisation, the invitation and the spent gift together');

    const b = run(DOOR, door({ 'q gift-request': [0, `${REQUEST} open -`] }));
    expect(b.fail).toBe(true);
    expect(b.out).toContain("a code's person was not let in as a granted request");
  });

  it('fails when a spent code is let in again, or makes a second request', () => {
    const a = run(DOOR, door({ 'POST /api/gifts/redeem made': [201, { letIn: true }] }));
    expect(a.fail).toBe(true);
    expect(a.out).toContain('a spent code was not refused, or made a second request');

    const b = run(DOOR, door({ 'q gift-requests': [0, '2'] }));
    expect(b.fail).toBe(true);
  });

  it('asks about the gift by the subject the owner is signed in as, never the seed’s', () => {
    const { sql } = run(DOOR, door());
    const gifts = sql.filter((l) => l.includes('FROM gift'));
    expect(gifts.length).toBeGreaterThanOrEqual(3); // the take-back, its count, the spent gift
    for (const query of gifts) {
      expect(query).not.toContain(`'${SUB}'`);
    }
    expect(gifts.some((q) => q.includes(`redeemed_request_id = `) && q.includes(`'${SUBJECT}'`))).toBe(true);
  });

  it('takes back the gate’s gifts by what the gate owns: its requests, its subject, and a giver who is nobody’s member', () => {
    const { sql } = run(DOOR, door());
    const deleted = sql.filter((l) => l.startsWith('DELETE FROM gift'));
    expect(deleted.length).toBeGreaterThan(0);
    for (const del of deleted) {
      expect(del).toContain(`tenant_id = '${TENANT}'`);
      expect(del).toContain("email LIKE 'smoke-gift-%@smoke.local'");
      expect(del).toContain(`giver_user_id = '${SUBJECT}'`);
      // The leftover of a run before this fix: spent, its request gone, its giver nobody's member.
      expect(del).toContain('redeemed_request_id IS NULL');
      expect(del).toContain('NOT EXISTS (SELECT 1 FROM tenant_member');
    }
  });

  it('takes back first and after, the gift and the request before the organisation, and fails when rows remain', () => {
    const { calls } = run(DOOR, door());
    const order = calls.filter((c) => c.startsWith('q del-'));
    expect(order).toEqual(['q del-gift', 'q del-request', 'q del-gift', 'q del-request', 'q del-tenant']);
    expect(calls.indexOf('q del-gift')).toBeLessThan(calls.indexOf('POST /api/gifts'));

    const left = run(DOOR, door({ 'q gift-left': [[0, '0'], [0, '1']] }));
    expect(left.fail).toBe(true);
    expect(left.out).toContain('the recommendation section could not take back what it added');
  });
});

// ----------------------------------------------------------------- the grant --

const PERSON = '01790000-e29b-41d4-a716-446655440011';
const DEST = '01790000-e29b-41d4-a716-446655440012';
const FIRST = '01790000-e29b-41d4-a716-446655440013';
const SECOND = '01790000-e29b-41d4-a716-446655440014';
/** The one link they were sent: every step of the section is on it. */
const LINK = '01790000-e29b-41d4-a716-446655440021';
const TOKEN = `p.${LINK}.one`;
const URL_OF_IT = `https://app.example.test/link/${TOKEN}`;
const DEST_REF = '0179aaaabbbbccccddddeeeeffff0000';
const COPY = '/remote.php/dav/calendars/tenant-b-target/personal/gate-copy-1.ics';
const SOURCE_CALENDAR = '/remote.php/dav/calendars/tenant-b-source/personal/';

/** The half of the link that asks, with the destination's card as it stands. */
const asks = (card: Record<string, unknown>) => ({
  kind: 'person',
  accounts: [
    { ref: DEST_REF, role: 'target', way: 'password', provider: 'nextcloud', granted: false, again: false, tries: { left: 5, locked: false }, ...card },
  ],
});
/** The half that shows: their page, with for how many accounts the link asks. */
const page = (accounts: number, over: Record<string, unknown> = {}) => ({
  kind: 'person',
  language: 'nl',
  register: 'informal',
  destinations: [{ ref: DEST_REF, provider: 'nextcloud' }],
  asks: { until: '2027-01-29T09:00:00.000Z', accounts },
  ...over,
});
/**
 * The second stop's refusal, as the API answers it since workplan 0182 T3: the
 * one shape, its Dutch as `messageNl`, in the person's register.
 */
const CHANGED_JE = {
  error: 'changed',
  message: 'Your permission changed since this page was opened.',
  messageNl: 'Je toestemming is gewijzigd sinds deze pagina werd geopend.',
};

/** The one link as it is made: it asks for thirty days, and its page lives ninety. */
const MADE = { id: LINK, url: URL_OF_IT, voice: 'nl-je', asksUntil: '2027-01-29T09:00:00.000Z', expiresAt: '2027-03-30T09:00:00.000Z' };
/** Each answer in the order the section asks for it. */
const CARDS: readonly Answer[] = [
  [200, asks({})],
  [200, asks({ stopped: true })],
  [200, asks({})],
  [200, asks({ granted: true, again: true, ended: true })],
];
const PAGES: readonly Answer[] = [1, 0, 0, 0, 1, 0, 0].map((accounts) => [200, page(accounts)]);
/** The pass that meets the password the walk took back: the one job of the run that is to fail. */
const BROKEN = '0179dddd-e29b-41d4-a716-446655440031';
/** One of a list, changed. */
const but = (list: readonly Answer[], at: number, answer: Answer): readonly Answer[] => list.map((a, i) => (i === at ? answer : a));

/** The whole journey, as alpha.56 walks it. */
function grant(over: Api = {}): Api {
  return {
    'q gc-running': [[0, ''], [0, `${FIRST}\n${SECOND}`]],
    'q gc-inprogress': [0, '0'],
    'q gc-queued': [0, '0'],
    'q gc-copies': [[0, ''], [0, COPY]],
    'q gc-mappings': [[0, ''], [0, `${FIRST}\n${SECOND}`]],
    'q gc-connections': [[0, ''], [0, DEST]],
    'q gc-people': [[0, ''], [0, PERSON]],
    'q gc-state': [[0, 'paused none'], [0, 'active in_progress'], [0, 'active completed']],
    'q gc-met': [0, 'adopted=3, copied=1'],
    'q gc-held': [0, 'true 0'],
    // Held, one pass completed; free, and still one; free, and the one the grant asked for.
    'q gc-goes-on': [[0, 'false 1'], [0, 'true 1'], [0, 'true 2']],
    // The last pass's, until the one that was refused has ended.
    'q gc-ended': [[0, 'completed - -'], [0, 'failed auth_expired target']],
    'q gc-copied': [[0, '0'], [0, '1']],
    'POST /api/people': [201, { id: PERSON }],
    'POST /api/connections': [201, { id: DEST, forPerson: true }],
    'POST /api/migrations first': [201, { id: FIRST, status: 'paused' }],
    'POST /api/migrations second': [201, { id: SECOND, status: 'paused' }],
    [`POST /api/migrations/${FIRST}/start`]: [200, { status: 'active' }],
    [`POST /api/migrations/${SECOND}/start`]: [
      [409, { error: 'awaiting_grant', startsWhenGranted: true }],
      [409, { error: 'grant_withdrawn' }],
    ],
    [`POST /api/migrations/${SECOND}/sync`]: [202, { success: true, runId: BROKEN }],
    [`POST /api/people/${PERSON}/links one`]: [201, MADE],
    [`POST /api/people/${PERSON}/links/${LINK}/ask-again`]: [200, { id: LINK, asks: 1 }],
    [`GET /api/grant/${TOKEN}`]: CARDS,
    [`PUT /api/grant/${TOKEN}/password`]: [200, { connected: true, faces: ['calendar'], linkSpent: false, progressUrl: URL_OF_IT }],
    [`GET /api/view/${TOKEN}`]: PAGES,
    [`POST /api/view/${TOKEN}/withdraw`]: [[200, { withdrawnAt: '2026-11-27T09:00:00Z', provider: 'nextcloud' }], [409, CHANGED_JE]],
    'GET /ocs/v2.php/core/getapppassword': [200, { ocs: { data: { apppassword: APP_PASSWORD } } }],
    'DELETE /ocs/v2.php/core/apppassword': [200, ''],
    'PUT the event': [201, ''],
    'DELETE the event': [204, ''],
    [`PROPFIND ${SOURCE_CALENDAR}`]: [[207, ''], [207, `<d:href>${SOURCE_CALENDAR}openmig-gate-journey-20261230-120000-7.ics</d:href>`]],
    [`PUT /api/migrations/${FIRST}`]: [200, {}],
    [`PUT /api/migrations/${SECOND}`]: [200, {}],
    [`DELETE ${COPY}`]: [204, ''],
    [`DELETE /api/migrations/${FIRST}`]: [200, {}],
    [`DELETE /api/migrations/${SECOND}`]: [200, {}],
    [`DELETE /api/connections/${DEST}`]: [200, {}],
    [`DELETE /api/people/${PERSON}`]: [200, { deleted: true }],
    ...over,
  };
}

describe("the gate walks a person's one link from first to last (0179 T3, T4; 0176 T4)", () => {
  it('found the section, so the rest of this file is not vacuous', () => {
    expect(GRANT).toContain(
      `note "a person's one link, from their first grant to a password that stopped working (0179 T3, T4; 0176 T4)"`,
    );
    expect(GRANT.length).toBeGreaterThan(9000);
  });

  it('passes against a stack that answers as alpha.56 is built, all of it on the one link', () => {
    const { out, fail, calls } = run(GRANT, grant());
    expect(fail, out).toBe(false);
    for (const said of [
      "the owner started the person's first migration, so their move was started",
      'Start on the second answers that it waits for the person, and starts by itself once they connect',
      "the person typed their destination's password: connected, and the link they were sent stays theirs",
      "the second migration started by itself on the person's grant, and its first pass completed",
      'what the pass met on the target: adopted=3, copied=1',
      'the same link is now their page, asks nothing, and speaks Dutch, with je, as chosen for them',
      'they stopped copying to their destination: its password is gone, and the migration is held',
      "the owner's Start now answers that the person withdrew",
      'a second stop is refused, in the je twin of its sentence',
      'and the link does not ask for what they stopped',
      'asked again on the same link, they connected: the migration is held no longer, and a pass was asked for at once and completed',
      "the destination's password stopped working: the pass says the sign-in ended there, and the same link asks again by itself",
      'they typed one that works: the link asked nothing any more from that moment, and what was waiting is copied',
      'the copies the passes made, the two migrations, the destination and the person are taken back',
    ]) {
      expect(out).toContain(said);
    }
    expect(calls.filter((c) => /\/links( |$)/.test(c)), 'one link is made, and no second').toEqual([`POST /api/people/${PERSON}/links one`]);
  });

  it('saves the destination for the person with no password, and the second migration into it', () => {
    const { argv } = run(GRANT, grant());
    const saved = argv.split('\n').find((l) => l.includes('"forPerson"') && l.includes('"values"'));
    expect(saved).toBeDefined();
    expect(JSON.parse(saved!).values).not.toHaveProperty('password');
    const second = argv.split('\n').find((l) => l.includes('(second)'));
    expect(JSON.parse(second!)).toMatchObject({ targetConnectionId: DEST, forPerson: PERSON, targetConfig: { password: '' } });
  });

  it('types both passwords only on stdin, the app password twice and then the one that works, and prints neither', () => {
    const { argv, stdin, out, calls } = run(GRANT, grant());
    expect(calls).toContain(`DELETE ${COPY}`);
    const typed = stdin.split('\n').filter((l) => l.includes('"values":{"password"')).map((l) => (JSON.parse(l) as { values: { password: string } }).values.password);
    expect(typed).toEqual([APP_PASSWORD, APP_PASSWORD, TARGET_PASSWORD]);
    expect(stdin.split('\n').some((l) => l.startsWith('user = ') && l.includes(TARGET_PASSWORD))).toBe(true);
    // The owner's first migration carries the demo's placeholder, as the
    // Nextcloud door's does; what must never be an argument is a curl to DAV.
    for (const line of argv.split('\n').filter((l) => l.startsWith('-u') || l.includes(`tenant-b-target:${TARGET_PASSWORD}`))) {
      expect(line).not.toContain(TARGET_PASSWORD);
    }
    expect(argv).not.toContain(APP_PASSWORD);
    expect(out).not.toContain(TARGET_PASSWORD);
    expect(out).not.toContain(APP_PASSWORD);
  });

  it('fails when Start on the waiting migration does not say it starts by itself', () => {
    const { out, fail } = run(GRANT, grant({ [`POST /api/migrations/${SECOND}/start`]: [409, { error: 'awaiting_grant' }] }));
    expect(fail).toBe(true);
    expect(out).toContain('did not say it starts by itself');
  });

  it.each<[string, Api, string]>([
    [
      'the link says nothing of how long it asks',
      { [`POST /api/people/${PERSON}/links one`]: [201, { ...MADE, asksUntil: undefined }] },
      "a person's one link could not be made",
    ],
    [
      'the link is one of the older kinds',
      { [`POST /api/people/${PERSON}/links one`]: [201, { ...MADE, url: `https://app.example.test/grant/${TOKEN}` }] },
      "a person's one link could not be made",
    ],
    [
      'the link asks for nothing',
      { [`GET /api/grant/${TOKEN}`]: [200, { kind: 'person', accounts: [] }] },
      "the person's link did not ask for their destination's password",
    ],
    [
      'the link is spent by the first password',
      { [`PUT /api/grant/${TOKEN}/password`]: [200, { connected: true, linkSpent: true, progressUrl: URL_OF_IT }] },
      "the person's destination did not connect, or their link did not stay theirs",
    ],
    [
      'the password hands out another address',
      { [`PUT /api/grant/${TOKEN}/password`]: [200, { connected: true, linkSpent: false, progressUrl: 'https://app.example.test/view/other' }] },
      "the person's destination did not connect, or their link did not stay theirs",
    ],
    [
      'the link still asks once they have connected',
      { [`GET /api/view/${TOKEN}`]: but(PAGES, 1, [200, page(1)]) },
      "the link did not become the person's page once they had connected",
    ],
    [
      'the page is not in the voice chosen',
      { [`GET /api/view/${TOKEN}`]: but(PAGES, 1, [200, page(0, { register: 'formal' })]) },
      "the person's page did not speak in the voice chosen for them",
    ],
    [
      'the link asks by itself for what they stopped',
      { [`GET /api/view/${TOKEN}`]: but(PAGES, 2, [200, page(1)]) },
      "a person's link asked by itself for what they had stopped",
    ],
    [
      'Ask again is refused',
      { [`POST /api/people/${PERSON}/links/${LINK}/ask-again`]: [409, { error: 'nothing_to_ask' }] },
      'a person who stopped copying was not asked for their password again',
    ],
    [
      'Ask again changes nothing on the link',
      { [`GET /api/grant/${TOKEN}`]: but(CARDS, 2, [200, asks({ stopped: true })]) },
      'a person who stopped copying was not asked for their password again',
    ],
    [
      // As it was until 2026-12-30: the pass read as finished, with an item failed.
      'the pass that is refused reads as finished',
      { 'q gc-ended': [0, 'completed - -'] },
      'a pass that a destination no longer lets in did not say that the sign-in there had ended',
    ],
    [
      'the pass blames the old account',
      { 'q gc-ended': [0, 'failed auth_expired source'] },
      'a pass that a destination no longer lets in did not say that the sign-in there had ended',
    ],
    [
      'the app password cannot be taken back',
      { 'DELETE /ocs/v2.php/core/apppassword': [[403, ''], [200, '']] },
      'a pass that a destination no longer lets in did not say that the sign-in there had ended',
    ],
    [
      'the link does not ask again by itself',
      { [`GET /api/view/${TOKEN}`]: but(PAGES, 4, [200, page(0)]) },
      "a person's link did not ask again by itself for an account whose password stopped working",
    ],
    [
      'what waited is not copied',
      { 'q gc-copied': [0, '0'] },
      "what waited for a person's new password was not copied once they gave it",
    ],
    [
      // As it was until 2026-12-30: it asked for as long as the first pass with the new one ran.
      'the link asks for the password it was just given',
      { [`GET /api/view/${TOKEN}`]: but(PAGES, 5, [200, page(1)]) },
      "a person's link asked again for the password they had just given",
    ],
    [
      // As it was until 2026-12-30: a typed password stayed on the list of what was asked for again.
      'the link still asks after Ask again and the password',
      { [`GET /api/view/${TOKEN}`]: but(PAGES, 3, [200, page(1)]) },
      "a person's link asked again for the password they had just given",
    ],
    [
      'the link asks for it once the item is copied',
      { [`GET /api/view/${TOKEN}`]: but(PAGES, 6, [200, page(1)]) },
      "a person's link asked again for the password they had just given",
    ],
  ])('fails when %s, and still takes everything back', (_what, over, said) => {
    const { out, fail, calls } = run(GRANT, grant(over));
    expect(fail, out).toBe(true);
    expect(out).toContain(said);
    expect(calls).toContain(`DELETE /api/people/${PERSON}`);
    // Used up by step 7 or taken back at the end: never left on the account.
    expect(calls).toContain('DELETE /ocs/v2.php/core/apppassword');
    expect(calls).toContain('DELETE the event');
  });

  it("fails when the grant starts nothing, or the pass fails, and still takes everything back", () => {
    const never = run(GRANT, grant({ 'q gc-state': [0, 'paused none'] }));
    expect(never.fail).toBe(true);
    expect(never.out).toContain("a person's grant did not start their waiting migration");
    expect(never.calls).toContain(`DELETE /api/people/${PERSON}`);

    const failed = run(GRANT, grant({ 'q gc-state': [[0, 'active in_progress'], [0, 'active failed']] }));
    expect(failed.fail).toBe(true);
    expect(failed.calls.filter((c) => c === 'q gc-state')).toHaveLength(2);
  });

  it('fails when the second stop is said with u', () => {
    const said = run(GRANT, grant({
      [`POST /api/view/${TOKEN}/withdraw`]: [
        [200, { provider: 'nextcloud' }],
        [409, { ...CHANGED_JE, messageNl: 'Uw toestemming is gewijzigd sinds deze pagina werd geopend.' }],
      ],
    }));
    expect(said.fail).toBe(true);
    expect(said.out).toContain('a refusal on the person\'s page was not said in their voice');
  });

  it('reads the second stop’s Dutch where the API says it, as `messageNl`: a `reasonNl` beside it is no Dutch of the refusal (0182 T3)', () => {
    const old = run(GRANT, grant({
      [`POST /api/view/${TOKEN}/withdraw`]: [
        [200, { provider: 'nextcloud' }],
        [409, { error: 'changed', message: CHANGED_JE.message, reasonNl: CHANGED_JE.messageNl }],
      ],
    }));
    expect(old.fail).toBe(true);
    expect(old.out).toContain("a second stop answered 409, its Dutch: ''");
  });

  it('fails when the stop does not hold the migration, or the owner is not told', () => {
    const a = run(GRANT, grant({ 'q gc-held': [0, 'false 1'] }));
    expect(a.fail).toBe(true);
    expect(a.out).toContain("the person's stop did not take their destination back and hold the migration");

    const b = run(GRANT, grant({
      [`POST /api/migrations/${SECOND}/start`]: [[409, { error: 'awaiting_grant', startsWhenGranted: true }], [200, {}]],
    }));
    expect(b.fail).toBe(true);
    expect(b.out).toContain("the owner's Start did not say the person had stopped it");
  });

  it('counts the passes once the first is over', () => {
    const { calls } = run(GRANT, grant());
    // The first pass closes its run a moment after its data type reads *completed*: counted
    // before that, its own end would pass for the one the new grant asked for.
    expect(calls[calls.indexOf('q gc-goes-on') - 1]).toBe('q gc-queued');
    const put = `PUT /api/grant/${TOKEN}/password`;
    expect(calls.indexOf(put, calls.indexOf(put) + 1)).toBeGreaterThan(calls.indexOf('q gc-goes-on'));
  });

  it('tells the job check which job is to fail, beside one told before, and only once the password was taken back', () => {
    const before = run(`BROKEN_ON_PURPOSE="one-before"\n${GRANT}\necho "to fail: \${BROKEN_ON_PURPOSE}"`, grant());
    expect(before.out).toContain(`to fail: one-before ${BROKEN}`);
    const told = 'echo "to fail: ${BROKEN_ON_PURPOSE:-none}"';
    expect(run(`${GRANT}\n${told}`, grant()).out).toContain(`to fail: ${BROKEN}`);
    const kept = run(`${GRANT}\n${told}`, grant({ 'DELETE /ocs/v2.php/core/apppassword': [[403, ''], [200, '']] }));
    expect(kept.out).toContain('to fail: none');
  });

  it('takes the password back before Sync now, and gives the pass something to write first', () => {
    const { calls } = run(GRANT, grant());
    const at = (c: string): number => calls.indexOf(c);
    expect(at('PUT the event')).toBeLessThan(at('DELETE /ocs/v2.php/core/apppassword'));
    expect(at('DELETE /ocs/v2.php/core/apppassword')).toBeLessThan(at(`POST /api/migrations/${SECOND}/sync`));
    // Taken back once: at the end there is none left to take.
    expect(calls.filter((c) => c === 'DELETE /ocs/v2.php/core/apppassword')).toHaveLength(1);
  });

  it('fails when connecting again starts no pass, or leaves the hold, and still takes everything back', () => {
    const none = run(GRANT, grant({ 'q gc-goes-on': [[0, 'false 1'], [0, 'true 1']] }));
    expect(none.fail).toBe(true);
    expect(none.out).toContain("held no longer / passes completed: 'true 1'");
    expect(none.out).toContain('a person who connected again did not get their migration going at once');
    expect(none.calls).toContain(`DELETE /api/people/${PERSON}`);

    const held = run(GRANT, grant({ 'q gc-goes-on': [[0, 'false 1'], [0, 'false 2']] }));
    expect(held.fail).toBe(true);
    expect(held.out).toContain('a person who connected again did not get their migration going at once');
  });

  it('fails when the hold was gone before they connected again, and types nothing then', () => {
    const gone = run(GRANT, grant({ 'q gc-goes-on': [0, 'true 1'] }));
    expect(gone.fail).toBe(true);
    expect(gone.out).toContain('was not still held, with its passes over');
    expect(gone.calls.filter((c) => c === `PUT /api/grant/${TOKEN}/password`)).toHaveLength(1);
  });

  it('takes back the copies before the rows, pauses first, and keeps the rows when a copy cannot be removed', () => {
    const { calls } = run(GRANT, grant());
    const at = (c: string): number => calls.lastIndexOf(c);
    expect(at(`PUT /api/migrations/${SECOND}`)).toBeLessThan(at(`DELETE ${COPY}`));
    expect(at(`DELETE ${COPY}`)).toBeLessThan(at(`DELETE /api/migrations/${SECOND}`));
    expect(at(`DELETE /api/migrations/${SECOND}`)).toBeLessThan(at(`DELETE /api/people/${PERSON}`));

    const stuck = run(GRANT, grant({ [`DELETE ${COPY}`]: [500, ''] }));
    expect(stuck.fail).toBe(true);
    expect(stuck.out).toContain('removing the copy at');
    expect(stuck.calls).not.toContain(`DELETE /api/migrations/${SECOND}`);
  });

  it('refuses to take back while a pass is still running', () => {
    const { out, fail, calls } = run(GRANT, grant({ 'q gc-inprogress': [0, '1'] }));
    expect(fail).toBe(true);
    expect(out).toContain("a pass of this section's migrations is still running");
    expect(calls).not.toContain(`DELETE /api/migrations/${SECOND}`);
  });

  it('refuses to take back while a pass of the section is still queued (E2E (managed) #659, #661)', () => {
    const { out, fail, calls } = run(GRANT, grant({ 'q gc-queued': [0, '1'] }));
    expect(fail).toBe(true);
    expect(out).toContain("a pass of this section's migrations is still running or queued");
    expect(calls).not.toContain(`DELETE /api/migrations/${SECOND}`);
  });

  it("takes an earlier run's leftovers back before it adds anything", () => {
    const left = run(GRANT, grant({ 'q gc-people': [[0, PERSON], [0, PERSON]] }));
    const deletes = left.calls.filter((c) => c === `DELETE /api/people/${PERSON}`);
    expect(deletes).toHaveLength(2);
    expect(left.calls.indexOf(`DELETE /api/people/${PERSON}`)).toBeLessThan(left.calls.indexOf('POST /api/people'));
  });
});

// ------------------------------------------------------------- the reconnect --

/** The owner's own account at the demo Nextcloud, and the migration into it. */
const ACCOUNT = '00940000-e29b-41d4-a716-446655440012';
const SOURCE = '00940000-e29b-41d4-a716-446655440011';
const INTO_IT = '00940000-e29b-41d4-a716-446655440013';
/** What it borrows from the section above, which defines them for both. */
const BORROWED = [
  'GC_NC_URL="http://nextcloud/remote.php/dav"',
  `GC_SOURCE_CALENDAR="${SOURCE_CALENDAR}"`,
  ...[
    'gc_app_password',
    'gc_take_app_password_back',
    'gc_source',
    'gc_put_event',
    'gc_settled',
    'gc_remove_copy',
    'gc_take_back',
    'gc_migration',
  ].map(defined),
].join('\n');
const reconnected = (over: Api) => run(`${BORROWED}\n${RECONNECT}`, reconnect(over));

/** *Accounts*, with what stands on the owner's account and on the source's. */
const accounts = (onIt: readonly string[], onTheSource: readonly string[] = []) => {
  const standing = (categories: readonly string[]) =>
    categories.map((category) => ({ mappingId: INTO_IT, category, side: 'target', domains: ['calendar'] }));
  return {
    connections: [
      { id: SOURCE, role: 'source', standingFailures: standing(onTheSource) },
      { id: ACCOUNT, role: 'target', standingFailures: standing(onIt) },
    ],
  };
};
const LISTS: readonly Answer[] = [[200, accounts(['auth_expired'])], [200, accounts([])]];

/** What the owner writes, which no other run's report says, and the reference on that failure's line. */
const WORDS = `Smoke report ${MAIL_RUN}`;
const REFERENCE = '9f8e7d6c';
/** The facts as the form shows them for the page of a migration whose sign-in ended (`reportFactLines`). */
const FACTS = [
  `Page: /mappings/${INTO_IT}`,
  `Reference: ${REFERENCE}`,
  'Category: auth_expired',
  `Organisation: ${TENANT}`,
  'Role: owner',
  'Organisation status: active',
  `Migration: ${INTO_IT}, active`,
  `Data type calendar: failed, auth_expired, target side, reference ${REFERENCE}`,
  `Reference match: the current failure of calendar on migration ${INTO_IT}`,
  'Browser: curl/8.5.0',
];
/** The mail it becomes, as the catcher hands it over: each line ends as mail's lines do. */
const reportMail = (over: Record<string, unknown> = {}) => ({
  ID: 'mail-1',
  To: [{ Name: '', Address: 'support@example.test' }],
  ReplyTo: [{ Name: '', Address: REPORTER }],
  Subject: `Ownpace: ${WORDS}`,
  Text: [WORDS, '', '---', ...FACTS, `Reply to: ${REPORTER} (sign-in address)`, 'Report reference: 0a1b2c3d', ''].join('\r\n'),
  Attachments: [{ PartID: '2', FileName: 'screenshot.png', ContentType: 'image/png', Size: PICTURE_BYTES }],
  ...over,
});

/** The whole of it, as it is built. */
function reconnect(over: Api = {}): Api {
  return {
    'q gc-reference': [0, REFERENCE],
    'GET /api/me': [200, { userId: SUBJECT, email: REPORTER }],
    'GET web /api/problem-reports/preview': [200, { to: { kind: 'mail' }, lines: FACTS }],
    'POST web /api/problem-reports': [201, { reference: '0a1b2c3d' }],
    'mail found': [200, { messages_count: 1, messages: [reportMail()] }],
    'mail read': [200, reportMail()],
    'mail picture': [200, 'as it was sent'],
    'mail DELETE': [200, 'ok'],
    'q gc-running': [[0, ''], [0, INTO_IT]],
    'q gc-inprogress': [0, '0'],
    'q gc-queued': [0, '0'],
    'q gc-copies': [[0, ''], [0, COPY]],
    'q gc-mappings': [[0, ''], [0, INTO_IT]],
    'q gc-connections': [[0, ''], [0, ACCOUNT]],
    'q gc-people': [0, ''],
    'q gc-state': [[0, 'active in_progress'], [0, 'active completed']],
    'q gc-ended': [[0, 'completed - -'], [0, 'failed auth_expired target']],
    'q gc-copied': [[0, '0'], [0, '1']],
    'POST /api/connections': [201, { id: ACCOUNT, ok: true }],
    'POST /api/migrations': [201, { id: INTO_IT, status: 'paused' }],
    [`POST /api/migrations/${INTO_IT}/start`]: [200, { status: 'active' }],
    [`POST /api/migrations/${INTO_IT}/sync`]: [202, { success: true, runId: BROKEN }],
    'GET /api/connections': LISTS,
    [`PUT /api/connections/${ACCOUNT}/credentials`]: [200, { ok: true, rotated: true, resumed: [{ mappingId: INTO_IT, runId: 'r' }], notResumed: [] }],
    'GET /ocs/v2.php/core/getapppassword': [200, { ocs: { data: { apppassword: APP_PASSWORD } } }],
    'DELETE /ocs/v2.php/core/apppassword': [200, ''],
    'PUT the event': [201, ''],
    'DELETE the event': [204, ''],
    [`PROPFIND ${SOURCE_CALENDAR}`]: [[207, ''], [207, `<d:href>${SOURCE_CALENDAR}openmig-gate-journey-20261230-120000-7-owner.ics</d:href>`]],
    [`PUT /api/migrations/${INTO_IT}`]: [200, {}],
    [`DELETE ${COPY}`]: [204, ''],
    [`DELETE /api/migrations/${INTO_IT}`]: [200, {}],
    [`DELETE /api/connections/${ACCOUNT}`]: [200, {}],
    ...over,
  };
}

describe('the gate walks an account its owner reconnects (0094 T5)', () => {
  it('passes against a stack that answers as it is built', () => {
    expect(RECONNECT.length).toBeGreaterThan(6000);
    const { out, fail } = reconnected({});
    expect(fail, out).toBe(false);
    for (const said of [
      "the owner's account is saved, and the first pass of a migration into it completed",
      "the account's password stopped working: the pass says the sign-in ended there, and Accounts says it of that account and of no other",
      `the owner reported it from that page with a picture of ${PICTURE_BYTES} bytes: support has their words, every fact the form showed, an address to answer to, and the picture as it was`,
      'the owner replaced it: Accounts says no more that a sign-in ended, the migration carried on, and what was waiting is copied',
      'the copies the passes made, the migration, the account and the event are taken back',
    ]) {
      expect(out).toContain(said);
    }
  });

  it('gives both passwords on stdin alone, prints neither, and saves the account for nobody else', () => {
    const { argv, stdin, out } = reconnected({});
    const sent = stdin.split('\n').filter((l) => l.includes('"values":')).map((l) => JSON.parse(l) as { values: Record<string, string>; forPerson?: string });
    expect(sent.map((b) => b.values.password)).toEqual([APP_PASSWORD, TARGET_PASSWORD]);
    expect(sent[0]).not.toHaveProperty('forPerson');
    expect(argv).not.toContain(APP_PASSWORD);
    expect(argv).not.toContain(TARGET_PASSWORD);
    expect(out).not.toContain(APP_PASSWORD);
    expect(out).not.toContain(TARGET_PASSWORD);
    const made = argv.split('\n').find((l) => l.includes('"targetConnectionId"'));
    expect(JSON.parse(made!)).toMatchObject({ targetConnectionId: ACCOUNT, targetConfig: { password: '' } });
  });

  it('takes the password back before Sync now, with something to write, and tells the job check of that one job', () => {
    const { calls, out } = run(`${BORROWED}\n${RECONNECT}\necho "to fail: \${BROKEN_ON_PURPOSE:-none}"`, reconnect());
    const at = (c: string): number => calls.indexOf(c);
    expect(at('PUT the event')).toBeLessThan(at('DELETE /ocs/v2.php/core/apppassword'));
    expect(at('DELETE /ocs/v2.php/core/apppassword')).toBeLessThan(at(`POST /api/migrations/${INTO_IT}/sync`));
    expect(at('GET /api/connections')).toBeGreaterThan(at('q gc-ended'));
    expect(out).toContain(`to fail: ${BROKEN}`);
  });

  it.each<[string, Api, string]>([
    ['the account is not saved', { 'POST /api/connections': [200, { ok: false, reason: 'no' }] }, "the owner's account at the demo Nextcloud could not be saved"],
    ['its first pass fails', { 'q gc-state': [0, 'active failed'] }, "the first pass into the owner's account did not complete"],
    [
      'the pass that is refused reads as finished',
      { 'q gc-ended': [0, 'completed - -'] },
      "a pass that the owner's account no longer lets in did not say that the sign-in there had ended",
    ],
    [
      'the app password cannot be taken back',
      { 'DELETE /ocs/v2.php/core/apppassword': [[403, ''], [200, '']] },
      "a pass that the owner's account no longer lets in did not say that the sign-in there had ended",
    ],
    ['Accounts says nothing of it', { 'GET /api/connections': [200, accounts([])] }, "Accounts did not say which account's sign-in had ended"],
    [
      'Accounts blames the old account as well',
      { 'GET /api/connections': [200, accounts(['auth_expired'], ['auth_expired'])] },
      "Accounts did not say which account's sign-in had ended",
    ],
    [
      'the new password is not taken',
      { [`PUT /api/connections/${ACCOUNT}/credentials`]: [200, { ok: false, rotated: false }] },
      'an account that was reconnected did not carry its migration on',
    ],
    [
      'it is taken and the migration does not carry on',
      { [`PUT /api/connections/${ACCOUNT}/credentials`]: [200, { ok: true, rotated: true, resumed: [], notResumed: [{ mappingId: INTO_IT }] }] },
      'an account that was reconnected did not carry its migration on',
    ],
    [
      'Accounts goes on saying it',
      { 'GET /api/connections': [200, accounts(['auth_expired'])] },
      'Accounts went on saying that a sign-in had ended after the account was reconnected',
    ],
    ['what waited is not copied', { 'q gc-copied': [0, '0'] }, "what waited for the owner's new password was not copied once the account was reconnected"],
  ])('fails when %s, and still takes everything back', (_what, over, said) => {
    const { out, fail, calls } = reconnected(over);
    expect(fail, out).toBe(true);
    expect(out).toContain(said);
    expect(calls).toContain(`DELETE /api/connections/${ACCOUNT}`);
    expect(calls).toContain('DELETE /ocs/v2.php/core/apppassword');
    expect(calls).toContain('DELETE the event');
  });

  it('reports the failure where a browser would, while it stands, in words no other run sent', () => {
    const { calls, argv, stdin, leftInTmp } = reconnected({});
    const at = (c: string): number => calls.indexOf(c);
    expect(at('GET web /api/problem-reports/preview')).toBeGreaterThan(at('q gc-ended'));
    expect(at('POST web /api/problem-reports')).toBeGreaterThan(at('GET web /api/problem-reports/preview'));
    expect(at('POST web /api/problem-reports')).toBeLessThan(at(`PUT /api/connections/${ACCOUNT}/credentials`));
    // The same page, reference and category are asked about first and then reported.
    expect(argv).toContain(`preview?page=/mappings/${INTO_IT}&reference=${REFERENCE}&category=auth_expired`);
    const sent = JSON.parse(stdin.split('\n').find((l) => l.includes('"screenshot"'))!) as Record<string, unknown> & { screenshot: { data: string } };
    expect(sent).toMatchObject({ description: WORDS, page: `/mappings/${INTO_IT}`, reference: REFERENCE, category: 'auth_expired' });
    const picture = Buffer.from(sent.screenshot.data, 'base64');
    expect(picture.byteLength).toBe(PICTURE_BYTES);
    expect(picture.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    // One mail goes again, by its id, and nothing stays on the machine.
    expect(calls.filter((c) => c === 'mail DELETE')).toHaveLength(1);
    expect(JSON.parse(stdin.split('\n').find((l) => l.includes('"IDs"'))!)).toEqual({ IDs: ['mail-1'] });
    expect(leftInTmp).toEqual([]);
  });

  it('sends a picture as large as the form takes, unless it is told another size', () => {
    const limit = /^export const MAX_SCREENSHOT_BYTES = ([\d* ]+);$/m.exec(readFileSync(join(dirname(SMOKE), '..', '..', 'apps/api/src/problem-report.ts'), 'utf8'))![1]!;
    const bytes = limit.split('*').reduce((n, f) => n * Number(f.trim()), 1);
    expect(RECONNECT).toContain(`RC_PICTURE_BYTES="\${RC_PICTURE_BYTES:-${bytes}}"`);
  });

  it.each<[string, Api, string]>([
    [
      'the form does not know the failure on its page',
      { 'GET web /api/problem-reports/preview': [200, { to: { kind: 'mail' }, lines: [...FACTS.slice(0, 5), 'Facts: could not be read [ref 0a1b2c3d]'] }] },
      "the form's facts were answered 200, and do not name the failure on its page",
    ],
    ['the front refuses the picture', { 'POST web /api/problem-reports': [413, 'too large'] }, 'the report was answered 413: too large'],
    ['no mail comes', { 'mail found': [200, { messages_count: 0, messages: [] }] }, 'the report was taken, and no such mail came within 20s'],
    [
      'the mail leaves a fact out',
      { 'mail read': [200, reportMail({ Text: [WORDS, '---', ...FACTS.filter((l) => !l.startsWith('Reference match'))].join('\r\n') })] },
      `the mail leaves out a line the form showed: Reference match: the current failure of calendar on migration ${INTO_IT}`,
    ],
    ['the app does not say who is signed in', { 'GET /api/me': [401, { error: 'not_signed_in' }] }, 'the app does not say who is signed in: it answered 401'],
    ['nobody can be answered', { 'mail read': [200, reportMail({ ReplyTo: [] })] }, 'an answer to that mail would not go to who reported it'],
    [
      'somebody else would be answered',
      { 'mail read': [200, reportMail({ ReplyTo: [{ Name: '', Address: DEMO_OWNER }] })] },
      'an answer to that mail would not go to who reported it',
    ],
    ['it went to who reported it', { 'mail read': [200, reportMail({ To: [{ Name: '', Address: REPORTER }] })] }, 'that mail went to who reported it, or to nobody'],
    ['the mail cannot be read', { 'mail read': [404, ''] }, 'that mail came, and could not be read'],
    ['the picture is not on it', { 'mail read': [200, reportMail({ Attachments: [] })] }, `the picture of ${PICTURE_BYTES} bytes did not arrive as it was`],
    ['the picture is another', { 'mail picture': [200, 'something else'] }, `the picture of ${PICTURE_BYTES} bytes did not arrive as it was`],
    ['the picture cannot be read', { 'mail picture': [404, ''] }, `the picture of ${PICTURE_BYTES} bytes did not arrive as it was`],
    ['that mail stays', { 'mail DELETE': [400, ''] }, 'that mail could not be taken back'],
  ])('fails when %s, and goes on with the account all the same', (_what, over, said) => {
    const { out, fail, calls, leftInTmp } = reconnected(over);
    expect(fail, out).toBe(true);
    expect(out).toContain('a problem that somebody reported did not reach support as they sent it');
    expect(out).toContain(said);
    // The rest of the section is about something else, and is walked as before.
    expect(out).toContain('the owner replaced it: Accounts says no more that a sign-in ended');
    expect(calls).toContain(`DELETE /api/connections/${ACCOUNT}`);
    expect(leftInTmp).toEqual([]);
  });

  it('never hands the catcher an empty id, which it reads as every mail it holds', () => {
    const { calls, out } = reconnected({ 'mail found': [200, { messages: [{ ...reportMail(), ID: '' }] }] });
    expect(out).toContain('that mail came, and could not be read');
    expect(calls).not.toContain('mail DELETE');
  });

  it('reads another cause on that account as no sign-in that ended', () => {
    const { fail, out } = reconnected({ 'GET /api/connections': [200, accounts(['target_refused'])] });
    expect(fail).toBe(true);
    expect(out).toContain("that the sign-in ended for this migration: '0 0' time(s)");
  });
});

// ------------------------------------------------------------ the invitation --

/** The invitation's row on the Team page, and the mail it became. */
const INVITATION = '01560000-e29b-41d4-a716-446655440001';
const MEMBERS = `/api/tenants/${TENANT}/members`;
/** Where the mail sends them: the sign-in page, with their own address behind it to fill in (`memberInvitedEvent`). */
const SIGN_IN = `https://app.example.test/login?locale=en#register=${encodeURIComponent(INVITEE)}`;
const invitationMail = (over: Record<string, unknown> = {}) => ({
  ID: 'mail-2',
  To: [{ Name: '', Address: INVITEE }],
  Subject: `Ownpace — ${REPORTER} invites you to Demo Tenant B`,
  Text: [
    `You are invited to join this organisation on Ownpace. The invitation is from: ${REPORTER}`,
    `Sign in here: ${SIGN_IN}`,
    `Use this email address: ${INVITEE}`,
    'its privacy policy says why, and for how long: https://www.example.test/privacy.html',
  ].join('\r\n'),
  ...over,
});
const team = (...rows: ReadonlyArray<Record<string, unknown>>): Answer => [
  200,
  { members: [{ id: 'the-owner', email: REPORTER, role: 'owner', status: 'active' }, ...rows] },
];
const offered = { tenantId: TENANT, name: 'Demo Tenant B', role: 'admin', invitedBy: { email: REPORTER } };

/** The whole of it, as it is built. The owner asks who they are first, and the person invited after that. */
function invite(over: Api = {}): Api {
  return {
    'GET /api/me': [
      [200, { userId: SUBJECT, email: REPORTER, invitations: [] }],
      [200, { userId: 'the-invitee', email: INVITEE, invitations: [offered] }],
      [200, { userId: 'the-invitee', email: INVITEE, invitations: [] }],
    ],
    [`POST ${MEMBERS}`]: [[201, { id: INVITATION, status: 'invited', notified: 'sent' }], [409, { error: 'already_invited' }]],
    [`POST ${MEMBERS}/${INVITATION}/resend`]: [429, { error: 'too_soon' }],
    [`POST /api/invitations/${TENANT}/accept`]: [200, { tenantId: TENANT }],
    [`GET ${MEMBERS}`]: [team({ id: INVITATION, email: INVITEE, role: 'admin', status: 'active' }), [403, { error: 'no_membership' }], team()],
    [`DELETE ${MEMBERS}/${INVITATION}`]: [200, { removed: true }],
    'mail found': [200, { messages: [invitationMail()] }],
    'mail read': [200, invitationMail()],
    ...over,
  };
}

describe('the gate walks an invitation, from the button to the way out (0156 T3)', () => {
  it('passes against a stack that answers as it is built', () => {
    expect(INVITE.length).toBeGreaterThan(5000);
    const { out, fail, sql } = run(INVITE, invite());
    expect(fail, out).toBe(false);
    for (const said of [
      "the mail reached who was invited, in the inviter's name, and signs nobody in",
      'inviting them twice is refused, and so is sending it again right away',
      'they were offered it with who invited them, joined it, and the Team page has them as an admin',
      'the owner took them out: that organisation is shut to them, and offered no more',
    ]) {
      expect(out).toContain(said);
    }
    // Their row goes first and last, whatever became of the rest.
    const deletes = sql.filter((s) => s.startsWith('DELETE FROM tenant_member'));
    expect(deletes).toHaveLength(2);
    for (const s of deletes) expect(s).toContain(`tenant_id = '${TENANT}' AND email = '${INVITEE}'`);
  });

  it('invites them as an admin, and never as an owner', () => {
    const { argv } = run(INVITE, invite());
    const bodies = argv.split('\n').filter((l) => l.startsWith('{"email"')).map((l) => JSON.parse(l) as unknown);
    expect(bodies).toEqual([{ email: INVITEE, role: 'admin' }, { email: INVITEE, role: 'admin' }]);
  });

  const MAIL_WRONG = "the invitation's mail does not say who invited, or with which address to sign in, or a link in it holds more than that address";
  it.each<[string, Api, string]>([
    ['the invitation is refused', { [`POST ${MEMBERS}`]: [403, { error: 'not_permitted' }] }, 'an owner could not invite somebody by mail'],
    [
      'it stands and the mail did not go',
      { [`POST ${MEMBERS}`]: [[201, { id: INVITATION, status: 'invited', notified: 'failed' }], [409, {}]] },
      'an owner could not invite somebody by mail',
    ],
    ['nobody gets the mail', { 'mail found': [200, { messages: [] }] }, 'who was invited did not get one mail about it within 20s'],
    [
      'two mails come of one press',
      { 'mail found': [200, { messages: [invitationMail(), invitationMail({ ID: 'mail-3' })] }] },
      'who was invited did not get one mail about it within 20s',
    ],
    ['the mail names nobody', { 'mail read': [200, invitationMail({ Subject: 'Ownpace — you are invited to Demo Tenant B' })] }, MAIL_WRONG],
    ['it does not say which address', { 'mail read': [200, invitationMail({ Text: `Sign in here: ${SIGN_IN}` })] }, MAIL_WRONG],
    ['its link does not fill the address in', { 'mail read': [200, invitationMail({ Text: `With ${INVITEE}: https://app.example.test/login` })] }, MAIL_WRONG],
    [
      'its link fills in somebody else',
      { 'mail read': [200, invitationMail({ Text: `With ${INVITEE}: https://app.example.test/login#register=${encodeURIComponent(DEMO_OWNER)}` })] },
      MAIL_WRONG,
    ],
    [
      'a link in it signs in',
      { 'mail read': [200, invitationMail({ Text: `With ${INVITEE}: ${SIGN_IN} or https://app.example.test/join?token=c2VjcmV0c2VjcmV0c2VjcmV0` })] },
      MAIL_WRONG,
    ],
    [
      'they can be invited twice',
      { [`POST ${MEMBERS}`]: [201, { id: INVITATION, status: 'invited', notified: 'sent' }] },
      'somebody could be invited twice, or mailed twice in a row',
    ],
    [
      'they can be mailed twice in a row',
      { [`POST ${MEMBERS}/${INVITATION}/resend`]: [200, { id: INVITATION, notified: 'sent' }] },
      'somebody could be invited twice, or mailed twice in a row',
    ],
    [
      'the app offers them nothing',
      { 'GET /api/me': [[200, { email: REPORTER }], [200, { email: INVITEE, invitations: [] }]] },
      'who was invited by mail could not join',
    ],
    [
      'the app does not say who invited them',
      { 'GET /api/me': [[200, { email: REPORTER }], [200, { email: INVITEE, invitations: [{ ...offered, invitedBy: undefined }] }]] },
      'who was invited by mail could not join',
    ],
    ['they cannot join', { [`POST /api/invitations/${TENANT}/accept`]: [404, { error: 'not_found' }] }, 'who was invited by mail could not join'],
    [
      'the Team page still has them as invited',
      { [`GET ${MEMBERS}`]: team({ id: INVITATION, email: INVITEE, role: 'admin', status: 'invited' }) },
      'who was invited by mail could not join',
    ],
    ['they cannot be taken out', { [`DELETE ${MEMBERS}/${INVITATION}`]: [500, { error: 'remove_failed' }] }, 'somebody who was taken out of an organisation could still get in'],
    [
      'they still get in after it',
      { [`GET ${MEMBERS}`]: [team({ id: INVITATION, email: INVITEE, role: 'admin', status: 'active' }), team(), team()] },
      'somebody who was taken out of an organisation could still get in',
    ],
  ])('fails when %s, and leaves no row behind', (_what, over, said) => {
    const { out, fail, sql } = run(INVITE, invite(over));
    expect(fail, out).toBe(true);
    expect(out).toContain(said);
    expect(sql.filter((s) => s.startsWith('DELETE FROM tenant_member'))).toHaveLength(2);
  });
});

// ------------------------------------------------------- an account that is full --

/** This run's own new account at the demo Nextcloud, as it is saved, and the migration into it. */
const FULL_ACCOUNT = '01100000-e29b-41d4-a716-446655440012';
const FULL_SOURCE = '01100000-e29b-41d4-a716-446655440011';
const INTO_FULL = '01100000-e29b-41d4-a716-446655440013';
/** The two accounts that an earlier run left there. */
const EARLIER = ['openmig-gate-full-20261230-120000-7-old', 'openmig-gate-full-20261230-120000-7-new'] as const;
const PASSES = Array.from({ length: 8 }, (_, n) => `0110aaaa-e29b-41d4-a716-44665544000${n + 1}`);
const filledUp = (over: Api = {}, after = '') =>
  run(['GC_NC_URL="http://nextcloud/remote.php/dav"', ...['gc_settled', 'rc_send'].map(defined), FULL, after].join('\n'), full(over));
const saysFull = (onIt: readonly string[], onTheSource: readonly string[] = []) => {
  const standing = (categories: readonly string[]) => categories.map((category) => ({ mappingId: INTO_FULL, category, side: 'target', domains: ['file'] }));
  return {
    connections: [
      { id: FULL_SOURCE, role: 'source', standingFailures: standing(onTheSource) },
      { id: FULL_ACCOUNT, role: 'target', standingFailures: standing(onIt) },
    ],
  };
};
const toldBy = (n: number) => ({
  messages: [
    { ID: 'first', Subject: 'Ownpace — de eerste kopie is klaar', To: [{ Address: DEMO_OWNER }] },
    ...Array.from({ length: n }, (_, i) => ({ ID: `m${i}`, Subject: 'Ownpace — een migratie blijft mislukken', To: [{ Address: DEMO_OWNER }] })),
    { ID: 'finished', Subject: 'Ownpace — de migratie is afgerond', To: [{ Address: DEMO_OWNER }] },
  ],
});
/** What that last mail says, in the language of the organisation. */
const finishedMail = (said = '1 item is niet gekopieerd. In het rapport staat welk, en waarom.'): Answer => [
  200,
  { ID: 'finished', Text: `Migratie: gate: full account\n\nDeze migratie is afgerond.\n\n${said}\n\nZeg het oude account nog niet op.` },
];
/** The report of the migration, once it is finished. */
const reported = (over: Record<string, unknown> = {}): Answer => [
  200,
  {
    report: {
      lifecycle: 'done',
      verdict: 'complete_with_items_not_copied',
      notCopied: [{ domain: 'file', category: 'target_full', count: 1, items: [{ name: 'letter-3.txt', place: 'letters' }] }],
      ...over,
    },
    markdown: '# Migration completion report',
  },
];
/** The check of it, once it is over: whether it passed, and what it counted at the old account. */
const checked = (passed: boolean, files: number): Answer => [
  200,
  { state: 'done', report: { [INTO_FULL]: { canProceedToCutover: passed, files: { status: passed ? 'WARN' : 'FAIL', sourceCount: files, targetCount: 9 } } } },
];
const CHECKING: Answer = [200, { state: 'running' }];
const REFUSED: Answer = [409, { error: 'finish_refused', message: '2 item(s) could not be copied', code: 'unresolved_failures' }];
const FINISHED: Answer = [200, { status: 'ok', action: 'finish', mappingId: INTO_FULL }];
const ALREADY: Answer = [200, { status: 'ok', action: 'finish', alreadyDone: true }];
/** The migration's page: the letters that wait for somebody to decide, and those still being tried. */
const lists = (waiting: readonly number[], tried: readonly number[], category = 'target_full') => {
  const rows = (letters: readonly number[]) => letters.map((n) => ({ naturalKeyHash: `hash-${n}`, displayName: `letter-${n}.txt`, category }));
  return { [INTO_FULL]: { needsDecision: rows(waiting), retrying: rows(tried) } };
};
const THREE: Answer = [200, lists([2, 3], [4])];
const NO_ROOM: Answer = [0, 'failed target_full target'];
const DONE: Answer = [0, 'completed - -'];

/** The whole of it, as it is built. */
function full(over: Api = {}): Api {
  return {
    'q gc-running': [[0, ''], [0, INTO_FULL]],
    'q gc-inprogress': [0, '0'],
    'q gc-queued': [0, '0'],
    'q gc-mappings': [[0, ''], [0, INTO_FULL]],
    'q gc-connections': [[0, ''], [0, FULL_ACCOUNT]],
    'q gc-state': [[0, 'active in_progress'], [0, 'active completed']],
    'q gc-ended': [NO_ROOM, NO_ROOM, NO_ROOM, NO_ROOM, NO_ROOM, DONE, DONE, DONE],
    'q fu-over': [0, 'over'],
    'q fu-held': [0, '0'],
    'occ user:add --password-from-env <full>-old': [0, 'made'],
    'occ user:add --password-from-env <full>-new': [0, 'made'],
    'occ user:setting <full>-new files quota 0 B': [0, ''],
    'occ user:setting <full>-new files quota none': [0, ''],
    'occ user:list --output=json': [[0, { admin: 'admin', 'tenant-b-source': 's' }], [0, { admin: 'admin', [EARLIER[0]]: 'old', [EARLIER[1]]: 'new' }]],
    'occ user:delete <full>-old': [0, 'gone'],
    'occ user:delete <full>-new': [0, 'gone'],
    'MKCOL <full>-old/letters': [201, ''],
    ...Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`PUT <full>-old/letters/letter-${n}.txt`, [201, ''] as Answer])),
    ...Object.fromEntries([1, 2, 4].map((n) => [`GET <full>-new/letter-${n}.txt`, [200, 'as it was'] as Answer])),
    'GET <full>-new/letter-3.txt': [404, 'none'],
    'GET <full>-new/letter-5.txt': [404, 'none'],
    'POST /api/connections': [201, { id: FULL_ACCOUNT, ok: true }],
    'POST /api/migrations': [201, { id: INTO_FULL, status: 'paused' }],
    [`POST /api/migrations/${INTO_FULL}/start`]: [200, { status: 'active' }],
    [`POST /api/migrations/${INTO_FULL}/sync`]: PASSES.map((runId): Answer => [202, { success: true, runId }]),
    'GET /api/connections': [[200, saysFull(['target_full'])], [200, saysFull([])]],
    [`GET /api/migrations/${INTO_FULL}/failures`]: [THREE, THREE, [200, lists([2], [4])], [200, lists([], [])]],
    [`POST /api/migrations/${INTO_FULL}/failures/hash-3/accept`]: [200, { status: 'ok', action: 'accept' }],
    [`POST /api/migrations/${INTO_FULL}/verify/start`]: [202, { state: 'running' }],
    [`GET /api/migrations/${INTO_FULL}/verify/report`]: [CHECKING, checked(true, 3)],
    [`POST /api/migrations/${INTO_FULL}/finish`]: [REFUSED, FINISHED, ALREADY],
    [`GET /api/migrations/${INTO_FULL}/completion-report`]: reported(),
    'mail found': [200, toldBy(1)],
    'mail read': finishedMail(),
    [`PUT /api/migrations/${INTO_FULL}`]: [200, {}],
    [`DELETE /api/migrations/${INTO_FULL}`]: [200, {}],
    [`DELETE /api/connections/${FULL_ACCOUNT}`]: [200, {}],
    ...over,
  };
}

describe('the gate fills an account up, and makes room again (0110)', () => {
  const GONE = [`DELETE /api/migrations/${INTO_FULL}`, `DELETE /api/connections/${FULL_ACCOUNT}`, 'occ user:delete <full>-old', 'occ user:delete <full>-new'];

  it('passes against a stack that answers as it is built', () => {
    expect(FULL.length).toBeGreaterThan(9000);
    const { out, fail } = filledUp();
    expect(fail, out).toBe(false);
    for (const said of [
      "two accounts of this run's own, and the new one has the old one's first letter",
      'the new account filled up: each pass says so, Accounts says it of that account and of no other, its owners got one mail of it, and the page lists what waits',
      'Finish is refused while two letters wait; the owner left one of the two behind, and the page lists the other alone as waiting',
      'with room again the next pass copied what was still being tried, the one after it what had waited, with nobody pressing anything, and the one left behind stayed behind',
      'checked without the one left behind, and finished by its button: it holds no place, its owners were told that one item was not copied, the report names it with the reason, and what came in afterwards was not copied',
      'both accounts with all that was in them, and the migration, are taken back',
    ]) {
      expect(out).toContain(said);
    }
  });

  it('takes the room away after the first copy, lets the fourth letter in with the fifth pass, gives room once one was left behind, and finishes last', () => {
    const { calls } = filledUp();
    const at = (c: string): number => {
      expect(calls).toContain(c);
      return calls.indexOf(c);
    };
    const passes = calls.flatMap((c, i) => (c === `POST /api/migrations/${INTO_FULL}/sync` ? [i] : []));
    expect(passes).toHaveLength(8);
    const finishes = calls.flatMap((c, i) => (c === `POST /api/migrations/${INTO_FULL}/finish` ? [i] : []));
    expect(finishes).toHaveLength(3);
    const inOrder = [
      at('GET <full>-new/letter-1.txt'),
      at('occ user:setting <full>-new files quota 0 B'),
      at('PUT <full>-old/letters/letter-2.txt'),
      at('PUT <full>-old/letters/letter-3.txt'),
      passes[0]!,
      passes[3]!,
      at('PUT <full>-old/letters/letter-4.txt'),
      passes[4]!,
      finishes[0]!,
      at(`POST /api/migrations/${INTO_FULL}/failures/hash-3/accept`),
      at('occ user:setting <full>-new files quota none'),
      passes[5]!,
      at('GET <full>-new/letter-4.txt'),
      passes[6]!,
      at('GET <full>-new/letter-2.txt'),
      at(`POST /api/migrations/${INTO_FULL}/verify/start`),
      calls.lastIndexOf(`GET /api/migrations/${INTO_FULL}/verify/report`),
      finishes[1]!,
      finishes[2]!,
      at('mail read'),
      at(`GET /api/migrations/${INTO_FULL}/completion-report`),
      at('PUT <full>-old/letters/letter-5.txt'),
      passes[7]!,
      at('GET <full>-new/letter-5.txt'),
    ];
    expect(inOrder).toEqual([...inOrder].sort((a, b) => a - b));
  });

  it('tells the job check of the five passes that are to fail, and of no other', () => {
    const { out } = filledUp({}, 'echo "to fail: ${BROKEN_ON_PURPOSE:-none}"');
    expect(out).toContain(`to fail: ${PASSES.slice(0, 5).join(' ')}\n`);
  });

  it('makes one password for both accounts, hands it over in the environment and on stdin alone, and prints it nowhere', () => {
    const { argv, stdin, out } = filledUp();
    const made = [...stdin.matchAll(/^OC_PASS (.*)$/gm)].map((m) => m[1]!);
    expect(made).toHaveLength(2);
    expect(made[0]).toBe(made[1]);
    expect(made[0]).toMatch(/^[A-Za-z0-9]{20,}-Aa1$/);
    expect(argv).not.toContain(made[0]);
    expect(out).not.toContain(made[0]);
    const [saved, migration] = stdin.split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l) as Record<string, never>);
    expect(saved).toMatchObject({ role: 'target', type: 'nextcloud', values: { url: 'http://nextcloud/remote.php/dav', password: made[0] } });
    const its = (saved as unknown as { values: { username: string } }).values.username;
    expect(its).toMatch(/^openmig-gate-full-\d{8}-\d{6}-\d+-new$/);
    const old = its.replace(/new$/, 'old');
    // Its mails are found by the migration's name, which no other night's has.
    expect(argv).toContain(`query="${old.replace(/-old$/, '')}"`);
    expect(migration).toMatchObject({
      name: `gate: full account ${old.replace(/-old$/, '')}`,
      sourceType: 'webdav',
      sourceConfig: { url: `http://nextcloud/remote.php/dav/files/${old}/letters/`, username: old, password: made[0] },
      targetConnectionId: FULL_ACCOUNT,
      targetConfig: { username: its, password: '' },
      syncConfig: { domains: ['file'] },
    });
  });

  it.each<[string, Api, string]>([
    ['no account is made', { 'occ user:add --password-from-env <full>-new': [1, 'no'] }, "the demo Nextcloud made no accounts of this run's own"],
    ['the old one takes no letter', { 'PUT <full>-old/letters/letter-1.txt': [507, ''] }, "this run's own old account did not take a letter"],
    ['the new one is not saved', { 'POST /api/connections': [200, { ok: false }] }, "this run's own new account could not be saved"],
    ['the migration is not made', { 'POST /api/migrations': [400, { error: 'invalid_body' }] }, 'the migration into the new account could not be made'],
    ['its first pass fails', { 'q gc-state': [0, 'active failed'] }, "the first pass into this run's own new account did not complete"],
    ['the first letter is not there', { 'GET <full>-new/letter-1.txt': [404, 'none'] }, "the first pass into this run's own new account did not complete"],
    ['its quota cannot be set', { 'occ user:setting <full>-new files quota 0 B': [1, 'no'] }, "the demo Nextcloud did not set the quota of this run's own new account"],
    ['a pass into it reads as finished, as until 2026-12-30', { 'q gc-ended': [0, 'completed - -'] }, 'a pass into an account with no room left did not say so'],
    ['the third pass gets through', { 'q gc-ended': [NO_ROOM, NO_ROOM, DONE] }, 'a pass into an account with no room left did not say so'],
    ['the fifth alone gets through', { 'q gc-ended': [NO_ROOM, NO_ROOM, NO_ROOM, NO_ROOM, DONE] }, 'a pass into an account with no room left did not say so'],
    ['a pass gives another cause', { 'q gc-ended': [0, 'failed target_refused target'] }, 'a pass into an account with no room left did not say so'],
    ['a pass does not end', { 'q fu-over': [0, ''] }, 'a pass into an account with no room left did not say so'],
    ['Accounts says nothing of it', { 'GET /api/connections': [200, saysFull([])] }, 'Accounts did not say which account was full'],
    ['Accounts blames the old account as well', { 'GET /api/connections': [200, saysFull(['target_full'], ['target_full'])] }, 'Accounts did not say which account was full'],
    ['nobody is told', { 'mail found': [200, toldBy(0)] }, 'nobody was told that the new account was full'],
    ['its owners get a mail of every pass', { 'mail found': [200, toldBy(3)] }, 'a full account was told more than once'],
    ['the page lists no letter that waits', { [`GET /api/migrations/${INTO_FULL}/failures`]: [200, lists([], [2, 3, 4])] }, "the migration's page did not list what found no room"],
    ['the page gives another reason', { [`GET /api/migrations/${INTO_FULL}/failures`]: [200, lists([2, 3], [4], 'target_refused')] }, "the migration's page did not list what found no room"],
    ['leaving a letter behind is refused', { [`POST /api/migrations/${INTO_FULL}/failures/hash-3/accept`]: [404, { error: 'failure_not_found' }] }, "an item could not be left behind on the migration's page"],
    ['it is taken, and the letter goes on waiting', { [`GET /api/migrations/${INTO_FULL}/failures`]: THREE }, "an item could not be left behind on the migration's page"],
    ['the fourth letter does not arrive', { 'GET <full>-new/letter-4.txt': [404, 'none'] }, 'did not go along once there was some'],
    ['the one that waited does not', { 'GET <full>-new/letter-2.txt': [404, 'none'] }, 'did not go along once there was some'],
    ['it arrives as something else', { 'GET <full>-new/letter-2.txt': [200, 'half a letter'] }, 'did not go along once there was some'],
    ['the one left behind arrives as well', { 'GET <full>-new/letter-3.txt': [200, 'as it was'] }, 'did not go along once there was some'],
    ['whether that one arrived cannot be told', { 'GET <full>-new/letter-3.txt': [401, 'who are you'] }, 'did not go along once there was some'],
    ['the first pass with room fails', { 'q gc-ended': [NO_ROOM, NO_ROOM, NO_ROOM, NO_ROOM, NO_ROOM, NO_ROOM, DONE] }, 'did not go along once there was some'],
    ['Accounts goes on saying it', { 'GET /api/connections': [200, saysFull(['target_full'])] }, 'a new account with room again still reads as full'],
    ['it can be finished over what waits', { [`POST /api/migrations/${INTO_FULL}/finish`]: [FINISHED, ALREADY] }, 'a migration could be finished over what waits for a decision'],
    ['it is refused for another reason', { [`POST /api/migrations/${INTO_FULL}/finish`]: [409, { error: 'finish_refused', code: 'paused' }] }, 'a migration could be finished over what waits for a decision'],
    ['the check counts the one left behind', { [`GET /api/migrations/${INTO_FULL}/verify/report`]: checked(false, 4) }, 'the check of a migration did not leave out what was left behind'],
    ['the check does not pass', { [`GET /api/migrations/${INTO_FULL}/verify/report`]: checked(false, 3) }, 'the check of a migration did not leave out what was left behind'],
    ['the check passes over fewer', { [`GET /api/migrations/${INTO_FULL}/verify/report`]: checked(true, 0) }, 'the check of a migration did not leave out what was left behind'],
    ['no check can be started', { [`POST /api/migrations/${INTO_FULL}/verify/start`]: [409, { error: 'paused' }] }, "the check of it: 'no check: it answered 409'"],
    ['the check fails', { [`GET /api/migrations/${INTO_FULL}/verify/report`]: [200, { state: 'failed' }] }, "the check of it: 'a check that ended as 'failed'"],
    ['the check does not end', { [`GET /api/migrations/${INTO_FULL}/verify/report`]: CHECKING }, "the check of it: 'a check that ended as 'running'"],
    ['nothing waits, and it cannot be finished', { [`POST /api/migrations/${INTO_FULL}/finish`]: REFUSED }, 'a migration with nothing left to decide could not be finished'],
    ['a second press finishes it once more', { [`POST /api/migrations/${INTO_FULL}/finish`]: [REFUSED, FINISHED] }, 'a migration with nothing left to decide could not be finished'],
    ['it is finished, and holds its place', { 'q fu-held': [0, '1'] }, 'a migration with nothing left to decide could not be finished'],
    ['no mail says that it is finished', { 'mail found': [200, { messages: toldBy(1).messages.slice(0, -1) }] }, 'its owners were not told that the migration is finished'],
    ['that mail says nothing of the one', { 'mail read': finishedMail('Alles is goed.') }, 'its owners were not told that the migration is finished'],
    ['that mail counts another number', { 'mail read': finishedMail('3 items zijn niet gekopieerd. In het rapport staat welke, en waarom.') }, 'its owners were not told that the migration is finished'],
    ['the report only counts it, as until 2026-12-30', { [`GET /api/migrations/${INTO_FULL}/completion-report`]: reported({ notCopied: undefined }) }, 'the report of a finished migration did not name what was not copied'],
    ['the report gives another reason', { [`GET /api/migrations/${INTO_FULL}/completion-report`]: reported({ notCopied: [{ category: 'unknown', count: 1, items: [{ name: 'letter-3.txt' }] }] }) }, 'the report of a finished migration did not name what was not copied'],
    ['the report names another item', { [`GET /api/migrations/${INTO_FULL}/completion-report`]: reported({ notCopied: [{ category: 'target_full', count: 1, items: [{ name: 'letter-2.txt' }] }] }) }, 'the report of a finished migration did not name what was not copied'],
    ['the report has it as still running', { [`GET /api/migrations/${INTO_FULL}/completion-report`]: reported({ lifecycle: 'active' }) }, 'the report of a finished migration did not name what was not copied'],
    ['the report cannot be read', { [`GET /api/migrations/${INTO_FULL}/completion-report`]: [500, { error: 'completion_report_failed' }] }, 'the report of a finished migration did not name what was not copied'],
    ['a letter goes along after it', { 'GET <full>-new/letter-5.txt': [200, 'as it was'] }, 'a finished migration went on copying'],
    ['the pass after it does not end', { 'q fu-over': [...Array.from({ length: 7 }, (): Answer => [0, 'over']), [0, '']] }, 'a finished migration went on copying'],
    ['the page goes on listing one', { [`GET /api/migrations/${INTO_FULL}/failures`]: [THREE, THREE, [200, lists([2], [4])]] }, 'a new account with room again still reads as full'],
  ])('fails when %s, and still takes everything back', (_what, over, said) => {
    const { out, fail, calls } = filledUp(over);
    expect(fail, out).toBe(true);
    expect(out).toContain(said);
    for (const gone of GONE) expect(calls, gone).toContain(gone);
    // The accounts go once nothing writes into them any more, and nothing of ours signs in to them.
    expect(calls.lastIndexOf('occ user:delete <full>-new')).toBeGreaterThan(calls.lastIndexOf(`DELETE /api/connections/${FULL_ACCOUNT}`));
  });

  it('reads the mail in English too', () => {
    const english = { messages: [...toldBy(1).messages.slice(0, -1), { ID: 'finished', Subject: 'Ownpace — the migration is finished', To: [{ Address: DEMO_OWNER }] }] };
    const { out, fail } = filledUp({ 'mail found': [200, english], 'mail read': finishedMail('1 item was not copied. The report says which one, and why.') });
    expect(fail, out).toBe(false);
  });

  it('pauses nothing that is finished, which no status update brings back: its take-back goes on to delete it', () => {
    const asked = filledUp().sql.filter((s) => s.includes("AND status <> 'paused'"));
    expect(asked.length).toBeGreaterThan(1);
    for (const query of asked) expect(query).toContain("AND status <> 'done'");
  });

  it("takes an earlier run's accounts and rows back first, and of the accounts its own alone", () => {
    const { calls, argv, fail, out } = filledUp({
      'q gc-mappings': [0, INTO_FULL],
      'q gc-connections': [0, FULL_ACCOUNT],
      'occ user:list --output=json': [0, { admin: 'admin', 'tenant-b-target': 't', [EARLIER[0]]: 'old', [EARLIER[1]]: 'new' }],
    });
    expect(fail, out).toBe(false);
    for (const gone of GONE) expect(calls.indexOf(gone), gone).toBeLessThan(calls.indexOf('occ user:add --password-from-env <full>-old'));
    const deleted = argv.split('\n').filter((l) => l.startsWith('docker ') && l.includes(' user:delete '));
    expect(new Set(deleted.map((l) => l.split(' user:delete ')[1]))).toEqual(new Set(EARLIER));
  });

  it.each<[string, Api, string]>([
    ['a pass is still running', { 'q gc-inprogress': [[0, '0'], [0, '0'], [0, '1']] }, "a pass of this section's migration is still running or queued"],
    ['that Nextcloud does not list its accounts', { 'occ user:list --output=json': [1, 'An unhandled exception'] }, 'the demo Nextcloud did not list its accounts'],
    ['an account cannot be removed', { 'occ user:delete <full>-new': [1, 'no'] }, `removing the account ${EARLIER[1]} at the demo Nextcloud failed`],
  ])('fails its take-back when %s', (_what, over, said) => {
    const { out, fail } = filledUp(over);
    expect(fail, out).toBe(true);
    expect(out).toContain(said);
    expect(out).toContain('the section of the full account could not take back what it added');
  });
});

// ------------------------------------------------- an old account that is tidied --

const TIDY_ACCOUNT = '00190000-e29b-41d4-a716-446655440012';
const TIDY = '00190000-e29b-41d4-a716-446655440013';
const TIDY_LEFT = 'openmig-gate-tidied-20261230-120000-7-old@example.test';
const OLD_ONE = '<tidied>-old@example.test/letters';
const NEW_ONE = '<tidied>-new@example.test/Van%20anna@gmail.com';
const HELPERS = ['gc_settled', 'rc_send', 'fu_occ', 'fu_letter', 'fu_dav', 'fu_pass', 'fu_check', 'fu_take_back'];
const tidied = (over: Api = {}) =>
  run(
    ['GC_NC_URL="http://nextcloud/remote.php/dav"', 'FU_NEXTCLOUD="stack-nextcloud"', ...HELPERS.map(defined), TIDIED].join('\n'),
    tidy(over),
  );

/** What the page of moves asks about, and what the page of deletions does. */
const movedTo = (letters: readonly number[], to = 'archief'): Answer => [
  200,
  { [TIDY]: { open: letters.map((n) => ({ naturalKeyHash: `moved-${n}`, displayName: `letter-${n}.txt`, to })), acknowledged: [] } },
];
const thrownAway = (letters: readonly number[], evidence = 'trashed'): Answer => [
  200,
  { [TIDY]: { confirmed: letters.map((n) => ({ naturalKeyHash: `gone-${n}`, displayName: `letter-${n}.txt`, evidence })), watching: [], acknowledged: [] } },
];
const THERE: Answer = [200, 'as it was'];
const NOT_THERE: Answer = [404, 'none'];
const QUEUED: Answer = [202, { queued: true, receipt: { state: 'queued' } }];
const receipt = (state: string, more: Record<string, unknown> = {}): Answer => [200, { state, ...more }];
const BINNED = [receipt('queued'), receipt('applied', { kind: 'binned' })];
/** The four times the section looks into the new account: copied, tidied, answered, and a pass later. */
const looks = (...there: readonly boolean[]): readonly Answer[] => there.map((is) => (is ? THERE : NOT_THERE));
const found = (passed: boolean, files: number): Answer => [
  200,
  { state: 'done', report: { [TIDY]: { canProceedToCutover: passed, files: { sourceCount: files } } } },
];

function tidy(over: Api = {}): Api {
  const door = `/api/migrations/${TIDY}`;
  return {
    'q gc-running': [[0, ''], [0, TIDY]],
    'q gc-inprogress': [0, '0'],
    'q gc-queued': [0, '0'],
    'q gc-mappings': [[0, ''], [0, TIDY]],
    'q gc-connections': [[0, ''], [0, TIDY_ACCOUNT]],
    'q gc-state': [[0, 'active in_progress'], [0, 'active completed']],
    'q gc-ended': [0, 'completed - -'],
    'q fu-over': [0, 'over'],
    'occ user:add --password-from-env <tidied>-old@example.test': [0, 'made'],
    'occ user:add --password-from-env <tidied>-new@example.test': [0, 'made'],
    'occ user:list --output=json': [[0, { admin: 'admin', 'openmig-gate-full-20261230-120000-7-old': 'not this section’s' }], [0, { admin: 'admin', [TIDY_LEFT]: 'old' }]],
    'occ user:delete <tidied>-old@example.test': [0, 'gone'],
    ...Object.fromEntries(['/', '/post', '/post/2026', '/archief'].map((folder) => [`MKCOL ${OLD_ONE}${folder}`, [201, ''] as Answer])),
    ...Object.fromEntries([1, 2, 3, 4, 5].map((n) => [`PUT ${OLD_ONE}/post/2026/letter-${n}.txt`, [201, ''] as Answer])),
    ...Object.fromEntries([2, 3].map((n) => [`MOVE ${OLD_ONE}/post/2026/letter-${n}.txt`, [201, ''] as Answer])),
    ...Object.fromEntries([4, 5].map((n) => [`DELETE ${OLD_ONE}/post/2026/letter-${n}.txt`, [204, ''] as Answer])),
    [`GET ${NEW_ONE}/post/2026/letter-1.txt`]: THERE,
    [`GET ${NEW_ONE}/post/2026/letter-2.txt`]: looks(true, true, false),
    [`GET ${NEW_ONE}/archief/letter-2.txt`]: looks(false, true),
    [`GET ${NEW_ONE}/post/2026/letter-3.txt`]: THERE,
    [`GET ${NEW_ONE}/archief/letter-3.txt`]: looks(false, true),
    [`GET ${NEW_ONE}/post/2026/letter-4.txt`]: looks(true, true, false),
    [`GET ${NEW_ONE}/post/2026/letter-5.txt`]: THERE,
    'POST /api/connections': [201, { id: TIDY_ACCOUNT, ok: true }],
    'POST /api/migrations': [201, { id: TIDY, status: 'paused' }],
    [`POST ${door}/start`]: [200, { status: 'active' }],
    [`POST ${door}/sync`]: [[202, { runId: PASSES[0] }], [202, { runId: PASSES[1] }]],
    [`GET ${door}/moves`]: [movedTo([2, 3]), movedTo([2, 3]), movedTo([3]), movedTo([])],
    [`GET ${door}/deletions`]: [thrownAway([4, 5]), thrownAway([4, 5]), thrownAway([5]), thrownAway([])],
    [`POST ${door}/moves/moved-2/apply`]: QUEUED,
    [`GET ${door}/moves/moved-2/receipt`]: BINNED,
    [`POST ${door}/moves/moved-3/keep`]: [200, { status: 'ok', action: 'keep' }],
    [`POST ${door}/deletions/gone-4/apply`]: QUEUED,
    [`GET ${door}/deletions/gone-4/receipt`]: BINNED,
    [`POST ${door}/deletions/gone-5/keep`]: [200, { status: 'ok', action: 'keep' }],
    [`POST ${door}/verify/start`]: [202, { state: 'running' }],
    [`GET ${door}/verify/report`]: [[200, { state: 'running' }], found(true, 5)],
    [`PUT ${door}`]: [200, {}],
    [`DELETE ${door}`]: [200, {}],
    [`DELETE /api/connections/${TIDY_ACCOUNT}`]: [200, {}],
    ...over,
  };
}

describe('the gate tidies an old account, and its owner answers what is asked (0179 T11)', () => {
  const door = `/api/migrations/${TIDY}`;
  const TAKEN = [`DELETE ${door}`, `DELETE /api/connections/${TIDY_ACCOUNT}`, 'occ user:delete <tidied>-old@example.test'];

  it('passes against a stack that answers as it is built', () => {
    expect(TIDIED.length).toBeGreaterThan(9000);
    const { out, fail } = tidied();
    expect(fail, out).toBe(false);
    for (const said of [
      'two accounts with a mail address for a name, and five letters from two folders deep in the one are in a folder of the other',
      'two letters moved in the old account and two were deleted there: the next pass copied the two to their new place and removed nothing, and the owner is asked about all four',
      "of the four the owner had two removed and kept two: the worker put those two in the new account's bin, and left the others",
      'the pass after that brought nothing back and asked nothing again, and the check finds all five that are there',
      'both accounts with all that was in them, and the migration, are taken back',
    ]) {
      expect(out).toContain(said);
    }
  });

  it('tidies after the first copy, asks before it answers, answers each once, and looks again after another pass', () => {
    const { calls } = tidied();
    const at = (c: string): number => {
      expect(calls.filter((x) => x === c), c).toHaveLength(1);
      return calls.indexOf(c);
    };
    const passes = calls.flatMap((c, i) => (c === `POST ${door}/sync` ? [i] : []));
    expect(passes).toHaveLength(2);
    const inOrder = [
      at(`POST ${door}/start`),
      calls.indexOf(`GET ${NEW_ONE}/post/2026/letter-5.txt`),
      at(`MOVE ${OLD_ONE}/post/2026/letter-2.txt`),
      at(`MOVE ${OLD_ONE}/post/2026/letter-3.txt`),
      at(`DELETE ${OLD_ONE}/post/2026/letter-4.txt`),
      at(`DELETE ${OLD_ONE}/post/2026/letter-5.txt`),
      passes[0]!,
      calls.indexOf(`GET ${door}/deletions`),
      at(`POST ${door}/moves/moved-2/apply`),
      calls.lastIndexOf(`GET ${door}/moves/moved-2/receipt`),
      at(`POST ${door}/moves/moved-3/keep`),
      at(`POST ${door}/deletions/gone-4/apply`),
      calls.lastIndexOf(`GET ${door}/deletions/gone-4/receipt`),
      at(`POST ${door}/deletions/gone-5/keep`),
      passes[1]!,
      calls.lastIndexOf(`GET ${door}/moves`),
      at(`POST ${door}/verify/start`),
      at(`DELETE ${door}`),
    ];
    expect(inOrder).toEqual([...inOrder].sort((a, b) => a - b));
  });

  it('types the old address with its @ and its folder as they are, names the folder for the copies after an account, and hands the password over on stdin alone', () => {
    const { argv, stdin, out } = tidied();
    const [made] = [...stdin.matchAll(/^OC_PASS (.*)$/gm)].map((m) => m[1]!);
    expect(made).toMatch(/^[A-Za-z0-9]{20,}-Aa1$/);
    expect(argv).not.toContain(made);
    expect(out).not.toContain(made);
    const [saved, migration] = stdin.split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l) as Record<string, never>);
    const its = (saved as unknown as { values: { username: string } }).values.username;
    expect(its).toMatch(/^openmig-gate-tidied-\d{8}-\d{6}-\d+-new@example\.test$/);
    const old = its.replace('-new@', '-old@');
    expect(migration).toMatchObject({
      sourceType: 'webdav',
      sourceConfig: { url: `http://nextcloud/remote.php/dav/files/${old}/letters/`, username: old, password: made },
      targetConfig: { username: its, password: '' },
      targetFolderPrefix: 'Van anna@gmail.com',
    });
    expect(argv).toContain(`Destination: ${NC}/remote.php/dav/files/${old}/letters/archief/letter-2.txt`);
    expect(argv).toContain('Overwrite: F');
  });

  const MOVES = `GET ${door}/moves`;
  const GONE = `GET ${door}/deletions`;
  it.each<[string, Api, string]>([
    ['the old account takes no folder', { [`MKCOL ${OLD_ONE}/post/2026`]: [409, ''] }, "this run's own old account did not take its letters"],
    ['the new account cannot be saved', { 'POST /api/connections': [400, { error: 'refused' }] }, 'with a mail address for a name, could not be saved'],
    ['the migration cannot be made', { 'POST /api/migrations': [400, { error: 'refused' }] }, 'the migration into a folder of the new account could not be made'],
    ['the first pass fails', { 'q gc-state': [0, 'active failed'] }, "the first pass did not copy a folder's letters from two folders deep"],
    ['the first pass leaves the deep letters behind', { [`GET ${NEW_ONE}/post/2026/letter-1.txt`]: NOT_THERE }, "the first pass did not copy a folder's letters from two folders deep"],
    ['a letter arrives as another', { [`GET ${NEW_ONE}/post/2026/letter-5.txt`]: [200, 'something else'] }, 'post/2026/letter-5.txt(200)'],
    ['a letter cannot be moved', { [`MOVE ${OLD_ONE}/post/2026/letter-3.txt`]: [403, ''] }, 'a pass over an old account that was tidied did not complete'],
    ['the pass over it fails', { 'q gc-ended': [0, 'failed unknown source'] }, 'a pass over an old account that was tidied did not complete'],
    ['a moved letter is not copied', { [`GET ${NEW_ONE}/archief/letter-3.txt`]: NOT_THERE }, 'a letter that moved in the old account was not copied to its new place'],
    ['a copy is removed with nobody asked', { [`GET ${NEW_ONE}/post/2026/letter-4.txt`]: looks(true, false) }, 'or a copy was removed with nobody asked'],
    ['nobody is asked about a move', { [MOVES]: movedTo([2]) }, 'the owner was not asked about what was moved'],
    ['a move is said to go elsewhere', { [MOVES]: movedTo([2, 3], 'post') }, 'the owner was not asked about what was moved'],
    ['a deletion is only guessed', { [GONE]: thrownAway([4, 5], 'inferred') }, 'the owner was not asked about what was moved'],
    ['the page of moves does not open', { [MOVES]: [500, { error: 'moves_failed' }] }, "the owner is asked about '?'"],
    ['the page of deletions does not open', { [GONE]: [500, { error: 'deletions_failed' }] }, "the owner is asked about '?'"],
    ['removing an old copy is refused', { [`POST ${door}/moves/moved-2/apply`]: [403, { error: 'weak_evidence' }] }, "came to '403, 200, applied binned, 200'"],
    ['the worker refuses it', { [`GET ${door}/moves/moved-2/receipt`]: receipt('refused', { code: 'relocation_unconfirmed' }) }, "came to 'refused relocation_unconfirmed, 200, applied binned, 200'"],
    ['the worker never comes to it', { [`GET ${door}/deletions/gone-4/receipt`]: receipt('queued') }, 'a removal that was not over after 0s (queued)'],
    ['it is deleted for good', { [`GET ${door}/deletions/gone-4/receipt`]: receipt('applied', { kind: 'deleted' }) }, 'was not carried out'],
    ['keeping is refused', { [`POST ${door}/deletions/gone-5/keep`]: [404, { error: 'deletion_not_found' }] }, "came to 'applied binned, 200, applied binned, 404'"],
    ['the receipt says so and the copy stands', { [`GET ${NEW_ONE}/post/2026/letter-2.txt`]: THERE }, "the owner's answers did not leave in the new account what they were asked to"],
    ['a copy that was kept is gone', { [`GET ${NEW_ONE}/post/2026/letter-5.txt`]: looks(true, true, false) }, "the owner's answers did not leave in the new account what they were asked to"],
    ['the next pass brings one back', { [`GET ${NEW_ONE}/post/2026/letter-4.txt`]: looks(true, true, false, true) }, "a pass undid the owner's answer"],
    ['the next pass asks again', { [MOVES]: [movedTo([2, 3]), movedTo([2, 3]), movedTo([3])] }, "a pass undid the owner's answer"],
    ['the next pass fails', { 'q gc-ended': [[0, 'completed - -'], [0, 'failed unknown source']] }, "a pass undid the owner's answer"],
    ['the check misses what was removed', { [`GET ${door}/verify/report`]: found(false, 5) }, "the check did not find in the new account what the owner's answers left there"],
    ['the check counts what was removed', { [`GET ${door}/verify/report`]: found(true, 7) }, "the check did not find in the new account what the owner's answers left there"],
  ])('fails when %s, and still takes everything back', (_what, over, said) => {
    const { out, fail, calls } = tidied(over);
    expect(fail, out).toBe(true);
    expect(out).toContain(said);
    const made = !out.includes('could not be made') && !out.includes('did not take its letters') && !out.includes('could not be saved');
    for (const gone of made ? TAKEN : TAKEN.slice(2)) expect(calls, gone).toContain(gone);
  });

  it("takes an earlier run's accounts back first, and of the accounts its own alone", () => {
    const left = { admin: 'admin', [TIDY_LEFT]: 'old', 'openmig-gate-full-20261230-120000-7-old': 'the other section’s' };
    const { calls, fail, out } = tidied({ 'occ user:list --output=json': [0, left], 'q gc-mappings': [0, TIDY], 'q gc-connections': [0, TIDY_ACCOUNT] });
    expect(fail, out).toBe(false);
    expect(calls.indexOf('occ user:delete <tidied>-old@example.test')).toBeLessThan(calls.indexOf('occ user:add --password-from-env <tidied>-old@example.test'));
    expect(calls.filter((c) => c.startsWith('occ user:delete') && !c.includes('<tidied>'))).toEqual([]);
  });

  it('says so when it cannot take back what it added', () => {
    const { out, fail } = tidied({ 'occ user:delete <tidied>-old@example.test': [1, 'no'] });
    expect(fail).toBe(true);
    expect(out).toContain('the section of the tidied account could not take back what it added');
  });
});

// -------------------------------------- a data type that is added, and one that stops --

const STOP = '01280000-e29b-41d4-a716-446655440013';
const STOP_LEFT = 'openmig-gate-stopped-20261231-010000-7-old@example.test';
const THEIRS = '<stopped>-old@example.test';
const OURS = '<stopped>-new@example.test';
const LIST = 'klussen%20%26%20%C3%A9%C3%A9n';
const stopped = (over: Api = {}) =>
  run(['GC_NC_URL="http://nextcloud/remote.php/dav"', 'FU_NEXTCLOUD="stack-nextcloud"', ...HELPERS.map(defined), STOPPED].join('\n'), stops(over));

/** What the ledger says is copied, and the page of the migration, each time it is looked at. */
const itsCopies = (...items: readonly string[]): Answer => [0, items.map((item) => `/calendars/there/${item}.ics`).join(' ')];
const itsPage = (task?: string): Answer => [
  200,
  {
    status: 'active',
    domainStatus: [
      { domain: 'calendar', state: 'completed' },
      ...(task === undefined ? [] : [{ domain: 'task', state: task, ...(task === 'stopped' ? { stoppedByOwner: true } : {}) }]),
    ],
  },
];
const counted = (passed: boolean, calendar: number, tasks: number): Answer => [
  200,
  { state: 'done', report: { [STOP]: { canProceedToCutover: passed, calendar: { sourceCount: calendar }, tasks: { sourceCount: tasks } } } },
];

function stops(over: Api = {}): Api {
  const door = `/api/migrations/${STOP}`;
  return {
    'q gc-running': [[0, ''], [0, STOP]],
    'q gc-inprogress': [0, '0'],
    'q gc-queued': [0, '0'],
    'q gc-mappings': [[0, ''], [0, STOP]],
    'q gc-connections': [[0, ''], [0, TIDY_ACCOUNT]],
    'q sr-state': [[0, 'in_progress'], [0, 'completed']],
    'q sr-copies': [itsCopies('event-1'), itsCopies('task-1', 'event-1'), itsCopies('event-2', 'task-1', 'event-1'), itsCopies('event-2', 'task-2', 'task-1', 'event-1')],
    'q fu-over': [0, 'over'],
    'occ user:add --password-from-env <stopped>-old@example.test': [0, 'made'],
    'occ user:add --password-from-env <stopped>-new@example.test': [0, 'made'],
    'occ user:list --output=json': [[0, { admin: 'admin' }], [0, { admin: 'admin', [STOP_LEFT]: 'old' }]],
    'occ user:delete <stopped>-old@example.test': [0, 'gone'],
    ...Object.fromEntries([THEIRS, OURS].map((account) => [`PROPFIND principals/users/${account}/`, [207, 'its calendar'] as Answer])),
    // Nextcloud's own example event, in each new account.
    ...Object.fromEntries(
      [THEIRS, OURS].flatMap((account) => [
        [`PROPFIND calendars/${account}/personal/`, [207, `<d:href>/remote.php/dav/calendars/${account}/personal/</d:href><d:href>/remote.php/dav/calendars/openmig-gate-stopped-1-2-3${account.slice(9)}/personal/example.ics</d:href>`] as Answer],
        [`DELETE calendars/${account}/personal/example.ics`, [204, ''] as Answer],
      ]),
    ),
    [`MKCALENDAR calendars/${THEIRS}/${LIST}/`]: [201, ''],
    ...Object.fromEntries([1, 2].flatMap((n) => [[`PUT calendars/${THEIRS}/personal/event-${n}.ics`, [201, ''] as Answer], [`PUT calendars/${THEIRS}/${LIST}/task-${n}.ics`, [201, ''] as Answer]])),
    ...Object.fromEntries(['event-1', 'event-2', 'task-1', 'task-2'].map((item) => [`GET /remote.php/dav/calendars/there/${item}.ics`, [200, `holds ${item}`] as Answer])),
    'POST /api/migrations': [201, { id: STOP, status: 'paused' }],
    [`POST ${door}/start`]: [200, { status: 'active' }],
    [`POST ${door}/sync`]: PASSES.slice(0, 3).map((runId) => [202, { runId }] as Answer),
    [`GET ${door}`]: [itsPage('completed'), itsPage('stopped'), itsPage('completed')],
    [`POST ${door}/domains`]: [200, { id: STOP, added: 'task', domains: ['calendar', 'task'] }],
    [`POST ${door}/domains/task/stop`]: [200, { id: STOP, domain: 'task', stopped: true, changed: true }],
    [`POST ${door}/domains/calendar/stop`]: [409, { error: 'stop_refused', message: 'the last one', refused: 'last_one_copying' }],
    [`POST ${door}/domains/task/resume`]: [200, { id: STOP, domain: 'task', stopped: false, changed: true }],
    [`POST ${door}/verify/start`]: [202, { state: 'running' }],
    [`GET ${door}/verify/report`]: [[200, { state: 'running' }], counted(true, 2, 2)],
    [`PUT ${door}`]: [200, {}],
    [`DELETE ${door}`]: [200, {}],
    [`DELETE /api/connections/${TIDY_ACCOUNT}`]: [200, {}],
    ...over,
  };
}

describe('the gate adds a data type, stops one, and lets it go on (0125 T6, 0128 T4)', () => {
  const door = `/api/migrations/${STOP}`;

  it('passes against a stack that answers as it is built', () => {
    expect(STOPPED.length).toBeGreaterThan(9000);
    const { out, fail } = stopped();
    expect(fail, out).toBe(false);
    for (const said of [
      'a migration of the calendar alone copied the event, and left the task where it is',
      'the tasks were added, and the next pass copied the task beside the event',
      'the tasks stopped: the next pass copied the new event and not the new task, and the calendar, the last one that copies, could not be stopped',
      'the tasks went on, and the next pass copied what came in meanwhile',
      'the check finds both events and both tasks',
      'both accounts with all that was in them, and the migration, are taken back',
    ]) {
      expect(out).toContain(said);
    }
  });

  it('starts with the calendar alone, and puts the second two in while the tasks stand still', () => {
    const { calls, stdin } = stopped();
    const migration = stdin.split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l) as Record<string, never>)[0];
    expect(migration).toMatchObject({ sourceType: 'caldav', targetType: 'nextcloud', syncConfig: { domains: ['calendar'] } });
    const passes = calls.flatMap((c, i) => (c === `POST ${door}/sync` ? [i] : []));
    expect(passes).toHaveLength(3);
    const inOrder = [
      calls.indexOf(`DELETE calendars/${THEIRS}/personal/example.ics`),
      calls.indexOf(`DELETE calendars/${OURS}/personal/example.ics`),
      calls.indexOf(`PUT calendars/${THEIRS}/${LIST}/task-1.ics`),
      calls.indexOf(`POST ${door}/start`),
      calls.indexOf(`POST ${door}/domains`),
      passes[0]!,
      calls.indexOf(`POST ${door}/domains/task/stop`),
      calls.indexOf(`POST ${door}/domains/calendar/stop`),
      calls.indexOf(`PUT calendars/${THEIRS}/personal/event-2.ics`),
      calls.indexOf(`PUT calendars/${THEIRS}/${LIST}/task-2.ics`),
      passes[1]!,
      calls.indexOf(`POST ${door}/domains/task/resume`),
      passes[2]!,
      calls.indexOf(`POST ${door}/verify/start`),
      calls.indexOf(`DELETE ${door}`),
    ];
    expect(inOrder).not.toContain(-1);
    expect(inOrder).toEqual([...inOrder].sort((a, b) => a - b));
  });

  it('hands the accounts’ password over on stdin alone', () => {
    const { argv, stdin, out } = stopped();
    const [made] = [...stdin.matchAll(/^OC_PASS (.*)$/gm)].map((m) => m[1]!);
    expect(made).toMatch(/^[A-Za-z0-9]{20,}-Aa1$/);
    expect(argv).not.toContain(made);
    expect(out).not.toContain(made);
  });

  const COPIES = 'q sr-copies';
  it.each<[string, Api, string]>([
    ['the example event stays', { [`DELETE calendars/${THEIRS}/personal/example.ics`]: [403, ''] }, "the example event of Nextcloud's own could not be taken out"],
    ['its calendar cannot be listed', { [`PROPFIND calendars/${OURS}/personal/`]: [404, ''] }, "answered '207 204, 404'"],
    ['the old account takes no list', { [`MKCALENDAR calendars/${THEIRS}/${LIST}/`]: [403, ''] }, "this run's own old account did not take its event and its task"],
    ['the migration cannot be made', { 'POST /api/migrations': [400, { error: 'refused' }] }, 'the migration of a calendar alone could not be made'],
    ['the first pass fails', { 'q sr-state': [0, 'failed'] }, 'the first pass of a calendar alone did not copy the event, or copied more'],
    ['the calendar alone takes the task along', { [COPIES]: itsCopies('event-1', 'task-1') }, 'the first pass of a calendar alone did not copy the event, or copied more'],
    ['the ledger says copied and the account has nothing', { 'GET /remote.php/dav/calendars/there/event-1.ics': [404, ''] }, "holds 'event-1.ics(404)'"],
    ['adding is refused', { [`POST ${door}/domains`]: [409, { error: 'kind_refused' }] }, "answered '409 kind_refused'"],
    ['what was added is not copied', { [COPIES]: itsCopies('event-1') }, 'a data type added to a running migration was not copied by its next pass'],
    ['the pass that takes it along fails', { [`GET ${door}`]: itsPage('failed') }, 'a data type added to a running migration was not copied by its next pass'],
    ['stopping is refused', { [`POST ${door}/domains/task/stop`]: [409, { error: 'stop_refused', refused: 'not_stoppable' }] }, 'stopping one data type did not go'],
    ['the last one that copies can be stopped', { [`POST ${door}/domains/calendar/stop`]: [200, { id: STOP, domain: 'calendar', stopped: true, changed: true }] }, 'or the last one that copies could be stopped'],
    ['what stopped is copied', { [COPIES]: [itsCopies('event-1'), itsCopies('event-1', 'task-1'), itsCopies('event-1', 'event-2', 'task-1', 'task-2')] }, 'a data type that its owner stopped was copied'],
    ['the other one stops along', { [COPIES]: [itsCopies('event-1'), itsCopies('event-1', 'task-1')] }, 'or took the other one along'],
    ['the page does not say whose stop it was', { [`GET ${door}`]: itsPage('completed') }, "says 'calendar completed, task completed'"],
    ['going on is refused', { [`POST ${door}/domains/task/resume`]: [409, { error: 'resume_refused', refused: 'not_running' }] }, 'a data type that went on did not copy'],
    ['what came in meanwhile stays behind', { [COPIES]: [itsCopies('event-1'), itsCopies('event-1', 'task-1'), itsCopies('event-1', 'event-2', 'task-1')] }, 'a data type that went on did not copy'],
    ['the check misses one', { [`GET ${door}/verify/report`]: counted(false, 2, 2) }, 'the check did not find the events and the tasks'],
    ['the check counts fewer', { [`GET ${door}/verify/report`]: counted(true, 2, 1) }, 'the check did not find the events and the tasks'],
  ])('fails when %s, and still takes everything back', (_what, over, said) => {
    const { out, fail, calls } = stopped(over);
    expect(fail, out).toBe(true);
    expect(out).toContain(said);
    expect(calls).toContain('occ user:delete <stopped>-old@example.test');
    if (!out.includes('could not be made') && !out.includes('did not take its event') && !out.includes('could not be taken out of')) expect(calls).toContain(`DELETE ${door}`);
  });

  it('says so when it cannot take back what it added', () => {
    const { out, fail } = stopped({ 'occ user:delete <stopped>-old@example.test': [1, 'no'] });
    expect(fail).toBe(true);
    expect(out).toContain('the section of the data type that stopped could not take back what it added');
  });
});
