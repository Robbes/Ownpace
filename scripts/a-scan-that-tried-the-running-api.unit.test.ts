// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A SCAN THAT TRIED THE RUNNING API (workplan 0178 T7, T8 and T10; the owner's
 * decisions D3 (a), D4 (a) and D7 (a) of 2026-11-26).
 *
 * Every door of the API is held to sign-in by the code that serves it and by
 * the guards that read that code. Nothing asked a RUNNING API whether an
 * operation the description secures really refuses a request without a
 * token, or whether input the description allows makes it answer 500.
 * `.github/workflows/schemathesis.yml` runs Schemathesis for that, through
 * `scripts/schemathesis-report.mjs`, against a stack the job composes on its
 * own runner. From 2026-11-27 it ran nightly on `main` and failed nothing it
 * found, so a door that lost its sign-in was seen the night after its merge.
 * Since 2026-12-19 it also runs on every pull request, where two of its
 * checks fail the job (T8), after 19 scheduled runs on `main`, from
 * 2026-11-29 to 2026-12-18, in which neither flagged an operation (D4 asked
 * for 14). So this holds:
 *
 *  1. WHERE IT RUNS, AND WHEN (D3 (a), 0178 §6.1, §6.5; T8). Every job on a
 *     GitHub-hosted label and never the self-hosted runner; no repository
 *     secret and no `environment:`; a token that reads the checkout and
 *     nothing more; no concurrency group shared with an E2E workflow. On
 *     every pull request, with no `paths:`, `paths-ignore:`, `types:` or
 *     `branches:` filter, since its check is to be required and a required
 *     check that is not reported leaves the merge waiting for good; nightly
 *     on `main`; on dispatch; never on a push. A pull request's run is
 *     cancelled by the next push to it, and a run on `main` by nothing.
 *     Every container of the stack is in one network namespace with nothing
 *     but loopback: Postgres with `--network none` and the rest joined to it,
 *     no port published, no host network, and every address the scan or a
 *     probe asks is 127.0.0.1.
 *  2. THE PINS. Schemathesis by a release tag and its index digest, in one
 *     `SCHEMATHESIS_IMAGE`, the comment above it naming that digest and the
 *     day it was read; every action by a commit; Postgres and Node read from
 *     the Dockerfiles that pin them, which Dependabot moves.
 *  3. THE PROOF (0178 §8 step 3, §10). The known-bad fixture's two faults are
 *     real (its server answers without a token and answers 500), and the
 *     report is RED when Schemathesis does not flag either of them: take a
 *     fault out of what it flagged and the run did not finish. The proof runs
 *     before the API's scan, and a run whose proof does not hold never scans
 *     the API.
 *  4. WHAT FAILS THE JOB (D4 (a); 0178 §8 step 4, T8). On every event, a scan
 *     that did not finish: an image unpulled, a stack that did not come up, a
 *     report missing, stopped early, or with an operation untested, too few
 *     operations, or the proof. ON A PULL REQUEST AND ON A DISPATCH, also an
 *     operation that `ignored_auth` or `not_a_server_error` flags (`BLOCKS`):
 *     a door that answered without a valid sign-in, or a server error; and a
 *     leak the second identity reads (8, `OTHERS_BLOCKS`). The scheduled run
 *     on `main` alone reports only, whatever it finds (`REPORTS_ONLY_ON`);
 *     the two conformance checks, a code this script does not know and the
 *     second identity's other verdicts fail nothing on any event.
 *     ONE READING, ONE VERDICT UNDER THE ONE CHECK NAME. The job is
 *     `Schemathesis` on every event, and a required check is matched by its
 *     name, not by the event that ran it. As T8 was first written a dispatch
 *     reported only: one on a pull request's branch, which reports on that
 *     pull request's own commit, would have laid a newer, green
 *     `Schemathesis` over the red one for the same door without sign-in (read
 *     before it merged, 2026-12-18). So a dispatch fails as a pull request
 *     does, and so does a run on an event nobody named.
 *     A pull request is scanned as the night is, with the same checks, phases
 *     and cap, and every run draws a seed of its own unless a dispatch gives
 *     one, so a re-run is another scan: the blocked summary and
 *     docs/testing.md say that a green re-run is not a fix. The
 *     job's name, `Schemathesis`, is the check the ruleset is to require: it
 *     is among docs/testing.md's required checks and in
 *     every-pr-check-is-classified's required set, and not in ci.yml, whose
 *     ci-complete cannot reach another file's job. Adding it to the ruleset
 *     is the owner's step, and until it is taken a red one stops no merge.
 *  5. WHAT THE SUMMARY NAMES. Each check is counted, and no operation of the
 *     API is named in the public summary under any check (the maintainer's
 *     answer of 2026-11-26: counts, no names), a blocked pull request's
 *     included; the fixture's are, since they are faults on purpose.
 *  6. THE FIXTURE IS A FIXTURE. It lives under `scripts/fixtures/`, its
 *     folder's name says what it is, and nothing in `apps/`, `packages/` or
 *     `site/` names it.
 *  7. EVERY VALUE THE RUN MAKES IS MASKED before it is used, the token among
 *     them, and the token reaches Schemathesis through its environment and a
 *     config file, never a command line.
 *  8. THE SECOND IDENTITY (0178 T10, D7 (a)). Every secured operation that
 *     takes an id is asked with the first organisation's ids and the second
 *     organisation's owner's token, by the path and by the organisation
 *     header, and must refuse (`scripts/another-organisations-ids.mjs`). It
 *     runs before Schemathesis scans the API, whose deletes take the first
 *     organisation's rows away. Its own proof first: the fixture's door that
 *     serves whichever organisation the path names must be read as a leak and
 *     its kept door as a refusal, and the reading is RED when the leak is
 *     taken out of what it flagged. On the API every verdict is counted and no
 *     operation is named. A LEAK FAILS EVERY RUN BUT THE NIGHT'S since
 *     2026-12-23, as 0178 §7 has it. Until then the job said a leak in a
 *     warning and stayed green, so one organisation's data served to another
 *     could be read before a merge and merged. The 26 scheduled runs on `main`
 *     from 2026-11-27 to that day read none. What is asked does not come from
 *     Schemathesis's seed, so the summary of a leak sends nobody to one.
 * 10. A TOKEN PROVED, AND A PERSON TO ASK ABOUT (2026-11-27). Each member's
 *     token is proved accepted at `/api/me` before it is used, so a token the
 *     API refused (an expired one, a secret that did not take) is a scan that
 *     did not finish, never a night of 401s read as refusals. And a person of
 *     the first organisation is made before its ids are read, so the person
 *     doors are asked, not listed as not asked.
 *  9. THE JOBS DATABASE (the maintainer's answer of 2026-11-26). The API gets
 *     a `JOBS_DATABASE_URL` on the stack's own Postgres, as the jobs role
 *     `deploy/compose/jobs-role.sql` makes, with a password of the run's own,
 *     and the worker's own runner installs pg-boss's schema and the catalog's
 *     queues before the API starts, so a sync or a cutover is enqueued for
 *     real rather than answered 500 for want of a queue. Either not made is a
 *     scan that did not finish.
 * 11. AN ANSWER THAT IS RIGHT ON A STACK WITH NO WAY OUT (2026-12-31). The VAT
 *     check says 503 when VIES could not be asked, which on this stack it
 *     never can be, and a scan that had saved a VAT number took that for a
 *     fault of ours: red, on a pull request that touched no route. The config
 *     file names that one status for that one operation (`OUT_OF_REACH`).
 *     Every row must be in the description with its status, none is a 500, and
 *     none is one of a queue or a database, which this stack has.
 */

import { afterEach, describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import { createServer, type AddressInfo } from 'node:net';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parse as parseYaml } from 'yaml';
import {
  API_DESCRIPTION,
  BLOCKS,
  CHECKS,
  CONFIG,
  CONTAINERS,
  FIRST_ID_QUERIES,
  FIRST_PERSON_SQL,
  FIXTURE,
  IMAGE,
  JOBS_ROLE_SQL,
  LOOPBACK,
  MAX_EXAMPLES,
  MIN_ASKS,
  MIN_OPERATIONS,
  NO_FAULT,
  OTHERS,
  OTHERS_BLOCKS,
  OTHERS_WITHHELD,
  OUT_OF_REACH,
  WITHHELD,
  flagged,
  fromOf,
  readReport,
  othersUnproved,
  readOthers,
  readRun,
  report,
  REPORTS_ONLY_ON,
  run,
  SCAN_API_REQUESTS_PER_MINUTE,
  scanArgs,
  SIGNED_IN_AT,
  stackImages,
  unflagged,
  withVerdict,
  type Docker,
  type Reading,
} from './schemathesis-report.mjs';
import { TENANT_HEADER, asksFor, classify, verdictOf } from './another-organisations-ids.mjs';

const ROOT = resolve(import.meta.dirname, '..');

/** Every temporary directory a test here makes, removed after it. */
const made: string[] = [];
const tempDir = (prefix: string) => {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  made.push(dir);
  return dir;
};
afterEach(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
});
const WORKFLOW = '.github/workflows/schemathesis.yml';
const read = (f: string) => readFileSync(join(ROOT, f), 'utf8');
const YML = read(WORKFLOW);

