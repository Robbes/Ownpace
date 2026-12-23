#!/usr/bin/env node
// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * SHELLCHECK OVER EVERY SHELL SCRIPT AND WORKFLOW STEP, AGAINST A LIST OF WHAT
 * IT FINDS TODAY (2026-12-23).
 *
 * The scripts in `deploy/` run as root on a machine that holds people's data,
 * and until then nothing linted them: ESLint reads no `.sh`, and
 * `nothing-ever-parsed-the-bring-up` asks only whether each one parses. So
 * ci.yml's `deploy-files` job runs this with the ShellCheck GitHub's hosted
 * Ubuntu image carries, over
 *   - every shell script git lists: a name that ends in `.sh` or `.bash`, or a
 *     first line that names a shell (`shellScripts`);
 *   - every `run:` block of the workflows that bash runs (`runBlocks`), a
 *     `${{ … }}` in it read as a word, since GitHub fills it in first. A step
 *     with another `shell:` is left out.
 *
 * THE LIST, NOT AN IGNORE (`scripts/shellcheck-known.json`). Files with a
 * past: it holds, for each file and rule, how many findings there are, and for
 * each rule one reason why they stand. A FINDING MORE THAN THE LIST SAYS FAILS
 * THE JOB, and so does ONE FEWER: a finding fixed is taken from the list in
 * the same change, or the room it leaves would hide the next one. A count and
 * no line numbers, so that a line added above moves nothing.
 *
 * EVERY LEVEL COUNTS, from an error to a note on style: the rule for a
 * variable nobody quoted is only an "info". What the list names under
 * `leftOut` alone is not held, a rule whose count says nothing here, with the
 * reason; the summary still shows how often it spoke.
 *
 * To put a finding right, fix the line. Where it has a reason to stand, say so
 * above it (`# shellcheck disable=SC….` with the reason in the comment), or
 * raise the count in the list. `--write` writes the counts as they are,
 * wherever ShellCheck is installed; without it, the job prints each changed
 * file's line of the list to paste.
 *
 * `.mjs`, on Node's own modules alone, so that it runs on a bare checkout: the
 * `run:` blocks are read by their indentation, and the guard,
 * `scripts/a-script-nothing-linted.unit.test.ts`, holds that reading to a YAML
 * parser's on every workflow.
 *
 * Usage:  node scripts/shellcheck-report.mjs [--write]
 */

import { appendFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { availableParallelism, tmpdir } from 'node:os';
import { dirname, join, resolve as resolvePath } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** The list of what is known (THE LIST, above). */
export const KNOWN = 'scripts/shellcheck-known.json';

/** ShellCheck's levels, worst first. */
export const LEVELS = ['error', 'warning', 'info', 'style'];

export const WORKFLOWS = '.github/workflows';

const SHEBANG = /^#!.*[/ ](?:ba|da|k|z)?sh\b/;

/** Every shell script git lists, tracked or new, that is on disk: by its name or by its first line. */
export function shellScripts(root = REPO_ROOT) {
  const listed = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).split('\n');
  // Once each: git lists a file in conflict once for each side of the merge.
  return [...new Set(listed)]
    .filter((f) => f && existsSync(join(root, f)))
    .filter((f) => /\.(?:sh|bash)$/.test(f) || (!/\.[A-Za-z0-9]+$/.test(f) && SHEBANG.test(readFileSync(join(root, f), 'utf8').split('\n', 1)[0])))
    .sort();
}

const indentOf = (line) => line.length - line.trimStart().length;

/**
 * Every `run:` of a workflow with the shell its step names, if any, and the
 * line of the file its first line is on. Read by indentation: a block (`|`)
 * is the lines below it that are indented deeper, less that indentation; a
 * folded one (`>`) is the same, joined into one line; anything else is the
 * rest of its own line.
 */
