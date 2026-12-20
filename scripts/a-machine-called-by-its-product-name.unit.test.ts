// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MACHINE CALLED BY ITS PRODUCT NAME.
 *
 * The box that runs CI's pushes, the nightly gates, the OTA stack and
 * `ownpace-live` is the owner's own machine, and its hardware has a product
 * name. The owner's rule is that public text does not name it: say the
 * machine, the box, the host or the self-hosted runner. On 2026-11-08, at
 * `origin/main` `200185fd`, a case-insensitive whole-word search for its words
 * found 360 lines in 142 tracked files that did: 9 workflows, 17 of the
 * stacks' files, 20 files in `apps/` and `packages/`, 36 under `scripts/`
 * (guard headers among them), 37 workplans and their index, 5 ADR files, 11
 * other documents, the CHANGELOG, the README, AGENTS.md, 2 E2E tests and the
 * site's build. Five test fixtures used it as a host name
 * (`<word>.mesh.example`), a runbook as a placeholder for the machine's mesh
 * address, one record named the runner itself, and eighteen quotations of four
 * things the owner said held it. Every one of them is public, as the
 * repository is.
 *
 * NOTHING HELD THE RULE BUT MEMORY. Agents were told it; no file said it and
 * nothing checked it. So it spread the way house style spreads: a new Status
 * entry copies the words of the one above it, a new guard the header of the
 * guard it was modelled on. The rule was true in the sense that everyone would
 * have agreed with it, and false in the sense that nothing in the tree depended
 * on it, which is how `a-convention-two-of-two-hundred-commits-followed`
 * describes the same shape.
 *
 * The sweep changed all 360 lines (workplan 0132's Status, 2026-11-08). Each
 * was read in context. An owner's quotation keeps its words, with the
 * substitution in square brackets, *"[The machine] has a lot free memory"*.
 * Fixtures got neutral names, and the tests that read them pass unchanged.
 * Git history keeps the old text: the recommendation the owner accepted on
 * 2026-11-08 leaves it alone.
 *
 * WHAT IT CHECKS. Every file `git ls-files` lists, untracked ones included, so
 * the verdict does not depend on whether `git add` has run (the lessons index's
 * reason). Each file's text is split into tokens, runs of ASCII letters and
 * digits, so a hyphen, an underscore, a dot, a slash or an apostrophe ends one:
 * a host name that holds a word is a hit, and so is the word with `'s`, but a
 * longer word that contains it is not. Each token is lowercased and its SHA-256
 * compared with a list; so is each pair of adjacent tokens, joined by one space,
 * for the names of two words, and a pair may span a line break. A hit is
 * reported by file, line and column, once a line, and never by what it found.
 *
 * WHY DIGESTS, AND NOT THE WORDS. A guard that held the words would be the one
 * file in the tree that names them. `scripts/machine-product-name.mjs` holds
 * SHA-256 digests, and this file builds the words at test time from an encoding
 * nobody reads in passing (each word's letters reversed, in base64); both are
 * deliberately not in clear. A digest of a short word is no secret to anybody
 * who tries. It keeps the word out of the text, which is all the rule asks. The
 * first case below proves that the decoding gives exactly what the detector
 * looks for, so neither list can drift from the other.
 *
 * WHAT IS SKIPPED, and why. A file whose first 8,000 bytes hold a NUL, git's
 * own test for binary: 11 files on 2026-11-08, images, archives, a keyring and
 * a signature, and none of them holds a word in its strings. Not a file that
 * starts with a UTF-16 byte-order mark, in either byte order: it is text, as
 * PowerShell 5.1 writes it by default, and its NULs are the high bytes of its
 * letters. It was passed over as binary until an outside, read-only check of
 * 2026-12-20 said so (workplan 0006 §AD); it is decoded and read now. And
 * `pnpm-lock.yaml`, generated from the registry: its names are third-party
 * packages', and a package whose name holds a word could arrive with any
 * update, which nobody here could rename. It holds none today. `SKIPPED` in the
 * detector lists it, and a case below pins the list.
 *
 * THE ONE LINE THAT WAS BEHAVIOUR. `e2e-o365.yml`'s `runs-on` asked for a
 * runner label that was the word itself, which the owner had added to the
 * runner on 2026-11-02 rather than drop it, the choice #1137 left to them
 * (workplan 0141 T13 (a)). A label is behaviour: a job whose labels no runner
 * carries waits for one forever. On 2026-11-08 the lane was given the labels
 * the other two E2E lanes ask for, `[self-hosted, linux, arm64]`. The 110
 * self-hosted jobs read that day, the O365 lane's one run among them, all
 * ran on the one runner, so the lane lands where it did. The runner keeps its
 * old label, and nothing public names it once the workflow does not. So there
 * are no exceptions: a hit anywhere fails. The lane itself was deleted on
 * 2026-11-20 (workplan 0141 T13 (a)); the case below keeps its line as a
 * fixture, written into a scratch repository, not this one.
 *
 * WHERE IT RUNS. `docs-hygiene` in `.github/workflows/ci.yml` runs
 * `node scripts/machine-product-name.mjs --check` on every change, docs-only
 * ones included, because `detect-changes` skips `unit-tests` for a change to the
 * workplans alone, and most of the 360 lines were prose. This file runs in
 * `unit-tests` and imports the same module.
 *
 * WHAT IT CANNOT SEE, so its silence is not read as coverage.
 *
 *  - A word glued to another without a separator (camelCase, or two words
 *    written as one) is a different token, and passes. So does a spelling with
 *    a letter that is not ASCII.
 *  - Anything that is not a file in the tree: git history, commit messages,
 *    pull request and issue text, release notes, and the logs of runs. Every
 *    job on the self-hosted runner prints the runner's name and its host's name
 *    in its set-up step, and both hold a word: those are the owner's to change,
 *    on the runner and the host, not here.
 *  - What the words describe. The machine's memory size or its core count,
 *    written as numbers, names nothing this can match.
 */

import { describe, it, expect, afterEach } from 'vitest';
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PAIR_DIGESTS,
  SKIPPED,
  WORD_DIGESTS,
  hitsIn,
  isBinary,
  scanTree,
  verdictMessage,
} from './machine-product-name.mjs';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DETECTOR = join(REPO_ROOT, 'scripts', 'machine-product-name.mjs');

/** This file, as git spells it. It is scanned like any other, and must pass. */
const SELF = relative(REPO_ROOT, fileURLToPath(import.meta.url));

/**
 * The words, DELIBERATELY NOT IN CLEAR: each is its letters reversed, in
 * base64, and decoded here. Written out, they would make this file the thing it
 * guards against.
 */
const decode = (s: string): string => [...Buffer.from(s, 'base64').toString('utf8')].reverse().join('');
const WORDS = ['a3JhcHM=', 'eGdk', 'YWlkaXZu', 'MDFiZw=='].map(decode);
const PAIRS = ['bGxld2tjYWxiIGVjYXJn', 'c28geGdk'].map(decode);
/** The first pair's two halves; its first word is not a word of its own. */
const [FIRST, SECOND] = PAIRS[0]!.split(' ') as [string, string];

const sha256 = (s: string): string => createHash('sha256').update(s).digest('hex');
const title = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

const tree = scanTree();

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe('the list: digests in the detector, an encoding here, and the same words in both', () => {
  it('decodes to exactly the words and pairs the detector looks for', () => {
    // A word added to one list and not the other fails here, in either direction.
    expect(WORDS.map(sha256).sort()).toEqual([...WORD_DIGESTS].sort());
    expect(PAIRS.map((p) => [sha256(p.split(' ')[0]!), sha256(p)])).toEqual(PAIR_DIGESTS.map((d) => [...d]));
    expect(WORD_DIGESTS, "the first pair's halves are not words of their own").not.toContain(sha256(FIRST));
    expect(WORD_DIGESTS).not.toContain(sha256(SECOND));
  });

  it('holds digests and nothing else, and this file holds the words only encoded', () => {
    for (const d of [...WORD_DIGESTS, ...PAIR_DIGESTS.flat()]) expect(d).toMatch(/^[0-9a-f]{64}$/);
    // Neither file passes by being skipped: both are read like any other.
    expect(tree.scanned).toContain(SELF);
    expect(tree.scanned).toContain('scripts/machine-product-name.mjs');
    expect(hitsIn(readFileSync(DETECTOR, 'utf8'))).toEqual([]);
    expect(hitsIn(readFileSync(fileURLToPath(import.meta.url), 'utf8'))).toEqual([]);
  });
});

describe('no file in the tree names it', () => {
  it('reads the whole tree, so an empty listing cannot pass', () => {
    // 2,895 text files on 2026-11-08, out of 2,907 that git lists.
    for (const file of ['CHANGELOG.md', 'AGENTS.md', 'docs/LESSONS.md', 'docs/workplans/README.md', '.github/workflows/ci.yml']) {
      expect(tree.scanned).toContain(file);
    }
    expect(tree.scanned.filter((f) => f.startsWith('docs/workplans/')).length).toBeGreaterThan(150);
    expect(tree.scanned.length).toBeGreaterThan(2000);
    // The binary test cannot quietly swallow text: 11 files on 2026-11-08.
    expect(tree.binary).toContain('site/brand/logo-512.png');
    expect(tree.binary.length).toBeLessThan(50);
  });

  it(`finds none (${tree.scanned.length} files read)`, () => {
    expect(tree.findings, verdictMessage(tree.findings)).toEqual([]);
  });

  it('passes over the lockfile and nothing else, by name', () => {
    expect(SKIPPED).toEqual(['pnpm-lock.yaml']);
    expect(tree.skipped).toEqual(['pnpm-lock.yaml']);
  });

});

/**
 * A case here names what it built by its index, never by its text: a failing
 * case in `unit-tests` prints its label into a public log, as the detector would.
 */
describe('what counts as naming it', () => {
  it('finds each word in any case, once a line, at its first column', () => {
    WORDS.forEach((w, i) => {
      expect(hitsIn(`on the ${w} box`), `word ${i}`).toEqual([{ line: 1, column: 8 }]);
      expect(hitsIn(`on the ${w.toUpperCase()} box`), `word ${i}`).toEqual([{ line: 1, column: 8 }]);
      expect(hitsIn(`x\n${title(w)} and ${w} again`), `word ${i}`).toEqual([{ line: 2, column: 1 }]);
    });
  });

  it('finds it inside a name a separator ends: a host, a fixture, a placeholder, a URL', () => {
    const [w] = WORDS as [string];
    [
      `${w}.mesh.example`,
      `https://${w}.local:3443/magic`,
      `ownpace-${w}`,
      `<${w}-netbird-ip>`,
      `${w}_runner`,
      `the ${title(w)}'s .env`,
      `runs-on: [self-hosted, linux, arm64, ${w}]`,
      `\`${w}\``,
      `(${title(w)}, 2026-08-18)`,
    ].forEach((text, i) => {
      expect(hitsIn(text), `form ${i}`).toHaveLength(1);
    });
  });

  it('passes a longer word that only contains it, and a word it only contains', () => {
    const [w] = WORDS as [string];
    [`${w}s`, `${w}le`, `un${w}`, `${w}2`, `x${w}x`, `ignores${title(w)}`, w.slice(1), w.slice(0, -1)].forEach((text, i) => {
      expect(hitsIn(text), `form ${i}`).toEqual([]);
    });
  });

  it('finds a name of two words, with any separator, across a line break, and not its halves alone', () => {
    expect(hitsIn(`the ${FIRST} ${SECOND} chip`)).toEqual([{ line: 1, column: 5 }]);
    expect(hitsIn(`the ${title(FIRST)}-${title(SECOND)} chip`)).toEqual([{ line: 1, column: 5 }]);
    expect(hitsIn(`${FIRST.toUpperCase()} ${SECOND.toUpperCase()}`)).toEqual([{ line: 1, column: 1 }]);
    // A wrapped line, in prose and in a comment: reported at the first word.
    expect(hitsIn(`runs on ${title(FIRST)}\n${title(SECOND)} silicon`)).toEqual([{ line: 1, column: 9 }]);
    expect(hitsIn(` * runs on ${FIRST}\n * ${SECOND} silicon`)).toEqual([{ line: 1, column: 12 }]);
    // Each half alone is ordinary English or a surname, and passes.
    expect(hitsIn(`a ${FIRST} period of seven days`)).toEqual([]);
    expect(hitsIn(`Ms ${title(SECOND)} signed it`)).toEqual([]);
    expect(hitsIn(`${FIRST} and ${SECOND}`)).toEqual([]);
    // The second pair starts with a word, which is a hit by itself.
    expect(hitsIn(PAIRS[1]!)).toEqual([{ line: 1, column: 1 }]);
  });
});

describe('where it runs: on every change, docs-only ones included', () => {
  it("is a step of docs-hygiene, which nothing skips, and imports only Node's own modules", () => {
    const ci = readFileSync(join(REPO_ROOT, '.github', 'workflows', 'ci.yml'), 'utf8');
    const job = ci.slice(ci.indexOf('\n  docs-hygiene:'), ci.indexOf('\n  fixture-uuid-check:'));
    expect(job).toContain('node scripts/machine-product-name.mjs --check');
    expect(job, 'docs-hygiene runs on every change; a `needs` or `if` would let one skip it').not.toMatch(
      /^ {4}(?:needs|if):/m,
    );
    const imports = [...readFileSync(DETECTOR, 'utf8').matchAll(/^import\b[^'"]*['"]([^'"]+)['"]/gm)].map((m) => m[1]!);
    expect(imports.length).toBeGreaterThan(0);
    expect(imports.filter((s) => !s.startsWith('node:'))).toEqual([]);
  });

  it('a word added to a file turns the check red, naming the file and line and not the word; taken out, green', () => {
    // The command docs-hygiene runs, from another directory, on a repository of
    // untracked files: the detector, the O365 lane's workflow as it read before
    // its deletion, a plan, a binary and the lockfile.
    const root = mkdtempSync(join(tmpdir(), 'machine-product-name-'));
    dirs.push(root);
    const write = (path: string, body: string | Buffer): void => {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), body);
    };
    const [w] = WORDS as [string];
    mkdirSync(join(root, 'scripts'));
    copyFileSync(DETECTOR, join(root, 'scripts', 'machine-product-name.mjs'));
    const workflow = (labels: string) => `jobs:\n  e2e-o365:\n    runs-on: [${labels}]\n`;
    write('.github/workflows/e2e-o365.yml', workflow('self-hosted, linux, arm64'));
    write('site/logo.png', Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0]), Buffer.from(` ${w} `)]));
    write('pnpm-lock.yaml', `packages:\n  ${w}-md5@3.0.2:\n    resolution: {integrity: sha512-x}\n`);
    write('docs/workplans/0200-x.md', '# A plan\n\nThe gate runs on the machine.\n');
    execFileSync('git', ['init', '-q'], { cwd: root });
    const check = () =>
      spawnSync(process.execPath, [join(root, 'scripts', 'machine-product-name.mjs'), '--check'], {
        cwd: tmpdir(),
        encoding: 'utf8',
      });

    const passed = 'no file names the machine by its product name: 3 files read (1 binary and 1 skipped passed over)';
    const before = check();
    expect(before.status, before.stderr).toBe(0);
    expect(before.stdout.trim()).toBe(passed);

    write('docs/workplans/0200-x.md', `# A plan\n\nThe gate runs on the ${title(w)}.\n`);
    const red = check();
    expect(red.status, red.stderr).toBe(1);
    expect(red.stderr).toContain('1 file(s) name the machine by its hardware product name:');
    expect(red.stderr).toContain('  docs/workplans/0200-x.md:3:22\n');
    expect(red.stderr).toContain('Say "the machine", "the box", "the host"');
    // The public log of a red run must not carry what the run refused.
    [...WORDS, ...PAIRS].forEach((word, i) => {
      expect(red.stderr.toLowerCase().includes(word), `the refusal names word ${i}`).toBe(false);
    });

    write('docs/workplans/0200-x.md', '# A plan\n\nThe gate runs on the machine.\n');
    const green = check();
    expect(green.status, green.stderr).toBe(0);
    expect(green.stdout.trim()).toBe(passed);

    // And the runner label the lane asked for until 2026-11-08, put back: red at
    // its line and column, as it would have been on `e2e-o365.yml`:85.
    write('.github/workflows/e2e-o365.yml', workflow(`self-hosted, linux, arm64, ${w}`));
    const label = check();
    expect(label.status, label.stderr).toBe(1);
    expect(label.stderr).toContain('  .github/workflows/e2e-o365.yml:3:42\n');
    write('.github/workflows/e2e-o365.yml', workflow('self-hosted, linux, arm64'));
    expect(check().status).toBe(0);
  });

  it('reads a binary as git does: a NUL in its first 8,000 bytes', () => {
    expect(isBinary(Buffer.from('plain text\n'))).toBe(false);
    expect(isBinary(Buffer.concat([Buffer.alloc(100, 0x61), Buffer.from([0])]))).toBe(true);
    expect(isBinary(Buffer.concat([Buffer.alloc(8000, 0x61), Buffer.from([0])]))).toBe(false);
  });
});

