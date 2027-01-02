// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE UPGRADE GATE (workplan 0179 T5; the maintainer's D2 (a) of 2026-11-27):
 * the previous release's appliance, with data, upgraded in place to this build.
 *
 * Run by `.github/workflows/e2e.yml` on both nights, Postgres and PGlite
 * (workplan 0181 T4; until then the Postgres night only), after every other
 * gate, as its own compose project (`ownpace-upgrade-gate`, with
 * `deploy/selfhost/compose.upgrade.yml`, and on the PGlite night
 * `compose.pglite.yml` before it) beside the appliance those gates drove. The
 * workflow resolves the release (`scripts/previous-release.mjs`), verifies its
 * signature and hands it here by digest, as UPGRADE_FROM_IMAGE.
 *
 *  1. The released appliance starts on an empty database, with one mapping:
 *     the one the other gates use, under its own id, writing under a folder of
 *     its own. It copies the seeded sources; every data type is read through
 *     `statusAfterAPass`, so a pass the schedule starts across the minute's turn
 *     is joined rather than read half-done.
 *  2. The ledger is read: counts per data type and state, and the migrations.
 *     On Postgres through `psql` in the database's container. On PGlite the
 *     database is a directory the appliance holds open, so the appliance is
 *     stopped and the directory read by the image's own engine in a one-off
 *     container (`PGLITE_READ`): the released image's before the upgrade,
 *     this build's after it.
 *  3. This build's image starts on the same volumes (`--force-recreate`), the
 *     database untouched in between.
 *  4. It is healthy; its migrations apply on top of the released ones, ending at
 *     this build's newest; the ledger's counts are the ones read before; and a
 *     pass after the upgrade completes and changes none of them, but for:
 *
 * THREE SCANS UNDER ONE MESSAGE-ID (workplan 0092 T17) lie in the source before the
 * released appliance starts. A release before alpha.61 has one row for the three, whatever it
 * wrote: alpha.60 brings one of them and passes the others by in silence, alpha.27 writes those
 * that are on their way together, two or all three, and knows of one. This build reads all mail from its beginning once after such an
 * upgrade. It brings what was passed by, and finds what stands there already. From alpha.61 on
 * the release before has a row for each, and then none of the counts changes.
 *
 * THE SECOND LEG (workplan 0181 T9; the owner's "7 yes" of 2026-12-06), with
 * UPGRADE_LEG=postgresql-18, on the PGlite night only. Since alpha.28 the
 * release before is on PostgreSQL 19, so step 3 opens the directory as it is.
 * This leg starts from the last release on PostgreSQL 18 instead
 * (`scripts/previous-release.mjs --last-on-postgresql-18`, alpha.27), whose
 * directory this build carries over to 19 at its first start. Its mapping
 * copies only when the gate asks (`QUIET_CRON`), so what a read finds after a
 * start is what the start left. Then, beside the four tests below:
 *
 *  5. Carried over: PG_VERSION 18 before and 19 after, each read by its own
 *     engine; every row of the item table equal; one directory kept beside
 *     it under the carry-over's name, every row of every table in it as the
 *     release left it, read by the release's engine.
 *  6. Restarted: this build starts again on the carried-over directory, and
 *     its log says it carried over once, every row checked equal, and named
 *     the kept directory at each start.
 *  7. The way back, after the pass of step 4: the quickstart's two renames in
 *     its helper container, the release started on the kept directory, and its
 *     engine reading the ledger, the migrations and every item row it left.
 *
 * It runs for as long as D4 keeps the carry-over shipping: while
 * `scripts/release-line.json` supports an upgrade from a release on
 * PostgreSQL 18. When the line moves past alpha.27, the carry-over and this
 * leg go together (0181 T8): `scripts/previous-release.mjs` then refuses to
 * name the release, and `scripts/a-carry-over-no-gate-tried.unit.test.ts`
 * fails until the workflow's two steps for it are gone.
 *
 * What it does not prove: a newer Postgres server (the database image is this
 * checkout's on both sides), Windows (0181 T5), or the managed edition. And
 * when the two sides carry the same migrations it says so: the upgrade is then
 * of the code only. On PGlite it is the proof, with data, of an upgrade that
 * moves PGlite's own PostgreSQL (0181 T2, T3): the released engine writes the
 * directory, and this build's must open it.
 *
 * Needs, from the workflow: UPGRADE_FROM_IMAGE (`<repo>@sha256:…`, verified),
 * UPGRADE_TO_IMAGE (this build's, already built by the job), SELFHOST_PORT (a
 * port of the gate's own; the helpers of `apply-deletion-lib.ts` read it), and
 * deploy/selfhost/.env and deploy/selfhost/config/mapping.json as the job's
 * earlier steps leave them.
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import {
  BASE_URL,
  DAV_TARGET_USER,
  NEXTCLOUD_URL,
  PASS_WAIT_MS,
  TARGET_DAV_PASSWORD,
  driveUntil,
  nextcloudFetch,
  startMapping,
  statusAfterAPass,
  type DomainStatus,
} from './apply-deletion-lib.ts';
import { scansOf } from './scans-lib.ts';
import {
  AS_OF_COLUMNS,
  LEDGER_COUNTS_SQL,
  MIGRATIONS_SQL,
  PGLITE_READ,
  UPGRADE_MAPPING_ID,
  backendOf,
  carriedOver,
  carryOverLog,
  folderMade,
  folderTakenBack,
  ledgerCounts,
  legOf,
  migrationsCrossed,
  pgliteRead,
  prefixFolderPath,
  upgradeComposeFiles,
  upgradeMapping,
  wayBack,
  wayBackCommands,
  type DatabaseRead,
  type MappingFile,
} from './upgrade-gate-lib.ts';

const FROM_IMAGE = process.env.UPGRADE_FROM_IMAGE ?? '';
const TO_IMAGE = process.env.UPGRADE_TO_IMAGE ?? 'ghcr.io/robbes/ownpace-selfhost:edge';
const PROJECT = 'ownpace-upgrade-gate';
/** The night's override, as the workflow exports it: empty on Postgres, the PGlite file on PGlite. */
const OVERRIDE = process.env.SELFHOST_COMPOSE_OVERRIDE ?? '';
const BACKEND = backendOf(OVERRIDE);
const FILES = upgradeComposeFiles(OVERRIDE);
/** Which leg: the release before (the default), or the last release on PostgreSQL 18 (0181 T9). */
const LEG = legOf(process.env.UPGRADE_LEG ?? '', BACKEND);
const CARRY = LEG === 'postgresql-18';
/** Where the PGlite appliance keeps its database (compose.pglite.yml), and the volume that holds it. */
const PGLITE_ROOT = '/data/state';
const VOLUME = `${PROJECT}_appdata`;
const PG_USER = process.env.POSTGRES_USER || 'openmigrate';
const PG_DB = process.env.POSTGRES_DB || 'openmigrate';

/** The data types the other gates read, in `/status`'s words (selfhost-restart-resume.e2e.test.ts). */
const DOMAINS = ['email', 'calendar', 'contact', 'file', 'task'];

const configDir = mkdtempSync(join(tmpdir(), 'ownpace-upgrade-gate-'));

/** `docker compose` on the gate's own project, with the image it is given. */
function compose(image: string, ...args: string[]): string {
  return execFileSync(
    'docker',
    ['compose', '-p', PROJECT, ...FILES.flatMap((f) => ['-f', f]), ...args],
    {
      encoding: 'utf8',
      env: { ...process.env, SELFHOST_IMAGE: image, UPGRADE_CONFIG_DIR: configDir },
      stdio: ['ignore', 'pipe', 'inherit'],
    },
  );
}

/** One query on the gate's database, as psql -At prints it. */
function sql(image: string, query: string): string {
  return compose(image, 'exec', '-T', 'postgres', 'psql', '-U', PG_USER, '-d', PG_DB, '-Atc', query);
}

const builtMigrations = (): string[] =>
  readdirSync('packages/ledger/migrations').filter((f) => f.endsWith('.sql')).sort();

async function waitHealthy(what: string): Promise<void> {
  const deadline = Date.now() + 180_000;
  while (Date.now() < deadline) {
    const ok = await fetch(`${BASE_URL}/healthz`).then((r) => r.ok, () => false);
    if (ok) return;
    await sleep(2000);
  }
  throw new Error(`${what} never answered /healthz at ${BASE_URL}`);
}

/**
 * The ledger's counts and the migrations, read with `image`'s side.
 *
 * Postgres: through `psql` in the database's container, the appliance running.
 * PGlite: the appliance is stopped, which closes its directory, and the
 * directory is read in a one-off container of the gate's project, on the same
 * volume, by the image's own Node and PGlite (`PGLITE_READ`). `then` says
 * whether the appliance is started again after a PGlite read, for a step of the
 * gate that needs it serving.
 */
async function readTheDatabase(image: string, then: 'start it again' | 'leave it stopped', asOf?: DatabaseRead): Promise<DatabaseRead> {
  if (BACKEND === 'postgres') {
    return {
      ledger: ledgerCounts(sql(image, LEDGER_COUNTS_SQL)),
      migrations: sql(image, MIGRATIONS_SQL).split('\n').filter(Boolean),
    };
  }
  compose(image, 'stop', '--timeout', '60', 'app');
  const read = readADirectory(image, 'pglite', asOf);
  if (then === 'start it again') await startAgain(image);
  return read;
}

/**
 * A PGlite directory on the gate's volume, read by `image`'s own Node and
 * PGlite in a one-off container, the appliance stopped: the database, or the
 * directory a carry-over kept beside it (0181 T9). The item rows also by the
 * columns they had at an earlier read (`asOf`): a later release adds some.
 */
function readADirectory(image: string, name: string, asOf?: DatabaseRead): DatabaseRead {
  const columns = asOf?.pglite ? ['-e', `${AS_OF_COLUMNS}=${JSON.stringify(asOf.pglite.itemColumns)}`] : [];
  return pgliteRead(
    compose(image, 'run', '--rm', '--no-deps', '-T', '-e', `SELFHOST_PGLITE_DIR=${PGLITE_ROOT}/${name}`, ...columns, '--name', `${PROJECT}-read`, 'app', '--input-type=module', '-e', PGLITE_READ),
  );
}

/** The appliance started again on the same volumes, as it was, and serving. */
async function startAgain(image: string): Promise<void> {
  compose(image, 'up', '-d', '--no-build', '--no-deps', '--wait', 'app');
  await waitHealthy(`the appliance (${image}) after its database was read`);
}

/** The appliance's whole log, every start of its container. */
const applianceLog = (image: string): string => compose(image, 'logs', 'app', '--no-color');

/** A pass of every data type, each read once no pass is running. */
async function passEveryDomain(): Promise<Record<string, DomainStatus | null>> {
  const read: Record<string, DomainStatus | null> = {};
  for (const domain of DOMAINS) read[domain] = await statusAfterAPass(UPGRADE_MAPPING_ID, domain);
  return read;
}

/** The target user's own credentials, for the gate's folder on the demo Nextcloud. */
const asTarget = (): Record<string, string> => ({
  Authorization: `Basic ${Buffer.from(`${DAV_TARGET_USER}:${TARGET_DAV_PASSWORD}`).toString('base64')}`,
});

/** The gate's folder on the target, before the released appliance writes (upgrade-gate-lib.ts says why). */
async function makeTheFolder(): Promise<void> {
  const res = await nextcloudFetch(`${NEXTCLOUD_URL}${prefixFolderPath(DAV_TARGET_USER)}`, { method: 'MKCOL', headers: asTarget() });
  console.log(`[upgrade] the gate's folder on the target: ${folderMade(res.status)}`);
}

/** The folder, and everything the gate wrote in it, taken back. */
async function takeTheFolderBack(): Promise<void> {
  const res = await nextcloudFetch(`${NEXTCLOUD_URL}${prefixFolderPath(DAV_TARGET_USER)}`, { method: 'DELETE', headers: asTarget() });
  folderTakenBack(res.status);
}

const down = (): void => {
  try {
    compose(TO_IMAGE, 'down', '-v', '--remove-orphans');
  } catch {
    // Said by compose on stderr; the workflow's Cleanup step takes the project down again.
  }
};

const scans = scansOf(`upgrade-${Date.now()}-${process.pid}`);
/** Every scan out of both accounts: what the walk of the scans left is not this gate's, and this gate leaves none. */
const takeTheScansAway = (): void => (['old', 'new'] as const).forEach((account) => scans.hand(account, 'remove'));
/** Which of the three the released appliance brought. */
let broughtByTheRelease: number[] = [];

let releasedPass: Record<string, DomainStatus | null> = {};
let before: DatabaseRead = { ledger: {}, migrations: [] };
let afterTheUpgrade: DatabaseRead = { ledger: {}, migrations: [] };
/** The carry-over leg's: the directory kept beside the database, read by the released engine after the upgrade. */
let theKept: DatabaseRead = { ledger: {}, migrations: [] };
/** How many times this build has started on the upgraded database, for the log's count. */
let startsOfThisBuild = 0;

describe('the upgrade gate: the previous release, with data, upgraded in place to this build', () => {
  beforeAll(async () => {
    if (!/^[^@\s]+@sha256:[0-9a-f]{64}$/.test(FROM_IMAGE)) {
      throw new Error(
        `UPGRADE_FROM_IMAGE must name the released appliance by digest (<repo>@sha256:…); it is "${FROM_IMAGE}". ` +
          'The workflow resolves it with scripts/previous-release.mjs and verifies its signature first.',
      );
    }
    const prepared = JSON.parse(readFileSync('deploy/selfhost/config/mapping.json', 'utf8')) as MappingFile;
    writeFileSync(join(configDir, 'mapping.json'), JSON.stringify(upgradeMapping(prepared, LEG), null, 2));
    // The appliance runs as uid 10001, and the released appliance's launcher
    // writes a probe file here (builds since 2026-12-19 only read it).
    chmodSync(configDir, 0o777);
    chmodSync(join(configDir, 'mapping.json'), 0o644);

    takeTheScansAway();
    scans.hand('old', 'put', 1, 2, 3);

    down();
    compose(FROM_IMAGE, 'pull', 'app');
    compose(FROM_IMAGE, 'up', '-d', '--no-build', '--wait');
    await waitHealthy(`the released appliance (${FROM_IMAGE})`);
    await makeTheFolder();
    await startMapping(UPGRADE_MAPPING_ID);
    releasedPass = await passEveryDomain();
    broughtByTheRelease = scans.in('new');
    // On PGlite this stops the released appliance, as an operator does before an upgrade.
    before = await readTheDatabase(FROM_IMAGE, 'leave it stopped');

    // The upgrade: this build's image on the same volumes. A Postgres database stays up.
    compose(TO_IMAGE, 'up', '-d', '--no-build', '--no-deps', '--force-recreate', '--wait', 'app');
    await waitHealthy(`the upgraded appliance (${TO_IMAGE})`);
    startsOfThisBuild = 1;
    if (!CARRY) {
      afterTheUpgrade = await readTheDatabase(TO_IMAGE, 'start it again');
      return;
    }
    // The carry-over leg: the carried-over directory read before anything else
    // starts, then the kept one by the released engine, then this build again.
    afterTheUpgrade = await readTheDatabase(TO_IMAGE, 'leave it stopped', before);
    const kept = afterTheUpgrade.pglite?.kept ?? [];
    if (kept.length === 1) theKept = readADirectory(FROM_IMAGE, kept[0]!);
    await startAgain(TO_IMAGE);
    startsOfThisBuild = 2;
  }, 900_000);

  afterAll(async () => {
    // The appliance's own log, before its project goes: a red night's evidence.
    try {
      console.log(compose(TO_IMAGE, 'logs', 'app', '--no-color', '--tail', '150'));
    } catch {
      // Nothing to show: the project never started.
    }
    down();
    rmSync(configDir, { recursive: true, force: true });
    takeTheScansAway();
    await takeTheFolderBack();
  }, 120_000);

  it('the released appliance copied the seeded sources, every data type, before the upgrade', () => {
    console.log(`[upgrade] on ${BACKEND}, from ${FROM_IMAGE}`);
    for (const domain of DOMAINS) {
      expect(releasedPass[domain]?.state, `${domain} on the released appliance`).toBe('completed');
    }
    for (const domain of DOMAINS) {
      const rows = Object.entries(before.ledger).filter(([k]) => k.startsWith(`${domain} `));
      expect(rows.length, `the released appliance's ledger has no ${domain} row`).toBeGreaterThan(0);
    }
    console.log(`[upgrade] of three scans with one Message-ID the release brought ${broughtByTheRelease.join(', ') || 'none'}`);
    // One at least. A release from before 0092 T17 takes a scan for one that it has once the row of another one is written. It copies
    // several at once, so it brings as many as are on their way together: one, all three, and two on a night of 2027-01-02.
    expect(broughtByTheRelease.length, 'the scans that the release brought').toBeGreaterThan(0);
  });

  it("this build starts on the released appliance's database, and its migrations apply on top", () => {
    const { crossed } = migrationsCrossed(before.migrations, afterTheUpgrade.migrations, builtMigrations());
    console.log(
      crossed.length === 0
        ? `[upgrade] the released appliance and this build carry the same ${before.migrations.length} migrations: ` +
            'this upgrade is of the code only, and crosses no migration'
        : `[upgrade] crossed ${crossed.length} migration(s): ${crossed.join(', ')}`,
    );
  });

  it('the ledger holds what it held before the upgrade', () => {
    expect(afterTheUpgrade.ledger).toEqual(before.ledger);
  });

  it.runIf(CARRY)(
    'carried over from PostgreSQL 18: every item row equal, and the 18 directory kept untouched beside it (0181 T9)',
    () => {
      const { keptName, changedByTheStart } = carriedOver({ before, after: afterTheUpgrade, kept: theKept });
      console.log(
        `[upgrade] carried over from PostgreSQL ${before.pglite?.engine} to ${afterTheUpgrade.pglite?.engine}; ` +
          `kept ${keptName}; every row of item equal (${afterTheUpgrade.pglite?.itemAsBefore}, by the ${before.pglite?.itemColumns.length} columns it had); ` +
          `the tables this build's start wrote to: ${changedByTheStart.join(', ') || 'none'}`,
      );
    },
  );

  it.runIf(CARRY)('restarted on the carried-over database: carried over once, the kept directory named at each start', () => {
    const { named } = carryOverLog(applianceLog(TO_IMAGE), startsOfThisBuild);
    console.log(`[upgrade] ${startsOfThisBuild} starts of this build, carried over at the first, the kept directory named ${named} time(s)`);
  });

  it('a pass after the upgrade completes, every data type, and changes none of the counts, but brings the scans that the release passed by', async () => {
    const after = await passEveryDomain();
    for (const domain of DOMAINS) {
      expect(after[domain]?.state, `${domain} on the upgraded appliance`).toBe('completed');
      expect(after[domain]?.itemsFailed ?? 0, `${domain} failed items after the upgrade`).toBe(
        releasedPass[domain]?.itemsFailed ?? 0,
      );
    }
    await driveUntil(UPGRADE_MAPPING_ID, async () => (scans.in('new').length >= 3 ? true : undefined), PASS_WAIT_MS);
    // And once more: what came over comes over once.
    await passEveryDomain();
    expect(scans.in('new')).toEqual([1, 2, 3]);
    const brought = broughtByTheRelease.length;
    // One row for the three until alpha.61 (see above): the others are copied now, or found where that release put them.
    const [copied, found] = CARRY || brought < 3 ? [3 - brought, brought - 1] : [0, 0];
    expect((await readTheDatabase(TO_IMAGE, 'leave it stopped')).ledger).toEqual({
      ...before.ledger,
      ...(copied > 0 ? { 'email copied': (before.ledger['email copied'] ?? 0) + copied } : {}),
      ...(found > 0 ? { 'email adopted': (before.ledger['email adopted'] ?? 0) + found } : {}),
    });
  }, 600_000);

  it.runIf(CARRY)(
    "the way back: the quickstart's two renames, and the release before opens the kept directory with what it left (0181 T9)",
    async () => {
      // This build is stopped: the pass above ended with a read that leaves it so.
      const keptName = afterTheUpgrade.pglite!.kept[0]!;
      for (const args of wayBackCommands(VOLUME, keptName)) {
        execFileSync('docker', args, { stdio: ['ignore', 'inherit', 'inherit'] });
      }
      compose(FROM_IMAGE, 'up', '-d', '--no-build', '--no-deps', '--force-recreate', '--wait', 'app');
      await waitHealthy(`the release before (${FROM_IMAGE}), on the kept directory`);
      const back = await readTheDatabase(FROM_IMAGE, 'leave it stopped');
      expect(wayBack({ before, back })).toBe(true);
      console.log(`[upgrade] the way back: ${keptName} renamed pglite, opened by PostgreSQL ${back.pglite?.engine}, every item row as the release left it`);
    },
    300_000,
  );
});
