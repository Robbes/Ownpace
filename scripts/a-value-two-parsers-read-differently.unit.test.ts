// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * One file, two parsers, and nothing checked that they agreed.
 *
 * `deploy/compose/.env` is read by Docker Compose's own Go dotenv
 * implementation (through `env_file:` in managed.yml) and by bash `source`
 * (`set -a` in `set-task-env.sh`, carrying the same values into the Trigger.dev
 * task environment, until alpha.18 removed Trigger.dev, workplan 0167 T9). For `LOG_LEVEL=info` they agree, which is why this was
 * never anybody's problem. They stop agreeing the moment a value holds a dollar
 * sign, a backslash, a quote, whitespace or a newline.
 *
 * When they disagree the api container holds one value and the task containers
 * hold another, for the same key, each correct-looking on its own. For
 * `SECRET_ENCRYPTION_KEY` that is not a configuration problem but data loss:
 * the api encrypts a credential under one and a task cannot decrypt it under
 * the other, surfacing much later, inside a pass, as *"encrypted with different
 * key"* — naming nothing.
 *
 * The owner's first instinct when that error appeared on 2026-09-08 was *"I did
 * have some issues with multiline in .env yesterday, so we might need to
 * check."* They were right that the mechanism exists. That particular incident
 * turned out to be an old key rather than a parser disagreement — but nothing
 * refused an ambiguous value, so nothing could have told him either way.
 *
 * ## What these tests hold
 *
 * They run the REAL script against real files, because a checker asserted about
 * rather than executed is a checker nobody has run. Specifically:
 *
 *  1. the file this repository actually ships PASSES — a guard that refuses the
 *     project's own example is a guard somebody deletes on its first morning;
 *  2. every ambiguous shape is REFUSED, one file per shape;
 *  3. the refusal names the KEY and the fix, because an operator holding a
 *     rejected file needs to know which line and what to type;
 *  4. it never sources the file — proved by handing it one whose value would
 *     leave a mark if executed;
 *  5. `set-task-env.sh` called it BEFORE its own `source`, since sourcing is
 *     the very thing that would run a command substitution. alpha.18 removed
 *     that script with Trigger.dev (workplan 0167 T9), and nothing calls the
 *     checker now. The bring-up's own `source` of the file is held by its
 *     narrower check (a bare space), since this one refuses every
 *     double-quoted value, which the bring-up itself recommends; calling it
 *     there is a follow-up that first needs the two to agree (0167's Status);
 *  6. `--fix` writes THROUGH a symlinked `.env` and leaves the link a link. On
 *     the OTA stack `deploy/compose/.env` is a link to
 *     `~/.persistent/<project>/.env`, the file the nightly gate restores, and
 *     renaming the fixed copy onto the link would have made the checkout's
 *     copy a plain file and left the persisted one unfixed (workplan 0186,
 *     2026-12-19);
 *  7. every instruction to run it names the file. Without one it prints its
 *     usage and exits 64, and every remedy that sent an operator here, in
 *     `rotate-secret-key.sh` and in the runbook's rotation, left it out (the
 *     same day).
 */

import { describe, it, expect } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  existsSync,
  lstatSync,
  statSync,
  symlinkSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHECKER = join(REPO_ROOT, 'deploy/compose/check-env-agreement.sh');

interface Verdict {
  readonly ok: boolean;
  readonly output: string;
}

