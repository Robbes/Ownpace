// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A READ-BACK THAT COULD NOT FINISH, AND ONE THAT LOCKED ITS BUTTON (2026-12-23).
 *
 * *Read everything back* ran as one job. The queue gives a job an hour and
 * does not try one again that reached it, and at ten reads a second an hour is
 * some 36,000 items. On a larger account the job was killed every time, and
 * every press began at the first item again, so its end was never reached.
 * The killed job left its run row `running`, and the next press joined that row
 * whatever its age: the button did nothing any more.
 *
 * Now a read-back is made of parts, each a job and a run row of its own:
 *
 *  1. a part stops taking items well inside its job's hour, keeps what it
 *     read, asks for the next part, and closes its row;
 *  2. the next part reads what is not read since the read-back began, so no
 *     item is read twice, and so does the next attempt of a part that was
 *     killed; a new press begins anew;
 *  3. it is about the items that were there when it began: one copied later is
 *     not in the listing the answers come from, and was called missing; and one
 *     copied AGAIN while it reads gets no answer from it, since what was read
 *     is the copy before (2026-12-24);
 *  4. a large file still being read when its job's hour is nearly up is left to
 *     the next part, which begins with it, so the job ends by itself; one that
 *     had a part to itself and is still not read is answered without its bytes,
 *     or the read-back would end there every time;
 *  5. a part that read nothing asks for no other, so no read-back goes on for
 *     ever without getting anywhere; one that lost a data type it was reading
 *     fails, rather than calling the read-back done;
 *  6. the list says where the read-back is across its parts, and a row nobody
 *     works at any more is a read-back that was cut off, never one still going;
 *     but whoever runs it is asked first, since a next part can wait for longer
 *     than two hours behind other organisations' parts, or an operator's hold.
 *
 * On a real ledger (PGlite), through the same `withTenant` scopes both editions
 * use. The target is a stand-in, and so is the clock: a read takes a minute.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { runConfirmationPass } from '@openmig/core';
import { createPgliteDb, runMigrations } from '@openmig/ledger';
import type { LedgerDriver, LedgerConnection } from '@openmig/ledger';
import {
  fileNaturalKeyHash,
  naturalKeyHash,
  type DiscoveryDomain,
  type MappingId,
  type TargetEntry,
  type TargetReindexer,
  type TenantId,
} from '@openmig/shared';
import { confirmationRecorder, readEverythingBack as theWholeReadBack, runConfirmationOver } from './run-confirmation-pass.ts';
import {
  latestConfirmationPass,
  readBackThatIsOver,
  readConfirmedList,
  runningConfirmation,
  streamConfirmedListCsv,
} from './confirmed-list-read.ts';

// UUID family 0117d3ad-…, unused elsewhere in the repo.
const TENANT = '0117d3ad-e29b-41d4-a716-446655440001' as TenantId;
const MAPPING = '0117d3ad-e29b-41d4-a716-446655440002' as MappingId;
const CONN = '0117d3ad-e29b-41d4-a716-446655440003';
const SRC = '0117d3ad-e29b-41d4-a716-446655440004';
const DST = '0117d3ad-e29b-41d4-a716-446655440005';

const MAILS = Array.from({ length: 6 }, (_, i) => `<mail-${i}@example.org>`);
const FILES = ['a.txt', 'b.txt', 'c.txt', 'd.txt'];
/** A whole-bytes hash, the same on both sides, so a read answers `match`. */
const contentOf = (key: string): string => Buffer.from(key).toString('hex').padEnd(64, '0').slice(0, 64);

let driver: LedgerDriver;
const scope = () => ({ source: driver, tenantId: TENANT, mappingId: MAPPING });

/** One statement, on a connection taken and given back (PGlite has one). */
async function q<T extends Record<string, unknown> = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  const conn: LedgerConnection = await driver.acquire();
  try {
    return (await conn.query<T>(sql, params)).rows;
  } finally {
    conn.release();
  }
}

