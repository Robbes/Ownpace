// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The completion report (workplan 0047) — the numbers on the closing document
 * an owner hands over, pinned. The builder is pure, so every claim the
 * document makes is provable here without a database; both editions call
 * exactly this code (rule 5), so there is no second document to drift.
 */

import { describe, it, expect } from 'vitest';
import {
  buildCompletionReport,
  renderCompletionReportMarkdown,
  type CompletionReportInputs,
} from './completion-report.ts';
import type { DomainStatusReport, ItemDeletion, ItemFailure, ItemMove } from './index.ts';

const domain = (over: Partial<DomainStatusReport> = {}): DomainStatusReport => ({
  domain: 'email',
  state: 'completed',
  itemsSynced: 100,
  itemsFailed: 0,
  bytesTransferred: 12345,
  itemsRetrying: 0,
  itemsNeedingDecision: 0,
  ...over,
});

const move = (over: Partial<ItemMove> = {}): ItemMove => ({
  domain: 'file',
  naturalKeyHash: 'k',
  from: 'a',
  to: 'b',
  ...over,
});

const deletion = (over: Partial<ItemDeletion> = {}): ItemDeletion => ({
  domain: 'file',
  naturalKeyHash: 'k',
  collection: 'a',
  absentPasses: 0,
  confirmed: true,
  evidence: 'trashed',
  ...over,
});

const failure = (over: Partial<ItemFailure> = {}): ItemFailure => ({
  domain: 'email',
  naturalKeyHash: 'k',
  attempts: 3,
  lastError: 'boom',
  needsDecision: true,
  ...over,
});

const inputs = (over: Partial<CompletionReportInputs> = {}): CompletionReportInputs => ({
  mappingId: 'map-1',
  sourceType: 'gmail',
  targetType: 'jmap',
  lifecycle: 'active',
  generatedAt: '2026-08-16T12:00:00.000Z',
  domains: [domain()],
  moves: [],
  deletions: [],
  failures: [],
  ...over,
});

describe('the verdict is derived, never hand-set', () => {
  it('complete: every enabled domain completed, no queue waiting', () => {
    expect(buildCompletionReport(inputs()).verdict).toBe('complete');
  });

  it('a SKIPPED domain does not block completion — scoping is not unfinished work', () => {
    const report = buildCompletionReport(
      inputs({ domains: [domain(), domain({ domain: 'file', state: 'skipped' })] }),
    );
    expect(report.verdict).toBe('complete');
  });

  it('nor does a STOPPED one: it is switched off too, and the document names it instead (0125 T7)', () => {
    const report = buildCompletionReport(
      inputs({ domains: [domain(), domain({ domain: 'calendar', state: 'stopped' })] }),
    );
    expect(report.verdict).toBe('complete');
  });

  it('a stopped domain alone is not a migration that completed', () => {
    const report = buildCompletionReport(
      inputs({ domains: [domain({ domain: 'calendar', state: 'stopped' })] }),
    );
    expect(report.verdict).toBe('in_progress');
  });

  it('an in-progress or failed enabled domain makes it a progress snapshot', () => {
    for (const state of ['in_progress', 'failed', 'pending'] as const) {
      const report = buildCompletionReport(
        inputs({ domains: [domain(), domain({ domain: 'file', state })] }),
      );
      expect(report.verdict, state).toBe('in_progress');
    }
  });

  it('open queue items keep a completed migration from reading as closed', () => {
    // A report that says done while a queue holds open items would be the
    // exact silence the queues exist to prevent.
    expect(buildCompletionReport(inputs({ moves: [move()] })).verdict).toBe(
      'complete_with_decisions_pending',
    );
    expect(buildCompletionReport(inputs({ deletions: [deletion()] })).verdict).toBe(
      'complete_with_decisions_pending',
    );
    expect(buildCompletionReport(inputs({ failures: [failure()] })).verdict).toBe(
      'complete_with_decisions_pending',
    );
    // Decided items do not: an acknowledged move is an answered question.
    expect(
      buildCompletionReport(inputs({ moves: [move({ acknowledgedAt: 'x' })] })).verdict,
    ).toBe('complete');
  });

  // 2026-12-23: *complete* was said over an item still failing, and over one
  // somebody decided to leave behind. Neither is in the new account.
  it('an item that could not be copied is not complete: still tried, or left behind by a decision', () => {
    const retrying = buildCompletionReport(
      inputs({ domains: [domain({ itemsFailed: 2 })], failures: [failure({ needsDecision: false })] }),
    );
    expect(retrying.verdict).toBe('complete_with_items_not_copied');
    const left = buildCompletionReport(inputs({ leftBehind: { email: 3 } }));
    expect(left.verdict).toBe('complete_with_items_not_copied');
    expect(left.domains[0]).toMatchObject({ itemsFailed: 0, itemsLeftBehind: 3 });
    // Waiting on a decision comes first: that is what the reader can do.
    expect(buildCompletionReport(inputs({ domains: [domain({ itemsFailed: 1 })], failures: [failure()] })).verdict).toBe(
      'complete_with_decisions_pending',
    );
    // A stopped data type holds no verdict back, but what it could not copy did not arrive either.
    expect(
      buildCompletionReport(inputs({ domains: [domain(), domain({ domain: 'file', state: 'stopped', itemsFailed: 4 })] })).verdict,
    ).toBe('complete_with_items_not_copied');
  });

  it('a migration of only the last 90 days is never complete, whatever its window holds (2026-12-23)', () => {
    expect(buildCompletionReport(inputs({ recentOnly: true })).verdict).toBe('last_90_days_only');
    expect(buildCompletionReport(inputs({ recentOnly: true, failures: [failure()] })).verdict).toBe('last_90_days_only');
    expect(buildCompletionReport(inputs({ recentOnly: true, domains: [domain({ state: 'in_progress' })] })).verdict).toBe(
      'in_progress',
    );
    expect(buildCompletionReport(inputs({ recentOnly: false })).verdict).toBe('complete');
    // Contacts and tasks are copied whole in every pass: nothing older stays behind.
    const whole = [domain({ domain: 'contact' }), domain({ domain: 'task' }), domain({ domain: 'email', state: 'skipped' })];
    expect(buildCompletionReport(inputs({ recentOnly: true, domains: whole })).verdict).toBe('complete');
  });
});

