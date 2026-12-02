// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A DATA TYPE THAT FAILED ON OUR SIDE (workplan 0182 T9, the owner's D5 (a);
 * found in the review of T6, #2292).
 *
 * `runVerification` measures each data type on its own, and a data type whose
 * measurement throws is NOT_VERIFIABLE with the error quoted, as a target that
 * could not be read (0156 T2): *"…the target could not be read for this
 * domain: <error>"*. Most of what that measurement reads is not the target's.
 * The ledger's reads are ours: the count of what was recorded, what was left
 * behind, the samples, the hashes each listing is matched against, the sizes,
 * the address table, the window the old account's own count covers, and the
 * organisation's own row, asked before each read of a target. A statement of
 * ours that ran past its timeout was quoted as the target's answer:
 * `Failed query: select …`, the query and its parameters, on a report a person
 * reads, which told them the new system did not answer and to look at its
 * account.
 *
 * Our own database failing is now said in the sentence every fault on our side
 * is said in (`faultOnOurSide`), with a reference: the error goes to the log
 * under it, and the operator's log page records the fault under it, filed as a
 * fault of ours (`fault_on_our_side`, T10). Told as the
 * worker's catch-alls tell it (T6), by what threw it and never by its words. A
 * target that refuses, and an old account whose own count could not be read,
 * are said as before, word for word.
 */

import { inspect } from 'node:util';
import { describe, it, expect, afterEach, vi } from 'vitest';
import {
  asMappingId,
  asTenantId,
  fileNaturalKeyHash,
  fromOurDatabase,
  naturalKeyHash,
  setAppEventSink,
  withFailureCategory,
  type AppEvent,
  type LedgerVerificationReader,
  type TargetEntry,
  type TargetReindexer,
} from '@openmig/shared';
import { withFailureSide } from './failure-side.ts';
import { runVerification } from './verification.ts';
import { createRealVerificationDeps } from './verification-implementations.ts';

// UUID family 0182b900-…, unused elsewhere in the repo.
const TENANT = asTenantId('0182b900-e29b-41d4-a716-446655440001' as never);
const MAPPING = asMappingId('0182b900-e29b-41d4-a716-446655440002' as never);

const MAIL_IDS = ['m1@example.com', 'm2@example.com'];
const FILES = ['Documents/report.pdf', 'photo.jpg', 'notes.txt'];

/** The sentence every fault on our side is said in, for the mail. */
const OUR_SENTENCE =
  /^Something went wrong checking the mail — this is a fault on our side, not something your input caused\. Reference ([0-9a-f]{8}): mention it when you contact us\.$/;

/** What our database's errors below say: none of it is the person's to read. */
const OUR_WORDS =
  /Failed query|params:|natural_key_hash|statement timeout|password authentication|ledger_writer|Connection terminated|could not read the ledger/;

/** What the mail's advice says when the fault was ours: the reference with it, read where the issue is not. */
const OUR_ADVICE = (reference: string) =>
  `Cannot verify mail: something went wrong on our side, not at either account (reference ${reference}). ` +
  'Verify again.';

/** Postgres cancelling a statement of ours that ran past its timeout: a SQLSTATE and a severity. */
const timedOut = () =>
  Object.assign(new Error('canceling statement due to statement timeout'), { code: '57014', severity: 'ERROR' });

/** Drizzle's error for a query of ours that failed (`DrizzleQueryError`): the query, its parameters, the cause. */
const failedQuery = (cause: unknown) =>
  Object.assign(
    new Error(
      'Failed query: select "natural_key_hash" from "item" where "item"."mapping_id" = $1\n' +
        `params: ${MAPPING}`,
      { cause },
    ),
    { query: 'select "natural_key_hash" from "item" where "item"."mapping_id" = $1', params: [MAPPING] },
  );

/** Our database refusing our own role: a SQLSTATE and a severity, no query. */
const refusedRole = () =>
  Object.assign(new Error('password authentication failed for user "ledger_writer"'), {
    code: '28P01',
    severity: 'FATAL',
  });

/** Our database dropping the connection the tenant scope took, as the scope tags it (T6). */
const dropped = () => fromOurDatabase(new Error('Connection terminated unexpectedly'));

