// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * TWO OLD ACCOUNTS WITH THE SAME ITEM, AND THE CHECK OF EACH, against a real database (0092 T41, 2027-01-01).
 *
 * The check and the confirmed list ask the books which copy is whose. `two-old-accounts-at-once.unit.test.ts` in core
 * holds them to it after real passes, on books in memory. Here the real ones answer, through the real migrations on
 * PGlite as `app_user` (`copiesOfTwoAccounts`): which items another old account into the same new one has as well,
 * where the copy of each stands, with the folder where its number holds in that one alone, as over IMAP, and whether the
 * other one wrote it.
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
  letterKeyHash,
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
import type { LedgerDriver, OthersInto } from './index.ts';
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
  // Two old accounts, a new one, and another new one.
  const accounts = [['10', 'source', 'imap', 'anna@old.example'], ['11', 'source', 'imap', 'a.bakker@work.example'], ['12', 'target', 'jmap', 'anna@new.example'], ['13', 'target', 'jmap', 'bram@new.example']] as const;
  for (const [id, role, kind, address] of accounts) {
    await sql(`INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1,$2,$3,$4,'m','{}'::jsonb,'connected')`, [P + id, TENANT, role, kind]);
    await sql(`INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1,$2,$3,'user',$4)`, [P + id, TENANT, P + id, address]);
  }
  for (const [mapping, from] of [[FIRST, '10'], [SECOND, '11']] as const) {
    await sql(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, status) VALUES ($1,$2,$3,$4,'active')`, [mapping, TENANT, P + from, `${P}12`]);
  }
}, 120_000);
afterAll(async () => {
  await driver.end?.();
});
const intoAnotherAccount = (mapping: string): Promise<void> => sql('UPDATE mailbox_mapping SET target_mailbox_id = $2 WHERE id = $1', [mapping, `${P}13`]);
beforeEach(async () => {
  await sql('DELETE FROM item WHERE tenant_id = $1', [TENANT]);
  await sql('UPDATE mailbox_mapping SET target_mailbox_id = $2 WHERE tenant_id = $1', [TENANT, `${P}12`]);
});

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
    await row(SECOND, 'email', theirs, 'copied', 'Archive');
    for (const copies of [[...mine, theirs], [theirs, ...mine]]) {
      expect(await check(FIRST, 'email', targetWith(copies))).toMatchObject({ sourceCount: 2, targetCount: 2, extraOnTarget: 1, checksumMatches: 2, checksumMismatches: 0 });
    }
  });

  it('is found under another number where its own is not there, and one that is not there at all is missing', async () => {
    await row(FIRST, 'email', SENT, 'copied', 'Sent');
    await row(SECOND, 'email', CAME, 'copied', 'INBOX');
    expect(await check(FIRST, 'email', targetWith([{ ...SENT, id: '9' }]))).toMatchObject({ targetCount: 1, missingOnTarget: 0, checksumMatches: 1 });
    expect(await check(FIRST, 'email', targetWith([]))).toMatchObject({ targetCount: 0, missingOnTarget: 1, canProceedToCutover: false });
  });
});

describe('a copy that is not the same as what this old account has', () => {
  const THERE = { of: 'one-number', id: 'x1', folder: 'here', bytes: 'the first account’s' };
  const OURS = { ...THERE, bytes: 'the second account’s' };

  it.each(['copied', 'updated'] as const)('is no fault where it is a mail that the other old account brought, and that is said (%s)', async (status) => {
    await row(FIRST, 'email', THERE, status);
    await row(SECOND, 'email', OURS, 'adopted');
    const said = await check(SECOND, 'email', targetWith([THERE]));
    expect(said).toMatchObject({ checksumMismatches: 0, checksumUnavailable: 1, cameAlong: 1, canProceedToCutover: true });
    expect(said.issues.map(({ id }) => id)).toEqual(['CAME_ALONG_mail']);
    // And to the one that wrote it, it is its own.
    expect(await check(FIRST, 'email', targetWith([THERE]))).toMatchObject({ status: 'PASS', checksumMatches: 1 });
  });

  it('is no fault either where this old account has the mail in two folders, and the other one brought one of the two', async () => {
    const [theirs, mine] = [{ ...THERE, id: 'x2', folder: 'Sent' }, { ...OURS, id: 'x1', folder: 'Inbox' }];
    await row(FIRST, 'email', theirs, 'copied', 'Sent');
    await row(SECOND, 'email', mine, 'copied', 'Inbox');
    await row(SECOND, 'email', { ...theirs, bytes: OURS.bytes }, 'adopted', 'Sent', placeKeyHash(naturalKeyHash(THERE.of), 'Sent'));
    expect(await check(SECOND, 'email', targetWith([mine, theirs]))).toMatchObject({ checksumMismatches: 0, checksumMatches: 1, cameAlong: 1, canProceedToCutover: true });
  });

  it('is a fault of both where it is not what the other one wrote: then it is spoiled', async () => {
    await row(FIRST, 'email', THERE, 'copied');
    await row(SECOND, 'email', OURS, 'adopted');
    for (const mapping of [FIRST, SECOND]) expect(await check(mapping, 'email', targetWith([{ ...THERE, bytes: 'a part of it' }]))).toMatchObject({ checksumMismatches: 1, canProceedToCutover: false });
  });

  it.each([
    ['nobody else of theirs has it: a migration that was made anew finds its own', async () => undefined],
    ['the other one found it there as well', async () => row(FIRST, 'email', THERE, 'adopted')],
    ['the other one wrote another copy of it', async () => row(FIRST, 'email', { ...THERE, id: 'x2' }, 'copied')],
    ['the other one wrote it in another folder, under the same number', async () => row(FIRST, 'email', THERE, 'copied', 'elsewhere')],
    [
      'the other one goes to another new account, where the same number is another mail',
      async () => {
        await row(FIRST, 'email', THERE, 'copied');
        await intoAnotherAccount(FIRST);
      },
    ],
  ])('is a fault where %s', async (_why, given) => {
    await given();
    await row(SECOND, 'email', OURS, 'adopted');
    const said = await check(SECOND, 'email', targetWith([THERE]));
    expect(said).toMatchObject({ checksumMismatches: 1, canProceedToCutover: false });
    expect(said.cameAlong).toBeUndefined();
  });

  it.each(['calendar', 'contact', 'task', 'file'] as const)('is a fault where it is another version of a thing, which nobody writes over: %s', async (domain) => {
    await row(FIRST, domain, THERE, 'copied');
    await row(SECOND, domain, OURS, 'adopted');
    expect(await check(SECOND, domain, targetWith([THERE]))).toMatchObject({ checksumMismatches: 1, canProceedToCutover: false });
  });

  it('is a fault where we wrote it, and no word is said where it is the same', async () => {
    await row(SECOND, 'email', OURS, 'copied');
    await row(FIRST, 'email', THERE, 'adopted');
    expect(await check(SECOND, 'email', targetWith([THERE]))).toMatchObject({ checksumMismatches: 1, canProceedToCutover: false });
    expect(await check(FIRST, 'email', targetWith([THERE]))).toMatchObject({ status: 'PASS', checksumMatches: 1, issues: [] });
  });

  it('is a fault of each of the two whose books say that they wrote it', async () => {
    await row(FIRST, 'email', THERE, 'copied');
    await row(SECOND, 'email', OURS, 'copied');
    expect(await check(SECOND, 'email', targetWith([THERE]))).toMatchObject({ checksumMismatches: 1, canProceedToCutover: false });
  });
});

describe('a scan that came to both old accounts, from a scanner that gives each of its scans one Message-ID (0092 T17)', () => {
  const SCAN = '<scan@printer.example>';
  const email = (mappingId: typeof FIRST, sentAt: number, more: Partial<LedgerRecord>) =>
    db((handle) =>
      new PgLedger(handle).recordIfAbsent({
        tenantId: TENANT, mappingId, itemType: 'email', naturalKeyHash: naturalKeyHash(SCAN), naturalKey: 'scan@printer.example', collection: 'INBOX', targetCollection: 'INBOX',
        contentHash: `scan of ${sentAt}, as it came to ${mappingId === FIRST ? 'the first' : 'the second'}`, targetId: `${sentAt}`, createdAt: '2027-01-01T00:00:00Z', status: 'copied', sentAt, ...more,
      }),
    );
  const copies = [100, 200].map((sentAt) => ({ naturalKey: SCAN, targetId: `${sentAt}`, mailboxId: 'INBOX', sentAt }) as TargetEntry);
  const target: TargetReindexer = {
    async *listEntries() {
      yield* copies;
    },
    contentHashFor: async ({ targetId }) => `scan of ${targetId}, as it came to the first`,
  };

  it('is the same copy in the books of both, though it is the first of them in the one and the second in the other', async () => {
    await email(FIRST, 100, {});
    await email(FIRST, 200, { naturalKeyHash: letterKeyHash(SCAN, 200) });
    // The second old account never had the first scan. It found the other one there.
    await email(SECOND, 200, { status: 'adopted' });
    expect(await check(FIRST, 'email', target)).toMatchObject({ missingOnTarget: 0, checksumMismatches: 0, canProceedToCutover: true });
    expect(await check(SECOND, 'email', target)).toMatchObject({ missingOnTarget: 0, checksumMismatches: 0, canProceedToCutover: true });
    const asked = await db((handle) => createLedgerVerificationReader({ db: handle }).copiesOfTwoAccounts(TENANT, SECOND, 'email'));
    expect(asked).toEqual([{ naturalKeyHash: naturalKeyHash(SCAN), targetId: '200', targetCollection: 'INBOX', theirs: 'scan of 200, as it came to the first' }]);
  });
});

describe('one old account, with a mail in two folders of it, and one more copy in the new account', () => {
  const copies = [
    { of: 'to-myself', id: 'x1', folder: 'Inbox', bytes: 'one' },
    { of: 'to-myself', id: 'x2', folder: 'Sent', bytes: 'one' },
    { of: 'to-myself', id: 'x3', folder: 'Archive', bytes: 'one' },
  ] as const;
  const inBoth = async () => {
    await row(FIRST, 'email', copies[0], 'copied', 'Inbox');
    await row(FIRST, 'email', copies[1], 'copied', 'Sent', placeKeyHash(naturalKeyHash('to-myself'), 'Sent'));
  };

  it('has nothing in the new account that the old one has not: its owner made that copy', async () => {
    await inBoth();
    expect(await check(FIRST, 'email', targetWith(copies))).toMatchObject({ status: 'PASS', checksumMatches: 2, extraOnTarget: 0, issues: [] });
  });

  it('has one beside its own where another old account brought it', async () => {
    await inBoth();
    await row(SECOND, 'email', copies[2], 'copied', 'Archive');
    expect(await check(FIRST, 'email', targetWith(copies))).toMatchObject({ checksumMatches: 2, checksumMismatches: 0, extraOnTarget: 1 });
  });
});

describe('a file, which goes by its path', () => {
  it('is no question to the books: there is one of it', async () => {
    const file = { of: 'Documents/report.pdf', id: 'Documents/report.pdf', folder: 'Documents', bytes: 'a' };
    await row(FIRST, 'file', file, 'copied');
    await row(SECOND, 'file', file, 'adopted');
    expect(await db((handle) => createLedgerVerificationReader({ db: handle }).copiesOfTwoAccounts(TENANT, SECOND, 'file'))).toEqual([]);
  });
});

describe('an appliance, whose accounts are in the operator’s files', () => {
  it('says itself which migrations go together', async () => {
    await row(FIRST, 'email', { of: 'm', id: '1', folder: 'INBOX', bytes: 'a' }, 'copied', 'INBOX');
    await row(SECOND, 'email', { of: 'm', id: '1', folder: 'INBOX', bytes: 'b' }, 'adopted', 'INBOX');
    await intoAnotherAccount(FIRST);
    const asked = (othersInto?: OthersInto) => db((handle) => createLedgerVerificationReader({ db: handle, othersInto }).copiesOfTwoAccounts(TENANT, SECOND, 'email'));
    expect(await asked()).toEqual([]);
    expect(await asked((id) => ({ mine: { id }, others: [{ id: FIRST }] }))).toEqual([
      { naturalKeyHash: naturalKeyHash('m'), targetId: '1', targetCollection: 'INBOX', theirs: 'a' },
    ]);
  });
});
