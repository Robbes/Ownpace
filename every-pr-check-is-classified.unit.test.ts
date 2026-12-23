// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Every check a pull request can produce is classified as required or not.
 *
 * `ci-complete-covers-every-job.unit.test.ts` guards the inside of `ci.yml`: add
 * a job there and forget `ci-complete.needs`, and it fails. It cannot see one
 * step further out. `ci-complete` is a job IN ci.yml, so it can only `needs:`
 * jobs in that same file — a check produced by a DIFFERENT workflow is outside
 * its reach by construction, and has to be required in the repository ruleset on its
 * own.
 *
 * That gap has already cost this repo once. On 2026-08-14 branch protection was
 * narrowed to `ci-complete` alone, on the reasoning that it aggregates
 * everything. It aggregates everything *in ci.yml*. `security-scan`, `Trivy` and
 * `Check for committed artifacts` were silently un-gated — a failing security
 * scan would have merged, and nothing anywhere would have said so. It was caught
 * by reading the workflows, which is not a control.
 *
 * So the classification is asserted here. Add a workflow that reports on pull
 * requests and this test fails until you say which bucket its checks are in.
 * The point is not that the list below is correct forever — it is that changing
 * what CI reports forces a decision about gating, in the same commit, rather
 * than leaving it to be noticed.
 *
 * WHERE THE REQUIRED SET LIVES. A repository ruleset on `main` holds the
 * required checks, not classic branch protection, whose required checks are
 * off (workplan 0163, 2026-11-22). The 2026-08-14 story above happened under
 * branch protection; the same gap holds under a ruleset.
 *
 * WHAT THIS CANNOT DO. The ruleset lives in GitHub's settings, not the
 * repo, so nothing here reads the actually-required set. This asserts that every
 * producible check has a documented intent; it cannot assert that the intent was
 * applied. `docs/testing.md` records the set for a human to check against.
 *
 * TWO PLACES A HUMAN READS IT, BOTH HELD TO THIS ONE. The required-checks
 * paragraph of `docs/testing.md`, and the `SCOPE:` comment above `ci-complete`
 * in ci.yml, which that paragraph sends a reader to. The comment was held by
 * nothing, and on 2026-12-18 it named four checks where this set held six:
 * `image-gate` and `hadolint` had joined the ruleset and it was not told, and
 * `Schemathesis` made it four of seven. Somebody setting the ruleset from it
 * would have left three of them out, and a check left out gates nothing.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const WORKFLOW_DIR = fileURLToPath(new URL('./.github/workflows/', import.meta.url));
const DOC_PATH = fileURLToPath(new URL('./docs/testing.md', import.meta.url));

/**
 * Required in the ruleset ALONGSIDE `ci-complete`, because `ci-complete`
 * cannot reach across workflow files to `needs:` them.
 *
 * `Trivy` is not a job name: `trivy-action`, inside security-scan.yml's
 * `security-scan` job, posts its own check run under that name. It is listed
 * because the ruleset sees a context called `Trivy` regardless of which
 * job produced it, and requiring it is what makes a Trivy finding block a merge.
 */
