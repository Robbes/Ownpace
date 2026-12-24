// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A ZIP NO WINDOWS HAD STARTED: every release tag attached a Windows zip that no Windows machine had run, because the only Windows check was a person's, by hand, and it was owed (workplan 0119, Status 2026-11-02).
 *
 * `.github/workflows/windows-payload.yml` staged the appliance on Linux and,
 * on a tag, zipped it and attached it to the release from the same job. What
 * proved the zip ran on Windows was `docs/windows-appliance-runbook.md`, done
 * by the owner on a Windows 11 laptop, last on 2026-08-13. Node 24.19, 24.22
 * and 26.13 each reached the zip after that, and each time the check was
 * written down as owed (0119's Status, 2026-10-21 and 2026-11-01; 0146's
 * alpha.4 gates). On 2026-11-02 the owner said: "I wont do windows...". So
 * nothing would ever have run a zip before a customer did.
 *
 * Since that day a `smoke` job runs Phases 1 and 2 of the runbook on a
 * GitHub-hosted Windows runner, against the upload `build` made, and the
 * attach is a `release` job that needs it. This holds that arrangement:
 *
 * - One job of the workflow runs on Windows, on a pinned image label
 *   (`windows-<year>`, never `windows-latest`, so the Windows major version
 *   changes only by a reviewed edit; GitHub still updates the image itself
 *   about weekly), after `build`, bounded by `timeout-minutes`, and with no
 *   `continue-on-error` on it or its steps.
 * - It downloads the artefact `build` uploaded, by the name `build` gave it,
 *   rather than rebuilding the commit: the zip a tag attaches is that upload,
 *   so the check has to be of that upload.
 * - Its PowerShell is strict (`$ErrorActionPreference = 'Stop'`) and its
 *   `shell: pwsh` is on each step, where the bash guards look for it
 *   (`a-workflow-step-bash-cannot-parse`). It stops only what it started:
 *   no `taskkill`, `Stop-Process` or `Get-Process`. Every wait is bounded:
 *   each `WaitForExit` and `WaitAll` names a timeout, each `Invoke-WebRequest`
 *   a `-TimeoutSec`, and each polling loop a deadline.
 * - It checks what the runbook's Phases 1 and 2 check, each by the words the
 *   payload prints (`scripts/package-appliance.mjs`'s `start.mjs`, the
 *   migration runner): the payload at the top of the download, the build
 *   stamp, `.\node.exe --version`, `SHA256SUMS.txt` by `Get-FileHash`, the
 *   first line, a first start that migrates and a second that does not, `/ui`
 *   and `/status`, what ends the service run on the database they left
 *   (`forget-me.mjs`, 0085 T9), and the two data directories outside the
 *   payload.
 * - It keeps the appliance's logs as an artefact when it fails, and each of
 *   its PowerShell steps has a time limit of its own, below the job's: a
 *   step that runs out of time fails, and the upload's `failure()` holds,
 *   while a job that runs out is cancelled, and the upload is skipped.
 * - A run that does not start the payload on Windows (win-arm64) says so in
 *   `build`'s summary, beside the download.
 * - Every job of the workflow that publishes needs `smoke`, with no status
 *   function in its `if:` that would let it run after `smoke` failed, and
 *   zips the same upload by the same name.
 * - After Phase 2, the upgrade in place (workplan 0181 T5, the owner's D6 (a)
 *   of 2026-12-01), judged by `upgradeFlaws`:
 *   - the previous release found through every page of the releases API,
 *     with the job's own token. No other step, the job, or the workflow
 *     hands a token out, by any name, in `env` or `with`. Neither the job nor
 *     the workflow grants a write.
 *   - in this order: the token out of the step's environment; this build
 *     passed over; the zip held to the digest GitHub lists for the release's
 *     asset; the zip unpacked; its payload held to its own SHA256SUMS.txt; and
 *     only then its node.exe run.
 *   - items written by that release's own node.exe and PGlite, run from its
 *     directory, and digested by every column they are written with.
 *   - this payload started on the same data root. Its read is compared with
 *     the one before, each engine is held to its directory's `PG_VERSION`,
 *     and this build's own per-type counts on /status to the previous
 *     release's.
 *   - which path ran, read from `PG_VERSION` and said in the summary. Where
 *     the start carried the database over, the way back through the kept
 *     directory as the move names it.
 * - `build`, `smoke` and `release` together inside the wait release.yml's
 *   publish-payload gives the run, read from release.yml, four minutes to
 *   spare.
 *
 * Everything is read as it runs: whole-line comments (`#`, and `//` in the
 * JavaScript a step carries) and `<# … #>` blocks are left out, so a check
 * commented out reads as gone. Until #2296's review the upgrade was held by
 * strings searched for in the raw text, and five changes went through green:
 * the digest comparison deleted, the items' comparison commented out, the
 * check that passes over this build commented out, a step given
 * `secrets.GITHUB_TOKEN`, and `smoke` given `contents: write`. Each of them,
 * and the ones the review's fixes brought, is now made to a copy of the real
 * workflow below and must add a flaw.
 *
 * The rule a job is judged by is run on small jobs first, so a rule that went
 * blind fails here rather than passing everything.
 *
 * ## What this does not prove
 *
 * That the job passes: that is the run's, on GitHub. It reads the workflow's
 * text; whether PowerShell parses it, or Windows Server 2025 behaves as the
 * runbook's Windows 11 did, only a run shows. Nor does it cover what the job
 * says it leaves to a person: the refusal under `C:\Program Files\`, a clean
 * Ctrl+C, Task Scheduler, the operator scripts, SmartScreen, and win-arm64.
 * Nor an upgrade over a real ledger: the runner has no sources, so the rows
 * the previous release keeps there are its own mapping's and the items the
 * phase writes beside them.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const WORKFLOW = join(ROOT, '.github', 'workflows', 'windows-payload.yml');
/** release.yml: its publish-payload job dispatches this workflow on a tag and waits for the run. */
const RELEASE_WORKFLOW = join(ROOT, '.github', 'workflows', 'release.yml');

type Step = {
  id?: string;
  name?: string;
  uses?: string;
  run?: string;
  shell?: string;
  if?: unknown;
  'timeout-minutes'?: unknown;
  env?: Record<string, unknown>;
  with?: Record<string, unknown>;
  'continue-on-error'?: unknown;
};
type Job = {
  name?: string;
  needs?: string | string[];
  if?: unknown;
  'runs-on'?: unknown;
  'timeout-minutes'?: unknown;
  'continue-on-error'?: unknown;
  permissions?: unknown;
  env?: Record<string, unknown>;
  outputs?: Record<string, string>;
  steps?: Step[];
};
type Workflow = { jobs?: Record<string, Job>; env?: Record<string, unknown>; permissions?: unknown };

const workflow = (): Workflow => parseYaml(readFileSync(WORKFLOW, 'utf8')) as Workflow;
const needsOf = (job: Job): string[] => (job.needs === undefined ? [] : Array.isArray(job.needs) ? job.needs : [job.needs]);
const action = (step: Step): string => (typeof step.uses === 'string' ? step.uses.split('@')[0]! : '');

/** Whether a step publishes to a release: an action that does, or a `gh release` that writes. */
function publishes(step: Step): boolean {
  if (/release|publish/i.test(action(step).split('/')[1] ?? '')) return true;
  return typeof step.run === 'string' && /\bgh\s+release\s+(?:create|upload|edit)\b/.test(step.run);
}

/** A status function in an `if:`, which replaces the implicit success() that skips a job after a failed need. */
const STATUS_FUNCTION = /\b(?:always|failure|cancelled)\s*\(\s*\)/;

/** Why a publishing job could attach a zip the Windows job did not pass, or null when it could not. */
function attachFlaw(id: string, job: Job, smokeId: string): string | null {
  if (!(job.steps ?? []).some(publishes)) return null;
  if (!needsOf(job).includes(smokeId)) return `${id} publishes and does not need ${smokeId}`;
  if (job.if !== undefined && STATUS_FUNCTION.test(String(job.if))) {
    return `${id} publishes with \`if: ${String(job.if)}\`, which runs it whatever ${smokeId} did`;
  }
  return null;
}

