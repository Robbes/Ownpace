// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * ONE LINE PER DATA TYPE (workplan 0154 T1 (b) and (d)): its own stage, and the
 * sentence under it. Each case is a row of `stage-line.ts`'s table.
 */
import { describe, it, expect } from 'vitest';
import type { CheckFacts, DomainProgress, MappingAttention } from '@openmig/shared';
import type { MigrationWindowView } from '@openmig/shared';
import {
  chipOf,
  fitLine,
  leastAdvancedChip,
  lineChip,
  lineParts,
  lineStage,
  linesProgressOf,
  windowParts,
  type LineFacts,
} from './stage-line.ts';

const GB = 1024 ** 3;
const NOT_RUN: CheckFacts = { state: 'not_run' };
const PASSED: CheckFacts = { state: 'passed', at: '2026-10-02T09:05:00.000Z' };

const row = (over: Partial<DomainProgress> = {}): DomainProgress => ({
  domain: 'email',
  state: 'completed',
  phase: 'active',
  itemsSynced: 18_234,
  itemsFound: 19_000,
  bytesTransferred: 3.1 * GB,
  bytesFound: 3.4 * GB,
  lastSyncedAt: '2026-10-03T10:00:00.000Z',
  ...over,
});

const facts = (over: Partial<LineFacts> = {}): LineFacts => ({
  row: row(),
  migrationStatus: 'active',
  check: NOT_RUN,
  failuresWaiting: 0,
  ...over,
});

describe('each data type’s own stage', () => {
  it('is kept in step once a first pass completed', () => {
    expect(lineStage(facts())).toBe('kept_in_step');
  });

  it('is copying until then', () => {
    expect(lineStage(facts({ row: row({ state: 'in_progress', lastSyncedAt: undefined }) }))).toBe('copying');
  });

  it('is paused when its owner stopped it, whatever the migration does', () => {
    expect(lineStage(facts({ row: row({ stopped: true }) }))).toBe('paused');
  });

  it('has failed when its last pass did for a cause only a person can end (2026-12-23)', () => {
    expect(lineStage(facts({ row: row({ state: 'failed', lastErrorCategory: 'auth_expired' }) }))).toBe('failed');
    expect(lineStage(facts({ row: row({ state: 'failed', lastErrorCategory: 'rate_limited' }) }))).toBe('kept_in_step');
  });

  it('is its own phase, not the migration’s', () => {
    expect(lineStage(facts({ row: row({ phase: 'cutover' }) }))).toBe('switching');
    expect(lineStage(facts({ row: row({ phase: 'done' }) }))).toBe('done');
  });

  it('is not started with no pass on it, in a migration not started', () => {
    expect(lineStage(facts({ row: undefined, migrationStatus: 'paused' }))).toBe('not_started');
  });

  it('is ready to switch when the check passed and nothing blocks Finish', () => {
    expect(lineStage(facts({ check: PASSED }))).toBe('ready_to_switch');
  });

  /** The owner's D8 (workplan 0170): "no, not before" Copy everything. */
  it('is never ready to switch while it copies only the last 90 days, and every other stage is as read', () => {
    expect(lineStage(facts({ check: PASSED, recentOnly: true }))).toBe('kept_in_step');
    const copying = row({ state: 'in_progress', lastSyncedAt: undefined });
    expect(lineStage(facts({ row: copying, check: PASSED, recentOnly: true }))).toBe('copying');
    expect(lineStage(facts({ row: row({ phase: 'done' }), recentOnly: true }))).toBe('done');
  });

  /** Hard rule 9: a count that could not be read never opens the way. */
  it('is not ready to switch while the failures that block Finish could not be counted, or wait', () => {
    expect(lineStage(facts({ check: PASSED, failuresWaiting: undefined }))).toBe('kept_in_step');
    expect(lineStage(facts({ check: PASSED, failuresWaiting: 2 }))).toBe('kept_in_step');
  });

  it('is not ready to switch on a check that did not pass, or never finished', () => {
    for (const check of [
      { state: 'not_passed', at: '2026-10-02T09:05:00.000Z' },
      { state: 'running', since: '2026-10-03T09:00:00.000Z' },
      { state: 'could_not_run', at: '2026-10-03T09:00:00.000Z' },
    ] as const) {
      expect(lineStage(facts({ check })), check.state).toBe('kept_in_step');
    }
  });
});