const MINUTE = 60_000;
/** The stand-in clock: a listing and a read each move it. */
let clock = 0;
/** What the target was asked for, in order. */
let reads: string[] = [];
/** What a listing of one data type takes, in minutes. */
let listingTakes = 0;
/** How often a target was listed: each part lists it once, and a read-back here has a few. */
let listings = 0;
/** Data types whose target cannot be opened now. */
let shut: Set<DiscoveryDomain> = new Set();
/** Thrown by the read of this item, as a killed process stops there. */
let diesAt: string | undefined;
/** An item whose bytes never come, or only after so many `ms`: named, or whichever is read `at` this place. */
let stalls: { readonly key?: string; readonly at?: number; readonly ms?: number } | undefined;
/** Mails that arrive on the target after its listing. */
let copiedLater: string[] = [];
/** A mail that a pass copies again while the read-back reads it, and those that were copied again. */
let copiedAgainAt: string | undefined;
let copiedTwice: Set<string> = new Set();
/** What an item holds, on both sides: another version of it once it was copied again. */
const holds = (key: string): string => contentOf(copiedTwice.has(key) ? `again, ${key}` : key);

const target = (domain: DiscoveryDomain, keys: readonly string[]): TargetReindexer =>
  ({
    async *listEntries(): AsyncIterable<TargetEntry> {
      listings += 1;
      if (listings > 40) throw new Error('the read-back does not end');
      clock += listingTakes * MINUTE;
      for (const [i, key] of keys.entries()) {
        yield { naturalKey: key, targetId: `${domain}-${i}`, mailboxId: 'INBOX', sizeBytes: 10 };
      }
      // Copied by a pass as the read-back begins: on the target now, in the
      // ledger, and in no listing.
      if (domain === 'email') for (const key of copiedLater) await copied('email', key);
    },
    contentHashFor: async (entry: TargetEntry) => {
      if (entry.naturalKey === diesAt) {
        diesAt = undefined;
        throw new Error('the process was killed here');
      }
      if (stalls && (entry.naturalKey === stalls.key || reads.length + 1 === stalls.at)) {
        const { ms } = stalls;
        await new Promise<void>((resolve) => void (ms !== undefined && setTimeout(resolve, ms)));
      }
      clock += MINUTE;
      reads.push(entry.naturalKey);
      const read = holds(entry.naturalKey);
      if (entry.naturalKey === copiedAgainAt) {
        copiedAgainAt = undefined;
        await copyAgain(entry.naturalKey);
      }
      return read;
    },
  }) as TargetReindexer;

const open = (domain: DiscoveryDomain) => {
  if (shut.has(domain)) return Promise.reject(new Error(`the ${domain} target did not answer`));
  if (domain === 'email') return Promise.resolve({ target: target(domain, MAILS), close: () => Promise.resolve() });
  if (domain === 'file') return Promise.resolve({ target: target(domain, FILES), close: () => Promise.resolve() });
  return Promise.reject(new Error(`no ${domain} target`));
};

/** An item the ledger records as copied, dated by the database's own clock. */
async function copied(domain: 'email' | 'file', key: string): Promise<void> {
  await q(
    `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, content_hash, status)
     VALUES ($1, $2, $3, 'INBOX', $4, $5, $6, 'copied')`,
    [TENANT, MAPPING, domain, key, domain === 'email' ? naturalKeyHash(key) : fileNaturalKeyHash(key), contentOf(key)],
  );
}

/** A pass copies an item again: another version of it, under the same row. */
async function copyAgain(key: string): Promise<void> {
  copiedTwice.add(key);
  await q(
    `UPDATE item SET status = 'updated', content_hash = $3, last_synced_at = now() WHERE mapping_id = $1 AND natural_key = $2`,
    [MAPPING, key, holds(key)],
  );
}

/** Asked for a next part so often, and what the run row said when it was asked. */
let nextPartsAsked: string[] = [];

/**
 * One part of the read-back `id`, with so many minutes before it stops taking
 * items, and before it has to end, whatever it is reading.
 */
async function part(id: string, minutes: number, endsAfter?: number) {
  return runConfirmationOver({
    ...scope(),
    open,
    wanted: ['email', 'file'],
    trigger: 'manual',
    readBackId: id,
    deadline: clock + minutes * MINUTE,
    ...(endsAfter !== undefined ? { endsBy: clock + endsAfter * MINUTE } : {}),
    now: () => clock,
    carryOn: async () => {
      const [row] = await q<{ status: string }>(
        `SELECT status FROM run WHERE mapping_id = $1 AND kind = 'confirm' ORDER BY created_at DESC LIMIT 1`,
        [MAPPING],
      );
      nextPartsAsked.push(row!.status);
    },
  });
}

