// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A SCRIPT NOTHING LINTED (2026-12-23).
 *
 * Fifty shell scripts run on the operator's machine, most of them as root, and
 * CI asked of them only whether they parse
 * (`nothing-ever-parsed-the-bring-up`). An unquoted variable, an assignment
 * whose failure is swallowed, a word split where none was meant: ShellCheck
 * names each, and nothing ran it. ci.yml's `deploy-files` job runs it now,
 * through `scripts/shellcheck-report.mjs`, against a committed list of what it
 * found the day it began (`scripts/shellcheck-known.json`). This holds:
 *
 *  1. EVERYTHING IS READ: each script git lists, by its name or by its first
 *     line, and each `run:` block bash runs. The report reads those blocks by
 *     indentation, since it runs with nothing installed; here a YAML parser
 *     reads the same workflows and the two have to agree, block for block.
 *  2. MORE THAN THE LIST FAILS, AND SO DOES LESS. A new finding is shown at its
 *     line; a fixed one has to leave the list, or the next would hide in its
 *     place. Either way the line to paste is printed.
 *  3. A FILE THAT WAS NOT READ FAILS: ShellCheck not there, or an answer that
 *     is no list of findings, is never "nothing found".
 *  4. THE LIST GIVES A REASON FOR EACH RULE, keeps none it does not need, names
 *     files that exist, and is written the way the report writes it. So does
 *     each rule it leaves out: today one, whose count would move with nearly
 *     every line added to two scripts and tell nothing.
 *
 * WHAT ITS FIRST RUN FOUND (2026-12-23): 1,251 findings, 1,096 of them that one
 * rule's. Two were faults and are fixed, each with a case of its own: a refusal
 * in `setup-zitadel.sh` that ran two pieces of its own advice as commands
 * (`the-idp-refusal-that-said-nothing`), and a clean-up that handed `rm` its
 * paths without quotes (`a-fixture-uuid-the-collision-guard-could-not-see`).
 *
 * ShellCheck itself is stubbed here, since a developer's machine need not have
 * it. The job is where the real one runs.
 */

import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import {
  KNOWN, LEVELS, WORKFLOWS, check, checkArgs, compare, counted, filledIn, findingsOf, listText, report, runBlocks, shellScripts, type Finding, type Known, type Ran,
} from './shellcheck-report.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');
const LIST = JSON.parse(read(KNOWN)) as Known;

const workflows = readdirSync(join(ROOT, WORKFLOWS)).filter((f) => /\.ya?ml$/.test(f)).map((f) => `${WORKFLOWS}/${f}`);

describe('everything is read (1)', () => {
  it('finds the scripts by their name, and one with no extension by its first line', () => {
    const scripts = shellScripts(ROOT);
    expect(scripts).toEqual(expect.arrayContaining(['deploy/compose/bootstrap-managed.sh', 'deploy/runner/job-started.sh', '.claude/hooks/session-start.sh', 'scripts/upgrade-drill.sh', 'scripts/fixtures/docker-socket/stat']));
    expect(scripts.length).toBeGreaterThanOrEqual(50);
    expect(scripts.filter((f) => !/\.(?:sh|bash)$/.test(f) && !read(f).startsWith('#!'))).toEqual([]);
  });

  it('reads each run: block, with its shell and its line, as a YAML parser does', () => {
    let blocks = 0;
    for (const file of workflows) {
      const text = read(file);
      const lines = text.split('\n');
      interface Step { readonly run?: unknown; readonly shell?: string }
      const jobs = (parseYaml(text) as { jobs: Record<string, { steps?: ReadonlyArray<Step>; defaults?: unknown }> }).jobs;
      const want = Object.values(jobs).flatMap((j) => (j.steps ?? []).filter((s) => typeof s.run === 'string').map((s) => ({ script: String(s.run).trimEnd(), shell: s.shell ?? null })));
      const got = runBlocks(text);
      expect(got.map((b) => ({ script: b.script.trimEnd(), shell: b.shell })), file).toEqual(want);
      for (const b of got) expect(lines[b.line - 1], `${file}:${b.line}`).toContain(b.script.split('\n')[0]!.split(' ')[0]!);
      expect(parseYaml(text), `${file} sets a default shell, which runBlocks does not read`).not.toHaveProperty('defaults.run.shell');
      expect(Object.values(jobs).filter((j) => j.defaults !== undefined), `${file}: a job sets defaults, which runBlocks does not read`).toEqual([]);
      blocks += got.length;
    }
    expect(blocks).toBeGreaterThan(150);
  });

  it('reads a value GitHub fills in as one word as long as it, and a run key that is no step’s as none', () => {
    expect(filledIn('echo "${{ github.sha }}" ${{ a }}b')).toBe(`echo "${'x'.repeat('${{ github.sha }}'.length)}" ${'x'.repeat('${{ a }}'.length)}b`);
    const text = ['jobs:', '  a:', '    outputs:', '      run: ${{ steps.x.outputs.run }}', '    steps:', '      - name: one', '        shell: pwsh', '        run: Get-Item .', '      - run: |', '          set -e', '', '            deeper', '', '        shell: bash', '      - run: >', '          one', '          two', ''].join('\n');
    expect(runBlocks(text)).toEqual([
      { line: 8, script: 'Get-Item .', shell: 'pwsh' },
      { line: 10, script: 'set -e\n\n  deeper', shell: 'bash' },
      { line: 16, script: 'one two', shell: null },
    ]);
  });

  it('asks ShellCheck of each, following what a script sources, and gives a workflow’s finding the workflow’s own line', async () => {
    const asked: string[][] = [];
    const got = await check({
      root: ROOT,
      width: 3,
      shellcheck: async (args) => {
        asked.push(args);
        const path = args.at(-1)!;
        return { status: 1, stdout: JSON.stringify({ comments: /ci\.yml-\d+\.sh$/.test(path) ? [{ line: 1, code: 2086, level: 'info', message: 'quote it' }] : [] }), stderr: '' };
      },
    });
    expect(got.unread).toEqual([]);
    expect(got.scripts).toBe(shellScripts(ROOT).length);
    expect(asked).toHaveLength(got.scripts + got.blocks);
    expect(asked).toContainEqual(checkArgs('deploy/compose/bootstrap-managed.sh'));
    // Each is read from the root, where a script's `# shellcheck source=` paths
    // and a step's own `. deploy/…` start. Only a step is told its shell.
    for (const args of asked) expect(args).toContain('--external-sources');
    expect(asked.filter((args) => args.includes('--shell=bash'))).toHaveLength(got.blocks);
    const ci = runBlocks(read(`${WORKFLOWS}/ci.yml`));
    expect(got.findings.map((f) => `${f.file}:${f.line}`).sort()).toEqual(ci.map((b) => `${WORKFLOWS}/ci.yml:${b.line}`).sort());
    // A PowerShell step is nobody's here.
    const pwsh = workflows.flatMap((f) => runBlocks(read(f))).filter((b) => b.shell !== null && b.shell !== 'bash');
    expect(pwsh.length).toBeGreaterThan(0);
    expect(got.blocks).toBe(workflows.flatMap((f) => runBlocks(read(f))).length - pwsh.length);
  });
});

