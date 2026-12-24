// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT A RUN THAT FAILED KEEPS FOR THE PERSON WHO READS IT BACK (workplan 0182
 * T6), on a real PostgreSQL.
 *
 * The Finish check keeps its failure on its `verification_run`, a removal on
 * its `apply_receipt`, and the migration's owner reads both. A failure of our
 * own was kept in the database's words: the query, the table, our role. It is
 * our sentence now, with a reference, and the words are in the log under it.
 * What the NEW SYSTEM answers is kept as it was said.
 *
 * `a-run-that-failed-on-our-side.unit.test.ts` holds that to errors it hands
 * the runs itself, on the in-process database. Here PostgreSQL refuses:
 * `app_user`, whom the jobs work as, loses the right to read which data types a
 * migration copies, for the length of one run. The three jobs run whole, as the
 * worker serves them, and the new system is a file server of this file's own,
 * which an operator admits by name.
 *
 * UUID family: `0182f000-e29b-41d4-a716-4466554400XX`, built from a prefix.
 */

process.env.SECRET_ENCRYPTION_KEY ??= '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { inspect } from 'node:util';
import { SecretStore } from '@openmig/core/secret-store';
import { createPgDb, PgLedger } from '@openmig/ledger';
import { asMappingId, asTenantId, fileNaturalKeyHash, type VerificationResult } from '@openmig/shared';
import { asAppUser, asSystemRole, NOTHING_ASKED } from '../../../../packages/testing/src/managed-job.ts';
import { seedMigration } from '../../../../packages/testing/src/seeded-migration.ts';

const PG = process.env.TEST_DATABASE_URL;
if (!PG) throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');

const P = '0182f000-e29b-41d4-a716-4466554400';
const TENANT = asTenantId(`${P}01`);
const MAPPING = asMappingId(`${P}02`);
const RUN = `${P}10`;
const RECEIPT = `${P}11`;

const FILE = 'report.pdf';
const BYTES = 'ten bytes.';
const KEY = fileNaturalKeyHash(FILE);

/** The sentence a fault on our side is said in, and its reference. */
const ourSentence = (doing: string) =>
  new RegExp(
    `^Something went wrong ${doing} — this is a fault on our side, not something your input caused\\. ` +
      'Reference ([0-9a-f]{8}): mention it when you contact us\\.$',
  );

/** How the new system answers: a listing, and then a removal. Set by each case. */
const NOTHING_REFUSED = { list: 207, remove: 204, words: '' };
let answers = NOTHING_REFUSED;
/** What the runs asked of it. */
let asked: string[] = [];

const LISTING = `<?xml version="1.0"?><d:multistatus xmlns:d="DAV:">
  <d:response><d:href>/files/</d:href><d:propstat><d:prop><d:resourcetype><d:collection/></d:resourcetype></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>
  <d:response><d:href>/files/${FILE}</d:href><d:propstat><d:prop><d:resourcetype/><d:getcontentlength>10</d:getcontentlength></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>
</d:multistatus>`;
const newSystem = createServer((req, res) => {
  asked.push(`${req.method} ${req.url}`);
  const status = req.method === 'PROPFIND' ? answers.list : req.method === 'DELETE' ? answers.remove : req.method === 'GET' ? 200 : 405;
  res.writeHead(status, { 'content-type': status === 207 ? 'application/xml' : 'text/plain' });
  res.end(status === 207 ? LISTING : status === 200 ? BYTES : answers.words);
});
let address = '';

const db = createPgDb(PG);
const ledger = new PgLedger(db);
const rows = async <R>(text: string, values: unknown[]): Promise<R[]> => (await db.$pool.query(text, values)).rows as R[];

type Job = (payload: unknown, context: unknown) => Promise<unknown>;
/** The three runs, by the name the worker serves each under. */
const jobs: Record<string, Job> = {};

/** The scan, as the check's own row has it. */
const scanned = async () =>
  (
    await rows<{ state: string; error: string | null; report: Record<string, VerificationResult> | null }>(
      'SELECT state, error, report FROM verification_run WHERE id = $1',
      [RUN],
    )
  )[0]!;
/** The removal, as its receipt has it. */
const received = async () =>
  (await rows<{ state: string; reason: string | null }>('SELECT state, reason FROM apply_receipt WHERE id = $1', [RECEIPT]))[0]!;

const scan = () => jobs['run-verification']!({ tenantId: TENANT, mappingId: MAPPING, runId: RUN }, NOTHING_ASKED);
const remove = (job: string) =>
  jobs[job]!({ tenantId: TENANT, mappingId: MAPPING, naturalKeyHash: KEY, receiptId: RECEIPT }, NOTHING_ASKED);