/** The reads of ours a measurement makes, and the call of each that fails. */
type Read =
  | 'countItems'
  | 'countLeftBehind'
  | 'getSamples'
  | 'getAllNaturalKeyHashes'
  | 'totalSizeBytes'
  | 'addressChangesOf'
  | 'sourceCountWindow'
  | 'organisationIsOpen';

interface Failing {
  readonly read: Read;
  /** Which of the mail's calls fails: the first count is asked before the measurement, so the count's is the second. */
  readonly onCall: number;
  readonly error: unknown;
}

/** The ledger: two mails and three files recorded as copied, or no mail at all. */
function ledger(failing: Failing | undefined, mailRecorded: readonly string[]): LedgerVerificationReader {
  const hashes: Record<string, string[]> = {
    email: mailRecorded.map((id) => naturalKeyHash(id)),
    calendar: [],
    contact: [],
    file: FILES.map((path) => fileNaturalKeyHash(path)),
    task: [],
  };
  const calls = new Map<Read, number>();
  /** The mail's reads count, and fail where the case says. */
  const read = async <T>(name: Read, domain: string, answer: () => T): Promise<T> => {
    if (domain === 'email' && failing?.read === name) {
      const call = (calls.get(name) ?? 0) + 1;
      calls.set(name, call);
      if (call === failing.onCall) throw failing.error;
    }
    return answer();
  };
  return {
    countItems: (_t: unknown, _m: unknown, domain: string) => read('countItems', domain, () => hashes[domain]!.length),
    countLeftBehind: (_t: unknown, _m: unknown, domain: string) => read('countLeftBehind', domain, () => 0),
    totalSizeBytes: (_t: unknown, _m: unknown, domain: string) => read('totalSizeBytes', domain, () => 100),
    getSamples: (_t: unknown, _m: unknown, domain: string) => read('getSamples', domain, () => []),
    getAllNaturalKeyHashes: (_t: unknown, _m: unknown, domain: string) =>
      read('getAllNaturalKeyHashes', domain, () => hashes[domain]!),
    addressChangesOf: (_t: unknown, _m: unknown, domain: string) =>
      read('addressChangesOf', domain, () => ({ digest: null, changed: 0, olderKeys: [] })),
    sourceCountWindow: (_t: unknown, _m: unknown, domain: string) =>
      read('sourceCountWindow', domain, () => ({
        lastCompletedPassStartedAt: '2026-11-30T10:00:00.000Z',
        pastTheSwitch: false,
      })),
  } as unknown as LedgerVerificationReader;
}

const listing = (keys: readonly string[]): TargetReindexer =>
  ({
    async *listEntries(): AsyncIterable<TargetEntry> {
      for (const [i, naturalKey] of keys.entries()) yield { naturalKey, targetId: `t${i}`, mailboxId: 'INBOX' };
    },
  }) as unknown as TargetReindexer;

/** A mail target whose listing throws `thrown`, as a reader of the target's does. */
const refusing = (thrown: unknown): TargetReindexer =>
  ({
    // eslint-disable-next-line require-yield -- a listing that fails before its first entry
    async *listEntries(): AsyncIterable<TargetEntry> {
      throw thrown;
    },
  }) as unknown as TargetReindexer;

function deps(
  options: {
    readonly failing?: Failing;
    readonly mail?: TargetReindexer;
    readonly mailRecorded?: readonly string[];
    /** The old account's own count of its mail (Gmail's All Mail). */
    readonly heldAtSource?: () => Promise<number>;
  } = {},
) {
  const { failing, mail = listing(MAIL_IDS), mailRecorded = MAIL_IDS } = options;
  let asked = 0;
  return createRealVerificationDeps({
    tenantId: TENANT,
    mappingId: MAPPING,
    config: {
      checksumSamplePercentage: 5,
      minSampleSize: 10,
      maxSampleSize: 1000,
      requiredMatchPercentage: 0.99,
      maxDiscrepancyPercentage: 0.01,
      verifyMail: true,
      verifyCalendar: false,
      verifyContacts: false,
      verifyFiles: true,
      verifyTasks: false,
    },
    verificationReader: ledger(failing, mailRecorded),
    targetReindexers: { mail, files: listing(FILES) },
    // The old account's own count, so the window it covers and what was left
    // behind are read as well.
    sourceSideCounts: { mail: options.heldAtSource ?? (async () => MAIL_IDS.length) },
    // The organisation's own row, asked before each read of a target; the mail
    // is measured first, so its first question is the first.
    organisationIsOpen: async () => {
      asked += 1;
      if (failing?.read === 'organisationIsOpen' && asked === failing.onCall) throw failing.error;
      return true;
    },
  });
}