export function runBlocks(text) {
  const lines = text.split('\n');
  const blocks = [];
  for (let i = 0; i < lines.length; i += 1) {
    const m = /^(\s*)(- )?run:(?: (.*))?$/.exec(lines[i]);
    if (!m) continue;
    const at = m[1].length + (m[2] ? 2 : 0);
    const first = (m[3] ?? '').trim();
    let end = i + 1;
    const block = /^[|>][-+]?$/.test(first);
    const body = [];
    if (block) {
      while (end < lines.length && (lines[end].trim() === '' || indentOf(lines[end]) > at)) body.push(lines[end++]);
      while (body.length && body.at(-1).trim() === '') body.pop();
    }
    const deep = block ? indentOf(body.find((l) => l.trim() !== '') ?? '') : 0;
    const script = !block ? first : first.startsWith('>') ? body.map((l) => l.trim()).join(' ') : body.map((l) => l.slice(deep)).join('\n');
    // The step's other keys: the lines at the same indentation, up and down to
    // the step's own edges. Whether there is a step's dash above, too.
    let shell = null;
    const own = (from, step) => {
      for (let j = from; j >= 0 && j < lines.length; j += step) {
        if (lines[j].trim() === '' || indentOf(lines[j]) > at) continue;
        const dash = new RegExp(`^ {${Math.max(at - 2, 0)}}- `).test(lines[j]);
        if (dash && step > 0) return true;
        if (!dash && indentOf(lines[j]) < at) return false;
        shell ??= /^\s*(?:- )?shell:\s*(\S+)/.exec(lines[j])?.[1] ?? null;
        if (dash) return true;
      }
      return false;
    };
    // A `run` that is no step's: a job's output may have the name.
    if (!m[2] && !own(i - 1, -1)) continue;
    own(end, 1);
    blocks.push({ line: block ? i + 2 : i + 1, script, shell });
    i = end - 1;
  }
  return blocks;
}

/** A `run:` block as bash gets it, near enough to read: each `${{ … }}` a word as long as it. */
export const filledIn = (script) => script.replace(/\$\{\{.*?\}\}/gs, (m) => 'x'.repeat(m.length));

/** What one ShellCheck run said: its findings, or why there are none to read. */
export function findingsOf(ran) {
  if (ran.error) return { error: `ShellCheck could not be run (${ran.error.code ?? ran.error.message})` };
  let said;
  try {
    said = JSON.parse(ran.stdout);
  } catch {
    said = null;
  }
  // 0 is nothing found and 1 something; past that a file or an option was not read.
  if ((ran.status !== 0 && ran.status !== 1) || !Array.isArray(said?.comments)) {
    return { error: `ShellCheck exited ${ran.status} with no list of findings${String(ran.stderr ?? '').trim() ? `: ${String(ran.stderr).trim().split('\n')[0].slice(0, 300)}` : ''}` };
  }
  return { findings: said.comments.map((c) => ({ line: c.line, code: `SC${c.code}`, level: c.level, message: c.message })) };
}

/** `{file: {rule: count}}` of the findings, but those of a rule left out, files and rules in order. */
export function counted(findings, leftOut = {}) {
  const by = {};
  for (const f of findings) if (!Object.hasOwn(leftOut, f.code)) (by[f.file] ??= {})[f.code] = (by[f.file][f.code] ?? 0) + 1;
  return Object.fromEntries(Object.keys(by).sort().map((file) => [file, Object.fromEntries(Object.entries(by[file]).sort(([a], [b]) => a.localeCompare(b)))]));
}

/** Each way the findings and the list differ, and each rule the list keeps, or leaves out, without a reason, or gives one for nothing. */
export function compare(found, known) {
  const more = [];
  const fewer = [];
  for (const file of [...new Set([...Object.keys(found), ...Object.keys(known.files)])].sort()) {
    const now = found[file] ?? {};
    const then = known.files[file] ?? {};
    for (const code of [...new Set([...Object.keys(now), ...Object.keys(then)])].sort()) {
      const [n, k] = [now[code] ?? 0, then[code] ?? 0];
      if (n > k) more.push({ file, code, found: n, known: k });
      if (n < k) fewer.push({ file, code, found: n, known: k });
    }
  }
  const kept = new Set(Object.values(known.files).flatMap((rules) => Object.keys(rules)));
  return {
    more,
    fewer,
    unexplained: [...[...kept].filter((c) => !String(known.rules[c] ?? '').trim()), ...Object.keys(known.leftOut).filter((c) => !String(known.leftOut[c]).trim())].sort(),
    idle: Object.keys(known.rules).filter((c) => !kept.has(c)).sort(),
  };
}

/** One file's line of the list, as the file writes it. */
export const listLine = (file, rules) => `    ${JSON.stringify(file)}: { ${Object.entries(rules).map(([c, n]) => `${JSON.stringify(c)}: ${n}`).join(', ')} }`;