describe('the queue summary counts what the screens count', () => {
  it('splits open from acknowledged, and relocations from plain moves', () => {
    const report = buildCompletionReport(
      inputs({
        moves: [
          move(),
          move({ naturalKeyHash: 'k2', toNaturalKeyHash: 'k2-new' }),
          move({ naturalKeyHash: 'k3', acknowledgedAt: 'x' }),
        ],
        deletions: [
          deletion(),
          deletion({ naturalKeyHash: 'k4', acknowledgedAt: 'x' }),
          // Unconfirmed = watched, not reported — the queue does not show it,
          // so the report must not count it as waiting.
          deletion({ naturalKeyHash: 'k5', confirmed: false, evidence: 'inferred' }),
        ],
        failures: [failure(), failure({ naturalKeyHash: 'k6', needsDecision: false })],
      }),
    );
    expect(report.queues).toEqual({
      movesOpen: 2,
      movesAcknowledged: 1,
      relocationsOpen: 1,
      deletionsOpen: 1,
      deletionsAcknowledged: 1,
      failuresNeedingDecision: 1,
    });
  });
});

describe('the Markdown document', () => {
  it('carries the verdict sentence, the per-domain table and the queue numbers', () => {
    const md = renderCompletionReportMarkdown(
      buildCompletionReport(inputs({ name: 'Acme mail', moves: [move()] })),
    );
    expect(md).toContain('# Migration completion report — Acme mail');
    expect(md).toContain('gmail → jmap');
    expect(md).toContain('| email | completed | 100 | 0 | 12345 |');
    expect(md).toContain('Moves open: **1**');
    expect(md).toContain('not closed until they are answered');
  });

  // Counts, never *everything* (2026-12-23): what arrived, what could not be
  // copied, and what is only the last 90 days, in the sentence read first.
  it('says each verdict in counts', () => {
    const said = (over: Partial<CompletionReportInputs>) => renderCompletionReportMarkdown(buildCompletionReport(inputs(over)));
    const two = [domain({ itemsSynced: 1200 }), domain({ domain: 'file', itemsSynced: 34 })];
    expect(said({ domains: two })).toContain(
      '## Verdict: complete\n\nThe copy is done. Arrived: 1234. Nothing failed, and no queue is waiting on a decision.',
    );
    expect(said({ domains: [two[0]!, domain({ domain: 'file', itemsFailed: 2 })], leftBehind: { email: 5 } })).toContain(
      '## Verdict: complete with items not copied\n\n' +
        'The copy is done, but not every item could be copied. Arrived: 1300. Could not be copied: 7, by data type below.',
    );
    expect(said({ domains: two, moves: [move()] })).toContain(
      '## Verdict: complete with decisions pending\n\nThe copy is done, but items are still waiting on an owner decision',
    );
    expect(said({ domains: two, recentOnly: true })).toContain(
      '## Verdict: last 90 days only\n\nThis migration copies only the last 90 days of mail and files: what is ' +
        'older is still only in the old account. Arrived: 1234. Could not be copied: 0.\n',
    );
    // Only what it carries: the calendars here were not selected, and the contacts are copied whole.
    const mailAlone = [two[0]!, domain({ domain: 'calendar', state: 'skipped' }), domain({ domain: 'contact', itemsSynced: 1 })];
    expect(said({ domains: mailAlone, recentOnly: true })).toContain('only the last 90 days of mail: what is older');
    // A decision that waits is said too, where the verdict's own word is the 90 days'.
    expect(said({ domains: [...two, domain({ domain: 'calendar', itemsSynced: 0 })], recentOnly: true, moves: [move()] })).toContain(
      'only the last 90 days of mail, files and calendars: what is older is still only in the old account. ' +
        'Arrived: 1234. Could not be copied: 0. Items are still waiting on an owner decision: see the queues below.',
    );
    for (const over of [{ domains: two }, { domains: two, recentOnly: true }]) expect(said(over)).not.toMatch(/everything/i);
  });

  it('counts what a decision left behind, last in the table, where an older reader’s columns stay put', () => {
    const md = renderCompletionReportMarkdown(buildCompletionReport(inputs({ leftBehind: { email: 3 } })));
    expect(md).toContain('| domain | state | items synced | failed | bytes | last synced | found | left as it was | left behind |');
    expect(md).toContain('| email | completed | 100 | 0 | 12345 | — | — | 0 | 3 |');
  });

  it('says what a skipped domain means instead of leaving a hole', () => {
    const md = renderCompletionReportMarkdown(
      buildCompletionReport(
        inputs({ domains: [domain(), domain({ domain: 'calendar', state: 'skipped' })] }),
      ),
    );
    expect(md).toContain('calendar: not selected for this migration');
  });

  it('names a stopped domain and its copies, and never as one nobody selected (0125 T7)', () => {
    const md = renderCompletionReportMarkdown(
      buildCompletionReport(
        inputs({
          domains: [
            domain(),
            domain({ domain: 'calendar', state: 'stopped', itemsSynced: 412 }),
            domain({ domain: 'task', state: 'stopped', itemsSynced: 1 }),
          ],
        }),
      ),
    );
    expect(md).toContain(
      'calendar (412 copies), task (1 copy): stopped — switched off after copying. The copies ' +
        'stay on the target as they were when it stopped and no longer follow the source; ' +
        'switching it back on continues where it stopped.',
    );
    expect(md).not.toContain('not selected for this migration');
  });

  it('says one its owner stopped as stopped by its owner, with Resume as the way back (0128 T4)', () => {
    const md = renderCompletionReportMarkdown(
      buildCompletionReport(
        inputs({
          domains: [
            domain(),
            domain({ domain: 'calendar', state: 'stopped', itemsSynced: 412, stoppedByOwner: true }),
            domain({ domain: 'task', state: 'stopped', itemsSynced: 1 }),
          ],
        }),
      ),
    );
    expect(md).toContain(
      'calendar (412 copies): stopped by its owner. The copies stay on the target as they were ' +
        'when it stopped and no longer follow the source; resuming it continues where it stopped.',
    );
    // The one the mapping file switched off keeps its own sentence, alone.
    expect(md).toContain('task (1 copy): stopped — switched off after copying.');
    expect(md).not.toContain('calendar (412 copies), task');
  });

  it('an edition without receipts SAYS so — zeros would read as "nothing was ever removed"', () => {
    const withoutReceipts = renderCompletionReportMarkdown(buildCompletionReport(inputs()));
    expect(withoutReceipts).toContain('run log');
    expect(withoutReceipts).not.toContain('Deletions applied: 0');

    const withReceipts = renderCompletionReportMarkdown(
      buildCompletionReport(
        inputs({ applied: { deletionsApplied: 3, relocationsApplied: 2, refused: 1 } }),
      ),
    );
    expect(withReceipts).toContain('Deletions applied: 3');
    expect(withReceipts).toContain('relocations applied');
    expect(withReceipts).toContain('system:auto-apply');
  });
});

