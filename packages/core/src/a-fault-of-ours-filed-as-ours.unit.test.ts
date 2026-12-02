// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A FAULT OF OURS IS FILED AS OURS (workplan 0182 T10; the owner's words of
 * 2026-12-02).
 *
 * A failure's category chooses the line the screens say beside it, and what
 * the backoff does with its migration. It was read off the error's words, and
 * our own database's words are a login's: our database refusing our own role
 * says *password authentication failed*, which reads `auth_expired`, whose
 * remedy sends the reader to reconnect an account that is fine.
 *
 * `categoryOfWhatThrew` files our own database failing as `fault_on_our_side`,
 * told by what threw it as the worker's catch-alls tell it (#2292,
 * `isOurDatabaseFailing`), and never a refusal, whatever is under it. A pass
 * hands it to the status row and the operator's event (the two catches, in
 * `orchestration.ts` and the worker's `run-delta-sync.ts`) and to an item's
 * row (below); the check's own fault is filed so too (T9's
 * `verification.<type>.failed`).
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { runDomainSync } from './domain-sync.ts';
import { MemoryLedger } from './__testing__/memory.ts';
import { categoryOfWhatThrew } from './our-database-fault.ts';
import { failureSideOf, withFailureSide } from './failure-side.ts';
import {
  CredentialRefusalError,
  asMappingId,
  asTenantId,
  classifyFailure,
  fromOurDatabase,
  organisationClosedRefusal,
  resetLogLevel,
  setLogLevel,
  withFailureCategory,
  type LedgerRecord,
  type UpsertResult,
} from '@openmig/shared';

// UUID family 0182ba00-…, unused elsewhere in the repo.
const TENANT = asTenantId('0182ba00-e29b-41d4-a716-446655440001');
const MAPPING = asMappingId('0182ba00-e29b-41d4-a716-446655440002');

beforeEach(() => setLogLevel('error'));
afterEach(() => resetLogLevel());

/** Our database refusing our own role, as node-postgres and PGlite carry it: a SQLSTATE and a severity. */
const ourRoleRefused = () =>
  Object.assign(new Error('password authentication failed for user "ledger_writer"'), {
    code: '28P01',
    severity: 'FATAL',
  });

/** Postgres cancelling a statement of ours, under Drizzle's error for the failed query. */
const ourQueryTimedOut = () =>
  Object.assign(
    new Error('Failed query: select "id" from "item"\nparams: ', {
      cause: Object.assign(new Error('canceling statement due to statement timeout'), {
        code: '57014',
        severity: 'ERROR',
      }),
    }),
    { query: 'select "id" from "item"', params: [] },
  );

/** A target that refused a token it was given: its grant expired. */
const targetsGrantExpired = () =>
  withFailureSide('target', new Error('POST https://login.example.test/token answered 400: invalid_grant'));

/** The category a failure is filed under, as each filer files it: by what threw it, else by its words. */
const filed = (thrown: unknown) =>
  classifyFailure((thrown as Error).message, failureSideOf(thrown), categoryOfWhatThrew(thrown));

