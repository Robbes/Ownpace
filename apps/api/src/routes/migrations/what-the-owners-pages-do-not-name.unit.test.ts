// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * No page of a migration names what is in an account that the person being
 * migrated connected themselves (ADR-0035 decision 5, the owner's option C of
 * 2026-10-03, on the text of a failure and on the names).
 *
 * The rule was built page by page, and three answers were missed until
 * 2026-12-24: the count before Start sent the name of every folder, calendar
 * and address book it had counted; the run history sent a failed data type's
 * line with the provider's text in it; and the check quoted what an account
 * answered, which names the folder that was listed. So this does not list the
 * pages. It walks EVERY read the migrations router answers, over a real
 * in-process ledger in which one folder's name stands wherever a pass, a
 * count or a check can leave it, and looks for that name in each answer.
 *
 * - For an account a person connected, held or taken back: in none of them.
 *   What may name items to the organisation is in `NAMED_ON_PURPOSE`, each
 *   with who decided it. A read that is new is walked from the day it exists.
 * - For an account the organisation connected itself: in the eight that always
 *   showed it. That is the control: the same rows, so each had it to send.
 *
 * What is confirmed, and its export, were on the list of exceptions until the
 * owner was asked (2026-12-24, *"yes to all"*, to numbers only).
 */

import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { pgliteDriver, runMigrations } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import { PROVIDER_WORDS_WITHHELD, type ConfirmedListQueue } from '@openmig/shared';

// UUID family 0035c500-…, unused elsewhere in the repo.
const TENANT = '0035c500-e29b-41d4-a716-446655440001';
const SOURCE = '0035c500-e29b-41d4-a716-446655440011';
const TARGET = '0035c500-e29b-41d4-a716-446655440012';
const TARGET_BOX = '0035c500-e29b-41d4-a716-446655440022';

/** The folder no page may name, wherever it stands in the ledger. */
const FOLDER = 'Divorce-lawyer-7f3a';

/** The three migrations, which hold the same rows and differ in whose account they read. */
const MIGRATIONS = {
  theirs: { mapping: '0035c500-e29b-41d4-a716-446655440031', box: '0035c500-e29b-41d4-a716-446655440041' },
  takenBack: { mapping: '0035c500-e29b-41d4-a716-446655440032', box: '0035c500-e29b-41d4-a716-446655440042' },
  ours: { mapping: '0035c500-e29b-41d4-a716-446655440033', box: '0035c500-e29b-41d4-a716-446655440043' },
} as const;

/**
 * The reads that may name a person's items to the organisation, and why.
 * Anything else is held to the rule.
 */
const NAMED_ON_PURPOSE: Readonly<Record<string, string>> = {
  '/:mappingId/deletions': 'the owner decides on them, so they are named (ADR-0035 decision 5, "b")',
  '/:mappingId/deletions/:hash/receipt': 'of a removal ordered by name on that queue',
  '/:mappingId/moves': 'the owner decides on them, so they are named (ADR-0035 decision 5, "b")',
  '/:mappingId/moves/:hash/receipt': 'of a removal ordered by name on that queue',
  '/:mappingId/sharing': 'a share is given again by whoever runs the migration, which needs what it is of',
};

/** Where the folder's name showed, and shows, for an account the organisation connected. */
const SHOWS_OUR_OWN = [
  '/:mappingId',
  '/:mappingId/completion-report',
  '/:mappingId/confirmed-list',
  '/:mappingId/confirmed-list/export',
  '/:mappingId/discovery',
  '/:mappingId/failures',
  '/:mappingId/runs',
  '/:mappingId/verify/report',
];

let driver: LedgerDriver;

vi.mock('../../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../middleware/auth.ts')>();
  return {
    ...actual,
    authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
      Object.assign(req, { tenantId: TENANT, userId: 'pat', userRole: 'owner' });
      next();
    },
    getDbPool: () => driver,
  };
});

const { default: migrationRoutes } = await import('./index.ts');

const app = express();
app.use(express.json());
app.use('/api/migrations', migrationRoutes);

async function sql(text: string, params: unknown[] = []): Promise<void> {
  const conn = await driver.acquire();
  try {
    await conn.query(text, params);
  } finally {
    await conn.release();
  }
}

