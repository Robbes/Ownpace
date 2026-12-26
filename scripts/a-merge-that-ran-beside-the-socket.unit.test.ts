// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MERGE THAT RAN BESIDE THE SOCKET: every push to `main` ran CI on the self-hosted runner, which
 * holds the Docker socket of the machine live and its testers' credentials are on (workplan 0132,
 * open question 1).
 *
 * Until 2026-11-08 every push to `main` ran the jobs of `.github/workflows/ci.yml` and
 * `.github/workflows/security-scan.yml` on the self-hosted runner. That runner holds the Docker
 * socket of the machine that runs `ownpace-live`, and from the first invitation live stores
 * testers' credentials. So every merge ran there at once, `pnpm install`'s lifecycle scripts
 * included, with whatever the merged change or a dependency it pulled in brought along: the path
 * workplan 0132 §4 calls a copy held by code, not by people. Open question 1 asked whether to move
 * the push jobs to GitHub's hosted runners for the alpha's weeks. The owner's answer, 2026-11-08:
 * yes, for every job that does not need the machine. None of these does.
 *
 * So a push runs them on GitHub's hosted arm64 runner, `ubuntu-24.04-arm`, the architecture live
 * runs on. ONE SWITCH TURNS IT BACK: the repository variable `CI_PUSH_ON_SELF_HOSTED`. Unset, or
 * anything but `true`, the push jobs stay on GitHub's runner; `true` sends them to the self-hosted
 * runner, as before. The nightlies that need the machine (`e2e.yml`, `e2e-managed.yml`,
 * `e2e-live-target.yml`) run `main` there on their schedules, as they did.
 *
 * ## What this holds
 *
 * Each by EVALUATING the workflows' own expressions, for every event, every ref a push trigger
 * admits and both states of the switch, so it holds what the files do and not how they spell it:
 *
 *  1. While the switch is on, nothing a push starts runs on the self-hosted runner, in any
 *     workflow: every leg of every job a push can start resolves to a GitHub-hosted runner.
 *  2. The jobs that ran on the machine take `ubuntu-24.04-arm` for a push to main, and the one
 *     variable set to `true` sends every one of them back to `self-hosted`. Turning it back after
 *     the alpha is that variable, not an edit.
 *  3. The switch moves nothing else: a pull request, the schedule, a dispatch and every other
 *     workflow resolve to the same runners in both states.
 *  4. A pull request never reaches the self-hosted runner, in any workflow, and no event but a
 *     push takes ci.yml's or security-scan.yml's jobs there, whatever the variable says. A
 *     dispatch runs a branch's code, and nobody has to have merged it.
 *  5. While the switch is on, a dispatch on a branch runs what a push to main runs, the same legs
 *     on the same runners (security-scan.yml's with `push_runner`, as its proof dispatch is sent),
 *     so a branch proves the push path before it merges. Its own pull request run cannot: that
 *     runs on the pull request's runners.
 *  6. Both workflows' headers name the switch, where somebody turning it back will look.
 *  7. A push to main runs each suite the way Release's preflight asks of it, leg for leg, in both
 *     states of the switch (2026-12-26). While the switch is on a push runs the unit tests in
 *     eight shards and the integration tests in three, as a pull request does, and the preflight
 *     takes a commit only when every one of them ran and passed (`REQUIRED_CI_JOBS`,
 *     scripts/release-preflight.mjs). The two lists are written in two files. A ninth shard in
 *     ci.yml alone is a leg no release asks about; one in the preflight alone refuses every
 *     commit, and is found at the next release. Here either fails in the change that makes it.
 *  8. Turned back to the machine, no job of a push runs there in more than one leg. A matrix
 *     multiplies work on the one box that also serves production: four copies of the unit tests
 *     there are what killed its workers in September (ci.yml, above the unit tests' worker cap).
 *  9. While the switch is on, every push to main has a concurrency group of its own, named after
 *     its commit (2026-12-26). In one group GitHub runs one build and keeps one waiting, and a
 *     newer arrival takes the waiting one's place: of four merges in ninety-one seconds, two were
 *     never built (ci.yml, above `concurrency:`), and the commit a release is cut on waited 18
 *     minutes for the build before it. Turned back, every push to a ref shares one group: the
 *     machine runs one build at a time. A pull request's commits share one group whatever the
 *     switch says, or a new commit could not cancel the run of the one before; and no dispatch
 *     is in a push's group, where it could take a waiting push run's place.
 *
 * ## How a job is read
 *
 * A job can run for an event when its `if:` can be true there (a condition it cannot decide, such
 * as another job's output, counts as yes) and every job it needs can run, unless its `if:` asks
 * for a status of its own. Where it runs is its `runs-on`, through its matrix where it names one:
 * a literal list, an expression, `include` and `exclude`. A runner is GitHub-hosted when it is one
 * label naming one of GitHub's images (`ubuntu-24.04`, `ubuntu-24.04-arm`, `windows-2025`).
 *
 * IT FAILS CLOSED. The evaluator below tracks every value an expression can take. A name it is not
 * given (another job's output, a variable other than the switch) can be anything, so a `runs-on`
 * that reads one can be the self-hosted runner, and is a failure; syntax it does not know throws.
 * A guard that shrugs at what it cannot read is the green tick over an unknown runner it exists to
 * prevent. Each failure below is proven by a mutation of the real files that must produce it.
 */

import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { INTEGRATION_SHARDS, REQUIRED_CI_JOBS, UNIT_SHARDS } from './release-preflight.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const WORKFLOW_DIR = join(ROOT, '.github/workflows');

/** The repository variable that turns the push jobs back to the self-hosted runner. */
const SWITCH = 'CI_PUSH_ON_SELF_HOSTED';
/** What the push jobs take while the switch is on. */
const PUSH_RUNNER = 'ubuntu-24.04-arm';
/** The jobs that ran on the machine for a push to main until 2026-11-08, by file. */
const MOVED: Readonly<Record<string, ReadonlyArray<string>>> = {
  'ci.yml': ['detect-changes', 'docs-hygiene', 'fixture-uuid-check', 'migration-lint', 'lint', 'unit-tests', 'ui-tests', 'integration-tests'],
  'security-scan.yml': ['security-scan'],
};
/** The inputs security-scan.yml's proof dispatch is sent with: the push's runner, no image legs. */
const PROOF_INPUTS: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  'ci.yml': {},
  'security-scan.yml': { push_runner: true, image_scans: false },
};
/** The switch's states. Unset and `false` are on; `true` turns the push jobs back. */
const ON: ReadonlyArray<{ readonly label: string; readonly value: string | null }> = [
  { label: `${SWITCH} unset`, value: null },
  { label: `${SWITCH}=false`, value: 'false' },
];
const OFF = { label: `${SWITCH}=true`, value: 'true' } as const;

// ── The workflows ────────────────────────────────────────────────────────────

interface Job {
  readonly name?: unknown;
  readonly 'runs-on'?: unknown;
  readonly if?: unknown;
  readonly needs?: unknown;
  readonly strategy?: { readonly matrix?: unknown };
}

interface Workflow {
  readonly file: string;
  readonly text: string;
  readonly on: Readonly<Record<string, unknown>>;
  readonly jobs: Readonly<Record<string, Job>>;
  readonly concurrency?: { readonly group?: unknown };
}

function parseWorkflow(file: string, text: string): Workflow {
  const doc = parseYaml(text) as { on?: unknown; jobs?: Record<string, Job>; concurrency?: { group?: unknown } } | null;
  const on = doc?.on;
  const triggers: Record<string, unknown> =
    typeof on === 'string' ? { [on]: null } : Array.isArray(on) ? Object.fromEntries(on.map((e: string) => [e, null])) : ((on as Record<string, unknown> | undefined) ?? {});
  return { file, text, on: triggers, jobs: doc?.jobs ?? {}, concurrency: doc?.concurrency };
}

function readWorkflows(): ReadonlyArray<Workflow> {
  return readdirSync(WORKFLOW_DIR)
    .filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'))
    .sort()
    .map((file) => parseWorkflow(file, readFileSync(join(WORKFLOW_DIR, file), 'utf8')));
}

// ── A reader for GitHub's expressions that keeps every value they can take ──
//
// A value is a JSON value or one of three unknowns: anything, something falsy, something truthy.
// `a && b` with an unknown `a` is either that falsy `a` or `b`; `a || b` is either that truthy `a`
// or `b`. So `matrix.context && 'ubuntu-24.04-arm' || 'ubuntu-24.04'`, with nothing known about the
// matrix, is exactly one of the two labels, and `vars.OTHER == 'true' && 'self-hosted' || ...` is
// either, which is how a runner that reads an unknown name fails. Strings compare without regard to
// case, as GitHub's do; mixed types compare as numbers.

const ANY = Symbol('any');
const FALSY = Symbol('falsy');
const TRUTHY = Symbol('truthy');
type Unknown = typeof ANY | typeof FALSY | typeof TRUTHY;
type Value = string | number | boolean | null | readonly unknown[] | { readonly [key: string]: unknown } | Unknown;

const isUnknown = (v: Value): v is Unknown => v === ANY || v === FALSY || v === TRUTHY;

type Node =
  | { readonly kind: 'literal'; readonly value: Value }
  | { readonly kind: 'name'; readonly path: string }
  | { readonly kind: 'call'; readonly name: string; readonly args: ReadonlyArray<Node> }
  | { readonly kind: 'not'; readonly arg: Node }
  | { readonly kind: 'and' | 'or' | '==' | '!='; readonly left: Node; readonly right: Node };

const TOKEN = /\s*(?:(!=|==|&&|\|\||[(),!])|'((?:[^']|'')*)'|(-?\d+(?:\.\d+)?)|([A-Za-z_][A-Za-z0-9_-]*(?:\.(?:[A-Za-z_][A-Za-z0-9_-]*|\*))*))/y;

function parseExpression(source: string): Node {
  const tokens: Array<{ kind: 'punct' | 'string' | 'number' | 'name'; text: string }> = [];
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < source.length && !/^\s*$/.test(source.slice(TOKEN.lastIndex))) {
    const at = TOKEN.lastIndex;
    const m = TOKEN.exec(source);
    if (!m) throw new Error(`cannot read \`${source.slice(at).trim()}\` in \`${source.trim()}\``);
    if (m[1] !== undefined) tokens.push({ kind: 'punct', text: m[1] });
    else if (m[2] !== undefined) tokens.push({ kind: 'string', text: m[2].replace(/''/g, "'") });
    else if (m[3] !== undefined) tokens.push({ kind: 'number', text: m[3] });
    else tokens.push({ kind: 'name', text: m[4]! });
  }
  let i = 0;
  const peek = () => tokens[i]?.text;
  const take = (want?: string) => {
    const t = tokens[i++];
    if (!t || (want !== undefined && t.text !== want)) throw new Error(`expected ${want ?? 'more'} in \`${source.trim()}\``);
    return t;
  };
  const or = (): Node => {
    let left = and();
    while (peek() === '||') {
      take();
      left = { kind: 'or', left, right: and() };
    }
    return left;
  };
  const and = (): Node => {
    let left = not();
    while (peek() === '&&') {
      take();
      left = { kind: 'and', left, right: not() };
    }
    return left;
  };
  const not = (): Node => {
    if (peek() === '!') {
      take();
      return { kind: 'not', arg: not() };
    }
    return compare();
  };
  const compare = (): Node => {
    const left = primary();
    const op = peek();
    if (op === '==' || op === '!=') {
      take();
      return { kind: op, left, right: primary() };
    }
    return left;
  };
  const primary = (): Node => {
    const t = take();
    if (t.kind === 'string') return { kind: 'literal', value: t.text };
    if (t.kind === 'number') return { kind: 'literal', value: Number(t.text) };
    if (t.kind === 'punct' && t.text === '(') {
      const inner = or();
      take(')');
      return inner;
    }
    if (t.kind === 'name') {
      if (t.text === 'true' || t.text === 'false') return { kind: 'literal', value: t.text === 'true' };
      if (t.text === 'null') return { kind: 'literal', value: null };
      if (peek() === '(') {
        take('(');
        const args: Node[] = [];
        if (peek() !== ')') {
          args.push(or());
          while (peek() === ',') {
            take();
            args.push(or());
          }
        }
        take(')');
        return { kind: 'call', name: t.text, args };
      }
      return { kind: 'name', path: t.text };
    }
    throw new Error(`unexpected \`${t.text}\` in \`${source.trim()}\``);
  };
  const node = or();
  if (i !== tokens.length) throw new Error(`cannot read past \`${peek()}\` in \`${source.trim()}\``);
  return node;
}

