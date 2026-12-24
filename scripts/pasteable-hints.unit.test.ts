// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A command a script prints for a human to paste is part of its interface, and
 * it is expanded by the OPERATOR'S shell before it ever reaches a container.
 *
 * `$POSTGRES_USER` and `$POSTGRES_DB` are set inside the database container and
 * nowhere else. Printed bare they expand to nothing in the operator's shell, `psql`
 * falls back to the host username, and the answer is:
 *
 *   psql: error: connection to server on socket "…" failed:
 *   FATAL:  role "root" does not exist
 *
 * THIS HAS NOW HAPPENED TWICE. It was found and fixed in
 * `seed-demo-dav-content.sh` (#487, "the watch it land hint could not be
 * pasted"), and the test written for it watched that ONE FILE — so when
 * `bootstrap-managed.sh` printed a clear-down remedy in the same shape on
 * 2026-08-23, nothing objected, and an operator pasted it and got the same
 * `role "root" does not exist` back. `smoke-managed.sh`'s run_event hint was
 * carrying the same bug at the same time, unnoticed and unreported.
 *
 * A guard scoped to the file where a bug was found does not stop the class. So
 * this one reads EVERY script in deploy/compose and refuses the shape, wherever
 * it appears and whoever writes it next.
 */

import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const COMPOSE_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'deploy', 'compose');

const scripts = readdirSync(COMPOSE_DIR)
  .filter((f) => f.endsWith('.sh'))
  .map((f) => ({ file: f, text: readFileSync(join(COMPOSE_DIR, f), 'utf8') }));

/**
 * Variables that exist ONLY inside a container. Named rather than derived,
 * because the point is what the OPERATOR'S shell does not have.
 *
 * The first version of this list held `POSTGRES_USER` and `POSTGRES_DB` and
 * nothing else — the two the original bug happened to use. `setup-zitadel.sh`
 * was meanwhile printing `psql "$DATABASE_URL" -c 'DROP DATABASE zitadel'` in
 * the remedy its own 401 refusal points at, and this guard had no opinion,
 * because `DATABASE_URL` was not on a list of two. A rule scoped to the
 * variables a bug happened to use is the same mistake as one scoped to the
 * file it happened in.
 */
const CONTAINER_ONLY = ['POSTGRES_USER', 'POSTGRES_DB', 'POSTGRES_PASSWORD', 'DATABASE_URL', 'DIRECT_DATABASE_URL'];
const CONTAINER_VAR = new RegExp(`\\$\\{?(${CONTAINER_ONLY.join('|')})\\b`);
const CONTAINER_VAR_WITH_DEFAULT = new RegExp(`\\$\\{(${CONTAINER_ONLY.join('|')}):-`);

/** Lines that run OR print a psql call carrying a container-only variable. */
const psqlLines = scripts.flatMap(({ file, text }) =>
  text
    .split('\n')
    .map((line, i) => ({ file, n: i + 1, line }))
    .filter(
      ({ line }) =>
        /\bpsql\b/.test(line) &&
        CONTAINER_VAR.test(line) &&
        // A `${POSTGRES_USER:-openmigrate}` default resolves in ANY shell, so
        // it is not this rule's business — that is a script calling psql for
        // itself, not a line somebody is meant to paste.
        !CONTAINER_VAR_WITH_DEFAULT.test(line),
    ),
);