/** One migration, with the folder's name in every place a job can leave it. */
async function migration({ mapping, box }: { mapping: string; box: string }, run: string): Promise<void> {
  await sql(
    `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1,$2,$3,'user',$4)`,
    [box, TENANT, SOURCE, `${run}@example.invalid`],
  );
  await sql(
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, status)
     VALUES ($1,$2,$3,$4,'active')`,
    [mapping, TENANT, box, TARGET_BOX],
  );
  await sql(
    `INSERT INTO scope_selection (tenant_id, mapping_id, domain, included)
     VALUES ($1,$2,'email',true), ($1,$2,'file',true)`,
    [TENANT, mapping],
  );
  // An item that failed: its folder, its name, and the source's words.
  await sql(
    `INSERT INTO item (tenant_id, mapping_id, domain, collection, display_name, natural_key, natural_key_hash,
                       size_bytes, status, attempt_count, parked_at, last_error, last_error_category)
     VALUES ($1,$2,'email',$3,$4,'k','0035c5-item',0,'failed',5,now(),$5,'source_refused')`,
    [TENANT, mapping, FOLDER, `${FOLDER}: letter`, `SELECT "${FOLDER}" failed`],
  );
  await sql(
    `INSERT INTO migration_status (tenant_id, mapping_id, domain, state, last_error,
                                   last_error_category, failed_side, last_error_reference)
     VALUES ($1,$2,'email','failed',$3,'source_refused','source','0035c5aa')`,
    [TENANT, mapping, `SELECT "${FOLDER}" failed`],
  );
  // One count that finished, and one that stopped.
  await sql(
    `INSERT INTO migration_discovery (tenant_id, mapping_id, domain, collections, items, bytes, per_collection, last_error)
     VALUES ($1,$2,'email',3,20,900,$3::jsonb,NULL), ($1,$2,'file',0,0,0,NULL,$4)`,
    [
      TENANT,
      mapping,
      JSON.stringify([
        { name: FOLDER, items: 20, bytes: 900 },
        { name: 'Deleted Items', items: 10, excluded: 'trash' },
        { name: `Deleted Items/${FOLDER}`, items: 4, excluded: 'trash' },
      ]),
      `PROPFIND on /${FOLDER} failed`,
    ],
  );
  await sql(`INSERT INTO run (id, tenant_id, mapping_id, kind, status, stats) VALUES ($1,$2,$3,'incremental','failed',$4::jsonb)`, [
    run,
    TENANT,
    mapping,
    JSON.stringify({ unreadCollections: [{ error: `LIST "${FOLDER}" failed`, reference: '0035c5bb' }] }),
  ]);
  await sql(
    `INSERT INTO run_event (tenant_id, run_id, level, message) VALUES
       ($1,$2,'info','pass started'), ($1,$2,'error',$3)`,
    [TENANT, run, `email sync failed: SELECT "${FOLDER}" failed`],
  );
  const finding = `3 file item(s) were copied, but the target could not be read for this domain: PROPFIND on /${FOLDER} failed. Cutover is blocked: their completeness is unknown.`;
  await sql(
    `INSERT INTO verification_run (tenant_id, mapping_id, state, finished_at, report) VALUES ($1,$2,'done',now(),$3::jsonb)`,
    [
      TENANT,
      mapping,
      JSON.stringify({
        [mapping]: {
          file: { dataType: 'file', status: 'NOT_VERIFIABLE', issues: [{ id: 'TARGET_UNREAD_file', severity: 'ERROR', message: finding }] },
          recommendations: [`file was not verified: ${finding}`],
          canProceedToCutover: false,
        },
      }),
    ],
  );
}

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  await sql('INSERT INTO tenant (id, name) VALUES ($1,$2)', [TENANT, 'names']);
  await sql(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES
       ($1,$3,'source','gmail','the old account','{}'::jsonb,'connected'),
       ($2,$3,'target','webdav','the new account','{"url":"https://dav.example.invalid/remote.php/dav"}'::jsonb,'connected')`,
    [SOURCE, TARGET, TENANT],
  );
  await sql(
    `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1,$2,$3,'user','new@example.invalid')`,
    [TARGET_BOX, TENANT, TARGET],
  );
  await migration(MIGRATIONS.theirs, '0035c500-e29b-41d4-a716-446655440051');
  await migration(MIGRATIONS.takenBack, '0035c500-e29b-41d4-a716-446655440052');
  await migration(MIGRATIONS.ours, '0035c500-e29b-41d4-a716-446655440053');
  // The person's own grant (`whose-data.ts`): held, and taken back.
  await sql(`UPDATE mailbox_mapping SET source_secret_ref = 'enc:v1:held' WHERE id = $1`, [MIGRATIONS.theirs.mapping]);
  await sql(`UPDATE mailbox_mapping SET grant_withdrawn_at = now() WHERE id = $1`, [MIGRATIONS.takenBack.mapping]);
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

interface Layer {
  readonly route?: { readonly path: string | string[]; readonly methods: Record<string, boolean> };
  readonly handle?: { readonly stack?: Layer[] };
}

/** Every address the migrations router answers a GET on. */
function reads(): string[] {
  const out = new Set<string>();
  const walk = (layers: readonly Layer[]): void => {
    for (const layer of layers) {
      if (layer.route) {
        if (layer.route.methods.get) for (const path of [layer.route.path].flat()) out.add(path);
      } else if (layer.handle?.stack) walk(layer.handle.stack);
    }
  };
  walk((migrationRoutes as unknown as { stack: Layer[] }).stack);
  return [...out].sort();
}

