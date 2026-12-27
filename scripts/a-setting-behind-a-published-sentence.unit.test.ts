// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A SETTING BEHIND A PUBLISHED SENTENCE (privacy §4.5, §4.7 and §9, the Alpha
 * conditions §2, §3 and §6; workplan 0139).
 *
 * Six settings of live's `.env` decide whether sentences testers read are
 * true, and nothing read them after they were typed:
 *
 *   - `OWNPACE_STAGE`: only the word `alpha` runs the Alpha's rules
 *     (`holdsAtCeiling`, `alphaFrom`). A mistyped one is read as no Alpha: new
 *     first copies wait at a ceiling, nobody is asked to accept the texts, and
 *     nothing says so;
 *   - `BACKUP_RETENTION_DAYS`: the days a closing customer is told a copy can
 *     still hold their data, which §9 publishes as a number. One that is no
 *     number is refused only when somebody closes their organisation;
 *   - `LEDGER_RETENTION_DAYS`: how long a pass's log lines are kept, §9's other
 *     number. One that is no number fails the hourly retention, and every line
 *     stays;
 *   - `ZAMMAD_URL`: with a token beside it, a problem report goes to a helpdesk
 *     the privacy policy does not name, and not by mail as §4.5 says;
 *   - `OWNPACE_WHO_WRITES`: exactly `true` offers the list of who writes to a
 *     mailbox, which rests on §4.7 saying what such a list reads and keeps;
 *   - `OWNPACE_WHO_WRITES_ACCOUNTS`: exactly `true` offers that list for a
 *     mailbox added under Accounts as well, in no migration. §4.7 speaks of a
 *     mailbox you migrate, so until the policy says the other list too this
 *     one is not on (workplan 0188 §12; the two since 2026-12-27). Until that
 *     day the rule stood in `managed.env.example`, for whoever read it there.
 *
 * `deploy/compose/settings-check.sh` reads what the api's and the worker's
 * containers were started with, and what `site/legal/privacy.md` and
 * `privacy.nl.md` of the checkout say, and compares the two. It is the daily
 * duty `settings`, and `deploy-check.sh after` runs it once a deploy took.
 *
 * WHAT IS ASSERTED, on a staged checkout with the real legal texts and
 * `docker` as a stub that answers for the two containers:
 *
 *   Values that agree with the policy pass; each setting gone wrong in one
 *   container is one failed line that names it and the container; the value it
 *   has is never printed, since `deploy-check.sh -v` shows these lines and
 *   promises that.
 *
 *   It follows the text and not a number of its own: a policy that says 30 days
 *   in both languages asks 30. One that no longer says it, says it only in a
 *   comment, or says two different numbers, fails, and is never taken for
 *   agreement (hard rule 9). So a rewording of a sentence it reads fails here
 *   first: the texts staged are the repository's.
 *
 *   It never passes a value that the code reads otherwise: over a list of ways
 *   to write each setting, an `ok` means the code's own reader
 *   (`retentionDaysFromEnv`, `backupRetentionDaysFromEnv`, `holdsAtCeiling`,
 *   `alphaFrom`, `zammadConfigFrom`, `whoWritesAvailability`,
 *   `whoWritesFromAccountsAvailability`) gives what the text says.
 *
 * What the duty and the deploy's check do with its exit is held by
 * `a-duty-the-gate-used-to-do` and `a-deploy-that-checks-itself`.
 */