/** What a run failed with, as the runner keeps it. */
async function failureOf(run: Promise<unknown>): Promise<string> {
  try {
    await run;
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error('the run did not fail');
}

/** `app_user` without the right to read which data types a migration copies, until `during` is over. */
async function withoutARight<T>(during: () => Promise<T>): Promise<T> {
  await rows('REVOKE SELECT ON scope_selection FROM app_user', []);
  try {
    return await during();
  } finally {
    await rows('GRANT SELECT ON scope_selection TO app_user', []);
  }
}

beforeAll(async () => {
  newSystem.listen(0, 'localhost');
  await once(newSystem, 'listening');
  address = `http://localhost:${(newSystem.address() as AddressInfo).port}/files`;

  vi.stubEnv('APP_DATABASE_URL', asAppUser(PG));
  vi.stubEnv('SYSTEM_DATABASE_URL', asSystemRole(PG));
  // This server is inside the machine's own network, which a tenant's account may not name.
  vi.stubEnv('OWNPACE_REACHABLE_HOSTS', 'localhost');
  jobs['run-verification'] = (await import('./run-verification.ts')).runVerificationRun as Job;
  jobs['run-apply-deletion'] = (await import('./run-apply-deletion.ts')).runApplyDeletionRun as Job;
  jobs['run-apply-relocation'] = (await import('./run-apply-relocation.ts')).runApplyRelocationRun as Job;
}, 120_000);

afterAll(async () => {
  vi.unstubAllEnvs();
  await rows('DELETE FROM tenant WHERE id = $1', [TENANT]);
  await db.close();
  newSystem.closeAllConnections();
  newSystem.close();
});

beforeEach(async () => {
  answers = NOTHING_REFUSED;
  asked = [];
  // One file copied, which its owner deleted since, and the two rows the API opens for the runs.
  const signIn = JSON.stringify(SecretStore.encryptCredentials({ username: 'iris', password: 'not-a-password' }).encrypted);
  const account = { kind: 'webdav', config: { url: address }, secretRef: signIn };
  await seedMigration(db.$pool, P, { source: account, target: account });
  await rows(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, 'file', true)`, [TENANT, MAPPING]);
  await ledger.recordIfAbsent({
    tenantId: TENANT,
    mappingId: MAPPING,
    itemType: 'file',
    naturalKeyHash: KEY,
    contentHash: createHash('sha256').update(BYTES).digest('hex'),
    targetId: FILE,
    targetVersion: 'v1',
    createdAt: new Date().toISOString(),
    sizeBytes: BYTES.length,
    status: 'copied',
    collection: '',
  });
  await ledger.recordReportedDeletion(TENANT, MAPPING, 'file', KEY);
  await rows(`INSERT INTO verification_run (id, tenant_id, mapping_id, state) VALUES ($1, $2, $3, 'running')`, [RUN, TENANT, MAPPING]);
  await rows(
    `INSERT INTO apply_receipt (id, tenant_id, mapping_id, natural_key_hash, action, state) VALUES ($1, $2, $3, $4, 'deletion', 'queued')`,
    [RECEIPT, TENANT, MAPPING, KEY],
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('our own database refuses the run', () => {
  it.each([
    ['run-verification', 'running the scan', scan, async () => (await scanned()).error],
    ['run-apply-deletion', 'removing the copy', () => remove('run-apply-deletion'), async () => (await received()).reason],
    ['run-apply-relocation', 'removing the old copy', () => remove('run-apply-relocation'), async () => (await received()).reason],
  ] as const)('%s keeps our sentence, and one reference leads to the words in the log', async (job, doing, run, kept) => {
    const lines: string[] = [];
    vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
      lines.push(args.map((a) => (typeof a === 'string' ? a : inspect(a, { depth: 8 }))).join(' '));
    });

    const failedWith = await withoutARight(() => failureOf(run()));

    const text = (await kept()) ?? '';
    const reference = ourSentence(doing).exec(text)?.[1];
    expect(reference, text).toBeDefined();
    // The runner's record and the operator's log page name the same one, and neither has the words.
    expect(failedWith).toBe(`${job} failed (fault_on_our_side). Reference ${reference}.`);
    expect(await rows('SELECT event, category, reference, mapping_id FROM app_event WHERE tenant_id = $1', [TENANT])).toEqual([
      { event: `task.${job}.failed`, category: 'fault_on_our_side', reference, mapping_id: MAPPING },
    ]);
    // Who has to put it right finds PostgreSQL's own words under it.
    const logged = lines.filter((line) => line.includes(`[ref ${reference}]`));
    expect(logged).toHaveLength(1);
    expect(logged[0]).toContain('permission denied for table scope_selection');
    // Nothing was asked of the new system, so nothing was removed there.
    expect(asked).toEqual([]);
  });

  it('with the right given back, the same two runs come through', async () => {
    await withoutARight(async () => undefined);
    await scan();
    expect((await scanned()).report![MAPPING]!.files.status).toBe('PASS');
    await remove('run-apply-deletion');
    expect(await received()).toEqual({ state: 'applied', reason: null });
    expect(asked).toContain(`DELETE /files/${FILE}`);
  });
});

describe('the new system refuses', () => {
  const WORDS = 'The owner of this folder keeps it closed today.';

  it('a removal keeps what it answered', async () => {
    answers = { ...NOTHING_REFUSED, remove: 403, words: WORDS };
    await failureOf(remove('run-apply-deletion'));
    expect(await received()).toEqual({ state: 'failed', reason: `DELETE ${address}/${FILE} failed with status 403: ${WORDS}` });
  });

  it('a scan keeps what it answered, on the data type it could not read', async () => {
    answers = { ...NOTHING_REFUSED, list: 403, words: WORDS };
    await scan();
    const { state, report } = await scanned();
    expect(state).toBe('done');
    const files = report![MAPPING]!.files;
    expect(files.status).toBe('NOT_VERIFIABLE');
    expect(files.issues.map((issue) => issue.message).join('\n')).toContain(WORDS);
  });
});
