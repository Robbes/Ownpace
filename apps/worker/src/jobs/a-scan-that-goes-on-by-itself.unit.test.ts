// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE JOB OF THE SCAN FOR THE LIST OF WHO WRITES, AS A JOB AMONG THE OTHERS
 * (workplan 0188 T4; the workers' fit review of 2026-12-26).
 *
 * The scan was written as one press, one job. Read beside the jobs it runs
 * among, five things did not hold:
 *
 *  - IT STOPPED AFTER FIFTY MINUTES AND WAITED FOR A PRESS. A read-back of a
 *    large account puts its own next part on its queue; a scan left a person
 *    on Free with half a list and a pace that refused the next press for a
 *    day. It puts its next part on its own lane now, by one key however many
 *    of its attempts ask, and the row says it waits.
 *  - IT READ THROUGH AN OPERATOR'S HOLD. The door refuses a press under one,
 *    and nothing asked again. It asks before it reads anything, and before
 *    every part: under a hold it reads nothing and puts itself back for five
 *    minutes later, as a part of a read-back does, with its row kept from
 *    reading as a run that died.
 *  - IT WAS TRIED THREE TIMES FOR AN ANSWER THAT DOES NOT CHANGE. A kind of
 *    mailbox that cannot be read this way, and access that is not there, fail
 *    the run once, as a verdict. A refusal that may pass and a fault of ours
 *    are tried again, as every job's are, and the next attempt reads on from
 *    the folders' cursors.
 *  - A JOB LEFT ON THE QUEUE COULD READ UNDER A YES NOBODY PRESSED FOR: a list
 *    deleted and a yes given again while the job waited. A reading begins
 *    only on a row a press marked.
 *  - Its fifty minutes were a number of its own. They are the pass's.
 *
 * And what a second reader found in the first version of the above
 * (2026-12-26): a retry that met a hold gave the reading up; a part whose
 * next one could not be put back was never picked up; a fault before the
 * first read left the row waiting for nobody; a reading in parts went on for
 * hours after its mailbox was given to another person; and a scan ended from
 * outside the engine could overwrite the state of a list that had finished.
 *
 * Driven: the job's own run over a real ledger (PGlite, both chains) as
 * `app_user`, with the mailbox, the clock and the runner stood in. The engine
 * under it is held by `correspondent-scan.unit.test.ts` and, on a real
 * database, `a-scan-started-twice-counts-once.integration.test.ts`.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import {
  deleteCorrespondentList,
  giveConsent,
  markScanQueued,
  pgliteDriver,
  readCorrespondents,
  runMigrations,
  withTenant,
  type LedgerDriver,
} from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import {
  CORRESPONDENT_ACCOUNT_NOTICE,
  CORRESPONDENT_NOTICE,
  CredentialRefusalError,
  PASS_SOFT_DEADLINE_MS,
  RemoteRefusal,
  setAppEventSink,
  type HeaderLineReadOptions,
  type MailFolder,
} from '@openmig/shared';
import { JOB_CATALOG } from '@openmig/scheduler/pg-boss';
import { SeededMailbox, accountMail, newsletter } from '@openmig/orchestration/__testing__/who-writes-fakes';
import type { JobRunnerPort, RunContext } from './run-context.ts';

/** What the stand-ins below see, shared with the hoisted mocks. */
const stand = vi.hoisted(() => ({
  /** The PGlite driver, handed to the job as its tenant pool. */
  driver: undefined as unknown,
  /** The mail source a build hands over, or what the build fails with. */
  build: undefined as undefined | (() => Promise<{ source: unknown; close: () => Promise<void> }>),
  builds: 0,
  /** How often a mailbox was opened from an account's own row, with no migration (0188 §12). */
  accountBuilds: 0,
}));

vi.mock('./task-pools.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./task-pools.ts')>()),
  openTaskPools: () => ({ tenant: stand.driver, end: () => Promise.resolve() }),
}));

// The builder reads connection rows and opens a mailbox; this mailbox is seeded.
vi.mock('@openmig/orchestration/build-deps-from-mapping', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/orchestration/build-deps-from-mapping')>()),
  buildDomainDepsFromMapping: () => {
    stand.builds += 1;
    return stand.build!();
  },
  buildMailSourceForAccount: () => {
    stand.accountBuilds += 1;
    return stand.build!();
  },
}));

// UUID family 0188a5ca-…, unused elsewhere in the repo.
const P = '0188a5ca-e29b-41d4-a716-4466554400';
const TENANT = `${P}01`;
const MAPPING = `${P}05`;
const JOB = `${P}a1`;
const NEXT_JOB = `${P}a2`;
const PERSON = 'person-1';
const JANS_PERSON = `${P}b1`;
const OTHER_PERSON = `${P}b2`;

/** When the test's clock starts: the seeded mail is inside the twelve months read. */
const NOW = new Date('2026-12-26T09:00:00.000Z');

