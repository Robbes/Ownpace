// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A failure's provider text names the person's files, so for an account that
 * person granted it stays off the owner's pages (ADR-0035 decision 5, the
 * owner's option C of 2026-10-03).
 *
 * The text is kept free of secrets, not of data: `SELECT "Personal/Divorce
 * lawyer" failed` is that person's content, and decision 4's promise is that
 * their organisation cannot read it. Until this change the owner's migration
 * page and failure queue showed it verbatim for every account. The two shared
 * pieces that build those pages are pinned here: the status row keeps its
 * category, side and reference and says the text was kept back, and a failure
 * row keeps its kind and loses the provider's words and the items' names.
 */

import { describe, it, expect } from 'vitest';
import { buildDomainStatusReports, PROVIDER_WORDS_WITHHELD, withheldFailure, withheldRun, type RunReport } from './operating-contract.ts';
import { faultOnOurSide } from './fault-on-our-side.ts';
import { domainsCountedBeforeTheirError, withheldDiscovery, type DiscoveryRecord } from './discovery.ts';
import type { ItemFailure, MigrationStatus } from './ports.ts';
import { UNREAD_NOTE_PREFIX } from './unread-collections.ts';

const failed = {
  domain: 'file',
  state: 'failed',
  itemsSynced: 12,
  itemsFailed: 1,
  bytesTransferred: 0,
  updatedAt: '2026-10-03T10:00:00.000Z',
  lastError: 'SELECT "Personal/Divorce lawyer" failed',
  lastErrorCategory: 'source_refused',
  failedSide: 'source',
  lastErrorReference: '0a1b2c3d',
} as MigrationStatus;

const failure: ItemFailure = {
  domain: 'file',
  naturalKeyHash: 'f'.repeat(64),
  displayName: 'Letter to the lawyer.pdf',
  collection: 'Personal/Divorce lawyer',
  attempts: 3,
  lastError: '403 Forbidden: /Personal/Divorce lawyer/Letter to the lawyer.pdf',
  category: 'source_refused',
  needsDecision: true,
};

describe("the migration page's row, for an account a person granted", () => {
  it('keeps the category, the side and the reference, and drops the text', () => {
    const [report] = buildDomainStatusReports([failed], [], undefined, undefined, { withholdProse: true });
    expect(report).not.toHaveProperty('lastError');
    expect(report?.lastErrorWithheld).toBe(true);
    expect(report?.lastErrorCategory).toBe('source_refused');
    expect(report?.failedSide).toBe('source');
    expect(report?.lastErrorReference).toBe('0a1b2c3d');
  });

  it('shows the text, and says nothing about withholding, for an account the organisation connected', () => {
    const [report] = buildDomainStatusReports([failed], []);
    expect(report?.lastError).toBe('SELECT "Personal/Divorce lawyer" failed');
    expect(report).not.toHaveProperty('lastErrorWithheld');
  });

  it('says that a folder was left out, whether or not it may name it', () => {
    const note = { ...failed, lastError: `${UNREAD_NOTE_PREFIX}the folder "Personal". …` };
    for (const withholdProse of [true, false]) {
      expect(buildDomainStatusReports([note], [], undefined, undefined, { withholdProse })[0]?.leftOut).toBe(true);
      expect(buildDomainStatusReports([failed], [], undefined, undefined, { withholdProse })[0]).not.toHaveProperty('leftOut');
    }
  });

  it('claims nothing was withheld when nothing failed', () => {
    const { lastError: _gone, ...clean } = failed;
    const [report] = buildDomainStatusReports([clean as MigrationStatus], [], undefined, undefined, {
      withholdProse: true,
    });
    expect(report).not.toHaveProperty('lastErrorWithheld');
  });
});

describe("the failure queue's row, for an account a person granted", () => {
  it('keeps what the owner acts on and loses what names the person’s files', () => {
    const row = withheldFailure(failure);
    expect(row.lastError).toBe('');
    expect(row).not.toHaveProperty('displayName');
    expect(row).not.toHaveProperty('collection');
    expect(row.category).toBe('source_refused');
    expect(row.domain).toBe('file');
    expect(row.attempts).toBe(3);
    expect(row.needsDecision).toBe(true);
    // The handle Retry and Accept send, and what support finds the row by.
    expect(row.naturalKeyHash).toBe('f'.repeat(64));
  });

  it('leaves no word of the original anywhere in the row', () => {
    const serialised = JSON.stringify(withheldFailure(failure));
    expect(serialised).not.toContain('Divorce');
    expect(serialised).not.toContain('lawyer');
  });
});

/**
 * A FAULT OF OURS KEEPS OUR SENTENCE (workplan 0182 T10; the owner's "3 and 4:
 * yes", 2026-12-02). A failure filed `fault_on_our_side` keeps the sentence
 * every fault on our side is said in, which names nobody's files, with the
 * reference its remedy asks to be sent. So neither row withholds it: the
 * Failures page's row would otherwise show no reference at all. Any other
 * text is withheld as before, whatever its category.
 */