/** What is known when an expression is read: named values, and `undefined` for what is not. */
interface Context {
  readonly github: Readonly<Record<string, string>>;
  readonly vars: Readonly<Record<string, string | null>>;
  readonly inputs: Readonly<Record<string, unknown>>;
  /** The leg's matrix values, `{}` for a job with none, `ANY` while the matrix is unknown. */
  readonly matrix: Readonly<Record<string, unknown>> | typeof ANY;
}

/** The contexts GitHub offers a job's `if:`, `runs-on`, `name:` and `strategy:`; nothing else exists. */
const CONTEXTS = new Set(['github', 'vars', 'inputs', 'matrix', 'needs', 'strategy', 'secrets', 'env', 'runner', 'job', 'steps']);

function lookup(path: string, ctx: Context): Value {
  const [root, ...rest] = path.split('.');
  if (!CONTEXTS.has(root!)) throw new Error(`\`${path}\` names no context GitHub offers here`);
  const key = rest.join('.');
  if (root === 'github') return key in ctx.github ? ctx.github[key]! : ANY;
  if (root === 'vars') return key === SWITCH ? (ctx.vars[key] ?? null) : ANY;
  if (root === 'inputs') return rest.length === 1 ? ((ctx.inputs[key] as Value | undefined) ?? null) : ANY;
  if (root === 'matrix') {
    if (ctx.matrix === ANY || rest.length !== 1) return ANY;
    return (ctx.matrix[key] as Value | undefined) ?? null;
  }
  return ANY; // needs, steps, env, runner, ...: not known when a job is placed
}

/** GitHub's truthiness, with unknowns kept as such. */
function truth(v: Value): boolean | 'unknown' {
  if (v === TRUTHY) return true;
  if (v === FALSY) return false;
  if (v === ANY) return 'unknown';
  return !(v === false || v === null || v === '' || v === 0 || (typeof v === 'number' && Number.isNaN(v)));
}

function asNumber(v: Value): number {
  if (v === null) return 0;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'number') return v;
  if (typeof v === 'string') return v.trim() === '' ? 0 : Number(v);
  return Number.NaN;
}

/** GitHub's `==`: case-insensitive strings, otherwise both sides as numbers; objects by identity. */
function looseEqual(a: Value, b: Value): boolean {
  if (typeof a === 'string' && typeof b === 'string') return a.toLowerCase() === b.toLowerCase();
  if (typeof a === 'object' && a !== null) return a === b;
  if (typeof b === 'object' && b !== null) return false;
  if (a === null && b === null) return true;
  if (typeof a === typeof b) return a === b;
  return asNumber(a) === asNumber(b);
}

const keyOf = (v: Value): string => (v === ANY ? '\0any' : v === FALSY ? '\0falsy' : v === TRUTHY ? '\0truthy' : `${typeof v}:${JSON.stringify(v)}`);

function distinct(values: Iterable<Value>): Value[] {
  const seen = new Map<string, Value>();
  for (const v of values) seen.set(keyOf(v), v);
  if (seen.size > 256) throw new Error('an expression with more than 256 possible values: read it by hand');
  return [...seen.values()];
}

function product(sets: ReadonlyArray<ReadonlyArray<Value>>): Value[][] {
  let out: Value[][] = [[]];
  for (const set of sets) out = out.flatMap((prefix) => set.map((v): Value[] => [...prefix, v]));
  return out;
}

const asText = (v: Value): string => (typeof v === 'string' ? v : v === null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v));

