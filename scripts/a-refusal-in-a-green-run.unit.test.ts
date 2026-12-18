// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A REFUSAL IN A GREEN RUN: for three days the daily image scan of `main` said
 * that a release from `main` would be refused, and nobody read it (workplan
 * 0119, 2026-12-18).
 *
 * ## What happened
 *
 * The image scan's report job says first, in its summary, what a release from
 * the commit it read would refuse (the release gate, the owner's "Scan 2: a"
 * of 2026-12-02), and adds a `::warning::` when anything would. By design the
 * run stays green whatever it finds: a CVE published overnight must not turn
 * `main` red. On 2026-12-16 at 16:54 UTC (Security Scan run 49852200209) it
 * read 14 findings that a release would refuse, inside Zitadel's and Gatus's
 * own binaries; on 2026-12-17 (run 50055340354), 32 in seven images, BusyBox's
 * CVE-2026-38754 among them; on 2026-12-18 at 12:19 UTC (run 50293815686), 49
 * in eight. Every run was green, the warning sat among its annotations, and
 * the runs were read by their colour. The findings were found on 2026-12-18,
 * when a pull request's own `image-gate` failed on one of them.
 *
 * ## What changed
 *
 * A run on `main` (`ISSUES_REF`) also keeps ONE ISSUE, titled
 * `REFUSAL_ISSUE_TITLE`, the way it keeps one per image past its end of life
 * (`keepIssue`, `scripts/idp-pin-watch.mjs`):
 *
 *  - OPENED when the gate says a release would be refused: by a finding that
 *    blocks, an entry of the accept list past its last day, or a problem of
 *    the accept list itself. Opening it notifies the repository's watchers,
 *    which is the point: a warning in a green run notifies nobody;
 *  - KEPT UP TO DATE while it lasts. Its body is the verdict, what refuses,
 *    one by one, and the two ways out; an edit notifies nobody, so a finding
 *    or a refusal that is new since the body was written also gets a
 *    comment, which does;
 *  - CLOSED, with a comment, once nothing refuses;
 *  - NOT TOUCHED by a run that lacks a gated image's report and finds nothing
 *    else to refuse: that run is red already, and a scan that did not happen
 *    proves nothing either way.
 *
 * Still no failure for a finding, and still no issue from any other ref: a run
 * on a pull request's branch says what it found and keeps none.
 */

import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import {
  ACCEPT_BY,
  ISSUE_PREFIX,
  ISSUES_REF,
  REFUSAL_ISSUE_TITLE,
  gateDocument,
  judgeGate,
  keepReportIssues,
  refusalIssue,
  summarize,
  type AcceptEntry,
  type GateJudgement,
  type ScanImage,
} from './image-scan.mjs';
import { keepIssue } from './idp-pin-watch.mjs';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = join(REPO_ROOT, 'scripts/image-scan.mjs');
const read = (rel: string) => readFileSync(join(REPO_ROOT, rel), 'utf8');

const TODAY = '2026-12-18';
const COMMIT = '7985a5e8af3e0ff4475a021f83b59d85178cdea1';
const RUN = 'https://github.com/example/example/actions/runs/50293815686';

/** A Trivy image report with these findings, each `[id, severity, package, installed, fixed?]`, in one result. */
function trivy(target: string, cls: string, vulns: Array<[string, string, string, string, string?]>, os = { Family: 'alpine', Name: '3.24.4' }) {
  return JSON.stringify({
    SchemaVersion: 2,
    ArtifactName: 'example',
    ArtifactType: 'container_image',
    Metadata: { OS: os, ImageID: 'sha256:0' },
    Results: [
      {
        Target: target,
        Class: cls,
        Vulnerabilities: vulns.map(([id, severity, pkg, installed, fixed]) => ({
          VulnerabilityID: id,
          Severity: severity,
          PkgName: pkg,
          InstalledVersion: installed,
          ...(fixed === undefined ? {} : { FixedVersion: fixed }),
        })),
      },
    ],
  });
}

