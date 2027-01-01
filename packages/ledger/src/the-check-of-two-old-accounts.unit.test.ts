// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * TWO OLD ACCOUNTS WITH THE SAME ITEM, AND THE CHECK OF EACH, against a real database (0092 T41, 2027-01-01).
 *
 * The check and the confirmed list ask the books which copy is whose. `two-old-accounts-at-once.unit.test.ts` in core
 * holds them to it after real passes, on books in memory. Here the real ones answer, through the real migrations on
 * PGlite as `app_user`: where a copy stands, with the folder where its number holds in that one alone, as
 * over IMAP, and which items the new account had before we came to them.
 *
 * UUID family 00920041-e29b-41d4-a716-4466554438XX, unused elsewhere in the repo.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createRealVerificationDeps, readerOverTarget, recordedCopies, runVerification } from '@openmig/core';
import {
  asMappingId,
  asTenantId,
  calendarNaturalKeyHash,
  contactNaturalKeyHash,
  fileNaturalKeyHash,
  naturalKeyHash,
  placeKeyHash,
  taskNaturalKeyHash,
  type DiscoveryDomain,
  type LedgerRecord,
  type TargetEntry,
  type TargetReindexer,
  type VerificationDomain,
} from '@openmig/shared';
import { createLedgerVerificationReader, pgliteDriver, PgLedger, runMigrations, withTenant } from './index.ts';
import type { LedgerDriver } from './index.ts';
import type { PgDatabase } from './db-types.ts';

const P = '00920041-e29b-41d4-a716-4466554438';
const TENANT = asTenantId(`${P}01`);
const FIRST = asMappingId(`${P}31`);
const SECOND = asMappingId(`${P}32`);

