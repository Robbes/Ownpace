// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN IPHONE CHECK THAT SKIPPED ITSELF: the UI suite opens two pages as an iPhone where WebKit is
 * installed and skips them where it is not, so a run that lost WebKit would pass with no iPhone
 * opened (workplan 0145 T8 (c)).
 *
 * WebKit is installed on GitHub's runners and not on the self-hosted one, on which nothing new is
 * installed (0145 D3). A developer's machine may have none either. There the suite skips its iPhone
 * cases and says so in its output. On GitHub's runner that skip would be a hole nobody sees, because
 * the job is green either way. So `ci.yml` sets `UI_WEBKIT=required` there: the suite then launches
 * WebKit whatever is installed, and fails where it is missing.
 *
 * ASKED OF THE RUNNER, NOT OF THE EVENT. The first version asked for a pull request, on the plan's
 * word that a push runs on the self-hosted runner. Since 2026-11-08 a push runs on GitHub's too,
 * unless a switch turns it back, and the push run of `main` is the one a release reads. So no commit
 * a release is cut from would have opened an iPhone.
 *
 * ## What this holds
 *
 *  1. The step that runs `pnpm test:ui` has `UI_WEBKIT=required` on GitHub's runner and nothing on
 *     another, and the suite asks for that word.
 *  2. WebKit is installed before it, with its system packages, on GitHub's runner and on no other. A
 *     cache that held the browser does not skip the step: the packages are not in it. They come from
 *     Ubuntu's archive, and twice on 2026-12-23 that took over ten minutes, so a try has a limit of
 *     its own and is made again: three of four minutes fit in the job's twenty.
 *  3. The key of the browsers' cache names them, Chromium and WebKit on GitHub's runner and Chromium
 *     elsewhere. Under one key, a copy without WebKit would be a hit where it is needed, and WebKit
 *     would be downloaded on every run and never saved.
 *  4. No other step of any workflow installs WebKit, by its name or by naming no browser at all,
 *     which installs every one.
 *
 * Which runner a job gets is held by `a-merge-that-ran-beside-the-socket`: a pull request GitHub's,
 * always, and a push GitHub's while the switch is off. Each rule here is broken below on a copy of
 * the real files.
 */

import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const WORKFLOWS = '.github/workflows';
const CI = '.github/workflows/ci.yml';
const SUITE = 'test/ui/managed-ui.ui.test.ts';
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');

interface Step {
  readonly run?: string;
  readonly if?: unknown;
  readonly env?: Readonly<Record<string, unknown>>;
  readonly with?: Readonly<Record<string, unknown>>;
}

interface Workflow {
  readonly jobs?: Readonly<Record<string, { readonly steps?: ReadonlyArray<Step> }>>;
}

const ON_GITHUBS_RUNNER = "runner.environment == 'github-hosted'";

/** The one spelling of "this on GitHub's runner, that on another" ci.yml uses here. Another is not read, and fails. */
const EITHER = /\$\{\{ runner\.environment == 'github-hosted' && '([^']*)' \|\| '([^']*)' \}\}/;

/** What the first such expression in a value comes to, on GitHub's runner and on another. */
function either(value: unknown): { readonly githubs: string; readonly other: string } | undefined {
  const m = typeof value === 'string' ? EITHER.exec(value) : null;
  return m ? { githubs: m[1]!, other: m[2]! } : undefined;
}

/** The browsers a step installs with Playwright's own command: every one when it names none. `install-deps` installs none. */
function installs(step: Step): ReadonlyArray<string> {
  return [...(step.run ?? '').matchAll(/\bplaywright\S*[ \t]+install(?![\w-])([^\n;&|]*)/g)].flatMap((m) => {
    const named = m[1]!.split(/\s+/).filter((word) => word !== '' && !word.startsWith('-'));
    return named.length > 0 ? named : ['chromium', 'firefox', 'webkit'];
  });
}

/** Each way the iPhone cases could go unopened on GitHub's runner, or WebKit reach another machine. */
function problems(workflows: Readonly<Record<string, string>>, suite: string): string[] {
  const out: string[] = [];
  const every = Object.entries(workflows).flatMap(([file, text]) =>
    Object.entries((parseYaml(text) as Workflow).jobs ?? {}).flatMap(([job, { steps }]) =>
      (steps ?? []).map((step, i) => ({ job: `${file} job ${job}`, where: `${file} job ${job}, step ${i + 1}`, step })),
    ),
  );
  const ours = every.filter(({ job }) => job === `${CI} job ui-tests`);
  const runsIt = ours.findIndex(({ step }) => step.run?.trim() === 'pnpm test:ui');
  if (runsIt === -1) return [`${CI} job ui-tests has no step that runs \`pnpm test:ui\` alone`];

  const given: unknown = ours[runsIt]!.step.env?.['UI_WEBKIT'];
  const word = either(given);
  if (word?.githubs !== 'required') {
    out.push(`UI_WEBKIT is ${JSON.stringify(given)} where the suite runs, so on GitHub's runner a WebKit that is missing would be skipped, not refused`);
  }
  if (word && word.other !== '') out.push(`UI_WEBKIT is ${word.other} on the self-hosted runner too, which has no WebKit`);
  if (!suite.includes("process.env.UI_WEBKIT === 'required'")) out.push(`${SUITE} does not ask for UI_WEBKIT to be \`required\``);

  const installing = every.filter(({ step }) => installs(step).includes('webkit'));
  const mine = installing.find(({ job }) => job === `${CI} job ui-tests`);
  if (!mine) {
    out.push(`${CI} job ui-tests installs no WebKit`);
  } else {
    if (ours.indexOf(mine) > runsIt) out.push(`${mine.where} installs WebKit after the suite has run`);
    if (mine.step.if !== ON_GITHUBS_RUNNER) {
      out.push(`${mine.where} installs WebKit if ${JSON.stringify(mine.step.if ?? 'always')}, not on GitHub's runner whatever the event, and on no other`);
    }
    const packages = /^.*\binstall-deps webkit\b.*$/m.exec(mine.step.run ?? '')?.[0];
    if (packages === undefined) {
      out.push(`${mine.where} installs WebKit without its system packages`);
    } else if (!/\bfor try in 1 2 3; do\n/.test(mine.step.run ?? '') || !/\bsudo timeout -k 10 240 /.test(packages)) {
      out.push(`${mine.where} waits for WebKit's packages without a limit and a next try, so a slow archive ends the job before a test has run`);
    }
  }
  for (const { where } of installing.filter((s) => s !== mine)) out.push(`${where} installs WebKit too`);

  const cache = ours.find(({ step }) => String(step.with?.['path'] ?? '').includes('ms-playwright'));
  const named = either(cache?.step.with?.['key']);
  if (named?.githubs !== 'chromium-webkit' || named.other !== 'chromium') {
    out.push(`the browsers' cache is keyed ${JSON.stringify(cache?.step.with?.['key'])}, which does not name the browsers in it`);
  }
  return out;
}