const IMAGES: ScanImage[] = [
  { name: 'nginx', tier: 'production-public', ref: 'localhost/nginx:1.31.10-alpine-slim-69a6ede16568', where: 'deploy/compose/www.yml', floating: false, context: 'deploy/compose/nginx' },
  { name: 'zitadel', tier: 'production-public', ref: 'ghcr.io/zitadel/zitadel:v4.20.6', where: 'deploy/compose/managed.yml', floating: false },
  { name: 'mailpit', tier: 'test-only', ref: 'axllent/mailpit:v1.34.0', where: 'deploy/compose/managed.yml', floating: false },
];
/** BusyBox's CVE-2026-38754 as the scan of 2026-12-17 read it in the site's nginx. */
const NGINX = trivy('nginx (alpine 3.24.4)', 'os-pkgs', [
  ['CVE-2026-38754', 'HIGH', 'busybox', '1.37.0-r32', '1.37.0-r33'],
  ['CVE-2026-38754', 'HIGH', 'ssl_client', '1.37.0-r32', '1.37.0-r33'],
]);
/** The same image after its fix: nothing a release would refuse. */
const NGINX_FIXED = trivy('nginx (alpine 3.24.4)', 'os-pkgs', []);
/** One finding inside Zitadel's own binary, with a fix only its next release can take. */
const ZITADEL = trivy('app/zitadel', 'lang-pkgs', [['CVE-2026-97048', 'HIGH', 'stdlib', 'v1.26.10', '1.26.12']], { Family: '', Name: '' });
/** A test-only image's fixable high refuses nothing: live never runs it. */
const MAILPIT = trivy('mailpit (alpine 3.24.4)', 'os-pkgs', [['CVE-2026-38754', 'HIGH', 'busybox', '1.37.0-r32', '1.37.0-r33']]);

const reports = (files: Record<string, string>) => (name: string) => files[name] ?? null;
const ALL = { 'trivy-image-nginx.json': NGINX, 'trivy-image-zitadel.json': ZITADEL, 'trivy-image-mailpit.json': MAILPIT };

/** Zitadel's finding accepted by the owner, decided today, to its thirtieth day. */
const ACCEPTED: AcceptEntry = {
  image: 'zitadel',
  id: 'CVE-2026-97048',
  package: 'stdlib',
  reason: 'Only a Zitadel release clears it, and none has; the owner waits for it.',
  decided: TODAY,
  by: ACCEPT_BY,
  expires: '2027-01-17',
};

/** The gate as the report job judges it, from these reports and accept-list entries, today. */
function judged(files: Record<string, string>, entries: AcceptEntry[] = []): { judgement: GateJudgement; summary: ReturnType<typeof summarize> } {
  const summary = summarize(IMAGES, reports(files));
  const doc = gateDocument(IMAGES, summary, { commit: COMMIT, ref: ISSUES_REF, run: '50293815686', at: `${TODAY}T12:19:05Z` });
  return { judgement: judgeGate(doc, entries, TODAY), summary };
}

type Issue = { number: number; title: string; body: string; state: 'open' | 'closed' };

/** A `gh` that answers `issue list` from `issues`, and records every other call. */
function fakeGh(issues: Issue[]) {
  const calls: string[][] = [];
  const gh = (args: string[]) => {
    if (args[0] === 'issue' && args[1] === 'list') {
      const fields = (args[args.indexOf('--json') + 1] ?? '').split(',');
      return JSON.stringify(
        issues.filter((i) => i.state === 'open').map((i) => Object.fromEntries(fields.map((f) => [f, i[f as keyof Issue]]))),
      );
    }
    calls.push(args);
    return '';
  };
  return { gh, calls };
}

const WHERE = { commit: COMMIT, run: RUN };

// ------------------------------------------------------- what it says ---