/** Every part, one after the other, until none asks for another. */
async function readEverythingBack(id: string, minutes: number): Promise<number> {
  let parts = 0;
  for (;;) {
    const asked = nextPartsAsked.length;
    await part(id, minutes);
    parts += 1;
    if (nextPartsAsked.length === asked) return parts;
    expect(parts, 'the read-back does not end').toBeLessThan(20);
  }
}

interface RunRow {
  readonly id: string;
  readonly status: string;
  readonly stats: {
    readonly itemsProcessed?: number;
    readonly message?: string;
    readonly cutOff?: string;
    readonly readBack?: { readonly id: string; readonly since: string; readonly before: number; readonly continues?: boolean };
  };
  readonly [column: string]: unknown;
}
const runRows = (): Promise<RunRow[]> =>
  q<RunRow>(`SELECT id, status, stats FROM run WHERE mapping_id = $1 AND kind = 'confirm' ORDER BY created_at, id`, [MAPPING]);

const unread = async (): Promise<string[]> =>
  (await q<{ natural_key: string }>(`SELECT natural_key FROM item WHERE mapping_id = $1 AND confirmed_answer IS NULL ORDER BY 1`, [MAPPING])).map(
    (r) => r.natural_key,
  );
const lastPass = async () => (await latestConfirmationPass(scope())).lastPass;

beforeAll(async () => {
  driver = (await createPgliteDb({})).driver;
  await runMigrations({ driver, logger: () => {} });
  await q(`INSERT INTO tenant (id, name, status) VALUES ($1, 'A read-back in parts', 'active')`, [TENANT]);
  await q(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
     VALUES ($1,$2,'source','imap','t','{}'::jsonb,'connected')`,
    [CONN, TENANT],
  );
  for (const [id, addr] of [
    [SRC, 'src@example.org'],
    [DST, 'dst@example.org'],
  ]) {
    await q(
      `INSERT INTO mailbox (id, tenant_id, connection_id, external_id, kind, primary_address, display_name, status)
       VALUES ($1,$2,$3,$4,'user',$4,$4,'active')`,
      [id, TENANT, CONN, addr],
    );
  }
  await q(
    `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, mode, status)
     VALUES ($1,$2,$3,$4,'mirror','active')`,
    [MAPPING, TENANT, SRC, DST],
  );
}, 120_000);

afterAll(async () => {
  await driver?.end();
});

beforeEach(async () => {
  reads = [];
  nextPartsAsked = [];
  clock = Date.parse('2026-12-23T09:00:00Z');
  listingTakes = 0;
  listings = 0;
  shut = new Set();
  diesAt = undefined;
  stalls = undefined;
  copiedLater = [];
  copiedAgainAt = undefined;
  copiedTwice = new Set();
  await q(`DELETE FROM run WHERE mapping_id = $1`, [MAPPING]);
  await q(`DELETE FROM item WHERE mapping_id = $1`, [MAPPING]);
  for (const key of MAILS) await copied('email', key);
  for (const key of FILES) await copied('file', key);
});

/** Two cases stop the real clock, which is the database's too. */
afterEach(() => vi.restoreAllMocks());

describe('a read-back larger than one job can read', () => {
  it('stops taking items at its deadline, keeps what it read, and asks for the next part before its row closes', async () => {
    const result = await part('one', 4);

    expect(reads).toHaveLength(4);
    expect(await unread()).toHaveLength(6);
    // Asked while the row was still open, so a part that could not be asked for closes it failed.
    expect(nextPartsAsked).toEqual(['running']);
    const [row] = await runRows();
    expect(row!.id).toBe(result.runId);
    expect(row).toMatchObject({ status: 'succeeded', stats: { itemsProcessed: 4, readBack: { id: 'one', before: 0, continues: true } } });
  });

  it('is read to its end by the next parts, every item once', async () => {
    // Four a part: 4, 4 and 2 of the ten.
    expect(await readEverythingBack('one', 4)).toBe(3);

    expect([...reads].sort()).toEqual([...MAILS, ...FILES].sort());
    expect(await unread()).toEqual([]);
    const rows = await runRows();
    expect(rows.map((r) => [r.status, r.stats.readBack?.before, r.stats.itemsProcessed, r.stats.readBack?.continues ?? false])).toEqual([
      ['succeeded', 0, 4, true],
      ['succeeded', 4, 4, true],
      ['succeeded', 8, 2, false],
    ]);
    // One read-back, dated by its beginning, and done.
    const since = rows[0]!.stats.readBack!.since;
    expect(await lastPass()).toMatchObject({ state: 'done', startedAt: since });
  });

  it('counts the items it need not read as done, so the number on the screen never goes back', async () => {
    // Never placed, so decided from the ledger alone.
    await q(
      `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status)
       SELECT $1, $2, 'file', '', 'skipped-' || n, 'skipped-' || n, 'skipped' FROM generate_series(1, 5) n`,
      [TENANT, MAPPING],
    );
    await readEverythingBack('one', 4);
    const far = (await runRows()).flatMap((r) => [r.stats.readBack!.before, r.stats.readBack!.before + r.stats.itemsProcessed!]);
    expect(far).toEqual([...far].sort((a, b) => a - b));
    expect(far.at(-1)).toBe(15);
  });

  it('is read to its end in one process too, on the appliance, which has no queue', async () => {
    // A listing of 47 minutes leaves each part three reads before its fiftieth.
    listingTakes = 47;
    await theWholeReadBack({ ...scope(), open, wanted: ['email'], othersInto: (id) => ({ mine: { id }, others: [] }), trigger: 'manual', now: () => clock });
    expect([...reads].sort()).toEqual([...MAILS].sort());
    const rows = await runRows();
    expect(rows.map((r) => [r.stats.itemsProcessed, r.stats.readBack?.continues ?? false])).toEqual([
      [3, true],
      [3, false],
    ]);
    expect(new Set(rows.map((r) => r.stats.readBack!.id)).size).toBe(1);
  });

  it('begins anew at a new press: what was repaired since is read again', async () => {
    await readEverythingBack('one', 60);
    reads = [];
    await readEverythingBack('two', 60);
    expect(reads).toHaveLength(10);
  });

  it('goes on where a killed part was, when the queue starts it again, and closes the row it left', async () => {
    // Three read and written down, and the process is gone: the row says running.
    await part('one', 3);
    const [killed] = await runRows();
    await q(`UPDATE run SET status = 'running', finished_at = NULL, stats = stats #- '{readBack,continues}' WHERE id = $1`, [killed!.id]);
    const before = [...reads];

    await readEverythingBack('one', 60);

    expect([...reads].sort()).toEqual([...MAILS, ...FILES].sort());
    expect(reads.slice(0, 3)).toEqual(before);
    const [first, second] = await runRows();
    expect(first).toMatchObject({ status: 'failed', stats: { cutOff: expect.any(String) } });
    expect(second).toMatchObject({ status: 'succeeded', stats: { itemsProcessed: 7, readBack: { before: 3 } } });
  });

  it('closes its row failed when the next part could not be asked for', async () => {
    await expect(
      runConfirmationOver({
        ...scope(),
        open,
        wanted: ['email', 'file'],
        readBackId: 'one',
        deadline: clock + 2 * MINUTE,
        now: () => clock,
        carryOn: () => Promise.reject(new Error('the job queue could not be reached')),
      }),
    ).rejects.toThrow('the job queue could not be reached');
    expect(await runRows()).toMatchObject([{ status: 'failed', stats: { itemsProcessed: 2 } }]);
    expect((await runRows())[0]!.stats.readBack?.continues).toBeUndefined();
  });
});