/**
 * The owner's Q2 of workplan 0189 (2026-12-27): for a sign-in that ended the
 * chip says *Needs you* in amber. *Failed* stays for what did fail.
 */
describe('a sign-in that ended waits for the person, and is no failure (workplan 0189 T2)', () => {
  const ended = facts({ row: row({ state: 'failed', lastErrorCategory: 'auth_expired' }) });
  const full = facts({ row: row({ state: 'failed', lastErrorCategory: 'target_full' }) });

  it('its chip says Needs you, and its stage is still the one the server works out', () => {
    expect(lineStage(ended)).toBe('failed');
    expect(lineChip(ended)).toBe('needs_you');
  });

  it('Failed stays the chip of what did fail', () => {
    expect(lineChip(full)).toBe('failed');
    expect(chipOf('failed', undefined)).toBe('failed');
  });

  it('every other stage is its own chip, whatever an older failure was', () => {
    expect(lineChip(facts())).toBe('kept_in_step');
    expect(chipOf('paused', 'auth_expired')).toBe('paused');
    expect(chipOf(undefined, 'auth_expired')).toBeUndefined();
  });

  it('a person’s chip is the least advanced, and one data type that did fail says so for all', () => {
    expect(leastAdvancedChip(['needs_you', 'kept_in_step'])).toBe('needs_you');
    expect(leastAdvancedChip(['paused', 'needs_you'])).toBe('needs_you');
    expect(leastAdvancedChip(['needs_you', 'failed'])).toBe('failed');
    // As `leastAdvancedStage`: one not started does not pull the rest back.
    expect(leastAdvancedChip(['needs_you', 'not_started'])).toBe('needs_you');
    expect(leastAdvancedChip(['not_started', 'copying'])).toBe('copying');
    expect(leastAdvancedChip([undefined])).toBeUndefined();
  });
});