describe('the issue a refusing gate keeps', () => {
  it('is behind while a finding blocks, and says the verdict, each finding that blocks, the run and the two ways out', () => {
    const { judgement } = judged(ALL);
    const issue = refusalIssue(judgement, [], WHERE);
    expect(issue.state).toBe('behind');
    const body = issue.body!;
    expect(body).toContain('A release from this commit would be refused: 3 findings in 2 images block it.');
    expect(body).toContain(`\`${COMMIT.slice(0, 12)}\``);
    expect(body).toContain(RUN);
    expect(body).toContain('- `nginx`: CVE-2026-38754 in `busybox` 1.37.0-r32, high, fixed in 1.37.0-r33 (alpine 3.24.4)');
    expect(body).toContain('- `nginx`: CVE-2026-38754 in `ssl_client` 1.37.0-r32, high, fixed in 1.37.0-r33 (alpine 3.24.4)');
    expect(body).toContain('- `zitadel`: CVE-2026-97048 in `stdlib` v1.26.10, high, fixed in 1.26.12 (app/zitadel)');
    // A test-only image refuses nothing, so it is not in the issue at all.
    expect(body).not.toContain('`mailpit`');
    // The two ways out, by the files that hold them.
    expect(body).toContain('docs/security-fix-fast-path.md');
    expect(body).toContain('scripts/image-scan-accepted.json');
    expect(body).toContain('docs/release.md');
    // Who keeps it, so a reader knows not to close it by hand.
    expect(body).toContain('.github/workflows/security-scan.yml');
  });

  it('names what is new by the finding, so a new one is a comment and the same one again is not', () => {
    const { judgement } = judged(ALL);
    const issue = refusalIssue(judgement, [], WHERE);
    expect(issue.news).toEqual([
      '- `nginx`: CVE-2026-38754 in `busybox` 1.37.0-r32, high, fixed in 1.37.0-r33 (alpine 3.24.4)',
      '- `nginx`: CVE-2026-38754 in `ssl_client` 1.37.0-r32, high, fixed in 1.37.0-r33 (alpine 3.24.4)',
      '- `zitadel`: CVE-2026-97048 in `stdlib` v1.26.10, high, fixed in 1.26.12 (app/zitadel)',
    ]);
    const update = issue.update as (fresh: string[]) => string;
    expect(update([issue.news![2]!])).toContain('- `zitadel`: CVE-2026-97048');
    expect(update([issue.news![2]!])).toContain(`\`${COMMIT.slice(0, 12)}\``);
  });

  it('is behind for an entry past its last day, and for a problem of the accept list, each said in the body', () => {
    const expired: AcceptEntry = { ...ACCEPTED, decided: '2026-11-17', expires: '2026-12-17' };
    const { judgement } = judged({ ...ALL, 'trivy-image-nginx.json': NGINX_FIXED }, [expired]);
    const late = refusalIssue(judgement, [], WHERE);
    expect(late.state).toBe('behind');
    expect(late.body).toContain('held to 2026-12-17');
    expect(late.news).toEqual(expect.arrayContaining([expect.stringContaining('held to 2026-12-17')]));

    const clearJudgement = judged({ ...ALL, 'trivy-image-nginx.json': NGINX_FIXED }, [ACCEPTED]).judgement;
    expect(clearJudgement.clear).toBe(true);
    const listed = refusalIssue(clearJudgement, ['entry 2 (zitadel CVE-2026-1) has no reason'], WHERE);
    expect(listed.state).toBe('behind');
    expect(listed.body).toContain('entry 2 (zitadel CVE-2026-1) has no reason');
  });

  it('is current once nothing refuses, and says so in the comment that closes it', () => {
    const { judgement } = judged({ ...ALL, 'trivy-image-nginx.json': NGINX_FIXED }, [ACCEPTED]);
    expect(judgement.clear).toBe(true);
    const issue = refusalIssue(judgement, [], WHERE);
    expect(issue.state).toBe('current');
    expect(issue.closing).toContain(`\`${COMMIT.slice(0, 12)}\``);
    expect(issue.closing).toContain('nothing a release would refuse');
  });

  it('is an error, which touches nothing, while a gated image has no report and nothing else refuses', () => {
    const { judgement } = judged({ 'trivy-image-nginx.json': NGINX_FIXED, 'trivy-image-mailpit.json': MAILPIT }, [ACCEPTED]);
    expect(judgement.missing).toEqual(['zitadel']);
    expect(judgement.blocking).toEqual([]);
    expect(refusalIssue(judgement, [], WHERE).state).toBe('error');
    // With a finding that blocks as well, the refusal stands, and the missing report is said too.
    const both = judged({ 'trivy-image-nginx.json': NGINX, 'trivy-image-mailpit.json': MAILPIT }).judgement;
    const issue = refusalIssue(both, [], WHERE);
    expect(issue.state).toBe('behind');
    expect(issue.body).toContain('`zitadel` has no report');
  });
});