const workflows = Object.fromEntries(
  readdirSync(join(ROOT, WORKFLOWS))
    .filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'))
    .sort()
    .map((f) => [`${WORKFLOWS}/${f}`, read(`${WORKFLOWS}/${f}`)]),
);
const suite = read(SUITE);

describe("the iPhone check cannot skip itself on GitHub's runner (0145 T8 (c))", () => {
  it('has its WebKit there, and there only, and fails without it', () => {
    expect(Object.keys(workflows)).toContain(CI);
    expect(problems(workflows, suite)).toEqual([]);
  });

  it.each([
    ['no word given to the suite', / {8}env:\n {10}UI_WEBKIT: .*\n/, '', /UI_WEBKIT is undefined where the suite runs/],
    ['another word', "&& 'required' || ''", "&& 'yes' || ''", /UI_WEBKIT is .* where the suite runs/],
    [
      'the word on a pull request only, as at first',
      /UI_WEBKIT: \$\{\{ runner\.environment == 'github-hosted'/,
      "UI_WEBKIT: ${{ github.event_name == 'pull_request'",
      /UI_WEBKIT is .* where the suite runs/,
    ],
    ['the word on the self-hosted runner too', "&& 'required' || ''", "&& 'required' || 'required'", /UI_WEBKIT is required on the self-hosted runner too/],
    ['no install', /node node_modules\/playwright-core\/cli\.js install webkit\n/, 'true\n', /installs no WebKit/],
    ['an install on every runner', / {8}if: runner\.environment == 'github-hosted'\n( {8}run: \|\n.*Acquire)/, '$1', /installs WebKit if "always"/],
    [
      'an install on a pull request only, as at first',
      /if: runner\.environment == 'github-hosted'(\n {8}run: \|\n.*Acquire)/,
      "if: github.event_name == 'pull_request'$1",
      /installs WebKit if .*pull_request/,
    ],
    [
      'an install that a cache hit skips',
      /(if: runner\.environment == 'github-hosted')(\n {8}run: \|\n.*Acquire)/,
      "$1 && steps.pw-cache.outputs.cache-hit != 'true'$2",
      /installs WebKit if .*cache-hit/,
    ],
    ['an install without the packages', 'cli.js install-deps webkit; then', 'cli.js --version; then', /without its system packages/],
    ['packages waited for without a limit', 'sudo timeout -k 10 240 "$(command -v node)"', 'sudo "$(command -v node)"', /without a limit and a next try/],
    ['packages asked for once', 'for try in 1 2 3; do', 'for try in 1; do', /without a limit and a next try/],
    ['a second one, that names no browser', 'cli.js install chromium', 'cli.js install', /installs WebKit too|installs WebKit if/],
    ['a cache keyed on the version alone', /key: ms-playwright-\$\{\{[^}]*\}\}-/, 'key: ms-playwright-', /does not name the browsers in it/],
  ] as const)('refuses %s', (_, from, to, says) => {
    const before = workflows[CI]!;
    const after = before.replace(from, to);
    expect(after, 'the mutation changed nothing').not.toBe(before);
    expect(problems({ ...workflows, [CI]: after }, suite).join('\n')).toMatch(says);
  });

  it('refuses WebKit in another workflow, and a suite that asks for another word', () => {
    const e2e = '.github/workflows/e2e.yml';
    const there = workflows[e2e]!.replace('cli.js install chromium', 'cli.js install chromium webkit');
    expect(there).not.toBe(workflows[e2e]);
    expect(problems({ ...workflows, [e2e]: there }, suite).join('\n')).toMatch(/e2e\.yml job .*, step \d+ installs WebKit too/);
    const asks = suite.replace("process.env.UI_WEBKIT === 'required'", "process.env.UI_WEBKIT === 'yes'");
    expect(asks).not.toBe(suite);
    expect(problems(workflows, asks).join('\n')).toMatch(/does not ask for UI_WEBKIT to be `required`/);
  });
});