describe('a psql hint a human is meant to paste', () => {
  it('found some to check', () => {
    // Vacuity guard: if the regex stops matching, every case below passes on an
    // empty list and the guard silently stops guarding — which is the exact
    // failure mode that let this bug come back.
    expect(psqlLines.length, 'no psql-with-container-variable lines found at all').
      toBeGreaterThan(2);
  });

  it('resolves its credentials INSIDE the container, never in the pasting shell', () => {
    const bare = psqlLines.filter(({ line }) => !/\bsh -l?c\b/.test(line));
    expect(
      bare.map(({ file, n, line }) => `${file}:${n}: ${line.trim()}`),
      'expands to nothing in the operator\'s shell — `FATAL: role "root" does not exist`',
    ).toEqual([]);
  });

  it('keeps the dollar signs literal all the way to that container', () => {
    // `sh -c` with the right words in the wrong quotes is no better: inside
    // DOUBLE quotes the operator's shell expands the name before `sh` sees it.
    // Either single-quote the whole `sh -c` argument, or backslash-escape the
    // dollars so what PRINTS still carries them.
    const inSingles = new RegExp(`sh -l?c '[^']*\\$\\{?(${CONTAINER_ONLY.join('|')})`);
    const escaped = new RegExp(`\\\\\\$\\{?(${CONTAINER_ONLY.join('|')})`);
    const leaky = psqlLines.filter(({ line }) => !inSingles.test(line) && !escaped.test(line));
    expect(
      leaky.map(({ file, n, line }) => `${file}:${n}: ${line.trim()}`),
      'the operator\'s shell expands these before the container ever sees them',
    ).toEqual([]);
  });

  /**
   * WHICH FORM IS RIGHT DEPENDS ON WHETHER THE LINE IS PRINTED OR READ, and
   * both wrong answers were live in this repo at the same time. Proved at a
   * shell, not reasoned about:
   *
   *   echo "… sh -c 'psql -U \\"$POSTGRES_USER\\" …'"   → psql -U ""
   *   echo "… sh -c 'psql -U \\"\\$POSTGRES_USER\\" …'"  → psql -U "$POSTGRES_USER"
   *   sh -c 'echo psql -U "\\$POSTGRES_USER"'          → psql -U $POSTGRES_USER
   *   sh -c 'echo psql -U "$POSTGRES_USER"'            → psql -U openmigrate
   *
   * So an `echo` needs the backslash — bash eats one level and prints a literal
   * `$` — and a COMMENT must not have it, because nothing eats it and the
   * operator copies the backslash too, leaving `sh` an ESCAPED dollar inside
   * double quotes and psql asking for a role literally named `$POSTGRES_USER`.
   *
   * Both end at the same printed text, which is the point: whatever the source
   * form, what reaches the operator is `psql -U "$POSTGRES_USER"`.
   *
   * The comment half of this shipped broken in the fix for the previous bug —
   * the guard accepted `\\$` in either context, so correcting the
   * REPROVISIONING note introduced a new way for the same line to fail.
   */
  const escapedDollar = new RegExp(`\\\\\\$\\{?(${CONTAINER_ONLY.join('|')})`);
  const bareDollar = new RegExp(`(^|[^\\\\])\\$\\{?(${CONTAINER_ONLY.join('|')})`);

  it('does NOT escape the dollars in a comment, which nothing strips', () => {
    const wrong = psqlLines.filter(({ line }) => /^\s*#/.test(line) && escapedDollar.test(line));
    expect(
      wrong.map(({ file, n, line }) => `${file}:${n}: ${line.trim()}`),
      'a comment is copied verbatim, so the backslash reaches the container and psql asks for a role named `$POSTGRES_USER`',
    ).toEqual([]);
  });

  it('DOES escape them in an echo, whose own shell would eat the name first', () => {
    // Nested single quotes inside a double-quoted `echo` protect nothing: the
    // script's shell expands `$POSTGRES_USER` before `echo` ever runs, and on a
    // machine where it is unset the hint prints `psql -U ""`. That is #487.
    const printed = psqlLines.filter(({ line }) => /\b(echo|printf)\s+"/.test(line) && !/^\s*#/.test(line));
    const wrong = printed.filter(({ line }) => !escapedDollar.test(line) && bareDollar.test(line));
    expect(
      wrong.map(({ file, n, line }) => `${file}:${n}: ${line.trim()}`),
      "the printing shell expands the name before it is printed — an unset one prints `psql -U \"\"`",
    ).toEqual([]);
    // Vacuity: this only means anything while such lines exist.
    expect(printed.length, 'no echo-printed psql hints found at all').toBeGreaterThan(0);
  });

  it('the clear-down remedy is idempotent, so a second paste is not an error', () => {
    // It is printed at a moment when somebody is already debugging; pasting it
    // twice must not add a failure to the pile they are reading.
    //
    // THIS CASE USED TO READ ONE FILE — `bootstrap-managed.sh`, where the bug
    // was found — inside the very test whose header says a guard scoped to one
    // file does not stop the class. `setup-zitadel.sh` was printing a bare
    // `DROP DATABASE zitadel` the whole time.
    const drops = scripts.flatMap(({ file, text }) =>
      text
        .split('\n')
        .map((line, i) => ({ file, n: i + 1, line }))
        .filter(({ line }) => /DROP DATABASE/.test(line)),
    );
    expect(drops.length, 'the clear-down remedy has gone missing').toBeGreaterThan(0);
    expect(
      drops
        .filter(({ line }) => !/DROP DATABASE IF EXISTS/.test(line))
        .map(({ file, n, line }) => `${file}:${n}: ${line.trim()}`),
      'DROP DATABASE without IF EXISTS errors on a second run',
    ).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
/**
 * A VOLUME NAME IS PART OF THE REMEDY, AND COMPOSE PREFIXES IT.
 *
 * `docker volume rm compose_zitadel_machinekey` sat in the REPROVISIONING note
 * that `setup-zitadel.sh`'s own 401 refusal points at. The project was
 * `ownpace-managed`, so the volume was `ownpace-managed_zitadel_machinekey` and
 * the printed name matched nothing. `docker volume rm` answers "no such
 * volume" — a line an operator working through a four-step recipe reads as
 * "already gone" rather than "you have not done this step".
 *
 * The cost of getting it wrong is precise: the provisioning token is written
 * at FIRST INIT only, so clearing the database while keeping the volume leaves
 * a token for an instance that no longer exists, and every call is refused
 * with `Errors.Token.Invalid`. E2E (managed) #50 spent a run proving it.
 *
 * AND THE PREFIX IS THE STACK'S OWN (workplan 0132 T1). With a second stack,
 * `ownpace-live`, beside the OTA stack on one Docker daemon, a recipe that
 * spelled the prefix out named the OTA stack's volume on live's box too, and
 * there `docker volume rm` does not answer "no such volume": it removes the
 * other stack's state. So a name a script runs or prints is BUILT from the
 * project its checkout drives, `${COMPOSE_PROJECT}_<volume>`, filled in when
 * the line runs or prints, and `COMPOSE_PROJECT` comes from `compose_project`
 * in `env-read.sh`. A comment is filled in by nobody, so there the project is
 * the placeholder `<project>`, which a paste cannot mistake for a real name.
 *
 * The volume half is read from `managed.yml`, so a rename cannot drift past this.
 */
describe('a docker volume a human is meant to remove', () => {
  const compose = readFileSync(join(COMPOSE_DIR, 'managed.yml'), 'utf8');
  // Walked line by line rather than matched as a block: the first draft ended
  // the block with `\Z`, which JavaScript reads as a literal `Z`, so it parsed
  // nothing and every volume name looked invalid. A guard that flags
  // everything is as useless as one that flags nothing.
  const declared: string[] = [];
  let inVolumes = false;
  for (const line of compose.split('\n')) {
    if (/^volumes:\s*$/.test(line)) {
      inVolumes = true;
      continue;
    }
    if (inVolumes && /^\S/.test(line)) break; // the next top-level key ends it
    const m = inVolumes ? /^ {2}([A-Za-z0-9_-]+):/.exec(line) : null;
    if (m?.[1]) declared.push(m[1]);
  }

  /**
   * Every volume a compose script names to `docker volume rm` or to a
   * `docker run -v`, in code, in a printed recipe or in a comment. A name that
   * is one whole variable (`"$VOLUME"`) is the script's own business, and
   * `two-stacks-on-one-box` runs the script that has one.
   */
  const named = scripts.flatMap(({ file, text }) =>
    text
      .split('\n')
      .map((line, i) => ({ file, n: i + 1, line }))
      .flatMap(({ file: f, n, line }) =>
        [
          ...line.matchAll(/docker volume rm(?:\s+-f)?\s+("?)([^\s"]+)\1/g),
          ...line.matchAll(/docker run\b.*?\s-v\s+("?)([^\s":]+):/g),
        ]
          .map((m) => m[2] as string)
          .filter((name) => !/^\$\{?[A-Za-z_][A-Za-z0-9_]*\}?$/.test(name))
          .map((name) => ({ file: f, n, line, name, comment: /^\s*#/.test(line) })),
      ),
  );

  it('read the volumes out of managed.yml', () => {
    expect(declared, 'no volumes parsed out of managed.yml').toContain('zitadel_machinekey');
  });

  it('found some to check', () => {
    expect(named.filter((v) => !v.comment).length, 'no printed or run volume names found at all').
      toBeGreaterThan(2);
  });

  it('builds the name from this stack\'s project, for a volume managed.yml declares', () => {
    const wrong = named.filter(({ name, comment }) => {
      const m = (comment ? /^<project>_(.+)$/ : /^\$\{COMPOSE_PROJECT\}_(.+)$/).exec(name);
      return !m || !declared.includes(m[1] as string);
    });
    expect(
      wrong.map(
        ({ file, n, name, comment }) =>
          `${file}:${n}: '${name}' — expected ${comment ? '<project>' : '${COMPOSE_PROJECT}'}_<one of ${declared.join(', ')}>`,
      ),
      'a prefix written out names one stack on every box, and on the other box it is the wrong one',
    ).toEqual([]);
  });

  it('sets COMPOSE_PROJECT from the one reader wherever it is used', () => {
    const users = scripts.filter(({ text }) => /\$\{COMPOSE_PROJECT\}/.test(text));
    expect(users.length).toBeGreaterThan(0);
    expect(
      users
        .filter(({ text }) => !/^\s*COMPOSE_PROJECT="\$\(compose_project "\$\{SCRIPT_DIR\}"\)"/m.test(text))
        .map(({ file }) => file),
      'COMPOSE_PROJECT unset prints `_zitadel_machinekey`, which is "no such volume" again',
    ).toEqual([]);
  });
});

/**
 * AND A HINT THAT NAMES A SCRIPT MUST CALL IT THE WAY THE SCRIPT TAKES IT.
 *
 * `env-upsert.sh` takes the env FILE first and key/value pairs after it:
 *
 *   env-upsert.sh <env-file> KEY=VALUE [KEY=VALUE ...]
 *
 * Printed without the file, the first `KEY=VALUE` is read AS the file — so the
 * paste fails on a path that was never a path, and the message that was meant
 * to unblock somebody is one more thing to debug. This was written into the
 * loopback refusal added the same night, and into the pull request telling the
 * owner to run it; the correct two-argument form was three lines further down
 * the same file and in two places in the bring-up doc.
 *
 * Same shape as the psql rule above and caught the same way: read every script
 * and every doc, and refuse the form rather than the instance.
 */
const DOCS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs');
const upsertSources = [
  ...scripts,
  ...readdirSync(DOCS_DIR)
    .filter((f) => f.endsWith('.md'))
    .map((f) => ({ file: `docs/${f}`, text: readFileSync(join(DOCS_DIR, f), 'utf8') })),
];

/**
 * An invocation is every line naming the script and then something. The first
 * argument after it (skipping `--if-absent`) must not be a KEY=VALUE — that is
 * the file slot.
 *
 * NAMING IT INCLUDES NAMING IT THROUGH A VARIABLE, and leaving that out made
 * this guard blind to the exact line it was written for: `setup-zitadel.sh`
 * holds `UPSERT="${SCRIPT_DIR}/env-upsert.sh"` and prints `${UPSERT} …`, so a
 * rule that matched only the literal filename saw nothing there. Found by
 * breaking the fixed line and watching the guard stay green — which is the
 * whole reason to break a test rather than admire it.
 *
 * So each file is scanned for its own aliases first. Any name is handled, not
 * the one this repository happens to use.
 */
const upsertCalls = upsertSources.flatMap(({ file, text }) => {
  const aliases = [...text.matchAll(/^\s*([A-Za-z_][A-Za-z0-9_]*)=[^\n]*env-upsert\.sh/gm)].map(
    (m) => m[1]!,
  );
  const names = ['env-upsert\\.sh', ...aliases.map((a) => `\\$\\{?${a}\\}?`)];
  const call = new RegExp(`(?:${names.join('|')})\\s+\\S`);
  return text
    .split('\n')
    .map((line, i) => ({ file, n: i + 1, line }))
    .filter(({ line }) => call.test(line) && !/^\s*[A-Za-z_][A-Za-z0-9_]*=/.test(line));
});

describe('a hint that names env-upsert.sh calls it the way it is written', () => {
  it('read the real files', () => {
    // Vacuity guard: a regex that stops matching turns the case below green.
    expect(upsertCalls.length).toBeGreaterThan(2);
  });

  it('always passes the env FILE before the first KEY=VALUE', () => {
    const wrong = upsertCalls.filter(({ line }) => {
      const after =
        /(?:env-upsert\.sh|\$\{?[A-Za-z_][A-Za-z0-9_]*\}?)\s+(.*)$/.exec(line)?.[1] ?? '';
      const args = after.split(/\s+/).filter(Boolean);
      const first = args[0] === '--if-absent' ? args[1] : args[0];
      // No argument at all on the line is prose referring to the script, not a
      // call — `and \`env-upsert.sh\` JWT_ISSUER by hand` is a sentence.
      if (!first) return false;
      return /^[A-Z_][A-Z0-9_]*=/.test(first);
    });
    expect(
      wrong.map(({ file, n, line }) => `${file}:${n}: ${line.trim()}`),
      'env-upsert.sh takes <env-file> first — a KEY=VALUE there is read AS the file',
    ).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
/**
 * A COMMAND THAT DELETES A STACK'S VOLUMES NAMES THE STACK (2026-12-24).
 *
 * `docker compose down -v` with no file and no project acts on whatever
 * compose file the shell's folder has, or a folder above it. From this
 * repository's own folder that is none, so somebody who thinks their data is
 * deleted still has it; from another project's folder it is that project's,
 * and its data is gone. The appliance advised it that way at a start that
 * failed and at the end of `forget-me`, and TROUBLESHOOTING.md in "Reset
 * Everything". So whatever a program here prints, and whatever a document has
 * in a block to paste, names a file (`-f`) or a project (`-p`).
 *
 * Read: the code blocks of docs/*.md and of every README there is to start a
 * stack from, and the text the products' own sources hold outside comments.
 * `forget-me` puts its command together (`ownersCommand`), so no line of it has
 * the whole of it: `forget-me.unit.test.ts` holds that one.
 */
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Every line inside a fenced block, by its number. */
function fencedLines(text: string): { n: number; line: string }[] {
  let fenced = false;
  return text.split('\n').flatMap((line, i) => {
    if (/^\s*(?:```|~~~)/.test(line)) {
      fenced = !fenced;
      return [];
    }
    return fenced ? [{ n: i + 1, line }] : [];
  });
}

/** The products' sources, tests left out: `apps/*` and `packages/*`. */
function productSources(): string[] {
  return ['apps', 'packages'].flatMap((top) =>
    readdirSync(join(ROOT, top)).flatMap((name) => {
      const src = join(ROOT, top, name, 'src');
      if (!existsSync(src)) return [];
      return readdirSync(src, { recursive: true, encoding: 'utf8' })
        .filter((f) => /\.(?:ts|tsx)$/.test(f) && !/\.(?:test|spec)\.tsx?$/.test(f))
        .map((f) => relative(ROOT, join(src, f)));
    }),
  );
}

/** A `docker compose … down` that takes the volumes with it, and what stands before its `down`. */
const REMOVES_VOLUMES = /docker compose\b([^`'"\n]*?)\bdown\b[^`'"\n]*?\s(?:-v|--volumes)\b/g;
const namesItsStack = (before: string): boolean => /\s(?:-f|--file|-p|--project-name)[ =]\S/.test(before);

describe('a command that deletes the volumes of a stack', () => {
  const pasted = [
    ...readdirSync(join(ROOT, 'docs')).filter((f) => f.endsWith('.md')).map((f) => join('docs', f)),
    'README.md',
    join('deploy', 'selfhost', 'README.md'),
  ].flatMap((file) => fencedLines(readFileSync(join(ROOT, file), 'utf8')).map((l) => ({ file, ...l })));
  const printed = productSources().flatMap((file) =>
    readFileSync(join(ROOT, file), 'utf8')
      .split('\n')
      .map((line, i) => ({ file, n: i + 1, line }))
      .filter(({ line }) => !/^\s*(?:\/\/|\/?\*)/.test(line)),
  );
  const removals = [...pasted, ...printed].flatMap(({ file, n, line }) =>
    [...line.matchAll(REMOVES_VOLUMES)].map((m) => ({ file, n, before: m[1] as string, line: line.trim() })),
  );

  it('is found in the documents, and would be in the text a program prints', () => {
    expect(removals.map((r) => r.file)).toEqual(
      expect.arrayContaining([
        join('docs', 'operator-runbook.md'),
        join('docs', 'selfhost-ending-the-service.md'),
        join('docs', 'selfhost-quickstart.md'),
      ]),
    );
    expect(printed.some(({ file }) => file === join('apps', 'selfhost', 'src', 'index.ts'))).toBe(true);
  });

  it('names the compose file or the project it means', () => {
    expect(
      removals.filter((r) => !namesItsStack(r.before)).map((r) => `${r.file}:${r.n}: ${r.line}`),
      'without -f or -p it acts on whatever compose file the folder has',
    ).toEqual([]);
  });

  it('reads one that names none as naming none', () => {
    const before = (command: string): string => [...command.matchAll(REMOVES_VOLUMES)][0]?.[1] ?? 'not found';
    expect(namesItsStack(before('docker compose down -v'))).toBe(false);
    expect(namesItsStack(before('docker compose down --remove-orphans --volumes'))).toBe(false);
    expect(namesItsStack(before('docker compose -f managed.yml down -v'))).toBe(true);
    expect(namesItsStack(before('docker compose -p <old> down -v --remove-orphans'))).toBe(true);
    expect([...'docker compose down'.matchAll(REMOVES_VOLUMES)]).toEqual([]);
  });
});