// ------------------------------------------------------- what it does ---

describe('the issue, as a run on main keeps it', () => {
  it('opens one, under its own title, the first time a release would be refused', () => {
    const { gh, calls } = fakeGh([]);
    const issue = refusalIssue(judged(ALL).judgement, [], WHERE);
    expect(keepIssue(issue, gh, REFUSAL_ISSUE_TITLE)).toBe('opened');
    expect(calls).toEqual([['issue', 'create', '--title', REFUSAL_ISSUE_TITLE, '--body', issue.body]]);
    expect(REFUSAL_ISSUE_TITLE).toBe('A release from main would be refused by the image scan');
    // Never under the end-of-life prefix, whose strays the same run closes.
    expect(REFUSAL_ISSUE_TITLE.startsWith(ISSUE_PREFIX)).toBe(false);
  });

  it('writes nothing while the body is the same, edits quietly when only the run moved, and comments when a finding is new', () => {
    const issue = refusalIssue(judged(ALL).judgement, [], WHERE);
    const same = fakeGh([{ number: 7, title: REFUSAL_ISSUE_TITLE, body: issue.body!, state: 'open' }]);
    expect(keepIssue(issue, same.gh, REFUSAL_ISSUE_TITLE)).toBe('unchanged');
    expect(same.calls).toEqual([]);

    const nextRun = refusalIssue(judged(ALL).judgement, [], { commit: COMMIT, run: `${RUN}0` });
    const moved = fakeGh([{ number: 7, title: REFUSAL_ISSUE_TITLE, body: issue.body!, state: 'open' }]);
    expect(keepIssue(nextRun, moved.gh, REFUSAL_ISSUE_TITLE)).toBe('updated');
    expect(moved.calls).toEqual([['issue', 'edit', '7', '--body', nextRun.body]]);

    const before = refusalIssue(judged({ ...ALL, 'trivy-image-zitadel.json': trivy('app/zitadel', 'lang-pkgs', [], { Family: '', Name: '' }) }).judgement, [], WHERE);
    const fresh = fakeGh([{ number: 7, title: REFUSAL_ISSUE_TITLE, body: before.body!, state: 'open' }]);
    expect(keepIssue(issue, fresh.gh, REFUSAL_ISSUE_TITLE)).toBe('updated');
    expect(fresh.calls[0]).toEqual(['issue', 'edit', '7', '--body', issue.body]);
    expect(fresh.calls[1]!.slice(0, 3)).toEqual(['issue', 'comment', '7']);
    expect(fresh.calls[1]![4]).toContain('- `zitadel`: CVE-2026-97048 in `stdlib`');
    expect(fresh.calls[1]![4]).not.toContain('`busybox`');
  });

  it('closes it once nothing refuses, and leaves it open, untouched, on a run with a report missing', () => {
    const open: Issue = { number: 7, title: REFUSAL_ISSUE_TITLE, body: 'old', state: 'open' };
    const clear = fakeGh([open]);
    expect(keepIssue(refusalIssue(judged({ ...ALL, 'trivy-image-nginx.json': NGINX_FIXED }, [ACCEPTED]).judgement, [], WHERE), clear.gh, REFUSAL_ISSUE_TITLE)).toBe('closed');
    expect(clear.calls).toEqual([['issue', 'close', '7', '--comment', expect.stringContaining('nothing a release would refuse')]]);

    const missing = fakeGh([open]);
    const half = judged({ 'trivy-image-nginx.json': NGINX_FIXED, 'trivy-image-mailpit.json': MAILPIT }, [ACCEPTED]).judgement;
    expect(keepIssue(refusalIssue(half, [], WHERE), missing.gh, REFUSAL_ISSUE_TITLE)).toBe('untouched');
    expect(missing.calls).toEqual([]);
  });

  it('is kept by keepReportIssues beside the end-of-life issues, each said by name', () => {
    const { judgement, summary } = judged(ALL);
    const eol: Issue = { number: 3, title: `${ISSUE_PREFIX}gone`, body: 'old', state: 'open' };
    const { gh, calls } = fakeGh([eol]);
    const lines = keepReportIssues(IMAGES, summary, judgement, [], gh, WHERE);
    expect(lines).toContain('release gate: opened');
    // The stray end-of-life issue of an image no longer scanned is closed as before.
    expect(calls).toContainEqual(['issue', 'close', '3', '--comment', expect.stringContaining('No image of this name')]);
    expect(calls).toContainEqual(['issue', 'create', '--title', REFUSAL_ISSUE_TITLE, '--body', expect.stringContaining('would be refused')]);
  });
});