/** The whole list as the file writes it: a line for each rule's reason and for each file, so that a change is a line. */
export function listText(known) {
  const why = (rules) => Object.entries(rules).sort(([a], [b]) => a.localeCompare(b)).map(([c, reason]) => `    ${JSON.stringify(c)}: ${JSON.stringify(reason)}`);
  const files = Object.entries(known.files).sort(([a], [b]) => (a < b ? -1 : 1)).map(([f, r]) => listLine(f, r));
  const block = (rows) => (rows.length ? `{\n${rows.join(',\n')}\n  }` : '{}');
  return `{\n  "about": ${JSON.stringify(known.about)},\n  "shellcheck": ${JSON.stringify(known.shellcheck)},\n  "leftOut": ${block(why(known.leftOut))},\n  "rules": ${block(why(known.rules))},\n  "files": ${block(files)}\n}\n`;
}

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const data = (text) => String(text).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');

/** The log's lines, the summary and the exit code of one run. `unread` are the files ShellCheck gave no findings for, each with why. */
export function report({ version, findings, unread = [], known, scripts = 0, blocks = 0 }) {
  const found = counted(findings, known.leftOut);
  const { more, fewer, unexplained, idle } = compare(found, known);
  const lines = [`ShellCheck ${version}, over ${plural(scripts, 'script')} and ${plural(blocks, 'workflow step')}; the list was made with ${known.shellcheck}`];
  const md = [`## ShellCheck ${version}`, '', `${plural(scripts, 'shell script')} and ${plural(blocks, 'workflow step')}. A finding that \`${KNOWN}\` does not list fails this job, and so does a listed one that is gone.`, ''];
  md.push('| Rule | Level | Found | Held to the list |', '| --- | --- | ---: | --- |');
  const rules = new Map();
  for (const f of findings) rules.set(`${f.code} ${f.level}`, (rules.get(`${f.code} ${f.level}`) ?? 0) + 1);
  const ranked = [...rules].map(([k, n]) => ({ code: k.split(' ')[0], level: k.split(' ')[1], n })).sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || b.n - a.n || a.code.localeCompare(b.code));
  for (const { code, level, n } of ranked) {
    const left = Object.hasOwn(known.leftOut, code);
    lines.push(`  ${code} ${level}: ${n}${left ? ', left out' : ''}`);
    md.push(`| [${code}](https://www.shellcheck.net/wiki/${code}) | ${level} | ${n} | ${left ? 'no' : 'yes'} |`);
  }
  md.push('');
  const changed = [...new Set([...more, ...fewer].map((m) => m.file))].sort();
  const rows = changed.map((f) => (found[f] ? listLine(f, found[f]) : `    (no line for ${JSON.stringify(f)})`));
  // The lines to paste, whole and before anything else: GitHub shows ten
  // annotations of a step and no more, and a finding a line can be more than ten.
  // No comma in the title: it would end there.
  if (rows.length) lines.push(`::error title=The lines of ${KNOWN} for what is there now::${data(rows.join('\n'))}`);
  const problems = [];
  for (const u of unread) problems.push(`${u.file} was not read: ${u.error}`);
  for (const m of more) {
    problems.push(`${m.file}: ${plural(m.found, 'finding')} of ${m.code}, and the list knows ${m.known}`);
    // Which of them is the new one a count cannot say, so each is shown.
    for (const f of findings.filter((x) => x.file === m.file && x.code === m.code).sort((a, b) => a.line - b.line)) {
      lines.push(`  ${f.file}:${f.line} ${f.code} ${f.level}: ${f.message.replace(/\s*\n\s*/g, ' ')}`);
      lines.push(`::error file=${f.file},line=${f.line},title=${f.code}::${data(`${f.file}:${f.line} ${f.message}`)}`);
    }
  }
  for (const m of fewer) problems.push(`${m.file}: ${plural(m.found, 'finding')} of ${m.code} where the list knows ${m.known}: take the difference out of the list, so that a new one shows`);
  for (const c of unexplained) problems.push(`${c} is in the list with no reason beside it`);
  for (const c of Object.keys(known.leftOut).filter((x) => !findings.some((f) => f.code === x))) problems.push(`${c} is left out and finds nothing any more: take it out of "leftOut"`);
  for (const c of idle) problems.push(`${c} has a reason under "rules" and no finding in the list: take it out`);
  if (known.shellcheck !== version && (more.length || fewer.length)) {
    problems.push(`the list was made with ShellCheck ${known.shellcheck} and this is ${version}, which can find other things in the same files: read them, and set "shellcheck" with the counts`);
  }
  for (const p of problems) lines.push(`::error::${data(p)}`);
  if (problems.length) {
    if (changed.length) {
      lines.push(`The lines of ${KNOWN} for the findings as they are:`, ...rows);
      md.push('### Not as the list says', '', ...problems.map((p) => `- ${p}`), '', 'Fix the line. Where it stands for a reason, these are the lines of the list for what is there now:', '', '```json', ...rows, '```', '');
    } else md.push('### Not as the list says', '', ...problems.map((p) => `- ${p}`), '');
  } else lines.push(`Every finding is one the list knows: ${plural(Object.values(found).reduce((n, r) => n + Object.values(r).reduce((a, b) => a + b, 0), 0), 'finding')} in ${plural(Object.keys(found).length, 'file')}.`);
  return { code: problems.length ? 1 : 0, lines, markdown: `${md.join('\n')}\n` };
}