let driver: LedgerDriver;
const db = <X>(run: (handle: PgDatabase) => Promise<X>): Promise<X> => withTenant(driver, TENANT, run);
async function sql(text: string, params: unknown[] = []): Promise<void> {
  const conn = await driver.acquire();
  try {
    await conn.query(text, params);
  } finally {
    await conn.release();
  }
}

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await sql('INSERT INTO tenant (id, name) VALUES ($1,$2)', [TENANT, 'two old accounts']);
  for (const [n, mapping] of [FIRST, SECOND].entries()) {
    await sql(`INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1,$2,'source','imap','m','{}'::jsonb,'connected')`, [`${P}1${n}`, TENANT]);
    await sql(`INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1,$2,$3,'user',$4)`, [`${P}2${n}`, TENANT, `${P}1${n}`, `m${n}@example.invalid`]);
    await sql(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status) VALUES ($1,$2,$3,'active')`, [mapping, TENANT, `${P}2${n}`]);
  }
}, 120_000);
afterAll(async () => {
  await driver.end?.();
});
beforeEach(() => sql('DELETE FROM item WHERE tenant_id = $1', [TENANT]));

const DATA_TYPES: Record<DiscoveryDomain, { readonly type: VerificationDomain; readonly keyOf: (id: string) => string }> = {
  email: { type: 'mail', keyOf: naturalKeyHash },
  calendar: { type: 'calendar', keyOf: calendarNaturalKeyHash },
  contact: { type: 'contacts', keyOf: contactNaturalKeyHash },
  task: { type: 'tasks', keyOf: taskNaturalKeyHash },
  file: { type: 'files', keyOf: fileNaturalKeyHash },
};

/** What the new account holds: each copy with its number, its folder and the bytes, which are a word here. */
interface Copy {
  readonly of: string;
  readonly id: string;
  readonly folder: string;
  readonly bytes: string;
}
const targetWith = (copies: ReadonlyArray<Copy>): TargetReindexer => ({
  async *listEntries() {
    for (const { of, id, folder } of copies) yield { naturalKey: of, targetId: id, mailboxId: folder } as TargetEntry;
  },
  contentHashFor: async ({ targetId, mailboxId }) => copies.find(({ id, folder }) => id === targetId && folder === mailboxId)?.bytes,
});

/** A row of the books: what this migration wrote, or found there. */
const row = (mappingId: typeof FIRST, domain: DiscoveryDomain, copy: Copy, status: LedgerRecord['status'], targetCollection?: string, inAFurtherFolder?: string) =>
  db((handle) =>
    new PgLedger(handle).recordIfAbsent({
      tenantId: TENANT,
      mappingId,
      itemType: domain,
      naturalKeyHash: inAFurtherFolder ?? DATA_TYPES[domain].keyOf(copy.of),
      ...(inAFurtherFolder !== undefined ? { placeOf: DATA_TYPES[domain].keyOf(copy.of) } : {}),
      collection: copy.folder,
      contentHash: copy.bytes,
      targetId: copy.id,
      ...(targetCollection !== undefined ? { targetCollection } : {}),
      createdAt: '2027-01-01T00:00:00Z',
      status,
    }),
  );

const check = (mappingId: typeof FIRST, domain: DiscoveryDomain, target: TargetReindexer) =>
  db(async (handle) => {
    const { type } = DATA_TYPES[domain];
    const verified = { verifyMail: false, verifyCalendar: false, verifyContacts: false, verifyFiles: false, verifyTasks: false };
    const report = await runVerification(
      createRealVerificationDeps({
        tenantId: TENANT,
        mappingId,
        config: {
          checksumSamplePercentage: 100,
          minSampleSize: 1,
          maxSampleSize: 100,
          requiredMatchPercentage: 0.99,
          maxDiscrepancyPercentage: 0.01,
          ...verified,
          [`verify${type[0]!.toUpperCase()}${type.slice(1)}`]: true,
        },
        verificationReader: createLedgerVerificationReader({ db: handle }),
        targetReindexers: { [type]: target },
      }),
    );
    return { ...report[type], canProceedToCutover: report.canProceedToCutover };
  });

describe('a letter that two old accounts have both, and the new account has a copy of each', () => {
  // Over IMAP a number holds in one folder alone: both copies have number 5 here.
  const SENT = { of: '<plans@mail.org>', id: '5', folder: 'Sent', bytes: 'as it was sent' };
  const CAME = { of: '<plans@mail.org>', id: '5', folder: 'INBOX', bytes: 'as it came, with the lines of its way' };

  it.each([
    ['the other one is listed last', [SENT, CAME]],
    ['the other one is listed first', [CAME, SENT]],
  ])('is held to its own by the check and by the confirmed list: %s', async (_how, copies) => {
    await row(FIRST, 'email', SENT, 'copied', 'Sent');
    await row(SECOND, 'email', CAME, 'copied', 'INBOX');
    const target = targetWith(copies);
    for (const [mapping, own] of [
      [FIRST, SENT],
      [SECOND, CAME],
    ] as const) {
      expect(await check(mapping, 'email', target)).toMatchObject({ targetCount: 1, extraOnTarget: 1, checksumMatches: 1, checksumMismatches: 0, canProceedToCutover: true });
      await db(async (handle) => {
        const recorded = await recordedCopies(createLedgerVerificationReader({ db: handle }), TENANT, mapping, 'email');
        const reader = await readerOverTarget({ reindexer: target, recorded });
        expect(await reader.hashOnTarget!({ naturalKeyHash: naturalKeyHash(own.of), contentHash: own.bytes } as never)).toBe(own.bytes);
      });
    }
  });

  it('is beside both copies of the one that has it in two folders', async () => {
    const mine = [
      { ...CAME, id: '1' },
      { ...SENT, id: '2', bytes: 'the same, in Sent' },
    ] as const;
    await row(FIRST, 'email', mine[0], 'copied', 'INBOX');
    await row(FIRST, 'email', mine[1], 'copied', 'Sent', placeKeyHash(naturalKeyHash(SENT.of), 'Sent'));
    const theirs = { ...SENT, id: '3', folder: 'Archive', bytes: 'the other account’s' };
    for (const copies of [[...mine, theirs], [theirs, ...mine]]) {
      expect(await check(FIRST, 'email', targetWith(copies))).toMatchObject({ sourceCount: 2, targetCount: 2, extraOnTarget: 1, checksumMatches: 2, checksumMismatches: 0 });
    }
  });

  it('is found under another number where its own is not there, and one that is not there at all is missing', async () => {
    await row(FIRST, 'email', SENT, 'copied', 'Sent');
    expect(await check(FIRST, 'email', targetWith([{ ...SENT, id: '9' }]))).toMatchObject({ targetCount: 1, missingOnTarget: 0, checksumMatches: 1 });
    expect(await check(FIRST, 'email', targetWith([]))).toMatchObject({ targetCount: 0, missingOnTarget: 1, canProceedToCutover: false });
  });
});

describe('what the new account had before we came to it, and is not the same there', () => {
  const THERE = { of: 'one-number', id: 'x1', folder: 'here', bytes: 'the first account’s' };
  const OURS = { ...THERE, bytes: 'the second account’s' };

  it.each(['email', 'calendar', 'contact', 'task'] as const)('is said, and is no fault of a copy: %s', async (domain) => {
    await row(SECOND, domain, OURS, 'adopted');
    const said = await check(SECOND, domain, targetWith([THERE]));
    expect(said).toMatchObject({ checksumMismatches: 0, checksumUnavailable: 1, thereAlready: 1, canProceedToCutover: true });
    expect(said.issues.map(({ id }) => id)).toEqual([`THERE_ALREADY_${DATA_TYPES[domain].type}`]);
  });

  it('is a fault where it is a file, since under its name can stand another one', async () => {
    await row(SECOND, 'file', OURS, 'adopted');
    const said = await check(SECOND, 'file', targetWith([THERE]));
    expect(said).toMatchObject({ checksumMismatches: 1, canProceedToCutover: false });
    expect(said.thereAlready).toBeUndefined();
  });

  it('is a fault where we wrote it, and no word is said where it is the same', async () => {
    await row(FIRST, 'email', OURS, 'copied');
    expect(await check(FIRST, 'email', targetWith([THERE]))).toMatchObject({ checksumMismatches: 1, canProceedToCutover: false });
    await row(SECOND, 'email', THERE, 'adopted');
    const same = await check(SECOND, 'email', targetWith([THERE]));
    expect(same).toMatchObject({ status: 'PASS', checksumMatches: 1, issues: [] });
  });
});