const REQUIRED_OUTSIDE_CI = new Set([
  'security-scan',
  'Trivy',
  'Check for committed artifacts',
  // semgrep.yml (workplan 0163 T5): one of its rules, run-shell-injection,
  // blocks, and the workflow has no `paths:` filter, so it reports on every
  // pull request. This set is the INTENT (WHAT THIS CANNOT DO, above), and
  // the ruleset that holds main's required checks lists `Semgrep` (GitHub
  // Actions as its source), as docs/testing.md's required-checks paragraph
  // says.
  'Semgrep',
  // security-scan.yml's image-gate (the owner's "Scan 2: a" of 2026-12-02,
  // workplan 0119): a pull request that changes an image fails on a finding a
  // release would refuse. One job of one name, `if: always()` on every pull
  // request, and the workflow has no `paths:` filter, so it is reported on
  // every pull request: green when nothing changed. The owner added
  // `image-gate` to the ruleset once the change that made it had merged
  // (their "6. Yes" of 2026-12-02).
  'image-gate',
  // hadolint.yml (workplan 0119, the owner's decisions of 2026-11-19): report
  // only first, blocking once the two Trigger.dev Dockerfiles had had their
  // pass, which alpha.18 removed. Since alpha.31 a finding neither EXCEPTIONS
  // nor KNOWN_FINDINGS explain fails the job `hadolint`, and the workflow has
  // no `paths:` filter, so it is reported on every pull request. The owner
  // added `hadolint` to the ruleset on 2026-12-12, with GitHub Actions as its
  // source.
  'hadolint',
  // schemathesis.yml (workplan 0178 T8, the owner's D4 (a) of 2026-11-26):
  // report only on main's nights first, and since 2026-12-19 on every pull
  // request, where an operation `ignored_auth` or `not_a_server_error` flags
  // fails the job `Schemathesis`. A dispatch fails on the same: one on a pull
  // request's branch reports under this name on the pull request's own
  // commit, and the ruleset matches a check by its name, so one reading has
  // to have one verdict. The workflow has no `paths:` filter, so it
  // is reported on every pull request. The INTENT again (WHAT THIS CANNOT DO,
  // above): the owner adds `Schemathesis` to the ruleset, with GitHub Actions
  // as its source, and until then a red one shows without stopping the merge.
  'Schemathesis',
]);

/**
 * Reported on every pull request and failing on a finding, so the ruleset
 * could require it, and nobody has decided that it should: the owner's to
 * say. Each with what it is and since when it could be. Decided, a name moves
 * to REQUIRED_OUTSIDE_CI, with the ruleset, docs/testing.md and ci.yml's
 * SCOPE comment.
 */
const COULD_BE_REQUIRED = new Map([
  // zizmor.yml (workplan 0119, 2026-11-20): zizmor over the workflows, where
  // any finding fails the job. Until 2026-12-23 its pull_request trigger had a
  // `paths:` filter (.github/** and action files), so it was in NOT_REQUIRABLE.
  [
    'zizmor',
    'zizmor.yml has no filter on its pull_request trigger since 2026-12-23, so it is reported on every pull ' +
      'request, in under half a minute, and any finding in a workflow, an action file or dependabot.yml fails it.',
  ],
]);

/**
 * Must NOT be required, each with the reason.
 *
 * These do not fail — they go UNREPORTED on some pull requests, which is worse.
 * A required context that is never reported leaves the pull request at
 * "Expected — waiting for status to be reported" with nothing queued in Actions
 * to explain it, and no amount of re-running fixes it.
 */