function call(name: string, args: ReadonlyArray<Value>): Value {
  if (name === 'always') return true;
  if (['success', 'failure', 'cancelled', 'hashFiles'].includes(name)) return ANY;
  if (args.some(isUnknown)) return ANY;
  if (name === 'fromJSON' && args.length === 1 && typeof args[0] === 'string') return JSON.parse(args[0]) as Value;
  if (name === 'toJSON' && args.length === 1) return JSON.stringify(args[0]);
  if ((name === 'startsWith' || name === 'endsWith') && args.length === 2) {
    const [s, p] = args.map((a) => asText(a!).toLowerCase()) as [string, string];
    return name === 'startsWith' ? s.startsWith(p) : s.endsWith(p);
  }
  if (name === 'contains' && args.length === 2) {
    const [hay, needle] = args as [Value, Value];
    if (Array.isArray(hay)) return hay.some((h) => looseEqual(h as Value, needle));
    return asText(hay).toLowerCase().includes(asText(needle).toLowerCase());
  }
  if (name === 'format' && args.length >= 1) {
    return asText(args[0]!).replace(/\{(\d+)\}/g, (_, n: string) => asText(args[Number(n) + 1] ?? ''));
  }
  throw new Error(`\`${name}()\` with ${args.length} argument(s) is not a function this guard knows`);
}

function evaluateNode(node: Node, ctx: Context): Value[] {
  switch (node.kind) {
    case 'literal':
      return [node.value];
    case 'name':
      return [lookup(node.path, ctx)];
    case 'call':
      return distinct(product(node.args.map((a) => evaluateNode(a, ctx))).map((args) => call(node.name, args)));
    case 'not':
      return distinct(evaluateNode(node.arg, ctx).flatMap((v) => {
        const t = truth(v);
        return t === 'unknown' ? [true, false] : [!t];
      }));
    case '==':
    case '!=': {
      const out: Value[] = [];
      for (const [a, b] of product([evaluateNode(node.left, ctx), evaluateNode(node.right, ctx)])) {
        if (isUnknown(a!) || isUnknown(b!)) out.push(true, false);
        else out.push(looseEqual(a!, b!) === (node.kind === '=='));
      }
      return distinct(out);
    }
    case 'and':
    case 'or': {
      const out: Value[] = [];
      let right: Value[] | undefined;
      const rightValues = () => (right ??= evaluateNode(node.right, ctx));
      for (const v of evaluateNode(node.left, ctx)) {
        const t = truth(v);
        if (node.kind === 'and') {
          if (t === true) out.push(...rightValues());
          else if (t === false) out.push(v);
          else out.push(FALSY, ...rightValues());
        } else if (t === true) out.push(v);
        else if (t === false) out.push(...rightValues());
        else out.push(TRUTHY, ...rightValues());
      }
      return distinct(out);
    }
  }
}

/** A whole `${{ … }}` is its expression's values; text around expressions renders as text. */
function evaluate(field: unknown, ctx: Context): Value[] {
  if (typeof field !== 'string') return [field as Value];
  const whole = /^\s*\$\{\{([\s\S]*?)\}\}\s*$/.exec(field);
  if (whole && !whole[1]!.includes('}}')) return evaluateNode(parseExpression(whole[1]!), ctx);
  if (!field.includes('${{')) return [field];
  const parts = field.split(/(\$\{\{[\s\S]*?\}\})/);
  const sets = parts.map((p) => (p.startsWith('${{') ? evaluateNode(parseExpression(p.slice(3, -2)), ctx) : [p]));
  return distinct(product(sets).map((vs) => (vs.some(isUnknown) ? ANY : vs.map(asText).join(''))));
}

/** A job's `if:`, which GitHub reads as an expression with or without its `${{ }}`. */
function condition(field: unknown, ctx: Context): Value[] {
  if (typeof field === 'string' && !field.includes('${{')) return evaluateNode(parseExpression(field), ctx);
  return evaluate(field, ctx);
}

// ── Where a job runs ─────────────────────────────────────────────────────────

interface Scenario {
  readonly event: string;
  readonly ref: string;
  readonly inputs: Readonly<Record<string, unknown>>;
  readonly switchValue: string | null;
  /** The commit the run is of. Left out, `github.sha` is a value nothing is known of. */
  readonly sha?: string;
}

