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
 *    comment, which does, sent before the edit (below);
 *  - CLOSED, with a comment, once nothing refuses;
 *  - NOT TOUCHED by a run that lacks a gated image's report and finds nothing
 *    else to refuse: that run is red already, and a scan that did not happen
 *    proves nothing either way.
 *
 * Still no failure for a finding, and still no issue from any other ref: a run
 * on a pull request's branch says what it found and keeps none.
 *
 * ## An issue is bookkeeping, and never the run's verdict (2026-12-18)
 *
 * Read the same day, before a release met it. Any error thrown while the
 * issues were kept failed the report job, though every report had been read
 * and `image-gate.json` written. So one `gh` call that GitHub answers with a
 * 5xx, on the scan of a release's commit, which reads nothing to refuse and
 * has only to close this issue, would have had Release's preflight refuse the
 * tag over a report job that "left no report". The first call that failed
 * also ended the keeping, so one image's issue could keep this one from being
 * written at all; and every image's issue listed the open issues again.
 *
 * Now the report job fails for a report that is missing or cannot be read,
 * and for nothing an issue does:
 *
 *  - EACH CALL IS ASKED AGAIN after a pause (`patient`, `RETRY_PAUSES`: three
 *    tries). A create is looked for before it is sent again: one that failed
 *    may have happened, and a second issue under one title would stay open
 *    with the first's old words;
 *  - EACH ISSUE IS KEPT ON ITS OWN, from one read of the open issues, this
 *    one first (`keepReportIssues`): one that cannot be kept leaves the
 *    others kept;
 *  - ONE THAT STILL CANNOT BE KEPT IS SAID, in a `::warning::` and in the job
 *    summary, and the next run on `main` keeps it;
 *  - THE CALLS HAVE TWO MINUTES IN ALL (`ISSUE_SECONDS`), and one `gh` twenty
 *    seconds (`GH_SECONDS`). Past the two minutes no try is started, so a
 *    GitHub that answers nothing cannot hold the job to its five-minute
 *    limit: there it would end cancelled, and the preflight refuses over a
 *    report job that was cancelled as it did over one that failed. The twenty
 *    seconds are a limit only on the line that runs the real `gh`, which no
 *    case here runs to its end; that line is read from the source.
 *
 * ## What is new is said before the body is edited (2026-12-18)
 *
 * "The next run keeps it" was not true of a comment, and a review of the
 * change above found it before a run did. What is new is told from the open
 * issue's body: a finding the body does not hold yet gets the comment, the
 * one call that notifies anybody of a new refusal. `keepIssue` edited the
 * body first and commented after. With an edit GitHub took and a comment it
 * refused three times, the run was green and said the next run would keep
 * the issue, and the next run found the finding in the body already: it
 * edited, sent no comment, and no run after it would have. The order is
 * older than this guard. A failed comment used to fail the run, and a red
 * run is read; only a green run with a promise made the loss silent.
 *
 * `keepIssue` now sends the comment first and edits the body once it was
 * taken, for the pin watch's issues as for these. A comment that failed
 * leaves the body as it was, so the next run finds the same news and says
 * it. A comment that was taken before an edit that failed is said again by
 * the next run: twice, where the other order said it never.
 */

import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { parse as parseYaml } from 'yaml';