describe('the sentence under it', () => {
  it('kept in step: how far, and the last pass', () => {
    expect(lineParts('kept_in_step', facts(), 'en')).toEqual([
      { kind: 'ofAbout', done: 18_234, total: 19_000 },
      { kind: 'lastPass', at: '2026-10-03T10:00:00.000Z' },
    ]);
  });

  it('copying: how far', () => {
    const copying = facts({ row: row({ state: 'in_progress', itemsSynced: 1_204, itemsFound: 2_000, lastSyncedAt: undefined }) });
    expect(lineParts('copying', copying, 'en')).toEqual([{ kind: 'ofAbout', done: 1_204, total: 2_000 }]);
  });

  /** A count that has not moved since yesterday read as stuck (workplan 0189, F16). */
  it('copying: and when a pass last touched it, where one has', () => {
    const copying = facts({
      row: row({ state: 'in_progress', itemsSynced: 1_204, itemsFound: 2_000, lastSyncedAt: undefined, lastActiveAt: '2026-10-03T10:04:00.000Z' }),
    });
    expect(lineParts('copying', copying, 'en')).toEqual([
      { kind: 'ofAbout', done: 1_204, total: 2_000 },
      { kind: 'lastActive', at: '2026-10-03T10:04:00.000Z' },
    ]);
    // Kept in step says its last pass, which is the stronger claim, and no second time.
    const kept = facts({ row: row({ lastActiveAt: '2026-10-03T10:04:00.000Z' }) });
    expect(lineParts('kept_in_step', kept, 'en').map((p) => p.kind)).toEqual(['ofAbout', 'lastPass']);
  });

  it('ready to switch: when the check passed', () => {
    expect(lineParts('ready_to_switch', facts({ check: PASSED }), 'en')).toEqual([
      { kind: 'checkPassed', at: '2026-10-02T09:05:00.000Z' },
    ]);
  });

  it('files: their bytes, in the reader’s digits, when both sides were measured', () => {
    const files = facts({ row: row({ domain: 'file', bytesTransferred: 12.4 * GB, bytesFound: 38 * GB }) });
    expect(lineParts('copying', files, 'nl')).toEqual([{ kind: 'bytesOfAbout', done: '12,4', total: '38,0 GB' }]);
    // And their count where the bytes were not measured.
    const unmeasured = facts({ row: row({ domain: 'file', bytesFound: undefined }) });
    expect(lineParts('copying', unmeasured, 'en')).toEqual([{ kind: 'ofAbout', done: 18_234, total: 19_000 }]);
  });

  it('says the total is not known where discovery found none, and none found for a counted zero', () => {
    expect(lineParts('copying', facts({ row: row({ itemsFound: undefined }) }), 'en')).toEqual([
      { kind: 'totalNotKnown', done: 18_234 },
    ]);
    expect(lineParts('done', facts({ row: row({ itemsSynced: 0, itemsFound: 0 }) }), 'en')).toEqual([
      { kind: 'noneFound' },
    ]);
  });

  it('not started: nothing, the stage says it', () => {
    expect(lineParts('not_started', facts({ row: undefined }), 'en')).toEqual([]);
  });

  it('says what was left as it was, before the last pass, which the budget drops first', () => {
    const contacts = facts({ row: row({ domain: 'contact', itemsSynced: 210, itemsAdopted: 402, itemsFound: 612 }) });
    expect(lineParts('kept_in_step', contacts, 'en')).toEqual([
      { kind: 'ofAbout', done: 210, total: 612 },
      { kind: 'leftAsIs', count: 402 },
      { kind: 'lastPass', at: '2026-10-03T10:00:00.000Z' },
    ]);
    expect(fitLine(['210 of ~612', '402 left as they are', 'last pass 10 minutes ago'])).toEqual([
      '210 of ~612',
      '402 left as they are',
    ]);
    // A counted zero is not worth a part.
    expect(lineParts('copying', facts({ row: row({ itemsAdopted: 0 }) }), 'en').map((p) => p.kind)).toEqual(['ofAbout']);
  });

  it('failed: how far, and the last pass that worked (2026-12-23)', () => {
    expect(lineParts('failed', facts({ row: row({ state: 'failed' }) }), 'en')).toEqual([
      { kind: 'ofAbout', done: 18_234, total: 19_000 },
      { kind: 'lastPass', at: '2026-10-03T10:00:00.000Z' },
    ]);
  });

  it('paused: how far, and the last pass', () => {
    expect(lineParts('paused', facts({ row: row({ stopped: true }) }), 'en').map((p) => p.kind)).toEqual([
      'ofAbout',
      'lastPass',
    ]);
  });
});

/**
 * ALL OF THEM (workplan 0189 T18, small finding e; the owner, 2026-12-29:
 * *"Alle 412 gekopieerd" once a first full pass is in*). A line said *412 of
 * ~412*: about, beside two equal numbers.
 */