/**
 * A second of the stand-in clock's minutes, which a test really waits: long
 * enough, on a busy machine too, for the read it is about to have begun.
 */
const A_MOMENT = 1_000 / MINUTE;

describe('a large file that is still being read when the hour is nearly up', () => {
  it('is left to the next part, which begins with it: the job ends by itself, and is not killed', async () => {
    stalls = { at: 5 };
    // Begun before the deadline, and going still when the part has to end.
    const result = await part('one', 4.5, 4 + A_MOMENT);
    expect(result.outOfTime).toBe('continues');
    expect(reads).toHaveLength(4);
    expect(nextPartsAsked).toEqual(['running']);
    expect(await runRows()).toMatchObject([{ status: 'succeeded', stats: { itemsProcessed: 4, readBack: { continues: true } } }]);

    stalls = undefined;
    await readEverythingBack('one', 60);
    expect([...reads].sort()).toEqual([...MAILS, ...FILES].sort());
    expect(await unread()).toEqual([]);
  });

  it('is answered without its bytes once it had a part to itself, and the others are read', async () => {
    const [first] = await q<{ natural_key: string }>(
      `SELECT natural_key FROM item WHERE mapping_id = $1 AND domain = 'email' ORDER BY id LIMIT 1`,
      [MAPPING],
    );
    stalls = { key: first!.natural_key };
    expect((await part('one', A_MOMENT, A_MOMENT)).outOfTime).toBe('continues');
    // There, and not compared: never missing, and never verified.
    const [answered] = await q<{ confirmed_answer: string }>(`SELECT confirmed_answer FROM item WHERE natural_key = $1`, [
      first!.natural_key,
    ]);
    expect(answered!.confirmed_answer).toBe('uncomparable');

    await readEverythingBack('one', 60);
    expect(reads).toHaveLength(9);
    expect(reads).not.toContain(first!.natural_key);
    expect(await unread()).toEqual([]);
  });

  it('begins no read once the part has ended, also when it ended while the pass asked whether it may go on', async () => {
    const asked: string[] = [];
    let itMay: () => void = () => {};
    const result = await runConfirmationPass({
      tenantId: TENANT,
      mappingId: MAPPING,
      domains: ['email'],
      ledger: {
        async *itemsToConfirm() {
          for (const key of MAILS) yield { itemId: key, naturalKeyHash: key, status: 'copied', contentHash: null };
        },
        record: () => Promise.resolve(),
      },
      runs: { startRun: () => Promise.resolve('run'), finishRun: () => Promise.resolve(), noteProgress: () => Promise.resolve() },
      readerFor: () => ({ isPresent: (item) => Promise.resolve(asked.push(item.naturalKeyHash) > 0) }),
      // Before the second mail the answer comes only after the part has ended.
      accessEnded: () => (asked.length === 0 ? Promise.resolve(null) : new Promise((resolve) => (itMay = () => resolve(null)))),
      part: {
        readBack: { id: 'one', since: new Date(clock).toISOString(), before: 0 },
        deadline: MINUTE,
        endsBy: MINUTE,
        // All the time there is for the first mail, and next to none for the second.
        now: () => (asked.length === 0 ? 0 : MINUTE - 10),
        carryOn: () => Promise.resolve(),
      },
    });
    expect(result).toMatchObject({ recorded: 1, outOfTime: 'continues' });

    itMay();
    await new Promise((resolve) => setImmediate(resolve));
    expect(asked).toEqual([MAILS[0]]);
  });

  it('is written down within a minute of its answer, so a part that is killed has lost little', async () => {
    const [run] = await q<{ id: string }>(
      `INSERT INTO run (tenant_id, mapping_id, kind, status) VALUES ($1, $2, 'confirm', 'running') RETURNING id`,
      [TENANT, MAPPING],
    );
    const items = await q<{ id: string }>(`SELECT id FROM item WHERE mapping_id = $1 ORDER BY id LIMIT 3`, [MAPPING]);
    const recorder = confirmationRecorder(driver, TENANT);
    const answered = (n: number) =>
      recorder.record({ tenantId: TENANT, runId: run!.id, finding: { itemId: items[n]!.id, answer: { onTarget: true, comparison: 'match' } } });
    await answered(0);
    await answered(1);
    // A page is five hundred, so nothing is written yet; the third took a minute to read.
    expect(await unread()).toHaveLength(10);
    const later = Date.now() + MINUTE;
    vi.spyOn(Date, 'now').mockReturnValue(later);
    await answered(2);
    expect(await unread()).toHaveLength(7);
  });

  it('is waited for where nothing ends the job, as on the appliance', async () => {
    stalls = { at: 5, ms: 50 };
    expect((await part('one', 4.5)).outOfTime).toBe('continues');
    expect(reads).toHaveLength(5);
  });
});