import { describe, it, expect, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { retentionDaysFromEnv } from '@openmig/ledger';
import { holdsAtCeiling } from '@openmig/managed';
import { backupRetentionDaysFromEnv, whoWritesAvailability, whoWritesFromAccountsAvailability } from '@openmig/shared';
import { alphaFrom } from '../apps/api/src/access-notify.ts';
import { zammadConfigFrom } from '../apps/api/src/services/zammad.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const COMPOSE_DIR = join(ROOT, 'deploy/compose');
const CHECK_REL = 'deploy/compose/settings-check.sh';

const tempDirs: string[] = [];
afterAll(() => {
  for (const d of tempDirs) rmSync(d, { recursive: true, force: true });
});

const SENTINEL = 'sentinel-0c55ad';
const LIVE_ENV = ['COMPOSE_PROJECT_NAME=ownpace-live', 'STACK_KIND=production', `POSTGRES_PASSWORD=${SENTINEL}`, ''].join('\n');

type Env = Record<string, string>;
/** The values the privacy policy asks for, as `managed.yml` hands a container its keys: one left empty is there, and empty. */
const OFF: Env = { OWNPACE_WHO_WRITES: '', OWNPACE_WHO_WRITES_ACCOUNTS: '' };
const API: Env = { POSTGRES_PASSWORD: SENTINEL, BACKUP_RETENTION_DAYS: '7', ZAMMAD_URL: '', ZAMMAD_TOKEN: '', OWNPACE_STAGE: 'alpha', ...OFF };
const WORKER: Env = { POSTGRES_PASSWORD: SENTINEL, LEDGER_RETENTION_DAYS: '', OWNPACE_STAGE: 'alpha', ...OFF };

const DOCKER_STUB = `#!/usr/bin/env bash
echo "docker $*" >>"$STUB_LOG"
[ -z "\${STUB_DOCKER_FAIL:-}" ] || { echo "Cannot connect to the Docker daemon. Is the docker daemon running?" >&2; exit 1; }
case "$1 $2" in
  "ps -q")
    for a in "$@"; do case "$a" in label=com.docker.compose.service=*) s="\${a##*=}" ;; label=com.docker.compose.project=*) p="\${a##*=}" ;; esac; done
    [ "$p" = ownpace-live ] && [ -f "$STUB_DIR/$s.env" ] && echo "id-$s"; exit 0 ;;
  "container inspect") cat "$STUB_DIR/\${@: -1}.env" 2>/dev/null || cat "$STUB_DIR/$(sed 's/^id-//' <<<"\${@: -1}").env" ;;
  *) echo "docker stub: not expected: $*" >&2; exit 99 ;;
esac
`;

interface Options {
  api?: Env | null;
  worker?: Env | null;
  dotEnv?: string;
  /** Rewrites the two texts before they are staged. */
  text?: (text: string, lang: 'en' | 'nl') => string;
  env?: NodeJS.ProcessEnv;
}

function check(opts: Options = {}) {
  if (!existsSync(join(ROOT, CHECK_REL))) throw new Error(`${CHECK_REL} does not exist`);
  const root = mkdtempSync(join(tmpdir(), 'settings-check-'));
  tempDirs.push(root);
  const compose = join(root, 'deploy', 'compose');
  const legal = join(root, 'site', 'legal');
  const bin = join(root, 'bin');
  for (const d of [compose, legal, bin]) mkdirSync(d, { recursive: true });
  for (const f of ['settings-check.sh', 'env-read.sh', 'stack-kind.sh', 'managed.yml']) copyFileSync(join(COMPOSE_DIR, f), join(compose, f));
  chmodSync(join(compose, 'settings-check.sh'), 0o755);
  writeFileSync(join(compose, '.env'), opts.dotEnv ?? LIVE_ENV);
  for (const [file, lang] of [
    ['privacy.md', 'en'],
    ['privacy.nl.md', 'nl'],
  ] as const) {
    const text = readFileSync(join(ROOT, 'site/legal', file), 'utf8');
    writeFileSync(join(legal, file), opts.text ? opts.text(text, lang) : text);
  }
  writeFileSync(join(bin, 'docker'), DOCKER_STUB);
  chmodSync(join(bin, 'docker'), 0o755);
  const put = (service: string, env: Env | null): void => {
    if (env) writeFileSync(join(root, `${service}.env`), Object.entries(env).map(([k, v]) => `${k}=${v}\n`).join('') + '\n');
  };
  put('api', opts.api === undefined ? API : opts.api);
  put('worker', opts.worker === undefined ? WORKER : opts.worker);
  const log = join(root, 'calls.log');
  writeFileSync(log, '');
  const r = spawnSync(join(compose, 'settings-check.sh'), [], {
    encoding: 'utf8',
    env: { PATH: `${bin}:${process.env.PATH ?? '/usr/bin:/bin'}`, HOME: root, STUB_DIR: root, STUB_LOG: log, ...opts.env },
    cwd: root,
    timeout: 30_000,
  });
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  expect(out, 'it printed a secret from a container').not.toContain(SENTINEL);
  const lines = out.split('\n').filter(Boolean);
  return {
    status: r.status ?? -1,
    out,
    /** The settings it says do not agree, in order, each as `KEY (container)`. */
    wrong: lines.flatMap((l) => /^\[settings-check\] NOT AS PUBLISHED: ([A-Z_]+ \([a-z]+\))/.exec(l)?.[1] ?? []),
    ok: lines.flatMap((l) => /^\[settings-check\] ok: ([A-Z_]+ \([a-z]+\))/.exec(l)?.[1] ?? []),
    calls: readFileSync(log, 'utf8').split('\n').filter(Boolean),
  };
}

const WHO_WRITES = ['OWNPACE_WHO_WRITES (api)', 'OWNPACE_WHO_WRITES (worker)'];
const WHO_WRITES_ACCOUNTS = ['OWNPACE_WHO_WRITES_ACCOUNTS (api)', 'OWNPACE_WHO_WRITES_ACCOUNTS (worker)'];
const EVERY = [
  'OWNPACE_STAGE (api)',
  'OWNPACE_STAGE (worker)',
  'BACKUP_RETENTION_DAYS (api)',
  'LEDGER_RETENTION_DAYS (worker)',
  'ZAMMAD_URL (api)',
  ...WHO_WRITES,
  ...WHO_WRITES_ACCOUNTS,
];

describe("live's settings, held to what the privacy policy says", () => {
  it('as they should be: each one ok, by its name and its container, exit 0', () => {
    const r = check();
    expect(r.status, r.out).toBe(0);
    expect(r.ok).toEqual(EVERY);
    expect(r.wrong).toEqual([]);
    expect(r.calls.filter((c) => !/^docker (?:ps -q --filter|container inspect --format)/.test(c)), 'it asks Docker, and changes nothing').toEqual([]);
  });

  it.each([
    ['a mistyped stage in the api', { api: { ...API, OWNPACE_STAGE: 'alhpa' } }, 'OWNPACE_STAGE (api)', 'alhpa'],
    ['a stage that is another word', { api: { ...API, OWNPACE_STAGE: 'beta-run' } }, 'OWNPACE_STAGE (api)', 'beta-run'],
    ['no stage in the worker, with the api as it should be', { worker: { ...WORKER, OWNPACE_STAGE: '' } }, 'OWNPACE_STAGE (worker)', null],
    ['a longer copy than §9 says', { api: { ...API, BACKUP_RETENTION_DAYS: '30' } }, 'BACKUP_RETENTION_DAYS (api)', '30'],
    ['no copy, where §9 says one of 7 days', { api: { ...API, BACKUP_RETENTION_DAYS: '0' } }, 'BACKUP_RETENTION_DAYS (api)', ' 0 '],
    ['days in words', { api: { ...API, BACKUP_RETENTION_DAYS: 'a-whole-week' } }, 'BACKUP_RETENTION_DAYS (api)', 'a-whole-week'],
    ['log lines kept longer than §9 says', { worker: { ...WORKER, LEDGER_RETENTION_DAYS: '90' } }, 'LEDGER_RETENTION_DAYS (worker)', '90'],
    ['log lines gone sooner than §9 says', { worker: { ...WORKER, LEDGER_RETENTION_DAYS: '14' } }, 'LEDGER_RETENTION_DAYS (worker)', '14'],
    ['log days in words, which fails the retention itself', { worker: { ...WORKER, LEDGER_RETENTION_DAYS: 'two-months' } }, 'LEDGER_RETENTION_DAYS (worker)', 'two-months'],
    [
      'a helpdesk with its token',
      { api: { ...API, ZAMMAD_URL: 'https://help.example.org', ZAMMAD_TOKEN: SENTINEL } },
      'ZAMMAD_URL (api)',
      'help.example.org',
    ],
  ] as Array<[string, Options, string, string | null]>)('%s: that one line, exit 1, the others still said', (_what, opts, named, never) => {
    const r = check(opts);
    expect(r.status, r.out).toBe(1);
    expect(r.wrong).toEqual([named]);
    expect(r.ok).toEqual(EVERY.filter((k) => k !== named));
    if (never) expect(r.out, 'it printed the value').not.toContain(never);
  });

  it('a helpdesk without its token sends nothing there, and is said so', () => {
    const r = check({ api: { ...API, ZAMMAD_URL: 'https://help.example.org' } });
    expect(r.status, r.out).toBe(0);
    expect(r.out).toMatch(/ok: ZAMMAD_URL \(api\): .*without ZAMMAD_TOKEN/);
    expect(r.out).not.toContain('help.example.org');
  });

  it('every one wrong is every one named', () => {
    const mistyped = { OWNPACE_WHO_WRITES: 'x', OWNPACE_WHO_WRITES_ACCOUNTS: 'x' };
    const r = check({
      api: { ...API, OWNPACE_STAGE: 'x', BACKUP_RETENTION_DAYS: '1', ZAMMAD_URL: 'https://help.example.org', ZAMMAD_TOKEN: 't', ...mistyped },
      worker: { ...WORKER, OWNPACE_STAGE: 'x', LEDGER_RETENTION_DAYS: '1', ...mistyped },
    });
    expect(r.status).toBe(1);
    expect(r.wrong).toEqual(EVERY);
  });
});

/**
 * WHO WRITES TO A MAILBOX (privacy §4.7; workplan 0188; 2026-12-27). Two
 * switches, each on for exactly `true`. The first offers the list, and §4.7
 * says what such a list reads and keeps. The second offers it for a mailbox
 * added under Accounts, in no migration, which §4.7 does not say: it speaks of
 * a mailbox you migrate. `managed.env.example` said to leave the second unset
 * on every stack whose published policy does not say it, and nothing read
 * whether a stack did.
 */
describe('who writes to a mailbox: two switches, held to §4.7', () => {
  const on = (keys: Env): Options => ({ api: { ...API, ...keys }, worker: { ...WORKER, ...keys } });
  const LIST = { OWNPACE_WHO_WRITES: 'true' };
  const BOTH = { OWNPACE_WHO_WRITES: 'true', OWNPACE_WHO_WRITES_ACCOUNTS: 'true' };
  /** The paragraph 0188 §12.6 proposes, put under §4.7's opening in each language, or in one. */
  const saysAccounts =
    (languages: ReadonlyArray<'en' | 'nl'>) =>
    (t: string, lang: 'en' | 'nl'): string => {
      if (!languages.includes(lang)) return t;
      const [opening, paragraph] =
        lang === 'en'
          ? ['Without your yes, nothing is read for this.', 'You can also make this list for a mailbox you added under Accounts, before it is in any migration.']
          : ['Zonder uw ja wordt hiervoor niets gelezen.', 'U kunt deze lijst ook maken voor een mailbox die u bij Accounts hebt toegevoegd, voordat die in een migratie staat.'];
      if (!t.includes(opening)) throw new Error(`privacy (${lang}) no longer has the sentence this case writes after: ${opening}`);
      return t.replace(opening, `${opening}\n\n${paragraph}`);
    };

  it('the list on, with the section the policy has: ok, and said as on', () => {
    const r = check(on(LIST));
    expect(r.status, r.out).toBe(0);
    expect(r.ok).toEqual(EVERY);
    expect(r.out).toMatch(/ok: OWNPACE_WHO_WRITES \(api\): on, and the privacy policy says what the list reads and keeps \(§4\.7\)/);
    expect(r.out).toMatch(/ok: OWNPACE_WHO_WRITES \(worker\): on, /);
  });

  it.each([
    ['its heading reworded in one language', (t: string, lang: string) => (lang === 'nl' ? t.replace('### 4.7 De lijst van wie er naar een mailbox schrijft', '### 4.7 Wie u nog schrijft') : t)],
    ['its first sentence reworded in one language', (t: string, lang: string) => (lang === 'en' ? t.replace('Only if you say yes, for each mailbox.', 'Whenever you like.') : t)],
    [
      'the section only in a comment',
      (t: string, lang: string) =>
        lang === 'en' ? t.replace('### 4.7 The list of who writes to a mailbox\n\nOnly if you say yes, for each mailbox.', '<!-- ### 4.7 The list of who writes to a mailbox\n\nOnly if you say yes, for each mailbox. -->') : t,
    ],
  ] as Array<[string, (t: string, lang: 'en' | 'nl') => string]>)('the list on, and %s: both containers are named, and it is no agreement', (_what, text) => {
    const r = check({ ...on(LIST), text });
    expect(r.status, r.out).toBe(1);
    expect(r.wrong).toEqual(WHO_WRITES);
    expect(r.out).toContain('site/legal/privacy');
    // Off, the same text is nothing this switch rests on.
    expect(check({ text }).status).toBe(0);
  });

  it('a list from Accounts on, with the policy as it is published today: both containers named, the rest ok', () => {
    const r = check(on(BOTH));
    expect(r.status, r.out).toBe(1);
    expect(r.wrong).toEqual(WHO_WRITES_ACCOUNTS);
    expect(r.ok).toEqual(EVERY.filter((k) => !WHO_WRITES_ACCOUNTS.includes(k)));
    expect(r.out).toContain('workplan 0188 §12');
  });

  it('set beside a list that is off, it is still not what the policy says: turning the list on would turn it on too', () => {
    const r = check(on({ OWNPACE_WHO_WRITES_ACCOUNTS: 'true' }));
    expect(r.status, r.out).toBe(1);
    expect(r.wrong).toEqual(WHO_WRITES_ACCOUNTS);
  });

  it('is ok once the policy says such a list in both languages, and not while one of them does', () => {
    const both = check({ ...on(BOTH), text: saysAccounts(['en', 'nl']) });
    expect(both.status, both.out).toBe(0);
    expect(both.ok).toEqual(EVERY);
    for (const one of [['en'], ['nl']] as const) {
      const r = check({ ...on(BOTH), text: saysAccounts(one) });
      expect(r.status, `${one[0]}: ${r.out}`).toBe(1);
      expect(r.wrong, one[0]).toEqual(WHO_WRITES_ACCOUNTS);
    }
  });

  it.each(['True', 'TRUE', '1', 'yes-please', 'on', 'false', ' true', 'true '])(
    'a switch written %j is no word the code knows: named for each switch and container, and never printed',
    (word) => {
      const r = check(on({ OWNPACE_WHO_WRITES: word, OWNPACE_WHO_WRITES_ACCOUNTS: word }));
      expect(r.status, r.out).toBe(1);
      expect(r.wrong).toEqual([...WHO_WRITES, ...WHO_WRITES_ACCOUNTS]);
      expect(r.out).toContain('It is true, exactly, or empty.');
      if (word === 'yes-please') expect(r.out, 'it printed the value').not.toContain(word);
    },
  );
});

describe('it follows the published text, never a number of its own', () => {
  // replaceAll: the policy's comments quote its own sentences.
  const thirty = (t: string, lang: 'en' | 'nl'): string =>
    lang === 'en'
      ? t.replaceAll("| A pass's log lines | 60 days. |", "| A pass's log lines | 30 days. |").replaceAll('remain in it for at most 7 days', 'remain in it for at most 3 days')
      : t.replaceAll('| De logregels van een ronde | 60 dagen. |', '| De logregels van een ronde | 30 dagen. |').replaceAll('kunnen nog hoogstens 7 dagen in die kopie staan', 'kunnen nog hoogstens 3 dagen in die kopie staan');

  it('a policy with other numbers asks for those', () => {
    const asBefore = check({ text: thirty, api: { ...API }, worker: { ...WORKER } });
    expect(asBefore.wrong).toEqual(['BACKUP_RETENTION_DAYS (api)', 'LEDGER_RETENTION_DAYS (worker)']);
    const moved = check({ text: thirty, api: { ...API, BACKUP_RETENTION_DAYS: '3' }, worker: { ...WORKER, LEDGER_RETENTION_DAYS: '30' } });
    expect(moved.status, moved.out).toBe(0);
  });

  it('once the policy no longer speaks of an Alpha without backups, the stage is empty, and `alpha` is what is wrong', () => {
    const after = (t: string): string => t.replace('**During the Alpha we make no backups**', '**We make a backup every day**').replace('**Tijdens de Alpha maken we geen back-ups**', '**We maken elke dag een back-up**');
    const left = check({ text: after });
    expect(left.wrong).toEqual(['OWNPACE_STAGE (api)', 'OWNPACE_STAGE (worker)']);
    const switched = check({ text: after, api: { ...API, OWNPACE_STAGE: '' }, worker: { ...WORKER, OWNPACE_STAGE: '' } });
    expect(switched.status, switched.out).toBe(0);
  });

  it.each([
    ['a sentence reworded in one language', (t: string, lang: string) => (lang === 'nl' ? t.replace('| De logregels van een ronde | 60 dagen. |', '| Wat een ronde schreef | 60 dagen. |') : t), 'LEDGER_RETENTION_DAYS (worker)'],
    ['two languages with two numbers', (t: string, lang: string) => (lang === 'nl' ? t.replace('| De logregels van een ronde | 60 dagen. |', '| De logregels van een ronde | 90 dagen. |') : t), 'LEDGER_RETENTION_DAYS (worker)'],
    ['a sentence only a comment still quotes', (t: string, lang: string) => (lang === 'en' ? t.replace("| A pass's log lines | 60 days. |", "<!-- | A pass's log lines | 60 days. | -->") : t), 'LEDGER_RETENTION_DAYS (worker)'],
    ['no sentence on where a report goes', (t: string) => t.replace(/sends your report\s+as an email to/, 'opens a ticket for').replace(/uw melding\s+als\s+e-mail\s+naar/, 'uw melding als ticket bij'), 'ZAMMAD_URL (api)'],
  ] as Array<[string, (t: string, lang: 'en' | 'nl') => string, string]>)('%s fails, and is not taken for agreement', (_what, text, named) => {
    const r = check({ text });
    expect(r.status, r.out).toBe(1);
    expect(r.wrong).toEqual([named]);
    expect(r.out).toContain('site/legal/privacy');
  });
});

describe('an ok is what the code itself reads', () => {
  const WAYS = ['', '60', '7', ' 60 ', '060', '60.0', '6e1', '0x3c', '61', '0', '-7', '7 days', '+7', '1e999'];
  const reads = (read: () => number): number | null => {
    try {
      return read();
    } catch {
      return null;
    }
  };

  it('the days: over every way to write them, an ok is the number the text says', () => {
    let passed = 0;
    for (const v of WAYS) {
      const r = check({ api: { ...API, BACKUP_RETENTION_DAYS: v }, worker: { ...WORKER, LEDGER_RETENTION_DAYS: v } });
      if (r.ok.includes('BACKUP_RETENTION_DAYS (api)')) {
        passed++;
        expect(reads(() => backupRetentionDaysFromEnv(v)), `BACKUP_RETENTION_DAYS=${JSON.stringify(v)}`).toBe(7);
      }
      if (r.ok.includes('LEDGER_RETENTION_DAYS (worker)')) {
        passed++;
        expect(reads(() => retentionDaysFromEnv(v)), `LEDGER_RETENTION_DAYS=${JSON.stringify(v)}`).toBe(60);
      }
    }
    // Empty and the plain number, for each of the two at least: not vacuous.
    expect(passed).toBeGreaterThanOrEqual(4);
  });

  it('the stage: an ok is a stage in which both readers run the Alpha', () => {
    let passed = 0;
    for (const v of ['alpha', 'Alpha', ' alpha ', 'ALPHA', '"alpha"', 'alpha-1', 'alhpa', '', 'beta']) {
      const r = check({ api: { ...API, OWNPACE_STAGE: v }, worker: { ...WORKER, OWNPACE_STAGE: v } });
      const said = r.ok.includes('OWNPACE_STAGE (api)');
      expect(r.ok.includes('OWNPACE_STAGE (worker)')).toBe(said);
      expect(said, `OWNPACE_STAGE=${JSON.stringify(v)}`).toBe(!holdsAtCeiling(v) && alphaFrom({ OWNPACE_STAGE: v }));
      if (said) passed++;
    }
    expect(passed).toBe(4);
  });

  it('the helpdesk: an ok is an API that sends no report to one', () => {
    for (const [url, token] of [
      ['', ''],
      ['https://help.example.org', ''],
      ['', 't'],
      ['https://help.example.org', 't'],
      ['  ', 't'],
    ] as const) {
      const env = { ZAMMAD_URL: url, ZAMMAD_TOKEN: token };
      const said = check({ api: { ...API, ...env } }).ok.includes('ZAMMAD_URL (api)');
      expect(said, JSON.stringify(env)).toBe(zammadConfigFrom(env) === undefined);
    }
    // Set wrongly, the form is off: not by mail either, so no ok.
    expect(check({ api: { ...API, ZAMMAD_URL: 'http://help.example.org', ZAMMAD_TOKEN: 't' } }).wrong).toEqual(['ZAMMAD_URL (api)']);
  });
});

describe('an ok for a switch of who writes is what the code itself reads', () => {
  const WORDS = ['', 'true', 'True', 'TRUE', ' true', 'true ', '1', 'yes', 'on', 'false'];
  /** What an ok line says of a switch: on, off, or no ok at all. */
  const said = (out: string, key: string, container: string): 'on' | 'off' | null => {
    const line = out.split('\n').find((l) => l.startsWith(`[settings-check] ok: ${key} (${container}): `));
    if (line === undefined) return null;
    return line.includes(`(${container}): on, `) ? 'on' : 'off';
  };

  it('the list: an ok says on where the code offers it and off where it does not, in both containers', () => {
    let passed = 0;
    for (const v of WORDS) {
      const r = check({ api: { ...API, OWNPACE_WHO_WRITES: v }, worker: { ...WORKER, OWNPACE_WHO_WRITES: v } });
      const api = said(r.out, 'OWNPACE_WHO_WRITES', 'api');
      expect(said(r.out, 'OWNPACE_WHO_WRITES', 'worker'), JSON.stringify(v)).toBe(api);
      if (api === null) continue;
      passed++;
      expect(api === 'on', `OWNPACE_WHO_WRITES=${JSON.stringify(v)}`).toBe(whoWritesAvailability({ OWNPACE_WHO_WRITES: v }));
    }
    // Empty and the one word: not vacuous, and nothing else is called ok.
    expect(passed).toBe(2);
  });

  it('a list from Accounts: an ok says on where the code offers one, with a policy that says it', () => {
    const text = (t: string, lang: 'en' | 'nl'): string =>
      lang === 'en'
        ? t.replace('Without your yes, nothing is read for this.', 'Without your yes, nothing is read for this.\n\nAlso for a mailbox you added under Accounts.')
        : t.replace('Zonder uw ja wordt hiervoor niets gelezen.', 'Zonder uw ja wordt hiervoor niets gelezen.\n\nOok voor een mailbox die u bij Accounts hebt toegevoegd.');
    let passed = 0;
    for (const v of WORDS) {
      const keys = { OWNPACE_WHO_WRITES: 'true', OWNPACE_WHO_WRITES_ACCOUNTS: v };
      const r = check({ api: { ...API, ...keys }, worker: { ...WORKER, ...keys }, text });
      const api = said(r.out, 'OWNPACE_WHO_WRITES_ACCOUNTS', 'api');
      expect(said(r.out, 'OWNPACE_WHO_WRITES_ACCOUNTS', 'worker'), JSON.stringify(v)).toBe(api);
      if (api === null) continue;
      passed++;
      expect(api === 'on', `OWNPACE_WHO_WRITES_ACCOUNTS=${JSON.stringify(v)}`).toBe(whoWritesFromAccountsAvailability(keys));
    }
    expect(passed).toBe(2);
  });
});

describe('what it cannot read is not agreement (hard rule 9)', () => {
  it.each([
    ['no api container', { api: null }],
    ['no worker container', { worker: null }],
    ['a Docker that cannot be asked', { env: { STUB_DOCKER_FAIL: '1' } }],
  ] as Array<[string, Options]>)('%s: exit 1, NOT DONE, and no setting of it is called ok', (_what, opts) => {
    const r = check(opts);
    expect(r.status, r.out).toBe(1);
    expect(r.out).toMatch(/NOT DONE: /);
    const gone = opts.api === null ? 'api' : opts.worker === null ? 'worker' : '(?:api|worker)';
    expect(r.ok.filter((k) => new RegExp(`\\(${gone}\\)`).test(k))).toEqual([]);
  });

  it("refuses the OTA stack's .env before Docker is asked: its texts are nobody's promise", () => {
    const r = check({ dotEnv: `POSTGRES_PASSWORD=${SENTINEL}\n` });
    expect(r.status).toBe(2);
    expect(r.out).toContain('STACK_KIND');
    expect(r.calls).toEqual([]);
  });
});