const NOT_REQUIRABLE = new Map([
  // images.yml's application images: one leg per image and platform since
  // 2026-12-06, `build (api, amd64)` to `build (worker, arm64)`, each on a
  // runner of its platform, and `publish` joining each image's two on main and
  // on a tag (one leg per image, `build (api)`, until then).
  [
    'build (${{ matrix.image }}, ${{ matrix.arch }})',
    'images.yml carries a `paths:` filter on its pull_request trigger, so on a PR ' +
      'touching none of those paths the workflow never runs and the context is never reported.',
  ],
  [
    'publish (${{ matrix.image }})',
    "images.yml runs this job off pull requests alone (`if: github.event_name != 'pull_request'`), " +
      "so on a pull request it is reported as skipped, and the workflow's `paths:` filter keeps it " +
      'off most pull requests altogether. Required, it would gate nothing; the build legs it joins are the check.',
  ],
  // nextcloud-second-major.yml (workplan 0119, Status of 2026-10-25). It runs on
  // a pull request only when that pull request changes how it runs, so most
  // never see it.
  [
    'DAV suites on the second Nextcloud major',
    'nextcloud-second-major.yml carries a `paths:` filter on its pull_request trigger (the leg ' +
      'itself, the integration setup, the suite finder), so on any other PR it is never reported; ' +
      'a red run is a finding about the other major, for the owner, not a merge gate.',
  ],
  // script-images.yml (#1675): builds an image a script builds for itself, on a
  // pull request that changes its directory, and on no other.
  [
    'Build (${{ matrix.context }})',
    'script-images.yml carries a `paths:` filter on its pull_request trigger (the directories ' +
      'of the images the scripts build), so on a PR touching none of them the workflow never ' +
      'runs and the context is never reported.',
  ],
  // images.yml's builds of deploy/compose/postgres (0146 T15, the review of
  // #1717), and of deploy/selfhost/postgres in the same job (T15b), on both
  // platforms since 2026-12-18 (workplan 0119; until then one amd64 leg,
  // `build (postgres)`): the same workflow and filter, and a matrix job,
  // which a skipped run reports under its unexpanded name.
  [
    'build (postgres, ${{ matrix.arch }})',
    'images.yml carries a `paths:` filter on its pull_request trigger (deploy/** among them), so on a ' +
      "PR touching none of those paths the workflow never runs and neither leg is reported. A PR " +
      "that moves either database's Dockerfile does run them, and E2E (managed) or E2E (self-hosted) builds the image anyway.",
  ],
  // images.yml's builds of deploy/compose/trigger.dev and supervisor (0146
  // T16), on both platforms: the same workflow and filter, and a matrix job,
  // which a skipped run reports under its unexpanded name.
  [
    'build (trigger, ${{ matrix.arch }})',
    'images.yml carries a `paths:` filter on its pull_request trigger (deploy/** among them), so on a ' +
      'PR touching none of those paths the workflow never runs and neither leg is reported. A Trigger.dev ' +
      'move touches deploy/compose, so its pull request does run them, red until the Dockerfiles are read again.',
  ],
  // images.yml's image-sboms job (SBOM-1, 0.2.0-alpha.20): it copies each
  // image's own SBOM onto the release, so it runs on a version tag and nowhere
  // else.
  [
    "attach the images' SBOMs to the release",
    'images.yml runs this job on a version tag alone (`if: startsWith(github.ref, ' +
      "'refs/tags/')`), so on a pull request it is reported as skipped, and the workflow's " +
      '`paths:` filter keeps it off most pull requests altogether. Required, it would gate nothing; ' +
      "Release's verify reads what it attaches.",
  ],
  // images.yml's build of deploy/compose/docker-socket-proxy (workplan 0119,
  // 2026-10-30): the same workflow, so the same `paths:` filter silences it.
  [
    'build (docker-socket-proxy)',
    'images.yml carries a `paths:` filter on its pull_request trigger (deploy/** among them), so on a ' +
      "PR touching none of those paths the workflow never runs and the context is never reported. A PR " +
      "that moves the proxy's Dockerfile or its files does run it, and E2E (managed) builds the image anyway.",
  ],
  // images.yml's build of deploy/compose/caddy (workplan 0119, 2026-10-31):
  // the same workflow, so the same `paths:` filter silences it.
  [
    'build (caddy)',
    'images.yml carries a `paths:` filter on its pull_request trigger (deploy/** among them), so on a ' +
      "PR touching none of those paths the workflow never runs and the context is never reported. A PR " +
      "that moves the TLS front's Dockerfile does run it, and E2E (managed) builds the image anyway.",
  ],
  // images.yml's builds of deploy/compose/redis (workplan 0119 §3 item 11,
  // 2026-11-07), on both platforms: the same workflow and filter, and a matrix
  // job, which a skipped run reports under its unexpanded name.
  [
    'build (redis, ${{ matrix.arch }})',
    'images.yml carries a `paths:` filter on its pull_request trigger (deploy/** among them), so on a ' +
      "PR touching none of those paths the workflow never runs and neither leg is reported. A PR " +
      "that moves Redis's Dockerfile does run them, and E2E (managed) builds the image anyway.",
  ],
  // images.yml's builds of deploy/compose/pgbouncer (workplan 0119, 2026-11-13),
  // on both platforms: the same workflow and filter, and a matrix job, which a
  // skipped run reports under its unexpanded name.
  [
    'build (pgbouncer, ${{ matrix.arch }})',
    'images.yml carries a `paths:` filter on its pull_request trigger (deploy/** among them), so on a ' +
      "PR touching none of those paths the workflow never runs and neither leg is reported. A PR " +
      "that moves the pooler's Dockerfile does run them, and E2E (managed) builds the image anyway.",
  ],
  // images.yml's builds of deploy/compose/nginx, the website's nginx (workplan
  // 0119, 2026-12-02), on both platforms: the same workflow and filter, and a
  // matrix job, which a skipped run reports under its unexpanded name.
  [
    'build (nginx, ${{ matrix.arch }})',
    'images.yml carries a `paths:` filter on its pull_request trigger (deploy/** among them), so on a ' +
      "PR touching none of those paths the workflow never runs and neither leg is reported. A PR " +
      "that moves the site's Dockerfile does run them, red until it is read again; no E2E brings www.yml up.",
  ],
  // images.yml's check of the tasks' base pin (workplan 0119 §3 item 13,
  // 2026-11-06): the same workflow, so the same `paths:` filter silences it.
  [
    'task-base pin',
    'images.yml carries a `paths:` filter on its pull_request trigger (apps/worker/trigger.config.ts among them), so on a ' +
      'PR touching none of those paths the workflow never runs and the context is never reported. A PR that moves ' +
      "the pin does run it, and E2E (managed) is dispatched on its branch, which deploys the tasks on that base.",
  ],
  // migration-locks.yml (workplan 0165): squawk over every migration, report
  // only, on the paths of the two chains.
  [
    'squawk (report only)',
    'migration-locks.yml reports and fails no pull request, whatever squawk finds, and carries a `paths:` filter on ' +
      'its pull_request trigger (the two migration chains, the workflow and its script), so on a PR touching none of ' +
      'those the context is never reported. Whether any rule ever blocks is the owner\'s decision (workplan 0165, D2).',
  ],
  // security-scan.yml's image jobs (0146 T8, scan half). Their `if:` runs them on
  // schedule and workflow_dispatch only, so a pull request reports them skipped,
  // the matrix job under its unexpanded name. The scan is report-only by design:
  // a finding never blocks a merge there, and the daily run is where a missing
  // report fails. A pull request's own image is gated by image-gate, above.
  ...['Images the stacks run', 'Image scan (${{ matrix.name }})', 'Image scan report'].map(
    (name): [string, string] => [
      name,
      'runs on schedule and workflow_dispatch only (its `if:`), so a pull request reports it ' +
        'skipped; the image scan is report-only and never gates a merge (0146 T8).',
    ],
  ),
  // The two jobs image-gate aggregates (2026-12-02): it fails when either does
  // not end as it should, so it carries their verdict under one name.
  [
    'Images this pull request changes',
    "its verdict is image-gate's, which fails whenever this list does not succeed; required as well, it " +
      'would only repeat that, under a second name the ruleset would have to keep in step.',
  ],
  [
    'Image scan of a changed image (${{ matrix.name }})',
    'a matrix job: a pull request that changes no image reports it skipped under its unexpanded name, and ' +
      "one that changes images reports one leg per image, under names nobody knows before the pull request. " +
      "image-gate carries their verdict under one name.",
  ],
]);