describe('a read-back that would get nowhere', () => {
  it('asks for no other part when a part read nothing in its time, and says why', async () => {
    // Listing the target takes the whole of the part: a next one would list it again.
    listingTakes = 30;
    await part('one', 50);
    expect(reads).toEqual([]);
    expect(nextPartsAsked).toEqual([]);
    const [row] = await runRows();
    expect(row!.status).toBe('failed');
    expect(row!.stats.message).toMatch(/listing the destination took/i);
    expect(await lastPass()).toMatchObject({ state: 'failed' });
  });

  it('fails when a data type it was reading cannot be opened any more, rather than calling the read-back done', async () => {
    await part('one', 4);
    shut.add('file');
    await expect(part('one', 60)).rejects.toThrow(/file/);
    // The mail that was left is not read either: the next attempt reads both.
    expect(await unread()).toEqual(expect.arrayContaining(FILES));
    expect((await runRows()).at(-1)!.status).toBe('failed');

    shut.delete('file');
    await readEverythingBack('one', 60);
    expect(await unread()).toEqual([]);
  });

  it('leaves out a data type it never could open, as it always did', async () => {
    shut.add('file');
    await readEverythingBack('one', 4);
    expect([...reads].sort()).toEqual([...MAILS].sort());
    expect(await unread()).toEqual([...FILES].sort());
    expect((await lastPass()).state).toBe('done');
  });
});