/** The events recorded and the lines written while the check runs. */
function watch() {
  const events: AppEvent[] = [];
  setAppEventSink({ record: async (event) => void events.push(event) });
  const lines: string[] = [];
  // As the console prints them: an error with its causes.
  const keep = (...args: unknown[]) =>
    void lines.push(args.map((a) => (typeof a === 'string' ? a : inspect(a, { depth: 8 }))).join(' '));
  vi.spyOn(console, 'error').mockImplementation(keep);
  vi.spyOn(console, 'warn').mockImplementation(keep);
  vi.spyOn(console, 'log').mockImplementation(() => {});
  return { events, lines };
}

afterEach(() => {
  setAppEventSink(undefined);
  vi.restoreAllMocks();
});

/** What the check says of the mail when our database failed under it, and the reference it says it under. */
function saidOfOurs(result: Awaited<ReturnType<typeof runVerification>>, recorded: number): string {
  expect(result.mail.status).toBe('NOT_VERIFIABLE');
  expect(result.mail.sourceCount).toBe(recorded);
  expect(result.mail.issues).toHaveLength(1);
  const [issue] = result.mail.issues;
  expect(issue!.id).toBe('FAULT_ON_OUR_SIDE_mail');
  expect(issue!.severity).toBe('ERROR');
  expect(issue!.message).not.toMatch(OUR_WORDS);
  const said = OUR_SENTENCE.exec(issue!.message);
  expect(said, issue!.message).not.toBeNull();
  const reference = said![1]!;
  // The cutover is held, as for any data type that could not be checked.
  expect(result.canProceedToCutover).toBe(false);
  // The advice is ours too, under the same reference: never the target's,
  // never a reader that does not exist.
  const advice = result.recommendations.filter((r) => r.startsWith('Cannot verify mail'));
  expect(advice).toEqual([OUR_ADVICE(reference)]);
  return reference;
}

/** The error, in the log under the reference, and the fault on the operator's log page under it. */
function foundUnder(reference: string, seen: ReturnType<typeof watch>, words: RegExp): void {
  const logged = seen.lines.filter((line) => line.includes(`[ref ${reference}]`));
  expect(logged).toHaveLength(1);
  expect(logged[0]).toMatch(words);
  // Filed as a fault of ours (workplan 0182 T10), never by the error's words.
  expect(seen.events).toEqual([
    {
      level: 'error',
      event: 'verification.mail.failed',
      reference,
      tenantId: TENANT,
      mappingId: MAPPING,
      category: 'fault_on_our_side',
    },
  ]);
}

const READS: Array<readonly [string, Read, number]> = [
  ['the count of what was recorded, asked again as the mail is measured', 'countItems', 2],
  ['what was left behind', 'countLeftBehind', 1],
  ['the samples', 'getSamples', 1],
  ['the hashes a listing of the target is matched against', 'getAllNaturalKeyHashes', 1],
  ['the size of what was copied', 'totalSizeBytes', 1],
  ['the address table', 'addressChangesOf', 1],
  ['the window the old account’s own count covers', 'sourceCountWindow', 1],
  ['the organisation’s own row, asked before a read of the target', 'organisationIsOpen', 1],
];

describe('our own database timing out on a read of ours, as the mail is measured', () => {
  it.each(READS)('%s: our sentence with a reference, not the error', async (_what, read, onCall) => {
    const seen = watch();
    const result = await runVerification(deps({ failing: { read, onCall, error: failedQuery(timedOut()) } }));

    const reference = saidOfOurs(result, MAIL_IDS.length);
    foundUnder(reference, seen, /statement timeout/);
    // One data type, not the whole run: the files are still checked.
    expect(result.files.status).toBe('PASS');
    expect(result.files.targetCount).toBe(FILES.length);
  });
});