interface Job {
  readonly name?: string;
}

interface Workflow {
  readonly on?: unknown;
  readonly jobs?: Record<string, Job>;
}

const files = readdirSync(WORKFLOW_DIR).filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'));

/**
 * `on` is a YAML 1.1 boolean, so some parsers key this map under `true` rather
 * than the string. The `yaml` package's default (1.2 core) keeps it a string;
 * both are read so a parser default change surfaces as a real failure here
 * rather than as this test quietly finding no triggers and passing vacuously.
 */
function triggersOf(wf: Workflow): Record<string, unknown> {
  const on = wf.on ?? (wf as Record<string, unknown>)['true'];
  if (typeof on === 'string') return { [on]: {} };
  if (Array.isArray(on)) return Object.fromEntries(on.map((k) => [String(k), {}]));
  return (on ?? {}) as Record<string, unknown>;
}

/** A check name a workflow can report on a pull request, and how it got there. */
interface ProducedCheck {
  readonly workflow: string;
  readonly checkName: string;
  readonly pathsFiltered: boolean;
}

/**
 * The keys of a pull_request trigger that keep its workflow from running on
 * some pull requests: `paths:` and `paths-ignore:` by the files a change
 * touches, `types:` by the event's activity (a list without `synchronize`
 * misses every push to the branch). Any one of them can leave a required
 * check unreported. `branches:` has a guard of its own
 * (every-pr-gets-checked.unit.test.ts).
 */
export function silencedBy(pr: unknown): string[] {
  if (!pr || typeof pr !== 'object') return [];
  return ['paths', 'paths-ignore', 'types'].filter((key) => Object.hasOwn(pr, key));
}