describe('an item copied after the read-back began', () => {
  it('is another matter than one copied just before, in the same millisecond, which is read', async () => {
    // The embedded database counts in whole milliseconds, so the two moments are one there.
    vi.spyOn(Date, 'now').mockReturnValue(Date.now());
    await q(`UPDATE item SET first_seen_at = now(), last_synced_at = now() WHERE mapping_id = $1 AND natural_key = 'd.txt'`, [MAPPING]);
    await part('one', 60);
    expect(await unread()).toEqual([]);
  });

  it('is not asked about, and never called missing', async () => {
    copiedLater = ['<arrived-later@example.org>'];
    await readEverythingBack('one', 60);
    const [row] = await q<{ confirmed_answer: string | null }>(`SELECT confirmed_answer FROM item WHERE natural_key = $1`, [
      '<arrived-later@example.org>',
    ]);
    expect(row!.confirmed_answer).toBeNull();
    expect(await unread()).toEqual(['<arrived-later@example.org>']);
    expect(reads).toHaveLength(10);
  });
});

/**
 * A document that changes is copied again under its own row, so the answer on
 * the row was the one about the copy before it (2026-12-24): the list said
 * `verified`, and with nothing else on it *every item was re-read and matched*.
 */
describe('an item copied again after the read-back began', () => {
  const again = MAILS[2]!;
  const theList = () => readConfirmedList(scope(), 'active');
  const notReadBack = { naturalKey: again, state: 'unchecked', claim: 'none', confirmedAt: null };

  it('gets no answer from it when that was while it read: what was read is the copy before', async () => {
    copiedAgainAt = again;
    await readEverythingBack('one', 60);
    expect(reads).toHaveLength(10);
    expect(await unread()).toEqual([again]);
    expect(await theList()).toMatchObject({ verified: 9, total: 10, rows: [notReadBack], lastPass: { state: 'done' } });

    // The next read-back is about the copy there is now.
    await readEverythingBack('two', 60);
    expect(await theList()).toMatchObject({ verified: 10, rows: [] });
  });

  it('keeps no answer when that was afterwards, on the page and in the export', async () => {
    await readEverythingBack('one', 60);
    expect(await theList()).toMatchObject({ verified: 10, rows: [] });

    await copyAgain(again);
    expect(await theList()).toMatchObject({ verified: 9, total: 10, rows: [notReadBack], byState: { unchecked: 1 } });
    let csv = '';
    await streamConfirmedListCsv(scope(), (chunk) => void (csv += chunk));
    const lines = csv.split('\r\n').filter((line) => line.startsWith('email,'));
    expect(lines.filter((line) => line.includes(',verified,'))).toHaveLength(5);
    expect(lines.find((line) => line.includes(again))).toBe(`email,INBOX,${again},,unchecked,none,,`);

    await readEverythingBack('two', 60);
    expect(await theList()).toMatchObject({ verified: 10, rows: [] });
  });
});

