// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A finding of the check that quotes what an account answered is said without
 * the quote for an account the person being migrated connected themselves
 * (ADR-0035 decision 5; 2026-12-24). A listing that failed names the folder,
 * the calendar or the address book it was of, and those are theirs.
 *
 * `verificationInOurWords` finds the quote by our own words around it, and
 * those words are `runVerification`'s. So the findings here are not written
 * out: the real check is run once for each way it can quote an account, and
 * its report is what goes in. A sentence that changes in the check without
 * its row in `QUOTES` fails here, with the folder's name in the answer.
 */

import { describe, it, expect } from 'vitest';
import {
  asMappingId,
  asTenantId,
  fileNaturalKeyHash,
  naturalKeyHash,
  PROVIDER_WORDS_WITHHELD,
  type LedgerVerificationReader,
  type TargetEntry,
  type TargetReindexer,
  type VerificationResult,
  type VerificationRunReport,
} from '@openmig/shared';
import { createRealVerificationDeps, runVerification, type VerificationDeps } from '@openmig/core';
import { verificationInOurWords } from './failure-answer.ts';

// UUID family 0035c600-…, unused elsewhere in the repo.
const TENANT = asTenantId('0035c600-e29b-41d4-a716-446655440001' as never);
const MAPPING = asMappingId('0035c600-e29b-41d4-a716-446655440031' as never);

/** What an account answers here: the folder no page may name, in words the other rule leaves as they are. */
const FOLDER = 'Divorce-lawyer-7f3a';
const refuses = (): never => {
  throw new Error(`listing "${FOLDER}" was refused`);
};

/** What a pass recorded as copied, and what the new system lists. */
function deps(
  copied: { readonly email: readonly string[]; readonly file: readonly string[] },
  target: { readonly files: () => AsyncIterable<TargetEntry> },
  source: Pick<VerificationDeps, 'getSourceSideCount' | 'pastTheSwitch'>,
): VerificationDeps {
  const recorded: Record<string, string[]> = {
    email: copied.email.map((id) => naturalKeyHash(id)),
    file: copied.file.map((path) => fileNaturalKeyHash(path)),
  };
  const reader = {
    countItems: async (_t: unknown, _m: unknown, domain: string) => (recorded[domain] ?? []).length,
    totalSizeBytes: async () => 100,
    getAllNaturalKeyHashes: async (_t: unknown, _m: unknown, domain: string) => recorded[domain] ?? [],
    getSamples: async () => [],
  } as unknown as LedgerVerificationReader;
  const mail = {
    async *listEntries(): AsyncIterable<TargetEntry> {
      for (const [i, id] of copied.email.entries()) yield { naturalKey: id, targetId: `t${i}`, mailboxId: 'INBOX' };
    },
  } as unknown as TargetReindexer;
  return {
    ...createRealVerificationDeps({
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
        verifyFiles: copied.file.length > 0,
        verifyTasks: false,
      },
      verificationReader: reader,
      targetReindexers: { mail, files: { listEntries: target.files } as unknown as TargetReindexer },
    }),
    ...source,
  };
}

const lists = async function* (): AsyncIterable<TargetEntry> {};
const mailCount = async (dataType: string): Promise<number | undefined> => (dataType === 'mail' ? refuses() : undefined);

/** Each way the check quotes an account, as the check itself writes it. */
const WAYS: ReadonlyArray<readonly [string, () => VerificationDeps, RegExp]> = [
  [
    'a destination that could not be listed',
    () => deps({ email: ['m1@example.com'], file: ['notes.txt'] }, { files: refuses }, {}),
    /^1 files item\(s\) were copied, but the target could not be read for this domain: .*Cutover is blocked: their completeness is unknown\.$/,
  ],
  [
    'an old account whose own count could not be read',
    () => deps({ email: ['m1@example.com'], file: [] }, { files: lists }, { getSourceSideCount: mailCount }),
    /^1 mail item\(s\) were copied, but the old account's own count could not be read: .*Cutover is blocked: what was never copied cannot be counted\.$/,
  ],
  [
    'the same, with nothing copied',
    () => deps({ email: [], file: [] }, { files: lists }, { getSourceSideCount: mailCount }),
    /^No mail item was copied, and the old account's own count could not be read: .*Cutover is blocked\.$/,
  ],
  [
    'the same, past the switch',
    () =>
      deps(
        { email: ['m1@example.com'], file: [] },
        { files: lists },
        { getSourceSideCount: mailCount, pastTheSwitch: async () => true },
      ),
    /^The old account could not be asked how many mail item\(s\) it holds \(.*\), so this check counts against our own record of what was copied\.$/,
  ],
];

const done = (result: VerificationResult): VerificationRunReport => ({
  state: 'done',
  startedAt: '2026-12-24T06:00:00.000Z',
  finishedAt: '2026-12-24T06:01:00.000Z',
  report: { [MAPPING]: result },
});

const findings = (run: VerificationRunReport): string[] =>
  run.state === 'done'
    ? Object.values(run.report[MAPPING] as unknown as Record<string, { issues?: Array<{ message: string }> }>).flatMap((d) =>
        (d?.issues ?? []).map((i) => i.message),
      )
    : [];

describe('a finding of the check that quotes an account', () => {
  it.each(WAYS)('%s: the quote goes for an account a person connected, and our words stay', async (_name, given, ours) => {
    const run = done(await runVerification(given()));
    // The control: the check did quote it, and an organisation's own account shows it.
    expect(JSON.stringify(run)).toContain(FOLDER);
    expect(JSON.stringify(verificationInOurWords(run))).toContain(FOLDER);

    const said = verificationInOurWords(run, { personGranted: true });
    expect(JSON.stringify(said)).not.toContain(FOLDER);
    const quoted = findings(said).filter((message) => message.includes(PROVIDER_WORDS_WITHHELD.slice(0, -1)));
    expect(quoted).toHaveLength(1);
    expect(quoted[0]).toMatch(ours);
  });

  it('is found by the last of our words after it, whatever the account says', async () => {
    const run = done(
      await runVerification(
        deps(
          { email: ['m1@example.com'], file: ['notes.txt'] },
          {
            files: () => {
              throw new Error(`refused. Cutover is blocked: "${FOLDER}"`);
            },
          },
          {},
        ),
      ),
    );
    expect(JSON.stringify(run)).toContain(FOLDER);
    expect(JSON.stringify(verificationInOurWords(run, { personGranted: true }))).not.toContain(FOLDER);
  });

  it('leaves every other finding as it was', async () => {
    // A file that is not on the new system: counted, and nothing quoted.
    const run = done(await runVerification(deps({ email: ['m1@example.com'], file: ['notes.txt'] }, { files: lists }, {})));
    expect(findings(run).some((message) => message.includes('missing on target'))).toBe(true);
    expect(verificationInOurWords(run, { personGranted: true })).toEqual(run);
  });

  it('keeps the text of a check that did not complete: it stopped before anything was listed', () => {
    const run: VerificationRunReport = {
      state: 'failed',
      startedAt: '2026-12-24T06:00:00.000Z',
      error: 'The person took back the access. Nothing was read.',
    };
    expect(verificationInOurWords(run, { personGranted: true })).toEqual(run);
  });
});