// ------------------------------------------------ the command, on main ---

describe('the report command keeps it on main, and on no other ref', () => {
  /** Runs `report` over these reports with a `gh` on the PATH that logs its calls and lists no issue. */
  function report(files: Record<string, string>, ref: string) {
    const dir = mkdtempSync(join(tmpdir(), 'image-scan-refusal-'));
    try {
      for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
      const bin = join(dir, 'bin');
      const log = join(dir, 'gh.log');
      const accepted = join(dir, 'accepted.json');
      writeFileSync(accepted, JSON.stringify({ about: 'a list for this test', accepted: [] }));
      spawnSync('mkdir', [bin]);
      writeFileSync(
        join(bin, 'gh'),
        `#!${process.execPath}\n` +
          "const { appendFileSync } = require('node:fs');\n" +
          'appendFileSync(process.env.GH_LOG, JSON.stringify(process.argv.slice(2)) + "\\n");\n' +
          "if (process.argv[2] === 'issue' && process.argv[3] === 'list') process.stdout.write('[]');\n",
      );
      chmodSync(join(bin, 'gh'), 0o755);
      const run = spawnSync(process.execPath, [SCRIPT, 'report', dir, '--issue', '--accepted', accepted], {
        encoding: 'utf8',
        env: {
          PATH: `${bin}:${process.env.PATH}`,
          IMAGES: JSON.stringify(IMAGES),
          GITHUB_REF: ref,
          GITHUB_SHA: COMMIT,
          GITHUB_RUN_ID: '50293815686',
          GITHUB_SERVER_URL: 'https://github.com',
          GITHUB_REPOSITORY: 'example/example',
          GH_LOG: log,
        },
      });
      let calls: string[][] = [];
      try {
        calls = readFileSync(log, 'utf8').trim().split('\n').filter(Boolean).map((line) => JSON.parse(line) as string[]);
      } catch {
        calls = [];
      }
      return { status: run.status, stdout: run.stdout, stderr: run.stderr, calls };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  it('opens the issue from a run on main whose gate refuses, and still exits 0 for a finding', () => {
    const run = report(ALL, ISSUES_REF);
    expect(run.status, run.stderr).toBe(0);
    const create = run.calls.find((c) => c[0] === 'issue' && c[1] === 'create' && c[3] === REFUSAL_ISSUE_TITLE);
    expect(create, JSON.stringify(run.calls)).toBeDefined();
    expect(create![5]).toContain('https://github.com/example/example/actions/runs/50293815686');
    expect(create![5]).toContain(`\`${COMMIT.slice(0, 12)}\``);
    expect(run.stdout).toContain('issue, release gate: opened');
  });

  it('calls no gh at all from a run on another ref, and says why', () => {
    const run = report(ALL, 'refs/heads/a-pull-requests-branch');
    expect(run.status, run.stderr).toBe(0);
    expect(run.calls).toEqual([]);
    expect(run.stdout).toContain('Issues are kept by a run on main only.');
  });
});

// --------------------------------------------------- the words around it ---

describe('the workflow and the release guide say so', () => {
  it("names the issue in the report step's name and comment", () => {
    const workflow = read('.github/workflows/security-scan.yml');
    expect(workflow).toContain('- name: Every image has a report, one issue per image past its end of life, and one while a release would be refused');
    expect(workflow).toContain('A RELEASE THAT WOULD BE REFUSED');
  });

  it('says in docs/release.md where the refusal shows between releases', () => {
    expect(read('docs/release.md')).toContain(REFUSAL_ISSUE_TITLE);
  });
});