/** A port the system says is free on the loopback, at the moment it is asked. */
function freePort(): Promise<number> {
  return new Promise((free, failed) => {
    const probe = createServer();
    probe.once('error', failed);
    probe.listen(0, LOOPBACK, () => {
      const { port } = probe.address() as AddressInfo;
      probe.close(() => free(port));
    });
  });
}

/**
 * The fixture, started on a port that nothing else holds. The two cases that start it drew a port
 * at random from a fixed range. On 2026-12-29 one of them drew a port that was in use: the fixture
 * ended at once, printed nothing, and the case waited out its six minutes. So the system is asked
 * for a free port, a fixture that ends before it listens is seen when it ends, and the next port
 * is tried, three in all.
 */
async function startFixture(nextPort: () => Promise<number> = freePort): Promise<{ port: number; stop: () => void }> {
  let said = '';
  for (let tries = 1; tries <= 3; tries++) {
    const port = await nextPort();
    const child = spawn(process.execPath, [join(ROOT, FIXTURE.dir, 'server.mjs'), String(port)], { stdio: ['ignore', 'pipe', 'pipe'] });
    child.stderr!.on('data', (d: Buffer) => {
      said += d.toString();
    });
    const listens = await new Promise<boolean>((answer) => {
      child.stdout!.once('data', () => answer(true));
      child.once('exit', () => answer(false));
      child.once('error', () => answer(false));
    });
    if (listens) return { port, stop: () => void child.kill() };
  }
  throw new Error(`the fixture listened on none of three ports: ${said.split('\n').find((l) => l.startsWith('Error:')) ?? said.slice(0, 200)}`);
}

/** What the image was read as on 2026-12-30 (the workflow's comment). */
const SCHEMATHESIS = 'schemathesis/schemathesis:4.36.5@sha256:99257264f68626e01d55a07478fc8a58f4f6a4a09d1899c1ddc5a98fb3239ba4';

/**
 * A report in the shape Schemathesis 4.34.0 writes (`--report json`), as measured on 2026-11-26.
 * 4.34.4's writer, `src/schemathesis/cli/json_report.py`, is 4.34.0's byte for byte (both source
 * distributions on PyPI, each matching the SHA-256 PyPI gives for it, read on 2026-11-28),
 * 4.35.0's is 4.34.4's (read the same way on 2026-12-06), 4.35.3's is 4.35.0's (2026-12-13), and
 * 4.36.5's is 4.35.3's (2026-12-30).
 */
function reportJson(over: Record<string, unknown> = {}, failures: Array<{ code: string; operations: string[] }> = []) {
  return {
    schemathesis_version: '4.34.0',
    seed: 1,
    stop_reason: 'completed',
    complete: true,
    operations: { total: 200, selected: 200, tested: 200, errored: 0, skipped: 0 },
    failures: failures.map((f) => ({ type: 'x', code: f.code, title: `title of ${f.code}`, severity: 'critical', count: f.operations.length, operations: f.operations })),
    errors: [],
    warnings: {},
    ...over,
  };
}

/** The fixture's report when both faults were flagged, as the measured run of 2026-11-26 was. */
const FIXTURE_FLAGGED = () =>
  reportJson({ operations: { total: 2, selected: 2, tested: 2, errored: 0, skipped: 0 } }, [
    { code: 'ST401', operations: ['GET /answers-without-a-token'] },
    { code: 'ST101', operations: ['GET /throws'] },
    { code: 'ST103', operations: ['GET /throws'] },
  ]);

/** What the second-identity check writes, as `docker exec` hands it back. */
const said = (body: unknown) => ({ status: 0, stdout: `${JSON.stringify(body)}\n`, stderr: '', error: undefined, signal: null });

/** The fixture's reading when the leak is a leak and the kept door refuses, as measured on 2026-11-26. */
const OTHERS_READ = () => ({
  asked: [
    { operation: 'GET /orgs/{tenantId}/things', via: 'path', status: 200, carries: true },
    { operation: 'GET /orgs/{tenantId}/things', via: 'header', status: 200, carries: true },
    { operation: 'GET /orgs/{tenantId}/kept', via: 'path', status: 404, carries: false },
    { operation: 'GET /orgs/{tenantId}/kept', via: 'header', status: 404, carries: false },
  ],
  notAsked: [],
});

/** An API's reading with `n` refusals and whatever else is given. */
const API_READ = (more: Array<{ operation: string; via: string; status: number; carries: boolean }> = [], n = MIN_ASKS) => ({
  asked: [...Array.from({ length: n }, (_, i) => ({ operation: `GET /api/r${i}/{mappingId}`, via: 'path', status: 404, carries: false })), ...more],
  notAsked: [{ operation: 'GET /api/x/{link}', why: 'no id of the first organisation for {link}' }],
});

const reading = (d: unknown) => {
  const r = readReport(d);
  if (r.stopped) throw new Error(r.stopped);
  return r as Reading;
};

const othersOk = () => readOthers(said(OTHERS_READ())) as ReturnType<typeof readOthers> & { asked: unknown[] };
const apiOk = (more: Parameters<typeof API_READ>[0] = [], n = MIN_ASKS) => readOthers(said(API_READ(more, n)));

/** The triggers of a workflow's text, each with what it is given (`null` for a bare `pull_request:`). */
const triggersOf = (text: string) => (parseYaml(text) as { on: Record<string, unknown> }).on;