/** The reads of one migration, and the two that list them all. */
const ofAMigration = (): string[] => reads().filter((path) => path.startsWith('/:mappingId') || path === '/' || path === '/progress');

async function answer(path: string, mapping: string): Promise<{ status: number; said: string }> {
  const address = path.replace(':mappingId', mapping).replace(':hash', '0035c5-item');
  const res = await request(app).get(`/api/migrations${address}`);
  return { status: res.status, said: res.text };
}

describe('what the reads of a migration answer of an account a person connected', () => {
  it('walks the real router, and every exception is a read that exists', () => {
    expect(ofAMigration().length).toBeGreaterThan(14);
    expect(ofAMigration()).toEqual(expect.arrayContaining([...SHOWS_OUR_OWN, ...Object.keys(NAMED_ON_PURPOSE)]));
  });

  it.each(['theirs', 'takenBack'] as const)('names nothing of it on any of them (%s)', async (whose) => {
    const named: string[] = [];
    // The two that list every migration would name the organisation's own too.
    for (const path of ofAMigration().filter((p) => p.startsWith('/:mappingId') && NAMED_ON_PURPOSE[p] === undefined)) {
      const { status, said } = await answer(path, MIGRATIONS[whose].mapping);
      if (said.includes(FOLDER)) named.push(path);
      if (SHOWS_OUR_OWN.includes(path)) expect(status, path).toBe(200);
    }
    expect(named, 'these answers name what is in a person’s own account').toEqual([]);
  });

  it('nor on the two that list the migrations, for anybody', async () => {
    for (const path of ['/', '/progress']) {
      const { status, said } = await answer(path, '');
      expect(status, path).toBe(200);
      expect(said, path).not.toContain(FOLDER);
    }
  });

  it('and shows them for an account the organisation connected itself, from the same rows', async () => {
    for (const path of SHOWS_OUR_OWN) {
      const { status, said } = await answer(path, MIGRATIONS.ours.mapping);
      expect(status, path).toBe(200);
      expect(said, path).toContain(FOLDER);
    }
  });
});

describe('and each still says that something went wrong', () => {
  const read = async (path: string) =>
    (await request(app).get(`/api/migrations/${MIGRATIONS.theirs.mapping}${path}`)).body as Record<string, never>;

  it('the run history: which data type failed, beside our own lines', async () => {
    const { runs } = (await read('/runs')) as unknown as { runs: Array<{ status: string; events: Array<{ message: string }> }> };
    expect(runs[0]?.status).toBe('failed');
    expect(runs[0]?.events.map((e) => e.message).sort()).toEqual([
      `email sync failed. ${PROVIDER_WORDS_WITHHELD}`,
      'pass started',
    ]);
  });

  it('the check: what it could not read, and what follows from it', async () => {
    const body = (await read('/verify/report')) as unknown as {
      report: Record<string, { file: { issues: Array<{ id: string; message: string }> } }>;
    };
    expect(body.report[MIGRATIONS.theirs.mapping]?.file.issues).toEqual([
      expect.objectContaining({
        id: 'TARGET_UNREAD_file',
        message:
          '3 file item(s) were copied, but the target could not be read for this domain: ' +
          `${PROVIDER_WORDS_WITHHELD} Cutover is blocked: their completeness is unknown.`,
      }),
    ]);
  });

  it('what is confirmed: how many items of each data type have which result, in the list and in its export', async () => {
    const body = (await read('/confirmed-list')) as unknown as Record<string, ConfirmedListQueue>;
    const list = body[MIGRATIONS.theirs.mapping]!;
    expect(list).toMatchObject({ verified: 0, total: 1, byState: { 'never-placed': 1, missing: 0 } });
    expect(list.namesWithheld?.map(({ domain, byState }) => [domain, byState['never-placed'], byState.verified])).toEqual([
      ['email', 1, 0],
    ]);
    // Not empty: an empty `rows` reads on a page from before as *every item matched*.
    expect(list.rows).toEqual([
      { domain: 'email', collection: '', naturalKey: '', state: 'never-placed', claim: 'none', confirmedAt: null },
    ]);

    const { said } = await answer('/:mappingId/confirmed-list/export', MIGRATIONS.theirs.mapping);
    expect(said).toBe('\uFEFFdomain,state,items\r\nemail,never-placed,1\r\n');
  });

  it('the count: how much stays behind and why, and which count stopped', async () => {
    const { domains } = (await read('/discovery')) as unknown as {
      domains: Array<{ domain: string; items: number; perCollection?: unknown; lastErrorWithheld?: true }>;
    };
    expect(domains.find((d) => d.domain === 'email')).toMatchObject({
      items: 20,
      perCollection: [{ name: '', items: 14, excluded: 'trash' }],
    });
    expect(domains.find((d) => d.domain === 'file')?.lastErrorWithheld).toBe(true);
  });
});