describe('a fault of ours, for an account a person granted', () => {
  const ours = faultOnOurSide('copying the files', '0a1b2c3d');
  const { failedSide: _side, ...unsided } = failed;

  it("the migration page's row keeps our sentence and its reference", () => {
    const [report] = buildDomainStatusReports(
      [{ ...unsided, lastError: ours, lastErrorCategory: 'fault_on_our_side' } as MigrationStatus],
      [],
      undefined,
      undefined,
      { withholdProse: true },
    );
    expect(report?.lastError).toBe(ours);
    expect(report).not.toHaveProperty('lastErrorWithheld');
    expect(report?.lastErrorReference).toBe('0a1b2c3d');
  });

  it("the failure queue's row keeps our sentence, and still loses the item's names", () => {
    const row = withheldFailure({ ...failure, lastError: ours, category: 'fault_on_our_side' });
    expect(row.lastError).toBe(ours);
    expect(row).not.toHaveProperty('displayName');
    expect(row).not.toHaveProperty('collection');
  });

  it('withholds any other text, filed as ours or not', () => {
    const [report] = buildDomainStatusReports(
      [{ ...unsided, lastErrorCategory: 'fault_on_our_side' } as MigrationStatus],
      [],
      undefined,
      undefined,
      { withholdProse: true },
    );
    expect(report).not.toHaveProperty('lastError');
    expect(report?.lastErrorWithheld).toBe(true);
    expect(withheldFailure({ ...failure, category: 'fault_on_our_side' }).lastError).toBe('');
  });
});

describe("the confirm screen's count, for an account a person granted", () => {
  const stopped: DiscoveryRecord = {
    domain: 'file',
    collections: 4,
    items: 120,
    bytes: 1_000,
    discoveredAt: '2026-10-03T09:00:00.000Z',
    lastError: 'files.list: "Personal/Divorce lawyer" is not readable',
  };

  it('keeps the numbers and the fact that it stopped, and drops the text', () => {
    const row = withheldDiscovery(stopped);
    expect(row).not.toHaveProperty('lastError');
    expect(row.lastErrorWithheld).toBe(true);
    expect(row.items).toBe(120);
    expect(JSON.stringify(row)).not.toContain('Divorce');
  });

  it('claims nothing was withheld when the count did not stop', () => {
    const { lastError: _gone, ...clean } = stopped;
    expect(withheldDiscovery(clean)).not.toHaveProperty('lastErrorWithheld');
  });

  it('still says its numbers come from an earlier count', () => {
    expect(domainsCountedBeforeTheirError([withheldDiscovery(stopped)])).toEqual(['file']);
  });

  // The names went out with every count until 2026-12-24: one row for each
  // folder, calendar and address book, in the answer the browser is sent.
  describe('and the names of what was counted', () => {
    const counted: DiscoveryRecord = {
      domain: 'email',
      collections: 6,
      items: 120,
      excludedItems: 341,
      discoveredAt: '2026-12-24T06:00:00.000Z',
      perCollection: [
        { name: 'INBOX', items: 100 },
        { name: 'Personal/Divorce lawyer', items: 20, bytes: 900 },
        { name: 'Deleted Items', items: 290, bytes: 5_000, excluded: 'trash' },
        // A folder somebody deleted lies in the bin under its own name.
        { name: 'Deleted Items/Clinic', items: 10, excluded: 'trash' },
        { name: 'Junk Email', items: 41, excluded: 'junk' },
      ],
    };

    it('drops every name, and keeps the numbers', () => {
      const row = withheldDiscovery(counted);
      const sent = JSON.stringify(row);
      for (const { name } of counted.perCollection!) expect(sent).not.toContain(name);
      expect(row).toMatchObject({ domain: 'email', collections: 6, items: 120, excludedItems: 341 });
    });

    it('keeps how much stays behind, by its reason and nothing else', () => {
      expect(withheldDiscovery(counted).perCollection).toEqual([
        { name: '', items: 300, excluded: 'trash' },
        { name: '', items: 41, excluded: 'junk' },
      ]);
    });

    it('sends no rows where nothing stays behind', () => {
      const all: DiscoveryRecord = { ...counted, excludedItems: undefined, perCollection: counted.perCollection!.slice(0, 2) };
      expect(withheldDiscovery(all)).not.toHaveProperty('perCollection');
    });
  });
});

// Every pass writes one line for a data type that failed, with the provider's
// text in it, and the run history sent it to every owner until 2026-12-24.
describe('the run history, for an account a person granted', () => {
  const at = '2026-12-24T06:00:00.000Z';
  const run = (events: RunReport['events']): RunReport => ({
    id: 'r1',
    mappingId: 'm1',
    type: 'delta',
    kind: 'incremental',
    status: 'failed',
    startedAt: at,
    finishedAt: at,
    itemsProcessed: 12,
    errors: 1,
    createdAt: at,
    events,
  });
  const messages = (events: RunReport['events']): string[] => withheldRun(run(events)).events.map((e) => e.message);

  it('says which data type failed, and not in whose words', () => {
    const line = { level: 'error', message: 'file sync failed: 403 Forbidden: /Personal/Divorce lawyer', at } as const;
    expect(withheldRun(run([line]))).toEqual(
      run([{ ...line, message: `file sync failed. ${PROVIDER_WORDS_WITHHELD}` }]),
    );
  });

  it('keeps every line of ours: what was copied, what was passed over, and a warning', () => {
    const ours = [
      { level: 'info', message: 'file: 12 created, 3 skipped', at },
      { level: 'warn', message: 'file: 1 collection(s) could not be listed, and were skipped this pass.', at },
    ] as const;
    expect(messages(ours)).toEqual(ours.map((e) => e.message));
  });

  it('takes no error line apart that it does not know the shape of', () => {
    // A name that only starts like a data type is none, and neither is no name.
    for (const message of ['Divorce lawyer: refused', 'files sync failed: Divorce lawyer', 'a file sync failed: Divorce lawyer']) {
      expect(messages([{ level: 'error', message, at }])).toEqual([`A step of this run failed. ${PROVIDER_WORDS_WITHHELD}`]);
    }
  });

  it('keeps a fault of ours, with the reference its remedy asks for', () => {
    const line = `file sync failed: ${faultOnOurSide('copying the files', '0a1b2c3d')}`;
    expect(messages([{ level: 'error', message: line, at }])).toEqual([line]);
  });
});
