// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A RELEASE PREFLIGHT THAT SAID YES TOO SOON: on 2026-10-22 the names check passed `v0.2.0-alpha.2` while `CHANGELOG.md`'s `[Unreleased]` still held about 170 lines above a section dated 2026-10-11 (workplan 0146 T2, the fold not done).
 *
 * ## What it is
 *
 * `scripts/release-preflight.mjs` is the first job of the Release workflow.
 * It reads, writes nothing, and prints one line per check, `pass` or
 * `refuse`, so the owner sees every reason at once instead of the first. In
 * release mode one refusal stops the run before anything is written; in
 * preflight mode the run is red with the list; in rehearse mode the list is
 * carried to the end of the run, which then says the real run would have
 * stopped there.
 *
 * ## The order, and why (the critique of 2026-10-22)
 *
 * 1. `resolve`: the inputs; dispatched from `main`; the commit (given, or the
 *    one the nights pick, or the existing tag's in verify mode); the release
 *    before it; and whether the commit is on `main`'s first-parent line, by
 *    `git merge-base` BEFORE a worktree is made, so a commit that is not on
 *    `main` is a refusal and not a git error.
 * 2. `names`, a step of its own with no token in it: the candidate's own
 *    `release-names-agree.mjs`. A process can read its parent's environment,
 *    so the token is kept out of the step, not only out of the spawn (the
 *    review of 2026-10-23).
 * 3. `check`, with the candidate checked out beside `main`: the tag is free
 *    (or Release's own, at the commit), no branch is named like it, the API
 *    contract's version, the changelog folded, CI's push run on the commit
 *    with lint, unit, UI and integration actually run, Security Scan's push
 *    run on it, and the nights.
 * 4. The install, with no token in the step.
 * 5. `callees`: the workflows Release will dispatch, read from the
 *    candidate with the candidate's own YAML parser (`createRequire`), offer
 *    the inputs Release passes.
 * 6. The upgrade gates (`release-upgrade-gates.mjs`).
 * 7. `verdict`: counts, and refuses any check that should have run and did
 *    not, and any step that ended in an error rather than a line.
 *
 * ## What this test holds
 *
 * Each check refuses the shape that would have let a bad tag through, on
 * real inputs where there are any: `main`'s `CHANGELOG.md` as it stood on
 * 2026-10-23, frozen (entries under `[Unreleased]`, a section twelve days
 * old), `main`'s `openapi.yaml`, CI's jobs of run 39866562875, the workflows
 * as they are. And in rehearse mode it carries the record's refusals to the
 * end of the run, but never one that says which commit this is: a commit
 * that is not on `main` never reaches the gate scan.
 *
 * ## The open code-scanning alerts, read whole and grouped (2026-10-23)
 *
 * The preflight's first run printed one count, *"67 critical and 100 high
 * code-scanning alert(s) open on main"*, and the 100 was the page size: it
 * read one page of each severity. A count is no triage either: nobody can
 * tell from it whether the repository's own lockfile or one of the 26 images
 * of the image scan holds them. So the alerts are read page by page
 * (`getAll` in `scripts/release-github.mjs`, a cap that refuses to stop
 * silently), kept only as far as the whitelist `slimAlert` keeps them (the
 * API's alert names the accounts that dismissed it or were assigned it), and
 * printed as one note per tool and analysis category, with each group's most
 * alerted rule ids and, for an image scan's category, the image. Still a
 * note, never a refusal (the owner's decision 11). The alerts it is held
 * against, `scripts/fixtures/release/code-scanning-alerts-hand-made.json`,
 * are written by hand in the API's shape and passed through `slimAlert`: the
 * session that wrote them had a token code scanning answers 403 ("Resource
 * not accessible by integration"). The categories are the real ones (the
 * repository scan's, and `trivy-image-<name>` for images the image scan
 * lists); the rule ids and their counts are illustrative.
 *
 * ## The report job's result is about reports (2026-12-18)
 *
 * The image gate reads a report job that did not pass as "an image scan left
 * no report". Until 2026-12-18 that job also failed when GitHub refused one
 * call that keeps an issue, with every report read and the gate document
 * written: the scan of a clean C would have been refused for a report no
 * image lacked. The report command now fails for a report alone
 * (`a-refusal-in-a-green-run` holds how an issue is kept), and this holds the
 * two scripts together: the command is run as the job runs it, with a `gh`
 * that answers no call, and what it exits with and writes is what the gate
 * is given.
 *
 * ## The wait for C's own runs (2026-12-23)
 *
 * Release #88, dispatched nine minutes after alpha.41's fold merged, refused one thing: C's CI run
 * was still running, as it was for 37 minutes after a merge then. The owner had to come back and dispatch
 * it again, and said yes to a preflight that waits (*"Release preflight waiting for C's checks:
 * yes"*). It waits only where a wait can help: while every refusal is of a run of C that has not
 * ended, the checks those runs hold are read again every minute, 75 minutes at most. Anything else
 * that refuses is said at once, a run that ends red ends the wait, and what refuses is what refused
 * before. Held here on a clock of its own, over runs that end at a minute each. The image scan's
 * report job is listed only once the jobs it needs have ended, so a scan still running read as no
 * scan at all until then; now it is one that runs.
 *
 * ## A waiver waives the wait, not the proof (2026-12-23)
 *
 * v0.2.0-alpha.41 was tagged on a commit that neither E2E (managed) nor E2E (self-hosted) had run.
 * Its nights were waived. For alpha.37 to alpha.40 somebody had started both gates on the commit in
 * their place; for alpha.41 nobody had, and the preflight noted the nights as waived and passed. Now
 * it asks for one green run of each gate on the commit, whatever is waived, and waits for one that
 * still goes. Held here: how a re-run, a cancelled run, a red one, and a run started for something
 * else count.
 *
 * ## The owner's waiver of the nights (2026-10-30)
 *
 * The owner, for alpha.3: *"I approve alpha.3 tag now, we skip the waiting
 * days. No one is in the alpha yet."* Release had no way to take that: the
 * only way past the nights was a tag pushed by hand, the unordered path that
 * broke alpha.1. The input `waive_nights` holds the owner's reason. With it,
 * the nights' refusals are notes that quote it, and nothing else changes:
 * the commit must be given (there are no nights to pick one), and every other
 * check refuses as it did. Verify mode refuses a waiver, since it reads no
 * nights. The text goes into a public tag message and a job summary, so this
 * holds what it may be: one line, at most 300 characters, with a letter or a
 * digit, no backtick, `<`, `$(`, `${`, `@`, control character or character
 * that shows nothing, and a refusal never repeats it. It never runs: the
 * resolve step is run as the workflow runs it, with a command in the text,
 * and nothing is made.
 *
 * The review of 2026-10-30 narrowed it. It is taken only for a version in
 * `WAIVER_VERSIONS` (alpha.3, alpha.4, alpha.5, alpha.6, alpha.7, alpha.8, alpha.9, alpha.10, alpha.11, alpha.12, alpha.13, alpha.14, alpha.15, alpha.16, alpha.17, alpha.18, alpha.19, alpha.20, alpha.21, alpha.22, alpha.23, alpha.24, alpha.25, alpha.26, alpha.27, alpha.28, alpha.29, alpha.30, alpha.31, alpha.32, alpha.33, alpha.34, alpha.35, alpha.36, alpha.37, alpha.38, alpha.39, alpha.40, alpha.41, alpha.42, alpha.43, alpha.44, alpha.45, alpha.46, alpha.47, alpha.48, alpha.49, alpha.50, alpha.51, alpha.52, alpha.53, alpha.54, alpha.55, alpha.56, alpha.57, alpha.58, alpha.59, alpha.60, alpha.61 and alpha.62, the ones the owner named), each a pre-release,
 * and never from an app's bot, whose name the tag would put on the owner's
 * words. A run that refused before it read the nights says so, never that
 * they were waived. The check step's `waived` output says whether it used
 * the waiver, and the tag job uses it only then: the approver read a summary
 * that said "not used".
 */

import { describe, it, expect, vi } from 'vitest';
import { execFile, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { crc32 } from 'node:zlib';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { promisify } from 'node:util';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import {
  MODES,
  INTEGRATION_SHARDS,
  REQUIRED_CI_JOBS,
  UNIT_SHARDS,
  validateInputs,
  dispatchedFromMain,
  previousTag,
  candidateOnMain,
  changelogFolded,
  openapiAgrees,
  ciGreen,
  scanGreenOnMain,
  windowsSmokeGreen,
  WINDOWS_SMOKE_JOB,
  gateGreen,
  tagFree,
  refUnambiguous,
  calleesDispatchable,
  approvalNote,
  alertsNote,
  alertsNotes,
  alertGroups,
  readOpenAlerts,
  openAlertsNotes,
  REPOSITORY_SCAN_CATEGORY,
  TOP_RULES,
  candidateEnv,
  verdict,
  RESOLVE_CHECKS,
  resolveStep,
  checkStep,
  EXPECTED_CHECKS,
  WAIT,
  IMAGE_REPORT_JOB,
  imageScanClear,
  readImageScan,
} from './release-preflight.mjs';
import { ACCEPT_FILE, GATE_ARTIFACT, GATE_FILE, gateDocument, main as imageScan, readAccepted, readGateDocument, summarize, type AcceptEntry, type GateDocument, type ScanImage } from './image-scan.mjs';
import { COUNTED, countNights, readWaiver, waiveNights, WAIVER_MAX, WAIVER_MODES, WAIVER_VERSIONS } from './release-nights.mjs';
import type { Run } from './release-nights.mjs';
import { parseSemVer } from './release-names-agree.mjs';
import type { Line, Alert } from './release-preflight.mjs';
import { tagDecision } from './release-cut-tag.mjs';
import { ALERT_FIELDS, ALERT_INSTANCE_FIELDS, ALERT_RULE_FIELDS, ALERT_TOOL_FIELDS, NEVER_RECORDED, getAll, github, slimAlert } from './release-github.mjs';
import type { Client } from './release-github.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8');
const read_ = read;
const fixture = <T>(name: string): T => JSON.parse(read(`scripts/fixtures/release/${name}`)) as T;

const C = '721c6ea82bf0214e2d132c37e84d8da2d43247bc';
const OTHER = '91b49de91f1ce654b103a5a1b5485aba8926b349';
const V = 'v0.2.0-alpha.2';
const kinds = (lines: Line[]) => lines.map((l) => l.kind);
const refused = (lines: Line[]) => lines.filter((l) => l.kind === 'refuse');

/** A zip of one stored file, as GitHub's artifact download answers it. */
function zipOf(name: string, text: string): Uint8Array {
  const data = Buffer.from(text, 'utf8');
  const file = Buffer.from(name, 'utf8');
  const crc = crc32(data);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(file.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(file.length, 28);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length + file.length, 12);
  end.writeUInt32LE(local.length + file.length + data.length, 16);
  return new Uint8Array(Buffer.concat([local, file, data, central, file, end]));
}

describe('the inputs', () => {
  it('knows the five modes', () => {
    expect(MODES).toEqual(['preflight', 'rehearse', 'rehearse-tag', 'release', 'verify']);
  });

  it('takes a v and a SemVer version, a full commit or none, and a known mode', () => {
    expect(refused(validateInputs({ version: V, commit: '', mode: 'release' }))).toEqual([]);
    expect(refused(validateInputs({ version: V, commit: C, mode: 'rehearse' }))).toEqual([]);
    expect(refused(validateInputs({ version: '0.2.0-alpha.2', commit: '', mode: 'release' }))).toHaveLength(1);
    expect(refused(validateInputs({ version: 'v0.2', commit: '', mode: 'release' }))).toHaveLength(1);
    expect(refused(validateInputs({ version: V, commit: '721c6ea8', mode: 'release' }))).toHaveLength(1);
    expect(refused(validateInputs({ version: V, commit: '', mode: 'ship' }))).toHaveLength(1);
  });

  it('runs from main, as main has it', () => {
    const repository = 'Robbes/Ownpace';
    const at = (ref: string) => `${repository}/.github/workflows/release.yml@${ref}`;
    expect(dispatchedFromMain({ ref: 'refs/heads/main', workflowRef: at('refs/heads/main'), repository }).kind).toBe('pass');
    expect(dispatchedFromMain({ ref: 'refs/heads/edited', workflowRef: at('refs/heads/edited'), repository }).kind).toBe('refuse');
  });

  it('finds the release before this one, by SemVer, among the release tags only', () => {
    const tags = ['v0.1.0-rc.1', 'v0.2.0-alpha.1', 'v0.2.0-alpha.2', 'rehearsal-3', 'vnext'];
    expect(previousTag(tags, V)).toBe('v0.2.0-alpha.1');
    expect(previousTag(tags, 'v0.2.0-alpha.1')).toBe('v0.1.0-rc.1');
    expect(previousTag(['v0.2.0-alpha.2'], V)).toBeNull();
  });
});

describe('the commit', () => {
  it('is on main’s own line: an ancestor of main, and on its first-parent history', () => {
    expect(candidateOnMain({ commit: C, isAncestor: true, firstParent: true }).kind).toBe('pass');
    expect(candidateOnMain({ commit: C, isAncestor: false, firstParent: false }).kind).toBe('refuse');
    // A commit from a merged branch is an ancestor and never was main.
    expect(candidateOnMain({ commit: C, isAncestor: true, firstParent: false }).kind).toBe('refuse');
  });

  it('a tag already at another commit, or a lightweight one, refuses; a free name passes', () => {
    expect(tagFree(tagDecision({ ref: null, tagObject: null, commit: C, releaseRun: null, version: V })).kind).toBe('pass');
    const lightweight = { ref: `refs/tags/${V}`, object: { type: 'commit', sha: C } };
    expect(tagFree(tagDecision({ ref: lightweight, tagObject: null, commit: C, releaseRun: null, version: V })).kind).toBe('refuse');
    const annotated = { ref: `refs/tags/${V}`, object: { type: 'tag', sha: 'f'.repeat(40) } };
    const elsewhere = { sha: 'f'.repeat(40), message: 'Ownpace', object: { type: 'commit', sha: OTHER } };
    expect(tagFree(tagDecision({ ref: annotated, tagObject: elsewhere, commit: C, releaseRun: null, version: V })).kind).toBe('refuse');
  });

  it('a branch named like the tag makes the dispatch ref ambiguous, and a gate branch elsewhere is not ours', () => {
    expect(kinds(refUnambiguous({ version: V, commit: C, branch: null, gate: null }))).toEqual(['pass']);
    expect(refused(refUnambiguous({ version: V, commit: C, branch: { object: { sha: C } }, gate: null }))).toHaveLength(1);
    expect(refused(refUnambiguous({ version: V, commit: C, branch: null, gate: { object: { sha: OTHER } } }))).toHaveLength(1);
    expect(refused(refUnambiguous({ version: V, commit: C, branch: null, gate: { object: { sha: C } } }))).toEqual([]);
  });
});

describe('the changelog is folded (the owner’s rule: [Unreleased] empty, the section dated the day of the fold)', () => {
  // main's CHANGELOG.md as it stood on 2026-10-23 (`a5ae29d1`), through the
  // alpha.2 heading, frozen: the fold this file asks for changes the live
  // one, and a guard that read it would go red on the fold's own pull request.
  it('refuses main’s CHANGELOG.md as it stood on 2026-10-23: entries under [Unreleased], and a section twelve days old', () => {
    const lines = changelogFolded(read('scripts/fixtures/release/changelog-2026-10-23.md'), V, '2026-10-23');
    const said = refused(lines).map((l) => l.sentence).join('\n');
    expect(said).toMatch(/\[Unreleased\] still holds \d+ lines/);
    expect(said).toMatch(/dated 2026-10-11, 12 days before/);
  });

  it('answers for the live CHANGELOG.md at every stage, before the fold and after it', () => {
    const root = (JSON.parse(read('package.json')) as { version: string }).version;
    const lines = changelogFolded(read('CHANGELOG.md'), `v${root}`, new Date());
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.every((l) => l.check === 'changelog-folded')).toBe(true);
  });

  const folded = (date: string, unreleased = '') =>
    `# Changelog\n\n## [Unreleased]\n${unreleased}\n## [0.2.0-alpha.2] - ${date}\n\n### Added\n\n- something\n\n## [0.2.0-alpha.1] - 2026-10-07\n`;

  it('passes a fold dated within the week before the run, or the day after (the owner’s own time zone)', () => {
    expect(refused(changelogFolded(folded('2026-10-24'), V, '2026-10-26'))).toEqual([]);
    expect(refused(changelogFolded(folded('2026-10-19'), V, '2026-10-26'))).toEqual([]);
    expect(refused(changelogFolded(folded('2026-10-27'), V, '2026-10-26'))).toEqual([]);
    expect(refused(changelogFolded(folded('2026-10-18'), V, '2026-10-26'))).toHaveLength(1);
    expect(refused(changelogFolded(folded('2026-10-28'), V, '2026-10-26'))).toHaveLength(1);
  });

  it('a heading with nothing under it is not an entry; a line is', () => {
    expect(refused(changelogFolded(folded('2026-10-24', '\n### Added\n\n'), V, '2026-10-26'))).toEqual([]);
    expect(refused(changelogFolded(folded('2026-10-24', '\n- a late fix\n'), V, '2026-10-26'))).toHaveLength(1);
  });

  it('a version with no section refuses', () => {
    expect(refused(changelogFolded(folded('2026-10-24'), 'v0.2.0-alpha.3', '2026-10-26')).length).toBeGreaterThan(0);
  });
});

describe('the API contract names the version', () => {
  it('passes main’s openapi.yaml for the root version, and refuses the version after it', () => {
    const openapi = read('apps/api/docs/openapi.yaml');
    const root = (JSON.parse(read('package.json')) as { version: string }).version;
    // The next one, derived, so the bump to it does not turn this red.
    const next = root.replace(/(\d+)$/, (n) => String(Number(n) + 1));
    expect(next).not.toBe(root);
    expect(openapiAgrees(openapi, `v${root}`).kind).toBe('pass');
    expect(openapiAgrees(openapi, `v${next}`).kind).toBe('refuse');
  });
});

describe('CI and the scan on main ran the commit, and ran the suite', () => {
  const jobs = fixture<{ jobs: Array<{ name: string; status: string; conclusion: string | null }> }>('ci-jobs-39866562875.json').jobs;
  const run = { id: 39866562875, run_number: 4694, event: 'push', status: 'completed', conclusion: 'success', head_sha: C, head_branch: 'main' };

  const UNIT = Array.from({ length: 8 }, (_, i) => `unit-tests (${i + 1})`);
  const ARM = [1, 2, 3].map((n) => `integration-tests (ubuntu-24.04-arm, ${n})`);

  it('names the jobs it requires, and the two ways a push runs each suite', () => {
    expect(REQUIRED_CI_JOBS).toEqual(['lint', [UNIT, 'unit-tests (all)'], 'ui-tests', [ARM, 'integration-tests (self-hosted)'], 'ci-complete']);
    expect([UNIT_SHARDS, INTEGRATION_SHARDS]).toEqual([UNIT.length, ARM.length]);
  });

  it('passes run 4694 on 721c6ea8, where every one of them ran: each suite once, on the machine', () => {
    const once = ciGreen(run, jobs, C);
    expect(once.kind).toBe('pass');
    expect(once.sentence).toBe('CI run #4694 on main: lint, unit-tests (all), ui-tests, integration-tests (self-hosted), ci-complete ran and passed on C');
  });

  // On GitHub's arm64 runner, where a push runs while ci.yml's switch keeps the push jobs off the
  // machine (workplan 0132, open question 1, 2026-11-08), each suite is split as a pull request's is
  // (2026-12-26): the run's own jobs, with the two that ran once each replaced by their legs.
  type Ran = (typeof jobs)[number];
  const split = (legs: Record<string, string[]>): Ran[] => jobs.flatMap((j) => (legs[j.name] ? legs[j.name]!.map((name) => ({ ...j, name })) : [j]));
  const hosted = split({ 'unit-tests (all)': UNIT, 'integration-tests (self-hosted)': ARM });
  const but = (those: Ran[], name: string, change: (job: Ran) => Ran[]): Ran[] => {
    expect(those.filter((j) => j.name === name), name).toHaveLength(1);
    return those.flatMap((j) => (j.name === name ? change(j) : [j]));
  };

  it('passes a push run on GitHub’s runner, each suite in its legs, and names the first and the last of each', () => {
    const shards = ciGreen(run, hosted, C);
    expect(shards.kind).toBe('pass');
    expect(shards.sentence).toBe(
      'CI run #4694 on main: lint, unit-tests (1) to unit-tests (8), ui-tests, ' +
        'integration-tests (ubuntu-24.04-arm, 1) to integration-tests (ubuntu-24.04-arm, 3), ci-complete ran and passed on C',
    );
  });

  it.each([...UNIT, ...ARM])('refuses that run without %s: seven shards of eight are a suite that did not run', (leg) => {
    const without = ciGreen(run, but(hosted, leg, () => []), C);
    expect(without.kind).toBe('refuse');
    expect(without.sentence).toBe(`CI run #4694 on main is green, and ${leg} did not run: the merge before the nights must be one that runs the suite`);
  });

  it.each([
    ['failed', 'failure', 'ended failure'],
    ['was cancelled', 'cancelled', 'ended cancelled'],
    ['was skipped', 'skipped', 'was skipped'],
  ])('refuses a leg that %s, by its own name, and every one that did', (_how, conclusion, said) => {
    for (const leg of ['unit-tests (5)', 'integration-tests (ubuntu-24.04-arm, 2)']) {
      expect(ciGreen(run, but(hosted, leg, (j) => [{ ...j, conclusion }]), C).sentence).toBe(
        `CI run #4694 on main is green, and ${leg} ${said}: the merge before the nights must be one that runs the suite`,
      );
    }
    const two = but(but(hosted, 'unit-tests (2)', (j) => [{ ...j, conclusion }]), 'unit-tests (7)', () => []);
    expect(ciGreen(run, two, C).sentence).toContain(`unit-tests (2) ${said}; unit-tests (7) did not run`);
  });

  it('refuses a run whose only integration legs are amd64: those are a pull request’s, not the push’s on arm64', () => {
    const amd64 = split({ 'unit-tests (all)': UNIT, 'integration-tests (self-hosted)': [1, 2, 3].map((n) => `integration-tests (ubuntu-24.04, ${n})`) });
    expect(ciGreen(run, amd64, C).sentence).toContain(
      'integration-tests (ubuntu-24.04-arm, 1) to integration-tests (ubuntu-24.04-arm, 3) or integration-tests (self-hosted) did not run',
    );
  });

  it('refuses the one arm64 leg a push ran until 2026-12-26, which no push runs any more', () => {
    const before = split({ 'integration-tests (self-hosted)': ['integration-tests (ubuntu-24.04-arm)'] });
    expect(ciGreen(run, before, C).kind).toBe('refuse');
  });

  it('takes a suite that ran whole one way, whatever else of the other way is there', () => {
    // No run has both. A whole way that passed is the suite run; legs of the other change nothing.
    const both = [...jobs, ...hosted.filter((j) => j.name === 'unit-tests (3)')];
    expect(ciGreen(run, both, C).sentence).toContain('lint, unit-tests (all), ui-tests');
    const stray = [...hosted, ...jobs.filter((j) => j.name === 'unit-tests (all)').map((j) => ({ ...j, conclusion: 'failure' }))];
    expect(ciGreen(run, stray, C).sentence).toContain('unit-tests (1) to unit-tests (8)');
  });

  it('reads the leg that did not pass, should a name be listed twice, whichever comes first', () => {
    const again = (conclusion: string) => hosted.filter((j) => j.name === 'unit-tests (3)').map((j) => ({ ...j, conclusion }));
    for (const twice of [[...hosted, ...again('failure')], [...again('failure'), ...but(hosted, 'unit-tests (3)', () => []), ...again('success')]]) {
      expect(twice.filter((j) => j.name === 'unit-tests (3)').map((j) => j.conclusion).sort()).toEqual(['failure', 'success']);
      expect(ciGreen(run, twice, C).sentence).toBe('CI run #4694 on main is green, and unit-tests (3) ended failure: the merge before the nights must be one that runs the suite');
    }
  });

  it('and with neither way whole, speaks of the one the run has most legs of', () => {
    const mostly = but(hosted, 'unit-tests (4)', () => jobs.filter((j) => j.name === 'unit-tests (all)').map((j) => ({ ...j, conclusion: 'failure' })));
    expect(ciGreen(run, mostly, C).sentence).toBe('CI run #4694 on main is green, and unit-tests (4) did not run: the merge before the nights must be one that runs the suite');
    // As many legs of the one as of the other: the first of the two is spoken of, the shards.
    const even = [...jobs.filter((j) => !j.name.startsWith('unit-tests')), ...hosted.filter((j) => j.name === 'unit-tests (1)'), ...jobs.filter((j) => j.name === 'unit-tests (all)').map((j) => ({ ...j, conclusion: 'failure' }))];
    expect(ciGreen(run, even, C).sentence).toContain(`is green, and ${UNIT.slice(1).map((leg) => `${leg} did not run`).join('; ')}: the merge`);
    const none = jobs.filter((j) => !j.name.startsWith('unit-tests'));
    expect(ciGreen(run, none, C).sentence).toBe(
      'CI run #4694 on main is green, and unit-tests (1) to unit-tests (8) or unit-tests (all) did not run: the merge before the nights must be one that runs the suite',
    );
  });

  it('a run that still goes is refused at once for a leg that already failed, and waited for otherwise', () => {
    const going = { ...run, status: 'in_progress', conclusion: null };
    const unended = hosted.map((j) => (j.name === 'ci-complete' ? { ...j, status: 'queued', conclusion: null } : j));
    expect(ciGreen(going, unended, C).running).toEqual({ name: 'CI run #4694 on main', status: 'in_progress' });
    const failed = ciGreen(going, but(unended, 'integration-tests (ubuntu-24.04-arm, 3)', (j) => [{ ...j, conclusion: 'failure' }]), C);
    expect(failed.running).toBeUndefined();
    expect(failed.sentence).toBe('CI run #4694 on main is in_progress, and integration-tests (ubuntu-24.04-arm, 3) ended failure already');
  });

  it('refuses a green run that skipped the unit tests: a docs-only merge reports success over a tree nothing tested', () => {
    const skipped = jobs.map((j) => (j.name === 'unit-tests (all)' ? { ...j, conclusion: 'skipped' } : j));
    expect(ciGreen(run, skipped, C).sentence).toMatch(/unit-tests \(all\) was skipped/);
  });

  it('refuses a merge of workplans alone as GitHub lists it: green, its suites skipped under names no leg has', () => {
    // The jobs of CI run #7679 on main (2026-12-26), a merge of four workplans. A job with a matrix
    // that is skipped has no legs, and GitHub lists it once, under its name as the workflow spells it.
    const listed: Array<[string, string]> = [
      ['detect-changes', 'success'],
      ['docs-hygiene', 'success'],
      ['deploy-files', 'success'],
      ['fixture-uuid-check', 'success'],
      ['gitleaks', 'skipped'],
      ['commit-convention', 'skipped'],
      ['lint', 'skipped'],
      ['migration-lint (${{ matrix.runner }})', 'skipped'],
      ["integration-tests (${{ (((matrix.shard == 'all') && matrix.runner) || format('{0}, {1}', matrix.runner, matrix.shard)) }})", 'skipped'],
      ['unit-tests (${{ matrix.shard }})', 'skipped'],
      ['ui-tests', 'skipped'],
      ['ci-complete', 'success'],
    ];
    const docsOnly = ciGreen({ ...run, run_number: 7679 }, listed.map(([name, conclusion]) => ({ name, status: 'completed', conclusion })), C);
    expect(docsOnly.kind).toBe('refuse');
    expect(docsOnly.sentence).toBe(
      'CI run #7679 on main is green, and lint was skipped; unit-tests (1) to unit-tests (8) or unit-tests (all) did not run; ui-tests was skipped; ' +
        'integration-tests (ubuntu-24.04-arm, 1) to integration-tests (ubuntu-24.04-arm, 3) or integration-tests (self-hosted) did not run: ' +
        'the merge before the nights must be one that runs the suite',
    );
  });

  it('refuses a cancelled run, a running one, none, and one on another commit', () => {
    expect(ciGreen({ ...run, conclusion: 'cancelled' }, jobs, C).kind).toBe('refuse');
    expect(ciGreen({ ...run, status: 'in_progress', conclusion: null }, jobs, C).kind).toBe('refuse');
    expect(ciGreen(null, null, C).kind).toBe('refuse');
    expect(ciGreen({ ...run, head_sha: OTHER }, jobs, C).kind).toBe('refuse');
  });

  it('refuses a red Security Scan push run, and the absence of one', () => {
    const scan = { ...run, id: 39866564070, run_number: 4710 };
    expect(scanGreenOnMain(scan, C).kind).toBe('pass');
    expect(scanGreenOnMain({ ...scan, conclusion: 'failure' }, C).kind).toBe('refuse');
    expect(scanGreenOnMain(null, C).kind).toBe('refuse');
  });
});

describe('a windows-payload run on C started its payload on Windows (2026-11-02)', () => {
  // Release's own run of windows-payload.yml is on the tag, after the release
  // page and beside the images: this is the run before the tag.
  const run = { id: 41500000000, run_number: 120, event: 'workflow_dispatch', status: 'completed', conclusion: 'success', head_sha: C, head_branch: 'main' };
  const jobs = [
    { name: 'build win-x64', status: 'completed', conclusion: 'success' },
    { name: 'smoke win-x64 on windows-2025', status: 'completed', conclusion: 'success' },
    { name: 'attach ownpace-appliance-win-x64 to the release', status: 'completed', conclusion: 'skipped' },
  ];
  const withSmoke = (conclusion: string) => jobs.map((j) => (j.name.startsWith('smoke') ? { ...j, conclusion } : j));

  it('passes a green run whose smoke job passed on C', () => {
    const line = windowsSmokeGreen(run, jobs, C);
    expect(line.kind).toBe('pass');
    expect(line.sentence).toContain('windows-payload run #120');
  });

  it('refuses a green run whose smoke was skipped: a win-arm64 dispatch ends green with nothing started on Windows', () => {
    expect(windowsSmokeGreen(run, withSmoke('skipped'), C).sentence).toMatch(/was skipped .*platform win-x64/);
    expect(windowsSmokeGreen(run, withSmoke('failure'), C).kind).toBe('refuse');
    expect(windowsSmokeGreen(run, jobs.filter((j) => !j.name.startsWith('smoke')), C).sentence).toMatch(/no smoke job/);
  });

  it('refuses a red run, a running one, none, and one on another commit', () => {
    expect(windowsSmokeGreen({ ...run, conclusion: 'failure' }, jobs, C).kind).toBe('refuse');
    expect(windowsSmokeGreen({ ...run, status: 'in_progress', conclusion: null }, jobs, C).kind).toBe('refuse');
    expect(windowsSmokeGreen(null, null, C).sentence).toMatch(/dispatch windows-payload\.yml on main, platform win-x64/);
    expect(windowsSmokeGreen({ ...run, head_sha: OTHER }, jobs, C).kind).toBe('refuse');
  });

  it('is a check a release needs: a run where it never ran is refused, and a waiver of the nights does not touch it', () => {
    expect(verdict({ lines: [], mode: 'release' }).summary).toMatch(/windows-smoke-green: this check did not run/);
    expect(verdict({ lines: [], mode: 'verify' }).summary).not.toMatch(/windows-smoke-green/);
  });

  it('knows the smoke job by the name windows-payload.yml gives it', () => {
    const doc = parse(read('.github/workflows/windows-payload.yml')) as { jobs: Record<string, { name?: string }> };
    expect(String(doc.jobs.smoke?.name)).toMatch(WINDOWS_SMOKE_JOB);
    expect(Object.entries(doc.jobs).filter(([id, job]) => id !== 'smoke' && WINDOWS_SMOKE_JOB.test(String(job.name)))).toEqual([]);
  });
});

describe('a waiver waives the wait for the nights, not the proof: one green run of each E2E gate on C (2026-12-23)', () => {
  const { managed: MANAGED, appliance: APPLIANCE } = COUNTED;
  /** A run of a gate as the API lists it: dispatched on main at C, and green, unless said otherwise. */
  const run = (run_number: number, over: Partial<Run> = {}): Run => ({
    id: run_number,
    run_number,
    event: 'workflow_dispatch',
    status: 'completed',
    conclusion: 'success',
    run_attempt: 1,
    head_sha: C,
    head_branch: 'main',
    created_at: '2026-12-23T10:23:16Z',
    ...over,
  });
  const GOING = { status: 'in_progress', conclusion: null };
  const only = (gate: typeof MANAGED, ...runs: Run[]) => {
    const { lines, proof } = gateGreen(gate, runs, C);
    expect(lines).toHaveLength(1);
    return { ...lines[0]!, proof };
  };

  it('is a check a release needs, one for each gate whose nights count: refused when it never ran, in release mode and not in verify', () => {
    expect(Object.values(COUNTED).map((g) => g.check)).toEqual(['e2e-managed-green', 'e2e-selfhost-green']);
    for (const { check } of Object.values(COUNTED)) {
      expect(EXPECTED_CHECKS.full).toContain(check);
      expect(verdict({ lines: [], mode: 'release' }).summary).toContain(`${check}: this check did not run`);
      expect(verdict({ lines: [], mode: 'verify' }).summary).not.toContain(check);
    }
  });

  it('refuses a commit the gate has not run, names the gate, and says how to start one: v0.2.0-alpha.41’s', () => {
    expect(only(MANAGED)).toEqual({
      kind: 'refuse',
      check: 'e2e-managed-green',
      sentence: `no green E2E (managed) run on C ${C.slice(0, 12)}: dispatch e2e-managed.yml on main while main is at C (Actions, E2E (managed), Run workflow). A waiver of the nights does not waive it`,
      proof: '',
    });
    expect(only(APPLIANCE).sentence).toMatch(/^no green E2E \(self-hosted\) run on C \S+: dispatch e2e\.yml on main/);
  });

  it('counts a dispatched run as a scheduled one, and names it for the tag’s message', () => {
    expect(only(MANAGED, run(723))).toMatchObject({ kind: 'pass', sentence: 'E2E (managed) run #723 is green on C (workflow_dispatch)', proof: 'E2E (managed) run #723' });
    expect(only(MANAGED, run(724, { event: 'schedule' }))).toMatchObject({ kind: 'pass', sentence: 'E2E (managed) run #724 is green on C (schedule)' });
    expect(only(APPLIANCE, run(800), run(799)).proof).toBe('E2E (self-hosted) run #800');
  });

  // What the decisions below rest on: a re-run of one job is the whole gate again, a dispatch is a
  // run of the gate, and no other trigger of theirs is a run this has not judged.
  it.each(Object.values(COUNTED))('knows $name as $workflow has it: that name, one job, started by its schedule or a dispatch alone', ({ workflow, name }) => {
    const doc = parse(read(`.github/workflows/${workflow}`)) as { name: string; on: Record<string, unknown>; jobs: Record<string, unknown> };
    expect(doc.name).toBe(name);
    expect(Object.keys(doc.on).sort()).toEqual(['schedule', 'workflow_dispatch']);
    expect(Object.keys(doc.jobs)).toHaveLength(1);
  });

  it('counts a re-run by its last attempt, and says which attempt that was', () => {
    expect(only(MANAGED, run(713, { run_attempt: 2 }))).toMatchObject({ kind: 'pass', sentence: 'E2E (managed) run #713 is green on C (workflow_dispatch, attempt 2)' });
    expect(only(MANAGED, run(713, { run_attempt: 2, conclusion: 'failure' })).kind).toBe('refuse');
    // Re-run while it was green: until it ends, no green run stands.
    expect(only(MANAGED, run(713, { run_attempt: 2, ...GOING }))).toMatchObject({ kind: 'refuse', running: { name: 'E2E (managed) run #713', status: 'in_progress' }, proof: '' });
  });

  // GitHub cancels the run that waits in a group for a newer one, and also one past its time limit,
  // which may have hung on C. The record does not tell them apart, so the line names it.
  it('passes over a cancelled run, whatever it was started after, and names it', () => {
    expect(only(MANAGED, run(714, { conclusion: 'cancelled' }), run(713))).toMatchObject({
      kind: 'pass',
      sentence: 'E2E (managed) run #713 is green on C (workflow_dispatch); #714 was cancelled',
      proof: 'E2E (managed) run #713',
    });
    const none = only(MANAGED, run(714, { conclusion: 'cancelled' }));
    expect(none.kind).toBe('refuse');
    expect(none.sentence).toMatch(/^no green E2E \(managed\) run on C \S+ \(#714 was cancelled\): dispatch e2e-managed\.yml on main/);
  });

  // One run of E2E (self-hosted) drives one database, and the record does not say which: a green run
  // on PGlite would hide a red one on PostgreSQL. A re-run keeps its inputs, so it answers for its own.
  it('refuses a red run though a newer one is green, until that run itself is run again and passes', () => {
    const red = only(APPLIANCE, run(800), run(799, { conclusion: 'failure' }));
    expect(red).toMatchObject({ kind: 'refuse', proof: '' });
    expect(red.sentence).toBe('E2E (self-hosted) run #799 ended failure on C: read it, and re-run that run if C was not the cause. A newer green one does not clear it');
    expect(only(APPLIANCE, run(800), run(799, { run_attempt: 2 })).kind).toBe('pass');
    // Nor is it waited past: the other run, however it ends, does not clear it.
    expect(only(APPLIANCE, run(800, GOING), run(799, { conclusion: 'timed_out' }))).not.toHaveProperty('running');
  });

  it('counts no run of another commit, and none a pull request started: its head is C, and what it runs is a merge', () => {
    expect(only(MANAGED, run(724, { head_sha: OTHER })).kind).toBe('refuse');
    for (const event of ['pull_request', 'pull_request_target', 'push', 'workflow_run']) {
      expect(only(MANAGED, run(725, { event })).kind, event).toBe('refuse');
      // Nor does its failure refuse: it is no run of the gate on C.
      expect(only(MANAGED, run(725, { event, conclusion: 'failure' }), run(723)).kind, event).toBe('pass');
    }
  });

  it('counts a run whose branch is another and whose head is C: C’s own files are what ran', () => {
    expect(only(MANAGED, run(723, { head_branch: 'a-branch-made-at-c' })).kind).toBe('pass');
  });

  it('waits for a run that has not ended, also beside a green one, which then refuses nothing', () => {
    for (const status of ['queued', 'in_progress', 'waiting']) {
      const line = only(APPLIANCE, run(799, { status, conclusion: null }));
      expect(line).toMatchObject({ kind: 'refuse', sentence: `E2E (self-hosted) run #799 is ${status}`, running: { name: 'E2E (self-hosted) run #799', status } });
    }
    expect(only(APPLIANCE, run(800, { status: 'queued', conclusion: null }), run(799))).toMatchObject({
      kind: 'pass',
      sentence: 'E2E (self-hosted) run #799 is green on C (workflow_dispatch); #800 is queued',
      running: { name: 'E2E (self-hosted) run #800', status: 'queued' },
      proof: 'E2E (self-hosted) run #799',
    });
  });

  /** The check step over a record of the two gates: what it says of them, and what it asked. */
  async function step(answers: (path: string) => unknown[], waive: string) {
    const asked: string[] = [];
    const client: Client = {
      async get(path: string) {
        asked.push(path);
        if (path.startsWith('actions/workflows/')) return { workflow_runs: answers(path) };
        if (path.startsWith('code-scanning/')) return [];
        if (path === `commits/${C}`) return { commit: { committer: { date: new Date(Date.now() - 40 * 3_600_000).toISOString() } } };
        return null;
      },
      async send() {
        throw new Error('the preflight writes nothing');
      },
    };
    const env = { VERSION: 'v0.2.0-alpha.3', COMMIT: C, PREVIOUS: '', MODE: 'release', GITHUB_ACTOR: 'example-owner', WAIVE_NIGHTS: waive };
    const got = await checkStep(client, env, ROOT);
    return { ...got, asked, gates: got.lines.filter((l) => l.check.startsWith('e2e-')) };
  }

  it('the check step asks it of a commit whose nights are waived, and of one whose nights do not hold', async () => {
    for (const waive of ['nobody is in the alpha yet', '']) {
      const { gates, asked } = await step(() => [], waive);
      expect(gates.map((l) => [l.kind, l.check]), waive).toEqual([['refuse', 'e2e-managed-green'], ['refuse', 'e2e-selfhost-green']]);
      for (const { workflow } of Object.values(COUNTED)) expect(asked).toContain(`actions/workflows/${workflow}/runs?head_sha=${C}&per_page=50`);
    }
    const both = await step((path) => (path.includes('e2e') && path.includes('head_sha=') ? [run(723)] : []), 'nobody is in the alpha yet');
    expect(both.gates.map((l) => l.kind)).toEqual(['pass', 'pass']);
    expect(both.waived).toBe(true);
    expect(both.proof).toBe('E2E (managed) run #723, E2E (self-hosted) run #723');
  });

  it('nights that hold are that proof, and more: they are not asked again', async () => {
    const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
    const night = (n: number, h: number) => run(n, { event: 'schedule', created_at: hoursAgo(h) });
    const nights = (path: string) => (path.includes('e2e-managed.yml/runs?event=schedule') ? [night(227, 2), night(226, 26)] : path.includes('e2e.yml/runs?event=schedule') ? [night(245, 4), night(244, 6), night(243, 28), night(242, 30)] : []);
    const { lines, gates, asked, proof } = await step(nights, '');
    expect(refused(lines.filter((l) => l.check === 'nights'))).toEqual([]);
    expect(gates).toEqual([
      { kind: 'pass', check: 'e2e-managed-green', sentence: 'the counted nights ran E2E (managed) green on C' },
      { kind: 'pass', check: 'e2e-selfhost-green', sentence: 'the counted nights ran E2E (self-hosted) green on C' },
    ]);
    expect(asked.filter((p) => p.includes('e2e') && p.includes('head_sha='))).toEqual([]);
    // The tag's message names the nights itself.
    expect(proof).toBe('');
  });
});

describe('the workflows Release dispatches can be dispatched as it will', () => {
  const workflow = (file: string) => parse(read(`.github/workflows/${file}`)) as Record<string, unknown>;
  const now = () => ({
    'security-scan.yml': workflow('security-scan.yml'),
    'images.yml': workflow('images.yml'),
    'windows-payload.yml': workflow('windows-payload.yml'),
  });

  it('passes the workflows as they are', () => {
    expect(refused(calleesDispatchable(now()))).toEqual([]);
  });

  it('refuses a candidate whose security-scan.yml has no image_scans input: the dispatch would answer 422', () => {
    const callees = now();
    const scan = structuredClone(callees['security-scan.yml']) as { on: Record<string, unknown> };
    scan.on.workflow_dispatch = null;
    expect(refused(calleesDispatchable({ ...callees, 'security-scan.yml': scan }))).toHaveLength(1);
  });

  it('refuses a publisher with no dispatch trigger, and a payload without win-x64', () => {
    const callees = now();
    const images = structuredClone(callees['images.yml']) as { on: Record<string, unknown> };
    delete images.on.workflow_dispatch;
    expect(refused(calleesDispatchable({ ...callees, 'images.yml': images }))).toHaveLength(1);
    const payload = structuredClone(callees['windows-payload.yml']) as {
      on: { workflow_dispatch: { inputs: { platform: { options: string[] } } } };
    };
    payload.on.workflow_dispatch.inputs.platform.options = ['win-arm64'];
    expect(refused(calleesDispatchable({ ...callees, 'windows-payload.yml': payload }))).toHaveLength(1);
  });
});

describe('the approval and the token', () => {
  it('says whether the release environment asks for a reviewer, and never refuses on it', () => {
    const reviewed = { protection_rules: [{ type: 'required_reviewers', reviewers: [{ type: 'User' }] }] };
    expect(approvalNote(reviewed)).toMatchObject({ kind: 'note' });
    expect(approvalNote(reviewed).sentence).toMatch(/asks a reviewer/);
    expect(approvalNote({ protection_rules: [] }).sentence).toMatch(/passes without a click/);
    expect(approvalNote(null).sentence).toMatch(/does not exist yet/);
  });

  it('reports open code-scanning alerts and never refuses on them (the owner’s decision 11)', () => {
    expect(alertsNote({ critical: 1, high: 2 })).toMatchObject({ kind: 'note' });
    expect(alertsNote({ critical: 1, high: 2 }).sentence).toMatch(/1 critical and 2 high .*reported, not refused/);
    expect(alertsNote({ critical: 0, high: 0 }).kind).toBe('note');
    expect(alertsNote(null).kind).toBe('note');
  });

  it('spawns the candidate’s own scripts with no token in their environment', () => {
    const env = candidateEnv({ PATH: '/usr/bin', GH_TOKEN: 'x', GITHUB_TOKEN: 'y', ACTIONS_RUNTIME_TOKEN: 'z', HOME: '/h' });
    expect(env).toEqual({ PATH: '/usr/bin', HOME: '/h' });
  });
});

describe('the open code-scanning alerts, read whole and grouped (report only)', () => {
  const ALERTS = fixture<Alert[]>('code-scanning-alerts-hand-made.json');
  const sentences = (lines: Line[]) => lines.map((l) => l.sentence);
  const groupLine = (lines: Line[], what: string) => lines.find((l) => l.sentence.includes(what))?.sentence ?? '';

  /** The API's whole alert, as `GET code-scanning/alerts` answers it, around a slim one. */
  const raw = (alert: Alert) => ({
    ...alert,
    created_at: '2026-10-19T12:40:00Z',
    updated_at: '2026-10-22T16:10:00Z',
    url: `https://api.github.com/repos/Robbes/Ownpace/code-scanning/alerts/${alert.number}`,
    html_url: `https://github.com/Robbes/Ownpace/security/code-scanning/${alert.number}`,
    instances_url: `https://api.github.com/repos/Robbes/Ownpace/code-scanning/alerts/${alert.number}/instances`,
    fixed_at: null,
    dismissed_by: { login: 'example-dismisser', id: 1, type: 'User' },
    dismissed_at: null,
    dismissed_reason: null,
    dismissed_comment: null,
    dismissal_approved_by: { login: 'example-approver', id: 2, type: 'User' },
    assignees: [{ login: 'example-assignee', id: 3, type: 'User' }],
    rule: { ...alert.rule, name: 'OsPackageVulnerability', description: 'a description', tags: ['vulnerability', 'security'], help: 'help text' },
    tool: { ...alert.tool, guid: null, version: '0.67.2' },
    most_recent_instance: {
      ...alert.most_recent_instance,
      analysis_key: '.github/workflows/security-scan.yml:image-scan',
      environment: '{}',
      state: 'open',
      commit_sha: 'c'.repeat(40),
      message: { text: 'Package: openssl\nInstalled Version: 3.0.15\nVulnerability ...' },
      location: { path: 'library/redis', start_line: 1, end_line: 1 },
      classifications: [],
    },
  });

  it('the fixture is what the whitelist keeps of an alert: no account, link or message', () => {
    expect(ALERTS.length).toBeGreaterThan(TOP_RULES * 4);
    for (const alert of ALERTS) {
      expect(slimAlert(alert)).toEqual(alert);
      for (const key of Object.keys(alert)) expect([...ALERT_FIELDS, 'rule', 'tool', 'most_recent_instance']).toContain(key);
      for (const key of Object.keys(alert.rule ?? {})) expect(ALERT_RULE_FIELDS).toContain(key);
      for (const key of Object.keys(alert.tool ?? {})) expect(ALERT_TOOL_FIELDS).toContain(key);
      for (const key of Object.keys(alert.most_recent_instance ?? {})) expect(ALERT_INSTANCE_FIELDS).toContain(key);
    }
    const whole = raw(ALERTS[0]!);
    const slim = slimAlert(whole);
    expect(slim).toEqual(ALERTS[0]);
    expect(JSON.stringify(slim)).not.toMatch(/example-|dismiss|assignee|approved|html_url|message|location/);
  });

  /** A client that answers each severity's pages from `pages`, and records what it was asked. */
  const paged = (pages: Record<string, unknown[][]>, asked: string[] = []): Client => ({
    async get(path: string) {
      asked.push(path);
      const url = new URL(path, 'https://api.example/');
      const severity = url.searchParams.get('severity') ?? '';
      const page = Number(url.searchParams.get('page'));
      return pages[severity]?.[page - 1] ?? [];
    },
    async send() {
      throw new Error('the preflight writes nothing');
    },
  });

  it('reads every page of both severities, per_page=100, and keeps only the whitelist', async () => {
    // 67 critical on one page; 237 high over three: the first run's "100 high" was the page size.
    const made = (severity: string, n: number, from: number) =>
      Array.from({ length: n }, (_, i) =>
        raw({
          number: from + i,
          state: 'open',
          rule: { id: `CVE-2026-${10000 + ((from + i) % 40)}`, severity: 'error', security_severity_level: severity },
          tool: { name: 'Trivy' },
          most_recent_instance: { ref: 'refs/heads/main', category: i % 2 ? 'trivy-image-nextcloud' : REPOSITORY_SCAN_CATEGORY },
        }),
      );
    const pages: Record<string, unknown[][]> = {
      critical: [made('critical', 67, 1)],
      high: [made('high', 100, 1000), made('high', 100, 1100), made('high', 37, 1200)],
    };
    const asked: string[] = [];
    const alerts = await readOpenAlerts(paged(pages, asked));
    expect(alerts).toHaveLength(67 + 237);
    expect(asked).toHaveLength(4);
    for (const path of asked) {
      expect(path).toMatch(/^code-scanning\/alerts\?state=open&ref=refs\/heads\/main&severity=(critical|high)&per_page=100&page=\d$/);
    }
    expect(JSON.stringify(alerts)).not.toMatch(/example-|dismiss|assignee|approved|message/);
    const lines = alertsNotes(alerts);
    expect(lines[0]!.sentence).toMatch(/^67 critical and 237 high code-scanning alert\(s\) open on main, in 2 group\(s\)/);
  });

  it('counts an alert once, though the API answers it twice: under both severities, or on two pages of a list that moved', async () => {
    const alert = (number: number, severity: string) =>
      raw({
        number,
        state: 'open',
        rule: { id: `CVE-2026-${20000 + number}`, severity: 'error', security_severity_level: severity },
        tool: { name: 'Trivy' },
        most_recent_instance: { ref: 'refs/heads/main', category: 'trivy-image-redis' },
      });
    const high = Array.from({ length: 100 }, (_, i) => alert(200 + i, 'high'));
    const alerts = await readOpenAlerts(
      paged({
        critical: [[alert(7, 'critical')]],
        // Alert 299 ends page 1 and, after one more opened between the reads, starts page 2.
        high: [high, [alert(299, 'high'), alert(300, 'high'), alert(7, 'critical')]],
      }),
    );
    expect(alerts).toHaveLength(1 + 100 + 1);
    expect(new Set(alerts.map((a) => a.number)).size).toBe(alerts.length);
    expect(alertsNotes(alerts)[0]!.sentence).toMatch(/^1 critical and 101 high code-scanning alert\(s\) open on main, in 1 group\(s\)/);
  });

  it('a list longer than the cap is an error, never a short count; an answer that is not a list is one too', async () => {
    const full: Client = { get: async () => Array.from({ length: 100 }, (_, i) => ({ number: i })), send: async () => ({ status: 0, json: null }) };
    await expect(getAll(full, 'code-scanning/alerts?state=open', { maxPages: 3 })).rejects.toThrow(/more than 3 pages/);
    const odd: Client = { get: async () => ({ message: 'not a list' }), send: async () => ({ status: 0, json: null }) };
    await expect(getAll(odd, 'code-scanning/alerts?state=open')).rejects.toThrow(/not a list|something other than a list/);
  });

  it('prints the total, then one note per tool and category, the most critical first', () => {
    const lines = alertsNotes(ALERTS);
    expect(lines.every((l) => l.kind === 'note' && l.check === 'code-scanning')).toBe(true);
    const groups = alertGroups(ALERTS);
    expect(lines).toHaveLength(groups.length + 1);
    const critical = ALERTS.filter((a) => a.rule?.security_severity_level === 'critical').length;
    const high = ALERTS.filter((a) => a.rule?.security_severity_level === 'high').length;
    expect(lines[0]!.sentence).toBe(
      `${critical} critical and ${high} high code-scanning alert(s) open on main, in ${groups.length} group(s) by tool and category below: reported, not refused`,
    );
    const order = groups.map((g) => [g.critical, g.critical + g.high]);
    expect(order).toEqual([...order].sort((a, b) => b[0]! - a[0]! || b[1]! - a[1]!));
    expect(groups.reduce((n, g) => n + g.critical + g.high, 0)).toBe(ALERTS.length);
  });

  it('names the image of an image scan’s category, and the repository scan by its own', () => {
    const lines = alertsNotes(ALERTS);
    const nextcloud = groupLine(lines, 'trivy-image-nextcloud');
    expect(nextcloud).toMatch(/^Trivy, image nextcloud \(category trivy-image-nextcloud\): \d+ critical and \d+ high in \d+ rule\(s\); most: /);
    expect(groupLine(lines, 'trivy-image-redis')).toMatch(/^Trivy, image redis \(/);
    expect(groupLine(lines, REPOSITORY_SCAN_CATEGORY)).toMatch(/^Trivy, the repository’s filesystem scan \(category \.github\/workflows\/security-scan\.yml:security-scan\): /);
    // A category's trailing slash, as the upload writes it, is not part of its name.
    const slashed = alertsNotes([{ ...ALERTS[0]!, most_recent_instance: { ref: 'refs/heads/main', category: 'trivy-image-gatus/' } }]);
    expect(slashed[1]!.sentence).toMatch(/^Trivy, image gatus \(category trivy-image-gatus\)/);
  });

  it('lists a group’s most alerted rule ids, critical first, with their counts, and says how many more', () => {
    const lines = alertsNotes(ALERTS);
    const nextcloud = alertGroups(ALERTS).find((g) => g.category === 'trivy-image-nextcloud')!;
    expect(nextcloud.rules.length).toBeGreaterThan(TOP_RULES);
    const most = nextcloud.rules.slice(0, TOP_RULES);
    const sentence = groupLine(lines, 'trivy-image-nextcloud');
    expect(sentence).toContain(`most: ${most.map((r) => `${r.id} (${r.severity}, ${r.alerts})`).join(', ')}, and ${nextcloud.rules.length - TOP_RULES} more`);
    const ranks = nextcloud.rules.map((r) => (r.severity === 'critical' ? 0 : 1));
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    expect(most.some((r) => r.alerts > 1)).toBe(true);
    for (const rule of nextcloud.rules) expect(rule.id).toMatch(/^(CVE-\d{4}-\d{4,}|GHSA(-[23456789cfghjmpqrvwx]{4}){3})$/);
    // Pinned whole, so "most alerted" is the code's order and not the fixture's.
    expect(sentence).toBe(
      'Trivy, image nextcloud (category trivy-image-nextcloud): 5 critical and 11 high in 10 rule(s); most: CVE-2025-49794 (critical, 2), CVE-2025-49796 (critical, 2), CVE-2023-45853 (critical, 1), CVE-2025-6020 (high, 3), CVE-2024-56171 (high, 2), and 5 more',
    );
  });

  it('prints the same notes whatever order the API answers in: within a severity, a rule never follows one with fewer alerts', () => {
    const lines = alertsNotes(ALERTS);
    expect(alertsNotes([...ALERTS].reverse())).toEqual(lines);
    const shuffled = ALERTS.map((a, i) => [(i * 17) % ALERTS.length, a] as const)
      .sort((a, b) => a[0] - b[0])
      .map(([, a]) => a);
    expect(alertsNotes(shuffled)).toEqual(lines);
    for (const group of alertGroups([...ALERTS].reverse())) {
      for (const [before, after] of group.rules.slice(1).map((r, i) => [group.rules[i]!, r] as const)) {
        if (before.severity === after.severity) expect(after.alerts).toBeLessThanOrEqual(before.alerts);
      }
    }
  });

  it('keeps tools apart: one category under two tools is two groups', () => {
    const codeql = { ...ALERTS[0]!, number: 99999, tool: { name: 'CodeQL' } };
    const lines = alertsNotes([ALERTS[0]!, codeql]);
    expect(lines).toHaveLength(3);
    expect(sentences(lines).filter((s) => s.startsWith('CodeQL, '))).toHaveLength(1);
  });

  it('prints nothing a log could be made to carry: one line each, no "@", ids cut short', () => {
    const at = String.fromCharCode(64);
    const odd = {
      ...ALERTS[0]!,
      rule: { id: `CVE-2026-1\n::error::forged someone${at}example.invalid`, security_severity_level: 'critical' },
      tool: { name: 'Trivy\r\nnote x' },
      most_recent_instance: { ref: 'refs/heads/main', category: `trivy-image-${'x'.repeat(300)}` },
    };
    for (const line of alertsNotes([odd])) {
      expect(line.sentence).not.toMatch(/[\r\n@]/);
      expect(line.sentence.length).toBeLessThan(400);
    }
    for (const line of alertsNotes(ALERTS)) expect(line.sentence).not.toMatch(/[\r\n@]/);
  });

  it('a list that could not be read is a note that says why, never a refusal; none open says so', () => {
    expect(alertsNotes(null, 'GET code-scanning/alerts answered 403: Resource not accessible by integration')).toEqual([
      { kind: 'note', check: 'code-scanning', sentence: 'the open code-scanning alerts could not be read: GET code-scanning/alerts answered 403: Resource not accessible by integration' },
    ]);
    expect(alertsNotes([])).toEqual([{ kind: 'note', check: 'code-scanning', sentence: 'no open critical or high code-scanning alert on main' }]);
  });

  it('the check step reads the alerts and, when the API refuses, says why in the note', async () => {
    const refused: Client = {
      async get(path: string) {
        throw new Error(`GET ${path} answered 403: Resource not accessible by integration`);
      },
      async send() {
        throw new Error('the preflight writes nothing');
      },
    };
    expect(await openAlertsNotes(refused)).toEqual([
      {
        kind: 'note',
        check: 'code-scanning',
        sentence:
          'the open code-scanning alerts could not be read: GET code-scanning/alerts?state=open&ref=refs/heads/main&severity=critical&per_page=100&page=1 answered 403: Resource not accessible by integration',
      },
    ]);
    expect(await openAlertsNotes(paged({ critical: [ALERTS.filter((a) => a.rule?.security_severity_level === 'critical')], high: [ALERTS.filter((a) => a.rule?.security_severity_level === 'high')] }))).toEqual(
      alertsNotes(ALERTS),
    );
  });
});

describe('an image scan on main at C leaves nothing a release would refuse (the owner, 2026-12-02: "Scan 2: a")', () => {
  // The image scan is report only, and what it reads refuses the tag: Release's preflight reads
  // the newest image scan on main at exactly C, the artifact its report job keeps
  // (`image-gate.json`), against C's own accept list on the day of the preflight
  // (a-fixable-high-nobody-handled holds the rule; this holds how the preflight reads it).
  const DAY = '2026-12-02';
  const trivy = (target: string, cls: string, vulns: Array<[string, string, string, string, string?]>) =>
    JSON.stringify({
      SchemaVersion: 2,
      ArtifactType: 'container_image',
      Metadata: { OS: cls === 'os-pkgs' ? { Family: 'alpine', Name: '3.24.4' } : undefined },
      Results: [{ Target: target, Class: cls, Vulnerabilities: vulns.map(([VulnerabilityID, Severity, PkgName, InstalledVersion, FixedVersion]) => ({ VulnerabilityID, Severity, PkgName, InstalledVersion, FixedVersion })) }],
    });
  const BUSYBOX = trivy('x (alpine 3.24.4)', 'os-pkgs', [['CVE-2026-140044', 'HIGH', 'busybox', '1.37.0-r31', '1.37.0-r32']]);
  const XNET = trivy('app/zitadel', 'lang-pkgs', [['CVE-2026-78661', 'HIGH', 'golang.org/x/net', 'v0.61.0', '0.62.0']]);
  const CLEAN = trivy('x (alpine 3.24.4)', 'os-pkgs', []);
  const IMAGES: ScanImage[] = [
    { name: 'nginx', tier: 'production-public', ref: 'nginx:1.31.10-alpine-slim', where: 'deploy/compose/www.yml', floating: false },
    { name: 'zitadel', tier: 'production-public', ref: 'ghcr.io/zitadel/zitadel:v4.20.6', where: 'deploy/compose/managed.yml', floating: false },
    { name: 'ownpace-web-release', tier: 'production-public', ref: 'ghcr.io/robbes/ownpace-web:0.2.0-alpha.27', where: 'v0.2.0-alpha.27', floating: false },
    { name: 'mailpit', tier: 'test-only', ref: 'axllent/mailpit:v1.34.0', where: 'deploy/compose/managed.yml', floating: false },
  ];
  const doc = (nginx: string, commit = C): GateDocument =>
    gateDocument(
      IMAGES,
      summarize(IMAGES, (name) => ({ 'trivy-image-nginx.json': nginx, 'trivy-image-zitadel.json': XNET, 'trivy-image-ownpace-web-release.json': BUSYBOX, 'trivy-image-mailpit.json': BUSYBOX })[name] ?? null),
      { commit, ref: 'refs/heads/main', run: '900', at: `${DAY}T11:34:00Z` },
    );
  const ZITADEL: AcceptEntry = {
    image: 'zitadel',
    id: 'CVE-2026-78661',
    package: 'golang.org/x/net',
    reason: 'Only a Zitadel release clears it, and none has; the owner waits for it.',
    decided: DAY,
    by: 'the owner',
    expires: '2027-01-01',
  };
  const scanRun = { id: 900, run_number: 5000, event: 'workflow_dispatch', status: 'completed', conclusion: 'success', head_sha: C, head_branch: 'main', created_at: `${DAY}T11:32:53Z`, run_started_at: `${DAY}T11:32:53Z` };
  const reportJob = { name: IMAGE_REPORT_JOB, status: 'completed', conclusion: 'success' };
  const imagesRun = { id: 800, run_number: 4000, event: 'push', status: 'completed', conclusion: 'success', head_sha: C, head_branch: 'main', updated_at: `${DAY}T11:30:12Z` };
  const read = (over: Record<string, unknown> = {}) =>
    imageScanClear({ commit: C, run: scanRun, report: reportJob, images: imagesRun, doc: doc(CLEAN), docError: null, accepted: { entries: [ZITADEL], problems: [] }, today: DAY, ...over });
  const refusals = (lines: Line[]) => lines.filter((l) => l.kind === 'refuse').map((l) => l.sentence);

  it('is a check a release needs: a run where it never ran is refused, in release mode and not in verify', () => {
    expect(EXPECTED_CHECKS.full).toContain('image-scan-clear');
    expect(EXPECTED_CHECKS.full.indexOf('image-scan-clear')).toBe(EXPECTED_CHECKS.full.indexOf('scan-green-on-main') + 1);
    expect(verdict({ lines: [], mode: 'release' }).summary).toMatch(/image-scan-clear: this check did not run/);
    expect(verdict({ lines: [], mode: 'verify' }).summary).not.toMatch(/image-scan-clear/);
    expect(IMAGE_REPORT_JOB).toBe((parse(read_('.github/workflows/security-scan.yml')) as { jobs: Record<string, { name?: string }> }).jobs['image-scan-report']!.name);
  });

  it('passes when the newest image scan on main at C, begun after C’s images were published, leaves nothing that blocks; says what the list accepts', () => {
    const lines = read();
    expect(refusals(lines)).toEqual([]);
    expect(lines.find((l) => l.kind === 'pass')!.sentence).toMatch(
      /^Security Scan run #5000 on main \(workflow_dispatch, 2026-12-02T11:32:53Z\) read the 2 images C ships that a release reads, after Images run #4000 published C’s: nothing blocks \(1 accepted, 0 with no fix yet\)/,
    );
    expect(lines.filter((l) => l.kind === 'note').map((l) => l.sentence)).toEqual([
      'zitadel: CVE-2026-78661 in golang.org/x/net v0.61.0, high, fixed in 0.62.0 (app/zitadel) is accepted by the owner to 2027-01-01',
    ]);
    expect(lines.every((l) => l.check === 'image-scan-clear')).toBe(true);
  });

  it('refuses a fixable high in an image C ships, naming it, and never one of the newest release’s images or a test-only one', () => {
    const said = refusals(read({ doc: doc(BUSYBOX) }));
    expect(said).toEqual([
      'nginx: CVE-2026-140044 in busybox 1.37.0-r31, high, fixed in 1.37.0-r32 (alpine 3.24.4), and no entry of scripts/image-scan-accepted.json accepts it: fix the image, or the owner accepts it in a pull request',
    ]);
  });

  it('refuses an entry past its last day, on the day of the preflight, though the scan read it while it held', () => {
    const said = refusals(read({ today: '2027-01-02' }));
    expect(said).toContain(
      'the accept list’s entry for zitadel CVE-2026-78661 golang.org/x/net held to 2027-01-01, and that day has passed: remove it, or extend it in a pull request with the owner’s new decision',
    );
    expect(said.some((s) => s.startsWith('zitadel: CVE-2026-78661 in golang.org/x/net'))).toBe(true);
    // A problem of C's own list is a refusal too, and its entry accepts nothing.
    expect(refusals(read({ accepted: { entries: [], problems: ['entry 1 (zitadel CVE-2026-78661) has no reason'] } }))).toContain(
      'the accept list at C (scripts/image-scan-accepted.json): entry 1 (zitadel CVE-2026-78661) has no reason',
    );
  });

  it('refuses no scan, a scan still running, a report that failed, and a gated image with no report', () => {
    expect(refusals(read({ run: null }))).toEqual([
      `no image scan on main at C ${C.slice(0, 12)}: dispatch Security Scan on main with image_scans left on while main is at C, once C’s Images run is green (docs/release.md, section 1)`,
    ]);
    expect(refusals(read({ run: { ...scanRun, status: 'in_progress', conclusion: null }, report: { ...reportJob, status: 'in_progress', conclusion: null } }))).toEqual([
      'Security Scan run #5000 on main is in_progress: run the preflight again once it has finished',
    ]);
    expect(refusals(read({ report: { ...reportJob, conclusion: 'failure' } }))[0]).toMatch(/^Security Scan run #5000’s Image scan report ended failure: an image scan left no report/);
    const missing = { ...doc(CLEAN), images: doc(CLEAN).images.map((i) => (i.name === 'nginx' ? { ...i, report: false, findings: [] } : i)) };
    expect(refusals(read({ doc: missing }))).toEqual(['nginx (production-public) has no report in Security Scan run #5000: what C ships was not all read']);
  });

  it('passes on the scan of C though GitHub let the report job keep no issue: the job fails for a report alone, so its refusal says what happened (2026-12-18)', async () => {
    // The report command as the job runs it, on main at C: every report read, nothing a release
    // would refuse but what the list accepts, and a `gh` that answers no call.
    const dir = mkdtempSync(join(tmpdir(), 'preflight-image-scan-'));
    const out = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    try {
      const files: Record<string, string> = {
        'trivy-image-nginx.json': CLEAN,
        'trivy-image-zitadel.json': XNET,
        'trivy-image-ownpace-web-release.json': BUSYBOX,
        'trivy-image-mailpit.json': BUSYBOX,
        'accepted.json': JSON.stringify({ about: 'a list for this test', accepted: [ZITADEL] }),
      };
      for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
      const gate = join(dir, GATE_FILE);
      const job = async () => {
        const status = await imageScan(
          ['report', dir, '--issue', '--gate', gate, '--accepted', join(dir, 'accepted.json')],
          { IMAGES: JSON.stringify(IMAGES), GITHUB_SHA: C, GITHUB_REF: 'refs/heads/main', GITHUB_RUN_ID: '900' },
          {
            gh: (): string => {
              throw Object.assign(new Error('Command failed: gh issue list'), { stderr: 'HTTP 502: Server Error\n' });
            },
            pause: () => undefined,
          },
        );
        // The step's exit code is the job's conclusion, and the document is what the job keeps.
        return { report: { ...reportJob, conclusion: status === 0 ? 'success' : 'failure' }, doc: readGateDocument(readFileSync(gate, 'utf8')) };
      };
      expect(refusals(read(await job()))).toEqual([]);
      // A report that is missing still fails the job, and then the refusal's words are true of it.
      rmSync(join(dir, 'trivy-image-nginx.json'));
      const said = refusals(read(await job()));
      expect(said[0]).toMatch(/^Security Scan run #5000’s Image scan report ended failure: an image scan left no report/);
      expect(said).toContain('nginx (production-public) has no report in Security Scan run #5000: what C ships was not all read');
    } finally {
      out.mockRestore();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('refuses a scan that began before C’s own images were published, and Images that are not green on C', () => {
    expect(refusals(read({ images: { ...imagesRun, updated_at: `${DAY}T11:40:00Z` } }))).toEqual([
      'Security Scan run #5000 began at 2026-12-02T11:32:53Z, before Images run #4000 had published C’s images (2026-12-02T11:40:00Z): its :edge legs may have read the images before C; dispatch it again',
    ]);
    expect(refusals(read({ images: null }))).toEqual([`no Images push run on main for C ${C.slice(0, 12)}, so :edge is not known to be C’s images`]);
    expect(refusals(read({ images: { ...imagesRun, conclusion: 'failure' } }))).toEqual(['Images run #4000 on C ended failure, so :edge is not C’s images: re-run it, then the image scan']);
  });

  it('refuses a run that keeps no gate document, or one of another commit', () => {
    expect(refusals(read({ doc: null, docError: 'it keeps no image-gate artifact' }))).toEqual([
      'Security Scan run #5000 on main has no image-gate.json the preflight can read (it keeps no image-gate artifact): dispatch the image scan again on main at C',
    ]);
    expect(refusals(read({ doc: doc(CLEAN, OTHER) }))).toEqual([`image-gate.json of Security Scan run #5000 is for ${OTHER.slice(0, 12)}, not C`]);
  });

  /** The record: Security Scan's runs at C, newest first, their jobs, Images' run, and the artifact. */
  function recorded(zip: Uint8Array | string, asked: string[] = []): Client {
    const push = { ...scanRun, id: 897, run_number: 4997, event: 'push' };
    const off = { ...scanRun, id: 901, run_number: 5001 };
    const schedule = { ...scanRun, id: 899, run_number: 4999, event: 'schedule' };
    const jobs: Record<number, unknown[]> = {
      901: [{ name: 'security-scan', conclusion: 'success' }, { name: IMAGE_REPORT_JOB, status: 'completed', conclusion: 'skipped' }],
      900: [{ name: 'security-scan', conclusion: 'success' }, reportJob],
    };
    return {
      async get(path: string) {
        asked.push(path);
        if (path === `actions/workflows/security-scan.yml/runs?head_sha=${C}&branch=main&per_page=20`) return { workflow_runs: [off, scanRun, schedule, push] };
        const job = /^actions\/runs\/(\d+)\/jobs\?filter=latest&per_page=100$/.exec(path);
        if (job) return { jobs: jobs[Number(job[1])] ?? [] };
        if (path === `actions/workflows/images.yml/runs?head_sha=${C}&event=push&branch=main&per_page=5`) return { workflow_runs: [imagesRun] };
        if (path === `actions/runs/900/artifacts?name=${GATE_ARTIFACT}&per_page=10`) return { artifacts: [{ id: 77, name: GATE_ARTIFACT, expired: false }] };
        return null;
      },
      async send() {
        throw new Error('the preflight writes nothing');
      },
      async bytes(path: string) {
        asked.push(path);
        return typeof zip === 'string' ? new Uint8Array(Buffer.from(zip)) : zip;
      },
    };
  }

  it('reads the newest scan on main at C whose image jobs ran, past a dispatch with image_scans off, its report from the artifact, unzipped', async () => {
    const asked: string[] = [];
    const got = await readImageScan(recorded(zipOf(GATE_FILE, JSON.stringify(doc(BUSYBOX))), asked), C);
    expect(got.run?.id).toBe(900);
    expect(got.report).toMatchObject({ name: IMAGE_REPORT_JOB, conclusion: 'success' });
    expect(got.images?.id).toBe(800);
    expect(got.docError).toBeNull();
    expect(got.doc).toEqual(doc(BUSYBOX));
    expect(asked).toContain('actions/artifacts/77/zip');
    // A push run never scans an image, so its jobs are not read.
    expect(asked).not.toContain('actions/runs/897/jobs?filter=latest&per_page=100');
    // The whole check, over that record: the BusyBox finding refuses.
    const lines = imageScanClear({ commit: C, ...got, accepted: { entries: [ZITADEL], problems: [] }, today: DAY });
    expect(refusals(lines)).toHaveLength(1);
    expect(refusals(lines)[0]).toMatch(/^nginx: CVE-2026-140044 in busybox/);
  });

  it('says why when the artifact is no zip, or holds no gate document', async () => {
    expect((await readImageScan(recorded('not a zip'), C)).docError).toMatch(/could not be unpacked/);
    expect((await readImageScan(recorded(zipOf('other.json', '{}')), C)).docError).toMatch(new RegExp(`holds no ${GATE_FILE.replace('.', '\\.')}`));
    expect((await readImageScan(recorded(zipOf(GATE_FILE, '{"schema": 7}')), C)).docError).toMatch(/is not of schema 1/);
  });

  it('downloads the artifact by its redirect, with the token for GitHub’s API alone, and again after a 5xx', async () => {
    const calls: Array<{ url: string; auth: string | undefined; redirect?: string }> = [];
    let first = true;
    const fetchImpl = (async (url: string, init: { headers: Record<string, string>; redirect?: string }) => {
      calls.push({ url, auth: init.headers.Authorization, redirect: init.redirect });
      const headers = (h: Record<string, string>) => ({ get: (name: string) => h[name.toLowerCase()] ?? null });
      if (url.startsWith('https://api.example/')) {
        if (first) {
          first = false;
          return { status: 503, headers: headers({}), text: async () => '', arrayBuffer: async () => new ArrayBuffer(0) };
        }
        return { status: 302, headers: headers({ location: 'https://storage.example/blob?sig=1' }), text: async () => '', arrayBuffer: async () => new ArrayBuffer(0) };
      }
      return { status: 200, headers: headers({}), text: async () => '', arrayBuffer: async () => new TextEncoder().encode('PK').buffer };
    }) as unknown as typeof fetch;
    const client = github({ token: 'a-token', api: 'https://api.example', repository: 'Robbes/Ownpace', fetchImpl, sleep: async () => undefined });
    expect(new TextDecoder().decode(await client.bytes('actions/artifacts/77/zip'))).toBe('PK');
    expect(calls.map((c) => [c.url, c.auth, c.redirect])).toEqual([
      ['https://api.example/repos/Robbes/Ownpace/actions/artifacts/77/zip', 'Bearer a-token', 'manual'],
      ['https://api.example/repos/Robbes/Ownpace/actions/artifacts/77/zip', 'Bearer a-token', 'manual'],
      ['https://storage.example/blob?sig=1', undefined, undefined],
    ]);
  });

  it('the check step reads it beside the other checks of C, and refuses when there is no image scan at all', async () => {
    const record: Client = {
      async get(path: string) {
        if (path.startsWith('actions/workflows/')) return { workflow_runs: [] };
        if (path.startsWith('code-scanning/')) return [];
        return null;
      },
      async send() {
        throw new Error('the preflight writes nothing');
      },
    };
    const { lines } = await checkStep(record, { VERSION: V, COMMIT: C, PREVIOUS: '', MODE: 'release', GITHUB_ACTOR: 'example-owner' }, ROOT);
    expect(lines.filter((l) => l.check === 'image-scan-clear').map((l) => l.kind)).toEqual(['refuse']);
    // It reads C's own accept list: this checkout's reads with no problem.
    expect(readAccepted(read_(ACCEPT_FILE)).problems).toEqual([]);
  });
});

/**
 * A recorded image-gate.json is the scan's own output, kept beside the release fixtures and not
 * among them: it may hold no field the release records never keep, and its only "@"s are image
 * digests.
 */
function carriesNothingPrivate(recorded: string) {
  for (const key of NEVER_RECORDED) expect(recorded, `the recording holds "${key}"`).not.toContain(`"${key}"`);
  const ats = [...recorded.matchAll(/"([^"]*@[^"]*)"/g)].map((m) => m[1]!);
  expect(ats.length, 'no digest reference, so this case would prove nothing').toBeGreaterThan(0);
  for (const at of ats) expect(at).toMatch(/^[a-z0-9][a-z0-9._/-]*:[A-Za-z0-9._-]+@sha256:[0-9a-f]{64}$/);
  expect(recorded.split('@').length - 1).toBe(ats.length);
}

/** How many of these lines refuse, image by image. */
function refusedByImage(lines: Line[]) {
  const counts: Record<string, number> = {};
  for (const l of lines.filter((x) => x.kind === 'refuse')) counts[l.sentence.split(':')[0]!] = (counts[l.sentence.split(':')[0]!] ?? 0) + 1;
  return counts;
}

describe('the image gate’s verdict on a recorded scan: Security Scan run 46909660698 (2026-12-02)', () => {
  // Dispatched with image_scans on the branch of the change that made the gate, at d617103c, once
  // its images had built; the report job's image-gate.json, as its log carries it, is
  // scripts/fixtures/image-gate/image-gate-46909660698.json: the scan's own output, not a record of
  // GitHub's API, so it sits beside the release fixtures and not among them, where an "@" is
  // refused outright; its only "@"s are image digests, held below. On a branch the preflight itself is not
  // run, so its function is given that run as the API answered it, and the branch's own Images run
  // (a pull request's, done at 15:01:40) in the place of C's push run on main. The accept list is
  // the one the scan read, which held Zitadel's entry alone: a later list changes no line here.
  const RECORDED = read_('scripts/fixtures/image-gate/image-gate-46909660698.json');
  const doc = readGateDocument(RECORDED);
  const run = {
    id: 46909660698,
    run_number: 7201,
    event: 'workflow_dispatch',
    status: 'completed',
    conclusion: 'success',
    head_sha: doc.commit,
    created_at: '2026-12-02T15:02:09Z',
    run_started_at: '2026-12-02T15:02:09Z',
  };
  const images = { id: 46909311315, run_number: 3388, event: 'pull_request', status: 'completed', conclusion: 'success', head_sha: doc.commit, updated_at: '2026-12-02T15:01:40Z' };
  const zitadel: AcceptEntry = {
    image: 'zitadel',
    id: 'CVE-2026-78661',
    package: 'golang.org/x/net',
    reason: "In Zitadel's own binary (golang.org/x/net v0.61.0, fixed in 0.62.0), which only a Zitadel release can clear.",
    decided: '2026-12-02',
    by: 'the owner',
    expires: '2027-01-01',
  };
  const judge = (gate: GateDocument) =>
    imageScanClear({ commit: doc.commit, run, report: { name: IMAGE_REPORT_JOB, status: 'completed', conclusion: 'success' }, images, doc: gate, docError: null, accepted: { entries: [zitadel], problems: [] }, today: '2026-12-02' });
  const byImage = refusedByImage;

  it('carries nothing private: no field the release records never keep, and every "@" an image’s digest', () => {
    carriesNothingPrivate(RECORDED);
  });

  it('reads the run’s 19 images, 4 of them the newest release’s own and 3 test-only, which it does not read', () => {
    expect(doc).toMatchObject({ schema: 1, run: '46909660698', ref: 'refs/heads/claude/ownpace-public-readiness-y7orc6-a28-image-gate' });
    expect(doc.images).toHaveLength(19);
    expect(doc.images.filter((i) => !i.gates).map((i) => i.name).sort()).toEqual(
      ['mailpit', 'nextcloud', 'ownpace-api-release', 'ownpace-selfhost-release', 'ownpace-web-release', 'ownpace-worker-release', 'stalwart'].sort(),
    );
  });

  it('refuses the 26 findings it read in 7 images, each by name, and notes Zitadel’s, which the list accepts', () => {
    const lines = judge(doc);
    expect(byImage(lines)).toEqual({ gatus: 5, nginx: 7, 'ownpace-web-edge': 3, 'postgres-managed': 3, pgbouncer: 3, goaccess: 2, 'postgres-selfhost': 3 });
    expect(lines.filter((l) => l.kind === 'pass')).toEqual([]);
    expect(lines.filter((l) => l.kind === 'refuse').map((l) => l.sentence)).toContain(
      'nginx: CVE-2026-140044 in busybox 1.37.0-r31, high, fixed in 1.37.0-r32 (alpine 3.24.4), and no entry of scripts/image-scan-accepted.json accepts it: fix the image, or the owner accepts it in a pull request',
    );
    expect(lines.filter((l) => l.kind === 'note').map((l) => l.sentence)).toEqual([
      'zitadel: CVE-2026-78661 in golang.org/x/net v0.61.0, high, fixed in 0.62.0 (app/zitadel) is accepted by the owner to 2027-01-01',
    ]);
  });

  it('with BusyBox fixed in the images built here (#2301) and the site’s nginx rebuilt (Scan 1), only Gatus’s five refuse: the owner’s to decide', () => {
    const fixed = { ...doc, images: doc.images.map((i) => (i.name === 'gatus' || i.name === 'zitadel' ? i : { ...i, findings: [] })) };
    const lines = judge(fixed);
    expect(byImage(lines)).toEqual({ gatus: 5 });
    expect(lines.filter((l) => l.kind === 'refuse').map((l) => l.sentence.split(' in ')[0])).toEqual([
      'gatus: CVE-2026-46603',
      'gatus: CVE-2026-63209',
      'gatus: CVE-2026-78661',
      'gatus: CVE-2026-78669',
      'gatus: CVE-2026-116587',
    ]);
    // And with Gatus's five accepted too, if the owner says so, the gate passes.
    const accepted = fixed.images.find((i) => i.name === 'gatus')!.findings.map((f): AcceptEntry => ({ ...zitadel, image: 'gatus', id: f.id, package: f.pkg }));
    const passed = imageScanClear({ commit: doc.commit, run, report: { name: IMAGE_REPORT_JOB, status: 'completed', conclusion: 'success' }, images, doc: fixed, docError: null, accepted: { entries: [zitadel, ...accepted], problems: [] }, today: '2026-12-02' });
    expect(passed.filter((l) => l.kind === 'refuse')).toEqual([]);
    expect(passed.find((l) => l.kind === 'pass')!.sentence).toMatch(/^Security Scan run #7201 on main \(workflow_dispatch, 2026-12-02T15:02:09Z\) read the 12 images C ships that a release reads, after Images run #3388 published C’s: nothing blocks \(6 accepted, 0 with no fix yet\)$/);
  });
});

describe('the image gate’s verdict on a recorded scan after #2301: Security Scan run 46929686041 (2026-12-02), against the list as it stands', () => {
  // Dispatched with image_scans on the same branch at 2c4bc8e9, once #2301 (BusyBox 1.37.0-r32 in
  // the images built here) and #2303 were merged in and the branch's Images run (a pull request's,
  // done at 16:42:43) had built; its :edge legs read main's images as Images run 46922159742
  // published them, #2301's fix in the web image among them. Recorded as the run above was, from
  // the report job's log: scripts/fixtures/image-gate/image-gate-46929686041.json. Unlike the run
  // above, it is read against this checkout's own scripts/image-scan-accepted.json as it stands,
  // read on the day of its newest decision and judged on the scan's own day: with Gatus's five on
  // it (the owner's "5. a" of 2026-12-02, workplan 0119), the site's nginx's seven are all a
  // release would refuse, and Scan 1 (#2308) rebuilds that image. Entries decided after the scan,
  // as CVE-2026-116591 in Zitadel's and Gatus's images on 2026-12-13, match nothing it read. Should
  // the list change, this case says what the change does to this scan.
  const RECORDED = read_('scripts/fixtures/image-gate/image-gate-46929686041.json');
  const doc = readGateDocument(RECORDED);
  const run = {
    id: 46929686041,
    run_number: 7218,
    event: 'workflow_dispatch',
    status: 'completed',
    conclusion: 'success',
    head_sha: doc.commit,
    created_at: '2026-12-02T16:54:04Z',
    run_started_at: '2026-12-02T16:54:04Z',
  };
  const images = { id: 46927860298, run_number: 3401, event: 'pull_request', status: 'completed', conclusion: 'success', head_sha: doc.commit, updated_at: '2026-12-02T16:42:43Z' };
  const ACCEPT_TEXT = read_(ACCEPT_FILE);
  const newest = (JSON.parse(ACCEPT_TEXT) as { accepted: { decided: string }[] }).accepted.map((e) => e.decided).sort().reverse()[0]!;
  const listed = readAccepted(ACCEPT_TEXT, { today: newest });
  const judge = (gate: GateDocument) =>
    imageScanClear({ commit: doc.commit, run, report: { name: IMAGE_REPORT_JOB, status: 'completed', conclusion: 'success' }, images, doc: gate, docError: null, accepted: listed, today: '2026-12-02' });

  it('carries nothing private: no field the release records never keep, and every "@" an image’s digest', () => {
    carriesNothingPrivate(RECORDED);
  });

  it('reads the run’s 19 images at the commit after #2301, its findings in three of the twelve it reads', () => {
    expect(doc).toMatchObject({ schema: 1, run: '46929686041', commit: '2c4bc8e986b8b2ac3e64641385234e63d14c49d4' });
    expect(doc.images).toHaveLength(19);
    expect(doc.images.filter((i) => i.gates).length).toBe(12);
    expect(doc.images.filter((i) => i.gates && i.findings.length > 0).map((i) => [i.name, i.findings.length])).toEqual([
      ['zitadel', 1],
      ['gatus', 5],
      ['nginx', 7],
    ]);
  });

  it('refuses the site’s nginx’s seven alone, each by name, and notes the six the list accepts to 2027-01-17', () => {
    expect(listed.problems).toEqual([]);
    const lines = judge(doc);
    expect(refusedByImage(lines)).toEqual({ nginx: 7 });
    expect(lines.filter((l) => l.kind === 'pass')).toEqual([]);
    expect(lines.filter((l) => l.kind === 'refuse').map((l) => l.sentence.split(', high')[0])).toEqual([
      'nginx: CVE-2026-107494 in libcrypto3 3.5.9-r1',
      'nginx: CVE-2026-107494 in libssl3 3.5.9-r1',
      'nginx: CVE-2026-124709 in libcrypto3 3.5.9-r1',
      'nginx: CVE-2026-124709 in libssl3 3.5.9-r1',
      'nginx: CVE-2026-140044 in busybox 1.37.0-r31',
      'nginx: CVE-2026-140044 in busybox-binsh 1.37.0-r31',
      'nginx: CVE-2026-140044 in ssl_client 1.37.0-r31',
    ]);
    const notes = lines.filter((l) => l.kind === 'note').map((l) => l.sentence);
    const accepted = notes.filter((n) => n.includes(' is accepted by '));
    expect(accepted).toHaveLength(6);
    for (const n of accepted) expect(n).toMatch(/^(zitadel|gatus): CVE-\d{4}-\d+ in \S+ v\S+, high, fixed in \S+ \([^)]+\) is accepted by the owner to 2027-01-17$/);
    expect(accepted.filter((n) => n.startsWith('gatus: '))).toHaveLength(5);
    // The entries for findings read after this scan match none of its findings: CVE-2026-116591
    // in Zitadel's and Gatus's images (2026-12-13), and the eleven of Go's fixes of 2026-12-04 and
    // 2026-12-08 the list still holds (the owner's "Go findings: yes" of 2026-12-18; the four for
    // CVE-2026-97047 went on 2026-12-21, when two image scans read it in neither image).
    const unmatched = notes.filter((n) => !n.includes(' is accepted by '));
    // The list holds none of the 34 of Alpine's fixes the owner accepted on 2026-12-19 (workplan 0119): the thirty
    // BusyBox entries of the five images whose builds take 1.37.0-r35 went on 2026-12-21, the databases' two krb5-libs
    // entries after alpha.35's tag, and GoAccess's two once its build took busybox and busybox-binsh at 1.38.0-r12 or
    // later.
    expect(unmatched.filter((n) => !/^the accept list’s entry for (zitadel|gatus) /.test(n))).toEqual([]);
    expect(unmatched).toHaveLength(13);
    for (const n of unmatched) {
      expect(n).toMatch(/^the accept list’s entry for (zitadel|gatus) CVE-2026-(116591|970\d\d) \S+ matches no finding of Security Scan run #7218: it can go$/);
    }
    expect(unmatched.filter((n) => n.includes(' CVE-2026-116591 github.com/klauspost/compress '))).toHaveLength(2);
  });

  it('passes once the site’s nginx is rebuilt (Scan 1, #2308), with the six accepted', () => {
    const rebuilt = { ...doc, images: doc.images.map((i) => (i.name === 'nginx' ? { ...i, findings: [] } : i)) };
    const lines = judge(rebuilt);
    expect(lines.filter((l) => l.kind === 'refuse')).toEqual([]);
    expect(lines.find((l) => l.kind === 'pass')!.sentence).toMatch(
      /^Security Scan run #7218 on main \(workflow_dispatch, 2026-12-02T16:54:04Z\) read the 12 images C ships that a release reads, after Images run #3401 published C’s: nothing blocks \(6 accepted, 0 with no fix yet\)$/,
    );
  });
});

describe('the verdict', () => {
  const all = (mode: string): Line[] =>
    [
      'inputs',
      'dispatched-from-main',
      'candidate-on-main',
      'tag-free',
      'ref-unambiguous',
      'names-agree',
      'openapi-agrees',
      'changelog-folded',
      'ci-green',
      'scan-green-on-main',
      'image-scan-clear',
      'windows-smoke-green',
      'e2e-managed-green',
      'e2e-selfhost-green',
      'nights',
      'callees-dispatchable',
      'upgrade-ledger',
      'upgrade-managed',
    ].map((check) => ({ kind: 'pass', check, sentence: `${mode} ok` }));
  const outcomes = { resolve: 'success', check: 'success', install: 'success', callees: 'success', gates: 'success' };

  it('lets a release through only when every check ran and passed', () => {
    expect(verdict({ lines: all('release'), mode: 'release', outcomes }).exitCode).toBe(0);
  });

  it('stops a release on one refusal, and on a check that never ran', () => {
    const one = [...all('release'), { kind: 'refuse', check: 'nights', sentence: 'no' }];
    expect(verdict({ lines: one, mode: 'release', outcomes })).toMatchObject({ exitCode: 1, refused: 1 });
    const missing = all('release').filter((l) => l.check !== 'upgrade-managed');
    const v = verdict({ lines: missing, mode: 'release', outcomes });
    expect(v.exitCode).toBe(1);
    expect(v.summary).toMatch(/upgrade-managed: this check did not run/);
  });

  it('refuses a step that ended in an error instead of a line', () => {
    expect(verdict({ lines: all('release'), mode: 'release', outcomes: { ...outcomes, gates: 'failure' } }).exitCode).toBe(1);
  });

  it('carries refusals through a rehearsal, and is red in preflight mode', () => {
    const one = [...all('rehearse'), { kind: 'refuse', check: 'nights', sentence: 'no' }];
    expect(verdict({ lines: one, mode: 'rehearse', outcomes, commit: C })).toMatchObject({ exitCode: 0, refused: 1 });
    expect(verdict({ lines: one, mode: 'preflight', outcomes, commit: C })).toMatchObject({ exitCode: 1, refused: 1 });
  });

  // The review of 2026-10-23: rehearse carried every refusal, so a commit that
  // is not on main still reached the gate scan, which makes a branch at it and
  // runs ITS security-scan.yml with a write token. What the rehearsal carries
  // is the record's refusals, never the ones that say which commit it is.
  it('stops a rehearsal on a commit that is not on main’s first-parent line, or on none', () => {
    const offMain = all('rehearse').map((l) => (l.check === 'candidate-on-main' ? { ...l, kind: 'refuse' } : l));
    expect(verdict({ lines: offMain, mode: 'rehearse', outcomes, commit: C })).toMatchObject({ exitCode: 1, refused: 1 });
    for (const check of ['inputs', 'dispatched-from-main', 'commit', 'previous-release']) {
      const lines = [...all('rehearse'), { kind: 'refuse', check, sentence: 'no' }];
      expect(verdict({ lines, mode: 'rehearse', outcomes, commit: C }).exitCode, check).toBe(1);
    }
    // The resolve step stopped before candidate-on-main: it "did not run".
    const stopped = [
      { kind: 'pass', check: 'inputs', sentence: 'ok' },
      { kind: 'pass', check: 'dispatched-from-main', sentence: 'ok' },
      { kind: 'refuse', check: 'commit', sentence: 'the nights pick no commit' },
    ];
    expect(verdict({ lines: stopped, mode: 'rehearse', outcomes: {}, commit: '' }).exitCode).toBe(1);
    expect(verdict({ lines: all('rehearse'), mode: 'rehearse', outcomes: { ...outcomes, worktree: 'failure' }, commit: C }).exitCode).toBe(1);
  });
});

describe('the owner’s waiver of the nights (the owner, 2026-10-30, for alpha.3)', () => {
  const OWNER = 'example-owner';
  const WORDS = 'No one is in the alpha yet.';
  const AT = String.fromCharCode(64);
  const V3 = 'v0.2.0-alpha.3';
  const V4 = 'v0.2.0-alpha.4';
  const V5 = 'v0.2.0-alpha.5';
  const V6 = 'v0.2.0-alpha.6';
  const V7 = 'v0.2.0-alpha.7';
  const V8 = 'v0.2.0-alpha.8';
  const V9 = 'v0.2.0-alpha.9';
  const V10 = 'v0.2.0-alpha.10';
  const V11 = 'v0.2.0-alpha.11';
  const V12 = 'v0.2.0-alpha.12';
  const V13 = 'v0.2.0-alpha.13';
  const V14 = 'v0.2.0-alpha.14';
  const V15 = 'v0.2.0-alpha.15';
  const V16 = 'v0.2.0-alpha.16';
  const V17 = 'v0.2.0-alpha.17';
  const V18 = 'v0.2.0-alpha.18';
  const V19 = 'v0.2.0-alpha.19';
  const V20 = 'v0.2.0-alpha.20';
  const V21 = 'v0.2.0-alpha.21';
  const V22 = 'v0.2.0-alpha.22';
  const V23 = 'v0.2.0-alpha.23';
  const V24 = 'v0.2.0-alpha.24';
  const V25 = 'v0.2.0-alpha.25';
  const V26 = 'v0.2.0-alpha.26';
  const V27 = 'v0.2.0-alpha.27';
  const V28 = 'v0.2.0-alpha.28';
  const V29 = 'v0.2.0-alpha.29';
  const V30 = 'v0.2.0-alpha.30';
  const V31 = 'v0.2.0-alpha.31';
  const V32 = 'v0.2.0-alpha.32';
  const V33 = 'v0.2.0-alpha.33';
  const V34 = 'v0.2.0-alpha.34';
  const V35 = 'v0.2.0-alpha.35';
  const V36 = 'v0.2.0-alpha.36';
  const V37 = 'v0.2.0-alpha.37';
  const V38 = 'v0.2.0-alpha.38';
  const V39 = 'v0.2.0-alpha.39';
  const V40 = 'v0.2.0-alpha.40';
  const V41 = 'v0.2.0-alpha.41';
  const V42 = 'v0.2.0-alpha.42';
  const V43 = 'v0.2.0-alpha.43';
  const V44 = 'v0.2.0-alpha.44';
  const V45 = 'v0.2.0-alpha.45';
  const V46 = 'v0.2.0-alpha.46';
  const V47 = 'v0.2.0-alpha.47';
  const V48 = 'v0.2.0-alpha.48';
  const V49 = 'v0.2.0-alpha.49';
  const V50 = 'v0.2.0-alpha.50';
  const V51 = 'v0.2.0-alpha.51';
  const V52 = 'v0.2.0-alpha.52';
  const V53 = 'v0.2.0-alpha.53';
  const V54 = 'v0.2.0-alpha.54';
  const V55 = 'v0.2.0-alpha.55';
  const V56 = 'v0.2.0-alpha.56';
  const V57 = 'v0.2.0-alpha.57';
  const V58 = 'v0.2.0-alpha.58';
  const V59 = 'v0.2.0-alpha.59';
  const V60 = 'v0.2.0-alpha.60';
  const V61 = 'v0.2.0-alpha.61';
  const V62 = 'v0.2.0-alpha.62';
  const refusedAt = (lines: Line[], check: string) => lines.filter((l) => l.kind === 'refuse' && l.check === check);
  /** Every full check but the nights, passed. */
  const passing = (): Line[] =>
    [
      'inputs',
      'dispatched-from-main',
      'candidate-on-main',
      'tag-free',
      'ref-unambiguous',
      'names-agree',
      'openapi-agrees',
      'changelog-folded',
      'ci-green',
      'scan-green-on-main',
      'image-scan-clear',
      'windows-smoke-green',
      'e2e-managed-green',
      'e2e-selfhost-green',
      'callees-dispatchable',
      'upgrade-ledger',
      'upgrade-managed',
    ].map((check) => ({ kind: 'pass', check, sentence: 'ok' }));

  /** The resolve step's environment, as the preflight job gives it, dispatched from main. */
  const resolveEnv = (over: Record<string, string>): Record<string, string> => ({
    VERSION: V3,
    COMMIT_INPUT: '',
    MODE: 'release',
    WAIVE_NIGHTS: '',
    GITHUB_ACTOR: OWNER,
    GITHUB_REF: 'refs/heads/main',
    GITHUB_WORKFLOW_REF: 'Robbes/Ownpace/.github/workflows/release.yml@refs/heads/main',
    GITHUB_REPOSITORY: 'Robbes/Ownpace',
    GITHUB_SHA: C,
    ...over,
  });
  /** A client that records what it was asked and answers no scheduled run. */
  const recording = (asked: string[]): Client => ({
    async get(path: string) {
      asked.push(path);
      if (path.startsWith('actions/workflows/')) return { workflow_runs: [] };
      throw new Error(`not expected: GET ${path}`);
    },
    async send() {
      throw new Error('the preflight writes nothing');
    },
  });
  /** The nights' real verdict on a record with no scheduled run: a refusal. */
  const noNights = () =>
    countNights({ managedRuns: [], applianceRuns: [], commit: C, mergedAt: '2026-10-30T20:00:00Z', now: '2026-10-30T21:00:00Z' });

  it('empty is no waiver: no line, and nothing changes', () => {
    expect(readWaiver({ text: '', mode: 'release', actor: OWNER, version: V3 })).toEqual({ waiver: null, lines: [] });
    expect(readWaiver({ text: undefined, mode: 'verify', actor: undefined, version: undefined })).toEqual({ waiver: null, lines: [] });
    const nights = noNights();
    expect(waiveNights(nights, null)).toBe(nights);
  });

  it('is taken in preflight, rehearse and release, and quoted with the run’s actor', () => {
    expect(WAIVER_MODES).toEqual(['preflight', 'rehearse', 'release']);
    for (const mode of WAIVER_MODES) {
      const { waiver, lines } = readWaiver({ text: `  ${WORDS}  `, mode, actor: OWNER, version: V3 });
      expect(waiver, mode).toEqual({ reason: WORDS, actor: OWNER });
      expect(lines, mode).toHaveLength(1);
      expect(lines[0]).toMatchObject({ kind: 'note', check: 'waiver' });
      // Given, not yet waived: only the nights, read and refused, are waived.
      expect(lines[0]!.sentence).toContain(`a waiver of the counted nights is given by ${OWNER}, in their words: \`${WORDS}\``);
      expect(lines[0]!.sentence).toContain('It waives nothing else');
      expect(lines[0]!.sentence).not.toMatch(/nights are waived/);
    }
  });

  // The review of 2026-10-30: the owner waived the nights for alpha.3, "No
  // one is in the alpha yet". Not for every release after it: alpha.4 is
  // there by the owner's words of 2026-11-03, alpha.5 by those of
  // 2026-11-06, alpha.6 by those of 2026-11-07, alpha.7 by those of
  // 2026-11-09, alpha.8 by those of 2026-11-13, alpha.9 by those of
  // 2026-11-14, alpha.10 by those of 2026-11-15, alpha.11 by those of
  // 2026-11-17, alpha.12 by those of 2026-11-19, alpha.13 by those of
  // 2026-11-20, alpha.14 by those of 2026-11-21, alpha.15 by those of
  // 2026-11-22, alpha.16 and alpha.17 by others of the same day, alpha.18 by those of
  // 2026-11-23, alpha.19 by those of 2026-11-24, alpha.20 by others of the same day, alpha.21 by those of 2026-11-27, alpha.22 by those of 2026-11-29, alpha.23 by others of the same day, alpha.24 by others again of the same day, alpha.25 by those of 2026-11-30, alpha.26 by those of 2026-12-01, alpha.27 by others of the same day, alpha.28 by the same words, alpha.29 by those of 2026-12-05, alpha.30 by those of 2026-12-06, alpha.31 by others of the same day, and nothing else.
  it('is taken only for a version the owner named, each a pre-release', () => {
    expect(WAIVER_VERSIONS).toEqual([V3, V4, V5, V6, V7, V8, V9, V10, V11, V12, V13, V14, V15, V16, V17, V18, V19, V20, V21, V22, V23, V24, V25, V26, V27, V28, V29, V30, V31, V32, V33, V34, V35, V36, V37, V38, V39, V40, V41, V42, V43, V44, V45, V46, V47, V48, V49, V50, V51, V52, V53, V54, V55, V56, V57, V58, V59, V60, V61, V62]);
    for (const v of WAIVER_VERSIONS) {
      const semver = parseSemVer(v.slice(1));
      expect(semver, v).not.toBeNull();
      expect(semver!.prerelease.length, `${v} is a pre-release`).toBeGreaterThan(0);
    }
    for (const version of ['v1.0.0', 'v0.3.0', 'v0.2.0-alpha.63', 'v0.2.0-alpha.2', 'v0.2.0-alpha.3+x', 'v0.2.0-alpha.4+x', 'v0.2.0-alpha.5+x', 'v0.2.0-alpha.6+x', 'v0.2.0-alpha.7+x', 'v0.2.0-alpha.8+x', 'v0.2.0-alpha.9+x', 'v0.2.0-alpha.10+x', 'v0.2.0-alpha.11+x', 'v0.2.0-alpha.12+x', 'v0.2.0-alpha.13+x', 'v0.2.0-alpha.14+x', 'v0.2.0-alpha.15+x', 'v0.2.0-alpha.16+x', 'v0.2.0-alpha.17+x', 'v0.2.0-alpha.18+x', 'v0.2.0-alpha.19+x', 'v0.2.0-alpha.20+x', 'v0.2.0-alpha.21+x', 'v0.2.0-alpha.22+x', 'v0.2.0-alpha.23+x', 'v0.2.0-alpha.24+x', 'v0.2.0-alpha.25+x', 'v0.2.0-alpha.26+x', 'v0.2.0-alpha.27+x', 'v0.2.0-alpha.28+x', 'v0.2.0-alpha.29+x', 'v0.2.0-alpha.30+x', '', undefined]) {
      for (const mode of WAIVER_MODES) {
        const { waiver, lines } = readWaiver({ text: WORDS, mode, actor: OWNER, version });
        expect(waiver, `${String(version)} ${mode}`).toBeNull();
        expect(refusedAt(lines, 'waiver').map((l) => l.sentence)).toEqual([
          `waive_nights is set, and the owner waived the nights for ${V3}, ${V4}, ${V5}, ${V6}, ${V7}, ${V8}, ${V9}, ${V10}, ${V11}, ${V12}, ${V13}, ${V14}, ${V15}, ${V16}, ${V17}, ${V18}, ${V19}, ${V20}, ${V21}, ${V22}, ${V23}, ${V24}, ${V25}, ${V26}, ${V27}, ${V28}, ${V29}, ${V30}, ${V31}, ${V32}, ${V33}, ${V34}, ${V35}, ${V36}, ${V37}, ${V38}, ${V39}, ${V40}, ${V41}, ${V42}, ${V43}, ${V44}, ${V45}, ${V46}, ${V47}, ${V48}, ${V49}, ${V50}, ${V51}, ${V52}, ${V53}, ${V54}, ${V55}, ${V56}, ${V57}, ${V58}, ${V59}, ${V60}, ${V61}, ${V62} only, not for this version: ` +
            'dispatch it again with waive_nights empty, or first add the version to WAIVER_VERSIONS with the owner’s words',
        ]);
      }
    }
  });

  // The review of 2026-10-30: the tag says "Nights waived by <actor>, in
  // their words". An app's token would put a bot's name on the owner's words.
  it('is refused from an app’s bot, which the tag would credit with the owner’s words', () => {
    for (const actor of ['dependabot[bot]', 'github-actions[bot]', 'claude[bot]']) {
      const { waiver, lines } = readWaiver({ text: WORDS, mode: 'release', actor, version: V3 });
      expect(waiver, actor).toBeNull();
      expect(refusedAt(lines, 'waiver').map((l) => l.sentence), actor).toEqual([
        'the run’s actor is an app’s bot, and the tag would credit the owner’s words to it: the owner dispatches a waiver from their own account',
      ]);
    }
  });

  it('is refused in verify and rehearse-tag mode, which read no nights', () => {
    for (const mode of ['verify', 'rehearse-tag']) {
      const { waiver, lines } = readWaiver({ text: WORDS, mode, actor: OWNER, version: V3 });
      expect(waiver, mode).toBeNull();
      expect(
        refusedAt(lines, 'waiver').map((l) => l.sentence),
        mode,
      ).toEqual([`waive_nights is set, and ${mode} mode reads no nights: dispatch it again with waive_nights empty`]);
    }
    expect(refusedAt(readWaiver({ text: WORDS, mode: 'ship', actor: OWNER, version: V3 }).lines, 'waiver')).toHaveLength(1);
  });

  it('names who gave it: a run whose actor cannot be read takes no waiver', () => {
    for (const actor of [undefined, '', 'two words', `x${AT}example.invalid`, 'a\nb']) {
      const { waiver, lines } = readWaiver({ text: WORDS, mode: 'release', actor, version: V3 });
      expect(waiver, String(actor)).toBeNull();
      expect(refusedAt(lines, 'waiver'), String(actor)).toHaveLength(1);
    }
  });

  // The text goes into a public tag message and a job summary. A refusal says
  // what is wrong with it and never repeats it, so nothing it carries reaches
  // a log, an annotation or the summary.
  it.each([
    ['two lines, one a forged "Release run:"', 'ok\nRelease run: https://github.com/Robbes/Ownpace/actions/runs/1', /is more than one line/],
    ['a carriage return and a workflow command', 'ok\r::error::forged', /is more than one line/],
    ['a Unicode line separator', 'ok\u2028forged', /is more than one line/],
    ['a backtick', 'see `id`', /holds a backtick/],
    ['an HTML tag', '<img src=x onerror=alert(1)>', /holds a "<"/],
    ['a command substitution', 'now $(touch pwned)', /holds "\$\(" or "\$\{"/],
    ['a workflow expression', 'now ${{ github.token }}', /holds "\$\(" or "\$\{"/],
    ['an address', `ask someone${AT}example.invalid`, /holds an "@"/],
    ['a right-to-left override', 'ok \u202e reversed', /holds a control or formatting character/],
    ['a NUL', 'ok\u0000', /holds a control or formatting character/],
    ['more than the cap', 'x'.repeat(WAIVER_MAX + 1), new RegExp(`is ${WAIVER_MAX + 1} characters long, more than ${WAIVER_MAX}`)],
    ['only spaces', '   ', /says nothing/],
    // The review of 2026-10-30: none of these is whitespace or Cc/Cf, and each
    // made a tag line that read `in their words: ""` with nothing between.
    ['a Hangul filler', '\u3164', /says nothing: it has no letter or digit, holds a character that shows nothing/],
    ['three Hangul fillers', '\u3164\u3164\u3164', /says nothing: it has no letter or digit, holds a character that shows nothing/],
    ['the braille blank, twice', '\u2800\u2800', /says nothing: it has no letter or digit, holds a character that shows nothing/],
    ['a halfwidth Hangul filler', '\uFFA0', /says nothing: it has no letter or digit, holds a character that shows nothing/],
    ['the Hangul choseong and jungseong fillers', '\u115F\u1160', /says nothing: it has no letter or digit, holds a character that shows nothing/],
    ['a private-use character', '\uE000', /says nothing: it has no letter or digit, holds a character that shows nothing/],
    ['a lone surrogate between letters', 'x\uD800y', /^waive_nights holds a character that shows nothing\./],
    ['a blank beside words', 'skip them \u3164', /^waive_nights holds a character that shows nothing\./],
    ['punctuation only', '... !', /says nothing: it has no letter or digit/],
  ])('refuses %s, says why, and does not repeat it', (_, text, why) => {
    const { waiver, lines } = readWaiver({ text, mode: 'release', actor: OWNER, version: V3 });
    expect(waiver).toBeNull();
    const refused = refusedAt(lines, 'waiver');
    expect(refused).toHaveLength(1);
    const sentence = refused[0]!.sentence;
    expect(sentence).toMatch(why);
    expect(sentence).toMatch(/^[^\r\n]*$/);
    for (const odd of ['\u2028', '\u202e', '\u0000', '\u3164', '\u2800', '\uFFA0', '\u115F', '\uE000', '\uD800']) expect(sentence).not.toContain(odd);
    for (const part of ['forged', 'onerror', 'pwned', 'github.token', 'example.invalid', 'reversed', 'see `id`']) {
      if (text.includes(part)) expect(sentence).not.toContain(part);
    }
  });

  it('takes a waiver of exactly the cap, and one with quotes and punctuation', () => {
    expect(readWaiver({ text: 'x'.repeat(WAIVER_MAX), mode: 'release', actor: OWNER, version: V3 }).waiver).not.toBeNull();
    const plain = 'The owner\'s call: "skip the nights" (alpha.3, 2026-10-30) - 100% sure!';
    expect(readWaiver({ text: plain, mode: 'release', actor: OWNER, version: V3 }).waiver).toEqual({ reason: plain, actor: OWNER });
    // Words in any script are words; an emoji beside them is a symbol that shows.
    for (const words of ['Niemand zit nog in de alfa, één release', '\u8FD8\u6CA1\u6709\u4EBA', 'ok \u{1F44D}', '3']) {
      expect(readWaiver({ text: words, mode: 'release', actor: OWNER, version: V3 }).waiver, words).not.toBeNull();
    }
  });

  it('turns the nights’ refusals into notes, the first quoting the waiver, and keeps nights that hold as they are', () => {
    const waiver = { reason: WORDS, actor: OWNER };
    const red = noNights();
    expect(red.verdict).toBe('refuse');
    const before = red.lines.filter((l) => l.kind === 'refuse').map((l) => l.sentence);
    expect(before.length).toBeGreaterThan(0);
    const waived = waiveNights(red, waiver);
    expect(waived.verdict).toBe('waived');
    expect(waived.waived).toBe(true);
    expect(waived.proof).toBe('');
    expect(waived.lines.filter((l) => l.kind === 'refuse')).toEqual([]);
    expect(waived.lines.every((l) => l.check === 'nights')).toBe(true);
    expect(waived.lines[0]!.sentence).toBe(`the refusals below are notes in this run: the counted nights are waived by ${OWNER}, in their words: \`${WORDS}\``);
    expect(waived.lines.slice(1).map((l) => l.sentence)).toEqual(before.map((s) => `waived: ${s}`));

    const green = {
      verdict: 'pass' as const,
      lines: [{ kind: 'pass', check: 'nights', sentence: 'E2E (managed) #270 #271: green' }],
      proof: 'E2E (managed) #270 #271',
    };
    const kept = waiveNights(green, waiver);
    expect(kept.verdict).toBe('pass');
    expect(kept.waived).toBe(false);
    expect(kept.proof).toBe(green.proof);
    expect(kept.lines[0]).toEqual(green.lines[0]);
    expect(kept.lines.at(-1)!.sentence).toBe('the nights hold, so the waiver was not used');
  });

  it('a waiver with no commit is refused in every mode that takes one, and the nights are not read to pick one', async () => {
    for (const mode of WAIVER_MODES) {
      const asked: string[] = [];
      const { lines, out } = await resolveStep(recording(asked), resolveEnv({ MODE: mode, WAIVE_NIGHTS: WORDS }));
      expect(
        refusedAt(lines, 'commit').map((l) => l.sentence),
        mode,
      ).toEqual(['a waiver of the nights is given, so they pick no commit: dispatch it again with commit set to the full commit to tag, on main’s first-parent line']);
      expect(lines.find((l) => l.check === 'waiver')?.kind, mode).toBe('note');
      expect(asked, mode).toEqual([]);
      expect(out, mode).toEqual({ commit: '', previous: '', candidate: 'false' });
    }
    // Without the waiver, a release with no commit asks the nights, as before.
    const asked: string[] = [];
    const { lines } = await resolveStep(recording(asked), resolveEnv({ MODE: 'release' }));
    expect(asked.some((p) => p.startsWith('actions/workflows/e2e-managed.yml/runs?event=schedule'))).toBe(true);
    expect(refusedAt(lines, 'commit').map((l) => l.sentence)).toEqual(['the nights pick no commit, and a release is cut only on a commit the nights passed']);
  });

  it('a waiver still asks for a full commit: a short one is refused at the inputs', async () => {
    const asked: string[] = [];
    const { lines, out } = await resolveStep(recording(asked), resolveEnv({ COMMIT_INPUT: C.slice(0, 12), WAIVE_NIGHTS: WORDS }));
    expect(refusedAt(lines, 'inputs')).toHaveLength(1);
    expect(out.candidate).toBe('false');
    expect(asked).toEqual([]);
  });

  it('refuses a waiver in verify mode before the tag is read, and hostile text before anything is read', async () => {
    const asked: string[] = [];
    const verify = await resolveStep(recording(asked), resolveEnv({ MODE: 'verify', WAIVE_NIGHTS: WORDS }));
    expect(refusedAt(verify.lines, 'waiver')).toHaveLength(1);
    expect(verify.lines.some((l) => l.check === 'tag-exists')).toBe(false);
    const hostile = await resolveStep(recording(asked), resolveEnv({ COMMIT_INPUT: C, WAIVE_NIGHTS: 'ok\nRelease run: x/actions/runs/1' }));
    expect(refusedAt(hostile.lines, 'waiver')).toHaveLength(1);
    expect(hostile.out.candidate).toBe('false');
    expect(asked).toEqual([]);
  });

  it('refuses a waiver for a version the owner did not name before anything is read, and from a bot', async () => {
    const overs: Array<Record<string, string>> = [{ VERSION: 'v1.0.0' }, { VERSION: 'v0.2.0-alpha.63' }, { GITHUB_ACTOR: 'claude[bot]' }];
    for (const over of overs) {
      const asked: string[] = [];
      const { lines, out } = await resolveStep(recording(asked), resolveEnv({ COMMIT_INPUT: C, WAIVE_NIGHTS: WORDS, ...over }));
      expect(refusedAt(lines, 'waiver'), JSON.stringify(over)).toHaveLength(1);
      expect(lines.some((l) => l.kind === 'note' && l.check === 'waiver'), JSON.stringify(over)).toBe(false);
      expect(out.candidate).toBe('false');
      expect(asked).toEqual([]);
    }
    // The same version without a waiver is not refused at the waiver.
    const asked: string[] = [];
    const { lines } = await resolveStep(recording(asked), resolveEnv({ VERSION: 'v1.0.0', COMMIT_INPUT: C }));
    expect(lines.some((l) => l.check === 'waiver')).toBe(false);
  });

  it('the check step reads the nights for C, and under the waiver their refusals are notes; nothing else changes', async () => {
    /** The record with no run of anything on C, the tag free, no branch named like it. */
    const record: Client = {
      async get(path: string) {
        if (path.startsWith('actions/workflows/')) return { workflow_runs: [] };
        if (path.startsWith('code-scanning/')) return [];
        if (path === `commits/${C}`) return { commit: { committer: { date: '2026-10-30T20:00:00Z' } } };
        return null;
      },
      async send() {
        throw new Error('the preflight writes nothing');
      },
    };
    const env = (over: Record<string, string>) => ({ VERSION: V3, COMMIT: C, PREVIOUS: '', MODE: 'release', GITHUB_ACTOR: OWNER, ...over });
    const plain = await checkStep(record, env({}), ROOT);
    expect(refusedAt(plain.lines, 'nights').length).toBeGreaterThan(0);
    const waived = await checkStep(record, env({ WAIVE_NIGHTS: WORDS }), ROOT);
    expect(refusedAt(waived.lines, 'nights')).toEqual([]);
    expect(waived.lines.find((l) => l.check === 'nights')!.sentence).toContain(`\`${WORDS}\``);
    // Nothing else is waived: CI and the scan on main, absent here, refuse as they do without it.
    const others = (lines: Line[]) => lines.filter((l) => l.check !== 'nights' && l.check !== 'main-after-candidate');
    expect(refusedAt(waived.lines, 'ci-green')).toHaveLength(1);
    expect(refusedAt(waived.lines, 'scan-green-on-main')).toHaveLength(1);
    expect(refusedAt(waived.lines, 'windows-smoke-green')).toHaveLength(1);
    expect(others(waived.lines)).toEqual(others(plain.lines));
    // What the tag job is bound by: the waiver was used here, and only here.
    expect(plain.waived).toBe(false);
    expect(waived.waived).toBe(true);
  });

  it('the check step reads the newest dispatched windows-payload run on C, and its jobs, and names it in the proof', async () => {
    const asked: string[] = [];
    const record: Client = {
      async get(path: string) {
        asked.push(path);
        if (path.startsWith('actions/workflows/windows-payload.yml/runs?')) {
          return { workflow_runs: [{ id: 41500000000, run_number: 120, status: 'completed', conclusion: 'success', head_sha: C }] };
        }
        if (path.startsWith('actions/runs/41500000000/jobs')) {
          return { jobs: [{ name: 'build win-x64', conclusion: 'success' }, { name: 'smoke win-x64 on windows-2025', conclusion: 'success' }] };
        }
        if (path.startsWith('actions/workflows/')) return { workflow_runs: [] };
        if (path.startsWith('code-scanning/')) return [];
        if (path === `commits/${C}`) return { commit: { committer: { date: '2026-10-30T20:00:00Z' } } };
        return null;
      },
      async send() {
        throw new Error('the preflight writes nothing');
      },
    };
    const { lines, proof } = await checkStep(record, { VERSION: V3, COMMIT: C, PREVIOUS: '', MODE: 'release', GITHUB_ACTOR: OWNER }, ROOT);
    expect(asked).toContain(`actions/workflows/windows-payload.yml/runs?head_sha=${C}&event=workflow_dispatch&per_page=5`);
    expect(lines.filter((l) => l.check === 'windows-smoke-green').map((l) => l.kind)).toEqual(['pass']);
    expect(proof).toBe('windows-payload run #120');
  });

  describe('the verdict and its summary', () => {
    const waiver = { reason: WORDS, actor: OWNER };
    const waivedNights = () => waiveNights(noNights(), waiver).lines;
    const outcomes = { resolve: 'success', check: 'success', install: 'success', callees: 'success', gates: 'success' };

    it('passes a release whose only refusals were the nights, waived, and says so under the title', () => {
      const v = verdict({ lines: [...passing(), ...waivedNights()], mode: 'release', outcomes, commit: C, waiver });
      expect(v).toMatchObject({ exitCode: 0, refused: 0 });
      const [title, , said] = v.summary.split('\n');
      expect(title).toBe(`### Release preflight (release) on ${C.slice(0, 12)}: nothing refused`);
      expect(said).toBe(`**The counted nights are waived** by ${OWNER}, in their words: \`${WORDS}\``);
      expect(v.summary).toContain('Nothing else is waived: the names, the version, the changelog fold');
      expect(v.summary).toContain('one green run of E2E (managed) and of E2E (self-hosted) on C');
    });

    it('a waiver does not stop any other refusal', () => {
      const lines = [
        ...passing().filter((l) => l.check !== 'ci-green'),
        { kind: 'refuse', check: 'ci-green', sentence: 'unit-tests (all) was skipped' },
        ...waivedNights(),
      ];
      expect(verdict({ lines, mode: 'release', outcomes, commit: C, waiver })).toMatchObject({ exitCode: 1, refused: 1 });
    });

    it('without a waiver the summary is as it was; with nights that hold, it says the waiver was not used', () => {
      const held = [...passing(), { kind: 'pass', check: 'nights', sentence: 'ok' }];
      const plain = verdict({ lines: held, mode: 'release', outcomes, commit: C });
      expect(plain.summary).not.toMatch(/waive/i);
      expect(plain.summary.split('\n')[2]).toBe('- **pass** inputs: ok');
      const unused = verdict({ lines: held, mode: 'release', outcomes, commit: C, waiver });
      expect(unused.summary.split('\n')[2]).toBe(
        `**The nights hold**, so the waiver ${OWNER} gave was not used. In release mode the tag job does not use it either: ` +
          'if the nights stop holding before the tag, it refuses, as a run without a waiver does.',
      );
    });

    // The review of 2026-10-30: a waiver with commit empty refused at the
    // resolve step, and the summary still said the nights were waived.
    it('a run that refused before it read the nights says so, and never that they were waived', async () => {
      const resolved = await resolveStep(recording([]), resolveEnv({ WAIVE_NIGHTS: WORDS }));
      const v = verdict({ lines: resolved.lines, mode: 'release', outcomes: { resolve: 'success', check: 'skipped' }, waiver });
      expect(v.exitCode).toBe(1);
      expect(v.summary.split('\n')[2]).toBe(
        `**The nights were not read**: the run refused before it read them, so the waiver ${OWNER} gave, in their words: \`${WORDS}\`, was not used.`,
      );
      expect(v.summary).not.toMatch(/nights are waived/i);
      expect(v.summary).toContain(`a waiver of the counted nights is given by ${OWNER}`);
      // And when the check step itself failed before the nights: not read either.
      const failed = verdict({ lines: passing(), mode: 'release', outcomes: { check: 'failure' }, commit: C, waiver });
      expect(failed.summary.split('\n')[2]).toMatch(/^\*\*The nights were not read\*\*/);
    });

    it('a rehearsal whose waiver was refused ends at the preflight, before the gate scan', () => {
      expect(RESOLVE_CHECKS).toContain('waiver');
      const lines = [...passing(), ...waivedNights(), { kind: 'refuse', check: 'waiver', sentence: 'waive_nights is more than one line' }];
      expect(verdict({ lines, mode: 'rehearse', outcomes, commit: C }).exitCode).toBe(1);
    });
  });

  describe('run as the workflow runs it', () => {
    const SCRIPT = join(ROOT, 'scripts', 'release-preflight.mjs');
    /** The script in a directory of its own, with the files Actions gives a step; no token, and no API to reach. */
    const run = (command: string, env: Record<string, string>) => {
      const dir = mkdtempSync(join(tmpdir(), 'release-waiver-'));
      const files = { GITHUB_OUTPUT: join(dir, 'output'), RELEASE_LINES: join(dir, 'lines.jsonl'), GITHUB_STEP_SUMMARY: join(dir, 'summary.md') };
      for (const f of Object.values(files)) writeFileSync(f, '');
      const env2 = { PATH: process.env.PATH ?? '', GITHUB_ACTIONS: 'false', GITHUB_API_URL: 'http://127.0.0.1:9', ...files, ...env };
      const result = spawnSync(process.execPath, [SCRIPT, command], { cwd: dir, encoding: 'utf8', env: env2 });
      const read = (f: string) => readFileSync(f, 'utf8');
      return { dir, status: result.status, stdout: result.stdout, output: read(files.GITHUB_OUTPUT), summary: read(files.GITHUB_STEP_SUMMARY) };
    };

    it('a command in the waiver is refused, never run: the resolve step makes nothing and names no candidate', () => {
      for (const text of ['$(touch made-by-the-waiver)', '`touch made-by-the-waiver`']) {
        const r = run('resolve', resolveEnv({ COMMIT_INPUT: C, WAIVE_NIGHTS: text }));
        try {
          expect(existsSync(join(r.dir, 'made-by-the-waiver')), text).toBe(false);
          expect(r.stdout, text).toMatch(/^refuse waiver: waive_nights holds/m);
          expect(r.stdout, text).not.toContain('touch');
          expect(r.output, text).toContain('candidate=false');
        } finally {
          rmSync(r.dir, { recursive: true, force: true });
        }
      }
    });

    it('the verdict step writes the waiver under the summary’s title, read from the input', () => {
      const dir = mkdtempSync(join(tmpdir(), 'release-waiver-lines-'));
      try {
        const lines = join(dir, 'lines.jsonl');
        const recorded = [...passing(), ...waiveNights(noNights(), { reason: WORDS, actor: OWNER }).lines];
        writeFileSync(lines, recorded.map((l) => JSON.stringify(l)).join('\n') + '\n');
        const env = { MODE: 'release', VERSION: V3, COMMIT: C, OUTCOMES: '', WAIVE_NIGHTS: WORDS, GITHUB_ACTOR: OWNER, RELEASE_LINES: lines };
        const r = run('verdict', env);
        try {
          expect(r.status).toBe(0);
          expect(r.summary).toContain(`**The counted nights are waived** by ${OWNER}, in their words: \`${WORDS}\``);
          // Without the input, the same lines make no such claim.
          const bare = run('verdict', { ...env, WAIVE_NIGHTS: '' });
          rmSync(bare.dir, { recursive: true, force: true });
          expect(bare.summary).not.toContain('**The counted nights are waived**');
        } finally {
          rmSync(r.dir, { recursive: true, force: true });
        }
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    });

    // The tag job uses the waiver only when this output says the preflight
    // did: a check step that forgot it would leave every waived release
    // refused at the tag, after the approval and the gate scan.
    it('the check step says in its output whether it used the waiver', async () => {
      /** The record with no run of anything on C, over HTTP, as the API answers it. */
      const server = createServer((req, res) => {
        const path = (req.url ?? '').replace(/^\/repos\/Robbes\/Ownpace\//, '');
        const json = path.startsWith('actions/workflows/')
          ? { workflow_runs: [] }
          : path.startsWith('code-scanning/')
            ? []
            : path === `commits/${C}`
              ? { commit: { committer: { date: '2026-10-30T20:00:00Z' } } }
              : undefined;
        res.writeHead(json === undefined ? 404 : 200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(json ?? { message: 'Not Found' }));
      });
      await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
      const check = async (over: Record<string, string>) => {
        const dir = mkdtempSync(join(tmpdir(), 'release-waiver-check-'));
        try {
          const out = join(dir, 'output');
          writeFileSync(out, '');
          await promisify(execFile)(process.execPath, [SCRIPT, 'check', '--candidate', ROOT], {
            cwd: dir,
            env: {
              PATH: process.env.PATH ?? '',
              GITHUB_ACTIONS: 'false',
              GITHUB_API_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
              GITHUB_REPOSITORY: 'Robbes/Ownpace',
              GITHUB_OUTPUT: out,
              RELEASE_LINES: join(dir, 'lines.jsonl'),
              VERSION: V3,
              COMMIT: C,
              PREVIOUS: '',
              MODE: 'release',
              GITHUB_ACTOR: OWNER,
              ...over,
            },
          });
          return readFileSync(out, 'utf8').split('\n').filter((l) => l.startsWith('waived='));
        } finally {
          rmSync(dir, { recursive: true, force: true });
        }
      };
      try {
        expect(await check({ WAIVE_NIGHTS: WORDS })).toEqual(['waived=true']);
        expect(await check({})).toEqual(['waived=false']);
      } finally {
        server.close();
      }
    });
  });
});

describe('the wait for C’s own runs (the owner, 2026-12-23: "Release preflight waiting for C’s checks: yes")', () => {
  const V3 = 'v0.2.0-alpha.3';
  const TODAY = new Date().toISOString().slice(0, 10);
  // Each required job as a push on GitHub's runner runs it: the first of its ways, every leg of it.
  const CI = REQUIRED_CI_JOBS.flatMap((r) => [[r].flat()[0]!].flat());
  /** When a run ends, in minutes of the wait's own clock, and how: one that ended before the wait began ends at 0. */
  type Plan = { ends: number; conclusion?: string; jobs?: Array<{ name: string; ends: number; conclusion: string }> } | null;
  type Plans = { ci: Plan; scan: Plan; imageScan: Plan; windows: Plan; managed: Plan; selfhost: Plan; pglite: Plan };
  /** A release's record with every run of C ended green; `pglite` is a second run of E2E (self-hosted), for a test that needs one. */
  const ENDED: Plans = { ci: { ends: 0 }, scan: { ends: 0 }, imageScan: { ends: 0 }, windows: { ends: 0 }, managed: { ends: 0 }, selfhost: { ends: 0 }, pglite: null };
  const NGINX: ScanImage = { name: 'nginx', tier: 'production-public', ref: 'nginx:1.31.10-alpine-slim', where: 'deploy/compose/www.yml', floating: false };
  const clean = JSON.stringify({ SchemaVersion: 2, ArtifactType: 'container_image', Metadata: { OS: { Family: 'alpine', Name: '3.24.4' } }, Results: [{ Target: 'x (alpine 3.24.4)', Class: 'os-pkgs', Vulnerabilities: [] }] });
  const gate = zipOf(GATE_FILE, JSON.stringify(gateDocument([NGINX], summarize([NGINX], () => clean), { commit: C, ref: 'refs/heads/main', run: '3', at: `${TODAY}T11:34:00Z` })));

  /** C checked out: folded today, its contract naming the version, and nothing accepted. */
  function candidate(changelog = `# Changelog\n\n## [Unreleased]\n\n## [0.2.0-alpha.3] - ${TODAY}\n\n### Fixed\n\n- Something.\n`): string {
    const dir = mkdtempSync(join(tmpdir(), 'release-wait-candidate-'));
    mkdirSync(join(dir, 'apps/api/docs'), { recursive: true });
    mkdirSync(join(dir, 'scripts'));
    writeFileSync(join(dir, 'apps/api/docs/openapi.yaml'), 'openapi: 3.1.0\ninfo:\n  title: Ownpace\n  version: 0.2.0-alpha.3\n');
    writeFileSync(join(dir, 'CHANGELOG.md'), changelog);
    writeFileSync(join(dir, ACCEPT_FILE), '{"accepted": []}');
    return dir;
  }

  /** GitHub's record of C at a minute of the clock: what each path answers. */
  function answer(path: string, plans: Plans, minute: number, imagesDone = '11:30:12'): unknown {
    const state = (ends: number, conclusion = 'success') => (minute >= ends ? { status: 'completed', conclusion } : { status: 'in_progress', conclusion: null });
    const run = (id: number, number: number, event: string, plan: Plan) =>
      plan
        ? [{ id, run_number: number, event, head_sha: C, head_branch: 'main', created_at: `${TODAY}T11:32:53Z`, run_started_at: `${TODAY}T11:32:53Z`, updated_at: `${TODAY}T11:40:00Z`, ...state(plan.ends, plan.conclusion) }]
        : [];
    const runs: Record<string, unknown[]> = {
      [`ci.yml/runs?head_sha=${C}&event=push&branch=main&per_page=5`]: run(1, 7539, 'push', plans.ci),
      [`security-scan.yml/runs?head_sha=${C}&event=push&branch=main&per_page=5`]: run(2, 7807, 'push', plans.scan),
      [`security-scan.yml/runs?head_sha=${C}&branch=main&per_page=20`]: [...run(3, 7808, 'workflow_dispatch', plans.imageScan), ...run(2, 7807, 'push', plans.scan)],
      [`images.yml/runs?head_sha=${C}&event=push&branch=main&per_page=5`]: [{ ...run(5, 3713, 'push', { ends: 0 })[0]!, updated_at: `${TODAY}T${imagesDone}Z` }],
      [`windows-payload.yml/runs?head_sha=${C}&event=workflow_dispatch&per_page=5`]: run(4, 137, 'workflow_dispatch', plans.windows),
      [`e2e-managed.yml/runs?head_sha=${C}&per_page=50`]: run(6, 723, 'workflow_dispatch', plans.managed),
      [`e2e.yml/runs?head_sha=${C}&per_page=50`]: [...run(8, 800, 'workflow_dispatch', plans.pglite), ...run(7, 799, 'workflow_dispatch', plans.selfhost)],
    };
    if (path.startsWith('actions/workflows/')) return { workflow_runs: runs[path.slice('actions/workflows/'.length)] ?? [] };
    const jobsOf = /^actions\/runs\/(\d)\/jobs\?filter=latest&per_page=100$/.exec(path)?.[1];
    if (jobsOf) {
      const plan = { 1: plans.ci, 3: plans.imageScan, 4: plans.windows }[Number(jobsOf)] ?? null;
      const named: Record<string, string[]> = { 1: CI, 3: ['image-scan (nginx)', IMAGE_REPORT_JOB], 4: ['build win-x64', 'smoke win-x64 on windows-2025'] };
      const jobs = named[jobsOf]!.map((name) => plan?.jobs?.find((j) => j.name === name) ?? { name, ends: plan?.ends ?? 0, conclusion: plan?.conclusion ?? 'success' });
      // GitHub lists a job once the jobs it needs have ended: the image scan's report is not there while the scan runs.
      return { jobs: jobs.filter((j) => j.name !== IMAGE_REPORT_JOB || minute >= j.ends).map((j) => ({ name: j.name, ...state(j.ends, j.conclusion) })) };
    }
    if (path === `actions/runs/3/artifacts?name=${GATE_ARTIFACT}&per_page=10`) return { artifacts: [{ id: 77, name: GATE_ARTIFACT, expired: false }] };
    if (path.startsWith('code-scanning/')) return [];
    if (path === `commits/${C}`) return { commit: { committer: { date: `${TODAY}T08:00:00Z` } } };
    return null;
  }

  type Options = { env?: Record<string, string>; earlier?: Line[]; changelog?: string; imagesDone?: string; fails?: (path: string, minute: number) => boolean };
  /** The check step over `plans`, on a clock that only its own sleeps move: what it said, what it asked and when. */
  async function preflight(plans: Partial<Plans>, { env = {}, earlier = [], changelog, imagesDone, fails = () => false }: Options = {}) {
    const dir = candidate(changelog);
    let at = 0;
    const slept: number[] = [];
    const asked: Array<{ path: string; minute: number }> = [];
    const said: string[] = [];
    const record: Client = {
      async get(path: string) {
        asked.push({ path, minute: at / 60_000 });
        if (fails(path, at / 60_000)) throw new Error('GET answered 502: Bad Gateway');
        return answer(path, { ...ENDED, ...plans }, at / 60_000, imagesDone);
      },
      async send() {
        throw new Error('the preflight writes nothing');
      },
      async bytes(path: string) {
        asked.push({ path, minute: at / 60_000 });
        return gate;
      },
    };
    try {
      const got = await checkStep(record, { VERSION: V3, COMMIT: C, PREVIOUS: '', MODE: 'release', GITHUB_ACTOR: 'example-owner', WAIVE_NIGHTS: 'nobody is in the alpha yet', ...env }, dir, {
        earlier,
        now: () => at,
        sleep: async (ms: number) => {
          slept.push(ms);
          at += ms;
        },
        say: (text: string) => said.push(text),
      });
      const lines = got.lines;
      return {
        ...got,
        refused: refused(lines).map((l) => `${l.check}: ${l.sentence}`),
        waitedNote: lines.filter((l) => l.check === 'waited').map((l) => l.sentence),
        minutes: slept.reduce((a, b) => a + b, 0) / 60_000,
        slept,
        said,
        asked,
        /** How often a workflow's runs were read. */
        reads: (workflow: string) => asked.filter((a) => a.path.startsWith(`actions/workflows/${workflow}/runs?head_sha=`)).length,
      };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  it('reads what it always read, once, and says nothing of a wait when every run of C has ended', async () => {
    const got = await preflight({});
    expect(got.refused).toEqual([]);
    expect([got.minutes, got.waitedNote, got.said]).toEqual([0, [], []]);
    expect([got.reads('ci.yml'), got.reads('security-scan.yml'), got.reads('images.yml'), got.reads('windows-payload.yml')]).toEqual([1, 2, 1, 1]);
    expect(got.proof).toBe(
      'CI run #7539, Security Scan run #7807 on main, its image scan, Security Scan run #7808, windows-payload run #137, E2E (managed) run #723, E2E (self-hosted) run #799',
    );
  });

  it('waits for CI on C, read again every minute, and passes once it ends green: Release #88, dispatched 9 minutes into a run of 37', async () => {
    const got = await preflight({ ci: { ends: 28 } });
    expect(got.refused).toEqual([]);
    expect(got.slept).toEqual(Array(28).fill(60_000));
    expect(got.lines.find((l) => l.check === 'ci-green')!.sentence).toMatch(/^CI run #7539 on main: lint, .* ran and passed on C$/);
    expect(got.waitedNote).toEqual(['waited 28 minutes for CI run #7539 on main (in_progress)']);
    expect(got.said[0]).toBe('Waiting for CI run #7539 on main (in_progress): nothing else refuses. Read again every minute, for 75 minutes at most.');
    expect(got.said.at(-1)).toBe('CI run #7539 on main ended, 28 minutes into the wait.');
    // Only the check that waits is read again: the others gave their answer.
    expect([got.reads('ci.yml'), got.reads('security-scan.yml'), got.reads('images.yml'), got.reads('windows-payload.yml')]).toEqual([29, 2, 1, 1]);
    expect(got.asked.filter((a) => a.path.includes('e2e')).every((a) => a.minute === 0)).toBe(true);
  });

  it.each([
    ['Security Scan’s push run', 'scan', 'Security Scan run #7807 on main'],
    ['the image scan, whose report job GitHub does not list until its needs end', 'imageScan', 'Security Scan run #7808'],
    ['the Windows run', 'windows', 'windows-payload run #137'],
    ['the managed E2E gate', 'managed', 'E2E (managed) run #723'],
    ['the self-hosted E2E gate', 'selfhost', 'E2E (self-hosted) run #799'],
  ] as const)('waits for %s as well', async (_, which, name) => {
    const got = await preflight({ [which]: { ends: 3 } });
    expect(got.refused).toEqual([]);
    expect(got.minutes).toBe(3);
    expect(got.waitedNote).toEqual([`waited 3 minutes for ${name} (in_progress)`]);
    expect(got.reads('ci.yml')).toBe(1);
  });

  it('waits for several at once, each until its own end', async () => {
    const got = await preflight({ ci: { ends: 28 }, imageScan: { ends: 2 }, windows: { ends: 6 } });
    expect(got.refused).toEqual([]);
    expect(got.minutes).toBe(28);
    expect(got.waitedNote).toEqual(['waited 28 minutes for CI run #7539 on main (in_progress) and Security Scan run #7808 (in_progress) and windows-payload run #137 (in_progress)']);
    expect(got.reads('windows-payload.yml')).toBe(7);
    expect(got.said).toContain('Still waiting for CI run #7539 on main (in_progress), 10 minutes so far.');
  });

  const NOT_WAITED = 'did not wait, though CI run #7539 on main (in_progress) has not ended: something else refuses already, and no wait changes that';
  it.each<[string, Partial<Plans>, Options, RegExp]>([
    ['the names check refused before it', {}, { earlier: [{ kind: 'refuse', check: 'names-agree', sentence: 'the candidate’s own check refused' }] }, /^ci-green: CI run #7539 on main is in_progress$/],
    ['the changelog is not folded', {}, { changelog: `## [Unreleased]\n\n- An entry.\n\n## [0.2.0-alpha.3] - ${TODAY}\n` }, /^changelog-folded: \[Unreleased\] still holds 1 lines/],
    ['the nights do not hold, and nothing waives them', {}, { env: { WAIVE_NIGHTS: '' } }, /^nights: /],
    ['no Windows run was started', { windows: null }, {}, /^windows-smoke-green: no windows-payload run on C/],
    ['no image scan was started', { imageScan: null }, {}, /^image-scan-clear: no image scan on main at C/],
    ['no managed E2E run was started', { managed: null }, {}, /^e2e-managed-green: no green E2E \(managed\) run on C/],
    ['no self-hosted E2E run was started', { selfhost: null }, {}, /^e2e-selfhost-green: no green E2E \(self-hosted\) run on C/],
    ['Security Scan on C is red', { scan: { ends: 0, conclusion: 'failure' } }, {}, /^scan-green-on-main: Security Scan run #7807 on main is red \(failure\)$/],
  ])('says it at once and does not wait when %s: no wait changes that', async (_, plans, options, why) => {
    const got = await preflight({ ci: { ends: 28 }, ...plans }, options);
    expect(got.slept).toEqual([]);
    expect(got.refused.some((r) => why.test(r)), got.refused.join('\n')).toBe(true);
    // The run that still goes is refused as it was before there was a wait, and a note says why it was not waited for.
    expect(got.refused).toContain('ci-green: CI run #7539 on main is in_progress');
    expect(got.waitedNote).toEqual([NOT_WAITED]);
  });

  it('a run that ends red ends the wait, whatever else still runs', async () => {
    const got = await preflight({ ci: { ends: 28 }, windows: { ends: 5, conclusion: 'failure' } });
    expect(got.minutes).toBe(5);
    expect(got.refused).toEqual(['ci-green: CI run #7539 on main is in_progress', 'windows-smoke-green: windows-payload run #137 ended failure']);
    expect(got.waitedNote).toEqual([
      'waited 5 minutes for CI run #7539 on main (in_progress) and windows-payload run #137 (in_progress), and stopped at a refusal: CI run #7539 on main (in_progress) has not ended',
    ]);
  });

  it('a red run of a gate ends the wait, though another run of it still goes and its other gate passed', async () => {
    const got = await preflight({ selfhost: { ends: 5, conclusion: 'failure' }, pglite: { ends: 20 } });
    expect(got.minutes).toBe(5);
    expect(got.refused).toHaveLength(1);
    expect(got.refused[0]).toMatch(/^e2e-selfhost-green: E2E \(self-hosted\) run #799 ended failure on C/);
  });

  it('beside a green run of a gate, another is waited for as long as the wait lasts, and then refuses nothing', async () => {
    const ended = await preflight({ pglite: { ends: 12 } });
    expect([ended.minutes, ended.refused]).toEqual([12, []]);
    const never = await preflight({ pglite: { ends: 999 } });
    expect([never.minutes, never.refused]).toEqual([75, []]);
    expect(never.lines.find((l) => l.check === 'e2e-selfhost-green')).toEqual({
      kind: 'pass',
      check: 'e2e-selfhost-green',
      sentence: 'E2E (self-hosted) run #799 is green on C (workflow_dispatch); #800 is in_progress',
    });
    expect(never.waitedNote).toEqual(['waited 75 minutes for E2E (self-hosted) run #800 (in_progress), the longest it waits, and E2E (self-hosted) run #800 (in_progress) has not ended']);
  });

  it('a CI job that must pass and has already ended otherwise is not waited out, from the start or in the wait', async () => {
    const lint = (ends: number, conclusion = 'failure') => ({ ci: { ends: 28, jobs: [{ name: 'lint', ends, conclusion }] } });
    const before = await preflight(lint(0));
    expect(before.slept).toEqual([]);
    expect(before.refused).toEqual(['ci-green: CI run #7539 on main is in_progress, and lint ended failure already']);
    const during = await preflight(lint(7));
    expect(during.minutes).toBe(7);
    expect(during.refused).toEqual(['ci-green: CI run #7539 on main is in_progress, and lint ended failure already']);
    // A docs-only merge skips the suite and still ends green: refused now, not in half an hour.
    expect((await preflight(lint(0, 'skipped'))).refused).toEqual(['ci-green: CI run #7539 on main is in_progress, and lint was skipped already']);
  });

  it('stops after 75 minutes, refusing the run as still running, and stays far under the 1,000 requests an hour a workflow’s token has', async () => {
    const got = await preflight({ ci: { ends: 999 }, scan: { ends: 999 }, imageScan: { ends: 999 }, windows: { ends: 999 }, managed: { ends: 999 }, selfhost: { ends: 999 } });
    expect(WAIT).toEqual({ every: 60_000, most: 75 * 60_000 });
    expect(got.slept).toEqual(Array(75).fill(60_000));
    expect(got.reads('ci.yml')).toBe(76);
    expect(got.refused.map((r) => r.split(':')[0])).toEqual(['ci-green', 'scan-green-on-main', 'image-scan-clear', 'windows-smoke-green', 'e2e-managed-green', 'e2e-selfhost-green']);
    expect(got.refused[2]).toBe('image-scan-clear: Security Scan run #7808 on main is in_progress: run the preflight again once it has finished');
    expect(got.waitedNote[0]).toMatch(/^waited 75 minutes for .*, the longest it waits, and CI run #7539 on main \(in_progress\) and .* have not ended$/);
    // No line keeps the marker the wait reads: the lines file holds what it always held.
    for (const l of got.lines) expect(Object.keys(l).sort()).toEqual(['check', 'kind', 'sentence']);
    const anHour = got.asked.filter((a) => a.minute < 60).length;
    expect(anHour).toBeGreaterThan(300);
    expect(anHour).toBeLessThan(700);
  });

  it('an answer that fails in the wait is asked for again at the next minute', async () => {
    const got = await preflight({ ci: { ends: 5 } }, { fails: (path, minute) => path.includes('/ci.yml/') && (minute === 2 || minute === 5) });
    expect(got.refused).toEqual([]);
    expect(got.minutes).toBe(6);
    expect(got.said.filter((s) => s.startsWith('Could not read CI run #7539 on main (in_progress) (GET answered 502'))).toHaveLength(2);
  });

  it('does not wait for an image scan that began before C’s images were published: however it ends, it read the images before C', async () => {
    const got = await preflight({ imageScan: { ends: 4 } }, { imagesDone: '11:45:00' });
    expect(got.slept).toEqual([]);
    expect(got.refused).toHaveLength(1);
    expect(got.refused[0]).toMatch(/^image-scan-clear: Security Scan run #7808 began at .*, before Images run #3713 had published C’s images/);
    // Images themselves still running: the scan of C can only be started after them, so there is nothing to wait for.
    const images = { id: 5, run_number: 3713, event: 'push', status: 'in_progress', conclusion: null, head_sha: C };
    const scan = { id: 3, run_number: 7808, event: 'workflow_dispatch', status: 'in_progress', conclusion: null, head_sha: C, run_started_at: `${TODAY}T11:32:53Z` };
    const lines = imageScanClear({ commit: C, run: scan, report: null, images, doc: null, docError: null, accepted: { entries: [], problems: [] }, today: TODAY });
    expect(lines).toEqual([{ kind: 'refuse', check: 'image-scan-clear', sentence: 'Images run #3713 on C is in_progress, so :edge is not C’s images yet: dispatch the image scan once it is green' }]);
  });

  it('passes over a dispatch that scans no image, still running or ended, once GitHub says its report was skipped', async () => {
    const scan = { event: 'workflow_dispatch', head_sha: C, head_branch: 'main', run_started_at: `${TODAY}T11:32:53Z` };
    const record = (report: unknown[], status: string): Client => ({
      async get(path: string) {
        if (path.startsWith('actions/workflows/security-scan.yml/')) return { workflow_runs: [{ ...scan, id: 9, run_number: 7809, status, conclusion: null }, { ...scan, id: 3, run_number: 7808, status: 'completed', conclusion: 'success' }] };
        if (path.startsWith('actions/runs/9/jobs')) return { jobs: [{ name: 'security-scan', status: 'in_progress', conclusion: null }, ...report] };
        return answer(path, ENDED, 0);
      },
      async send() {
        throw new Error('the preflight writes nothing');
      },
      bytes: async () => gate,
    });
    const skipped = [{ name: IMAGE_REPORT_JOB, status: 'completed', conclusion: 'skipped' }];
    expect((await readImageScan(record(skipped, 'in_progress'), C)).run?.id).toBe(3);
    expect((await readImageScan(record([], 'completed'), C)).run?.id).toBe(3);
    // Not said yet: it may scan the images, so it is the newest, and it runs.
    const running = await readImageScan(record([], 'in_progress'), C);
    expect([running.run?.id, running.report]).toEqual([9, null]);
  });

  it('is given a job that outlasts it: release.yml’s preflight has at least ten minutes besides the longest wait', () => {
    const release = parse(read('.github/workflows/release.yml')) as { jobs: Record<string, { 'timeout-minutes'?: number }> };
    expect(release.jobs['preflight']!['timeout-minutes']).toBeGreaterThanOrEqual(WAIT.most / 60_000 + 10);
  });

  it('run as the workflow runs it, a refusal of the step before is read from the lines file, and it does not wait', async () => {
    const server = createServer((req, res) => {
      const path = (req.url ?? '').replace(/^\/repos\/Robbes\/Ownpace\//, '');
      if (path === 'actions/artifacts/77/zip') {
        res.writeHead(200).end(Buffer.from(gate));
        return;
      }
      const json = answer(path, { ...ENDED, ci: { ends: 28 } }, 0);
      res.writeHead(json === null ? 404 : 200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(json ?? { message: 'Not Found' }));
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    const dir = candidate();
    const lines = join(dir, 'lines.jsonl');
    writeFileSync(lines, `${JSON.stringify({ kind: 'refuse', check: 'names-agree', sentence: 'the candidate’s own check refused' })}\n`);
    try {
      await promisify(execFile)(process.execPath, [join(ROOT, 'scripts/release-preflight.mjs'), 'check', '--candidate', dir], {
        cwd: dir,
        // A step that waited would sleep a real minute at a time: it is stopped, and that fails.
        timeout: 20_000,
        env: {
          PATH: process.env.PATH ?? '',
          GITHUB_ACTIONS: 'false',
          GITHUB_API_URL: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
          GITHUB_REPOSITORY: 'Robbes/Ownpace',
          GITHUB_OUTPUT: join(dir, 'output'),
          RELEASE_LINES: lines,
          VERSION: V3,
          COMMIT: C,
          PREVIOUS: '',
          MODE: 'release',
          GITHUB_ACTOR: 'example-owner',
          WAIVE_NIGHTS: 'nobody is in the alpha yet',
        },
      });
      const written = readFileSync(lines, 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Line);
      expect(refused(written).map((l) => l.check)).toEqual(['names-agree', 'ci-green']);
      expect(written.filter((l) => l.check === 'waited').map((l) => l.sentence)).toEqual([NOT_WAITED]);
    } finally {
      server.close();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