describe('all of them, once a first pass is in', () => {
  const all = (over: Partial<DomainProgress> = {}) =>
    row({ itemsSynced: 412, itemsFound: 412, bytesTransferred: 0, bytesFound: undefined, ...over });

  it('says all of them, and the last pass', () => {
    expect(lineParts('kept_in_step', facts({ row: all() }), 'en')).toEqual([
      { kind: 'allCopied', count: 412 },
      { kind: 'lastPass', at: '2026-10-03T10:00:00.000Z' },
    ]);
    expect(lineParts('done', facts({ row: all() }), 'en')).toEqual([{ kind: 'allCopied', count: 412 }]);
  });

  it('and where more arrived than discovery found: the total grew with them', () => {
    expect(lineParts('kept_in_step', facts({ row: all({ itemsSynced: 430 }) }), 'en')[0]).toEqual({ kind: 'allCopied', count: 430 });
  });

  it('files too, by their count: their bytes of about would say less than all', () => {
    const files = all({ domain: 'file', bytesTransferred: 37.2 * GB, bytesFound: 38 * GB });
    expect(lineParts('kept_in_step', facts({ row: files }), 'nl')[0]).toEqual({ kind: 'allCopied', count: 412 });
  });

  it('not while the first copy runs: about is still literal', () => {
    const copying = facts({ row: all({ state: 'in_progress', lastSyncedAt: undefined }) });
    expect(lineParts('copying', copying, 'en')).toEqual([{ kind: 'ofAbout', done: 412, total: 412 }]);
  });

  it('not where some were left as they were', () => {
    const contacts = facts({ row: all({ itemsSynced: 400, itemsAdopted: 12 }) });
    expect(lineParts('kept_in_step', contacts, 'en').map((p) => p.kind)).toEqual(['ofAbout', 'leftAsIs', 'lastPass']);
  });

  it('not where failures wait on somebody, or could not be counted (hard rule 9)', () => {
    expect(lineParts('kept_in_step', facts({ row: all(), failuresWaiting: 3 }), 'en')[0]).toEqual({ kind: 'ofAbout', done: 412, total: 412 });
    expect(lineParts('kept_in_step', facts({ row: all(), failuresWaiting: undefined }), 'en')[0]).toEqual({
      kind: 'ofAbout',
      done: 412,
      total: 412,
    });
  });

  // A person's progress page: its rows carry their own counts of what failed,
  // and nobody read what waits on a member.
  describe('on a person’s page, by its rows’ own counts', () => {
    const theirs = (over: Record<string, number> = {}) => ({
      row: { ...all(), itemsFailed: 0, itemsRetrying: 0, itemsNeedingDecision: 0, ...over },
      check: NOT_RUN,
    });

    it('says all of them where nothing failed, is tried again or waits', () => {
      expect(lineParts('kept_in_step', theirs(), 'en')[0]).toEqual({ kind: 'allCopied', count: 412 });
    });

    it.each(['itemsFailed', 'itemsRetrying', 'itemsNeedingDecision'])('not where %s is more than none', (key) => {
      expect(lineParts('kept_in_step', theirs({ [key]: 1 }), 'en')[0]).toEqual({ kind: 'ofAbout', done: 412, total: 412 });
    });
  });

  it('a row that says nothing of failures, read by nobody who counted them, is not all', () => {
    expect(lineParts('kept_in_step', { row: all(), check: NOT_RUN }, 'en')[0]).toEqual({ kind: 'ofAbout', done: 412, total: 412 });
  });
});

describe('within 0118’s budget of twelve words', () => {
  it('drops parts from the least important end', () => {
    expect(fitLine(['18,234 of ~19,000', 'about 3 to 5 hours left', 'last pass 2 minutes ago'])).toEqual([
      '18,234 of ~19,000',
      'about 3 to 5 hours left',
    ]);
  });

  it('keeps a line that fits, and never drops the first part', () => {
    expect(fitLine(['18,234 of ~19,000', 'last pass 2 minutes ago'])).toEqual([
      '18,234 of ~19,000',
      'last pass 2 minutes ago',
    ]);
    const long = 'one two three four five six seven eight nine ten eleven twelve thirteen';
    expect(fitLine([long, 'last pass now'])).toEqual([long]);
  });
});