describe('the sharing checklist closes on the document (ADR-0032, 0052 T6b)', () => {
  it('renders the carried-over counts, and open rows get the retirement warning', () => {
    const md = renderCompletionReportMarkdown(
      buildCompletionReport(
        inputs({
          sharing: { applied: 3, doneManual: 2, skipped: 1, open: 2, openManual: 1 },
        }),
      ),
    );
    expect(md).toContain('Access carried over');
    expect(md).toContain('Shares re-created on the target: **3** (for a file or folder it sent its own invitation)');
    expect(md).toContain('Done by hand and ticked off: **2**');
    expect(md).toContain('Deliberately not carried over: **1**');
    expect(md).toContain('Still open: **2** (of which manual steps for the owner: 1)');
    // Open rows warn but never block: a share can be carried across after finishing too.
    expect(md).toContain('stops working when the source is retired');
  });

  it('open sharing rows do NOT hold the verdict — the checklist is post-finish work', () => {
    const report = buildCompletionReport(
      inputs({ sharing: { applied: 0, doneManual: 0, skipped: 0, open: 5, openManual: 5 } }),
    );
    expect(report.verdict).toBe('complete');
  });

  it('a report without the summary simply has no section — absence is not zero', () => {
    expect(renderCompletionReportMarkdown(buildCompletionReport(inputs()))).not.toContain(
      'Access carried over',
    );
  });
});
