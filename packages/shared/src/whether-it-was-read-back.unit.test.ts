// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHETHER A MIGRATION WAS READ BACK, FOR THE STEP *CONFIRMED* (workplan 0189
 * T1, F22; the owner, 2026-12-29).
 *
 * The list of steps before a switch showed *Confirmed* as *Done*, in green,
 * as soon as the check passed. Nothing had been read back, and the step's own
 * button starts a job of hours. The list could not say otherwise: the read it
 * draws from carried the check and nothing of the read-back.
 *
 * `readBackFactsOf` reads the four things a person can be told from what the
 * Confirmed page itself reads (`ConfirmationPassState`, and why a pass stopped
 * early), so the step and its page cannot say two things of one read-back.
 * And a read-back that began and did not get through is never *done*, and
 * never *not run* either: those are different claims (hard rule 9).
 */
import { describe, it, expect } from 'vitest';
import { readBackFactsOf, type ConfirmationPassState, type StatusReport } from './operating-contract.ts';
import { progressFromStatus } from './progress.ts';
import type { PauseReason } from './pause-reason.ts';

const BEGAN = '2026-10-02T09:00:00.000Z';
const ENDED = '2026-10-02T13:30:00.000Z';

describe('what a person is told of a read-back', () => {
  it('says that none ran where none did', () => {
    expect(readBackFactsOf({ lastPass: { state: 'never-run' } })).toEqual({ state: 'not_run' });
  });

  it('says that one runs, between two of its parts as well', () => {
    expect(readBackFactsOf({ lastPass: { state: 'running', startedAt: BEGAN } })).toEqual({ state: 'running' });
  });

  it('says that it is done, and when it ended', () => {
    expect(readBackFactsOf({ lastPass: { state: 'done', startedAt: BEGAN, finishedAt: ENDED } })).toEqual({
      state: 'done',
      at: ENDED,
    });
  });

  it('never calls a read-back done that read back only part of the account', () => {
    // A pass that stopped at its budget is a succeeded run, and the Confirmed
    // page says *Only part of the account was read back* over it.
    const pausedAt = { kind: 'daily-ceiling' } as unknown as PauseReason;
    expect(readBackFactsOf({ lastPass: { state: 'done', startedAt: BEGAN, finishedAt: ENDED }, pausedAt })).toEqual({
      state: 'unfinished',
    });
  });

  it.each<[string, ConfirmationPassState]>([
    ['failed', { state: 'failed', startedAt: BEGAN, finishedAt: ENDED }],
    ['stopped when its organisation closed', { state: 'stopped', startedAt: BEGAN, finishedAt: ENDED, because: 'organisation-closed' }],
    ['stopped when the access was taken back', { state: 'stopped', startedAt: BEGAN, finishedAt: ENDED, because: 'grant-withdrawn' }],
    ['was cut off', { state: 'stopped', startedAt: BEGAN, finishedAt: ENDED, because: 'cut-off' }],
  ])('says of one that %s that it did not finish: neither done, nor never run', (_what, lastPass) => {
    expect(readBackFactsOf({ lastPass })).toEqual({ state: 'unfinished' });
  });
});

describe('the appliance’s read-back, from its /status', () => {
  const status = (readBack?: unknown): StatusReport =>
    ({
      status: 'ok',
      mappings: [
        { mappingId: 'mail', migrationStatus: 'active', domains: [], ...(readBack === undefined ? {} : { readBack }) },
      ],
    }) as unknown as StatusReport;

  it('carries what the status says of it into the progress a page reads', () => {
    expect(progressFromStatus(status({ state: 'done', at: ENDED }))[0]?.readBack).toEqual({ state: 'done', at: ENDED });
    expect(progressFromStatus(status({ state: 'running' }))[0]?.readBack).toEqual({ state: 'running' });
  });

  it('says nothing of it where the status says nothing, as one built before this does', () => {
    expect('readBack' in progressFromStatus(status())[0]!).toBe(false);
  });
});