const produced: ProducedCheck[] = [];
for (const file of files) {
  const wf = parse(readFileSync(WORKFLOW_DIR + file, 'utf8')) as Workflow;
  const triggers = triggersOf(wf);
  if (!('pull_request' in triggers)) continue;

  const pathsFiltered = silencedBy(triggers.pull_request).length > 0;

  for (const [key, job] of Object.entries(wf.jobs ?? {})) {
    produced.push({ workflow: file, checkName: job?.name ?? key, pathsFiltered });
  }
}

const fromCi = produced.filter((p) => p.workflow === 'ci.yml');
const fromElsewhere = produced.filter((p) => p.workflow !== 'ci.yml');

describe('every check a pull request can produce is classified', () => {
  it('parsed real workflows, with real jobs', () => {
    // The vacuity guard. Every assertion below is trivially true against an
    // empty list — a wrong directory, or a parser that stopped recognising the
    // `on:` key, would otherwise report perfect classification of nothing.
    expect(files.length, `no workflow files under ${WORKFLOW_DIR}`).toBeGreaterThan(3);
    expect(
      produced.map((p) => p.workflow),
      'no pull_request-triggered workflow found — check `on:` parsing',
    ).toContain('ci.yml');
    expect(fromCi.length, 'ci.yml parsed with almost no jobs').toBeGreaterThan(5);
    expect(fromElsewhere.length, 'no non-ci.yml PR checks found').toBeGreaterThan(0);
  });

  it('classifies every check produced outside ci.yml', () => {
    // ci.yml's own jobs are deliberately not checked here: `ci-complete`
    // aggregates them and the sibling test proves it. These are the ones no
    // aggregate can reach.
    const unclassified = fromElsewhere.filter(
      (p) => !REQUIRED_OUTSIDE_CI.has(p.checkName) && !COULD_BE_REQUIRED.has(p.checkName) && !NOT_REQUIRABLE.has(p.checkName),
    );

    expect(
      unclassified.map((p) => `${p.checkName} (${p.workflow})`),
      'these checks report on pull requests but are in none of the three lists, so nobody has ' +
        'decided whether a failure should block a merge:\n' +
        unclassified.map((p) => `  - ${p.checkName}  from ${p.workflow}`).join('\n') +
        '\nAdd each to REQUIRED_OUTSIDE_CI (and to the ruleset\'s required checks, and to the ' +
        'required-checks list in docs/testing.md), to COULD_BE_REQUIRED when that is the owner\'s to say, ' +
        'or to NOT_REQUIRABLE with a reason.',
    ).toEqual([]);
  });

  it('reads `paths:`, `paths-ignore:` and `types:` on a pull_request trigger as filters that can silence a check, and nothing else', () => {
    expect(silencedBy({ paths: ['docs/**'] })).toEqual(['paths']);
    expect(silencedBy({ 'paths-ignore': ['docs/**'] })).toEqual(['paths-ignore']);
    expect(silencedBy({ types: ['opened'] })).toEqual(['types']);
    expect(silencedBy({})).toEqual([]);
    expect(silencedBy(null)).toEqual([]);
    expect(silencedBy({ branches: ['main'] }), 'branches: has its own guard').toEqual([]);
  });

  it('never requires a check that a `paths:`, `paths-ignore:` or `types:` filter can silence', () => {
    // The mechanical rule behind NOT_REQUIRABLE, asserted rather than trusted:
    // a paths-filtered pull_request trigger means the workflow does not run at
    // all on some PRs, so its contexts are absent rather than red. Requiring one
    // deadlocks exactly the pull requests it does not apply to.
    const silenceable = produced.filter(
      (p) => p.pathsFiltered && REQUIRED_OUTSIDE_CI.has(p.checkName),
    );

    expect(
      silenceable.map((p) => `${p.checkName} (${p.workflow})`),
      'these are required but their workflow is paths-filtered, so they are ' +
        'unreported — not green — on a PR that touches none of those paths, and ' +
        'the ruleset would block it forever:\n' +
        silenceable.map((p) => `  - ${p.checkName}  from ${p.workflow}`).join('\n'),
    ).toEqual([]);
  });

  it('documents a reason for every check it refuses to require, and for every one it leaves to the owner', () => {
    // A bare "do not require this" is a note. The reason is what stops the next
    // person re-adding it, so an empty one is treated as an omission.
    for (const [list, reasons] of Object.entries({ NOT_REQUIRABLE, COULD_BE_REQUIRED })) {
      for (const [name, reason] of reasons) {
        expect(reason.length, `${list}['${name}'] has no reason`).toBeGreaterThan(40);
      }
    }
  });

  it('says a check could be required only when every pull request sees it, and holds it in no other list', () => {
    // The owner reads this list to decide. A name in it that a filter can
    // silence would hang the first pull request the filter leaves out.
    for (const name of COULD_BE_REQUIRED.keys()) {
      const makers = fromElsewhere.filter((p) => p.checkName === name);
      expect(makers.length, `no workflow outside ci.yml reports ${name} on a pull request`).toBeGreaterThan(0);
      expect(makers.filter((p) => p.pathsFiltered).map((p) => p.workflow), `${name} can go unreported`).toEqual([]);
      expect(REQUIRED_OUTSIDE_CI.has(name) || NOT_REQUIRABLE.has(name), `${name} is in two lists`).toBe(false);
    }
  });

  it('keeps the required-checks list in docs/testing.md in step', () => {
    // The doc is where a human configuring the ruleset actually looks. If
    // it and this file disagree, one of them is lying and there is no way to
    // tell which from the outside.
    //
    // Scoped to the paragraph that STATES the required set, not the whole file.
    // Searching the document at large passes on coincidence: `Trivy` also appears
    // in the CI-mapping bullet describing what security-scan.yml runs, so a
    // whole-file `includes` stayed green through a deliberate deletion of the
    // name from the required list. That is the vacuous-assertion failure this
    // repo keeps paying for, and it was caught here only by mutating the doc and
    // watching this test fail to notice.
    const doc = readFileSync(DOC_PATH, 'utf8');
    const marker = '**Required status checks**';
    const start = doc.indexOf(marker);

    expect(start, `docs/testing.md no longer contains "${marker}"`).toBeGreaterThan(-1);

    // split() always yields at least one element; ?? '' says so to the compiler.
    const paragraph = doc.slice(start).split('\n\n')[0] ?? '';
    const missing = [...REQUIRED_OUTSIDE_CI].filter((n) => !paragraph.includes(n));

    expect(
      missing,
      `these are required alongside ci-complete but are not named in the "${marker}" ` +
        'paragraph of docs/testing.md:\n' +
        missing.map((n) => `  - ${n}`).join('\n'),
    ).toEqual([]);
  });

  it("keeps the list in ci.yml's SCOPE comment in step", () => {
    // The other place a human configuring the ruleset looks: the comment
    // above `ci-complete` lists the checks to require beside it. One row per
    // check, `#   <name>  (<its workflow>…`, with its notes on the lines under
    // it, between the comment's `SCOPE:` and its `DO NOT REQUIRE`.
    const ci = readFileSync(WORKFLOW_DIR + 'ci.yml', 'utf8');
    const from = ci.indexOf('# SCOPE: ci.yml only.');
    const to = ci.indexOf('# DO NOT REQUIRE', from);
    expect(from, "ci.yml's comment above ci-complete no longer has its `SCOPE: ci.yml only.` list").toBeGreaterThan(-1);
    expect(to, "ci.yml's SCOPE list no longer ends at `DO NOT REQUIRE`").toBeGreaterThan(from);

    const listed = [...ci.slice(from, to).matchAll(/^ {2}# {3}(\S.*?) {2,}\(/gm)].map((m) => m[1]);
    const missing = [...REQUIRED_OUTSIDE_CI].filter((n) => !listed.includes(n));
    const extra = listed.filter((n) => !REQUIRED_OUTSIDE_CI.has(n ?? ''));

    expect(
      missing,
      "these are required alongside ci-complete but ci.yml's SCOPE comment does not list them:\n" +
        missing.map((n) => `  - ${n}`).join('\n'),
    ).toEqual([]);
    expect(extra, "ci.yml's SCOPE comment lists these as required, and REQUIRED_OUTSIDE_CI does not hold them").toEqual([]);
  });
});