describe('the workflow: where it runs, and when (1, 2)', () => {
  it('runs on every pull request, nightly on main and on dispatch, never on a push', () => {
    const on = triggersOf(YML);
    expect(Object.keys(on).sort()).toEqual(['pull_request', 'schedule', 'workflow_dispatch']);
    expect(on['schedule']).toEqual([{ cron: expect.stringMatching(/^\d+ \d+ \* \* \*$/) }]);
    expect(Object.keys((on['workflow_dispatch'] as { inputs: object }).inputs)).toEqual(['seed']);
  });

  it('gives its pull_request trigger no filter, so its check is reported on every pull request, as a required check must be', () => {
    // A bare `pull_request:` parses to null. A `paths:`, `paths-ignore:` or
    // `types:` there keeps the workflow off some pull requests, and a
    // `branches:` off every one with another base: the required check is then
    // not red but missing, and the merge waits for good (docs/testing.md).
    expect(triggersOf(YML)['pull_request']).toBeNull();
    for (const key of ['paths', 'paths-ignore', 'types', 'branches', 'branches-ignore']) {
      const filtered = YML.replace(/^ {2}pull_request:\n/m, `  pull_request:\n    ${key}: [x]\n`);
      expect(filtered, key).not.toBe(YML);
      expect(triggersOf(filtered)['pull_request'], key).not.toBeNull();
    }
  });

  it('takes a GitHub-hosted runner for every job, reads no secret and no environment, and shares no group with an E2E', () => {
    const runsOn = [...YML.matchAll(/^\s*runs-on:\s*(.+)$/gm)].map((m) => m[1]!.trim());
    expect(runsOn).toEqual(['ubuntu-24.04']);
    const code = YML.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n');
    expect(code).not.toMatch(/self-hosted|secrets\.|github\.token|^\s*environment:/m);
    const group = /^\s*group:\s*(.+)$/m.exec(YML)![1];
    expect(group).toBe('schemathesis-${{ github.ref }}');
    for (const e2e of readdirSync(join(ROOT, '.github/workflows')).filter((f) => f.startsWith('e2e'))) {
      const theirs = [...read(`.github/workflows/${e2e}`).matchAll(/^\s*group:\s*(.+)$/gm)].map((m) => m[1]!.trim());
      expect(theirs).not.toContain(group);
    }
  });

  it('cancels a pull request’s run when the next push supersedes it, and never a run on main', () => {
    // The group carries the ref, so a pull request's runs queue behind each
    // other alone; the night's run and a dispatch on main share one group
    // and wait for each other (a-run-that-was-cancelled-and-called-green).
    const { concurrency } = parseYaml(YML) as { concurrency: Record<string, unknown> };
    expect(concurrency).toEqual({ group: 'schemathesis-${{ github.ref }}', 'cancel-in-progress': "${{ github.event_name == 'pull_request' }}" });
  });

  it('has one job, named for the check a ruleset requires, on a token that reads the checkout and nothing more', () => {
    const wf = parseYaml(YML) as { permissions: unknown; jobs: Record<string, { name: string; permissions: unknown }> };
    expect(Object.keys(wf.jobs)).toEqual(['schemathesis']);
    // The name is load-bearing: renamed, the merge waits for a check that never reports.
    expect(wf.jobs['schemathesis']!.name).toBe('Schemathesis');
    expect(wf.permissions).toEqual({ contents: 'read' });
    expect(wf.jobs['schemathesis']!.permissions).toEqual({ contents: 'read' });
  });

  it('pins every action by a commit, and Schemathesis by the tag and digest read on 2026-12-30, once', () => {
    for (const [, ref] of YML.matchAll(/^\s*(?:-\s+)?uses:\s*(\S+)/gm)) expect(ref).toMatch(/^[\w.-]+\/[\w./-]+@[0-9a-f]{40}$/);
    const pins = [...YML.matchAll(/^\s*SCHEMATHESIS_IMAGE:\s*(\S+)\s*$/gm)].map((m) => m[1]);
    expect(pins).toEqual([SCHEMATHESIS]);
    expect(SCHEMATHESIS).toMatch(IMAGE);
    const comment = /((?:^\s*#.*\n)+)\s*SCHEMATHESIS_IMAGE:/m.exec(YML)![1];
    expect(comment).toContain('`99257264f686…`');
    expect(comment).toContain('read on 2026-12-30');
    expect(comment).toContain('Schemathesis 4.36.5');
  });

  it('runs the report as its one scan step, with no continue-on-error and no if: to read a broken run as green, and tells it no event of its own', () => {
    expect(YML).toMatch(/^\s*run: node scripts\/schemathesis-report\.mjs$/m);
    expect(YML).not.toMatch(/continue-on-error|^\s*if:/m);
    // The report fails by the event the runner names (`REPORTS_ONLY_ON`): a step
    // that set it would switch the gate off, or on where the plan says report only.
    expect(YML.split('\n').filter((l) => !/^\s*#/.test(l)).join('\n')).not.toContain('GITHUB_EVENT_NAME');
  });

  it('is a required check by its job’s name: not in ci.yml, among docs/testing.md’s required checks and the classified set, and docs/testing.md says what blocks (4)', () => {
    // No job of ci.yml runs it. Its SCOPE comment names the check, as one to require beside ci-complete.
    const ci = parseYaml(read('.github/workflows/ci.yml')) as { jobs: Record<string, unknown> };
    expect(Object.keys(ci.jobs).length).toBeGreaterThan(5);
    expect(Object.entries(ci.jobs).filter(([, job]) => /schemathesis/i.test(JSON.stringify(job))).map(([name]) => name)).toEqual([]);
    const testing = read('docs/testing.md');
    const marker = '**Required status checks**';
    expect(testing).toContain(marker);
    const paragraph = testing.slice(testing.indexOf(marker)).split('\n\n')[0]!;
    expect(paragraph).toContain('`Schemathesis`');
    // It is the owner's step in the ruleset, and the paragraph says so until it is taken.
    expect(paragraph.replace(/\s+/g, ' ')).toContain('until then a red `Schemathesis` shows on a pull request and does not stop its merge');
    expect(read('every-pr-check-is-classified.unit.test.ts')).toMatch(/^ {2}'Schemathesis',$/m);
    // And the workflow's own header says what fails it, where, and whose step the ruleset is.
    const header = YML.slice(0, YML.search(/^name:/m)).replace(/\n# ?/g, ' ');
    for (const words of ['ON A PULL REQUEST AND ON A DISPATCH', ...BLOCKS, 'reports only', 'ONE VERDICT UNDER THE ONE CHECK NAME', "the owner's step", 'no `paths:` filter']) expect(header, words).toContain(words);
    expect(testing).toContain(
      '- `schemathesis.yml` — **Schemathesis against the API: on every pull request and on dispatch,\n  where an operation either of two checks flags fails the job; nightly on `main`, report only**',
    );
    expect(testing).not.toContain('it blocks nothing yet');
    for (const check of BLOCKS) expect(testing).toContain(`\`${check}\``);
  });

  it('docs/testing.md sends a blocked pull request to a stack of its own and not to a dispatch, which names nothing either, and says a green re-run is not a fix', () => {
    const testing = read('docs/testing.md');
    const from = testing.indexOf('- `schemathesis.yml` — ');
    const to = testing.indexOf('\n- `', from + 1);
    expect(from).toBeGreaterThan(-1);
    expect(to).toBeGreaterThan(from);
    const bullet = testing.slice(from, to).replace(/\s+/g, ' ');
    // As T8 was first written, the first way "to see them" was a dispatch with
    // the seed, which named no operation and, on the branch, said green.
    // Since 2027-01-02 the first way is a search of our own, which names them, and the run's own requests are the second.
    expect(bullet).toContain('**To see them**, run `scripts/ask-every-door.mjs`: ');
    expect(bullet).toContain("To have the run's own requests, run Schemathesis on a stack like that one with `--seed <the run's seed>`.");
    expect(bullet).toContain('Hand a real one to the maintainer privately.');
    expect(bullet).not.toContain('(dispatch the workflow with `seed`, or locally');
    expect(bullet).toContain('A dispatch of the workflow with `seed` repeats a run and gives its verdict again, and names no operation either');
    // No seed is given on a pull request, so a re-run is another scan.
    expect(bullet).toContain('a re-run of a pull request\'s job draws a new seed');
    expect(bullet).toContain('a green re-run is not a fix');
    // And the one event that reports only is named as the one.
    expect(bullet).toContain('A dispatch fails as a pull request does');
    // The second identity: a leak blocks as 0178 §7 has it, and the text says so.
    expect(bullet).toContain('A leak fails the job as the two checks do');
    expect(bullet).toContain('0178 §7');
    expect(bullet).not.toContain('Report only, on every event');
  });

  it('reads Postgres and Node from the Dockerfiles that pin them, by tag and digest', () => {
    const images = stackImages(read);
    expect(images.postgres).toBe(fromOf(read('deploy/compose/postgres/Dockerfile'), 'x'));
    expect(images.node).toMatch(/^node:\d+\.\d+\.\d+-[a-z]+-slim@sha256:[0-9a-f]{64}$/);
    expect(read('apps/api/Dockerfile')).toContain(`FROM ${images.node} AS base`);
    expect(() => fromOf('FROM node:26 AS base\n', 'f', 'base')).toThrow(/not an image by tag and digest/);
    expect(() => fromOf('FROM a:1@sha256:' + 'a'.repeat(64) + '\nFROM b:1@sha256:' + 'b'.repeat(64) + '\n', 'f')).toThrow(/2 FROM lines/);
  });
});

describe('the proof: the known-bad fixture (3, 6)', () => {
  it('names the two faults the plan names, one per check that blocks', () => {
    expect(FIXTURE.faults.map((f) => f.check).sort()).toEqual([...BLOCKS].sort());
    expect(FIXTURE.dir).toBe('scripts/fixtures/schemathesis-known-bad');
    const description = read(`${FIXTURE.dir}/openapi.yaml`);
    for (const f of FIXTURE.faults) {
      const [method, path] = f.operation.split(' ') as [string, string];
      expect(description).toContain(`  ${path}:\n    ${method.toLowerCase()}:`);
    }
  });

  it('serves its faults for real: the secured operation answers without a token, and the other answers 500', async () => {
    const fixture = await startFixture();
    try {
      const open = await fetch(`http://${LOOPBACK}:${fixture.port}/answers-without-a-token`);
      expect(open.status).toBe(200);
      expect(await open.json()).toEqual({ ok: true });
      expect((await fetch(`http://${LOOPBACK}:${fixture.port}/throws`)).status).toBe(500);
    } finally {
      fixture.stop();
    }
  });

  it('starts on the next port when the first is in use, says so when none of three is free, and is the one place that starts the fixture', async () => {
    const holder = createServer();
    await new Promise<void>((held) => holder.listen(0, LOOPBACK, held));
    const taken = (holder.address() as AddressInfo).port;
    try {
      const first = [taken];
      const fixture = await startFixture(async () => first.shift() ?? freePort());
      try {
        expect(fixture.port).not.toBe(taken);
        expect((await fetch(`http://${LOOPBACK}:${fixture.port}/throws`)).status).toBe(500);
      } finally {
        fixture.stop();
      }
      await expect(startFixture(async () => taken)).rejects.toThrow(/none of three ports: Error: listen EADDRINUSE/);
    } finally {
      holder.close();
    }
    // A case that starts the fixture by itself, on a port of its own choosing, is the fault this mends.
    expect(read('scripts/a-scan-that-tried-the-running-api.unit.test.ts').match(/spawn\(process\.execPath/g)).toHaveLength(1);
  }, 60_000);

  it('holds when Schemathesis flagged both faults, and is RED when either is taken out of what it flagged', () => {
    const both = reading(FIXTURE_FLAGGED());
    expect(unflagged(both)).toEqual([]);
    for (const fault of FIXTURE.faults) {
      const d = FIXTURE_FLAGGED();
      d.failures = d.failures.map((f) => ({ ...f, operations: f.operations.filter((op) => !(f.code === (fault.check === 'ignored_auth' ? 'ST401' : 'ST101') && op === fault.operation)) }));
      const without = reading(d);
      expect(unflagged(without)).toEqual([fault]);
      const out = report({ image: SCHEMATHESIS, proof: without, othersProof: othersOk(), others: apiOk(), scan: reading(reportJson()) });
      expect(out.code).toBe(1);
      expect(out.markdown).toContain('The scan did not finish');
      expect(out.markdown).toContain(`\`${fault.check}\` on the fixture's \`${fault.operation}\``);
    }
  });

  it('is red when a fault is flagged by another check than its own', () => {
    const swapped = reading(reportJson({}, [
      { code: 'ST101', operations: ['GET /answers-without-a-token'] },
      { code: 'ST401', operations: ['GET /throws'] },
    ]));
    expect(unflagged(swapped)).toEqual([...FIXTURE.faults]);
  });

  it('is named by nothing that ships', () => {
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(join(ROOT, dir))) {
        if (name === 'node_modules' || name === 'dist' || name.startsWith('.')) continue;
        const rel = join(dir, name);
        if (statSync(join(ROOT, rel)).isDirectory()) walk(rel);
        else if (/\.(m?[jt]sx?|json|ya?ml)$/.test(name) && read(rel).includes('schemathesis-known-bad')) hits.push(rel);
      }
    };
    for (const top of ['apps', 'packages', 'site']) walk(top);
    expect(hits).toEqual([]);
  });
});

describe('the report: what fails, and what it names (4, 5)', () => {
  const proof = () => reading(FIXTURE_FLAGGED());

  /** What every summary's table says of a check that blocks, whichever event wrote it. */
  const GATED = "Every run but the night's";

  /** How a failed run's summary opens its verdict: a pull request's, and any other's. */
  const VERDICTS_OF_A_FAILED_RUN = ['**This pull request is blocked:**', '**This run fails:**'] as const;

  /** A scan that flagged something under every check, and under a code this script does not know. */
  const everything = () =>
    reading(reportJson({}, [
      { code: 'ST401', operations: ['GET /api/a-door'] },
      { code: 'ST101', operations: ['GET /api/b', 'POST /api/c'] },
      { code: 'ST103', operations: ['GET /api/b'] },
      { code: 'ST108', operations: ['GET /api/d'] },
      { code: 'ST999', operations: ['GET /api/e'] },
    ]));

  it('exits 0 whatever the API scan found on the night’s run, the one event that reports only, and counts each of the four checks', () => {
    expect(BLOCKS).toEqual(['ignored_auth', 'not_a_server_error']);
    expect(REPORTS_ONLY_ON).toBe('schedule');
    const out = report({ image: SCHEMATHESIS, event: REPORTS_ONLY_ON, proof: proof(), othersProof: othersOk(), others: apiOk(), scan: everything() });
    expect(out.code).toBe(0);
    expect(out.lines.join('\n')).not.toContain('::error::');
    expect(out.markdown).toContain('## Schemathesis against the API (report only)');
    for (const check of CHECKS) expect(out.markdown).toMatch(new RegExp(`\\| \`${check}\` \\| \\d+ \\|`));
    expect(out.markdown).toContain(`| \`ignored_auth\` | 1 | ${GATED} |`);
    expect(out.markdown).toContain(`| \`not_a_server_error\` | 2 | ${GATED} |`);
    expect(out.markdown).toContain('| `status_code_conformance` | 1 | Never |');
    expect(out.markdown).toContain('| ST999 title of ST999 | 1 | Never |');
    // Counted, and no operation of the API named under any check.
    for (const op of ['/api/a-door', '/api/b', '/api/c', '/api/d', '/api/e']) expect(out.markdown).not.toContain(op);
    expect(out.markdown).toContain('seed `1`');
    for (const check of BLOCKS) expect(out.lines.join('\n')).toContain(`::warning::${check}: `);
  });

  it('gives one reading one verdict under the one check name: every trigger of the workflow but the night’s fails on it, and so does an event nobody named', () => {
    // The job is `Schemathesis` on every event, and a required check is
    // matched by its name. A dispatch on a pull request's branch reports on
    // that pull request's own commit: report only, as T8 first had it, its
    // green would have lain over the pull request's red for the same reading.
    // The night's run is on main's commit, where no pull request waits for it.
    const triggers = Object.keys(triggersOf(YML));
    expect(triggers).toContain(REPORTS_ONLY_ON);
    expect(triggers.filter((t) => t !== REPORTS_ONLY_ON).sort()).toEqual(['pull_request', 'workflow_dispatch']);
    for (const event of [...triggers, 'merge_group', '']) {
      const out = report({ image: SCHEMATHESIS, event, proof: proof(), othersProof: othersOk(), others: apiOk(), scan: everything() });
      expect(out.code, event).toBe(event === REPORTS_ONLY_ON ? 0 : 1);
      expect(out.markdown.startsWith('## Schemathesis against the API (report only)\n'), event).toBe(event === REPORTS_ONLY_ON);
      // And every summary says the same of who it fails, whoever reads it.
      expect(out.markdown, event).toContain(`| \`ignored_auth\` | 1 | ${GATED} |`);
    }
  });

  it('fails a pull request and a dispatch alike when either blocking check flags an operation, by each of its codes, and names no operation (T8)', () => {
    for (const [event, verdict] of [['pull_request', VERDICTS_OF_A_FAILED_RUN[0]], ['workflow_dispatch', VERDICTS_OF_A_FAILED_RUN[1]]] as const) {
      for (const [code, check] of [['ST401', 'ignored_auth'], ['ST101', 'not_a_server_error'], ['ST102', 'not_a_server_error'], ['ST121', 'not_a_server_error']] as const) {
        const scan = reading(reportJson({}, [{ code, operations: ['GET /api/a-door'] }]));
        const out = report({ image: SCHEMATHESIS, event, proof: proof(), othersProof: othersOk(), others: apiOk(), scan });
        const what = `${event} ${code}`;
        expect(out.code, what).toBe(1);
        expect(out.lines.filter((l) => l.startsWith('::error::')), what).toEqual([expect.stringContaining(`${check}: 1 operation flagged`)]);
        expect(out.markdown, what).toContain(verdict);
        expect(out.markdown, what).toContain(`\`${check}\` flags 1 operation (an operation `);
        expect(out.lines.join('\n') + out.markdown, what).not.toContain('undefined');
        // The summary and the log of a pull request are public too: counted, never named.
        expect(out.markdown, what).not.toContain('a-door');
        expect(out.lines.join('\n'), what).not.toContain('a-door');
        // What its author needs to see the operation on a stack of their own.
        expect(out.markdown, what).toContain('seed `1`');
        expect(out.markdown, what).toContain('docs/testing.md');
        // No seed is given on a pull request, so a re-run is another scan, and its green proves nothing.
        expect(out.markdown, what).toContain('Only a run given that seed repeats this scan');
        expect(out.markdown, what).toContain('a green re-run is not a fix');
        // It is not a scan that did not finish, and does not say so.
        expect(out.markdown, what).not.toContain('The scan did not finish');
      }
      // Both at once: one error each, and both said in the summary's first lines.
      const out = report({ image: SCHEMATHESIS, event, proof: proof(), othersProof: othersOk(), others: apiOk(), scan: everything() });
      expect(out.code, event).toBe(1);
      expect(out.lines.filter((l) => l.startsWith('::error::')), event).toHaveLength(2);
      expect(out.markdown, event).toContain('`ignored_auth` flags 1 operation');
      expect(out.markdown, event).toContain('`not_a_server_error` flags 2 operations');
      expect(out.markdown.indexOf(verdict), event).toBeLessThan(out.markdown.indexOf('### The proof'));
      expect(out.markdown, event).toContain('## Schemathesis against the API (two checks and a leak fail this run)');
      // A dispatch is no pull request, and is not told it is one.
      expect(out.markdown.includes('This pull request is blocked'), event).toBe(event === 'pull_request');
    }
  });

  it('fails no pull request and no dispatch for what the conformance checks, an unknown code or a door the second identity found answering without a leak, nor one whose scan flagged nothing', () => {
    const conformance = reading(reportJson({}, [
      { code: 'ST103', operations: ['GET /api/b'] },
      { code: 'ST108', operations: ['GET /api/d'] },
      { code: 'ST999', operations: ['GET /api/e'] },
    ]));
    const others = apiOk([
      { operation: 'PUT /api/an-answering-door/{tenantId}', via: 'path', status: 200, carries: false },
      { operation: 'POST /api/a-body-first/{mappingId}', via: 'path', status: 400, carries: false },
    ]);
    for (const event of ['pull_request', 'workflow_dispatch']) {
      const out = report({ image: SCHEMATHESIS, event, proof: proof(), othersProof: othersOk(), others, scan: conformance });
      expect(out.code, event).toBe(0);
      expect(out.lines.join('\n'), event).not.toContain('::error::');
      for (const verdict of VERDICTS_OF_A_FAILED_RUN) expect(out.markdown, event).not.toContain(verdict);
      expect(out.markdown, event).toContain('| `status_code_conformance` | 1 | Never |');
      expect(out.markdown, event).toContain('| answered | 1 | 1 | Never |');
      const quiet = report({ image: SCHEMATHESIS, event, proof: proof(), othersProof: othersOk(), others: apiOk(), scan: reading(reportJson()) });
      expect(quiet.code, event).toBe(0);
      expect(quiet.markdown, event).toContain(`| \`ignored_auth\` | 0 | ${GATED} |`);
    }
  });

  it("counts 4.35.0's ST121, a server error on a malformed Accept header, under not_a_server_error", () => {
    const scan = reading(reportJson({}, [{ code: 'ST121', operations: ['GET /api/b'] }]));
    expect(scan.failures).toEqual([expect.objectContaining({ code: 'ST121', check: 'not_a_server_error' })]);
    expect(flagged(scan, 'not_a_server_error')).toEqual(['GET /api/b']);
  });

  it('counts the operations every check flags on the API and never names one', () => {
    expect(WITHHELD).toEqual(CHECKS);
    const scan = reading(reportJson({}, [{ code: 'ST401', operations: ['GET /api/a-door', 'GET /api/another-door'] }]));
    const out = report({ image: SCHEMATHESIS, event: REPORTS_ONLY_ON, proof: proof(), othersProof: othersOk(), others: apiOk(), scan });
    expect(out.code).toBe(0);
    expect(out.markdown).not.toContain('a-door');
    expect(out.lines.join('\n')).not.toContain('a-door');
    expect(out.markdown).toContain(`| \`ignored_auth\` | 2 | ${GATED} |`);
    expect(out.markdown).toContain('**No operation of the API is named here, under any check.**');
    // The fixture's are named: they are faults on purpose.
    expect(out.markdown).toContain('`ignored_auth` on `GET /answers-without-a-token`: flagged');
  });

  it('reads each way a run can end short as a scan that did not finish', () => {
    const cases: Array<[unknown, RegExp]> = [
      [reportJson({ complete: false, stop_reason: 'interrupted' }), /stopped before the end \(interrupted\)/],
      [reportJson({ stop_reason: 'failure_limit' }), /stopped before the end/],
      [reportJson({ operations: { total: 200, selected: 200, tested: 199, errored: 0, skipped: 1 } }), /tested 199 of the 200/],
      [reportJson({ operations: { total: 200, selected: 200, tested: 200, errored: 3, skipped: 0 } }), /could not test 3 operations/],
      [reportJson({ errors: [{ message: 'connection refused' }] }), /could not test 1 operation/],
      [{ nothing: true }, /shape it writes/],
      [reportJson({ failures: [{ title: 'no code' }] }), /without a code/],
    ];
    for (const [d, why] of cases) {
      const scan = readReport(d);
      expect(scan.stopped).toMatch(why);
      // On every event: on a pull request the job vouches for the two checks, and a scan that did not finish vouches for nothing.
      for (const event of ['schedule', 'workflow_dispatch', 'pull_request']) {
        const out = report({ image: SCHEMATHESIS, event, proof: proof(), othersProof: othersOk(), others: apiOk(), scan });
        expect(out.code, event).toBe(1);
        expect(out.markdown, event).toContain('The scan did not finish');
      }
    }
    const few = reading(reportJson({ operations: { total: 3, selected: 3, tested: 3, errored: 0, skipped: 0 } }));
    expect(report({ image: SCHEMATHESIS, proof: proof(), othersProof: othersOk(), others: apiOk(), scan: few }).markdown).toContain(`fewer than the ${MIN_OPERATIONS}`);
    const dir = tempDir('st-');
    expect(readRun(join(dir, 'none.json')).stopped).toBe('Schemathesis wrote no report');
    writeFileSync(join(dir, 'bad.json'), '{');
    expect(readRun(join(dir, 'bad.json')).stopped).toMatch(/not JSON/);
    // The seed as Schemathesis wrote it, 128 bits, not as JSON.parse rounds it.
    writeFileSync(join(dir, 'seed.json'), JSON.stringify(reportJson()).replace('"seed":1', '"seed":314032974253563520000123456789012345678'));
    expect((readRun(join(dir, 'seed.json')) as Reading).seed).toBe('314032974253563520000123456789012345678');
    expect(report({ image: SCHEMATHESIS }).code).toBe(1);
  });

  it('knows each check by Schemathesis’s codes, and lists an operation once per check', () => {
    const r = reading(reportJson({}, [
      { code: 'ST101', operations: ['GET /b', 'GET /a'] },
      { code: 'ST102', operations: ['GET /a'] },
    ]));
    expect(flagged(r, 'not_a_server_error')).toEqual(['GET /a', 'GET /b']);
  });
});

describe('an answer that is right on a stack with no way out (11)', () => {
  interface Operation {
    readonly responses?: Record<string, { readonly description?: string }>;
  }
  const paths = (parseYaml(readFileSync(resolve(ROOT, API_DESCRIPTION), 'utf8')) as { paths: Record<string, Record<string, Operation>> }).paths;

  it('is one status of one operation: the VAT check’s 503, for VIES', () => {
    expect(OUT_OF_REACH).toEqual([{ operation: 'POST /api/billing/party/check-vat', status: '503' }]);
  });

  it.each(OUT_OF_REACH)('$operation promises its $status in the description, with somebody else’s service as the reason, and no $status that is a 500', ({ operation, status }) => {
    const [method, path] = operation.split(' ') as [string, string];
    const answer = paths[path]?.[method.toLowerCase()]?.responses?.[status];
    expect(answer?.description).toMatch(/VIES/);
    // A 500 is a crash wherever it comes from, and a class of statuses would let one through.
    expect(status).toMatch(/^50[234]$/);
  });

  it('is told to Schemathesis for that operation alone, after the headers, with what it takes for no fault by itself', () => {
    const [headers, ...sections] = CONFIG.split('\n\n');
    expect(headers).toBe('headers = { Authorization = "Bearer ${DAST_TOKEN}" }');
    expect(sections).toHaveLength(OUT_OF_REACH.length);
    for (const [i, { operation, status }] of OUT_OF_REACH.entries()) {
      const [head, name, expected] = sections[i]!.trimEnd().split('\n');
      expect(head).toBe('[[operations]]');
      expect(name).toBe(`include-name = "${operation}"`);
      expect(expected?.startsWith('checks.not_a_server_error.expected-statuses = ')).toBe(true);
      expect(JSON.parse(expected!.split(' = ')[1]!)).toEqual([...NO_FAULT, status]);
    }
    expect(NO_FAULT).toEqual(['2xx', '3xx', '4xx']);
  });

  it('leaves out the 502 of a job that could not be queued: this stack has a queue, so that one would be ours', () => {
    const queued = Object.entries(paths).flatMap(([path, item]) =>
      Object.entries(item).filter(([, one]) => one.responses?.['502'] !== undefined).map(([method]) => `${method.toUpperCase()} ${path}`),
    );
    expect(queued).toContain('POST /api/migrations/{mappingId}/confirm');
    expect(OUT_OF_REACH.filter((row) => queued.includes(row.operation))).toEqual([]);
  });
});

describe('the run, against a stubbed docker (1, 3, 4, 7)', () => {
  function stub(fixture: unknown, api: unknown, others: { proof: unknown; api: unknown } = { proof: OTHERS_READ(), api: API_READ() }) {
    const calls: Array<{ args: string[]; env?: NodeJS.ProcessEnv; input?: string }> = [];
    const docker: Docker = (args, opts = {}) => {
      calls.push({ args, env: opts.env, input: opts.input });
      const i = args.indexOf('--report-json-path');
      if (i >= 0) {
        const out = args.find((a) => a.endsWith(':/out'))!.slice(0, -':/out'.length);
        const name = args[i + 1]!.replace('/out/', '');
        const body = name === 'fixture.json' ? fixture : api;
        if (body) writeFileSync(join(out, name), JSON.stringify(body));
      }
      if (args.some((a) => a.endsWith('/another-organisations-ids.mjs'))) {
        return said(args.some((a) => a.endsWith(OTHERS.description)) ? others.proof : others.api);
      }
      return { status: 0, stdout: '', stderr: '', error: undefined, signal: null };
    };
    return { calls, docker };
  }

  const go = (docker: Docker, env: NodeJS.ProcessEnv = {}) => {
    const masked: string[] = [];
    const out = tempDir('st-run-');
    return run({ root: ROOT, docker, env: { SCHEMATHESIS_IMAGE: SCHEMATHESIS, GITHUB_EVENT_NAME: 'schedule', ...env }, wait: async () => {}, mask: (v) => masked.push(v), out }).then((v) => ({ v, masked, out }));
  };

  it('composes the stack in one namespace with loopback only, runs the proof, then the API, and removes it all', async () => {
    const { calls, docker } = stub(FIXTURE_FLAGGED(), reportJson());
    const { v, masked, out } = await go(docker);
    expect(v.code).toBe(0);
    const runs = calls.filter((c) => c.args[0] === 'run');
    // Postgres alone has a network of its own, and it is none; everything else joins it.
    const networks = runs.map((c) => c.args[c.args.indexOf('--network') + 1]);
    expect(networks[0]).toBe('none');
    expect(new Set(networks.slice(1))).toEqual(new Set([`container:${CONTAINERS.db}`]));
    for (const c of calls) {
      expect(c.args).not.toContain('--publish');
      expect(c.args).not.toContain('-p');
      expect(c.args.join(' ')).not.toMatch(/--network[= ]host/);
      for (const url of c.args.join(' ').match(/https?:\/\/[^\s'`)]+/g) ?? []) expect(url).toMatch(/^http:\/\/127\.0\.0\.1:\d+/);
    }
    // Postgres runs as its own user, as the integration tests start it.
    const db = runs[0]!.args;
    expect(db.slice(db.indexOf('--user'), db.indexOf('--user') + 2)).toEqual(['--user', '70:70']);
    // The proof's scan comes before the API's.
    const scans = runs.filter((c) => c.args.includes(SCHEMATHESIS)).map((c) => c.args[c.args.indexOf('run', c.args.indexOf(SCHEMATHESIS)) + 1]);
    expect(scans).toEqual([`/src/${FIXTURE.dir}/openapi.yaml`, `/src/${API_DESCRIPTION}`]);
    // Every value made here is masked, and the token reaches Schemathesis by its environment only.
    expect(masked).toHaveLength(7);
    const token = masked[5]!;
    const other = masked[6]!;
    for (const c of calls) expect(c.args.join(' ')).not.toContain(other);
    const asks = calls.filter((c) => c.args.some((a) => a.endsWith('/another-organisations-ids.mjs')));
    expect(asks).toHaveLength(2);
    for (const c of asks) {
      expect(c.env?.OTHER_TOKEN).toBe(other);
      expect(c.args.slice(0, 5)).toEqual(['exec', '--env', 'OTHER_TOKEN', '--env', 'FIRST_IDS']);
    }
    expect(JSON.parse(asks[0]!.env!.FIRST_IDS!)).toEqual(OTHERS.ids);
    expect(JSON.parse(asks[1]!.env!.FIRST_IDS!)).toMatchObject({ tenantId: OTHERS.ids.tenantId, ownerEmail: 'owner-a@demo.openmigrate.test' });
    // The second identity is asked before Schemathesis scans the API, whose deletes take the first organisation's rows away.
    const at = (pred: (c: { args: string[] }) => boolean) => calls.findIndex(pred);
    expect(at((c) => c.args.some((a) => a.endsWith(API_DESCRIPTION)) && c.args[0] === 'exec')).toBeLessThan(at((c) => c.args.includes(`/src/${API_DESCRIPTION}`)));
    for (const c of calls) expect(c.args.join(' ')).not.toContain(token);
    for (const c of calls) for (const v of masked.slice(0, 5)) expect(c.args.join(' ')).not.toContain(v);
    for (const c of runs.filter((r) => r.args.includes(SCHEMATHESIS))) expect(c.env?.DAST_TOKEN).toBe(token);
    expect(readFileSync(join(out, 'schemathesis.toml'), 'utf8')).toBe(CONFIG);
    // app_user's password goes through stdin.
    expect(calls.find((c) => c.input)?.input).toContain(`ALTER ROLE app_user PASSWORD '${masked[1]}'`);
    // Removed at the start and at the end.
    const removed = calls.filter((c) => c.args[0] === 'rm');
    expect(removed).toHaveLength(2);
    expect(calls.at(-1)!.args).toEqual(['rm', '-f', ...Object.values(CONTAINERS)]);
  });

  it('gives the API its jobs database: the bring-up\'s jobs role, a password of the run\'s own, the worker\'s queues, before the API starts (9)', async () => {
    const { calls, docker } = stub(FIXTURE_FLAGGED(), reportJson());
    const { v, masked } = await go(docker);
    expect(v.code).toBe(0);
    const at = (pred: (c: (typeof calls)[number]) => boolean) => calls.findIndex(pred);
    // The bring-up's own file, as it is, through stdin.
    const role = at((c) => c.input === read(JOBS_ROLE_SQL));
    expect(role).toBeGreaterThan(-1);
    // Its password, the run's own and masked, through stdin too.
    const jobsPassword = masked[4]!;
    const password = at((c) => c.input === `ALTER ROLE ownpace_jobs PASSWORD '${jobsPassword}';\n`);
    expect(password).toBeGreaterThan(role);
    // The worker's runner installs the schema and the catalog's queues, as the jobs role, on loopback.
    const install = at((c) => c.args.some((a) => a.includes('PgBossJobRunner')));
    expect(install).toBeGreaterThan(password);
    expect(calls[install]!.env?.JOBS_DATABASE_URL).toBe(`postgresql://ownpace_jobs:${jobsPassword}@127.0.0.1:5432/ownpace`);
    expect(calls[install]!.args.join(' ')).not.toContain(jobsPassword);
    // And the API starts after, with the same URL by its environment only.
    const api = at((c) => c.args[0] === 'run' && c.args.includes(CONTAINERS.api));
    expect(api).toBeGreaterThan(install);
    expect(calls[api]!.args).toEqual(expect.arrayContaining(['--env', 'JOBS_DATABASE_URL']));
    expect(calls[api]!.env?.JOBS_DATABASE_URL).toBe(calls[install]!.env?.JOBS_DATABASE_URL);
  });

  it('starts the API with a request limit raised for the scan, through the setting an operator has (0178 T6)', async () => {
    // The API limits every /api request per address (apps/api/src/api-rate-limit.ts),
    // and the scan sends about ten thousand a minute from one. Raised, not
    // switched off: the limiter runs as it ships, and nothing in the API knows
    // a scan from a caller. Its default would answer most of the scan 429.
    const { DEFAULT_API_RATE_LIMIT } = await import('../apps/api/src/api-rate-limit.ts');
    expect(SCAN_API_REQUESTS_PER_MINUTE).toBeGreaterThanOrEqual(50 * DEFAULT_API_RATE_LIMIT.max);
    const { calls, docker } = stub(FIXTURE_FLAGGED(), reportJson());
    const { v } = await go(docker);
    expect(v.code).toBe(0);
    const api = calls.find((c) => c.args[0] === 'run' && c.args.includes(CONTAINERS.api))!;
    expect(api.args).toEqual(expect.arrayContaining(['--env', 'API_MAX_REQUESTS_PER_MINUTE']));
    expect(api.env?.API_MAX_REQUESTS_PER_MINUTE).toBe(String(SCAN_API_REQUESTS_PER_MINUTE));
  });

  it('stops, as a scan that did not finish, when the jobs role or its queues are not made', async () => {
    for (const failing of [(c: { input?: string }) => c.input === read(JOBS_ROLE_SQL), (c: { args: string[] }) => c.args.some((a) => a.includes('PgBossJobRunner'))]) {
      const base = stub(FIXTURE_FLAGGED(), reportJson());
      const docker: Docker = (args, opts) => (failing({ args, input: opts?.input }) ? { status: 1, stdout: '', stderr: 'no', error: undefined, signal: null } : base.docker(args, opts));
      const { v } = await go(docker);
      expect(v.code).toBe(1);
      expect(v.markdown).toMatch(/The scan did not finish:.*jobs/);
      expect(base.calls.some((c) => c.args[0] === 'run' && c.args.includes(CONTAINERS.api))).toBe(false);
    }
  });

  it('fails a pull request’s run and a dispatch’s whose scan of the API flags a blocking check, passes the same reading at night, and scans all three alike (4)', async () => {
    const flaggedApi = () => reportJson({}, [{ code: 'ST401', operations: ['GET /api/a-door'] }]);
    const scanned: string[] = [];
    for (const [event, code] of [['pull_request', 1], ['workflow_dispatch', 1], [REPORTS_ONLY_ON, 0]] as const) {
      const { calls, docker } = stub(FIXTURE_FLAGGED(), flaggedApi());
      const { v, out } = await go(docker, { GITHUB_EVENT_NAME: event });
      expect(v.code, event).toBe(code);
      expect(v.markdown.includes(event === 'pull_request' ? '**This pull request is blocked:**' : '**This run fails:**'), event).toBe(code === 1);
      // The stack is removed whatever the verdict.
      expect(calls.at(-1)!.args).toEqual(['rm', '-f', ...Object.values(CONTAINERS)]);
      const api = calls.find((c) => c.args.includes(`/src/${API_DESCRIPTION}`))!;
      expect(api.args[api.args.indexOf('--max-examples') + 1]).toBe(String(MAX_EXAMPLES));
      scanned.push(api.args.join(' ').replaceAll(out, '<out>'));
    }
    // One scan, whatever starts it: the same checks, phases and cap on a pull request as at night.
    expect(new Set(scanned).size).toBe(1);
  });

  it('never scans the API when the proof does not hold', async () => {
    const d = FIXTURE_FLAGGED();
    d.failures = d.failures.filter((f) => f.code !== 'ST401');
    const { calls, docker } = stub(d, reportJson());
    const { v } = await go(docker);
    expect(v.code).toBe(1);
    expect(calls.some((c) => c.args.includes(`/src/${API_DESCRIPTION}`))).toBe(false);
  });

  it('fails, running nothing, when SCHEMATHESIS_IMAGE is not the image by a tag and its digest', async () => {
    for (const image of ['', 'schemathesis/schemathesis:stable', 'schemathesis/schemathesis:4.34.0', `other/schemathesis:4.34.0@sha256:${'a'.repeat(64)}`]) {
      const { calls, docker } = stub(null, null);
      const { v } = await go(docker, { SCHEMATHESIS_IMAGE: image });
      expect(v.code).toBe(1);
      expect(calls).toEqual([]);
    }
  });

  it('fails when an image cannot be pulled, or a piece of the stack does not come up', async () => {
    for (const failing of ['pull', 'pg_isready', 'seed-managed.ts', 'src/index.ts']) {
      const base = stub(FIXTURE_FLAGGED(), reportJson());
      const docker: Docker = (args, opts) => (args.some((a) => a === failing || a.endsWith(`/${failing}`)) ? { status: 1, stdout: '', stderr: 'no', error: undefined, signal: null } : base.docker(args, opts));
      const { v } = await go(docker);
      expect(v.code).toBe(1);
      expect(v.markdown).toContain('The scan did not finish');
      expect(base.calls.at(-1)!.args[0]).toBe('rm');
    }
  });

  it('proves each member’s token is accepted at /api/me before it is used, by environment only (10)', async () => {
    const { calls, docker } = stub(FIXTURE_FLAGGED(), reportJson());
    const { v, masked } = await go(docker);
    expect(v.code).toBe(0);
    const proofs = calls.filter((c) => c.args.join(' ').includes(SIGNED_IN_AT));
    expect(proofs.map((c) => c.env?.PROBE_TOKEN)).toEqual([masked[5], masked[6]]);
    for (const c of proofs) {
      expect(c.args).toEqual(expect.arrayContaining(['exec', '--env', 'PROBE_TOKEN']));
      for (const t of [masked[5]!, masked[6]!]) expect(c.args.join(' ')).not.toContain(t);
    }
    const at = (pred: (c: (typeof calls)[number]) => boolean) => calls.findIndex(pred);
    expect(at((c) => c.env?.PROBE_TOKEN === masked[5])).toBeLessThan(at((c) => c.args[0] === 'run' && c.args.includes(SCHEMATHESIS)));
    expect(at((c) => c.env?.PROBE_TOKEN === masked[6])).toBeLessThan(at((c) => c.args.some((a) => a.endsWith('/another-organisations-ids.mjs'))));
  });

  it('stops, asking and scanning nothing, when a token is not accepted: 401s would read as refusals (10)', async () => {
    for (const which of [0, 1]) {
      const base = stub(FIXTURE_FLAGGED(), reportJson());
      let seen = -1;
      const docker: Docker = (args, opts) => {
        if (args.join(' ').includes(SIGNED_IN_AT)) {
          seen += 1;
          if (seen === which) return { status: 1, stdout: '', stderr: '401', error: undefined, signal: null };
        }
        return base.docker(args, opts);
      };
      const { v } = await go(docker);
      expect(v.code).toBe(1);
      expect(v.markdown).toMatch(/The scan did not finish:.*token was not accepted/);
      expect(base.calls.some((c) => c.args.includes(`/src/${API_DESCRIPTION}`))).toBe(false);
    }
  });

  it('makes a person of the first organisation before its ids are read, so the person doors are asked (10)', async () => {
    const { calls, docker } = stub(FIXTURE_FLAGGED(), reportJson());
    await go(docker);
    const made = calls.findIndex((c) => c.input === FIRST_PERSON_SQL);
    const read = calls.findIndex((c) => c.args.includes(FIRST_ID_QUERIES.personId!));
    expect(made).toBeGreaterThan(-1);
    expect(made).toBeLessThan(read);
    expect(FIRST_PERSON_SQL).toContain(OTHERS.ids.tenantId);
  });

  it('passes a dispatch’s seed to the API’s scan when it is digits, and no other', async () => {
    for (const [seed, passed] of [['12345', true], ['1; rm -rf /', false], ['', false]] as const) {
      const { calls, docker } = stub(FIXTURE_FLAGGED(), reportJson());
      await go(docker, { SCHEMATHESIS_SEED: seed });
      const api = calls.find((c) => c.args.includes(`/src/${API_DESCRIPTION}`))!;
      expect(api.args.includes('--seed')).toBe(passed);
    }
  });

  it('reads no report an earlier run left behind', async () => {
    const { docker } = stub(null, null);
    const out = tempDir('st-old-');
    writeFileSync(join(out, 'fixture.json'), JSON.stringify(FIXTURE_FLAGGED()));
    writeFileSync(join(out, 'api.json'), JSON.stringify(reportJson()));
    const v = await run({ root: ROOT, docker, env: { SCHEMATHESIS_IMAGE: SCHEMATHESIS }, wait: async () => {}, mask: () => {}, out });
    expect(v.code).toBe(1);
    expect(existsSync(join(out, 'api.json'))).toBe(false);
  });

  it('runs every scan of Schemathesis sandboxed, in the reports’ directory, over the checkout read-only', () => {
    const args = scanArgs(SCHEMATHESIS, { root: '/r', out: '/o', description: 'x.yaml', port: 1, report: 'r.json' });
    expect(args).toEqual(expect.arrayContaining(['--cap-drop', 'ALL', '--security-opt', 'no-new-privileges', '/r:/src:ro', '/o:/out', '--generation-database', 'none']));
    expect(args[args.indexOf('--workdir') + 1]).toBe('/out');
    expect(args[args.indexOf('--checks') + 1]).toBe(CHECKS.join(','));
  });
});

describe('the second identity: the first organisation’s ids with the second’s token (0178 T10, D7 (a))', () => {
  const proof = () => reading(FIXTURE_FLAGGED());
  const withOthers = (othersProof: ReturnType<typeof readOthers>, others: ReturnType<typeof readOthers> = apiOk(), event = '', scan: ReturnType<typeof readReport> = reading(reportJson())) =>
    report({ image: SCHEMATHESIS, event, proof: proof(), othersProof, others, scan });
  const LEAK = { operation: 'GET /api/a-leaking-door/{tenantId}', via: 'path', status: 200, carries: true };

  it('reads 401, 403 and 404 as a refusal, a 2xx or 3xx carrying the first organisation’s values as a leak, one without as answered, and the rest as other', () => {
    for (const s of [401, 403, 404]) expect(classify(s)).toBe('refused');
    for (const s of [200, 201, 204, 302]) expect(classify(s)).toBe('answered');
    for (const s of [0, 400, 409, 410, 422, 429, 500, 503]) expect(classify(s)).toBe('other');
    expect(verdictOf({ status: 200, carries: true })).toBe('leak');
    expect(verdictOf({ status: 200, carries: false })).toBe('answered');
    expect(verdictOf({ status: 404, carries: true })).toBe('refused');
  });

  it('serves its leak for real: the fixture answers whoever asks with the organisation the path names, and refuses the kept door', async () => {
    const fixture = await startFixture();
    try {
      const leak = await fetch(`http://${LOOPBACK}:${fixture.port}/orgs/${OTHERS.ids.tenantId}/things`);
      expect(leak.status).toBe(200);
      expect(await leak.text()).toContain(OTHERS.ids.tenantId);
      expect((await fetch(`http://${LOOPBACK}:${fixture.port}/orgs/${OTHERS.ids.tenantId}/kept`)).status).toBe(404);
    } finally {
      fixture.stop();
    }
  });

  it('holds when the leak is read as a leak and the kept door as a refusal, and is RED when the leak is taken out of what it flagged', () => {
    expect(othersUnproved(othersOk() as never)).toEqual([]);
    expect(withOthers(othersOk()).code).toBe(0);
    const healed = OTHERS_READ();
    healed.asked = healed.asked.map((a) => (a.operation.endsWith('/things') ? { ...a, status: 404, carries: false } : a));
    const out = withOthers(readOthers(said(healed)));
    expect(out.code).toBe(1);
    expect(out.markdown).toContain("did not read the fixture's `GET /orgs/{tenantId}/things` as a leak");
    // A leak with nothing of the first organisation's in it is answered, not a leak: red too.
    const empty = OTHERS_READ();
    empty.asked = empty.asked.map((a) => (a.operation.endsWith('/things') ? { ...a, carries: false } : a));
    expect(withOthers(readOthers(said(empty))).code).toBe(1);
    // And a kept door that answered is red: the reading would call everything a refusal or nothing.
    const opened = OTHERS_READ();
    opened.asked = opened.asked.map((a) => (a.operation.endsWith('/kept') ? { ...a, status: 200 } : a));
    expect(withOthers(readOthers(said(opened))).markdown).toContain("did not read the fixture's `GET /orgs/{tenantId}/kept` as a refusal");
  });

  it('asks the API only once its proof holds, and never scans the API when it does not', async () => {
    const calls: string[][] = [];
    const healed = OTHERS_READ();
    healed.asked = healed.asked.filter((a) => !a.operation.endsWith('/things'));
    const docker: Docker = (args) => {
      calls.push(args);
      const i = args.indexOf('--report-json-path');
      if (i >= 0) writeFileSync(join(args.find((a) => a.endsWith(':/out'))!.slice(0, -5), args[i + 1]!.replace('/out/', '')), JSON.stringify(FIXTURE_FLAGGED()));
      if (args.some((a) => a.endsWith('/another-organisations-ids.mjs'))) return said(healed);
      return { status: 0, stdout: '', stderr: '', error: undefined, signal: null };
    };
    const v = await run({ root: ROOT, docker, env: { SCHEMATHESIS_IMAGE: SCHEMATHESIS }, wait: async () => {}, mask: () => {}, out: tempDir('st-oth-') });
    expect(v.code).toBe(1);
    expect(calls.filter((c) => c.some((a) => a.endsWith('/another-organisations-ids.mjs')))).toHaveLength(1);
    expect(calls.some((c) => c.includes(`/src/${API_DESCRIPTION}`))).toBe(false);
  });

  it('counts every verdict on the API and names no operation, not asked ones included', () => {
    expect(OTHERS_WITHHELD).toEqual(['leak', 'answered', 'other', 'refused']);
    const out = withOthers(othersOk(), apiOk([
      LEAK,
      { operation: 'PUT /api/an-answering-door/{tenantId}', via: 'path', status: 200, carries: false },
      { operation: 'POST /api/a-body-first/{mappingId}', via: 'path', status: 400, carries: false },
    ]), REPORTS_ONLY_ON);
    expect(out.code).toBe(0);
    for (const hidden of ['a-leaking-door', 'an-answering-door', 'a-body-first', '/api/x/{link}', '/api/r0/']) {
      expect(out.markdown).not.toContain(hidden);
      expect(out.lines.join('\n')).not.toContain(hidden);
    }
    expect(out.markdown).toContain("| leak | 1 | 1 | Every run but the night's |");
    expect(out.markdown).toContain('| answered | 1 | 1 | Never |');
    expect(out.markdown).toContain('| other | 1 | 1 | Never |');
    expect(out.markdown).toContain('| not asked | — | 1 | Never |');
    expect(out.lines.filter((l) => l.startsWith('::error::'))).toEqual([]);
    expect(out.markdown).toContain('**No operation of the API is named here, under any verdict.**');
    // The fixture's doors are named: they are faults on purpose.
    expect(out.markdown).toContain('`GET /orgs/{tenantId}/things` must be read as a leak: it is');
  });

  it('fails a pull request, a dispatch and any other run but the night’s on a leak, and names no operation (2026-12-23)', () => {
    // Until then a leak was a warning in a green job: another organisation's
    // data served, found before the merge, and merged.
    expect(OTHERS_BLOCKS).toEqual(['leak']);
    for (const event of [...Object.keys(triggersOf(YML)), 'merge_group', '']) {
      const out = withOthers(othersOk(), apiOk([LEAK, { ...LEAK, via: 'header' }]), event);
      const night = event === REPORTS_ONLY_ON;
      expect(out.code, event).toBe(night ? 0 : 1);
      expect(out.lines.filter((l) => l.startsWith('::error::')), event).toEqual(night ? [] : [expect.stringContaining('second identity: 1 operation read as a leak')]);
      expect(out.lines.filter((l) => l.startsWith('::warning::')), event).toEqual(night ? [expect.stringContaining('second identity: 1 operation read as a leak')] : []);
      for (const text of [out.markdown, out.lines.join('\n')]) expect(text, event).not.toContain('a-leaking-door');
      if (night) continue;
      const verdict = event === 'pull_request' ? '**This pull request is blocked:**' : '**This run fails:**';
      expect(out.markdown, event).toContain(`${verdict} the second identity reads 1 operation as a leak`);
      expect(out.markdown.indexOf(verdict), event).toBeLessThan(out.markdown.indexOf('### The proof'));
      // What is asked does not come from the seed, so the reader is not sent to one.
      expect(out.markdown, event).toContain('It asks the same on every run');
      expect(out.markdown, event).not.toContain('Only a run given that seed');
      expect(out.markdown, event).toContain('docs/testing.md');
      expect(out.markdown, event).toContain('SECURITY.md');
      expect(out.markdown, event).not.toContain('The scan did not finish');
    }
  });

  it('says a leak beside what Schemathesis flags, each with its own way to see it, and still says it when the scan after it did not finish', () => {
    const both = withOthers(othersOk(), apiOk([LEAK]), 'pull_request', reading(reportJson({}, [{ code: 'ST401', operations: ['GET /api/a-door'] }])));
    expect(both.code).toBe(1);
    expect(both.lines.filter((l) => l.startsWith('::error::'))).toHaveLength(2);
    expect(both.markdown).toContain('`ignored_auth` flags 1 operation');
    expect(both.markdown).toContain('the second identity reads 1 operation as a leak');
    expect(both.markdown).toContain('Only a run given that seed repeats this scan');
    expect(both.markdown.match(/This pull request is blocked/g)).toHaveLength(1);
    const stopped = withOthers(othersOk(), apiOk([LEAK]), 'pull_request', readReport(reportJson({ complete: false, stop_reason: 'interrupted' })));
    expect(stopped.code).toBe(1);
    expect(stopped.markdown).toContain('The scan did not finish');
    expect(stopped.lines).toContainEqual(expect.stringMatching(/^::error::second identity: 1 operation read as a leak/));
  });

  it('fails a pull request’s whole run on a leak, passes the same reading at night, and removes the stack either way', async () => {
    for (const [event, code] of [['pull_request', 1], ['workflow_dispatch', 1], [REPORTS_ONLY_ON, 0]] as const) {
      const calls: string[][] = [];
      const docker: Docker = (args) => {
        calls.push(args);
        const i = args.indexOf('--report-json-path');
        if (i >= 0) writeFileSync(join(args.find((a) => a.endsWith(':/out'))!.slice(0, -5), args[i + 1]!.replace('/out/', '')), JSON.stringify(args[i + 1] === '/out/fixture.json' ? FIXTURE_FLAGGED() : reportJson()));
        if (args.some((a) => a.endsWith('/another-organisations-ids.mjs'))) return said(args.some((a) => a.endsWith(OTHERS.description)) ? OTHERS_READ() : API_READ([LEAK]));
        return { status: 0, stdout: '', stderr: '', error: undefined, signal: null };
      };
      const v = await run({ root: ROOT, docker, env: { SCHEMATHESIS_IMAGE: SCHEMATHESIS, GITHUB_EVENT_NAME: event }, wait: async () => {}, mask: () => {}, out: tempDir('st-leak-') });
      expect(v.code, event).toBe(code);
      expect(calls.at(-1), event).toEqual(['rm', '-f', ...Object.values(CONTAINERS)]);
    }
  });

  it('reads each way the check can end short as one that did not finish', () => {
    const cases: Array<[ReturnType<typeof readOthers>, RegExp]> = [
      [readOthers({ status: 1, stdout: '', stderr: 'boom', error: undefined, signal: null }), /did not run to its end \(exit 1: boom\)/],
      [readOthers({ status: 0, stdout: 'not json', stderr: '', error: undefined, signal: null }), /wrote no JSON/],
      [readOthers(said({ asked: 'x' })), /no asked and not-asked lists/],
      [readOthers(said({ asked: [{ operation: 'GET /a', via: 'path', status: 0, carries: false }], notAsked: [] })), /1 ask had no answer/],
    ];
    for (const [r, why] of cases) {
      expect(r.stopped).toMatch(why);
      expect(withOthers(othersOk(), r).code).toBe(1);
      expect(withOthers(r).code).toBe(1);
    }
    expect(withOthers(othersOk(), apiOk([], MIN_ASKS - 1)).markdown).toContain(`fewer than the ${MIN_ASKS}`);
    expect(report({ image: SCHEMATHESIS, proof: proof(), scan: reading(reportJson()) }).code).toBe(1);
  });

  it('asks every secured operation it can fill, by the path when it holds an id and by the header always, and names what it could not fill', () => {
    const doc = {
      security: [{ bearerAuth: [] }],
      paths: {
        '/api/tenants/{tenantId}/members/{memberId}': { get: {}, delete: {} },
        '/api/connections/{id}': { put: {} },
        '/api/access-requests/{id}': { post: {} },
        '/api/migrations/{mappingId}/domains/{domain}/stop': {
          post: { parameters: [{ name: 'domain', in: 'path', schema: { enum: ['email', 'calendar'] } }] },
        },
        '/api/me': { get: {} },
        '/health': { get: { security: [] } },
        '/api/grant/{link}': { get: {} },
      },
    };
    const ids = { tenantId: 't', mappingId: 'm', memberId: 'u', connectionId: 'c' };
    const { asks, notAsked } = asksFor(doc, ids);
    expect(asks.map((a) => `${a.via} ${a.method} ${a.url}${a.body === null ? '' : ' {}'}`)).toEqual([
      'path GET /api/tenants/t/members/u',
      'header GET /api/tenants/t/members/u',
      'path DELETE /api/tenants/t/members/u',
      'header DELETE /api/tenants/t/members/u',
      'path PUT /api/connections/c {}',
      'header PUT /api/connections/c {}',
      'path POST /api/migrations/m/domains/email/stop {}',
      'header POST /api/migrations/m/domains/email/stop {}',
      'header GET /api/me',
    ]);
    expect(notAsked).toEqual([
      { operation: 'POST /api/access-requests/{id}', why: 'no id of the first organisation for {id}' },
      { operation: 'GET /api/grant/{link}', why: 'no id of the first organisation for {link}' },
    ]);
    expect(TENANT_HEADER).toBe('x-ownpace-tenant');
    expect(read('apps/api/src/middleware/auth.ts')).toContain(`export const TENANT_HEADER = '${TENANT_HEADER}';`);
  });

  it('asks the real description at least MIN_ASKS times, and the fixture’s doors both ways', () => {
    const { asks } = asksFor(parseYaml(read(API_DESCRIPTION)), { tenantId: 't', mappingId: 'm', memberId: 'u', connectionId: 'c', personId: 'p' });
    expect(asks.length).toBeGreaterThanOrEqual(MIN_ASKS);
    const fx = asksFor(parseYaml(read(OTHERS.description)), OTHERS.ids).asks.map((a) => `${a.via} ${a.operation}`);
    expect(fx).toEqual([...OTHERS.leaks, ...OTHERS.refuses].flatMap((op) => [`path ${op}`, `header ${op}`]));
    expect(withVerdict(readOthers(said(OTHERS_READ())) as never, 'leak')).toEqual(OTHERS.leaks);
  });
});