let owner: LedgerDriver;
let run: (payload: unknown, context: RunContext) => Promise<Record<string, unknown>>;

async function query<R = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<R[]> {
  const conn = await owner.acquire();
  try {
    return (await conn.query<R>(text, params)).rows;
  } finally {
    conn.release();
  }
}

/** As the organisation itself, under row security: what a door does. */
const asTenant = <T>(work: Parameters<typeof withTenant<T>>[2]) => withTenant(stand.driver as LedgerDriver, TENANT, work);

/** The runner: what it was asked to put on a queue. */
let enqueued: unknown[][] = [];
const runner = {
  name: 'pg-boss',
  enqueue: async (...asked: unknown[]) => {
    enqueued.push(asked);
    return { runId: NEXT_JOB };
  },
  enqueueAndWait: () => Promise.reject(new Error('a scan waits for nothing')),
  verdict: () => Promise.reject(new Error('a scan asks after no run')),
  cancel: () => Promise.reject(new Error('a scan cancels no run')),
} as unknown as JobRunnerPort;

const aJob = (runId: string, attempt = 1) => run({ tenantId: TENANT, mappingId: MAPPING }, { runId, attempt, runner });

/** The next part, as the job asks for it: on the mailbox's own lane, once a job. */
const nextPartAfter = (job: string, more: Record<string, unknown> = {}) => [
  'run-correspondent-scan',
  { tenantId: TENANT, mappingId: MAPPING },
  {
    serializeBy: `correspondents:${MAPPING}`,
    tags: [`tenant:${TENANT}`, `mapping:${MAPPING}`],
    ...more,
    idempotency: { key: `after:${job}`, ttlSeconds: 86_400 },
  },
];

interface Row {
  scan_state: string;
  stopped_because: string | null;
  folders_read: number;
  messages_read: number;
  folder_cursors: Record<string, string>;
  scan_started_at: Date | null;
  scan_touched_at: Date | null;
}
const row = async (): Promise<Row | undefined> =>
  (
    await query<Row>(
      `SELECT scan_state, stopped_because, folders_read, messages_read, folder_cursors, scan_started_at, scan_touched_at
         FROM correspondent_list WHERE tenant_id = $1 AND anchor_id = $2`,
      [TENANT, MAPPING],
    )
  )[0];

/** Each sender's count, by its key. */
const counts = async (): Promise<Record<string, number>> =>
  Object.fromEntries(
    (await asTenant((db) => readCorrespondents(db, TENANT, MAPPING))).map((sender) => [sender.senderKey, sender.messages]).sort(),
  );

const folder = (path: string, specialUse: MailFolder['specialUse']): MailFolder => ({ path, specialUse });

/** A seeded mailbox that says when each reading was answered. */
class Mailbox extends SeededMailbox {
  afterReading: undefined | ((nth: number) => void | Promise<void>);
  closed = 0;
  override async readHeaderLines(at: MailFolder, options: HeaderLineReadOptions) {
    const answer = await super.readHeaderLines(at, options);
    await this.afterReading?.(this.readings.length);
    return answer;
  }
}

let mailbox: Mailbox;

/** A yes, and a press for a scan: the state the door leaves for the job. */
async function pressed(): Promise<void> {
  await asTenant(async (db) => {
    await giveConsent(db, TENANT, MAPPING, { by: PERSON, notice: CORRESPONDENT_NOTICE });
    expect(await markScanQueued(db, TENANT, MAPPING, new Date())).toBe('queued');
  });
}

const HELD_ALL = `INSERT INTO platform_pause (message, started_by) VALUES ('a deploy', 'test')`;
const HELD_THEM = `INSERT INTO organisation_hold (tenant_id, message, started_by) VALUES ('${TENANT}', 'we are looking', 'test')`;