/** The Windows job, by the image it runs on. */
function windowsJobs(doc: Workflow): Array<[string, Job]> {
  return Object.entries(doc.jobs ?? {}).filter(([, job]) => /^windows-/.test(String(job['runs-on'] ?? '')));
}

/**
 * A step's script as it runs: whole-line comments left out (`#` in its
 * PowerShell, `//` in the JavaScript it carries) and `<# … #>` blocks. A check
 * commented out is a check gone, and must read as gone.
 */
function codeOf(run: unknown): string {
  if (typeof run !== 'string') return '';
  return run
    .replace(/<#[\s\S]*?#>/g, '')
    .split('\n')
    .filter((line) => !/^\s*(?:#|\/\/)/.test(line))
    .join('\n');
}

/** A token, the job's own or any secret, in a block that hands values to steps. */
const handsAToken = (block: unknown): boolean => /\bgithub\.token\b|\bsecrets\./.test(JSON.stringify(block ?? {}));

/** Whether a `permissions:` value grants a write: `write-all`, or any scope at `write`. */
function grantsWrite(permissions: unknown): boolean {
  if (typeof permissions === 'string') return permissions.includes('write');
  if (permissions !== null && typeof permissions === 'object') return Object.values(permissions).some((v) => v === 'write');
  return false;
}

/** Where a mark first is in a script, or -1. */
const at = (code: string, mark: string | RegExp): number => (typeof mark === 'string' ? code.indexOf(mark) : code.search(mark));

/**
 * What the step that finds the previous release must do, in this order: the
 * token out of its environment before anything runs, every page of the list
 * read, this build passed over, the zip held to the digest the release lists
 * before it is unpacked, the payload's own sums checked, and only then
 * anything from the zip run.
 */
const FINDS_IN_ORDER: ReadonlyArray<readonly [string, string | RegExp]> = [
  ['take the token out of its environment first', /^\s*Remove-Item Env:GH_TOKEN\b/m],
  ['read every page of the list of releases', /\.RelationLink\b/],
  ['pass over this build itself', /-and \(Get-TagCommit \$c\.Tag\) -ceq \$env:GITHUB_SHA\) \{[^\n]*\bcontinue\b/],
  ['hold the zip to the digest the release lists', /^\s*if \(\$sum -cne \$published\.Groups\[1\]\.Value\) \{ throw /m],
  ['unpack the zip only after that', /^\s*Expand-Archive /m],
  ["check the payload's own SHA256SUMS.txt before anything from it runs", /^\s*if \(\$problems\.Count -gt 0\) \{/m],
  ['run its node.exe only after that', "(Join-Path $payload 'node.exe') --version"],
];

/** What the upgrade step must do, each by the line that does it. */
const UPGRADE_DOES: ReadonlyArray<readonly [string, string | RegExp]> = [
  ["run a script with a payload's own node.exe", "@('--input-type=module', '-e', $Code)"],
  ["run it from that payload's directory, so with its own PGlite", /^\s*\$info\.WorkingDirectory = \$Side\.Dir$/m],
  ['write items through that engine', 'INSERT INTO item'],
  ['digest every column it writes', /string_agg\(concat_ws\([^\n]*content_hash[^\n]*size_bytes[^\n]*source_ref[^\n]*last_error/],
  ['start this build on the same data root', /^\s*\$upgraded = Start-Appliance \$current /m],
  ["compare this build's read with the previous release's", /^\s*Assert-SameItems \$after \$before\b/m],
  ["hold the previous release's engine to the directory's PG_VERSION", /^\s*Assert-Engine \$before \$versionBefore\b/m],
  ["hold this build's engine to the directory's PG_VERSION", /^\s*Assert-Engine \$after \$versionAfter\b/m],
  ["compare what this build's own ledger code reports per data type", /^\s*if \(\(Get-DomainCounts \$upgraded\.Status\) -cne /m],
  ['read which path ran from the disk', /^\s*\$versionAfter = Get-PgVersion \$pglite\b/m],
  ['look for the kept directory by the name the move gives it', "'pglite.postgresql-'"],
  ['say which path ran', 'Which path ran'],
  ['rename the kept directory back, on the way back', /^\s*Rename-Soon \$keptDir\.FullName 'pglite'/m],
  ["compare the way back's read", /^\s*Assert-SameItems \$readBack \$before\b/m],
  ["hold the way back's engine to the directory's PG_VERSION", /^\s*Assert-Engine \$readBack /m],
];

/** The step that lists the releases and the step that upgrades from one, by what their code does. */
function upgradeSteps(steps: Step[]): { find: Step | undefined; upgrade: Step | undefined } {
  return {
    find: steps.find((s) => codeOf(s.run).includes('/releases?per_page=')),
    upgrade: steps.find((s) => codeOf(s.run).includes("'UPGRADE-READ '")),
  };
}

/** Why the upgrade in place (workplan 0181 T5) would not hold as the workflow reads; none when it holds. */
function upgradeFlaws(doc: Workflow): string[] {
  const [, smoke] = windowsJobs(doc)[0] ?? ['', {} as Job];
  const steps = smoke.steps ?? [];
  const { find, upgrade } = upgradeSteps(steps);
  if (find === undefined || upgrade === undefined) return ['no step finds the previous release, or none upgrades from it'];
  const flaws: string[] = [];
  const index = (s: Step | undefined): number => (s === undefined ? -1 : steps.indexOf(s));
  const phases = index(steps.find((s) => codeOf(s.run).includes("'phase2-outside'")));
  const keep = index(steps.find((s) => action(s) === 'actions/upload-artifact'));
  if (!(phases >= 0 && phases < index(find) && index(find) < index(upgrade) && index(upgrade) < keep)) {
    flaws.push('the upgrade does not run after Phases 1 and 2, with the release found before it and the logs kept after both');
  }
  // The job's own read-only token, on the step that lists the releases and nowhere else.
  if (find.env?.GH_TOKEN !== '${{ github.token }}') flaws.push("the step that lists the releases is not given the job's own token");
  if (handsAToken(doc.env)) flaws.push('the workflow hands a token to every job');
  if (handsAToken(smoke.env)) flaws.push('smoke hands a token to every step');
  for (const s of steps) {
    if (s !== find && (handsAToken(s.env) || handsAToken(s.with))) flaws.push(`${s.name ?? s.uses ?? 'a step'} holds a token`);
  }
  if (grantsWrite(smoke.permissions) || (smoke.permissions === undefined && grantsWrite(doc.permissions))) {
    flaws.push('smoke may write to the repository');
  }
  // The release: found, held to its digest, its sums checked, in that order, before anything from it runs.
  const finds = codeOf(find.run);
  let last = -1;
  for (const [what, mark] of FINDS_IN_ORDER) {
    const i = at(finds, mark);
    if (i < 0) flaws.push(`the step that finds the release does not ${what}`);
    else if (i < last) flaws.push(`the step that finds the release does not ${what}: it comes too early`);
    else last = i;
  }
  const removed = at(finds, /^\s*Remove-Item Env:GH_TOKEN\b/m);
  if (removed >= 0 && finds.slice(removed).includes('$env:GH_TOKEN')) {
    flaws.push('the step that finds the release reads GH_TOKEN after taking it out of its environment');
  }
  // What it found reaches the upgrade by its outputs, never pasted into a script.
  if (find.id !== 'previous' || upgrade.env?.PREVIOUS_TAG !== '${{ steps.previous.outputs.tag }}') {
    flaws.push('the release found does not reach the upgrade through its outputs');
  }
  if ((upgrade.run ?? '').includes('${{')) flaws.push('the upgrade pastes an expression into its script');
  const upgrades = codeOf(upgrade.run);
  for (const [what, mark] of UPGRADE_DOES) if (at(upgrades, mark) < 0) flaws.push(`the upgrade does not ${what}`);
  return flaws;
}

describe('the rule a publishing job is judged by', () => {
  const attach: Step = { uses: 'softprops/action-gh-release@0000000000000000000000000000000000000000' };

  it('knows a step that publishes', () => {
    expect(publishes(attach)).toBe(true);
    expect(publishes({ run: 'gh release upload "$GITHUB_REF_NAME" dist/x.zip' })).toBe(true);
    expect(publishes({ uses: 'actions/upload-artifact@0000000000000000000000000000000000000000' })).toBe(false);
    expect(publishes({ uses: 'actions/download-artifact@0000000000000000000000000000000000000000' })).toBe(false);
    expect(publishes({ run: 'zip -qr x.zip x' })).toBe(false);
  });

  it('refuses a publisher that does not need the Windows job, or runs whatever it did', () => {
    expect(attachFlaw('release', { needs: ['build', 'smoke'], steps: [attach] }, 'smoke')).toBeNull();
    expect(attachFlaw('release', { needs: 'smoke', if: "startsWith(github.ref, 'refs/tags/')", steps: [attach] }, 'smoke')).toBeNull();
    expect(attachFlaw('build', { steps: [{ run: 'zip -qr x.zip x' }] }, 'smoke')).toBeNull();
    expect(attachFlaw('release', { needs: ['build'], steps: [attach] }, 'smoke')).toContain('does not need smoke');
    expect(attachFlaw('build', { steps: [attach] }, 'smoke')).toContain('does not need smoke');
    expect(attachFlaw('release', { needs: ['smoke'], if: "always() && startsWith(github.ref, 'refs/tags/')", steps: [attach] }, 'smoke')).toContain(
      'whatever smoke did',
    );
    expect(attachFlaw('release', { needs: ['smoke'], if: '${{ !cancelled() }}', steps: [attach] }, 'smoke')).toContain('whatever smoke did');
  });
});

/**
 * Each change below, made to a copy of the real workflow, must add a flaw:
 * the five of #2296's review, which a guard that read the raw `run:` text
 * let through, and the ones the review's fixes brought.
 */
describe('the rule the upgrade in place is judged by (0181 T5)', () => {
  const real = workflow();
  const before = upgradeFlaws(real);
  /** The flaws a change to a copy of the real workflow adds. */
  function added(change: (doc: Workflow, smoke: Job, find: Step, upgrade: Step) => void): string[] {
    const doc = structuredClone(real);
    const [, smoke] = windowsJobs(doc)[0]!;
    const { find, upgrade } = upgradeSteps(smoke.steps ?? []);
    change(doc, smoke, find!, upgrade!);
    return upgradeFlaws(doc).filter((flaw) => !before.includes(flaw));
  }
  /** A step's script, line by line: a line kept, changed, or dropped (null). */
  const edit = (step: Step, line: (text: string) => string | null): void => {
    step.run = step.run!.split('\n').flatMap((text) => {
      const kept = line(text);
      return kept === null ? [] : [kept];
    }).join('\n');
  };
  const commentOut = (needle: string) => (text: string) => (text.includes(needle) ? `# ${text}` : text);
  /** The first line holding `needle`, moved to just before the first line holding `before`. */
  const moveBefore = (step: Step, needle: string, beforeNeedle: string): void => {
    const lines = step.run!.split('\n');
    const from = lines.findIndex((l) => l.includes(needle));
    const [moved] = lines.splice(from, 1);
    lines.splice(lines.findIndex((l) => l.includes(beforeNeedle)), 0, moved!);
    step.run = lines.join('\n');
  };

  it('fails when the zip is no longer held to its digest', () => {
    expect(added((_d, _s, find) => edit(find, (t) => (t.includes('$sum -cne $published') ? null : t)))).toEqual([
      'the step that finds the release does not hold the zip to the digest the release lists',
    ]);
  });

  it('fails when the items this build read are not compared with the ones written', () => {
    expect(added((_d, _s, _f, upgrade) => edit(upgrade, commentOut('Assert-SameItems $after $before')))).toEqual([
      "the upgrade does not compare this build's read with the previous release's",
    ]);
  });

  it('fails when this build would not be passed over as its own previous release', () => {
    expect(added((_d, _s, find) => edit(find, commentOut('-ceq $env:GITHUB_SHA')))).toEqual([
      'the step that finds the release does not pass over this build itself',
    ]);
  });

  it('fails when another step holds a token, by any name, in env or with, or the job or workflow hands one out', () => {
    expect(added((_d, _s, _f, upgrade) => (upgrade.env = { ...upgrade.env, GH_TOKEN: '${{ secrets.GITHUB_TOKEN }}' }))).toEqual([
      `${'Upgrade, 2 of 2: rows the previous release wrote, this build started on them'} holds a token`,
    ]);
    expect(added((_d, smoke) => (smoke.env = { ...smoke.env, GH_TOKEN: '${{ github.token }}' }))).toEqual(['smoke hands a token to every step']);
    expect(added((doc) => (doc.env = { GH_TOKEN: '${{ github.token }}' }))).toEqual(['the workflow hands a token to every job']);
    expect(
      added((_d, smoke) => {
        const download = (smoke.steps ?? []).find((s) => action(s) === 'actions/download-artifact')!;
        download.with = { ...download.with, 'github-token': '${{ github.token }}' };
      }),
    ).toEqual(['Download the payload build uploaded holds a token']);
  });

  it('fails when smoke may write, by its own permissions or by the workflow’s', () => {
    expect(added((_d, smoke) => (smoke.permissions = { contents: 'write' }))).toEqual(['smoke may write to the repository']);
    expect(added((doc) => (doc.permissions = 'write-all'))).toEqual(['smoke may write to the repository']);
    expect(added((doc, smoke) => ((doc.permissions = { contents: 'write' }), (smoke.permissions = { contents: 'read' })))).toEqual([]);
  });

  it('fails when anything from the zip comes before its checks, or the token stays in the environment', () => {
    expect(added((_d, _s, find) => moveBefore(find, 'Expand-Archive ', '$sum -cne $published'))).toEqual([
      'the step that finds the release does not unpack the zip only after that: it comes too early',
    ]);
    expect(added((_d, _s, find) => moveBefore(find, "(Join-Path $payload 'node.exe') --version", '$sumsPath = '))).toEqual([
      "the step that finds the release does not run its node.exe only after that: it comes too early",
    ]);
    expect(added((_d, _s, find) => edit(find, commentOut('Remove-Item Env:GH_TOKEN')))).toEqual([
      'the step that finds the release does not take the token out of its environment first',
    ]);
    expect(added((_d, _s, find) => edit(find, (t) => (t.includes('Expand-Archive ') ? `$null = $env:GH_TOKEN\n${t}` : t)))).toEqual([
      'the step that finds the release reads GH_TOKEN after taking it out of its environment',
    ]);
  });

  it("fails when an engine is not held to the directory's PG_VERSION, or a column is left out of the digest", () => {
    expect(added((_d, _s, _f, upgrade) => edit(upgrade, commentOut('Assert-Engine $after $versionAfter')))).toEqual([
      "the upgrade does not hold this build's engine to the directory's PG_VERSION",
    ]);
    expect(added((_d, _s, _f, upgrade) => edit(upgrade, (t) => t.replace("coalesce(last_error, '')", "''")))).toEqual([
      'the upgrade does not digest every column it writes',
    ]);
  });
});

describe('windows-payload.yml runs the payload on Windows before a tag attaches it', () => {
  const doc = workflow();
  const jobs = doc.jobs ?? {};
  const windows = windowsJobs(doc);
  const [smokeId, smoke] = windows[0] ?? ['', {} as Job];
  const steps = smoke.steps ?? [];
  const scripts = steps.filter((s) => typeof s.run === 'string');
  /** The PowerShell as it runs: comments, which may name what it must not do, left out. */
  const code = scripts.map((s) => codeOf(s.run)).join('\n');

  it('has one Windows job, on a pinned image, after build, bounded, and allowed to fail nothing', () => {
    expect(windows.map(([id]) => id)).toEqual(['smoke']);
    expect(String(smoke['runs-on']), 'a pinned label: windows-latest moves under the check').toMatch(/^windows-\d{4}$/);
    expect(needsOf(smoke)).toContain('build');
    expect(String(smoke.if)).toContain("'win-x64'");
    // How long, against the wait release.yml gives the whole run: its own test below.
    expect(typeof smoke['timeout-minutes']).toBe('number');
    expect(smoke['continue-on-error']).toBeUndefined();
    expect(steps.filter((s) => s['continue-on-error'] !== undefined).map((s) => s.name)).toEqual([]);
  });

  it('runs the very upload build made, by the name build gave it', () => {
    const build = jobs.build!;
    const upload = (build.steps ?? []).find((s) => action(s) === 'actions/upload-artifact');
    expect(upload?.with?.name).toBe('${{ steps.pack.outputs.name }}-${{ github.sha }}');
    expect(build.outputs?.artifact).toBe(upload?.with?.name);
    const download = steps.find((s) => action(s) === 'actions/download-artifact');
    expect(download?.with?.name).toBe('${{ needs.build.outputs.artifact }}');
    expect(steps.some((s) => action(s) === 'actions/checkout'), 'nothing checked out: the payload leans on nothing else').toBe(false);
  });

  it('is strict PowerShell, says so on each step, and stops only what it started', () => {
    expect(scripts.length).toBeGreaterThanOrEqual(2);
    for (const s of scripts) {
      expect(s.shell, s.name).toBe('pwsh');
      expect(s.run, s.name).toContain("$ErrorActionPreference = 'Stop'");
      expect(s.run, s.name).toContain('Set-StrictMode -Version Latest');
    }
    expect(code).not.toMatch(/\btaskkill\b|\bStop-Process\b|\bGet-Process\b/i);
  });

  it('bounds every wait', () => {
    expect(code).toMatch(/\.WaitForExit\(\d+\)/);
    expect(code).not.toMatch(/\.WaitForExit\(\s*\)/);
    expect(code).not.toMatch(/::WaitAll\((?![^\n]*,\s*\d+\))/);
    const requests = code.split('\n').filter((l) => /\bInvoke-WebRequest\b/.test(l));
    expect(requests.length).toBeGreaterThan(0);
    for (const line of requests) expect(line).toMatch(/-TimeoutSec\s+\d+/);
    const loops = code.match(/\bwhile\s*\(/g) ?? [];
    const deadlines = code.match(/-gt\s+\$deadline\b/g) ?? [];
    expect(loops.length, 'each polling loop has a deadline').toBe(deadlines.length);
  });

  it("checks what the runbook's Phases 1 and 2 check, by the words the payload prints", () => {
    const packager = readFileSync(join(ROOT, 'scripts', 'package-appliance.mjs'), 'utf8');
    const migrate = readFileSync(join(ROOT, 'packages', 'ledger', 'src', 'migrate.ts'), 'utf8');
    const forgetMe = readFileSync(join(ROOT, 'apps', 'selfhost', 'src', 'forget-me.ts'), 'utf8');
    // The words, where the payload prints them, so a reworded line fails here first.
    expect(packager).toContain('const BUILD = __BUILD_IDENTITY__;');
    expect(packager).toContain('console.log(\\`[appliance] build \\${BUILD.version} (\\${BUILD.commit})\\`);');
    expect(packager).toContain('console.log(\\`[appliance] listening on http://\\${process.env.HOST ?? \'127.0.0.1\'}:\\${handle.port}\\`);');
    expect(packager).toContain('The appliance cannot write its \\${label} directory:');
    expect(migrate).toMatch(/schema up to date at/);
    expect(migrate).toMatch(/applied \$\{[^}]+\} migration\(s\); now at/);
    for (const said of ['The database holds no organisation', 'Only you can remove these', 'WITHOUT THE DATA.']) {
      expect(forgetMe, said).toContain(said);
    }
    for (const check of [
      "'start.mjs', 'appliance.mjs', 'node.exe', 'forget-me.mjs'", // the payload at the top: no zip in a zip
      "'^const BUILD = (\\{[^}]*\\});$'", // the build stamp
      '--version', // .\node.exe, the version the build pinned
      'EXPECT_NODE',
      'Get-FileHash -LiteralPath', // SHA256SUMS.txt, with no sha256sum on Windows
      'SHA256SUMS.txt',
      '"[appliance] build $env:EXPECT_VERSION ($commit)"', // the first line
      '"[appliance] listening on $($Run.Base)"',
      "migration(s); now at $last",
      '"[migrate] schema up to date at $last"', // the second start migrates nothing
      "Start-Appliance 'phase1-forget-me' 18085 @{} 'forget-me.mjs'", // what ends the service, with nothing set
      "'[pglite] ready (', 'The database holds no organisation', 'Only you can remove these', 'WITHOUT THE DATA.'",
      'if ($code -ne 2) { throw', // and its own exit code, never "Done"
      "'/ui'",
      "'/status'",
      'The appliance cannot write its database directory:',
      'SELFHOST_PGLITE_DIR = $pgliteDir; CONFIG_DIR = $configDir', // Phase 2: data outside the payload
    ]) {
      expect(code, check).toContain(check);
    }
  });

  it('upgrades the previous release in place, with items its own engine wrote, and says which path ran (0181 T5)', () => {
    // Read as it runs, comments left out: each check by the line that makes it, and in its order.
    expect(upgradeFlaws(doc)).toEqual([]);
    // The zip by its name, an asset the release finished uploading, and the payload's stamp held to its tag.
    const { find } = upgradeSteps(steps);
    for (const check of ['ownpace-appliance-win-x64-$($c.Tag).zip', "$_.state -ceq 'uploaded'", '$stamp.commit -cne $tagCommit.Substring(0, 12)']) {
      expect(codeOf(find?.run), check).toContain(check);
    }
  });

  it('fits build, smoke and release inside the wait release.yml gives the whole run', () => {
    const release = parseYaml(readFileSync(RELEASE_WORKFLOW, 'utf8')) as Workflow;
    const publish = release.jobs?.['publish-payload'];
    // The job that dispatches this workflow on a tag and waits for the run.
    expect((publish?.steps ?? []).some((s) => typeof s.run === 'string' && s.run.includes('--workflow windows-payload.yml'))).toBe(true);
    const wait = publish?.['timeout-minutes'];
    expect(typeof wait).toBe('number');
    const limits = ['build', 'smoke', 'release'].map((id) => [id, jobs[id]?.['timeout-minutes']] as const);
    for (const [id, limit] of limits) expect(typeof limit, `${id}'s timeout-minutes`).toBe('number');
    // Four minutes left for the dispatch, a runner to take each job, and release.yml's polls.
    const total = limits.reduce((sum, [, limit]) => sum + (limit as number), 0);
    expect(total, 'build, smoke and release together').toBeLessThanOrEqual((wait as number) - 4);
  });

  it('is the one the runbook describes: the image it runs on, and an In CI section under each phase it runs', () => {
    const runbook = readFileSync(join(ROOT, 'docs', 'windows-appliance-runbook.md'), 'utf8');
    expect(runbook).toContain(`\`${String(smoke['runs-on'])}\``);
    expect(runbook.match(/^### In CI \(since 2026-11-02\)$/gm) ?? []).toHaveLength(2);
    // The by-hand Program Files refusal stays in the runbook, said to be out of the job's reach.
    expect(runbook.replace(/\s+/g, ' ')).toContain('cannot show the refusal under `C:\\Program Files\\`');
  });

  it('keeps the logs when it fails, and a slow step fails rather than the job being cancelled', () => {
    const keep = steps.find((s) => action(s) === 'actions/upload-artifact');
    expect(keep?.if).toBe('failure()');
    expect(String(keep?.with?.path)).toBe('${{ runner.temp }}/appliance-logs');
    expect(code).toContain("Join-Path $env:RUNNER_TEMP 'appliance-logs'");
    // A job's timeout-minutes cancels it, failure() is then false and the
    // upload is skipped; a step's fails that step. So each PowerShell step
    // has its own limit, and together they leave the job's room for the
    // download and the upload.
    const limits = scripts.map((s) => s['timeout-minutes']);
    for (const [i, limit] of limits.entries()) expect(typeof limit, scripts[i]!.name).toBe('number');
    const total = (limits as number[]).reduce((a, b) => a + b, 0);
    expect(total, 'the steps’ limits together').toBeLessThanOrEqual((smoke['timeout-minutes'] as number) - 4);
  });

  it('says, in build’s summary, when a run starts nothing on Windows (win-arm64)', () => {
    const build = jobs.build!;
    const said = (build.steps ?? []).filter((s) => typeof s.run === 'string' && s.run.includes('GITHUB_STEP_SUMMARY') && s.run.includes('Not started on Windows'));
    expect(said).toHaveLength(1);
    expect(String(said[0]!.if)).toBe("matrix.platform != 'win-x64'");
    // The same platform test as the Windows job's, the other way round.
    expect(String(smoke.if)).toBe("needs.build.outputs.platform == 'win-x64'");
  });

  it('attaches nothing a tag publishes before the Windows job has passed, and zips that same upload', () => {
    const flaws = Object.entries(jobs)
      .map(([id, job]) => attachFlaw(id, job, smokeId))
      .filter((f) => f !== null);
    expect(flaws).toEqual([]);
    const publishers = Object.entries(jobs).filter(([, job]) => (job.steps ?? []).some(publishes));
    expect(publishers.map(([id]) => id), 'the attach is a job of its own (a-release-that-names-itself)').toEqual(['release']);
    for (const [, job] of publishers) {
      const download = (job.steps ?? []).find((s) => action(s) === 'actions/download-artifact');
      expect(download?.with?.name).toBe('${{ needs.build.outputs.artifact }}');
    }
  });
});