describe('a migration’s lines’ facts, from the two reads', () => {
  const report = { mappings: [{ mappingId: 'm', domains: [row()], check: PASSED }] };
  const attention = (over: Partial<MappingAttention> = {}) =>
    ({ mappingId: 'm', failuresWaiting: 1, ...over }) as MappingAttention;

  it('joins the progress with the failures that block Finish', () => {
    expect(linesProgressOf(report, 'm', attention(), true)).toEqual({ report: report.mappings[0], failuresWaiting: 1 });
    // A migration the attention read has no row for has none waiting.
    expect(linesProgressOf(report, 'm', undefined, true)?.failuresWaiting).toBe(0);
  });

  it('counts none it could not read: a failed read, or one with a blind spot', () => {
    expect(linesProgressOf(report, 'm', attention(), false)?.failuresWaiting).toBeUndefined();
    expect(linesProgressOf(report, 'm', attention({ blindSpots: ['failures'] }), true)?.failuresWaiting).toBeUndefined();
  });

  it('is nothing while the progress read has no row for the migration', () => {
    expect(linesProgressOf(undefined, 'm', attention(), true)).toBeUndefined();
    expect(linesProgressOf(report, 'other', attention(), true)).toBeUndefined();
  });
});

/**
 * THE LAST 90 DAYS FIRST (workplan 0170 §7.2, §7.3): what a migration's window
 * says under its name, in each of its states.
 */
describe('the window (0170)', () => {
  const view = (over: Partial<MigrationWindowView> = {}): MigrationWindowView => ({
    recentOnly: false,
    since: '2026-08-26T00:00:00.000Z',
    in: [],
    copying: [],
    ...over,
  });
  const kinds = (parts: ReturnType<typeof windowParts>) => parts.map((p) => p.kind);

  it('a 90-day migration, kept in step: for the last 90 days', () => {
    const w = view({ recentOnly: true, in: ['email', 'file'] });
    const kept = { email: 'kept_in_step', file: 'kept_in_step' } as const;
    expect(kinds(windowParts(w, ['email', 'file', 'contact'], kept, []))).toEqual(['keptForRecent']);
    // Still copying its window: the stage says so, and the line nothing more.
    expect(windowParts(w, ['email', 'file'], { email: 'kept_in_step', file: 'copying' }, [])).toEqual([]);
  });

  it('phase A running: the last 90 days first', () => {
    const w = view({ in: ['email'], copying: ['calendar'] });
    expect(kinds(windowParts(w, ['email', 'calendar'], { email: 'copying', calendar: 'copying' }, []))).toEqual([
      'recentFirst',
    ]);
  });

  it('phase A done everywhere, phase B running: the milestone, then the older items', () => {
    const w = view({ in: ['email', 'file'] });
    expect(kinds(windowParts(w, ['email', 'file', 'task'], { email: 'copying', file: 'kept_in_step' }, []))).toEqual([
      'recentIn',
      'olderComing',
    ]);
  });

  it('phase B of one data type while another has not begun its window: only the older items', () => {
    expect(kinds(windowParts(view({ in: ['email'] }), ['email', 'file'], { email: 'copying' }, []))).toEqual([
      'olderComing',
    ]);
  });

  it('broadened, or every phase B done: nothing', () => {
    expect(windowParts(view({ in: ['email'] }), ['email'], { email: 'kept_in_step' }, [])).toEqual([]);
  });

  it('claims no phase B on a stage it has not read (hard rule 9)', () => {
    expect(windowParts(view({ in: ['email'] }), ['email'], {}, [])).toEqual([]);
  });

  it('claims neither of a data type that left a folder out, which its own row names', () => {
    const stages = { email: 'copying', file: 'copying' } as const;
    const w = view({ in: ['email', 'file'] });
    expect(windowParts(w, ['file'], stages, ['file'])).toEqual([]);
    expect(kinds(windowParts(w, ['email', 'file'], stages, ['file']))).toEqual(['olderComing']);
    // While its last 90 days are still being read, that is what is happening.
    expect(kinds(windowParts(view({ copying: ['file'] }), ['file'], stages, ['file']))).toEqual(['recentFirst']);
  });

  it('says nothing for contacts and tasks alone, or without a window read', () => {
    expect(windowParts(view({ recentOnly: true }), ['contact', 'task'], { contact: 'kept_in_step' }, [])).toEqual([]);
    expect(windowParts(undefined, ['email'], { email: 'copying' }, [])).toEqual([]);
  });
});