beforeAll(async () => {
  owner = pgliteDriver({});
  await runMigrations({ driver: owner, logger: () => {} });
  await runManagedMigrations({ driver: owner, logger: () => {} });
  owner = { ...owner, role: undefined };
  await query(`INSERT INTO tenant (id, name, status) VALUES ($1, 'a scan among the jobs', 'active')`, [TENANT]);
  for (const [id, role] of [
    [`${P}02`, 'source'],
    [`${P}06`, 'target'],
  ]) {
    await query(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, status, config) VALUES ($1, $2, $3, 'imap', 'fixture', 'connected', '{}'::jsonb)`,
      [id, TENANT, role],
    );
  }
  for (const [id, connection] of [
    [`${P}03`, `${P}02`],
    [`${P}04`, `${P}06`],
  ]) {
    await query(
      `INSERT INTO mailbox (id, tenant_id, connection_id, external_id, primary_address) VALUES ($1, $2, $3, $4, 'me@old.example')`,
      [id, TENANT, connection, id],
    );
  }
  await query(
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, status, mode) VALUES ($1, $2, $3, $4, 'active', 'mirror')`,
    [MAPPING, TENANT, `${P}03`, `${P}04`],
  );
  await query(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, 'email', true)`, [TENANT, MAPPING]);
  // The migration is with the person the member who says yes is (ADR-0050), and another member's person stands by.
  for (const [id, name, member, role] of [
    [JANS_PERSON, 'Jan', PERSON, 'owner'],
    [OTHER_PERSON, 'Anna', 'person-2', 'admin'],
  ]) {
    await query(`INSERT INTO tenant_member (tenant_id, user_id, email, role, status) VALUES ($1, $2, $3, $4, 'active')`, [
      TENANT,
      member,
      `${member}@example.org`,
      role,
    ]);
    await query('INSERT INTO person (id, tenant_id, display_name, user_id) VALUES ($1, $2, $3, $4)', [id, TENANT, name, member]);
  }
  await query('INSERT INTO person_migration (mapping_id, person_id, tenant_id) VALUES ($1, $2, $3)', [MAPPING, JANS_PERSON, TENANT]);
  stand.driver = { ...owner, role: 'app_user' };
  run = (await import('./run-correspondent-scan.ts')).runCorrespondentScanRun as unknown as typeof run;
}, 120_000);

afterAll(async () => {
  await owner?.end();
});

beforeEach(async () => {
  setAppEventSink({ record: async () => {} });
  vi.stubEnv('OWNPACE_WHO_WRITES', 'true');
  // The clock alone: the job's deadline and the engine's read it, nothing else waits on it.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  enqueued = [];
  mailbox = new Mailbox([folder('INBOX', 'inbox'), folder('Receipts', 'normal')])
    .put('INBOX', newsletter(1, '2026-03-01T10:00:00Z'), newsletter(2, '2026-04-01T10:00:00Z'))
    .put('Receipts', accountMail(1, '2026-05-01T10:00:00Z')) as Mailbox;
  stand.builds = 0;
  stand.accountBuilds = 0;
  stand.build = async () => ({
    source: mailbox,
    close: async () => {
      mailbox.closed += 1;
    },
  });
  await query(`DELETE FROM correspondent_list WHERE tenant_id = $1`, [TENANT]);
  await query(`UPDATE platform_pause SET ended_at = now(), ended_by = 'test' WHERE ended_at IS NULL`);
  await query(`DELETE FROM organisation_hold`);
  await query(`UPDATE tenant SET status = 'active' WHERE id = $1`, [TENANT]);
  await query(`UPDATE mailbox_mapping SET grant_withdrawn_at = NULL WHERE id = $1`, [MAPPING]);
  await query('UPDATE person_migration SET person_id = $1 WHERE mapping_id = $2', [JANS_PERSON, MAPPING]);
  await query(`UPDATE scope_selection SET included = true WHERE mapping_id = $1 AND domain = 'email'`, [MAPPING]);
});

afterEach(() => {
  setAppEventSink(undefined);
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('a scan read to its end', () => {
  it('has the pass’s deadline, well inside the hour its queue gives it', () => {
    const { maxDurationSeconds } = JOB_CATALOG.find((job) => job.name === 'run-correspondent-scan')!;
    expect(maxDurationSeconds * 1000 - PASS_SOFT_DEADLINE_MS).toBeGreaterThanOrEqual(5 * 60_000);
  });

  it('reads both folders, says finished, closes the mailbox and asks for nothing more', async () => {
    await pressed();
    expect(await aJob(JOB)).toMatchObject({ ended: 'finished', folders: 2, messagesRead: 3 });
    expect(await row()).toMatchObject({ scan_state: 'finished', stopped_because: null, folders_read: 2, messages_read: 3 });
    expect(await counts()).toEqual({ 'auto:bank.example': 1, 'list:news.shop.example': 2 });
    expect(enqueued).toEqual([]);
    expect(mailbox.closed).toBe(1);
  });
});

describe('a mailbox larger than one job reads', () => {
  /** The clock passes the job's deadline once the first folder is read. */
  const outOfTimeAfterTheFirstFolder = () => {
    mailbox.afterReading = (nth) => {
      if (nth === 1) vi.setSystemTime(new Date(Date.now() + PASS_SOFT_DEADLINE_MS));
    };
  };

  it('puts its own next part on the mailbox’s lane, and the row says it waits', async () => {
    await pressed();
    const pressedAt = (await row())!.scan_started_at;
    outOfTimeAfterTheFirstFolder();
    expect(await aJob(JOB)).toMatchObject({ ended: 'stopped', because: 'time', foldersRead: 1, messagesRead: 2 });
    expect(enqueued).toEqual([nextPartAfter(JOB)]);
    // Waiting for its next part, not stopped: nobody is asked to press.
    const waiting = (await row())!;
    expect(waiting).toMatchObject({ scan_state: 'queued', stopped_because: null, messages_read: 2 });
    expect(Object.keys(waiting.folder_cursors)).toEqual(['INBOX']);
    // The same reading: the door's pace counts it from the press, once.
    expect(waiting.scan_started_at).toEqual(pressedAt);
    expect(mailbox.closed).toBe(1);
  });

  it('reads the rest in the next part, counts nothing twice, and asks for no other', async () => {
    await pressed();
    outOfTimeAfterTheFirstFolder();
    await aJob(JOB);
    mailbox.afterReading = undefined;
    expect(await aJob(NEXT_JOB)).toMatchObject({ ended: 'finished' });
    expect(await row()).toMatchObject({ scan_state: 'finished', messages_read: 3 });
    expect(await counts()).toEqual({ 'auto:bank.example': 1, 'list:news.shop.example': 2 });
    // INBOX was asked again from its cursor, and answered nothing new.
    expect(mailbox.readings.map((r) => [r.folder, r.cursor])).toEqual([
      ['INBOX', undefined],
      ['INBOX', 'seeded:1:2'],
      ['Receipts', undefined],
    ]);
    expect(enqueued).toHaveLength(1);
  });

  it('asks for one next part by one key, however many of its attempts ask', async () => {
    await pressed();
    outOfTimeAfterTheFirstFolder();
    await aJob(JOB);
    // As a kill leaves it after the row was marked: the same job, tried
    // again, and out of time again before it reaches the second folder.
    vi.setSystemTime(NOW);
    mailbox.afterReading = () => void vi.setSystemTime(new Date(Date.now() + PASS_SOFT_DEADLINE_MS));
    expect(await aJob(JOB, 2)).toMatchObject({ ended: 'stopped', because: 'time' });
    expect(enqueued.map((asked) => (asked[2] as { idempotency: unknown }).idempotency)).toEqual([
      { key: `after:${JOB}`, ttlSeconds: 86_400 },
      { key: `after:${JOB}`, ttlSeconds: 86_400 },
    ]);
  });

  it('puts nothing back when the yes was taken back while it read', async () => {
    await pressed();
    mailbox.afterReading = async (nth) => {
      if (nth !== 1) return;
      await asTenant((db) => deleteCorrespondentList(db, TENANT, MAPPING));
    };
    expect(await aJob(JOB)).toEqual({ ended: 'no_yes' });
    expect(enqueued).toEqual([]);
    expect(await row()).toBeUndefined();
  });
});

describe('an operator’s hold', () => {
  it.each([
    ['on everything', HELD_ALL, 'platform_held'],
    ['on this organisation', HELD_THEM, 'organisation_held'],
  ])('%s: the scan reads nothing, and puts itself back for five minutes later', async (_which, hold, reason) => {
    await pressed();
    await query(hold);
    vi.setSystemTime(new Date(NOW.getTime() + 20 * 60_000));
    expect(await aJob(JOB)).toEqual({ started: false, reason });
    // Nothing was built and nothing read.
    expect(stand.builds).toBe(0);
    expect(mailbox.readings).toEqual([]);
    expect(enqueued).toEqual([nextPartAfter(JOB, { startAfterSeconds: 300 })]);
    // The row still says it waits, and was touched: a long hold is not a run that died.
    const waiting = (await row())!;
    expect(waiting).toMatchObject({ scan_state: 'queued', stopped_because: null });
    expect(waiting.scan_touched_at).toEqual(new Date(NOW.getTime() + 20 * 60_000));
  });

  it('says the organisation’s own hold first, as the doors do', async () => {
    await pressed();
    await query(HELD_ALL);
    await query(HELD_THEM);
    expect(await aJob(JOB)).toEqual({ started: false, reason: 'organisation_held' });
  });

  it('opened while it reads: it stops before the next part, and comes back by itself', async () => {
    await pressed();
    mailbox.afterReading = async (nth) => {
      if (nth !== 1) return;
      await query(HELD_THEM);
      // The hold is asked after every half minute at most while a scan reads.
      vi.setSystemTime(new Date(Date.now() + 31_000));
    };
    expect(await aJob(JOB)).toMatchObject({ ended: 'stopped', because: 'held', foldersRead: 1 });
    expect(mailbox.readings.map((r) => r.folder)).toEqual(['INBOX']);
    expect(enqueued).toEqual([nextPartAfter(JOB, { startAfterSeconds: 300 })]);
    expect(await row()).toMatchObject({ scan_state: 'queued', stopped_because: null, messages_read: 2 });

    // The hold is lifted: the next part reads the rest.
    await query(`DELETE FROM organisation_hold`);
    mailbox.afterReading = undefined;
    expect(await aJob(NEXT_JOB)).toMatchObject({ ended: 'finished' });
    expect(await counts()).toEqual({ 'auto:bank.example': 1, 'list:news.shop.example': 2 });
  });

  it('puts nothing back for a list whose yes was taken back while it waited', async () => {
    await pressed();
    await asTenant((db) => deleteCorrespondentList(db, TENANT, MAPPING));
    await query(HELD_ALL);
    expect(await aJob(JOB)).toEqual({ started: false, reason: 'platform_held' });
    expect(enqueued).toEqual([]);
  });

  it('fails, to be tried again, when it could not ask whether a hold is open', async () => {
    await pressed();
    // The job's first question of the database is the hold.
    vi.spyOn(stand.driver as LedgerDriver, 'acquire').mockRejectedValueOnce(new Error('the database is away'));
    await expect(aJob(JOB)).rejects.toThrow();
    // Never "no hold" (hard rule 9): nothing was built and nothing read.
    expect(stand.builds).toBe(0);
    expect(mailbox.readings).toEqual([]);
    // Said on the row, so that a job whose attempts are all spent leaves no row waiting for nobody…
    expect(await row()).toMatchObject({ scan_state: 'stopped', stopped_because: 'failed' });
    // …and the queue's next attempt opens it again and reads.
    expect(await aJob(JOB, 2)).toMatchObject({ ended: 'finished' });
    expect(await row()).toMatchObject({ scan_state: 'finished', stopped_because: null });
  });
});

describe('a job nobody pressed for', () => {
  it('reads nothing for a list with a yes and no scan asked for', async () => {
    // A job left on the queue from before the list was deleted, found by the next yes.
    await asTenant((db) => giveConsent(db, TENANT, MAPPING, { by: PERSON, notice: CORRESPONDENT_NOTICE }));
    expect(await aJob(JOB)).toEqual({ ended: 'not_asked_for' });
    expect(stand.builds).toBe(0);
    expect(await row()).toMatchObject({ scan_state: 'never', messages_read: 0 });
    expect(enqueued).toEqual([]);
  });

  it('reads nothing again for a reading that already finished', async () => {
    await pressed();
    await aJob(JOB);
    const readings = mailbox.readings.length;
    expect(await aJob(NEXT_JOB)).toEqual({ ended: 'not_asked_for' });
    expect(mailbox.readings).toHaveLength(readings);
  });

  it('reads nothing where there is no yes', async () => {
    expect(await aJob(JOB)).toEqual({ ended: 'no_yes' });
    expect(stand.builds).toBe(0);
  });
});

describe('what is tried again, and what is not', () => {
  it('fails once, as a verdict, on access that is not there, and says so on the row', async () => {
    await pressed();
    stand.build = () =>
      Promise.reject(new CredentialRefusalError({ code: 'no_refresh_token', en: 'no token', nl: 'geen token', fields: ['refreshToken'] }));
    await expect(aJob(JOB)).rejects.toMatchObject({ name: 'RunNotRetried' });
    expect(await row()).toMatchObject({ scan_state: 'stopped', stopped_because: 'access_ended' });
    expect(enqueued).toEqual([]);
  });

  it('fails once, as a verdict, on a kind of mailbox that cannot be read this way', async () => {
    await pressed();
    const portOnly = { listFolders: async () => [folder('INBOX', 'inbox')], listSince: async () => ({ items: [] }), fetch: async () => ({}) };
    stand.build = async () => ({ source: portOnly, close: async () => {} });
    await expect(aJob(JOB)).rejects.toMatchObject({ name: 'RunNotRetried' });
    expect(await row()).toMatchObject({ scan_state: 'stopped', stopped_because: 'source_cannot' });
  });

  it('says nothing of the mailbox in what the failed job leaves', async () => {
    await pressed();
    stand.build = () =>
      Promise.reject(new CredentialRefusalError({ code: 'no_refresh_token', en: 'no token for me@old.example', nl: 'x', fields: [] }));
    const left = await aJob(JOB).then(
      () => undefined,
      (error: Error) => error,
    );
    expect(left?.message).not.toMatch(/old\.example|no token/);
  });

  it('throws a refusal that may pass as what it was, and the next attempt reads on from the cursor', async () => {
    await pressed();
    mailbox.afterReading = (nth) => {
      if (nth === 1) mailbox.failNext = new RemoteRefusal('NO [UNAVAILABLE]', { protocol: 'imap' });
    };
    const thrown = await aJob(JOB).then(
      () => undefined,
      (error: Error) => error,
    );
    expect(thrown).toBeInstanceOf(Error);
    expect(thrown?.name).not.toBe('RunNotRetried');
    expect(await row()).toMatchObject({ scan_state: 'stopped', stopped_because: 'source_refused', messages_read: 2 });
    expect(mailbox.closed).toBe(1);

    // The queue's next attempt of the same job: the same reading, from where it stopped.
    mailbox.afterReading = undefined;
    expect(await aJob(JOB, 2)).toMatchObject({ ended: 'finished' });
    expect(await row()).toMatchObject({ scan_state: 'finished', stopped_because: null, messages_read: 3 });
    expect(await counts()).toEqual({ 'auto:bank.example': 1, 'list:news.shop.example': 2 });
  });

  it('a later attempt that meets a hold keeps the reading waiting, and does not give it up', async () => {
    await pressed();
    mailbox.failNext = new RemoteRefusal('NO [UNAVAILABLE]', { protocol: 'imap' });
    await expect(aJob(JOB)).rejects.toThrow();
    expect(await row()).toMatchObject({ scan_state: 'stopped', stopped_because: 'source_refused' });
    // A hold is opened before the queue's next attempt.
    await query(HELD_ALL);
    expect(await aJob(JOB, 2)).toEqual({ started: false, reason: 'platform_held' });
    expect(await row()).toMatchObject({ scan_state: 'queued', stopped_because: null });
    expect(enqueued).toEqual([nextPartAfter(JOB, { startAfterSeconds: 300 })]);
    // The hold is lifted, and the part it put back reads.
    await query(`UPDATE platform_pause SET ended_at = now(), ended_by = 'test' WHERE ended_at IS NULL`);
    expect(await aJob(NEXT_JOB)).toMatchObject({ ended: 'finished' });
  });

  it.each(['time', 'held'])(
    'a part that stopped for %s and could not put its next one back is read on by its own next attempt',
    async (because) => {
      await pressed();
      // As the job leaves it when the engine said the stop and the next write failed.
      await query(`UPDATE correspondent_list SET scan_state = 'stopped', stopped_because = $2 WHERE tenant_id = $1`, [TENANT, because]);
      expect(await aJob(JOB, 2)).toMatchObject({ ended: 'finished' });
      expect(await row()).toMatchObject({ scan_state: 'finished', messages_read: 3 });
    },
  );

  it('a first attempt does not read on from a stop: only the job that stopped tries it again', async () => {
    await pressed();
    mailbox.failNext = new Error('a fault of ours');
    await expect(aJob(JOB)).rejects.toThrow();
    expect(await row()).toMatchObject({ scan_state: 'stopped', stopped_because: 'failed' });
    // Another job, at its first attempt: nobody pressed for it.
    expect(await aJob(NEXT_JOB)).toEqual({ ended: 'not_asked_for' });
  });

  it('a later attempt does not read on from a stop that is an answer', async () => {
    await pressed();
    await query(`UPDATE correspondent_list SET scan_state = 'stopped', stopped_because = 'access_ended' WHERE tenant_id = $1`, [TENANT]);
    expect(await aJob(JOB, 2)).toEqual({ ended: 'not_asked_for' });
    expect(stand.builds).toBe(0);
  });

  it('fails once and says so on the row where the list is switched off for the worker', async () => {
    await pressed();
    vi.stubEnv('OWNPACE_WHO_WRITES', '');
    await expect(aJob(JOB)).rejects.toMatchObject({ name: 'RunNotRetried' });
    expect(await row()).toMatchObject({ scan_state: 'stopped', stopped_because: 'switched_off' });
    expect(stand.builds).toBe(0);
  });

  it('leaves a finished list as it is where the list is switched off, or a fault comes before it reads', async () => {
    await pressed();
    await aJob(JOB);
    // A job left on the queue, run with the switch off: the finished list is not said to have stopped.
    vi.stubEnv('OWNPACE_WHO_WRITES', '');
    await expect(aJob(NEXT_JOB)).rejects.toMatchObject({ name: 'RunNotRetried' });
    expect(await row()).toMatchObject({ scan_state: 'finished', stopped_because: null });
    // Nor by one that could not ask after the hold.
    vi.stubEnv('OWNPACE_WHO_WRITES', 'true');
    vi.spyOn(stand.driver as LedgerDriver, 'acquire').mockRejectedValueOnce(new Error('the database is away'));
    await expect(aJob(NEXT_JOB)).rejects.toThrow();
    expect(await row()).toMatchObject({ scan_state: 'finished', stopped_because: null });
  });

  /**
   * WHAT THE YES STANDS ON, ASKED AGAIN BY EVERY PART. The door asks whose
   * mailbox it is and that its mail is copied. One job read for fifty minutes
   * at most; a reading in parts goes on for hours, and a migration can be
   * given to another person meanwhile. It is then their mailbox, and nothing
   * more is read of it under the earlier person's yes.
   */
  it.each([
    ['the migration is given to another person', `UPDATE person_migration SET person_id = '${OTHER_PERSON}' WHERE mapping_id = '${MAPPING}'`],
    ['the migration is with nobody any more', `DELETE FROM person_migration WHERE mapping_id = '${MAPPING}'`],
    ['its mail is not copied any more', `UPDATE scope_selection SET included = false WHERE mapping_id = '${MAPPING}' AND domain = 'email'`],
  ])('reads nothing more once %s, while it reads or before its next part', async (_what, change) => {
    // While it reads: no read begins after the change.
    await pressed();
    mailbox.afterReading = async (nth) => {
      if (nth === 1) await query(change);
    };
    expect(await aJob(JOB)).toMatchObject({ ended: 'stopped', because: 'access_ended' });
    expect(mailbox.readings.map((r) => r.folder)).toEqual(['INBOX']);
    expect(enqueued).toEqual([]);

    // A part that starts after it: nothing is built and nothing read.
    await query(`UPDATE correspondent_list SET scan_state = 'queued', stopped_because = NULL WHERE tenant_id = $1`, [TENANT]);
    const [builds, readings] = [stand.builds, mailbox.readings.length];
    expect(await aJob(NEXT_JOB)).toMatchObject({ ended: 'stopped', because: 'access_ended' });
    expect(stand.builds).toBe(builds);
    expect(mailbox.readings).toHaveLength(readings);
    expect(await row()).toMatchObject({ scan_state: 'stopped', stopped_because: 'access_ended' });
    // Put back for the cases after this one.
    await query('INSERT INTO person_migration (mapping_id, person_id, tenant_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING', [
      MAPPING,
      JANS_PERSON,
      TENANT,
    ]);
  });

  // The rule every run that reads an account for minutes is held to
  // (`a-run-that-read-on-after-the-close`): no read begins after the close,
  // nor after the person took their grant back. The read in flight finishes.
  it.each([
    ['the organisation is closed', `UPDATE tenant SET status = 'closed' WHERE id = '${TENANT}'`],
    ['the person takes their grant back', `UPDATE mailbox_mapping SET grant_withdrawn_at = now() WHERE id = '${MAPPING}'`],
  ])('begins no read after %s, says so on the row, and is not put back', async (_what, ends) => {
    await pressed();
    mailbox.afterReading = async (nth) => {
      if (nth === 1) await query(ends);
    };
    expect(await aJob(JOB)).toMatchObject({ ended: 'stopped', because: 'access_ended' });
    expect(mailbox.readings.map((r) => r.folder)).toEqual(['INBOX']);
    expect(await row()).toMatchObject({ scan_state: 'stopped', stopped_because: 'access_ended', messages_read: 2 });
    expect(enqueued).toEqual([]);
  });
});

/**
 * A LIST MADE FROM AN ACCOUNT (workplan 0188 §12). The owner: *"I want to use
 * this new features after a mailbox was added as an account. So, even before
 * it was added within a migration."* The same job reads it: its payload names
 * the account in the place of a migration, the mailbox is opened from the
 * account's own row, and what it asks again before it reads is that the
 * account is still one a list may be read from.
 */
describe('a list made from an account', () => {
  const ACCOUNT = `${P}07`;
  const theAccountsJob = (runId = JOB, attempt = 1) => run({ tenantId: TENANT, accountId: ACCOUNT }, { runId, attempt, runner });
  const itsRow = async (): Promise<Row | undefined> =>
    (
      await query<Row>(
        `SELECT scan_state, stopped_because, folders_read, messages_read, folder_cursors, scan_started_at, scan_touched_at
           FROM correspondent_list WHERE tenant_id = $1 AND anchor_id = $2 AND connection_id = $2`,
        [TENANT, ACCOUNT],
      )
    )[0];
  /** A yes for the account, and a press for a scan: the state its door leaves for the job. */
  const pressedForTheAccount = () =>
    asTenant(async (db) => {
      await giveConsent(db, TENANT, ACCOUNT, { by: PERSON, notice: CORRESPONDENT_ACCOUNT_NOTICE }, 'account');
      expect(await markScanQueued(db, TENANT, ACCOUNT, new Date())).toBe('queued');
    });

  beforeAll(async () => {
    await query(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, status, config, secret_ref)
       VALUES ($1, $2, 'source', 'imap', 'an account in no migration', 'connected', $3::jsonb, 'a-sealed-record')`,
      [ACCOUNT, TENANT, JSON.stringify({ type: 'imap-oauth2', host: 'imap.old.example', port: 993, user: 'me@old.example' })],
    );
  });

  beforeEach(async () => {
    vi.stubEnv('OWNPACE_WHO_WRITES_ACCOUNTS', 'true');
    await query(`UPDATE connection SET status = 'connected' WHERE id = $1`, [ACCOUNT]);
  });

  it('is read from the account’s own row to its end, and no migration is asked after', async () => {
    await pressedForTheAccount();
    expect(await theAccountsJob()).toMatchObject({ ended: 'finished', folders: 2, messagesRead: 3 });
    expect(stand.accountBuilds).toBe(1);
    expect(stand.builds).toBe(0);
    expect(await itsRow()).toMatchObject({ scan_state: 'finished', stopped_because: null, folders_read: 2, messages_read: 3 });
    const counted = Object.fromEntries(
      (await asTenant((db) => readCorrespondents(db, TENANT, ACCOUNT))).map((sender) => [sender.senderKey, sender.messages]).sort(),
    );
    expect(counted).toEqual({ 'auto:bank.example': 1, 'list:news.shop.example': 2 });
    // Nothing of it under the migration's key.
    expect(await counts()).toEqual({});
    expect(enqueued).toEqual([]);
    expect(mailbox.closed).toBe(1);
  });

  it('goes on by itself in a next part that names the account, on the account’s own lane', async () => {
    await pressedForTheAccount();
    mailbox.afterReading = (nth) => {
      if (nth === 1) vi.setSystemTime(new Date(Date.now() + PASS_SOFT_DEADLINE_MS));
    };
    expect(await theAccountsJob()).toMatchObject({ ended: 'stopped', because: 'time', foldersRead: 1 });
    expect(enqueued).toEqual([
      [
        'run-correspondent-scan',
        { tenantId: TENANT, accountId: ACCOUNT },
        {
          serializeBy: `correspondents:${ACCOUNT}`,
          tags: [`tenant:${TENANT}`, `account:${ACCOUNT}`],
          idempotency: { key: `after:${JOB}`, ttlSeconds: 86_400 },
        },
      ],
    ]);
    expect(await itsRow()).toMatchObject({ scan_state: 'queued', stopped_because: null });
    // And the next part reads on from the folder's cursor, to the end.
    mailbox.afterReading = undefined;
    expect(await theAccountsJob(NEXT_JOB)).toMatchObject({ ended: 'finished' });
    expect(await itsRow()).toMatchObject({ scan_state: 'finished', folders_read: 2, messages_read: 3 });
  });

  it.each(['', 'TRUE', '1'])('fails once and says so on the row where its own switch is %j for the worker', async (value) => {
    await pressedForTheAccount();
    vi.stubEnv('OWNPACE_WHO_WRITES_ACCOUNTS', value);
    await expect(theAccountsJob()).rejects.toMatchObject({ name: 'RunNotRetried' });
    expect(await itsRow()).toMatchObject({ scan_state: 'stopped', stopped_because: 'switched_off' });
    expect(stand.accountBuilds).toBe(0);
  });

  it('reads nothing once the account is no longer one a list may be read from', async () => {
    await pressedForTheAccount();
    // Its sign-in was refused since, or it waits for somebody to connect it again.
    await query(`UPDATE connection SET status = 'error' WHERE id = $1`, [ACCOUNT]);
    expect(await theAccountsJob()).toMatchObject({ ended: 'stopped', because: 'access_ended' });
    expect(await itsRow()).toMatchObject({ scan_state: 'stopped', stopped_because: 'access_ended', messages_read: 0 });
    expect(stand.accountBuilds).toBe(0);
    expect(mailbox.readings).toEqual([]);
  });

  it('stops before the next part when the account stops being one meanwhile', async () => {
    await pressedForTheAccount();
    mailbox.afterReading = async (nth) => {
      if (nth === 1) await query(`UPDATE connection SET status = 'error' WHERE id = $1`, [ACCOUNT]);
    };
    // Said as how far it came, as a migration's reading says it: not a fault to try again.
    expect(await theAccountsJob()).toMatchObject({ ended: 'stopped', because: 'access_ended' });
    expect(mailbox.readings.map((r) => r.folder)).toEqual(['INBOX']);
    expect(await itsRow()).toMatchObject({ scan_state: 'stopped', stopped_because: 'access_ended' });
    expect(enqueued).toEqual([]);
  });

  it('reads nothing where the account has no yes, though a migration of the organisation has one', async () => {
    await pressed();
    expect(await theAccountsJob()).toEqual({ ended: 'no_yes' });
    expect(stand.accountBuilds).toBe(0);
    expect(stand.builds).toBe(0);
    // The migration's own row is as its door left it.
    expect(await row()).toMatchObject({ scan_state: 'queued' });
  });

  it('refuses a job that names both a migration and an account, or neither, and reads nothing', async () => {
    await pressedForTheAccount();
    await expect(run({ tenantId: TENANT, mappingId: MAPPING, accountId: ACCOUNT }, { runId: JOB, attempt: 1, runner })).rejects.toMatchObject({
      name: 'RunNotRetried',
    });
    await expect(run({ tenantId: TENANT }, { runId: JOB, attempt: 1, runner })).rejects.toMatchObject({ name: 'RunNotRetried' });
    expect(stand.accountBuilds).toBe(0);
    expect(stand.builds).toBe(0);
    expect(await itsRow()).toMatchObject({ scan_state: 'queued' });
  });
});