describe('against the list (2)', () => {
  const finding = (file: string, line: number, code: string, level = 'info'): Finding => ({ file, line, code, level, message: `said of ${code}` });
  const known: Known = { about: 'x', shellcheck: '0.9.0', leftOut: {}, rules: { SC2086: 'words meant to split' }, files: { 'a.sh': { SC2086: 1 } } };
  const said = (findings: Finding[], list: Known = known, version = '0.9.0') => report({ version, findings, known: list, scripts: 1 });

  it('passes what the list knows, wherever its lines moved', () => {
    for (const line of [3, 300]) expect(said([finding('a.sh', line, 'SC2086')]).code).toBe(0);
  });

  it('fails a new finding, in a known file, of a known rule, in a new file, and shows each at its line', () => {
    const two = said([finding('a.sh', 3, 'SC2086'), finding('a.sh', 9, 'SC2086')]);
    expect(two.code).toBe(1);
    expect(two.lines).toContainEqual(expect.stringMatching(/^::error file=a\.sh,line=9,title=SC2086::a\.sh:9 said of SC2086$/));
    expect(two.lines.join('\n')).toContain('a.sh: 2 findings of SC2086, and the list knows 1');
    expect(two.lines).toContain('    "a.sh": { "SC2086": 2 }');
    expect(said([finding('a.sh', 3, 'SC2086'), finding('b.sh', 1, 'SC2154')]).lines).toContain('    "b.sh": { "SC2154": 1 }');
  });

  it('says the lines to paste in one annotation, before the findings, since GitHub shows ten of a step and no more', () => {
    const many = said(Array.from({ length: 12 }, (_, i) => finding('a.sh', i + 1, 'SC2086')).concat(finding('b.sh', 1, 'SC2154')));
    const annotations = many.lines.filter((l) => l.startsWith('::error'));
    expect(annotations.length).toBeGreaterThan(10);
    expect(annotations[0]).toBe(
      '::error title=The lines of scripts/shellcheck-known.json for what is there now::    "a.sh": { "SC2086": 12 }%0A    "b.sh": { "SC2154": 1 }',
    );
    // And none where the counts are the list's, whatever else is wrong with it.
    expect(said([finding('a.sh', 3, 'SC2086')], { ...known, rules: { SC2086: ' ' } }).lines.filter((l) => l.startsWith('::error title=The lines of'))).toEqual([]);
  });

  it('fails when one is fixed and still listed, so that the next one cannot take its place', () => {
    const none = said([]);
    expect(none.code).toBe(1);
    expect(none.lines.join('\n')).toContain('a.sh: 0 findings of SC2086 where the list knows 1: take the difference out of the list');
    expect(none.lines).toContain('    (no line for "a.sh")');
  });

  it('fails a rule kept with no reason, and a reason kept for no finding', () => {
    expect(compare({ 'a.sh': { SC2086: 1 } }, { leftOut: {}, rules: {}, files: known.files }).unexplained).toEqual(['SC2086']);
    expect(compare({}, { leftOut: { SC2: '' }, rules: { SC1: 'x' }, files: {} })).toEqual({ more: [], fewer: [], unexplained: ['SC2'], idle: ['SC1'] });
    expect(said([finding('a.sh', 3, 'SC2086')], { ...known, rules: { SC2086: ' ' } }).code).toBe(1);
    expect(said([finding('a.sh', 3, 'SC2086')], { ...known, rules: { ...known.rules, SC9999: 'x' } }).code).toBe(1);
  });

  it('holds a finding of every level, but one of a rule the list leaves out, which the summary still counts', () => {
    const out = { ...known, leftOut: { SC1: 'a reason' } };
    for (const level of LEVELS) {
      const both = [finding('a.sh', 3, 'SC2086'), finding('c.sh', 1, 'SC1', level)];
      expect(counted(both)).toEqual({ 'a.sh': { SC2086: 1 }, 'c.sh': { SC1: 1 } });
      expect(said(both).code, level).toBe(1);
      expect(said(both).markdown).toContain(`| [SC1](https://www.shellcheck.net/wiki/SC1) | ${level} | 1 | yes |`);
      expect(counted(both, out.leftOut)).toEqual({ 'a.sh': { SC2086: 1 } });
      expect(said(both, out).code, level).toBe(0);
      expect(said(both, out).markdown).toContain(`| [SC1](https://www.shellcheck.net/wiki/SC1) | ${level} | 1 | no |`);
    }
    // One that finds nothing any more has no reason to be left out.
    const idle = said([finding('a.sh', 3, 'SC2086')], out);
    expect(idle.code).toBe(1);
    expect(idle.lines.join('\n')).toContain('SC1 is left out and finds nothing any more');
  });

  it('says so when another ShellCheck than the list’s found other things, and minds no version while they agree', () => {
    expect(said([finding('a.sh', 3, 'SC2086')], known, '0.11.0').code).toBe(0);
    expect(said([], known, '0.11.0').lines.join('\n')).toContain('the list was made with ShellCheck 0.9.0 and this is 0.11.0');
    expect(said([]).lines.join('\n')).not.toContain('the list was made with ShellCheck');
  });
});

