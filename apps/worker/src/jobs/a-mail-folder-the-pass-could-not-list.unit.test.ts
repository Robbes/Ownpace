// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MAIL FOLDER THE PASS COULD NOT LIST, SAID AS ANY OTHER DATA TYPE'S IS
 * (2026-12-23; workplan 0055 T3 (e), the owner's "2a").
 *
 * The shared loop skips a folder the source will not list, copies the rest and
 * names it in the result. The managed pass reads those names before it says a
 * data type is done, and puts them on its status row and in the run log. The
 * mail branch builds its result by hand, field by field, and left this one
 * out. So a mailbox with a folder nobody could read was marked completed, its
 * first copy included, with nothing on the screen or in the log, while a
 * calendar in the same state stayed open and named its folder. The appliance
 * carried it all along.
 *
 * Driven, not read, like `a-failed-type-ends-no-pass.unit.test.ts`: the task's
 * own run over a real ledger (PGlite, both migration chains). The mail pass
 * is the real `runShadowPass`, over an in-memory mailbox whose *Archive* will
 * not be listed whole; only what the task cannot have is stood in: its pool,
 * the builder that would open a source and a target from stored access, and
 * the first-copy email.
 *
 * Before the change both cases below failed: the row read `completed` and said
 * nothing about the folder.
 *
 * And a folder the DESTINATION would not make (2026-12-24), which ended every
 * pass until then: the older mail of the others is copied all the same.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { createPgliteDb, runMigrations, type LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import {
  NAME_LEFT_OUT,
  asMappingId,
  asTenantId,
  setAppEventSink,
  wouldNotMakeIt,
  type ListOptions,
  type MailFolder,
  type SyncCursor,
} from '@openmig/shared';
import type { JobRunnerPort, RunContext } from './run-context.ts';
import {
  MemoryCursorStore,
  MemoryLedger,
  MemorySource,
  MemoryTarget,
} from '../../../../packages/core/src/__testing__/memory.ts';

/** What the stand-ins below are handed, shared with the hoisted mocks. */
const stand = vi.hoisted(() => ({
  /** The PGlite driver, handed to the task as its tenant pool. */
  driver: undefined as unknown,
  /** What the mail builder answers. */
  mailDeps: undefined as undefined | (() => Record<string, unknown>),
}));

// The task opens its pool at import (`openTaskPools`); here it is the ledger below.
vi.mock('./task-pools.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./task-pools.ts')>()),
  openTaskPools: () => ({ tenant: stand.driver, end: () => Promise.resolve() }),
}));

// The builder, which would open a source and a target from stored access.
vi.mock('@openmig/orchestration/build-deps-from-mapping', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/orchestration/build-deps-from-mapping')>()),
  buildDepsFromMapping: () => Promise.resolve(stand.mailDeps!()),
}));

// The first-copy email reads managed tables this ledger does not carry.
vi.mock('./the-first-copy-email.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./the-first-copy-email.ts')>()),
  announceFirstCopy: () => Promise.resolve('not_yet'),
}));

// UUID family 0055e2a0-…, unused elsewhere in the repo.
const P = '0055e2a0-e29b-41d4-a716-4466554400';
const TENANT = `${P}01`;
const CONNECTION = `${P}02`;
const SOURCE_MAILBOX = `${P}03`;
const TARGET_MAILBOX = `${P}04`;
const MAPPING = `${P}05`;

/** What the server says for the folder it will not list whole, by its name, as servers do. */
const ARCHIVE_ANSWERED = 'NO [LIMIT] Too many messages to list in Archive';

/** A mailbox whose *Archive* answers a listing of its last 90 days and refuses one of everything. */
class MailboxWithAHugeArchive extends MemorySource {
  refusing = true;
  override listSince(folder: MailFolder, cursor?: SyncCursor, options?: ListOptions) {
    if (this.refusing && folder.path === 'Archive' && options?.since === undefined) {
      return Promise.reject(new Error(ARCHIVE_ANSWERED));
    }
    return super.listSince(folder, cursor);
  }
}

/** A destination that will not make the folders named here, and says what was filed where. */
class TargetWithNoRoomForMore extends MemoryTarget {
  readonly refusing = new Set<string>();
  readonly filed: string[] = [];
  override async upsertEmail(...args: Parameters<MemoryTarget['upsertEmail']>) {
    const done = await super.upsertEmail(...args);
    this.filed.push(`${args[1].item.folder.path} ${args[1].item.messageId}`);
    return done;
  }
  override ensureMailbox(folder: MailFolder): Promise<string> {
    if (!this.refusing.has(folder.path)) return super.ensureMailbox(folder);
    return Promise.reject(wouldNotMakeIt(new Error(`There are too many mailboxes to add ${folder.path}`), []));
  }
}

