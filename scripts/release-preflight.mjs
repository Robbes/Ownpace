#!/usr/bin/env node
// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE RELEASE PREFLIGHT: everything that can be read before a tag, read, and
 * nothing written (the `preflight` job of `.github/workflows/release.yml`;
 * `docs/release.md` §1).
 *
 * Every check prints one line, `pass`, `refuse` or `note`, and all of them
 * are printed, so the owner sees every reason at once. The steps, in the
 * order the job runs them:
 *
 *   resolve   the inputs; dispatched from main; the commit C (the input, or
 *             the one the nights pick, or the tag's in verify mode); the
 *             release before; and C on main's first-parent line, by
 *             `git merge-base`, before any worktree is made
 *   names     with C checked out in `candidate/`, in a step of its own with
 *             no token in it: the candidate's own names check. Its parent
 *             process is this script, and a process can read its parent's
 *             environment, so the token is kept out of the step and not only
 *             out of the spawn (the review of 2026-10-23)
 *   check     the tag free (or Release's own at C), no branch named like it,
 *             the API contract's version, the changelog folded, CI's and
 *             Security Scan's push runs on C, an image scan on main at C
 *             that leaves nothing a release would refuse (since 2026-12-02),
 *             a windows-payload run on C whose `smoke` passed, the nights,
 *             and one green run of each E2E gate on C, whatever is waived
 *             (since 2026-12-23); and notes: the
 *             approval, the open code-scanning alerts on main by tool and
 *             category, main after C, the release before, what this does not
 *             check. When a run of C that has not ended is all that refuses,
 *             it waits for it (since 2026-12-23, THE WAIT below)
 *   callees   after the install: the workflows Release dispatches, read with
 *             the candidate's own YAML parser, take the inputs it passes
 *   verdict   counts; refuses a check that never ran and a step that ended
 *             in an error; writes the step summary
 *
 * In release and preflight mode any refusal makes the run red. In rehearse
 * mode the record's refusals are carried to the end of the run
 * (`rehearsal-verdict`), which then says the real run would have stopped
 * here; a refusal of the resolve step is not carried, it ends the run there.
 * The gate scan makes a branch at C and runs C's own security-scan.yml with a
 * write token, so it runs only on a commit the resolve step found on main's
 * first-parent line (the review of 2026-10-23).
 *
 * THE OWNER'S WAIVER of the nights (`WAIVE_NIGHTS`, the workflow's
 * `waive_nights` input; the owner, 2026-10-30, for alpha.3). The resolve step
 * reads it (`readWaiver` in `release-nights.mjs`): set in verify mode, for a
 * version the owner did not waive, unfit for the record, or with no person to
 * name, it is a refusal that ends the run there, a rehearsal included. Taken,
 * the commit must be given, since there are no nights to pick one; the check
 * step reads the nights, turns their refusals into notes that quote it, and
 * says in its output `waived` whether it did, which binds the tag job; and the
 * verdict's summary says, under its title, whether the nights were waived,
 * held, or were never read. Every other check refuses as it does without it.
 * It waives the wait for the nights, not the proof (since 2026-12-23): on that
 * day v0.2.0-alpha.41 was tagged, its nights waived, on a commit neither E2E
 * gate had run, and nothing had asked. So one green run of each gate on C is a
 * check of its own (`gateGreen`), which nights that hold pass by themselves.
 *
 * THE WAIT (the owner, 2026-12-23: "Release preflight waiting for C's checks:
 * yes"; workplan 0146 T2). Release run #88, dispatched nine minutes after the
 * fold of alpha.41 merged, refused one thing: C's CI run "is in_progress". CI
 * on a push to main usually took 37 minutes then, so a release was dispatched
 * twice, or half an hour late. Now a check that refuses only because a run of C
 * has not ended says which run, and the check step reads that check again every
 * minute until the run ends, for 75 minutes at most (`WAIT`): CI, Security Scan,
 * the image scan, the Windows run and the two E2E gates. It waits only
 * while nothing else refuses: a changelog not folded, a run that is red or was
 * never started, or nights that do not hold are refused at once, as before,
 * since no wait changes them. A run that ends red ends the wait, whatever else
 * still runs. What is read, and what refuses, is what it was: the wait decides
 * when.
 *
 * None of this is a boundary against C's own code. C's names check and its
 * install run in this job before the check and the verdict, and can rewrite
 * their environment (through `$GITHUB_ENV`), the lines file and the summary.
 * The reads that count are the resolve step's, before any of C's code runs,
 * and the tag job's, a job of its own whose `WAIVE_NIGHTS` comes from the
 * input; `waived` can only narrow what the tag job does with it.
 */

import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { github, pass, refuse, note, report, output, short, getAll, slimAlert } from './release-github.mjs';
import { parseSemVer, compareSemVer, restOfLineAfter } from './release-names-agree.mjs';
import { COUNTED, readNights, readWaiver, waiveNights } from './release-nights.mjs';
import { tagDecision, peelTag } from './release-cut-tag.mjs';
import { withoutTokens } from './release-upgrade-gates.mjs';
import { checkRelease } from './release-verify.mjs';
import { gateBranch } from './release-dispatch.mjs';
import { ACCEPT_FILE, GATE_ARTIFACT, GATE_FILE, judgeGate, readAccepted, readGateDocument, utcDay as gateDay } from './image-scan.mjs';

export const MODES = ['preflight', 'rehearse', 'rehearse-tag', 'release', 'verify'];
/**
 * How many legs a push's unit tests and its arm64 integration tests run in on GitHub's runner:
 * the two matrices of ci.yml, which `scripts/a-merge-that-ran-beside-the-socket.unit.test.ts`
 * holds these to.
 */
export const UNIT_SHARDS = 8;
export const INTEGRATION_SHARDS = 3;
const legs = (count, name) => Array.from({ length: count }, (_, i) => name(i + 1));

/**
 * The jobs C's push run of CI must have run and passed. An entry is a job's name, or a list of the
 * ways a push can have run that suite, of which the run took one. A way is a name, or the names of
 * the legs it was split over, and then EVERY leg must have run and passed: seven green shards of
 * eight are a suite that did not run.
 *
 * A push runs each suite one of two ways (ci.yml's header). On GitHub's hosted arm64 runner, where
 * it runs during the alpha (workplan 0132, open question 1, 2026-11-08), it is split as a pull
 * request's is since 2026-12-26: `unit-tests (1)` to `(8)`, and `integration-tests
 * (ubuntu-24.04-arm, 1)` to `(3)`. Once the repository variable `CI_PUSH_ON_SELF_HOSTED` turns the
 * push jobs back to the one machine that also serves production, each is one leg again:
 * `unit-tests (all)` and `integration-tests (self-hosted)`. A pull request's amd64 legs,
 * `integration-tests (ubuntu-24.04, 1)`, are neither.
 */
export const REQUIRED_CI_JOBS = [
  'lint',
  [legs(UNIT_SHARDS, (n) => `unit-tests (${n})`), 'unit-tests (all)'],
  'ui-tests',
  [legs(INTEGRATION_SHARDS, (n) => `integration-tests (ubuntu-24.04-arm, ${n})`), 'integration-tests (self-hosted)'],
  'ci-complete',
];
/** The ways an entry can be met, each as the names of its legs. */
const waysOf = (required) => (Array.isArray(required) ? required : [required]).map((way) => [way].flat());
/** A way in a sentence: its one name, or its first leg to its last. */
const sayWay = (way) => (way.length === 1 ? way[0] : `${way[0]} to ${way.at(-1)}`);
export const EXPECTED_CHECKS = {
  full: [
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
  ],
  verify: ['inputs', 'dispatched-from-main', 'tag-exists'],
};
/**
 * The resolve step's checks, and the two steps that must work for C to be
 * checked out: they say which commit this is, and whether there is one. A
 * rehearsal carries every other refusal to its end; one of these ends it at
 * the preflight, before the gate scan makes a branch at the commit.
 */
export const RESOLVE_CHECKS = ['inputs', 'waiver', 'dispatched-from-main', 'commit', 'previous-release', 'candidate-on-main', 'step-resolve', 'step-worktree'];
/** The changelog section's date: the day the fold merged, in the owner's zone. */
export const FOLD_WINDOW = { daysBefore: 7, daysAfter: 1 };
/**
 * THE WAIT for a run of C that has not ended (the header): how often its check
 * is read again, and how long at most, in milliseconds. CI's push run on main
 * is the longest of them: of sixty green ones from 2026-12-19 to 2026-12-23 the
 * median took 37 minutes and the longest 71, queued behind the run of the merge
 * before it. The E2E gates take less: of the last 110 green runs of each up to
 * 2026-12-23, E2E (managed) took 6 minutes at the median and E2E (self-hosted)
 * 10, and the three started together for alpha.40, which run one after another,
 * had ended after 32. (Since that day CI's suites run beside each other, and its
 * first push run so took 24: workplan 0163 T12.) The job's own limit in release.yml outlasts the whole
 * wait, and all six checks read every minute stay under the 1,000 requests an
 * hour GitHub gives a workflow's token.
 */
export const WAIT = { every: 60_000, most: 75 * 60_000 };

const bare = (version) => version.replace(/^v/, '');
const DAY = 86_400_000;
const utcDay = (d) => new Date(typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d) ? `${d}T00:00:00Z` : d).toISOString().slice(0, 10);

/**
 * A refusal whose one reason is a run of C that has not ended. It carries the
 * run, by the name the line gives it: the check step waits for these, and for
 * no other refusal.
 */
const stillRunning = (check, name, status, sentence = `${name} is ${status}`) => ({ ...refuse(check, sentence), running: { name, status } });

/** What a job that ended without passing did, as the lines say it. */
const endedHow = (job) => (job.conclusion === 'skipped' ? 'was skipped' : `ended ${job.conclusion}`);

// ---------------------------------------------------------------------------
// The checks, pure
// ---------------------------------------------------------------------------

export function validateInputs({ version, commit, mode }) {
  const lines = [];
  if (typeof version !== 'string' || !version.startsWith('v') || parseSemVer(version.slice(1)) === null) {
    lines.push(refuse('inputs', `version ${JSON.stringify(version)} is not v and a SemVer version, such as v0.2.0-alpha.2`));
  }
  if (commit && !/^[0-9a-f]{40}$/.test(commit)) {
    lines.push(refuse('inputs', `commit ${JSON.stringify(commit)} is not a full 40-character commit: leave it empty for the commit the nights pick`));
  }
  if (!MODES.includes(mode)) lines.push(refuse('inputs', `mode ${JSON.stringify(mode)} is not one of ${MODES.join(', ')}`));
  return lines.length > 0 ? lines : [pass('inputs', `${version}, ${commit ? `commit ${short(commit)}` : 'the commit the nights pick'}, mode ${mode}`)];
}

/** From main, as main has it: a guard against accidents, not a boundary (docs/release.md §2). */
export function dispatchedFromMain({ ref, workflowRef, repository }) {
  const want = `${repository}/.github/workflows/release.yml@refs/heads/main`;
  return ref === 'refs/heads/main' && workflowRef === want
    ? pass('dispatched-from-main', 'dispatched from main, running main’s copy of release.yml')
    : refuse('dispatched-from-main', `dispatched from ${ref} (${workflowRef}): Release runs from main`);
}

/** The highest release tag below `version`, by SemVer, or null. */
export function previousTag(tags, version) {
  const below = tags
    .map((t) => t.trim())
    .filter((t) => t.startsWith('v') && parseSemVer(t.slice(1)) !== null && compareSemVer(t.slice(1), bare(version)) < 0)
    .sort((a, b) => compareSemVer(b.slice(1), a.slice(1)));
  return below[0] ?? null;
}

export function candidateOnMain({ commit, isAncestor, firstParent }) {
  if (!isAncestor) return refuse('candidate-on-main', `C ${short(commit)} is not on main`);
  if (!firstParent) {
    return refuse('candidate-on-main', `C ${short(commit)} is in main’s history only through a merged branch: a release is cut from a commit main itself was at`);
  }
  return pass('candidate-on-main', `C ${short(commit)} is on main’s first-parent line`);
}

/** `[Unreleased]` empty, and the version's section dated within the window. */
export function changelogFolded(changelog, version, today) {
  const lines = [];
  const text = changelog ?? '';
  const unreleased = /^## \[Unreleased\][^\n]*\n([\s\S]*?)(?=^## \[|(?![\s\S]))/m.exec(text);
  if (!unreleased) {
    lines.push(refuse('changelog-folded', 'CHANGELOG.md has no [Unreleased] heading: the fold starts a fresh, empty one'));
  } else {
    const entries = unreleased[1].split('\n').filter((l) => l.trim() !== '' && !l.startsWith('#') && !l.trim().startsWith('<!--'));
    if (entries.length > 0) {
      lines.push(
        refuse(
          'changelog-folded',
          `[Unreleased] still holds ${entries.length} lines: fold them into ## [${bare(version)}] in the pull request that merges last before the nights`,
        ),
      );
    }
  }
  const after = restOfLineAfter(text, `## [${bare(version)}]`);
  // The heading's line, read without building a pattern from the version
  // (JS-04): what `^## \[<version>\](?: - (\d{4}-\d{2}-\d{2}))?` found.
  const dated = after === undefined ? undefined : /^ - (\d{4}-\d{2}-\d{2})/.exec(after)?.[1];
  if (after === undefined) {
    lines.push(refuse('changelog-folded', `CHANGELOG.md has no section for ${bare(version)}`));
  } else if (!dated) {
    lines.push(refuse('changelog-folded', `the section for ${bare(version)} has no date`));
  } else {
    const days = Math.round((new Date(`${utcDay(today)}T00:00:00Z`).getTime() - new Date(`${dated}T00:00:00Z`).getTime()) / DAY);
    if (days > FOLD_WINDOW.daysBefore) {
      lines.push(
        refuse(
          'changelog-folded',
          `the section for ${bare(version)} is dated ${dated}, ${days} days before this run: it is dated the day the fold merges, which is before the two nights`,
        ),
      );
    } else if (days < -FOLD_WINDOW.daysAfter) {
      lines.push(refuse('changelog-folded', `the section for ${bare(version)} is dated ${dated}, ${-days} days after this run`));
    } else if (lines.length === 0) {
      lines.push(pass('changelog-folded', `[Unreleased] is empty, and ${bare(version)} is dated ${dated}`));
    }
  }
  return lines;
}

/** The API contract's `info.version` is the version. */
export function openapiAgrees(openapi, version) {
  const info = /^info:\s*\n((?:[ \t]+[^\n]*\n|\s*\n)*)/m.exec(openapi ?? '');
  const said = info ? /^[ \t]+version:\s*['"]?([^'"\s]+)/m.exec(info[1])?.[1] : undefined;
  return said === bare(version)
    ? pass('openapi-agrees', `apps/api/docs/openapi.yaml's info.version is ${said}`)
    : refuse('openapi-agrees', `apps/api/docs/openapi.yaml's info.version is ${said ?? 'missing'}, not ${bare(version)}`);
}

/**
 * C's own push run of CI on main, with the suite actually run (owner decision
 * 6). A run that has not ended is waited for, unless a job it needs has
 * already ended without passing: that run cannot pass, and says so now.
 */
export function ciGreen(run, jobs, commit) {
  if (!run) return refuse('ci-green', `no CI push run on main for C ${short(commit)}`);
  const name = `CI run #${run.run_number} on main`;
  if (run.head_sha !== commit) return refuse('ci-green', `${name} ran ${short(run.head_sha)}, not C ${short(commit)}`);
  if (run.status !== 'completed') {
    const required = REQUIRED_CI_JOBS.flatMap(waysOf).flat();
    const failed = (jobs ?? []).filter((j) => required.includes(j.name) && j.conclusion && j.conclusion !== 'success');
    if (failed.length === 0) return stillRunning('ci-green', name, run.status);
    return refuse('ci-green', `${name} is ${run.status}, and ${failed.map((j) => `${j.name} ${endedHow(j)}`).join('; ')} already`);
  }
  if (run.conclusion !== 'success') return refuse('ci-green', `${name} ended ${run.conclusion}`);
  const problems = [];
  const ran = [];
  // One job to a name is what `filter=latest` answers. Should a name come twice, the one that did not pass is read.
  const byName = new Map();
  for (const job of jobs ?? []) if ((byName.get(job.name)?.conclusion ?? 'success') === 'success') byName.set(job.name, job);
  const present = (way) => way.filter((leg) => byName.has(leg)).length;
  for (const required of REQUIRED_CI_JOBS) {
    const ways = waysOf(required);
    const whole = ways.find((way) => way.every((leg) => byName.get(leg)?.conclusion === 'success'));
    if (whole) {
      ran.push(sayWay(whole));
      continue;
    }
    // Otherwise the way this run took is the one it has most legs of: a way it has no leg of was not tried.
    const took = ways.reduce((best, way) => (present(way) > present(best) ? way : best));
    if (present(took) === 0) {
      problems.push(`${ways.map(sayWay).join(' or ')} did not run`);
      continue;
    }
    for (const leg of took) {
      const job = byName.get(leg);
      if (!job) problems.push(`${leg} did not run`);
      else if (job.conclusion !== 'success') problems.push(`${leg} ${endedHow(job)}`);
    }
  }
  return problems.length === 0
    ? pass('ci-green', `${name}: ${ran.join(', ')} ran and passed on C`)
    : refuse('ci-green', `${name} is green, and ${problems.join('; ')}: the merge before the nights must be one that runs the suite`);
}

export function scanGreenOnMain(run, commit) {
  if (!run) return refuse('scan-green-on-main', `no Security Scan push run on main for C ${short(commit)}`);
  const name = `Security Scan run #${run.run_number} on main`;
  if (run.head_sha !== commit) return refuse('scan-green-on-main', `${name} ran ${short(run.head_sha)}, not C`);
  if (run.status !== 'completed') return stillRunning('scan-green-on-main', name, run.status);
  if (run.conclusion !== 'success') return refuse('scan-green-on-main', `${name} is red (${run.conclusion})`);
  return pass('scan-green-on-main', `${name} is green on C (the gate scan runs again minutes before the tag)`);
}

// ---------------------------------------------------------------------------
// The image scan of C: nothing a release would refuse (2026-12-02)
// ---------------------------------------------------------------------------

/** The image scan's report job in security-scan.yml, by the name it runs under. */
export const IMAGE_REPORT_JOB = 'Image scan report';

/** A sentence from the gate document or the accept list, as one line of a check. */
const oneLine = (text) =>
  String(text ?? '')
    .replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, ' ')
    .trim()
    .slice(0, 300);

/** A finding as the check's line names it. */
const findingSaid = (image, f) =>
  `${oneLine(image)}: ${oneLine(f.id)} in ${oneLine(f.pkg)}${f.installed ? ` ${oneLine(f.installed)}` : ''}, ${String(f.severity).toLowerCase()}, fixed in ${oneLine(f.fix)} (${oneLine(f.target)})`;

/**
 * THE IMAGE GATE (the owner's "Scan 2: a" of 2026-12-02, workplan 0119;
 * `scripts/image-scan.mjs`, THE RELEASE GATE). The newest Security Scan run
 * on main at exactly C that scanned the images, a dispatch with
 * `image_scans` on or the daily schedule, read against C's own accept list
 * on the day of this run. It refuses:
 *
 *   - no such run, one still running (which is waited for), or one whose
 *     report job did not pass (an image left no report);
 *   - a run that began before C's own Images run had published `:edge`,
 *     which the scan reads as what C ships, or Images that are not green on C:
 *     said of a scan still running too, since no wait makes that one good;
 *   - a run that keeps no gate document, or one of another commit;
 *   - a problem of the accept list at C;
 *   - each critical or high finding with a fixed version, in an image of a
 *     production tier or the shipped one, that no entry accepts to today;
 *     each gated image without a report; and each entry past its last day.
 *
 * It notes each finding the list accepts, to when, and each entry that
 * matches no finding. The run itself stays green whatever it read: the scan
 * is report only, and a newly published CVE never turns main red.
 */
export function imageScanClear({ commit, run, report, images, doc, docError, accepted, today }) {
  const check = 'image-scan-clear';
  if (!run) {
    return [
      refuse(check, `no image scan on main at C ${short(commit)}: dispatch Security Scan on main with image_scans left on while main is at C, once C’s Images run is green (docs/release.md, section 1)`),
    ];
  }
  const name = `Security Scan run #${run.run_number}`;
  const ended = run.status === 'completed' && report?.status === 'completed';
  const lines = [];
  if (ended && report.conclusion !== 'success') {
    lines.push(refuse(check, `${name}’s ${IMAGE_REPORT_JOB} ended ${report.conclusion}: an image scan left no report, so what C ships was not all read (read the run)`));
  }
  const began = run.run_started_at ?? run.created_at;
  if (!images) lines.push(refuse(check, `no Images push run on main for C ${short(commit)}, so :edge is not known to be C’s images`));
  else if (images.status !== 'completed') {
    lines.push(refuse(check, `Images run #${images.run_number} on C is ${images.status}, so :edge is not C’s images yet: dispatch the image scan once it is green`));
  } else if (images.conclusion !== 'success') {
    lines.push(refuse(check, `Images run #${images.run_number} on C ended ${images.conclusion}, so :edge is not C’s images: re-run it, then the image scan`));
  } else if (!(began >= images.updated_at)) {
    lines.push(
      refuse(
        check,
        `${name} began at ${began}, before Images run #${images.run_number} had published C’s images (${images.updated_at}): its :edge legs may have read the images before C; dispatch it again`,
      ),
    );
  }
  if (!ended) {
    const status = run.status === 'completed' ? report?.status ?? 'unread' : run.status;
    return lines.length > 0 ? lines : [stillRunning(check, name, status, `${name} on main is ${status}: run the preflight again once it has finished`)];
  }
  if (!doc) {
    lines.push(refuse(check, `${name} on main has no ${GATE_FILE} the preflight can read (${oneLine(docError)}): dispatch the image scan again on main at C`));
    return lines;
  }
  if (doc.commit !== commit) {
    lines.push(refuse(check, `${GATE_FILE} of ${name} is for ${short(doc.commit)}, not C`));
    return lines;
  }
  for (const problem of accepted.problems) lines.push(refuse(check, `the accept list at C (${ACCEPT_FILE}): ${oneLine(problem)}`));
  const judged = judgeGate(doc, accepted.entries, today);
  for (const b of judged.blocking) {
    lines.push(refuse(check, `${findingSaid(b.image, b.finding)}, and no entry of ${ACCEPT_FILE} accepts it: fix the image, or the owner accepts it in a pull request`));
  }
  for (const image of judged.missing) {
    const tier = doc.images.find((i) => i.name === image)?.tier;
    lines.push(refuse(check, `${oneLine(image)} (${tier}) has no report in ${name}: what C ships was not all read`));
  }
  for (const e of judged.expired) {
    lines.push(
      refuse(
        check,
        `the accept list’s entry for ${oneLine(e.image)} ${oneLine(e.id)} ${oneLine(e.package)} held to ${e.expires}, and that day has passed: remove it, or extend it in a pull request with the owner’s new decision`,
      ),
    );
  }
  if (lines.length === 0) {
    const gated = judged.images.filter((i) => i.gates).length;
    const noFix = judged.images.filter((i) => i.gates).reduce((n, i) => n + i.noFix, 0);
    lines.push(
      pass(
        check,
        `${name} on main (${run.event}, ${began}) read the ${gated} images C ships that a release reads, after Images run #${images.run_number} published C’s: nothing blocks (${judged.accepted.length} accepted, ${noFix} with no fix yet)`,
      ),
    );
  }
  for (const a of judged.accepted) lines.push(note(check, `${findingSaid(a.image, a.finding)} is accepted by ${oneLine(a.entry.by)} to ${a.entry.expires}`));
  for (const e of judged.unused) lines.push(note(check, `the accept list’s entry for ${oneLine(e.image)} ${oneLine(e.id)} ${oneLine(e.package)} matches no finding of ${name}: it can go`));
  return lines;
}

/** One file out of a zip's bytes, by `unzip`, which the hosted runner has (release-verify.mjs unpacks the Windows zip the same way). */
export function unzipOne(bytes, name) {
  const dir = mkdtempSync(join(tmpdir(), 'image-gate-'));
  try {
    writeFileSync(join(dir, 'artifact.zip'), bytes);
    const out = spawnSync('unzip', ['-p', join(dir, 'artifact.zip'), name], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    if (out.error) throw new Error(`unzip could not run: ${out.error.message}`);
    // unzip -p exits 11 when no member has the name, 9 when the bytes are no zip.
    if (out.status === 11) throw new Error(`the artifact holds no ${name}`);
    if (out.status !== 0) throw new Error(`the artifact could not be unpacked (unzip exits ${out.status}: ${oneLine(out.stderr).slice(0, 160)})`);
    return out.stdout;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * What the image gate reads of the record: the newest Security Scan run on
 * main at C that scanned the images (newest first, as the API answers; a push
 * run never scans one, so its jobs are not read, and a dispatch with
 * `image_scans` off skips the report job), its report job, C's Images push
 * run, and the gate document its report job kept, or why there is none.
 * GitHub lists a job once the jobs it needs have ended, so a run still going
 * may have no report job yet: it counts, with none, until it ends without one
 * or skips it. Until 2026-12-23 it was passed over, and the preflight said
 * there was no image scan while one ran.
 */
export async function readImageScan(client, commit) {
  const runs = (await client.get(`actions/workflows/security-scan.yml/runs?head_sha=${commit}&branch=main&per_page=20`))?.workflow_runs ?? [];
  let run = null;
  let report = null;
  for (const candidate of runs.filter((r) => r.head_sha === commit && (r.event === 'workflow_dispatch' || r.event === 'schedule'))) {
    const jobs = (await client.get(`actions/runs/${candidate.id}/jobs?filter=latest&per_page=100`))?.jobs ?? [];
    const job = jobs.find((j) => j.name === IMAGE_REPORT_JOB);
    if (job ? job.conclusion === 'skipped' : candidate.status === 'completed') continue;
    run = candidate;
    report = job ?? null;
    break;
  }
  const images = (await client.get(`actions/workflows/images.yml/runs?head_sha=${commit}&event=push&branch=main&per_page=5`))?.workflow_runs?.[0] ?? null;
  if (!run || run.status !== 'completed') return { run, report, images, doc: null, docError: null };
  let doc = null;
  let docError = null;
  try {
    const artifacts = (await client.get(`actions/runs/${run.id}/artifacts?name=${GATE_ARTIFACT}&per_page=10`))?.artifacts ?? [];
    const artifact = artifacts.find((a) => a.name === GATE_ARTIFACT && !a.expired);
    if (!artifact) throw new Error(`it keeps no ${GATE_ARTIFACT} artifact${artifacts.length ? ' that has not expired' : ''}`);
    if (typeof client.bytes !== 'function') throw new Error('this client cannot download an artifact');
    doc = readGateDocument(unzipOne(await client.bytes(`actions/artifacts/${artifact.id}/zip`), GATE_FILE));
  } catch (err) {
    docError = err instanceof Error ? err.message : String(err);
  }
  return { run, report, images, doc, docError };
}

/** The Windows job of `windows-payload.yml`, by the name it runs under: `smoke <platform> on <image>`. */
export const WINDOWS_SMOKE_JOB = /^smoke\b/;

/**
 * A run of `windows-payload.yml` on C whose `smoke` job started C's win-x64
 * payload on Windows and passed (2026-11-02). Release's own run of it comes
 * after the tag, once Security Scan has made the release page and alongside
 * the images, so a payload that fails on Windows would first show there,
 * with the release half-published. This is the run before the tag: dispatch
 * the workflow on `main` (platform win-x64) while `main` is at C. The newest
 * run on C counts, as for CI; a win-arm64 run is green with `smoke` skipped,
 * and is refused.
 */
export function windowsSmokeGreen(run, jobs, commit) {
  const check = 'windows-smoke-green';
  if (!run) {
    return refuse(check, `no windows-payload run on C ${short(commit)}: dispatch windows-payload.yml on main, platform win-x64, while main is at C`);
  }
  const name = `windows-payload run #${run.run_number}`;
  if (run.head_sha !== commit) return refuse(check, `${name} ran ${short(run.head_sha)}, not C ${short(commit)}`);
  if (run.status !== 'completed') return stillRunning(check, name, run.status);
  if (run.conclusion !== 'success') return refuse(check, `${name} ended ${run.conclusion}`);
  const smoke = (jobs ?? []).find((j) => WINDOWS_SMOKE_JOB.test(j.name ?? ''));
  if (!smoke) return refuse(check, `${name} is green and has no smoke job: nothing in it started the payload on Windows`);
  if (smoke.conclusion !== 'success') {
    return refuse(check, `${name} is green and its ${smoke.name} ${smoke.conclusion === 'skipped' ? 'was skipped (a win-arm64 run skips it)' : `ended ${smoke.conclusion}`}: dispatch it again on C with platform win-x64`);
  }
  return pass(check, `${name}: ${smoke.name} started C's win-x64 payload and passed (Release runs it again on the tag)`);
}

/** What starts an E2E gate on a commit's own files. A pull request's run has the same head, and runs a merge. */
const GATE_EVENTS = ['schedule', 'workflow_dispatch'];

/**
 * One green run of an E2E gate on C (2026-12-23), whatever is waived: a waiver
 * waives the wait for scheduled nights, not the proof. `runs` are the gate's
 * runs on C, newest first, as the API lists them. A dispatched run counts as a
 * scheduled one does, whichever branch it named, since its head is C.
 *
 *   - A re-run is its last attempt: each gate is one job, so it ran whole
 *     again, on C and with the same inputs.
 *   - A cancelled run is no answer, and is passed over and named: somebody
 *     stopped it, or GitHub did, for a newer one in its group or because it ran
 *     past its time limit, and the record does not say which.
 *   - A red run refuses though a newer one is green, until it is re-run and
 *     passes. One run of E2E (self-hosted) drives one of the two databases,
 *     and the record does not say which: a green run on one would hide a red
 *     one on the other.
 *   - A run that has not ended is waited for. Beside a green one it refuses
 *     nothing, however long it takes.
 */
export function gateGreen({ workflow, name, check }, runs, commit) {
  const ran = runs.filter((r) => r.head_sha === commit && GATE_EVENTS.includes(r.event));
  const counted = ran.filter((r) => r.conclusion !== 'cancelled');
  const said = (run) => `${name} run #${run.run_number}`;
  const cancelled = ran.filter((r) => r.conclusion === 'cancelled').map((r) => `#${r.run_number} was cancelled`);
  const answer = (line, proof = '') => ({ lines: [line], proof });

  const red = counted.find((r) => r.status === 'completed' && r.conclusion !== 'success');
  if (red) {
    return answer(refuse(check, `${said(red)} ended ${red.conclusion} on C: read it, and re-run that run if C was not the cause. A newer green one does not clear it`));
  }
  const going = counted.find((r) => r.status !== 'completed');
  const green = counted.find((r) => r.conclusion === 'success');
  if (green) {
    const how = `${green.event}${green.run_attempt > 1 ? `, attempt ${green.run_attempt}` : ''}`;
    const beside = [...(going ? [`#${going.run_number} is ${going.status}`] : []), ...cancelled];
    const line = pass(check, `${said(green)} is green on C (${how})${beside.length > 0 ? `; ${beside.join(', ')}` : ''}`);
    return answer(going ? { ...line, running: { name: said(going), status: going.status } } : line, said(green));
  }
  if (going) return answer(stillRunning(check, said(going), going.status));
  return answer(
    refuse(check, `no green ${name} run on C ${short(commit)}${cancelled.length > 0 ? ` (${cancelled.join(', ')})` : ''}: dispatch ${workflow} on main while main is at C (Actions, ${name}, Run workflow). A waiver of the nights does not waive it`),
  );
}

/** The tag's name, from `tagDecision`. */
export function tagFree(decision) {
  return decision.action === 'refuse' ? refuse('tag-free', decision.why) : pass('tag-free', decision.why);
}

/** No branch named like the tag, and no gate branch at another commit. */
export function refUnambiguous({ version, commit, branch, gate }) {
  const lines = [];
  if (branch) lines.push(refuse('ref-unambiguous', `a branch named ${version} exists: a dispatch on ${version} would not name the tag alone`));
  if (gate && gate.object?.sha !== commit) {
    lines.push(refuse('ref-unambiguous', `${gateBranch(version)} exists at ${short(gate.object?.sha)}, not at C: delete it by hand if it is a leftover`));
  }
  if (lines.length > 0) return lines;
  return [pass('ref-unambiguous', `no branch is named ${version}${gate ? `, and ${gateBranch(version)} is at C from an earlier run` : ''}`)];
}

/** The workflows Release dispatches, as the candidate has them, take what it passes. */
export function calleesDispatchable(workflows) {
  const on = (file) => workflows[file]?.on ?? {};
  const dispatch = (file) => on(file).workflow_dispatch;
  const lines = [];
  const scans = dispatch('security-scan.yml')?.inputs?.image_scans;
  lines.push(
    scans?.type === 'boolean'
      ? pass('callees-dispatchable', 'security-scan.yml takes the boolean image_scans')
      : refuse('callees-dispatchable', 'security-scan.yml at C has no boolean image_scans input: Release’s dispatches of it would be refused (422)'),
  );
  lines.push(
    'workflow_dispatch' in on('images.yml')
      ? pass('callees-dispatchable', 'images.yml can be dispatched')
      : refuse('callees-dispatchable', 'images.yml at C has no workflow_dispatch trigger'),
  );
  const platforms = dispatch('windows-payload.yml')?.inputs?.platform?.options ?? [];
  lines.push(
    platforms.includes('win-x64')
      ? pass('callees-dispatchable', 'windows-payload.yml offers platform win-x64')
      : refuse('callees-dispatchable', 'windows-payload.yml at C does not offer platform win-x64'),
  );
  return lines;
}

/** Whether the approval will wait for a click. Never a refusal: the owner sets it up (docs/release.md). */
export function approvalNote(environment, readable = true) {
  if (!readable) return note('approval', 'the release environment could not be read with this token; check its reviewers in the repository settings');
  if (!environment) {
    return note(
      'approval',
      'the release environment does not exist yet: the approve job would create it with no reviewer and pass without a click. Create it first, with yourself as reviewer',
    );
  }
  const reviewers = (environment.protection_rules ?? []).find((r) => r.type === 'required_reviewers');
  return reviewers && (reviewers.reviewers ?? []).length > 0
    ? note('approval', 'the release environment asks a reviewer: the approve job waits for that click, the recorded say-so')
    : note('approval', 'the release environment has no required reviewer: the approve job passes without a click, and the dispatch is then the only say-so');
}

/**
 * Open code-scanning alerts on main, reported and never refused (the owner's
 * decision 11 of 2026-10-23): the pull request's `Trivy` check blocks new
 * ones, and the advisory gate is what refuses a tag.
 *
 * Read whole, a page of 100 at a time (the first run's "100 high" was one
 * page), and printed as a total and then one note per tool and analysis
 * category: the repository's filesystem scan, and each image of the daily
 * image scan, which uploads one category per image, `trivy-image-<name>`
 * (`scripts/image-scan.mjs` says how the names are made). Each note names the
 * group's most alerted rule ids, critical first. Only the fields
 * `slimAlert` keeps are read, and every string from the API is printed as
 * one line with no `@`.
 */
export const ALERT_SEVERITIES = ['critical', 'high'];
/** How many rule ids one group's note names. */
export const TOP_RULES = 5;
/** The category of security-scan.yml's repository scan, whose upload names none of its own. */
export const REPOSITORY_SCAN_CATEGORY = '.github/workflows/security-scan.yml:security-scan';
const IMAGE_CATEGORY = /^trivy-image-(.+)$/;

/** A string from the API as a note prints it: one line, no `@`, and short. */
function printable(value, max) {
  const text = String(value ?? '')
    .replace(/[^\w .,:;/?&=+()'#-]/g, '?')
    .trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

const order = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const rank = (severity) => ALERT_SEVERITIES.indexOf(severity);

/** The open critical and high alerts on main, every page, as the whitelist keeps them. */
export async function readOpenAlerts(client) {
  const byNumber = new Map();
  for (const severity of ALERT_SEVERITIES) {
    for (const answered of await getAll(client, `code-scanning/alerts?state=open&ref=refs/heads/main&severity=${severity}`)) {
      const alert = slimAlert(answered);
      alert.rule = { ...alert.rule, security_severity_level: alert.rule?.security_severity_level ?? severity };
      byNumber.set(alert.number ?? `${severity} ${byNumber.size}`, alert);
    }
  }
  return [...byNumber.values()];
}

/** The alerts by tool and category, each with its rules: the most critical group first. */
export function alertGroups(alerts) {
  const groups = new Map();
  for (const alert of alerts) {
    const severity = alert.rule?.security_severity_level;
    if (!ALERT_SEVERITIES.includes(severity)) continue;
    const tool = alert.tool?.name ?? '';
    // The upload ends a category it was given with a slash; the name is without it.
    const category = (alert.most_recent_instance?.category ?? '').replace(/\/+$/, '');
    const key = JSON.stringify([tool, category]);
    if (!groups.has(key)) groups.set(key, { tool, category, image: IMAGE_CATEGORY.exec(category)?.[1] ?? null, critical: 0, high: 0, rules: new Map() });
    const group = groups.get(key);
    group[severity] += 1;
    const id = alert.rule?.id ?? '';
    const rule = group.rules.get(id) ?? { id, severity, alerts: 0 };
    if (rank(severity) < rank(rule.severity)) rule.severity = severity;
    rule.alerts += 1;
    group.rules.set(id, rule);
  }
  return [...groups.values()]
    .map((g) => ({ ...g, rules: [...g.rules.values()].sort((a, b) => rank(a.severity) - rank(b.severity) || b.alerts - a.alerts || order(a.id, b.id)) }))
    .sort((a, b) => b.critical - a.critical || b.critical + b.high - (a.critical + a.high) || order(a.tool, b.tool) || order(a.category, b.category));
}

/** The total line. `reason` says why the alerts could not be read, when they could not. */
export function alertsNote(counts, reason) {
  if (!counts) {
    return note('code-scanning', `the open code-scanning alerts could not be read${reason ? `: ${printable(reason, 240)}` : ' with this token'}`);
  }
  const { critical, high, groups } = counts;
  return note(
    'code-scanning',
    critical + high === 0
      ? 'no open critical or high code-scanning alert on main'
      : `${critical} critical and ${high} high code-scanning alert(s) open on main${groups ? `, in ${groups} group(s) by tool and category below` : ''}: reported, not refused`,
  );
}

/** One group's line: its tool, its category (and image), its counts, its most alerted rules. */
function groupNote(group) {
  const category = printable(group.category, 100);
  const where =
    group.image !== null
      ? `image ${printable(group.image, 80)} (category ${category})`
      : group.category === REPOSITORY_SCAN_CATEGORY
        ? `the repository’s filesystem scan (category ${category})`
        : group.category
          ? `category ${category}`
          : 'no category';
  const top = group.rules.slice(0, TOP_RULES).map((r) => `${printable(r.id, 60) || 'no rule id'} (${r.severity}, ${r.alerts})`);
  const more = group.rules.length - top.length;
  return note(
    'code-scanning',
    `${printable(group.tool, 40) || 'no tool name'}, ${where}: ${group.critical} critical and ${group.high} high in ${group.rules.length} rule(s); most: ${top.join(', ')}${more > 0 ? `, and ${more} more` : ''}`,
  );
}

/** The total, then a line per tool and category; or why the alerts could not be read. */
export function alertsNotes(alerts, reason) {
  if (!alerts) return [alertsNote(null, reason)];
  const groups = alertGroups(alerts);
  const count = (severity) => groups.reduce((n, g) => n + g[severity], 0);
  return [alertsNote({ critical: count('critical'), high: count('high'), groups: groups.length }), ...groups.map(groupNote)];
}

/** The check step's alert notes: read, then printed; or, when the API refuses, why. */
export async function openAlertsNotes(client) {
  let alerts;
  try {
    alerts = await readOpenAlerts(client);
  } catch (err) {
    return alertsNotes(null, err instanceof Error ? err.message : String(err));
  }
  return alertsNotes(alerts);
}

/** The environment a candidate's own code runs with: no token of any kind. */
export const candidateEnv = withoutTokens;

/** What this does not check, every time, so nobody reads the list as complete. */
export function notChecked() {
  return [
    note('not-checked', 'the upgrade drill on a Docker host (scripts/upgrade-drill.sh), or its recorded skip'),
    note('not-checked', 'the CHANGELOG prose, and the release body’s prose'),
    note('not-checked', 'CI and production on separate machines before the first non-demo tenant (docs/release.md §1)'),
    note('not-checked', 'the announcement, and everything in docs/release.md §5: the deploy to live is by hand'),
  ];
}

/**
 * The line under the summary's title when the run carries the owner's
 * waiver: whether it was used, and what it does not waive. The nights held
 * (a pass), were never read (no line of theirs, or the verdict's "did not
 * run"), or did not hold and were waived (notes only). The reason sits in a
 * code span, which Markdown renders as text.
 */
export function waiverSummary(waiver, lines) {
  const nights = lines.filter((l) => l.check === 'nights');
  if (nights.some((l) => l.kind === 'pass')) {
    return (
      `**The nights hold**, so the waiver ${waiver.actor} gave was not used. In release mode the tag job does not use it either: ` +
      'if the nights stop holding before the tag, it refuses, as a run without a waiver does.'
    );
  }
  if (nights.length === 0 || nights.some((l) => l.kind === 'refuse')) {
    return (
      `**The nights were not read**: the run refused before it read them, so the waiver ${waiver.actor} gave, ` +
      `in their words: \`${waiver.reason}\`, was not used.`
    );
  }
  return (
    `**The counted nights are waived** by ${waiver.actor}, in their words: \`${waiver.reason}\`\n\n` +
    'Nothing else is waived: the names, the version, the changelog fold, C on main’s first-parent line, CI’s full suite on C, ' +
    `one green run of ${Object.values(COUNTED).map((g) => g.name).join(' and of ')} on C, ` +
    'the gate scan and the approval still hold (docs/release.md, “When the owner waives the nights”).'
  );
}

/** Count, refuse what never ran or ended in an error, and decide the exit. */
export function verdict({ lines, mode, outcomes = {}, commit, waiver = null }) {
  const expected = mode === 'verify' ? EXPECTED_CHECKS.verify : EXPECTED_CHECKS.full;
  const extra = [];
  for (const check of expected) {
    if (!lines.some((l) => l.check === check)) extra.push(refuse(check, 'this check did not run'));
  }
  for (const [step, outcome] of Object.entries(outcomes)) {
    if (outcome === 'failure' || outcome === 'cancelled') extra.push(refuse(`step-${step}`, `the ${step} step ended ${outcome} without a verdict of its own: read its log`));
  }
  const all = [...lines, ...extra];
  const refused = all.filter((l) => l.kind === 'refuse').length;
  let exitCode = refused > 0 ? 1 : 0;
  if (mode === 'rehearse') exitCode = all.some((l) => l.kind === 'refuse' && RESOLVE_CHECKS.includes(l.check)) ? 1 : 0;
  const row = (l) => `- **${l.kind}** ${l.check}: ${l.sentence}`;
  const summary = [
    `### Release preflight (${mode})${commit ? ` on ${short(commit)}` : ''}: ${refused === 0 ? 'nothing refused' : `${refused} refused`}`,
    '',
    ...(waiver ? [waiverSummary(waiver, all), ''] : []),
    ...all.filter((l) => l.kind === 'refuse').map(row),
    ...all.filter((l) => l.kind !== 'refuse').map(row),
    '',
  ].join('\n');
  return { refused, exitCode, summary, lines: all, extra };
}

// ---------------------------------------------------------------------------
// The command
// ---------------------------------------------------------------------------

const git = (args, cwd = process.cwd()) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });

/**
 * The resolve step: the inputs, the owner's waiver, main, C and the release
 * before. With a waiver, C is the commit given or a refusal: the nights are
 * not read to pick one.
 */
export async function resolveStep(client, env) {
  const { VERSION: version, COMMIT_INPUT: given = '', MODE: mode } = env;
  const lines = [...validateInputs({ version, commit: given, mode })];
  const { waiver, lines: waiverLines } = readWaiver({ text: env.WAIVE_NIGHTS, mode, actor: env.GITHUB_ACTOR, version });
  lines.push(...waiverLines);
  lines.push(dispatchedFromMain({ ref: env.GITHUB_REF, workflowRef: env.GITHUB_WORKFLOW_REF, repository: env.GITHUB_REPOSITORY }));
  const out = { commit: '', previous: '', candidate: 'false' };
  if (lines.some((l) => l.kind === 'refuse')) return { lines, out };

  if (mode === 'verify') {
    const peeled = await peelTag(client, version);
    if (!peeled.ref) {
      lines.push(refuse('tag-exists', `there is no tag ${version} to verify`));
    } else {
      out.commit = peeled.tagObject?.object?.sha ?? peeled.ref.object?.sha;
      const how = peeled.tagObject ? 'annotated' : 'lightweight';
      lines.push(pass('tag-exists', `${version} is ${how === 'annotated' ? 'an' : 'a'} ${how} tag at ${short(out.commit)}`));
    }
    return { lines, out };
  }

  let commit = given;
  if (!commit && waiver) {
    lines.push(
      refuse('commit', 'a waiver of the nights is given, so they pick no commit: dispatch it again with commit set to the full commit to tag, on main’s first-parent line'),
    );
  } else if (!commit) {
    const nights = await readNights(client, { commit: null });
    if (nights.verdict === 'pass' && nights.commit) {
      commit = nights.commit;
      lines.push(note('commit', `the nights pick ${short(commit)}: ${nights.proof}`));
    } else if (mode === 'preflight') {
      commit = env.GITHUB_SHA;
      const why = nights.lines.find((l) => l.kind === 'refuse')?.sentence;
      lines.push(note('commit', `the nights pick no commit${why ? ` (${why})` : ''}, so the other checks read main’s head ${short(commit)}`));
    } else if (mode === 'rehearse') {
      lines.push(
        refuse('commit', 'the nights pick no commit, so a rehearsal needs one: dispatch it again with commit set to a commit on main’s first-parent line, such as its head'),
      );
    } else {
      lines.push(refuse('commit', 'the nights pick no commit, and a release is cut only on a commit the nights passed'));
    }
  } else {
    lines.push(note('commit', `given: ${short(commit)}`));
  }
  if (!commit) return { lines, out };

  const tags = git(['tag', '--list', 'v*']).split('\n').filter(Boolean);
  const previous = previousTag(tags, version);
  if (!previous) lines.push(refuse('previous-release', `no release tag sorts below ${version}, so there is nothing to upgrade from`));

  let known = true;
  try {
    git(['cat-file', '-e', `${commit}^{commit}`]);
  } catch {
    known = false;
  }
  const isAncestor = known && spawnSync('git', ['merge-base', '--is-ancestor', commit, 'origin/main']).status === 0;
  const firstParent = isAncestor && git(['rev-list', '--first-parent', 'origin/main']).split('\n').includes(commit);
  lines.push(candidateOnMain({ commit, isAncestor, firstParent }));
  out.commit = commit;
  out.previous = previous ?? '';
  out.candidate = lines.some((l) => l.kind === 'refuse') ? 'false' : 'true';
  return { lines, out };
}

/**
 * The checks that read a run of C, and THE WAIT (the header) for a run that
 * has not ended. `reads` answer `{ lines, proof }` each. While every refusal
 * is of a run still going, and `refused` says nothing else refused, the checks
 * those runs hold are read again every `WAIT.every`, `WAIT.most` at most; the
 * others keep the answer they gave. A read that throws in the wait is tried
 * again at the next: the client gives up on a 5xx after four tries, and on a
 * dropped connection at once. What it waited for, or why it did not, is a note.
 */
async function readUntilEnded(reads, { refused, now, sleep, say }) {
  const answers = [];
  for (const read of reads) answers.push(await read());
  const going = (answer) => answer.lines.filter((l) => l.running).map((l) => l.running);
  const runs = () => answers.flatMap(going);
  const names = (list) => list.map((r) => `${r.name} (${r.status})`).join(' and ');
  const notEnded = (list) => `${names(list)} ${list.length === 1 ? 'has' : 'have'} not ended`;
  const refusedAnyway = () => refused || answers.some((a) => a.lines.some((l) => l.kind === 'refuse' && !l.running));
  const result = (lines) => ({
    lines: [...answers.flatMap((a) => a.lines), ...lines].map(({ kind, check, sentence }) => ({ kind, check, sentence })),
    proof: answers.map((a) => a.proof).filter(Boolean).join(', '),
  });

  const first = runs();
  if (first.length === 0) return result([]);
  if (refusedAnyway()) return result([note('waited', `did not wait, though ${notEnded(first)}: something else refuses already, and no wait changes that`)]);

  const began = now();
  const minutes = () => Math.round((now() - began) / 60_000);
  say(`Waiting for ${names(first)}: nothing else refuses. Read again every minute, for ${WAIT.most / 60_000} minutes at most.`);
  for (let turn = 1; runs().length > 0 && !refusedAnyway() && now() - began < WAIT.most; turn += 1) {
    await sleep(Math.min(WAIT.every, WAIT.most - (now() - began)));
    for (const [i, read] of reads.entries()) {
      const before = going(answers[i]);
      if (before.length === 0) continue;
      try {
        answers[i] = await read();
      } catch (err) {
        say(`Could not read ${names(before)} (${err instanceof Error ? err.message : String(err)}): read again in the next minute.`);
        continue;
      }
      if (going(answers[i]).length === 0) say(`${before.map((r) => r.name).join(' and ')} ended, ${minutes()} minutes into the wait.`);
    }
    if (turn % 10 === 0 && runs().length > 0) say(`Still waiting for ${names(runs())}, ${minutes()} minutes so far.`);
  }
  const left = runs();
  const waited = `waited ${minutes()} minutes for ${names(first)}`;
  if (left.length === 0) return result([note('waited', waited)]);
  if (refusedAnyway()) return result([note('waited', `${waited}, and stopped at a refusal: ${notEnded(left)}`)]);
  return result([note('waited', `${waited}, the longest it waits, and ${notEnded(left)}`)]);
}

/**
 * The check step, with C checked out in `candidate`. The nights are read for
 * C, and under the owner's waiver their refusals are notes (`waiveNights`).
 * `waived` is whether they were: the tag job uses the waiver only then.
 * `earlier` holds the lines of the steps before this one: a refusal among
 * them is a reason not to wait for a run of C.
 */
export async function checkStep(client, env, candidate, { earlier = [], now = Date.now, sleep = (ms) => delay(ms), say = (text) => console.log(text) } = {}) {
  const { VERSION: version, COMMIT: commit, PREVIOUS: previous, MODE: mode } = env;
  const lines = [];

  lines.push(tagFree(tagDecision({ commit, version, ...(await peelTag(client, version)) })));
  lines.push(
    ...refUnambiguous({
      version,
      commit,
      branch: await client.get(`git/ref/heads/${version}`, { allow404: true }),
      gate: await client.get(`git/ref/heads/${gateBranch(version)}`, { allow404: true }),
    }),
  );

  const readCandidate = (file) => (existsSync(join(candidate, file)) ? readFileSync(join(candidate, file), 'utf8') : '');
  lines.push(openapiAgrees(readCandidate('apps/api/docs/openapi.yaml'), version));
  lines.push(...changelogFolded(readCandidate('CHANGELOG.md'), version, new Date()));

  // Read before the runs of C, so that nights that do not hold refuse at once and are not waited past.
  const { waiver } = readWaiver({ text: env.WAIVE_NIGHTS, mode, actor: env.GITHUB_ACTOR, version });
  const nights = waiveNights(await readNights(client, { commit }), waiver);

  const newest = async (workflow, query) => (await client.get(`actions/workflows/${workflow}/runs?head_sha=${commit}&${query}&per_page=5`))?.workflow_runs?.[0] ?? null;
  const jobsOf = async (run) => (run ? (await client.get(`actions/runs/${run.id}/jobs?filter=latest&per_page=100`))?.jobs ?? [] : null);
  const runs = await readUntilEnded(
    [
      async () => {
        const run = await newest('ci.yml', 'event=push&branch=main');
        return { lines: [ciGreen(run, await jobsOf(run), commit)], proof: run ? `CI run #${run.run_number}` : '' };
      },
      async () => {
        const run = await newest('security-scan.yml', 'event=push&branch=main');
        return { lines: [scanGreenOnMain(run, commit)], proof: run ? `Security Scan run #${run.run_number} on main` : '' };
      },
      // The image scan of C, against C's own accept list, today (2026-12-02, the owner's "Scan 2: a").
      async () => {
        const record = await readImageScan(client, commit);
        const today = gateDay();
        return {
          lines: imageScanClear({ commit, ...record, accepted: readAccepted(readCandidate(ACCEPT_FILE) || null, { today }), today }),
          proof: record.run ? `its image scan, Security Scan run #${record.run.run_number}` : '',
        };
      },
      // Dispatched, not pushed: windows-payload.yml has no push trigger on main.
      async () => {
        const run = await newest('windows-payload.yml', 'event=workflow_dispatch');
        return { lines: [windowsSmokeGreen(run, await jobsOf(run), commit)], proof: run ? `windows-payload run #${run.run_number}` : '' };
      },
      // The proof no waiver waives. Nights that hold are that proof, and the tag's message names them.
      ...Object.values(COUNTED).map((gate) => async () => {
        if (nights.verdict === 'pass') return { lines: [pass(gate.check, `the counted nights ran ${gate.name} green on C`)], proof: '' };
        return gateGreen(gate, (await client.get(`actions/workflows/${gate.workflow}/runs?head_sha=${commit}&per_page=50`))?.workflow_runs ?? [], commit);
      }),
    ],
    { refused: [...earlier, ...lines, ...nights.lines].some((l) => l.kind === 'refuse'), now, sleep, say },
  );
  lines.push(...runs.lines, ...nights.lines);

  if (mode !== 'verify') {
    try {
      lines.push(approvalNote(await client.get('environments/release', { allow404: true })));
    } catch {
      lines.push(approvalNote(null, false));
    }
  }
  lines.push(...(await openAlertsNotes(client)));
  try {
    const after = git(['rev-list', '--count', `${commit}..origin/main`]).trim();
    lines.push(note('main-after-candidate', `${after} commit(s) on main after C${after === '0' ? '' : ': the freeze (0141 T14) did not hold, or has not started'}`));
  } catch {
    lines.push(note('main-after-candidate', 'could not count the commits on main after C'));
  }
  if (previous) {
    const before = await client.get(`releases/tags/${encodeURIComponent(previous)}`, { allow404: true });
    const gaps = checkRelease(before, previous).filter((l) => l.kind === 'refuse').map((l) => l.sentence);
    lines.push(note('previous-release', gaps.length === 0 ? `${previous}'s release is complete` : `${previous}'s release: ${gaps.join('; ')}`));
  }
  lines.push(...notChecked());
  return { lines, proof: runs.proof, waived: nights.waived === true };
}

/**
 * The candidate's own `release-names-agree.mjs`. The workflow runs this in a
 * step with no token in its environment; the spawn strips tokens as well, for
 * a run by hand.
 */
export function namesStep(candidate, version, env = process.env) {
  const names = spawnSync('node', [join(candidate, 'scripts', 'release-names-agree.mjs'), version], {
    cwd: candidate,
    env: { ...candidateEnv(env), GITHUB_ACTIONS: 'false' },
    encoding: 'utf8',
  });
  const said = `${names.stdout ?? ''}`.trim().split('\n').filter(Boolean);
  return names.status === 0
    ? pass('names-agree', `the candidate’s own check: ${said.at(-1) ?? 'agreed'}`)
    : refuse('names-agree', `the candidate’s own check refused: ${said.filter((l) => l.startsWith('refused:')).map((l) => l.slice(9)).join(' ') || said.join(' ')}`);
}

function calleesStep(candidate) {
  const req = createRequire(join(candidate, 'package.json'));
  const { parse } = req('yaml');
  const workflows = {};
  for (const file of ['security-scan.yml', 'images.yml', 'windows-payload.yml']) {
    const path = join(candidate, '.github', 'workflows', file);
    workflows[file] = existsSync(path) ? parse(readFileSync(path, 'utf8')) : {};
  }
  return calleesDispatchable(workflows);
}

function readLines(file) {
  if (!file || !existsSync(file)) return [];
  return readFileSync(file, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l));
}

async function main(argv) {
  const [command] = argv;
  const env = process.env;
  const at = argv.indexOf('--candidate');
  const candidate = resolve(at >= 0 ? argv[at + 1] : 'candidate');
  if (command === 'names') {
    // No client here: this step has no token, and needs none.
    report([namesStep(candidate, env.VERSION, env)]);
    return 0;
  }
  const client = github();
  switch (command) {
    case 'resolve': {
      const { lines, out } = await resolveStep(client, env);
      report(lines);
      output(out);
      return 0;
    }
    case 'check': {
      const { lines, proof, waived } = await checkStep(client, env, candidate, { earlier: readLines(env.RELEASE_LINES) });
      report(lines);
      output({ proof, waived: waived ? 'true' : 'false' });
      return 0;
    }
    case 'callees':
      report(calleesStep(candidate));
      return 0;
    case 'verdict': {
      const outcomes = Object.fromEntries(
        (env.OUTCOMES ?? '')
          .split(/\s+/)
          .filter(Boolean)
          .map((p) => p.split('=')),
      );
      // The waiver read again, for the summary's line. Like the lines file,
      // this step's env is within reach of C's names check and install, which
      // ran before it: the summary is a record, not a boundary (the header).
      const { waiver } = readWaiver({ text: env.WAIVE_NIGHTS, mode: env.MODE, actor: env.GITHUB_ACTOR, version: env.VERSION });
      const v = verdict({ lines: readLines(env.RELEASE_LINES), mode: env.MODE, outcomes, commit: env.COMMIT ?? '', waiver });
      report(v.extra, { file: '' });
      if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, v.summary);
      output({ refused: v.refused });
      console.log(`${v.refused} refused (${env.MODE})`);
      return v.exitCode;
    }
    case 'rehearsal-verdict': {
      const refused = Number(env.REFUSED ?? 'NaN');
      if (refused === 0) {
        report([pass('rehearsal', 'the preflight refused nothing, and the gate scan passed: the real run would have gone on to the approval')], { file: '' });
        return 0;
      }
      report([refuse('rehearsal', `the gate scan ran, and the real run would have stopped at the preflight: ${Number.isNaN(refused) ? 'its count is unknown' : `${refused} refused`}`)], { file: '' });
      return 1;
    }
    default:
      console.error(
        'usage: node scripts/release-preflight.mjs resolve | names --candidate <dir> | check --candidate <dir> | callees --candidate <dir> | verdict | rehearsal-verdict',
      );
      return 2;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then(
    (code) => (process.exitCode = code),
    (err) => {
      console.log(`refuse ${process.argv[2] ?? 'preflight'}: ${err instanceof Error ? err.message : String(err)}`);
      process.exitCode = 1;
    },
  );
}