describe('the category of what threw (categoryOfWhatThrew)', () => {
  it.each([
    ['our database refusing our own role (28P01)', ourRoleRefused],
    ['a statement of ours cancelled past its timeout', ourQueryTimedOut],
    ['a connection to our database the tenant scope tagged', () => fromOurDatabase(new Error('connect ECONNREFUSED 192.0.2.10:6432'))],
    ['our database’s error as the cause of a plain error', () => new Error('could not read the ledger', { cause: ourRoleRefused() })],
  ])('%s: fault_on_our_side', (_what, make) => {
    expect(categoryOfWhatThrew(make())).toBe('fault_on_our_side');
  });

  it.each([
    ['a target’s expired grant', targetsGrantExpired],
    ['a target’s refusal', () => withFailureSide('target', new Error('PUT failed with status 403: Forbidden'))],
    ['a socket nothing tagged as our database', () => Object.assign(new Error('connect ECONNREFUSED 203.0.113.9:443'), { code: 'ECONNREFUSED' })],
    ['an error in our code, which is not our database', () => new TypeError("Cannot read properties of undefined (reading 'id')")],
    ['a refusal that states its side, our database’s error under it', () => withFailureSide('target', new Error('PROPPATCH refused', { cause: ourRoleRefused() }))],
    ['a refusal written for the person, our database’s error under it', () =>
      Object.assign(new CredentialRefusalError(organisationClosedRefusal({ closedAt: null, purgeAfter: null })), { cause: ourRoleRefused() })],
  ])('%s: nothing stated, so its words decide', (_what, make) => {
    expect(categoryOfWhatThrew(make())).toBeUndefined();
  });

  it('keeps the category a throw site stated, whatever is under it', () => {
    const refused = withFailureCategory('policy_refused', new Error('declined by this migration', { cause: ourRoleRefused() }));
    expect(categoryOfWhatThrew(refused)).toBe('policy_refused');
  });
});

describe('our database refusing our role is not auth_expired; a target’s expired grant still is', () => {
  it('our own database: fault_on_our_side, where its words read auth_expired', () => {
    expect(classifyFailure(ourRoleRefused().message)).toBe('auth_expired');
    expect(filed(ourRoleRefused())).toBe('fault_on_our_side');
  });

  it('a target’s expired grant: auth_expired, as before', () => {
    expect(filed(targetsGrantExpired())).toBe('auth_expired');
  });
});

interface Item {
  id: string;
  body: string;
}

const CARD: Item = { id: '0182ba00-1111-4222-8333-444455556666', body: 'BEGIN:VCARD' };

/** A ledger whose write of a copied item fails with `thrown`, as our database does under it. */
class LedgerThatFailsToRecordTheCopy extends MemoryLedger {
  private readonly thrown: unknown;

  constructor(thrown: unknown) {
    super();
    this.thrown = thrown;
  }

  override recordIfAbsent(_record: LedgerRecord): Promise<LedgerRecord> {
    return Promise.reject(this.thrown);
  }
}

/** One pass over one card: the target refuses with `refused`, or takes it and the ledger's write fails. */
function onePass(ledger: MemoryLedger, refused?: unknown) {
  return runDomainSync<unknown, unknown, Item, { path: string }>({
    sourceIsAuthorityOnExistence: true,
    stillTheAuthority: async () => true,
    tenantId: TENANT,
    mappingId: MAPPING,
    domain: 'contact',
    source: {},
    target: {},
    ledger,
    listFolders: async () => [{ path: 'Contacts' }],
    listSince: async () => ({ items: [CARD], nextCursor: { value: '1' } }),
    fetchRaw: async (i) => ({ raw: i.body, sizeBytes: i.body.length }),
    upsert: async (): Promise<UpsertResult> => {
      if (refused !== undefined) throw refused;
      return { targetId: 't', created: true };
    },
    naturalKey: (i) => `hash:${i.id}`,
    contentHash: (raw) => `h:${raw as string}`,
    ensureCollection: async (f) => f.path,
  });
}

const theFailure = async (ledger: MemoryLedger) => {
  const failures = await ledger.listFailures(TENANT, MAPPING);
  expect(failures).toHaveLength(1);
  return failures[0]!;
};

describe('an item a pass could not record because our database failed', () => {
  it('is filed fault_on_our_side, where its words read auth_expired', async () => {
    const ledger = new LedgerThatFailsToRecordTheCopy(ourRoleRefused());
    await onePass(ledger);

    expect((await theFailure(ledger)).category).toBe('fault_on_our_side');
  });

  it('and a target that refused an expired grant is still auth_expired', async () => {
    const ledger = new MemoryLedger();
    await onePass(ledger, new Error('POST https://login.example.test/token answered 400: invalid_grant'));

    expect((await theFailure(ledger)).category).toBe('auth_expired');
  });
});