let driver: LedgerDriver;
let runPass: (payload: unknown, context: RunContext) => Promise<unknown>;
let mailbox: MailboxWithAHugeArchive;
let target: TargetWithNoRoomForMore;

/** A pass asks nothing of the runner it runs on: each question it might ask fails the case. */
const NOTHING_ASKED: JobRunnerPort = {
  name: 'pg-boss',
  enqueue: () => Promise.reject(new Error('a pass enqueues nothing')),
  enqueueAndWait: () => Promise.reject(new Error('a pass waits for nothing')),
  verdict: () => Promise.reject(new Error('a pass asks after no run')),
  cancel: () => Promise.reject(new Error('a pass cancels no run')),
};

/** One statement, on a connection taken and given back (PGlite has one). */
async function query<R = Record<string, unknown>>(text: string, params: unknown[] = []): Promise<R[]> {
  const conn = await driver.acquire();
  try {
    return (await conn.query<R>(text, params)).rows;
  } finally {
    conn.release();
  }
}

const aPass = () => runPass({ tenantId: TENANT, mappingId: MAPPING }, { runId: 'run_stand_in', runner: NOTHING_ASKED });

/** Mail's status row, as the owner's screen reads it. */
async function mailRow() {
  const [row] = await query<{
    state: string;
    completed_at: string | null;
    last_error: string | null;
    last_error_category: string | null;
    failed_side: string | null;
    last_error_reference: string | null;
  }>(
    `SELECT state, completed_at, last_error, last_error_category, failed_side, last_error_reference
       FROM migration_status WHERE mapping_id = $1 AND domain = 'email'`,
    [MAPPING],
  );
  return row!;
}

/** What the last run's log says at `level`, oldest first. */
const logged = (level: string) =>
  query<{ message: string; detail: { unreadCollections?: Array<{ error: string; reference: string }> } | null }>(
    `SELECT e.message, e.detail FROM run_event e JOIN run r ON r.id = e.run_id
      WHERE r.mapping_id = $1 AND e.level = $2
        AND r.started_at = (SELECT max(started_at) FROM run WHERE mapping_id = $1)
      ORDER BY e.at`,
    [MAPPING, level],
  );