describe('a file that was not read fails (3)', () => {
  it('reads 0 and 1 as an answer, and anything else as none', () => {
    const list = JSON.stringify({ comments: [{ file: 'x', line: 4, code: 2086, level: 'info', message: 'm' }] });
    expect(findingsOf({ status: 1, stdout: list })).toEqual({ findings: [{ line: 4, code: 'SC2086', level: 'info', message: 'm' }] });
    expect(findingsOf({ status: 0, stdout: '{"comments":[]}' })).toEqual({ findings: [] });
    const none: Ran[] = [
      { error: Object.assign(new Error('spawn shellcheck ENOENT'), { code: 'ENOENT' }) },
      { status: 0, stdout: '' },
      { status: 0, stdout: '[]' },
      { status: 2, stdout: '{"comments":[]}', stderr: 'x: openBinaryFile: does not exist\n' },
      { status: null, stdout: '' },
    ];
    for (const ran of none) expect(findingsOf(ran).error, JSON.stringify(ran)).toMatch(/^ShellCheck (?:could not be run|exited)/);
  });

  it('fails the run on it, naming the file, though nothing was found', async () => {
    const got = await check({ root: ROOT, width: 8, shellcheck: async (args) => (args.at(-1) === 'scripts/local-pg.sh' ? { status: 2, stdout: '', stderr: 'gone' } : { status: 0, stdout: '{"comments":[]}' }) });
    expect(got.unread).toEqual([{ file: 'scripts/local-pg.sh', error: 'ShellCheck exited 2 with no list of findings: gone' }]);
    const out = report({ version: LIST.shellcheck, known: { ...LIST, leftOut: {}, rules: {}, files: {} }, ...got });
    expect(out.code).toBe(1);
    expect(out.lines.join('\n')).toContain('scripts/local-pg.sh was not read: ShellCheck exited 2');
  });
});

describe('the committed list (4)', () => {
  it('gives each rule a reason, keeps none for nothing, and names files that are there to be read', () => {
    expect(compare(LIST.files, LIST)).toEqual({ more: [], fewer: [], unexplained: [], idle: [] });
    for (const [code, why] of [...Object.entries(LIST.rules), ...Object.entries(LIST.leftOut)]) expect(why.length, `${code}: say why its findings stand`).toBeGreaterThan(40);
    expect(Object.keys(LIST.rules).filter((c) => c in LIST.leftOut)).toEqual([]);
    const read = new Set([...shellScripts(ROOT), ...workflows]);
    expect(Object.keys(LIST.files).filter((f) => !read.has(f) || !existsSync(join(ROOT, f)))).toEqual([]);
    expect(LIST.shellcheck).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('is written the way the report writes it, a line for each file and each rule', () => {
    expect(read(KNOWN)).toBe(listText(LIST));
  });
});
