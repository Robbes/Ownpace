// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A LIST OF WHO WRITES THE GATE FOUND SWITCHED ON (workplan 0188 §8.7, T8).
 *
 * The list of who writes to a mailbox may run on managed only once the privacy
 * texts say it, so it sits behind `OWNPACE_WHO_WRITES`, off by default. The
 * unit tests hold the switch where it is read. What a stack does as it is
 * deployed is asked of the stack: `deploy/compose/smoke-managed.sh` has a
 * section that asks the running API whether the list is on, and where the
 * stack did not set the switch it wants the list off, the yes refused and
 * nothing kept.
 *
 * No pull request runs the smoke (`docs/testing.md`, "A section of the smoke
 * comes with a guard"), so this runs that section as it is written there,
 * against stand-ins for the API, the database and Docker: once on a stack
 * that does what the files say, and once per fault.
 */

import { describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CORRESPONDENT_NOTICE } from '../packages/shared/src/correspondent-list.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const script = readFileSync(join(ROOT, 'deploy/compose/smoke-managed.sh'), 'utf8');

/** A function the smoke defines, exactly as written there. */
function defined(name: string): string {
  const oneLine = new RegExp(`^${name}\\(\\) \\{.*\\}$`, 'm').exec(script);
  if (oneLine) return oneLine[0];
  const block = new RegExp(`^${name}\\(\\) \\{[\\s\\S]*?^\\}$`, 'm').exec(script);
  if (!block) throw new Error(`smoke-managed.sh no longer defines ${name}()`);
  return block[0];
}

/** The smoke from `first`, which stands in it once, up to the next `end`. */
function piece(first: string, end: string): string {
  const times = script.split(first).length - 1;
  if (times !== 1) throw new Error(`smoke-managed.sh has \`${first}\` ${times} times, and this needs it once`);
  const start = script.indexOf(first);
  const stop = script.indexOf(end, start);
  if (stop < 0) throw new Error(`smoke-managed.sh has no \`${end}\` after \`${first}\``);
  return script.slice(start, stop);
}

const SECTION = piece(
  'note "the list of who writes to a mailbox, as this stack is set (0188)"',
  "# A HOLD ON THE DEMO'S OWN ORGANISATION",
);

const OFF = '200 {"enabled":false,"mailboxes":[]}';
const REFUSED =
  '409 {"error":"not_enabled","message":"The list of who writes to a mailbox is not turned on here.","messageNl":"De lijst van wie er naar een mailbox schrijft staat hier niet aan."}';

/** What the stack is, as the section meets it. */
interface Stack {
  /** What the API was started with, or undefined where the variable is not set at all. */
  readonly set?: string;
  /** `GET /api/correspondents`, as `http` answers: the status, a space, the body. */
  readonly first: string;
  /** `PUT /api/correspondents/{mapping}/consent`. */
  readonly yes: string;
  /** How many lists the demo organisation has. */
  readonly lists: string;
}
const AS_THE_FILES_SAY: Stack = { first: OFF, yes: REFUSED, lists: '0' };

/** Run the section on a stack, with what it said, whether it failed and what it pressed. */
async function run(stack: Stack): Promise<{ out: string; fail: boolean; pressed: string[] }> {
  const dir = mkdtempSync(join(tmpdir(), 'smoke-who-writes-'));
  const pressed = join(dir, 'pressed');
  try {
    const quoted = (value: string): string => `'${value.replace(/'/g, `'\\''`)}'`;
    const program = [
      'set -uo pipefail',
      'fail=0',
      'SECTION=""',
      'FAIL_REASONS=""',
      'API=http://api.stand-in.invalid',
      'APPLY_TOKEN=a-token APPLY_TENANT=b0000000-0000-4000-8000-000000000002 APPLY_MAPPING=b0000000-0000-4000-8000-0000000000d1',
      `FIRST=${quoted(stack.first)} YES=${quoted(stack.yes)} LISTS=${quoted(stack.lists)}`,
      // Docker, asked what the API was started with: 0 and the value, or 1 where it is not set.
      stack.set === undefined
        ? 'api_env() { return 1; }'
        : `api_env() { [ "$1" = OWNPACE_WHO_WRITES ] || return 1; printf '%s\\n' ${quoted(stack.set)}; }`,
      // The API: the two doors the section asks, and no other.
      'http() {',
      '  case "$1 $2" in',
      '    "GET $API/api/correspondents") printf \'%s\\n\' "$FIRST" ;;',
      `    "PUT $API/api/correspondents/$APPLY_MAPPING/consent") echo "$1 $2 $4" >> ${quoted(pressed)}; printf '%s\\n' "$YES" ;;`,
      `    *) echo "$1 $2" >> ${quoted(pressed)}; printf '%s\\n' "000 no stand-in for this" ;;`,
      '  esac',
      '}',
      // The database: how many lists the demo organisation has.
      'q() { case "$1" in *correspondent_list*"$APPLY_TENANT"*) printf \'%s\\n\' "$LISTS" ;; *) return 1 ;; esac; }',
      defined('note'),
      defined('fail_at'),
      SECTION,
      'echo "fail=$fail"',
    ];
    writeFileSync(join(dir, 'run.sh'), program.join('\n'));
    const out = await new Promise<string>((done, failed) => {
      // A script that hangs is stopped, and its case then fails on what it did not say.
      const child = spawn('bash', [join(dir, 'run.sh')], { stdio: ['ignore', 'pipe', 'pipe'], timeout: 30_000 });
      let said = '';
      child.stdout.on('data', (d: Buffer) => (said += d.toString()));
      child.stderr.on('data', (d: Buffer) => (said += d.toString()));
      child.on('error', failed);
      child.on('close', () => done(said));
    });
    return {
      out,
      fail: !out.endsWith('fail=0\n'),
      pressed: existsSync(pressed) ? readFileSync(pressed, 'utf8').trim().split('\n') : [],
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('the section of the smoke', () => {
  it('is in the smoke, after the conditions were accepted and with the demo’s own migration', () => {
    expect(script.indexOf('note "the conditions, accepted (0139 T3)"')).toBeLessThan(script.indexOf(SECTION));
    expect(SECTION).toContain('who_writes_as_set "apply owner" "$APPLY_TOKEN" "$APPLY_TENANT" "$APPLY_MAPPING"');
    expect(SECTION).toContain('api_env OWNPACE_WHO_WRITES');
  });

  it('passes on a stack that does not set the switch: off, the yes refused, nothing kept', async () => {
    const { out, fail, pressed } = await run(AS_THE_FILES_SAY);
    expect(out).toContain('the list of who writes is off, its yes is refused (not_enabled), and nothing is kept.');
    expect(fail, out).toBe(false);
    // The one press is a yes for the notice, to be refused. No scan is pressed, ever.
    expect(pressed).toHaveLength(1);
    // For the notice a yes is given to now: the smoke is a shell script and writes the
    // value out, so this holds what it writes to the contract's. A yes for a notice of
    // before would be refused for that where the switch were ever asked second, and the
    // gate would call a stack with its list off broken.
    expect(pressed[0], 'the smoke names a notice that is not the one a yes is given to now').toBe(
      `PUT ${pressed[0]!.split(' ')[1]} {"notice":"${CORRESPONDENT_NOTICE}"}`,
    );
    expect(pressed[0]).toMatch(/^PUT \S+\/consent \{"notice":"[^"]+"\}$/);
  });

  it.each([
    ['set empty', ''],
    ['set to TRUE', 'TRUE'],
    ['set to 1', '1'],
  ])('reads anything but exactly true as off (%s)', async (_what, set) => {
    const { out, fail } = await run({ ...AS_THE_FILES_SAY, set });
    expect(fail, out).toBe(false);
    expect(out).toContain('the list of who writes is off');
  });

  it.each([
    ['the API says the list is on without the switch', { first: '200 {"enabled":true,"mailboxes":[]}' }, 'on without the switch'],
    [
      'the API names a mailbox while off',
      { first: '200 {"enabled":false,"mailboxes":[{"mappingId":"m","mailbox":"a@b.example","consented":false}]}' },
      'on without the switch',
    ],
    ['the first door does not answer', { first: '502 Bad Gateway' }, 'its first door did not answer'],
    ['a yes is taken while off', { yes: '200 {"mappingId":"m","consent":{"at":"2026-12-25T00:00:00Z","notice":"2026-12-25"}}' }, 'a yes taken while off'],
    ['the yes is refused for another reason', { yes: '409 {"error":"wrong_notice","message":"x","messageNl":"y"}' }, 'a yes taken while off'],
    ['the door is not there', { yes: '404 {"error":"not_found","message":"Not found"}' }, 'a yes taken while off'],
    ['the demo organisation has a list while off', { lists: '1' }, 'a list while off'],
    ['the database does not answer', { lists: '' }, 'a list while off'],
  ] as const)('fails where %s', async (_what, fault, reason) => {
    const { out, fail } = await run({ ...AS_THE_FILES_SAY, ...fault });
    expect(fail, out).toBe(true);
    expect(out).toContain('fail=1');
    expect(out).not.toContain('nothing is kept.');
    // The reason is kept for the verdict, under the section's name.
    expect(SECTION).toContain(`fail_at "the list of who writes: ${reason}"`);
  });

  it('says so, presses nothing and passes where an operator turned the list on and the API agrees', async () => {
    const { out, fail, pressed } = await run({ ...AS_THE_FILES_SAY, set: 'true', first: '200 {"enabled":true,"mailboxes":[]}' });
    expect(fail, out).toBe(false);
    expect(out).toContain('the list of who writes is ON here');
    expect(pressed).toEqual([]);
  });

  it('fails where the stack sets the switch and the API says the list is off', async () => {
    const { out, fail, pressed } = await run({ ...AS_THE_FILES_SAY, set: 'true' });
    expect(fail, out).toBe(true);
    expect(out).toContain('sets OWNPACE_WHO_WRITES=true and the API says the list is off');
    expect(pressed).toEqual([]);
  });
});