import {
  ACCEPT_BY,
  GH_SECONDS,
  ISSUE_PREFIX,
  ISSUE_SECONDS,
  ISSUES_REF,
  REFUSAL_ISSUE_TITLE,
  RETRY_PAUSES,
  gateDocument,
  judgeGate,
  keepReportIssues,
  main,
  patient,
  readGateDocument,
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
    // The comment first, and the body after it: what is new is told from the body (below, "says what is new before").
    expect(fresh.calls.map((c) => c.slice(0, 3))).toEqual([['issue', 'comment', '7'], ['issue', 'edit', '7']]);
    expect(fresh.calls[0]![4]).toContain('- `zitadel`: CVE-2026-97048 in `stdlib`');
    expect(fresh.calls[0]![4]).not.toContain('`busybox`');
    expect(fresh.calls[1]).toEqual(['issue', 'edit', '7', '--body', issue.body]);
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
    const kept = keepReportIssues(IMAGES, summary, judgement, [], gh, WHERE);
    expect(kept).toContainEqual({ name: 'release gate', outcome: 'opened' });
    expect(kept).toContainEqual({ name: 'gone', outcome: 'closed, no longer scanned' });
    expect(kept.filter((k) => 'error' in k)).toEqual([]);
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

// ------------------------------------- an issue never decides the run ---

type Fault = 'refused' | 'lost';

/**
 * GitHub's issues as `gh` reaches them, with a fault where `fault` names one for the nth call of
 * its kind: `refused`, nothing happened; `lost`, it happened and the answer did not arrive. A
 * fault reads as the GitHub CLI's failure does: the command, and its own words on stderr.
 * `comments` are the comments that arrived, which is what notified somebody.
 */
function hub(issues: Issue[], fault: (args: string[], nth: number) => Fault | undefined = () => undefined) {
  const asked: string[][] = [];
  const comments: string[] = [];
  const apply = (args: string[]): string => {
    const verb = args[1];
    if (verb === 'list') {
      const fields = (args[args.indexOf('--json') + 1] ?? '').split(',');
      return JSON.stringify(issues.filter((i) => i.state === 'open').map((i) => Object.fromEntries(fields.map((f) => [f, i[f as keyof Issue]]))));
    }
    const body = args[args.indexOf('--body') + 1] ?? '';
    const issue = issues.find((i) => String(i.number) === args[2]);
    if (verb === 'create') issues.push({ number: 100 + issues.length, title: args[args.indexOf('--title') + 1]!, body, state: 'open' });
    if (verb === 'edit') issue!.body = body;
    if (verb === 'comment') comments.push(body);
    if (verb === 'close') issue!.state = 'closed';
    return '';
  };
  const gh = (args: string[]) => {
    asked.push(args);
    const what = fault(args, asked.filter((a) => a[1] === args[1]).length);
    if (what === 'lost') apply(args);
    if (what) throw Object.assign(new Error(`Command failed: gh ${args.join(' ')}`), { stderr: 'HTTP 502: Server Error (https://api.github.com/graphql)\n' });
    return apply(args);
  };
  return { gh, asked, comments, count: (verb: string) => asked.filter((a) => a[1] === verb).length };
}

/** A pause that waits for nothing and records what it was asked for. */
function noWait() {
  const pauses: number[] = [];
  return { pauses, pause: (ms: number) => void pauses.push(ms) };
}

/**
 * A clock that moves only when told to: by a pause, and by each `gh`, which takes `seconds`, its
 * whole limit, as a call GitHub does not answer does. `github` is the `hub` it slows.
 */
function slowly(github: ReturnType<typeof hub>, seconds = GH_SECONDS) {
  let at = 0;
  return {
    now: () => at,
    pause: (ms: number) => void (at += ms),
    gh: (args: string[]) => {
      at += seconds * 1000;
      return github.gh(args);
    },
    seconds: () => at / 1000,
  };
}

const WHY = 'HTTP 502: Server Error (https://api.github.com/graphql)';
/** The scan of a release's commit: every report read, and nothing a release would refuse. */
const CLEAR = { 'trivy-image-nginx.json': NGINX_FIXED, 'trivy-image-zitadel.json': trivy('app/zitadel', 'lang-pkgs', [], { Family: '', Name: '' }), 'trivy-image-mailpit.json': MAILPIT };

/** Zitadel's finding as the comment and the body name it: what is new to an issue written before it was read. */
const NEWS = '- `zitadel`: CVE-2026-97048 in `stdlib` v1.26.10, high, fixed in 1.26.12 (app/zitadel)';
/** The gate's issue, open as an earlier run on main wrote it: nginx's findings, and Zitadel's not read yet. */
function writtenBefore(): Issue {
  const earlier = judged({ ...ALL, 'trivy-image-zitadel.json': trivy('app/zitadel', 'lang-pkgs', [], { Family: '', Name: '' }) }).judgement;
  return { number: 7, title: REFUSAL_ISSUE_TITLE, body: refusalIssue(earlier, [], WHERE).body!, state: 'open' };
}

describe('an issue call that fails is asked again, and never decides the run (2026-12-18)', () => {
  it('pauses for seconds, not minutes, between three tries', () => {
    expect(RETRY_PAUSES).toEqual([2, 5]);
  });

  it("closes the gate's issue on the second try, when GitHub refused the first: the scan of a release's commit", () => {
    const open: Issue = { number: 7, title: REFUSAL_ISSUE_TITLE, body: 'old', state: 'open' };
    const { judgement, summary } = judged(CLEAR);
    expect(judgement.clear).toBe(true);
    const github = hub([open], (args, nth) => (args[1] === 'close' && nth === 1 ? 'refused' : undefined));
    const { pauses, pause } = noWait();
    const said: string[] = [];
    const kept = keepReportIssues(IMAGES, summary, judgement, [], patient(github.gh, { pause, say: (line) => said.push(line) }), WHERE);
    expect(kept).toContainEqual({ name: 'release gate', outcome: 'closed' });
    expect(kept.filter((k) => 'error' in k)).toEqual([]);
    expect(open.state).toBe('closed');
    // One pause, the first and shorter one, and the try that failed is said, not swallowed.
    expect(pauses).toEqual([RETRY_PAUSES[0]! * 1000]);
    expect(said).toEqual([`gh issue close failed (try 1 of 3: ${WHY}); asking again in 2 seconds`]);
  });

  it('says which issue was not kept when its call fails every try, and keeps the others', () => {
    const stray: Issue = { number: 3, title: `${ISSUE_PREFIX}gone`, body: 'old', state: 'open' };
    const open: Issue = { number: 7, title: REFUSAL_ISSUE_TITLE, body: 'old', state: 'open' };
    const { judgement, summary } = judged(CLEAR);
    const github = hub([stray, open], (args) => (args[1] === 'close' && args[2] === '3' ? 'refused' : undefined));
    const { pauses, pause } = noWait();
    const kept = keepReportIssues(IMAGES, summary, judgement, [], patient(github.gh, { pause }), WHERE);
    expect(kept).toContainEqual({ name: 'gone', error: `gh issue close failed in 3 tries (the last: ${WHY})` });
    expect(kept).toContainEqual({ name: 'release gate', outcome: 'closed' });
    expect([stray.state, open.state]).toEqual(['open', 'closed']);
    expect(pauses).toEqual(RETRY_PAUSES.map((s) => s * 1000));

    // And the other way round: the gate's issue cannot be closed, and the one after it is closed all the same.
    const stray2: Issue = { ...stray, state: 'open' };
    const open2: Issue = { ...open, state: 'open' };
    const other = hub([stray2, open2], (args) => (args[1] === 'close' && args[2] === '7' ? 'refused' : undefined));
    expect(keepReportIssues(IMAGES, summary, judgement, [], patient(other.gh, noWait()), WHERE)).toEqual([
      { name: 'release gate', error: `gh issue close failed in 3 tries (the last: ${WHY})` },
      { name: 'nginx', outcome: 'untouched' },
      { name: 'zitadel', outcome: 'untouched' },
      { name: 'mailpit', outcome: 'untouched' },
      { name: 'gone', outcome: 'closed, no longer scanned' },
    ]);
    expect([stray2.state, open2.state]).toEqual(['closed', 'open']);
  });

  it('reads the open issues once for all of them, and keeps none, said once, when they cannot be read', () => {
    const { judgement, summary } = judged(ALL);
    const fine = hub([]);
    keepReportIssues(IMAGES, summary, judgement, [], patient(fine.gh, noWait()), WHERE);
    expect(fine.count('list')).toBe(1);
    expect(fine.count('create')).toBe(1);

    const down = hub([], (args) => (args[1] === 'list' ? 'refused' : undefined));
    const { pauses, pause } = noWait();
    expect(keepReportIssues(IMAGES, summary, judgement, [], patient(down.gh, { pause }), WHERE)).toEqual([
      { name: 'every issue', error: `gh issue list failed in 3 tries (the last: ${WHY})` },
    ]);
    // Three tries of the one read, and nothing written on a list nobody read.
    expect(down.asked.map((a) => a[1])).toEqual(['list', 'list', 'list']);
    expect(pauses).toEqual(RETRY_PAUSES.map((s) => s * 1000));
  });

  it('looks before it sends a create again: one that failed may have happened', () => {
    const { judgement, summary } = judged(ALL);
    // The create happened, and its answer did not arrive: a second one would open a second issue.
    const issues: Issue[] = [];
    const lost = hub(issues, (args, nth) => (args[1] === 'create' && nth === 1 ? 'lost' : undefined));
    expect(keepReportIssues(IMAGES, summary, judgement, [], patient(lost.gh, noWait()), WHERE)).toContainEqual({ name: 'release gate', outcome: 'opened' });
    expect(lost.count('create')).toBe(1);
    expect(issues.filter((i) => i.title === REFUSAL_ISSUE_TITLE)).toHaveLength(1);

    // The create was refused, and nothing happened: the look finds none, and it is sent again.
    const none: Issue[] = [];
    const refused = hub(none, (args, nth) => (args[1] === 'create' && nth === 1 ? 'refused' : undefined));
    expect(keepReportIssues(IMAGES, summary, judgement, [], patient(refused.gh, noWait()), WHERE)).toContainEqual({ name: 'release gate', outcome: 'opened' });
    expect(refused.count('create')).toBe(2);
    expect(none.filter((i) => i.title === REFUSAL_ISSUE_TITLE)).toHaveLength(1);
  });

  it('says what is new before it edits the body, so a comment GitHub refused every try is said by the next run', () => {
    // The gate's issue is open with nginx's findings; this run reads Zitadel's too, and GitHub takes no comment.
    const open = writtenBefore();
    const was = open.body;
    expect(was).not.toContain(NEWS);
    const { judgement, summary } = judged(ALL);
    const down = hub([open], (args) => (args[1] === 'comment' ? 'refused' : undefined));
    const kept = keepReportIssues(IMAGES, summary, judgement, [], patient(down.gh, noWait()), WHERE);
    expect(kept[0]).toEqual({ name: 'release gate', error: `gh issue comment failed in 3 tries (the last: ${WHY})` });
    // No edit was sent. The body still lacks the finding, and that is what makes it news to the next run:
    // edited first, the body held it already, and no run after this one would have said it to anybody.
    expect(down.asked.map((a) => a[1])).toEqual(['list', 'comment', 'comment', 'comment']);
    expect(open.body).toBe(was);

    // The next run on main, GitHub well again: the comment, which notifies, and then the body.
    const later = { commit: COMMIT, run: `${RUN}0` };
    const well = hub([open]);
    expect(keepReportIssues(IMAGES, summary, judgement, [], patient(well.gh, noWait()), later)[0]).toEqual({ name: 'release gate', outcome: 'updated' });
    expect(well.asked.map((a) => a[1])).toEqual(['list', 'comment', 'edit']);
    expect(well.comments).toHaveLength(1);
    expect(well.comments[0]).toContain(NEWS);
    expect(well.comments[0]).not.toContain('`busybox`');
    expect(open.body).toContain(NEWS);

    // And the run after that has nothing new to say, and says nothing.
    const quiet = hub([open]);
    expect(keepReportIssues(IMAGES, summary, judgement, [], patient(quiet.gh, noWait()), later)[0]).toEqual({ name: 'release gate', outcome: 'unchanged' });
    expect(quiet.asked.map((a) => a[1])).toEqual(['list']);
  });

  it('says it twice when the comment arrived and the edit did not: the price of never losing one', () => {
    const open = writtenBefore();
    const was = open.body;
    const { judgement, summary } = judged(ALL);
    const down = hub([open], (args) => (args[1] === 'edit' ? 'refused' : undefined));
    const kept = keepReportIssues(IMAGES, summary, judgement, [], patient(down.gh, noWait()), WHERE);
    expect(kept[0]).toEqual({ name: 'release gate', error: `gh issue edit failed in 3 tries (the last: ${WHY})` });
    expect(down.asked.map((a) => a[1])).toEqual(['list', 'comment', 'edit', 'edit', 'edit']);
    expect(down.comments).toHaveLength(1);
    expect(open.body).toBe(was);

    // The next run finds the old body, so the same finding is news again: one comment more, and the body at last.
    const well = hub([open]);
    expect(keepReportIssues(IMAGES, summary, judgement, [], patient(well.gh, noWait()), WHERE)[0]).toEqual({ name: 'release gate', outcome: 'updated' });
    expect(well.comments).toEqual([down.comments[0]]);
    expect(open.body).toContain(NEWS);
  });

  it('starts no try once the calls have taken two minutes in all, and says of each issue after that why it was not kept', () => {
    // Four strays to close and the gate's issue, on a GitHub that takes every call to its limit and refuses every close.
    const strays: Issue[] = ['a', 'b', 'c', 'd'].map((name, i) => ({ number: 3 + i, title: `${ISSUE_PREFIX}gone-${name}`, body: 'old', state: 'open' }));
    const open: Issue = { number: 9, title: REFUSAL_ISSUE_TITLE, body: 'old', state: 'open' };
    const { judgement, summary } = judged(CLEAR);
    const github = hub([...strays, open], (args) => (args[1] === 'close' ? 'refused' : undefined));
    const slow = slowly(github);
    const kept = keepReportIssues(IMAGES, summary, judgement, [], patient(slow.gh, { pause: slow.pause, now: slow.now }), WHERE);
    const noTime = `this run's issue calls have used their ${ISSUE_SECONDS} seconds, so no more are asked`;
    // The gate's issue first: it is the one that says a release would be refused.
    expect(kept.filter((k) => 'error' in k)).toEqual([
      { name: 'release gate', error: `gh issue close failed in 3 tries (the last: ${WHY})` },
      // 87 seconds in: a first try, a second at 109, and at 129 the time is up.
      { name: 'gone-a', error: `gh issue close failed in 2 tries (the last: ${WHY}), and ${noTime}` },
      { name: 'gone-b', error: `gh issue close was not asked: ${noTime}` },
      { name: 'gone-c', error: `gh issue close was not asked: ${noTime}` },
      { name: 'gone-d', error: `gh issue close was not asked: ${noTime}` },
    ]);
    expect(github.count('close')).toBe(5);
    // The longest it can take: the limit, the longer pause, and one try, which for a create is two calls.
    expect(slow.seconds()).toBeLessThanOrEqual(ISSUE_SECONDS + Math.max(...RETRY_PAUSES) + 2 * GH_SECONDS);
  });

  it('holds a create to the same limit, though each later try of one is the look and the write', () => {
    // Four issues to open: the gate's, and one for each of three images past their end of life.
    const os = { Family: 'alpine', Name: '3.21.9', EOSL: true };
    const old = (target: string) => trivy(`${target} (alpine 3.21.9)`, 'os-pkgs', [['CVE-2026-38754', 'HIGH', 'busybox', '1.37.0-r32', '1.37.0-r33']], os);
    const { judgement, summary } = judged({ 'trivy-image-nginx.json': old('nginx'), 'trivy-image-zitadel.json': old('zitadel'), 'trivy-image-mailpit.json': old('mailpit') });
    expect(summary.read.map((r) => r.report.eosl)).toEqual([true, true, true]);
    expect(judgement.clear).toBe(false);
    // Every create is refused, and every call takes its whole limit.
    const github = hub([], (args) => (args[1] === 'create' ? 'refused' : undefined));
    const slow = slowly(github);
    const kept = keepReportIssues(IMAGES, summary, judgement, [], patient(slow.gh, { pause: slow.pause, now: slow.now }), WHERE);
    const noTime = `this run's issue calls have used their ${ISSUE_SECONDS} seconds, so no more are asked`;
    expect(kept).toEqual([
      // A create, then twice the look and the create: five calls and two pauses, 127 seconds with the list before them.
      { name: 'release gate', error: `gh issue create failed in 3 tries (the last: ${WHY})` },
      { name: 'nginx', error: `gh issue create was not asked: ${noTime}` },
      { name: 'zitadel', error: `gh issue create was not asked: ${noTime}` },
      { name: 'mailpit', error: `gh issue create was not asked: ${noTime}` },
    ]);
    expect([github.count('create'), github.count('list')]).toEqual([3, 3]);
    expect(slow.seconds()).toBe(127);
    expect(slow.seconds()).toBeLessThanOrEqual(ISSUE_SECONDS + Math.max(...RETRY_PAUSES) + 2 * GH_SECONDS);
  });

  it('leaves the report job a minute of its own, whatever GitHub does', () => {
    const job = (parseYaml(read('.github/workflows/security-scan.yml')) as { jobs: Record<string, { 'timeout-minutes': number }> }).jobs['image-scan-report']!;
    // The limit, the longer pause, and the one try that may start just inside it: for a create, the look and the write.
    const longest = ISSUE_SECONDS + Math.max(...RETRY_PAUSES) + 2 * GH_SECONDS;
    expect(longest).toBeLessThanOrEqual((job['timeout-minutes'] - 1) * 60);
    expect([ISSUE_SECONDS, GH_SECONDS]).toEqual([120, 20]);
    // GH_SECONDS is a limit only where the real `gh` is run with it, and no case waits twenty seconds to see that. So
    // the one line that runs it is read from the source, because the arithmetic stands on it, as
    // `an-image-nobody-scanned` reads git's limit. Without it a `gh` that never answers holds the job to its five
    // minutes, where it ends cancelled.
    const script = read('scripts/image-scan.mjs');
    const options = /^const realGh = \(args\) => execFileSync\('gh', args, (\{.*\})\);$/m.exec(script)?.[1];
    expect(options, 'what the real gh is run with').toBe("{ encoding: 'utf8', timeout: GH_SECONDS * 1000 }");
    // And that is the `gh` the command runs when it is handed none, which is how the report job runs it.
    const handedNone = /^export async function main\(argv, env, \{ gh = (\w+), /m.exec(script)?.[1];
    expect(handedNone, 'the gh the command runs when it is handed none').toBe('realGh');
  });
});

describe('the report command, with a GitHub that refuses', () => {
  /** Runs `report` in this process over these reports, as a run on main, with this `gh` and no real pause. */
  async function report(files: Record<string, string>, gh: (args: string[]) => string) {
    const dir = mkdtempSync(join(tmpdir(), 'image-scan-unkept-'));
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    try {
      for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
      const accepted = join(dir, 'accepted.json');
      const summary = join(dir, 'summary.md');
      const gate = join(dir, 'image-gate.json');
      writeFileSync(accepted, JSON.stringify({ about: 'a list for this test', accepted: [] }));
      writeFileSync(summary, '');
      const { pauses, pause } = noWait();
      const status = await main(
        ['report', dir, '--issue', '--gate', gate, '--accepted', accepted],
        {
          IMAGES: JSON.stringify(IMAGES),
          GITHUB_REF: ISSUES_REF,
          GITHUB_SHA: COMMIT,
          GITHUB_RUN_ID: '50293815686',
          GITHUB_SERVER_URL: 'https://github.com',
          GITHUB_REPOSITORY: 'example/example',
          GITHUB_STEP_SUMMARY: summary,
        },
        { gh, pause },
      );
      return {
        status,
        stdout: log.mock.calls.map((call) => String(call[0])).join('\n'),
        summary: readFileSync(summary, 'utf8'),
        gate: existsSync(gate) ? readFileSync(gate, 'utf8') : null,
        pauses,
      };
    } finally {
      log.mockRestore();
      rmSync(dir, { recursive: true, force: true });
    }
  }

  it('exits 0 with every report read though GitHub answered no call, writes what the preflight reads, and says no issue was kept', async () => {
    const down = hub([{ number: 7, title: REFUSAL_ISSUE_TITLE, body: 'old', state: 'open' }], () => 'refused');
    const run = await report(CLEAR, down.gh);
    expect(run.status, run.stdout).toBe(0);
    expect(run.stdout).toContain('**Nothing blocks a release from this commit**');
    // What the preflight reads is there, and says every image was read.
    const doc = readGateDocument(run.gate);
    expect(doc.commit).toBe(COMMIT);
    expect(doc.images.map((i) => i.report)).toEqual([true, true, true]);
    // Said where a green run is read: an annotation, and the job summary.
    const why = `not kept. gh issue list failed in 3 tries (the last: ${WHY})`;
    expect(run.stdout.split('\n')).toContain(
      `::warning::issue, every issue: ${why}. An issue that was not kept fails nothing, only a report that is missing does; the next run on main keeps it.`,
    );
    expect(run.summary).toContain('### Issues this run could not keep');
    expect(run.summary).toContain(`- \`every issue\`: ${why}`);
    // And each try that failed is in the log.
    expect(run.stdout).toContain(`issue: gh issue list failed (try 1 of 3: ${WHY}); asking again in 2 seconds`);
    expect(run.pauses).toEqual(RETRY_PAUSES.map((s) => s * 1000));
  });

  it("closes the gate's issue on the second try, exits 0 and warns of nothing", async () => {
    const open: Issue = { number: 7, title: REFUSAL_ISSUE_TITLE, body: 'old', state: 'open' };
    const github = hub([open], (args, nth) => (args[1] === 'close' && nth === 1 ? 'refused' : undefined));
    const run = await report(CLEAR, github.gh);
    expect(run.status, run.stdout).toBe(0);
    expect(open.state).toBe('closed');
    expect(run.stdout).toContain('issue, release gate: closed');
    expect(run.stdout).toContain(`issue: gh issue close failed (try 1 of 3: ${WHY}); asking again in 2 seconds`);
    expect(run.stdout).not.toContain('::warning::issue');
    expect(run.summary).not.toContain('could not keep');
  });

  it('keeps its word of a comment too: a new refusal GitHub took no comment for is said by the next run', async () => {
    const open = writtenBefore();
    const down = hub([open], (args) => (args[1] === 'comment' ? 'refused' : undefined));
    const first = await report(ALL, down.gh);
    expect(first.status, first.stdout).toBe(0);
    expect(first.stdout.split('\n')).toContain(
      `::warning::issue, release gate: not kept. gh issue comment failed in 3 tries (the last: ${WHY}). An issue that was not kept fails nothing, only a report that is missing does; the next run on main keeps it.`,
    );
    expect(down.comments).toEqual([]);

    const well = hub([open]);
    const second = await report(ALL, well.gh);
    expect(second.status, second.stdout).toBe(0);
    expect(second.stdout).toContain('issue, release gate: updated');
    expect(second.stdout).not.toContain('::warning::issue');
    // Somebody is told of the finding after all, once.
    expect(well.comments).toHaveLength(1);
    expect(well.comments[0]).toContain(NEWS);
    expect(open.body).toContain(NEWS);
  });

  it('exits 0 though what `gh` answered is no list of issues: whatever goes wrong while an issue is kept is said, never thrown', async () => {
    const run = await report(CLEAR, (args) => (args[1] === 'list' ? '{"message":"Bad credentials"}' : ''));
    expect(run.status, run.stdout).toBe(0);
    expect(run.stdout).toMatch(/^::warning::issue, every issue: not kept\. gh issue list answered something that is no list of issues\. /m);
    expect(run.summary).toContain('- `every issue`: not kept. gh issue list answered something that is no list of issues');
    expect(readGateDocument(run.gate).images.map((i) => i.report)).toEqual([true, true, true]);
  });

  it('still exits 1 for a report that is missing, whether GitHub answers or not', async () => {
    const rest = Object.fromEntries(Object.entries(CLEAR).filter(([name]) => name !== 'trivy-image-zitadel.json'));
    for (const github of [hub([]), hub([], () => 'refused')]) {
      const run = await report(rest, github.gh);
      expect(run.status).toBe(1);
      expect(run.stdout).toMatch(/^::error::zitadel: no report was written/m);
    }
  });
});

// --------------------------------------------------- the words around it ---

describe('the workflow and the release guide say so', () => {
  it("names the issue in the report step's name and comment", () => {
    const workflow = read('.github/workflows/security-scan.yml');
    expect(workflow).toContain('- name: Every image has a report, one issue per image past its end of life, and one while a release would be refused');
    expect(workflow).toContain('A RELEASE THAT WOULD BE REFUSED');
    expect(workflow).toContain('AN ISSUE THAT COULD NOT BE KEPT');
  });

  it('says in docs/release.md where the refusal shows between releases', () => {
    expect(read('docs/release.md')).toContain(REFUSAL_ISSUE_TITLE);
  });
});