/** Run the real script over a .env whose body is `content`. */
function check(content: string): Verdict {
  const dir = mkdtempSync(join(tmpdir(), 'envcheck-'));
  const file = join(dir, '.env');
  writeFileSync(file, content);
  try {
    execFileSync('bash', [CHECKER, file], { encoding: 'utf8', stdio: 'pipe' });
    return { ok: true, output: '' };
  } catch (error) {
    const err = error as { stderr?: string; stdout?: string };
    return { ok: false, output: `${err.stdout ?? ''}${err.stderr ?? ''}` };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('the file this repository ships is accepted', () => {
  it('passes managed.env.example unchanged', () => {
    const example = readFileSync(join(REPO_ROOT, 'deploy/compose/managed.env.example'), 'utf8');
    const verdict = check(example);
    expect(
      verdict.ok,
      'The project\'s own example must pass. A guard that refuses it is a guard\n' +
        'somebody switches off on its first morning, and then it protects nothing.\n' +
        `Output was:\n${verdict.output}`,
    ).toBe(true);
  });

  it('accepts the shapes our own tooling writes', () => {
    // `env-upsert.sh` writes `KEY=value` unquoted and `ensure-env-secrets.sh`
    // generates hex, so the ordinary file is bare and boring. If this ever
    // fails, the checker has become stricter than the writer — which would
    // refuse a file the project produced itself.
    const verdict = check(
      [
        '# a comment',
        'LOG_LEVEL=info',
        'SECRET_ENCRYPTION_KEY=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
        'WEB_URL=https://app.ota.ownpace.eu',
        'DATABASE_URL=postgresql://user@postgres:5432/openmigrate',
        'NOTIFY_LOCALE=en    # nl | en',
        'EMPTY=',
        'export EXPORTED=fine',
        "QUOTED='a $dollar and a space'",
        '',
      ].join('\n'),
    );
    expect(verdict.ok, verdict.output).toBe(true);
  });
});

describe('the previous key a rotation holds (workplan 0186 T2)', () => {
  // Generated here; no key is written down. A previous key read differently by
  // the api and the worker is the 2026-09-08 failure for every row a rotation
  // has not moved yet, so it is judged as the current key is.
  it('accepts both keys as the bring-up writes them, bare hex', () => {
    const verdict = check(
      [
        `SECRET_ENCRYPTION_KEY=${randomBytes(32).toString('hex')}`,
        `SECRET_ENCRYPTION_KEY_PREVIOUS=${randomBytes(32).toString('hex')}`,
        '',
      ].join('\n'),
    );
    expect(verdict.ok, verdict.output).toBe(true);
  });

  it('refuses a previous key two parsers would read differently, naming it and not its value', () => {
    const value = randomBytes(32).toString('hex');
    const verdict = check(`SECRET_ENCRYPTION_KEY_PREVIOUS="${value}\\n"\n`);
    expect(verdict.ok).toBe(false);
    expect(verdict.output).toContain('SECRET_ENCRYPTION_KEY_PREVIOUS');
    expect(verdict.output).toContain('the previous key a\nrotation holds');
    expect(verdict.output).not.toContain(value.slice(0, 8));
  });
});

describe('a value two parsers would read differently is refused', () => {
  const ambiguous: ReadonlyArray<readonly [string, string, string]> = [
    ['a dollar sign', 'DOLLAR=pa$$word', 'dollar sign'],
    ['a command substitution', 'SUBST=$(id)', 'command substitution'],
    ['a backtick', 'BACKTICK=`id`', 'command substitution'],
    ['whitespace', 'SPACED=two words', 'whitespace'],
    ['double quotes', 'DQUOTE="a\\nb"', 'DOUBLE-quoted'],
    ['an unclosed quote', "UNCLOSED='oops", 'never closes it'],
    ['a bare hash', 'HASHY=a#b', "contains a '#'"],
  ];

  for (const [what, line, because] of ambiguous) {
    it(`refuses ${what}, and says why`, () => {
      const verdict = check(`${line}\n`);
      expect(verdict.ok, `${line} should be refused`).toBe(false);
      expect(
        verdict.output,
        `The refusal must explain ${what} specifically. An operator holding a rejected\n` +
          'file needs the reason, not just the verdict.',
      ).toContain(because);
    });

    it(`names the key when refusing ${what}`, () => {
      const key = line.split('=')[0]!;
      expect(check(`${line}\n`).output).toContain(key);
    });
  }

  it('offers the fix, and the fix is single quotes', () => {
    const verdict = check('SPACED=two words\n');
    expect(verdict.output).toContain('SINGLE quotes');
    expect(
      verdict.output,
      'Single quotes are the one form neither parser expands, so they are the remedy\n' +
        'that is right regardless of which parser the reader was worried about.',
    ).toContain("SPACED='...'");
  });

  it('counts every offending line rather than stopping at the first', () => {
    // An operator fixing them one run at a time is an operator running this
    // five times. Say all of it at once.
    const verdict = check('A=one two\nB=$dollar\nC=ok\n');
    expect(verdict.output).toContain('A ');
    expect(verdict.output).toContain('B ');
    expect(verdict.output).toContain('2 value(s)');
  });
});

// 0006 §AG: an outside, read-only check of 2026-12-22 (RSK-11). In a `case`
// pattern `[[:space:]]*` is one whitespace character and then ANYTHING, and the
// two places that meant "only whitespace" said it that way: text after a
// closing quote passed when a space came first, and an indented line skipped
// every check, though both parsers read it as an assignment.
describe('only whitespace counts as whitespace', () => {
  it('refuses text after a closing quote, a space before it or not', () => {
    for (const line of ["QUOTED='value' extra", "QUOTED='value'\textra", "QUOTED='value'extra"]) {
      const verdict = check(`${line}\n`);
      expect(verdict.ok, `${line} should be refused`).toBe(false);
      expect(verdict.output).toContain('QUOTED (line 1): text after the closing quote');
    }
  });

  it('still accepts a closing quote followed by whitespace, or by whitespace and a comment', () => {
    expect(check("QUOTED='value'   \n").ok).toBe(true);
    expect(check("QUOTED='value' # a note with two words\n").ok).toBe(true);
  });

  it('refuses a comment glued to the closing quote, which bash reads as part of the value', () => {
    expect(check("QUOTED='value'#glued\n").ok).toBe(false);
  });

  it('checks an indented assignment, as it checks any other', () => {
    const verdict = check('  SPACED=two words\n');
    expect(verdict.ok, 'an indented assignment skipped the check').toBe(false);
    expect(verdict.output).toContain('SPACED (line 1)');
    expect(check('\tLOG_LEVEL=info\n').ok).toBe(true);
  });

  it('still passes a line of whitespace, and an indented comment, whatever the comment says', () => {
    expect(check('   \n\t\n  # a comment with a $dollar and two words\n').ok).toBe(true);
  });

  it('--fix quotes an indented value and keeps its indent', () => {
    const dir = mkdtempSync(join(tmpdir(), 'envcheck-indent-'));
    const file = join(dir, '.env');
    writeFileSync(file, '  SPACED=two words\n');
    try {
      execFileSync('bash', [CHECKER, '--fix', file], { encoding: 'utf8', stdio: 'pipe' });
      expect(readFileSync(file, 'utf8')).toBe("  SPACED='two words'\n");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('--fix quotes the value without retyping it', () => {
  /**
   * Four of the five values the first real deployment refused were secrets: an
   * admin password, two OAuth client secrets, and a console URL. Hand-editing a
   * line holding a secret to add two characters is a chance to MISTYPE the
   * secret — and a mistyped SECRET_ENCRYPTION_KEY is the exact failure this
   * script exists to prevent, reached through the remedy instead of the bug.
   *
   * So the bytes must survive untouched, the file must be backed up before it
   * is replaced, and nothing may be printed. These run the real script.
   */
  const fixture = (content: string) => {
    const dir = mkdtempSync(join(tmpdir(), 'envfix-'));
    const file = join(dir, '.env');
    writeFileSync(file, content, { mode: 0o600 });
    return { dir, file };
  };

  // spawnSync rather than execFileSync: everything this script says goes to
  // STDERR, and execFileSync hands back stdout only — so on a successful fix
  // the output would come back empty and a test asserting on it would pass
  // without reading anything. (It did, on the first run of this block.)
  const fix = (file: string) => {
    const res = spawnSync('bash', [CHECKER, '--fix', file], { encoding: 'utf8' });
    return { ok: res.status === 0, output: `${res.stdout ?? ''}${res.stderr ?? ''}` };
  };

  it('quotes what it can and leaves the rest of the file alone', () => {
    const { dir, file } = fixture('LOG_LEVEL=info\nSPACED=two words\nHEXY=abc123\n');
    try {
      fix(file);
      expect(readFileSync(file, 'utf8')).toBe(
        "LOG_LEVEL=info\nSPACED='two words'\nHEXY=abc123\n",
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('does not retype the value — the bytes inside the quotes are the old bytes', () => {
    // The whole point. A secret that comes out one character different is the
    // failure this script is about, arrived at by fixing it.
    const secret = 'aB3~x?y&z.q_-Qw+/=';
    const { dir, file } = fixture(`MICROSOFT_OAUTH_CLIENT_SECRET=${secret}\n`);
    try {
      fix(file);
      expect(readFileSync(file, 'utf8')).toBe(
        `MICROSOFT_OAUTH_CLIENT_SECRET='${secret}'\n`,
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('turns double quotes into single ones, keeping the body', () => {
    const { dir, file } = fixture('TRUSTED="localhost nextcloud"\n');
    try {
      fix(file);
      expect(readFileSync(file, 'utf8')).toBe("TRUSTED='localhost nextcloud'\n");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('keeps a trailing comment where it was', () => {
    const { dir, file } = fixture('K=a b   # a note\n');
    try {
      fix(file);
      expect(readFileSync(file, 'utf8')).toBe("K='a b'   # a note\n");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('refuses to decide a $ for you', () => {
    // Quoting `$HOME` freezes it to the literal. Only the operator knows
    // whether that was meant to expand, and guessing is silent either way.
    const { dir, file } = fixture('D=$HOME/x\n');
    try {
      const verdict = fix(file);
      expect(verdict.ok).toBe(false);
      expect(verdict.output).toContain('decision is yours');
      expect(readFileSync(file, 'utf8')).toBe('D=$HOME/x\n');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("names the single quote, because that one cannot be quoted at all", () => {
    const { dir, file } = fixture("APOS=it's\n");
    try {
      const verdict = fix(file);
      expect(verdict.ok).toBe(false);
      expect(verdict.output).toContain('SINGLE QUOTE');
      expect(
        verdict.output,
        'Telling an operator to wrap this in single quotes is advice that cannot be\n' +
          'followed. The value itself has to change, and the refusal must say so.',
      ).toContain('the VALUE has to change');
      expect(readFileSync(file, 'utf8')).toBe("APOS=it's\n");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('backs the file up first, byte for byte and mode for mode', () => {
    const before = 'SPACED=two words\n';
    const { dir, file } = fixture(before);
    try {
      fix(file);
      const backups = readdirSync(dir).filter((n) => n.includes('.bak-'));
      expect(backups, 'no backup was written').toHaveLength(1);
      const backup = join(dir, backups[0]!);
      expect(readFileSync(backup, 'utf8')).toBe(before);
      expect(statSync(backup).mode & 0o777).toBe(0o600);
      expect(statSync(file).mode & 0o777).toBe(0o600);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('never prints the value it is quoting', () => {
    // This runs in CI on the managed gate. A refusal that quotes the offending
    // value puts a secret in a log in order to complain about it.
    const secret = 'sw0rdf1sh&hunter2';
    const { dir, file } = fixture(`ZITADEL_ADMIN_PASSWORD=${secret}\n`);
    try {
      const verdict = fix(file);
      expect(verdict.output).toContain('ZITADEL_ADMIN_PASSWORD');
      expect(verdict.output).not.toContain(secret);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('touches nothing when there is nothing to fix', () => {
    const before = "LOG_LEVEL=info\nQUOTED='a b'\n";
    const { dir, file } = fixture(before);
    try {
      expect(fix(file).ok).toBe(true);
      expect(readFileSync(file, 'utf8')).toBe(before);
      expect(
        readdirSync(dir).filter((n) => n.includes('.bak-')),
        'a run that changed nothing must not leave a backup behind',
      ).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('leaves no working copy behind', () => {
    const { dir, file } = fixture('SPACED=two words\n');
    try {
      fix(file);
      expect(readdirSync(dir).filter((n) => n.includes('.fix.'))).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('--fix through a symlinked .env writes the file it points to (workplan 0186, 2026-12-19)', () => {
  /**
   * The OTA stack's checkout holds `.env` as a link to the persisted file the
   * nightly gate restores. --fix made its working copy beside the path it was
   * given and renamed it over that path, and a rename onto a link REPLACES the
   * link: run there, it would have left a fixed plain file in the checkout and
   * the ambiguous value in the persisted file, two files again with nothing
   * said. Two directories here, as on the machine.
   */
  const linked = (content: string) => {
    const root = mkdtempSync(join(tmpdir(), 'envfix-link-'));
    const persisted = join(root, 'persisted');
    const checkout = join(root, 'checkout');
    mkdirSync(persisted);
    mkdirSync(checkout);
    const target = join(persisted, '.env');
    const link = join(checkout, '.env');
    writeFileSync(target, content, { mode: 0o600 });
    symlinkSync(target, link);
    return { root, persisted, checkout, target, link };
  };
  const fix = (file: string) => spawnSync('bash', [CHECKER, '--fix', file], { encoding: 'utf8' });

  it('quotes the value in the target, backs the target up beside it, and the link stays a link', () => {
    const before = 'LOG_LEVEL=info\nSPACED=two words\n';
    const { root, persisted, checkout, target, link } = linked(before);
    try {
      const r = fix(link);
      expect(r.status, r.stderr).toBe(0);
      expect(
        lstatSync(link).isSymbolicLink(),
        '--fix replaced the link with a plain file: the checkout and the persisted .env are two files again',
      ).toBe(true);
      expect(readlinkSync(link), 'the link points somewhere else now').toBe(target);
      expect(readFileSync(target, 'utf8'), 'the persisted file was not fixed').toBe(
        "LOG_LEVEL=info\nSPACED='two words'\n",
      );
      expect(statSync(target).mode & 0o777).toBe(0o600);

      const backups = readdirSync(persisted).filter((n) => n.startsWith('.env.bak-'));
      expect(backups, 'no backup beside the file that was changed').toHaveLength(1);
      expect(readFileSync(join(persisted, backups[0]!), 'utf8')).toBe(before);
      expect(statSync(join(persisted, backups[0]!)).mode & 0o777).toBe(0o600);

      expect(readdirSync(checkout), 'something new was left beside the link').toEqual(['.env']);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('refuses a link through a directory that does not exist, with 64, and writes nothing', () => {
    const root = mkdtempSync(join(tmpdir(), 'envfix-link-'));
    const checkout = join(root, 'checkout');
    mkdirSync(checkout);
    const target = join(root, 'no', 'such', 'dir', '.env');
    const link = join(checkout, '.env');
    symlinkSync(target, link);
    try {
      const r = fix(link);
      expect(r.status, r.stderr).toBe(64);
      expect(r.stderr, 'the refusal does not say the link cannot be resolved').toContain('cannot be resolved');
      expect(r.stderr, 'the refusal does not say where the link points').toContain(target);
      expect(readlinkSync(link)).toBe(target);
      expect(readdirSync(checkout), 'something was written beside the link').toEqual(['.env']);
      expect(existsSync(join(root, 'no')), 'a directory on the way was created').toBe(false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe('a refusal always says why', () => {
  it('explains a character that matches none of the named cases', () => {
    // Rob\'s deployment, 2026-09-08: three of five refusals matched no branch of
    // the reason `case` and printed the verdict with no explanation under it. A
    // refusal an operator cannot act on is a refusal they switch off.
    const verdict = check('AMPY=a&b\n');
    expect(verdict.ok).toBe(false);
    const lines = verdict.output.split('\n');
    const at = lines.findIndex((l) => l.includes('AMPY'));
    expect(at).toBeGreaterThan(-1);
    expect(
      lines[at + 1] ?? '',
      'The line under the verdict must be a reason, not the next verdict or the fix.',
    ).toContain('outside the set both parsers read the same way');
  });

  it('does not print the value while explaining it', () => {
    const verdict = check('SECRETY=a&b-not-in-a-log\n');
    expect(verdict.output).not.toContain('a&b-not-in-a-log');
  });
});

describe('it scans the file, it never sources it', () => {
  it('does not execute a command substitution while finding one', () => {
    // The whole reason this runs BEFORE set-task-env.sh's `source`: sourcing a
    // .env containing `$(...)` runs it. The canary is a file the command would
    // create — if it exists afterwards, the checker executed the thing it is
    // supposed to be protecting against.
    const dir = mkdtempSync(join(tmpdir(), 'envcheck-canary-'));
    const canary = join(dir, 'executed');
    const file = join(dir, '.env');
    writeFileSync(file, `EVIL=$(touch ${canary})\n`);
    try {
      let refused = false;
      try {
        execFileSync('bash', [CHECKER, file], { encoding: 'utf8', stdio: 'pipe' });
      } catch {
        refused = true;
      }
      expect(refused, 'a command substitution must be refused').toBe(true);
      expect(
        existsSync(canary),
        'THE CHECKER EXECUTED THE FILE. It must read the text and assign nothing —\n' +
          'a check that runs the hazard in order to report it has already lost.',
      ).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('the seam it guarded, set-task-env.sh, went with Trigger.dev in alpha.18 (0167 T9)', () => {
  it('is gone, and the checker it called is still here to call', () => {
    expect(existsSync(join(REPO_ROOT, 'deploy/compose/set-task-env.sh')), 'set-task-env.sh is back: hold it to calling the checker before its source again').toBe(false);
    expect(existsSync(join(REPO_ROOT, 'deploy/compose/check-env-agreement.sh'))).toBe(true);
  });
});

describe('every instruction to run it names the file (workplan 0186, 2026-12-19)', () => {
  /**
   * The checker takes the file as its argument, and without one it prints its
   * usage and exits 64. Every remedy that sent an operator to it left the file
   * out: five messages of `rotate-secret-key.sh` and its --help, and the
   * runbook's rotation, at step 5 and in its table. Found while preparing
   * T7's sheet. These scripts run from the checkout root, so the file there
   * is `deploy/compose/.env`.
   */
  const NAME = 'check-env-agreement.sh';
  /** What follows the name: `--fix` or not, then the file, or a variable that holds it. */
  const NAMES_THE_FILE = /^ (?:--fix )?(?:deploy\/compose\/\.env\b|\$\{?[A-Za-z_])/;
  /** The text after each time `line` names the checker. */
  const afterTheName = (line: string): string[] => line.split(NAME).slice(1);

  it('in what a compose script prints or runs', () => {
    const compose = join(REPO_ROOT, 'deploy/compose');
    // The checker itself is left out: its usage line names the file `<env-file>`.
    const scripts = readdirSync(compose).filter((f) => f.endsWith('.sh') && f !== NAME);
    const naming: string[] = [];
    const bare: string[] = [];
    for (const script of scripts) {
      const source = readFileSync(join(compose, script), 'utf8');
      const lines = source.split('\n');
      // What it says is every line but a comment, and its opening comment
      // when --help prints that (`sed -n '2,…'`, as rotate-secret-key.sh's does).
      const opening = lines.slice(1, lines.findIndex((l, i) => i > 0 && !l.startsWith('#')));
      const said = [...(/sed -n '2,/.test(source) ? opening : []), ...lines.filter((l) => !/^\s*#/.test(l))];
      for (const line of said) {
        for (const rest of afterTheName(line)) {
          naming.push(script);
          // Quotes dropped, so a call written `"…/check-env-agreement.sh" "$ENV_FILE"` reads as one.
          if (!NAMES_THE_FILE.test(rest.replace(/["']/g, ''))) bare.push(`${script}: ${line.trim()}`);
        }
      }
    }
    expect(
      bare,
      'These send an operator to the checker without the file, and it answers with its usage:\n  ' +
        bare.join('\n  '),
    ).toEqual([]);
    expect(naming, 'the scan no longer sees rotate-secret-key.sh name the checker').toContain('rotate-secret-key.sh');
  });

  it('in the operator runbook', () => {
    // The runbook names the checker only to send an operator to it, so every
    // naming is a command, read to the end of the code span it is in.
    const named = readFileSync(join(REPO_ROOT, 'docs/operator-runbook.md'), 'utf8')
      .split('\n')
      .filter((l) => l.includes(NAME));
    const bare = named.filter((l) => afterTheName(l).some((rest) => !NAMES_THE_FILE.test(rest.split('`')[0] ?? '')));
    expect(
      bare,
      'The runbook sends an operator to the checker without the file:\n  ' + bare.join('\n  '),
    ).toEqual([]);
    expect(named.length, 'the runbook no longer names the checker: is this guard still looking?').toBeGreaterThan(0);
  });
});