function contextFor(s: Scenario, matrix: Context['matrix'] = {}): Context {
  const tag = s.ref.startsWith('refs/tags/');
  const github: Record<string, string> = {
    event_name: s.event,
    ref: s.ref,
    ref_name: s.ref.replace(/^refs\/(heads|tags)\//, ''),
    ref_type: tag ? 'tag' : 'branch',
    repository: 'Robbes/Ownpace',
  };
  if (s.event === 'pull_request') Object.assign(github, { base_ref: 'main', head_ref: 'a-branch' });
  else Object.assign(github, { base_ref: '', head_ref: '' });
  if (s.sha !== undefined) github.sha = s.sha;
  return { github, vars: { [SWITCH]: s.switchValue }, inputs: s.event === 'workflow_dispatch' ? s.inputs : {}, matrix };
}

/** One way a job can run: its matrix values, its name as GitHub shows it, and every runner it can take. */
interface Leg {
  readonly name: string;
  readonly runners: ReadonlyArray<ReadonlyArray<string> | 'unknown'>;
}

const STATUS = /\b(always|failure|cancelled)\s*\(/;

function needsOf(job: Job): string[] {
  return job.needs === undefined ? [] : typeof job.needs === 'string' ? [job.needs] : (job.needs as string[]);
}

/** Can this job run in this scenario? An undecided `if:` can. */
function canRun(w: Workflow, name: string, s: Scenario, path: ReadonlyArray<string> = []): boolean {
  if (path.includes(name)) throw new Error(`${w.file}: needs go round in a circle at ${name}`);
  const job = w.jobs[name];
  if (!job) throw new Error(`${w.file}: a job needs ${name}, which is not defined`);
  const own = job.if === undefined ? [true] : condition(job.if, contextFor(s));
  if (!own.some((v) => truth(v) !== false)) return false;
  if (typeof job.if === 'string' && STATUS.test(job.if)) return true;
  return needsOf(job).every((n) => canRun(w, n, s, [...path, name]));
}

/** Every matrix combination GitHub would make of this definition, `include` and `exclude` applied. */
function combinations(def: Readonly<Record<string, unknown>>): Array<Record<string, unknown>> {
  const keys = Object.keys(def).filter((k) => k !== 'include' && k !== 'exclude');
  for (const k of keys) if (!Array.isArray(def[k])) throw new Error(`matrix key ${k} is not a list`);
  let combos: Array<Record<string, unknown>> = keys.length === 0 ? [] : product(keys.map((k) => def[k] as Value[])).map((vs) => Object.fromEntries(keys.map((k, i) => [k, vs[i]])));
  const exclude = (def.exclude ?? []) as Array<Record<string, unknown>>;
  combos = combos.filter((c) => !exclude.some((e) => Object.entries(e).every(([k, v]) => JSON.stringify(c[k]) === JSON.stringify(v))));
  for (const inc of (def.include ?? []) as Array<Record<string, unknown>>) {
    const original = new Set(keys);
    let added = false;
    combos = combos.map((c) => {
      if (Object.entries(inc).every(([k, v]) => !original.has(k) || JSON.stringify(c[k]) === JSON.stringify(v))) {
        added = true;
        return { ...c, ...inc };
      }
      return c;
    });
    if (!added) combos.push({ ...inc });
  }
  return combos;
}

/** The job's matrices: each possible definition's combinations, or one unknown leg. */
function matrices(job: Job, s: Scenario): Array<Context['matrix']> {
  const field = job.strategy?.matrix;
  if (field === undefined) return [{}];
  const ctx = contextFor(s);
  const definitions: Value[] =
    typeof field === 'string'
      ? evaluate(field, ctx)
      : product(Object.entries(field as Record<string, unknown>).map(([, v]) => evaluate(v, ctx))).map((vs) =>
          Object.fromEntries(Object.keys(field as Record<string, unknown>).map((k, i) => [k, vs[i]])),
        );
  const out: Array<Context['matrix']> = [];
  for (const def of definitions) {
    if (isUnknown(def) || typeof def !== 'object' || def === null || Array.isArray(def)) {
      out.push(ANY);
      continue;
    }
    if (Object.values(def).some((v) => isUnknown(v as Value) || (typeof v !== 'object' && v !== undefined))) {
      out.push(ANY);
      continue;
    }
    out.push(...combinations(def as Record<string, unknown>));
  }
  return out;
}

/** Every leg of a job in a scenario, with every runner each can take. */
function legsOf(w: Workflow, name: string, s: Scenario): Leg[] {
  const job = w.jobs[name]!;
  return matrices(job, s).map((matrix) => {
    const ctx = contextFor(s, matrix);
    const display = evaluate(job.name ?? name, ctx).map((v) => (isUnknown(v) ? '…' : asText(v)));
    const runners = distinct(evaluate(job['runs-on'], ctx)).map((v): ReadonlyArray<string> | 'unknown' => {
      if (typeof v === 'string') return [v];
      if (Array.isArray(v) && v.every((l) => typeof l === 'string')) return v as string[];
      return 'unknown';
    });
    return { name: display.join(' | '), runners };
  });
}

const HOSTED = /^(ubuntu|windows|macos)-(latest|\d[\w.-]*)$/;
const isHosted = (r: ReadonlyArray<string> | 'unknown') => r !== 'unknown' && r.length === 1 && HOSTED.test(r[0]!);
const reaches = (r: ReadonlyArray<string> | 'unknown', label: string) => r === 'unknown' || r.includes(label);
const show = (r: ReadonlyArray<string> | 'unknown') => (r === 'unknown' ? 'a runner it cannot tell' : `[${r.join(', ')}]`);

/** A sample ref for a branch or tag filter's pattern. */
const sample = (pattern: string) => pattern.replace(/\*\*/g, 'x').replace(/\*/g, '0.0.0');

/** Every push ref a workflow's push trigger admits, one sample per pattern. */
function pushRefs(w: Workflow): string[] {
  if (!('push' in w.on)) return [];
  const push = (w.on.push ?? {}) as { branches?: string[]; tags?: string[]; 'branches-ignore'?: unknown; 'tags-ignore'?: unknown };
  const hasBranches = push.branches !== undefined || push['branches-ignore'] !== undefined;
  const hasTags = push.tags !== undefined || push['tags-ignore'] !== undefined;
  const branches = push.branches ? push.branches.map(sample) : !hasTags || hasBranches ? ['main', 'a-branch'] : [];
  const tags = push.tags ? push.tags.map(sample) : !hasBranches || hasTags ? ['v0.0.0'] : [];
  return [...branches.map((b) => `refs/heads/${b}`), ...tags.map((t) => `refs/tags/${t}`)];
}

/** Every dispatch a workflow takes: each combination of its boolean and choice inputs. */
function dispatchInputs(w: Workflow): Array<Record<string, unknown>> {
  if (!('workflow_dispatch' in w.on)) return [];
  const declared = ((w.on.workflow_dispatch as { inputs?: Record<string, { type?: string; default?: unknown; options?: unknown[] }> } | null)?.inputs ?? {});
  const choices = Object.entries(declared).map(([k, d]) => {
    if (d.type === 'boolean') return [true, false].map((v) => [k, v] as const);
    if (d.type === 'choice' && Array.isArray(d.options)) return d.options.map((v) => [k, v] as const);
    return [[k, d.default ?? ''] as const];
  });
  return choices.reduce<Array<Record<string, unknown>>>((acc, set) => acc.flatMap((prefix) => set.map(([k, v]) => ({ ...prefix, [k]: v }))), [{}]);
}

/** Every way a workflow can start, for one state of the switch. */
function scenarios(w: Workflow, switchValue: string | null): Scenario[] {
  const out: Scenario[] = pushRefs(w).map((ref) => ({ event: 'push', ref, inputs: {}, switchValue }));
  if ('pull_request' in w.on) out.push({ event: 'pull_request', ref: 'refs/pull/1/merge', inputs: {}, switchValue });
  if ('schedule' in w.on) out.push({ event: 'schedule', ref: 'refs/heads/main', inputs: {}, switchValue });
  for (const inputs of dispatchInputs(w)) {
    for (const ref of ['refs/heads/main', 'refs/heads/a-branch']) out.push({ event: 'workflow_dispatch', ref, inputs, switchValue });
  }
  for (const event of Object.keys(w.on)) {
    if (!['push', 'pull_request', 'schedule', 'workflow_dispatch'].includes(event)) {
      throw new Error(`${w.file} starts on \`${event}\`, which this guard does not model: say where that event's jobs run, here`);
    }
  }
  return out;
}

const describeScenario = (s: Scenario) =>
  `${s.event === 'workflow_dispatch' ? `a dispatch on ${s.ref}${Object.keys(s.inputs).length ? ` with ${JSON.stringify(s.inputs)}` : ''}` : s.event === 'push' ? `a push to ${s.ref}` : `a ${s.event} run`}`;

/** The legs of every job that can run, keyed by job. */
function placement(w: Workflow, s: Scenario): Map<string, Leg[]> {
  const out = new Map<string, Leg[]>();
  for (const name of Object.keys(w.jobs)) if (canRun(w, name, s)) out.set(name, legsOf(w, name, s));
  return out;
}

const canonical = (legs: ReadonlyArray<Leg> | undefined) =>
  legs === undefined ? 'does not run' : legs.map((l) => `${l.name} on ${l.runners.map(show).join(' or ')}`).sort().join('; ');

// ── The properties, each a list of what is wrong ─────────────────────────────

/** 1. While the switch is on, nothing a push starts runs on the self-hosted runner. */
function pushStaysOffTheMachine(ws: ReadonlyArray<Workflow>): string[] {
  const problems: string[] = [];
  for (const w of ws) {
    for (const state of ON) {
      for (const s of scenarios(w, state.value).filter((x) => x.event === 'push')) {
        for (const [job, legs] of placement(w, s)) {
          for (const leg of legs) {
            const off = leg.runners.filter((r) => !isHosted(r));
            if (off.length > 0) {
              problems.push(`${w.file}: ${leg.name} (${job}) can run on ${off.map(show).join(' or ')} for ${describeScenario(s)} while ${state.label}`);
            }
          }
        }
      }
    }
  }
  return [...new Set(problems)];
}

/** 2. The jobs that ran on the machine take the push runner, and `true` sends every one back. */
function theSwitchTurnsThemBack(ws: ReadonlyArray<Workflow>): string[] {
  const problems: string[] = [];
  for (const [file, jobs] of Object.entries(MOVED)) {
    const w = ws.find((x) => x.file === file);
    if (!w) {
      problems.push(`${file} is gone, and with it ${jobs.length} job(s) this guard holds`);
      continue;
    }
    for (const job of jobs) {
      if (!w.jobs[job]) {
        problems.push(`${file}: ${job} is gone. If it was renamed, rename it in MOVED, so the switch still covers it`);
        continue;
      }
      const main: Scenario = { event: 'push', ref: 'refs/heads/main', inputs: {}, switchValue: null };
      for (const state of ON) {
        for (const leg of legsOf(w, job, { ...main, switchValue: state.value })) {
          if (!leg.runners.every((r) => r !== 'unknown' && r.length === 1 && r[0] === PUSH_RUNNER)) {
            problems.push(`${file}: ${leg.name} runs on ${leg.runners.map(show).join(' or ')} for a push to main while ${state.label}, not on ${PUSH_RUNNER}`);
          }
        }
      }
      for (const leg of legsOf(w, job, { ...main, switchValue: OFF.value })) {
        if (!leg.runners.every((r) => r !== 'unknown' && r.length === 1 && r[0] === 'self-hosted')) {
          problems.push(
            `${file}: ${leg.name} does not go back to the self-hosted runner when ${OFF.label}: it runs on ${leg.runners.map(show).join(' or ')} for a push to main, so turning the switch back would leave it behind`,
          );
        }
      }
    }
  }
  return problems;
}

/** 3. The switch moves nothing but a push of the jobs it covers, from the push runner to the machine. */
function theSwitchMovesNothingElse(ws: ReadonlyArray<Workflow>): string[] {
  const problems: string[] = [];
  for (const w of ws) {
    const [first, ...others] = ON.map((state) => scenarios(w, state.value).map((s) => placement(w, s)));
    const off = scenarios(w, OFF.value).map((s) => placement(w, s));
    scenarios(w, null).forEach((s, i) => {
      const jobs = new Set([...first![i]!.keys(), ...off[i]!.keys()]);
      for (const job of jobs) {
        const on = canonical(first![i]!.get(job));
        for (const [k, other] of others.entries()) {
          if (canonical(other[i]!.get(job)) !== on) problems.push(`${w.file}: ${job} runs differently for ${describeScenario(s)} under ${ON[0]!.label} and ${ON[k + 1]!.label}`);
        }
        const back = canonical(off[i]!.get(job));
        if (back === on) continue;
        const covered = s.event === 'push' && (MOVED[w.file] ?? []).includes(job);
        const swapped =
          covered &&
          (first![i]!.get(job) ?? []).every((l) => l.runners.every((r) => r !== 'unknown' && r.length === 1 && r[0] === PUSH_RUNNER)) &&
          (off[i]!.get(job) ?? []).every((l) => l.runners.every((r) => r !== 'unknown' && r.length === 1 && r[0] === 'self-hosted'));
        if (!swapped) problems.push(`${w.file}: ${job} moves with the switch for ${describeScenario(s)}: ${on} while it is on, ${back} when ${OFF.label}`);
      }
    });
  }
  return problems;
}

/** 4. No pull request reaches the machine, and nothing but a push takes these two files' jobs there. */
function nothingButAPushReachesTheMachine(ws: ReadonlyArray<Workflow>): string[] {
  const problems: string[] = [];
  for (const w of ws) {
    const covered = w.file in MOVED;
    for (const state of [...ON, OFF]) {
      for (const s of scenarios(w, state.value).filter((x) => x.event === 'pull_request' || (covered && x.event !== 'push'))) {
        for (const [job, legs] of placement(w, s)) {
          for (const leg of legs) {
            if (leg.runners.some((r) => reaches(r, 'self-hosted') || !isHosted(r))) {
              problems.push(`${w.file}: ${leg.name} (${job}) can run on ${leg.runners.map(show).join(' or ')} for ${describeScenario(s)} when ${state.label}`);
            }
          }
        }
      }
    }
  }
  return [...new Set(problems)];
}

/** 5. While the switch is on, a dispatch on a branch runs what a push to main runs, where it runs it. */
function aDispatchRunsWhatAPushRuns(ws: ReadonlyArray<Workflow>): string[] {
  const problems: string[] = [];
  for (const [file, inputs] of Object.entries(PROOF_INPUTS)) {
    const w = ws.find((x) => x.file === file);
    if (!w) continue;
    if (!('workflow_dispatch' in w.on)) {
      problems.push(`${file} has no workflow_dispatch trigger, so no branch can prove its push path before it merges`);
      continue;
    }
    for (const name of Object.keys(inputs)) {
      const declared = (w.on.workflow_dispatch as { inputs?: Record<string, unknown> } | null)?.inputs ?? {};
      if (!(name in declared)) problems.push(`${file}'s dispatch takes no input \`${name}\`, which its proof dispatch is sent with`);
    }
    for (const state of ON) {
      const push = placement(w, { event: 'push', ref: 'refs/heads/main', inputs: {}, switchValue: state.value });
      const dispatch = placement(w, { event: 'workflow_dispatch', ref: 'refs/heads/a-branch', inputs, switchValue: state.value });
      for (const job of new Set([...push.keys(), ...dispatch.keys()])) {
        const p = canonical(push.get(job));
        const d = canonical(dispatch.get(job));
        if (p !== d) problems.push(`${file}: ${job} for a dispatch on a branch (${d}) is not what a push to main runs (${p}), while ${state.label}`);
      }
    }
  }
  return problems;
}

/** 6. Both headers name the switch, and what turns it back. */
function theHeadersNameTheSwitch(ws: ReadonlyArray<Workflow>): string[] {
  const problems: string[] = [];
  for (const file of Object.keys(MOVED)) {
    const w = ws.find((x) => x.file === file);
    if (!w) continue;
    const header = w.text.slice(0, w.text.search(/^name:/m));
    if (!header.includes(`\`${SWITCH}\``) || !/`true`/.test(header)) {
      problems.push(`${file}'s header does not say that the repository variable \`${SWITCH}\`, set to \`true\`, turns the push jobs back`);
    }
  }
  return problems;
}

type Required = typeof REQUIRED_CI_JOBS;
/** A way to have run a suite, as the names of its legs, in order. */
const legNames = (way: string | ReadonlyArray<string>) => [way].flat().sort();
const sayLegs = (names: ReadonlyArray<string>) => (names.length === 0 ? 'nothing' : names.join(', '));

/** 7. A push to main runs each suite the way Release's preflight asks of it, in both states of the switch. */
function aPushRunsWhatReleaseReads(ws: ReadonlyArray<Workflow>, required: Required = REQUIRED_CI_JOBS): string[] {
  const w = ws.find((x) => x.file === 'ci.yml');
  if (!w) return [];
  const problems: string[] = [];
  const taken = new Map<number, Set<number>>();
  for (const state of [...ON, OFF]) {
    const push = placement(w, { event: 'push', ref: 'refs/heads/main', inputs: {}, switchValue: state.value });
    const jobs = [...push.entries()].map(([job, legs]) => ({ job, names: legs.map((l) => l.name).sort() }));
    required.forEach((entry, at) => {
      const ways = (Array.isArray(entry) ? entry : [entry]).map(legNames);
      const all = new Set(ways.flat());
      // The job this entry is about is the one a leg of it belongs to: its legs must be one whole way, and nothing more.
      const about = jobs.filter((j) => j.names.some((name) => all.has(name)));
      const which = ways.findIndex((way) => about.length === 1 && JSON.stringify(about[0]!.names) === JSON.stringify(way));
      if (which === -1) {
        const ran = about.length === 0 ? 'no job has a leg of that name' : about.map((j) => `${j.job} runs ${sayLegs(j.names)}`).join('; ');
        problems.push(`ci.yml: for a push to main while ${state.label}, Release's preflight asks for ${ways.map(sayLegs).join(', or for ')}, and ${ran}`);
      } else {
        taken.set(at, (taken.get(at) ?? new Set()).add(which));
      }
    });
  }
  // A way no push takes, in either state, is a name the preflight would accept and nothing runs under.
  required.forEach((entry, at) => {
    if (!Array.isArray(entry)) return;
    entry.forEach((way, which) => {
      if (taken.has(at) && !taken.get(at)!.has(which)) {
        problems.push(`Release's preflight takes ${sayLegs(legNames(way))}, which no push to main runs in either state of ${SWITCH}`);
      }
    });
  });
  return problems;
}

/** 8. Turned back to the machine, no job of a push runs there in more than one leg. */
function theMachineRunsEachJobOnce(ws: ReadonlyArray<Workflow>): string[] {
  const problems: string[] = [];
  for (const w of ws) {
    for (const s of scenarios(w, OFF.value).filter((x) => x.event === 'push')) {
      for (const [job, legs] of placement(w, s)) {
        const there = legs.filter((leg) => leg.runners.some((r) => reaches(r, 'self-hosted')));
        if (there.length > 1) {
          problems.push(`${w.file}: ${job} runs ${there.length} legs on the self-hosted runner for ${describeScenario(s)} while ${OFF.label}: ${sayLegs(there.map((l) => l.name))}`);
        }
      }
    }
  }
  return [...new Set(problems)];
}

/** Two commits, as `github.sha` names them. */
const FIRST = '1111111111111111111111111111111111111111';
const SECOND = '2222222222222222222222222222222222222222';

/** 9. While the switch is on every push to main has a group of its own; on the machine, and on a pull request, one is shared. */
function everyMergeHasARunOfItsOwn(ws: ReadonlyArray<Workflow>): string[] {
  const w = ws.find((x) => x.file === 'ci.yml');
  if (!w) return [];
  /** The one group a run is in, or why that cannot be told. */
  const groupOf = (s: Scenario): string => {
    const values = evaluate(w.concurrency?.group, contextFor(s));
    const [only] = values;
    if (values.length !== 1 || typeof only !== 'string' || only === '') {
      throw new Error(`for ${describeScenario(s)}, commit ${(s.sha ?? '?').slice(0, 7)}, the concurrency group is not one name this guard can tell`);
    }
    return only;
  };
  const problems: string[] = [];
  const run = (event: string, ref: string, sha: string, switchValue: string | null): Scenario => ({ event, ref, inputs: {}, switchValue, sha });
  try {
    for (const state of [...ON, OFF]) {
      const on = state !== OFF;
      const push = [FIRST, SECOND].map((sha) => groupOf(run('push', 'refs/heads/main', sha, state.value)));
      if (on && push[0] === push[1]) {
        problems.push(`ci.yml: two pushes to main share the concurrency group \`${push[0]}\` while ${state.label}: the second waits for the first, and a third takes its place`);
      }
      if (!on && push[0] !== push[1]) {
        problems.push(`ci.yml: two pushes to main have the groups \`${push[0]}\` and \`${push[1]}\` while ${state.label}: the machine would run both at once`);
      }
      const pull = [FIRST, SECOND].map((sha) => groupOf(run('pull_request', 'refs/pull/1/merge', sha, state.value)));
      if (pull[0] !== pull[1]) {
        problems.push(`ci.yml: two commits of one pull request have the groups \`${pull[0]}\` and \`${pull[1]}\` while ${state.label}: the new one cannot cancel the run of the one before`);
      }
      const other = groupOf(run('pull_request', 'refs/pull/2/merge', FIRST, state.value));
      if (other === pull[0]) problems.push(`ci.yml: two pull requests share the group \`${other}\` while ${state.label}: a push to one cancels the other's run`);
      // A dispatch on main at a commit a push run is of: in that run's group it could take a waiting run's place.
      const dispatch = [FIRST, SECOND].map((sha) => groupOf(run('workflow_dispatch', 'refs/heads/main', sha, state.value)));
      for (const group of dispatch) {
        if (push.includes(group) || pull.includes(group)) problems.push(`ci.yml: a dispatch on main is in the group \`${group}\` of another event's run while ${state.label}`);
      }
      if (pull.some((group) => push.includes(group))) problems.push(`ci.yml: a pull request and a push to main share a group while ${state.label}`);
    }
  } catch (e) {
    problems.push(`ci.yml: ${(e as Error).message}`);
  }
  return problems;
}

const ALL = (ws: ReadonlyArray<Workflow>) => [
  ...pushStaysOffTheMachine(ws),
  ...theSwitchTurnsThemBack(ws),
  ...theSwitchMovesNothingElse(ws),
  ...nothingButAPushReachesTheMachine(ws),
  ...aDispatchRunsWhatAPushRuns(ws),
  ...theHeadersNameTheSwitch(ws),
  ...aPushRunsWhatReleaseReads(ws),
  ...theMachineRunsEachJobOnce(ws),
  ...everyMergeHasARunOfItsOwn(ws),
];

// ── The real files ───────────────────────────────────────────────────────────

const REAL = readWorkflows();
const file = (name: string) => REAL.find((w) => w.file === name)!;

/** The workflows with one file's text changed, which must be a change. */
function mutated(name: string, change: (text: string) => string): ReadonlyArray<Workflow> {
  const before = file(name).text;
  const after = change(before);
  expect(after, `the mutation of ${name} changed nothing`).not.toBe(before);
  return REAL.map((w) => (w.file === name ? parseWorkflow(name, after) : w));
}

/** Replace `from` with `to` inside one job's block only. */
function inJob(job: string, from: string | RegExp, to: string): (text: string) => string {
  return (text) => {
    const start = text.indexOf(`\n  ${job}:\n`);
    expect(start, `no job ${job}`).toBeGreaterThan(-1);
    const next = text.slice(start + 1).search(/\n {2}[a-z][\w-]*:\n/);
    const end = next === -1 ? text.length : start + 1 + next;
    return text.slice(0, start) + text.slice(start, end).replace(from, to) + text.slice(end);
  };
}

const OLD_RUNS_ON = "runs-on: ${{ github.event_name == 'push' && 'self-hosted' || 'ubuntu-24.04' }}";
/** The shards of the unit tests and of the integration tests, as ci.yml's two matrices list them. */
const EIGHT = ['1', '2', '3', '4', '5', '6', '7', '8'];
const THREE = ['1', '2', '3'];
const RUNS_ON = /runs-on: \$\{\{[^\n]*\}\}/;

describe('a merge does not run beside the socket while the alpha lasts', () => {
  it('reads every workflow, and finds the two this is about', () => {
    expect(REAL.length, 'no workflow was read').toBeGreaterThan(10);
    for (const name of Object.keys(MOVED)) expect(REAL.map((w) => w.file)).toContain(name);
  });

  it('while the switch is on, nothing a push starts runs on the self-hosted runner, in any workflow', () => {
    expect(pushStaysOffTheMachine(REAL)).toEqual([]);
  });

  it('the jobs that ran on the machine take GitHub’s arm64 runner, and the one variable set to true sends every one back', () => {
    expect(theSwitchTurnsThemBack(REAL)).toEqual([]);
  });

  it('the switch moves nothing else: no other event, job or workflow', () => {
    expect(theSwitchMovesNothingElse(REAL)).toEqual([]);
  });

  it('a pull request never reaches the self-hosted runner, and only a push takes these two files there', () => {
    expect(nothingButAPushReachesTheMachine(REAL)).toEqual([]);
  });

  it('a dispatch on a branch runs what a push to main runs, on the same runners, so it can prove the push path', () => {
    expect(aDispatchRunsWhatAPushRuns(REAL)).toEqual([]);
  });

  it('both headers name the switch', () => {
    expect(theHeadersNameTheSwitch(REAL)).toEqual([]);
  });

  it('a push to main runs each suite the way Release’s preflight asks of it, in both states of the switch', () => {
    expect(aPushRunsWhatReleaseReads(REAL)).toEqual([]);
  });

  it('turned back to the machine, no job of a push runs there in more than one leg', () => {
    expect(theMachineRunsEachJobOnce(REAL)).toEqual([]);
  });

  it('while the switch is on every merge has a run of its own; on the machine, and for a pull request’s commits, one group is shared', () => {
    expect(everyMergeHasARunOfItsOwn(REAL)).toEqual([]);
    // The groups themselves, as the real file gives them: what the property compares.
    const group = (event: string, ref: string, sha: string, switchValue: string | null) =>
      evaluate(file('ci.yml').concurrency?.group, contextFor({ event, ref, inputs: {}, switchValue, sha }));
    expect(group('push', 'refs/heads/main', FIRST, null)).toEqual([`ci-refs/heads/main-${FIRST}`]);
    expect(group('push', 'refs/heads/main', SECOND, 'false')).toEqual([`ci-refs/heads/main-${SECOND}`]);
    expect(group('push', 'refs/heads/main', FIRST, 'true')).toEqual(['ci-refs/heads/main']);
    expect(group('push', 'refs/tags/v0.0.0', FIRST, null)).toEqual([`ci-refs/tags/v0.0.0-${FIRST}`]);
    expect(group('pull_request', 'refs/pull/1/merge', FIRST, null)).toEqual(['ci-refs/pull/1/merge']);
    expect(group('workflow_dispatch', 'refs/heads/main', FIRST, null)).toEqual(['ci-dispatch-refs/heads/main']);
  });

  it('reads the real push path as it is meant: each suite in its shards on arm64, once on the machine, Release’s names included', () => {
    const push = placement(file('ci.yml'), { event: 'push', ref: 'refs/heads/main', inputs: {}, switchValue: null });
    expect(canonical(push.get('unit-tests'))).toBe(EIGHT.map((shard) => `unit-tests (${shard}) on [${PUSH_RUNNER}]`).join('; '));
    expect(canonical(push.get('integration-tests'))).toBe(THREE.map((shard) => `integration-tests (${PUSH_RUNNER}, ${shard}) on [${PUSH_RUNNER}]`).join('; '));
    expect([UNIT_SHARDS, INTEGRATION_SHARDS], 'the preflight counts the legs it asks for').toEqual([EIGHT.length, THREE.length]);
    expect(canonical(push.get('ci-complete'))).toBe('ci-complete on [ubuntu-24.04]');
    expect(push.has('commit-convention')).toBe(false);
    const back = placement(file('ci.yml'), { event: 'push', ref: 'refs/heads/main', inputs: {}, switchValue: 'true' });
    expect(canonical(back.get('unit-tests'))).toBe('unit-tests (all) on [self-hosted]');
    expect(canonical(back.get('integration-tests'))).toBe('integration-tests (self-hosted) on [self-hosted]');
    const pr = placement(file('ci.yml'), { event: 'pull_request', ref: 'refs/pull/1/merge', inputs: {}, switchValue: 'true' });
    expect(canonical(pr.get('integration-tests')), 'both architectures, each split over three runners (2026-12-23)').toBe(
      ['ubuntu-24.04', 'ubuntu-24.04-arm'].flatMap((runner) => ['1', '2', '3'].map((shard) => `integration-tests (${runner}, ${shard}) on [${runner}]`)).join('; '),
    );
    expect(pr.get('unit-tests')?.map((l) => l.name).sort()).toEqual(['1', '2', '3', '4', '5', '6', '7', '8'].map((shard) => `unit-tests (${shard})`));
    const scan = placement(file('security-scan.yml'), { event: 'push', ref: 'refs/tags/v0.0.0', inputs: {}, switchValue: null });
    expect(canonical(scan.get('security-scan')), 'a tag’s scan makes the release page, on the runner it always had').toBe('security-scan on [ubuntu-24.04]');
    const release = placement(file('security-scan.yml'), {
      event: 'workflow_dispatch',
      ref: 'refs/heads/release-gate/v0.0.0',
      inputs: { image_scans: false, push_runner: false },
      switchValue: null,
    });
    expect(canonical(release.get('security-scan')), 'Release’s dispatches keep ubuntu-24.04').toBe('security-scan on [ubuntu-24.04]');
  });
});

describe('each failure is one this guard reports (mutations of the real files)', () => {
  it('a push job sent back to the machine by its own expression, not by the switch', () => {
    const ws = mutated('ci.yml', inJob('lint', RUNS_ON, OLD_RUNS_ON));
    expect(pushStaysOffTheMachine(ws)).toContain(`ci.yml: lint (lint) can run on [self-hosted] for a push to refs/heads/main while ${SWITCH} unset`);
  });

  it('a matrix leg on the machine for a push', () => {
    const ws = mutated('ci.yml', inJob('integration-tests', /runner: \$\{\{[^\n]*\}\}/, `runner: \${{ github.event_name == 'push' && fromJSON('["self-hosted"]') || fromJSON('["ubuntu-24.04","ubuntu-24.04-arm"]') }}`));
    expect(pushStaysOffTheMachine(ws)).toContain(
      `ci.yml: integration-tests (self-hosted, 1) (integration-tests) can run on [self-hosted] for a push to refs/tags/v0.0.0 while ${SWITCH}=false`,
    );
  });

  it('a new workflow whose push job runs on the machine', () => {
    const extra = parseWorkflow(
      'deploy-on-merge.yml',
      'name: Deploy\non:\n  push:\n    branches: [main]\njobs:\n  deploy:\n    runs-on: [self-hosted, linux, arm64]\n    steps:\n      - run: true\n',
    );
    expect(pushStaysOffTheMachine([...REAL, extra])).toContain(
      `deploy-on-merge.yml: deploy (deploy) can run on [self-hosted, linux, arm64] for a push to refs/heads/main while ${SWITCH} unset`,
    );
  });

  it('a runner nobody can tell, and another variable read beside the switch, fail closed', () => {
    const unknown = mutated('ci.yml', inJob('docs-hygiene', RUNS_ON, 'runs-on: ${{ needs.detect-changes.outputs.runner }}'));
    expect(pushStaysOffTheMachine(unknown)).toContain(
      `ci.yml: docs-hygiene (docs-hygiene) can run on a runner it cannot tell for a push to refs/heads/main while ${SWITCH} unset`,
    );
    const other = mutated('ci.yml', inJob('lint', RUNS_ON, "runs-on: ${{ vars.LINT_ON_SELF_HOSTED == 'true' && 'self-hosted' || 'ubuntu-24.04-arm' }}"));
    expect(pushStaysOffTheMachine(other)).toContain(`ci.yml: lint (lint) can run on [self-hosted] for a push to refs/heads/main while ${SWITCH} unset`);
  });

  it('a push job pinned to GitHub’s runner, which the switch would leave behind', () => {
    const ws = mutated('ci.yml', inJob('ui-tests', RUNS_ON, `runs-on: ${PUSH_RUNNER}`));
    expect(pushStaysOffTheMachine(ws)).toEqual([]);
    expect(theSwitchTurnsThemBack(ws)).toEqual([
      `ci.yml: ui-tests does not go back to the self-hosted runner when ${SWITCH}=true: it runs on [${PUSH_RUNNER}] for a push to main, so turning the switch back would leave it behind`,
    ]);
  });

  it('the switch misspelt in one file', () => {
    const ws = mutated('security-scan.yml', (t) => t.replaceAll(`vars.${SWITCH}`, 'vars.CI_PUSH_ON_SELFHOSTED'));
    expect(theSwitchTurnsThemBack(ws)).toContain(
      `security-scan.yml: security-scan does not go back to the self-hosted runner when ${SWITCH}=true: it runs on [self-hosted] or [${PUSH_RUNNER}] for a push to main, so turning the switch back would leave it behind`,
    );
  });

  it('a pull request the switch would send to the machine', () => {
    const ws = mutated('ci.yml', inJob('docs-hygiene', RUNS_ON, `runs-on: \${{ vars.${SWITCH} == 'true' && 'self-hosted' || github.event_name != 'pull_request' && '${PUSH_RUNNER}' || 'ubuntu-24.04' }}`));
    expect(nothingButAPushReachesTheMachine(ws)).toContain(`ci.yml: docs-hygiene (docs-hygiene) can run on [self-hosted] for a pull_request run when ${SWITCH}=true`);
    expect(theSwitchMovesNothingElse(ws)).toContain(
      `ci.yml: docs-hygiene moves with the switch for a pull_request run: docs-hygiene on [ubuntu-24.04] while it is on, docs-hygiene on [self-hosted] when ${SWITCH}=true`,
    );
  });

  it('a dispatch the switch would send to the machine', () => {
    const ws = mutated('ci.yml', inJob('detect-changes', RUNS_ON, `runs-on: \${{ github.event_name != 'pull_request' && vars.${SWITCH} == 'true' && 'self-hosted' || github.event_name != 'pull_request' && '${PUSH_RUNNER}' || 'ubuntu-24.04' }}`));
    expect(nothingButAPushReachesTheMachine(ws)).toContain(
      `ci.yml: detect-changes (detect-changes) can run on [self-hosted] for a dispatch on refs/heads/a-branch when ${SWITCH}=true`,
    );
  });

  it('a dispatch that runs the suite once where a push runs it in shards', () => {
    const ws = mutated('ci.yml', inJob('unit-tests', `shard: \${{ github.event_name == 'push' && vars.${SWITCH} == 'true' &&`, "shard: ${{ github.event_name != 'pull_request' &&"));
    expect(aDispatchRunsWhatAPushRuns(ws)).toEqual([]);
    const once = mutated('ci.yml', inJob('unit-tests', `shard: \${{ github.event_name == 'push' && vars.${SWITCH} == 'true' &&`, "shard: ${{ github.event_name == 'workflow_dispatch' &&"));
    expect(aDispatchRunsWhatAPushRuns(once)).toContain(
      `ci.yml: unit-tests for a dispatch on a branch (unit-tests (all) on [${PUSH_RUNNER}]) is not what a push to main runs (${EIGHT.map((shard) => `unit-tests (${shard}) on [${PUSH_RUNNER}]`).join('; ')}), while ${SWITCH} unset`,
    );
  });

  const SHARDS_OF = (job: string, list: ReadonlyArray<string>) => inJob(job, `fromJSON('${JSON.stringify(list)}') }}`, `fromJSON('${JSON.stringify([...list, String(list.length + 1)])}') }}`);
  const asked = (legs: string, ran: string) => `ci.yml: for a push to main while ${SWITCH} unset, Release's preflight asks for ${legs}, and ${ran}`;
  const UNIT_WAYS = `${EIGHT.map((shard) => `unit-tests (${shard})`).join(', ')}, or for unit-tests (all)`;
  const INTEGRATION_WAYS = `${THREE.map((shard) => `integration-tests (${PUSH_RUNNER}, ${shard})`).join(', ')}, or for integration-tests (self-hosted)`;

  it('a ninth shard of the unit tests that no release asks about', () => {
    const found = aPushRunsWhatReleaseReads(mutated('ci.yml', SHARDS_OF('unit-tests', EIGHT)));
    expect(found).toContain(asked(UNIT_WAYS, `unit-tests runs ${[...EIGHT, '9'].map((shard) => `unit-tests (${shard})`).join(', ')}`));
    // The machine's one leg is untouched by it, so that state has nothing to say.
    expect(found.filter((line) => line.includes(OFF.label))).toEqual([]);
  });

  it('a fourth shard of the integration tests, and a leg under a name the preflight does not know', () => {
    expect(aPushRunsWhatReleaseReads(mutated('ci.yml', SHARDS_OF('integration-tests', THREE)))).toContain(
      asked(INTEGRATION_WAYS, `integration-tests runs ${[...THREE, '4'].map((shard) => `integration-tests (${PUSH_RUNNER}, ${shard})`).join(', ')}`),
    );
    const renamed = mutated('ci.yml', inJob('integration-tests', "format('{0}, {1}', matrix.runner, matrix.shard)", "format('{0} {1}', matrix.runner, matrix.shard)"));
    expect(aPushRunsWhatReleaseReads(renamed)).toContain(asked(INTEGRATION_WAYS, 'no job has a leg of that name'));
  });

  it('a preflight that asks for a shard ci.yml does not run, or for one fewer than it runs', () => {
    const with_ = (unit: ReadonlyArray<string>): Required => REQUIRED_CI_JOBS.map((entry, at) => (at === 1 ? [unit.map((shard) => `unit-tests (${shard})`), 'unit-tests (all)'] : entry));
    expect(REQUIRED_CI_JOBS[1], 'the unit tests are the second entry').toEqual([EIGHT.map((shard) => `unit-tests (${shard})`), 'unit-tests (all)']);
    expect(aPushRunsWhatReleaseReads(REAL, with_(EIGHT))).toEqual([]);
    for (const list of [[...EIGHT, '9'], EIGHT.slice(0, 7)]) {
      const found = aPushRunsWhatReleaseReads(REAL, with_(list));
      expect(found.some((line) => line.includes(`while ${SWITCH} unset`) && line.endsWith(`unit-tests runs ${EIGHT.map((shard) => `unit-tests (${shard})`).join(', ')}`)), found.join('\n')).toBe(true);
    }
  });

  it('a way the preflight takes and no push runs: the one arm64 leg a push ran until 2026-12-26', () => {
    const old: Required = REQUIRED_CI_JOBS.map((entry, at) => (at === 3 ? [...(entry as ReadonlyArray<string | ReadonlyArray<string>>), `integration-tests (${PUSH_RUNNER})`] : entry));
    expect(aPushRunsWhatReleaseReads(REAL, old)).toEqual([
      `Release's preflight takes integration-tests (${PUSH_RUNNER}), which no push to main runs in either state of ${SWITCH}`,
    ]);
  });

  const GROUP = /group: ci-[^\n]*\n/;
  const group = (to: string) => mutated('ci.yml', (text) => text.replace(GROUP, `group: ${to}\n`));

  it('one group for every push to main, as it was until 2026-12-26', () => {
    const before = group("ci-${{ github.event_name == 'workflow_dispatch' && 'dispatch-' || '' }}${{ github.ref }}");
    expect(everyMergeHasARunOfItsOwn(before)).toEqual(
      ON.map((state) => `ci.yml: two pushes to main share the concurrency group \`ci-refs/heads/main\` while ${state.label}: the second waits for the first, and a third takes its place`),
    );
  });

  it('a group of its own for every commit, on the machine and on a pull request too', () => {
    const found = everyMergeHasARunOfItsOwn(group('ci-${{ github.ref }}-${{ github.sha }}'));
    expect(found).toContain(`ci.yml: two pushes to main have the groups \`ci-refs/heads/main-${FIRST}\` and \`ci-refs/heads/main-${SECOND}\` while ${OFF.label}: the machine would run both at once`);
    expect(found).toContain(
      `ci.yml: two commits of one pull request have the groups \`ci-refs/pull/1/merge-${FIRST}\` and \`ci-refs/pull/1/merge-${SECOND}\` while ${SWITCH} unset: the new one cannot cancel the run of the one before`,
    );
    expect(found.some((line) => line.startsWith('ci.yml: a dispatch on main is in the group')), 'a dispatch at a pushed commit is in that push’s group').toBe(true);
  });

  it('a group that names the commit and not the ref, the event or the pull request', () => {
    const found = everyMergeHasARunOfItsOwn(group("ci-${{ github.event_name == 'push' && github.sha || 'other' }}"));
    expect(found).toContain(`ci.yml: two pull requests share the group \`ci-other\` while ${SWITCH} unset: a push to one cancels the other's run`);
    expect(found).toContain(`ci.yml: two pushes to main have the groups \`ci-${FIRST}\` and \`ci-${SECOND}\` while ${OFF.label}: the machine would run both at once`);
  });

  it('a group this guard cannot tell: the switch misspelt, another name read, or none at all', () => {
    const real = String(file('ci.yml').concurrency?.group);
    expect(real).toContain(`vars.${SWITCH} != 'true'`);
    for (const to of [real.replace(`vars.${SWITCH}`, 'vars.CI_PUSH_SELF_HOSTED'), 'ci-${{ github.ref }}-${{ github.run_id }}', "''"]) {
      const found = everyMergeHasARunOfItsOwn(group(to));
      expect(found, to).toHaveLength(1);
      expect(found[0], to).toMatch(/^ci\.yml: for a push to refs\/heads\/main, commit 1111111, the concurrency group is not one name this guard can tell$/);
    }
  });

  it('a suite in shards on the machine, where the switch should have left one leg', () => {
    const always = inJob('unit-tests', `shard: \${{ github.event_name == 'push' && vars.${SWITCH} == 'true' && fromJSON('["all"]') || `, 'shard: ${{ ');
    const ws = mutated('ci.yml', always);
    expect(theMachineRunsEachJobOnce(ws)).toContain(
      `ci.yml: unit-tests runs 8 legs on the self-hosted runner for a push to refs/heads/main while ${OFF.label}: ${EIGHT.map((shard) => `unit-tests (${shard})`).join(', ')}`,
    );
    // To the preflight eight shards are the suite wherever they ran, so what it has to say is that its other way is now nobody's.
    expect(aPushRunsWhatReleaseReads(ws)).toEqual([`Release's preflight takes unit-tests (all), which no push to main runs in either state of ${SWITCH}`]);
  });

  it('a scan dispatch that cannot take the push’s runner, and a workflow nobody can dispatch', () => {
    const scan = mutated('security-scan.yml', (t) => t.replace(' || inputs.push_runner)', ')'));
    expect(aDispatchRunsWhatAPushRuns(scan)).toContain(
      `security-scan.yml: security-scan for a dispatch on a branch (security-scan on [ubuntu-24.04]) is not what a push to main runs (security-scan on [${PUSH_RUNNER}]), while ${SWITCH} unset`,
    );
    const ci = mutated('ci.yml', (t) => t.replace(/\n {2}workflow_dispatch:\n/, '\n'));
    expect(aDispatchRunsWhatAPushRuns(ci)).toContain('ci.yml has no workflow_dispatch trigger, so no branch can prove its push path before it merges');
  });

  it('a header that no longer says how to turn it back', () => {
    const ws = mutated('ci.yml', (t) => t.replace(/^(# [^\n]*)`CI_PUSH_ON_SELF_HOSTED`/m, '$1`A_SWITCH`'));
    expect(theHeadersNameTheSwitch(ws)).toEqual([
      `ci.yml's header does not say that the repository variable \`${SWITCH}\`, set to \`true\`, turns the push jobs back`,
    ]);
  });

  it('syntax the reader does not know throws, rather than passing', () => {
    const ws = mutated('ci.yml', inJob('lint', RUNS_ON, "runs-on: ${{ github.event_name >= 'push' && 'self-hosted' || 'ubuntu-24.04' }}"));
    expect(() => ALL(ws)).toThrow(/cannot read/);
  });
});