beforeAll(async () => {
  driver = (await createPgliteDb({})).driver;
  await runMigrations({ driver, logger: () => {} });
  // The managed chain too: a pass that copied something adds its bytes to the meter.
  await runManagedMigrations({ driver, logger: () => {} });

  await query(`INSERT INTO tenant (id, name, status) VALUES ($1, 'a folder nobody could read', 'active')`, [TENANT]);
  await query(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, status, config)
     VALUES ($1, $2, 'source', 'imap', 'fixture', 'connected', '{}'::jsonb)`,
    [CONNECTION, TENANT],
  );
  for (const [id, ext] of [
    [SOURCE_MAILBOX, 'src'],
    [TARGET_MAILBOX, 'dst'],
  ] as const) {
    await query(
      `INSERT INTO mailbox (id, tenant_id, connection_id, external_id, primary_address)
       VALUES ($1, $2, $3, $4, '<mailbox>')`,
      [id, TENANT, CONNECTION, ext],
    );
  }
  await query(
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, status, mode)
     VALUES ($1, $2, $3, $4, 'active', 'mirror')`,
    [MAPPING, TENANT, SOURCE_MAILBOX, TARGET_MAILBOX],
  );
  await query(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, 'email', true)`, [
    TENANT,
    MAPPING,
  ]);

  // Imported only now: the task takes its pool when it is imported.
  stand.driver = driver;
  ({ runDeltaSyncRun: runPass } = await import('./run-delta-sync.ts'));
}, 120_000);

afterAll(async () => {
  await driver?.end();
});

beforeEach(async () => {
  setAppEventSink({ record: async () => {} });
  // No data ceiling to read: the alpha's stage, as the tests of the first copy set it.
  vi.stubEnv('OWNPACE_STAGE', 'alpha');
  await query(`DELETE FROM migration_status WHERE mapping_id = $1`, [MAPPING]);
  await query(`DELETE FROM run WHERE mapping_id = $1`, [MAPPING]);

  mailbox = new MailboxWithAHugeArchive();
  mailbox.add({ folderPath: 'INBOX', messageId: '<new@example.org>', rfc822: 'Subject: new\r\n\r\nbody' });
  mailbox.add({ folderPath: 'Archive', messageId: '<old@example.org>', rfc822: 'Subject: old\r\n\r\nbody' });
  target = new TargetWithNoRoomForMore();
  // One ledger, one target and one set of cursors for the case, as a migration has.
  const kept = {
    tenantId: asTenantId(TENANT),
    mappingId: asMappingId(MAPPING),
    source: mailbox,
    target,
    ledger: new MemoryLedger(),
    cursors: new MemoryCursorStore(),
    sourceIsAuthorityOnExistence: true,
    stillTheAuthority: async () => true,
    close: () => Promise.resolve(),
  };
  stand.mailDeps = () => kept;
});

afterEach(() => {
  setAppEventSink(undefined);
  vi.unstubAllEnvs();
});

describe('a mail pass with a folder the source would not list whole', () => {
  it('does not mark the first copy completed, and names the folder where every data type does', async () => {
    // The last 90 days are in from both folders; the rest of *Archive* is not.
    await aPass();

    const row = await mailRow();
    expect(row.completed_at, 'the first copy is not complete').toBeNull();
    expect(row.state).toBe('in_progress');
    // The same note a calendar or a file folder gets, with the way out beside it.
    expect(row.last_error).toBe(
      `Not read on the last pass: the folder "Archive". The source answered: ${ARCHIVE_ANSWERED}. ` +
        'The next pass asks for it again, and nothing in it is counted as deleted until it is read.',
    );
    expect(row.failed_side).toBe('source');
    expect(row.last_error_reference).toMatch(/^[0-9a-f]{8}$/);

    // And in the run log, under the same reference, without the folder's name,
    // in the server's words too.
    const [said] = await logged('warn');
    expect(said?.message).toMatch(/^email: 1 collection\(s\) could not be listed, /);
    expect(said?.message).not.toContain('Archive');
    expect(said?.detail?.unreadCollections).toEqual([
      { error: `NO [LIMIT] Too many messages to list in ${NAME_LEFT_OUT}`, reference: row.last_error_reference },
    ]);
  });

  it('keeps saying it on a pass after the first copy, and stops once the folder is read', async () => {
    mailbox.refusing = false;
    await aPass();
    const first = await mailRow();
    expect(first.state).toBe('completed');
    expect(first.last_error).toBeNull();

    mailbox.refusing = true;
    await aPass();
    const refused = await mailRow();
    expect(refused.state, 'a pass that read part of the mailbox is not a finished one').toBe('in_progress');
    expect(refused.last_error).toMatch(/^Not read on the last pass: the folder "Archive"\./);

    mailbox.refusing = false;
    await aPass();
    const readAgain = await mailRow();
    expect(readAgain.state).toBe('completed');
    expect(readAgain.last_error).toBeNull();
    const aboutFolders = (await logged('warn')).filter((e) => e.message.includes('could not be listed'));
    expect(aboutFolders, 'a pass that read every folder says nothing about one').toEqual([]);
  });
});

describe('a mail pass with folders the destination would not make', () => {
  it('copies the others, their older mail too, and says of the refused ones what the destination said', async () => {
    mailbox.refusing = false;
    // Every message here is older than 90 days, so only the ordinary pass brings it.
    mailbox.add({ folderPath: 'Zoo', messageId: '<z1@example.org>', rfc822: 'Subject: z1\r\n\r\nbody' });
    mailbox.add({ folderPath: 'Archive/2019', messageId: '<a1@example.org>', rfc822: 'Subject: a1\r\n\r\nbody' });
    for (const path of ['Archive', 'Archive/2019']) target.refusing.add(path);

    await aPass();
    mailbox.add({ folderPath: 'Zoo', messageId: '<z2@example.org>', rfc822: 'Subject: z2\r\n\r\nbody' });
    await aPass();

    expect(target.filed).toEqual(['INBOX <new@example.org>', 'Zoo <z1@example.org>', 'Zoo <z2@example.org>']);
    const row = await mailRow();
    expect(row.state).toBe('in_progress');
    expect(row.last_error).toBe(
      'Not read on the last pass: 2 folders, "Archive" and "Archive/2019". The destination would not make them, and ' +
        'answered: There are too many mailboxes to add Archive. The next pass asks for them again, and nothing in ' +
        'them is counted as deleted until they are read.',
    );
    expect(row).toMatchObject({ failed_side: 'target', last_error_category: 'target_refused' });

    // The run's log says the one answer once, without a folder's name.
    const [said] = await logged('warn');
    expect(said?.message).toMatch(/^email: 2 collection\(s\) could not be made at the destination, /);
    expect(said?.detail?.unreadCollections).toEqual([
      { error: `There are too many mailboxes to add ${NAME_LEFT_OUT}`, reference: row.last_error_reference },
    ]);

    // Room for them again: copied whole, and the row says nothing more.
    target.refusing.clear();
    await aPass();
    expect(target.filed.slice(3)).toEqual(['Archive <old@example.org>', 'Archive/2019 <a1@example.org>']);
    expect(await mailRow()).toMatchObject({ state: 'completed', last_error: null, failed_side: null });
  });
});