describe('where the read-back is, as the list and the button read it', () => {
  const openedAgo = (minutes: number, status: string, stats: object = {}, kind = 'confirm') =>
    q(
      `INSERT INTO run (tenant_id, mapping_id, kind, trigger, status, started_at, created_at, finished_at, stats)
       VALUES ($1, $2, $3, 'manual', $4, now() - ($5::int * interval '1 minute'), now() - ($5::int * interval '1 minute'),
               CASE WHEN $4 = 'running' THEN NULL ELSE now() - ($5::int * interval '1 minute') END, $6::jsonb)`,
      [TENANT, MAPPING, kind, status, minutes, JSON.stringify(stats)],
    );
  const inParts = (more: object = {}) => ({
    itemsProcessed: 4,
    readBack: { id: 'one', since: '2026-12-23T08:00:00.000Z', before: 0, ...more },
  });

  it('goes on between two parts, since its own beginning', async () => {
    await openedAgo(5, 'succeeded', inParts({ continues: true }));
    expect(await lastPass()).toEqual({ state: 'running', startedAt: '2026-12-23T08:00:00.000Z' });
  });

  it('was cut off once a next part has not shown itself for two hours', async () => {
    await openedAgo(119, 'succeeded', inParts({ continues: true }));
    expect((await lastPass()).state).toBe('running');
    await q(`DELETE FROM run WHERE mapping_id = $1`, [MAPPING]);
    await openedAgo(121, 'succeeded', inParts({ continues: true }));
    expect(await lastPass()).toMatchObject({ state: 'stopped', because: 'cut-off', startedAt: '2026-12-23T08:00:00.000Z' });
  });

  it('goes on all the same where whoever runs it says so, who is asked only before it is called cut off', async () => {
    let asked = 0;
    const where = async (goesOn: boolean) =>
      (await latestConfirmationPass({ ...scope(), goesOn: () => Promise.resolve(++asked > 0 && goesOn) })).lastPass;

    for (const [minutes, status, stats] of [
      // Its next part waits behind other organisations' parts, or a hold.
      [121, 'succeeded', inParts({ continues: true })],
      // Its worker died, and the queue has yet to try it again.
      [61, 'running', inParts()],
      [61, 'failed', { ...inParts(), cutOff: '2026-12-23T09:00:00.000Z' }],
    ] as const) {
      await q(`DELETE FROM run WHERE mapping_id = $1`, [MAPPING]);
      await openedAgo(minutes, status, stats);
      expect(await where(true), status).toEqual({ state: 'running', startedAt: '2026-12-23T08:00:00.000Z' });
      expect(await where(false), status).toMatchObject({ state: 'stopped', because: 'cut-off' });
    }
    expect(asked).toBe(6);

    for (const [stats, state] of [
      [inParts({ continues: true }), 'running'],
      [inParts(), 'done'],
    ] as const) {
      await q(`DELETE FROM run WHERE mapping_id = $1`, [MAPPING]);
      await openedAgo(5, 'succeeded', stats);
      expect((await where(true)).state).toBe(state);
    }
    expect(asked).toBe(6);
  });

  it('is over once it read everything or its access ended, and not while a part of it may still come', async () => {
    expect(await readBackThatIsOver(scope())).toBeUndefined();
    for (const [status, stats, over] of [
      ['succeeded', inParts(), 'one'],
      ['cancelled', inParts(), 'one'],
      ['succeeded', inParts({ continues: true }), undefined],
      ['running', inParts(), undefined],
      // The queue tries it again, and that attempt reads what is left.
      ['failed', inParts(), undefined],
      // From before a read-back had parts: no job of it is left.
      ['succeeded', { itemsProcessed: 4 }, undefined],
    ] as const) {
      await q(`DELETE FROM run WHERE mapping_id = $1`, [MAPPING]);
      await openedAgo(5, status, stats);
      expect(await readBackThatIsOver(scope()), `${status} ${JSON.stringify(stats)}`).toBe(over);
    }
  });

  it('joins a part that is running, and not one older than its job can be', async () => {
    await openedAgo(59, 'running', inParts());
    expect(await runningConfirmation(scope())).toMatchObject({ runId: expect.any(String) });
    expect((await lastPass()).state).toBe('running');

    await q(`DELETE FROM run WHERE mapping_id = $1`, [MAPPING]);
    await openedAgo(61, 'running', inParts());
    // The list says so before anybody presses, and the press closes the row.
    expect(await lastPass()).toMatchObject({ state: 'stopped', because: 'cut-off' });
    expect(await runningConfirmation(scope())).toBeUndefined();
    expect(await runRows()).toMatchObject([{ status: 'failed', stats: { cutOff: expect.any(String) } }]);
    expect(await lastPass()).toMatchObject({ state: 'stopped', because: 'cut-off' });
  });

  it('never closes a pass that is copying, whatever its age', async () => {
    await openedAgo(61, 'running', {}, 'incremental');
    expect(await runningConfirmation(scope())).toBeUndefined();
    expect(await q(`SELECT status FROM run WHERE mapping_id = $1`, [MAPPING])).toEqual([{ status: 'running' }]);
  });

  it('still says a read-back that failed by itself is a failure', async () => {
    await openedAgo(5, 'failed', { message: 'the ledger refused the write' });
    expect((await lastPass()).state).toBe('failed');
  });
});