/**
 * A FILE WRITTEN AS UTF-16 (workplan 0006 §AD: an outside, read-only check of
 * 2026-12-20, RSK-01). Every ASCII letter of it has a NUL beside it, so git's
 * test for binary passed over it, though it is text a person wrote. None is in
 * the tree today. The byte-order mark says it is text, and in which order.
 */
describe('a text file written as UTF-16, with a byte-order mark', () => {
  /** `text` as UTF-16 with its byte-order mark, little- or big-endian. */
  const utf16 = (text: string, order: 'le' | 'be'): Buffer => {
    const le = Buffer.from(`\uFEFF${text}`, 'utf16le');
    return order === 'le' ? le : Buffer.from(le).swap16();
  };

  /** A scratch repository holding the detector, and the command docs-hygiene runs on it. */
  function scratch() {
    const root = mkdtempSync(join(tmpdir(), 'machine-product-name-utf16-'));
    dirs.push(root);
    const write = (path: string, body: string | Buffer): void => {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), body);
    };
    write('scripts/machine-product-name.mjs', readFileSync(DETECTOR));
    execFileSync('git', ['init', '-q'], { cwd: root });
    const check = () =>
      spawnSync(process.execPath, [join(root, 'scripts', 'machine-product-name.mjs'), '--check'], {
        cwd: tmpdir(),
        encoding: 'utf8',
      });
    return { write, check };
  }

  it('reads one in either byte order, and names its file, line and column, never the word', () => {
    const [w] = WORDS as [string];
    const { write, check } = scratch();
    const script = (word: string) => `# Install the appliance\r\nWrite-Host "on the ${word}"\r\n`;
    write('scripts/windows/a-little-endian.ps1', utf16(script(title(w)), 'le'));
    write('scripts/windows/a-big-endian.ps1', utf16(script(title(w)), 'be'));

    const red = check();
    expect(red.status, red.stderr).toBe(1);
    expect(red.stderr).toContain('2 file(s) name the machine by its hardware product name:');
    expect(red.stderr).toContain('  scripts/windows/a-big-endian.ps1:2:20\n');
    expect(red.stderr).toContain('  scripts/windows/a-little-endian.ps1:2:20\n');
    [...WORDS, ...PAIRS].forEach((word, i) => {
      expect(red.stderr.toLowerCase().includes(word), `the refusal names word ${i}`).toBe(false);
    });

    // Read as text, and passed once the word is gone.
    write('scripts/windows/a-little-endian.ps1', utf16(script('machine'), 'le'));
    write('scripts/windows/a-big-endian.ps1', utf16(script('machine'), 'be'));
    const green = check();
    expect(green.status, green.stderr).toBe(0);
    expect(green.stdout.trim()).toBe(
      'no file names the machine by its product name: 3 files read (0 binary and 0 skipped passed over)',
    );
  });

  it('still passes over a file with a NUL and no byte-order mark, as binary', () => {
    const [w] = WORDS as [string];
    const { write, check } = scratch();
    // UTF-16 without its mark is not told from any other bytes with a NUL.
    write('site/logo.png', Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0]), Buffer.from(` ${w} `)]));
    write('scripts/windows/no-mark.ps1', Buffer.from(`Write-Host "on the ${title(w)}"`, 'utf16le'));

    const passed = check();
    expect(passed.status, passed.stderr).toBe(0);
    expect(passed.stdout.trim()).toBe(
      'no file names the machine by its product name: 1 files read (2 binary and 0 skipped passed over)',
    );
  });
});