/**
 * ShellCheck on one file. It follows the files the script sources, from the
 * repository's root. A workflow step names no shell, so `shell` does.
 */
export const checkArgs = (path, shell = null) => ['--format=json1', '--severity=style', '--external-sources', ...(shell ? [`--shell=${shell}`] : []), path];

function realShellcheck(args, cwd) {
  return new Promise((done) => {
    const child = spawn('shellcheck', args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    child.on('error', (error) => done({ error }));
    child.on('close', (status) => done({ status, stdout, stderr }));
  });
}

/** Runs ShellCheck over everything, a few at a time, and gives the findings by the repository's own files and lines. */
export async function check({ root = REPO_ROOT, shellcheck = realShellcheck, width = availableParallelism() } = {}) {
  const findings = [];
  const unread = [];
  const scratch = mkdtempSync(join(tmpdir(), 'shellcheck-'));
  const jobs = shellScripts(root).map((file) => ({ file, args: checkArgs(file), line: 1 }));
  const scripts = jobs.length;
  try {
    for (const name of readdirSync(join(root, WORKFLOWS)).filter((f) => /\.ya?ml$/.test(f)).sort()) {
      const file = `${WORKFLOWS}/${name}`;
      runBlocks(readFileSync(join(root, file), 'utf8')).forEach((b, i) => {
        if (b.shell !== null && b.shell !== 'bash') return;
        const path = join(scratch, `${name}-${i}.sh`);
        writeFileSync(path, `${filledIn(b.script)}\n`);
        jobs.push({ file, args: checkArgs(path, 'bash'), line: b.line });
      });
    }
    const queue = [...jobs];
    await Promise.all(
      Array.from({ length: Math.max(1, width) }, async () => {
        for (let job = queue.shift(); job; job = queue.shift()) {
          const said = findingsOf(await shellcheck(job.args, root));
          if (said.error) unread.push({ file: job.file, error: said.error });
          else findings.push(...said.findings.map((f) => ({ ...f, file: job.file, line: f.line + job.line - 1 })));
        }
      }),
    );
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
  return { findings, unread, scripts, blocks: jobs.length - scripts };
}

async function main() {
  const asked = spawnSync('shellcheck', ['--version'], { encoding: 'utf8' });
  const version = /^version: (\S+)$/m.exec(asked.stdout ?? '')?.[1];
  if (!version) {
    console.log(`::error::ShellCheck is not installed here (${asked.error?.code ?? `exit ${asked.status}`}), so no script was read. GitHub's hosted Ubuntu images carry it.`);
    return 1;
  }
  const known = JSON.parse(readFileSync(join(REPO_ROOT, KNOWN), 'utf8'));
  const read = await check();
  if (process.argv.includes('--write')) {
    if (read.unread.length) throw new Error(`${read.unread[0].file} was not read: ${read.unread[0].error}`);
    const files = counted(read.findings, known.leftOut);
    const kept = new Set(Object.values(files).flatMap((r) => Object.keys(r)));
    const rules = Object.fromEntries([...kept].sort().map((c) => [c, known.rules[c] ?? '']));
    writeFileSync(join(REPO_ROOT, KNOWN), listText({ ...known, shellcheck: version, rules, files }));
    console.log(`wrote ${KNOWN}; give a reason to: ${[...kept].filter((c) => !known.rules[c]).sort().join(', ') || 'nothing, each rule has one'}`);
    return 0;
  }
  const out = report({ version, known, ...read });
  for (const line of out.lines) console.log(line);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${out.markdown}\n`);
  return out.code;
}

if (process.argv[1] && resolvePath(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().then(
    (code) => {
      process.exitCode = code;
    },
    (e) => {
      console.log(`::error::shellcheck-report stopped: ${data(e instanceof Error ? e.message : String(e))}`);
      process.exitCode = 1;
    },
  );
}