describe('every way our own database fails, told by what threw it', () => {
  const SHAPES: Array<readonly [string, () => unknown, RegExp]> = [
    ['a statement of ours cancelled past its timeout, under Drizzle’s failed query', () => failedQuery(timedOut()), /statement timeout/],
    ['Drizzle’s failed query over a dropped connection, with no database error under it', () => failedQuery(new Error('Connection terminated unexpectedly')), /Connection terminated/],
    ['our database refusing our own role', refusedRole, /password authentication failed/],
    ['a database error as the cause of a plain error', () => new Error('could not read the ledger', { cause: refusedRole() }), /password authentication failed/],
    ['the tenant scope’s connection dropped, as the scope tags it', dropped, /Connection terminated/],
  ];

  it.each(SHAPES)('%s', async (_what, make, words) => {
    const seen = watch();
    const result = await runVerification(
      deps({ failing: { read: 'getAllNaturalKeyHashes', onCall: 1, error: make() } }),
    );

    foundUnder(saidOfOurs(result, MAIL_IDS.length), seen, words);
  });

  it('with nothing recorded, the window read failing is ours, not the old account’s own count', async () => {
    const seen = watch();
    const result = await runVerification(
      deps({ mailRecorded: [], failing: { read: 'sourceCountWindow', onCall: 1, error: failedQuery(timedOut()) } }),
    );

    foundUnder(saidOfOurs(result, 0), seen, /statement timeout/);
  });
});

describe('what is not our database is said as before, word for word', () => {
  const UNREAD = (answer: string) =>
    `2 mail item(s) were copied, but the target could not be read for this domain: ${answer}. Cutover is ` +
    'blocked: their completeness is unknown.';
  const TARGETS_ADVICE =
    'Cannot verify mail: the new system did not answer for it (the issue quotes its answer). Put that right and ' +
    'verify again.';

  const REFUSALS: Array<readonly [string, () => unknown, string]> = [
    ['a target that refuses', () => new Error('PROPFIND on / failed with status 401: Unauthorized'), 'PROPFIND on / failed with status 401: Unauthorized'],
    [
      'a target’s socket that did not answer, which nothing tagged as ours',
      () => Object.assign(new Error('connect ECONNREFUSED 203.0.113.9:443'), { code: 'ECONNREFUSED' }),
      'connect ECONNREFUSED 203.0.113.9:443',
    ],
    [
      'a target’s refusal that states its side, whatever is under it',
      () => withFailureSide('target', new Error('REPORT refused', { cause: refusedRole() })),
      'REPORT refused',
    ],
    [
      'a refusal that states its category, whatever is under it',
      () => withFailureCategory('internal_address', new Error('not connected', { cause: timedOut() })),
      'not connected',
    ],
  ];

  it.each(REFUSALS)('%s', async (_what, make, answer) => {
    const seen = watch();
    const result = await runVerification(deps({ mail: refusing(make()) }));

    expect(result.mail.status).toBe('NOT_VERIFIABLE');
    expect(result.mail.issues).toEqual([{ id: 'TARGET_UNREAD_mail', severity: 'ERROR', message: UNREAD(answer) }]);
    expect(result.recommendations.filter((r) => r.startsWith('Cannot verify mail'))).toEqual([TARGETS_ADVICE]);
    // Nothing of ours to find: no reference, no event.
    expect(seen.lines.filter((line) => line.includes('[ref '))).toEqual([]);
    expect(seen.events).toEqual([]);
  });

  it('an old account whose own count could not be read', async () => {
    const seen = watch();
    const result = await runVerification(
      deps({ heldAtSource: () => Promise.reject(new Error('Gmail answered 500: backendError')) }),
    );

    expect(result.mail.status).toBe('NOT_VERIFIABLE');
    expect(result.mail.issues).toEqual([
      {
        id: 'NOT_VERIFIABLE_mail',
        severity: 'ERROR',
        message:
          "2 mail item(s) were copied, but the old account's own count could not be read: Gmail answered 500: " +
          'backendError. Cutover is blocked: what was never copied cannot be counted.',
      },
    ]);
    expect(seen.events).toEqual([]);
  });
});
