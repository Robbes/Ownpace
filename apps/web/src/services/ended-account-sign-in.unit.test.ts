// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHOSE PRESS MENDS A SIGN-IN THAT ENDED (workplan 0189 T2, F15): each case is a
 * row of `ended-account-sign-in.ts`'s table.
 */
import { describe, expect, it } from 'vitest';
import type { ConnectionSummary, StandingFailure } from './mapping-service.ts';
import { endedSignInOf } from './ended-account-sign-in.ts';

const ended = (over: Partial<StandingFailure> = {}): StandingFailure => ({
  mappingId: 'm-mail',
  mappingName: 'Anna’s mail',
  category: 'auth_expired',
  domains: ['email'],
  asOf: '2026-12-27T08:00:00.000Z',
  side: 'source',
  ...over,
});

const account = (over: Partial<ConnectionSummary> = {}): ConnectionSummary => ({
  id: 'c-google',
  role: 'source',
  kind: 'gmail',
  displayName: 'anna@example.test',
  status: 'connected',
  createdAt: '2026-12-01T08:00:00.000Z',
  usedByMigrations: 1,
  standingFailures: [ended()],
  ...over,
});

const SOVERIN = account({ id: 'c-soverin', role: 'target', kind: 'soverin', standingFailures: [] });

describe('a sign-in that ended: who ended it, and whose press mends it', () => {
  it('Google ended it, and the member reconnects on Accounts', () => {
    expect(endedSignInOf('m-mail', [account(), SOVERIN])).toEqual({ byGoogle: true, mends: { by: 'member' } });
  });

  it('Google ended it for every Google kind', () => {
    for (const kind of ['gmail', 'google', 'google_drive', 'google_calendar', 'google_contacts']) {
      expect(endedSignInOf('m-mail', [account({ kind })]).byGoogle).toBe(true);
    }
  });

  it('an account its person signed in to is mended with a new link, since its row has no button', () => {
    const theirs = account({ signInOnMigrations: true, connectedBy: { personId: 'p-anna', name: 'Anna' } });
    expect(endedSignInOf('m-mail', [theirs, SOVERIN])).toEqual({
      byGoogle: true,
      mends: { by: 'person', personId: 'p-anna', name: 'Anna' },
    });
    const waiting = account({ waitingFor: { personId: 'p-anna', name: 'Anna' } });
    expect(endedSignInOf('m-mail', [waiting]).mends).toEqual({ by: 'person', personId: 'p-anna', name: 'Anna' });
  });

  it('another provider’s account is named by no company, and Accounts says how', () => {
    const imap = account({ id: 'c-imap', kind: 'imap' });
    expect(endedSignInOf('m-mail', [imap, SOVERIN])).toEqual({ byGoogle: false, mends: { by: 'member' } });
  });

  /** Hard rule 9: the pass could not tell the side, so the entry is on both cards and names neither. */
  it('says neither who nor whose where the pass could not tell the side', () => {
    const both = [
      account({ standingFailures: [ended({ side: null })] }),
      { ...SOVERIN, standingFailures: [ended({ side: null })] },
    ];
    expect(endedSignInOf('m-mail', both)).toEqual({ byGoogle: false, mends: { by: 'unknown' } });
  });

  it('says neither where both of its accounts ended', () => {
    const both = [account(), { ...SOVERIN, standingFailures: [ended({ side: 'target' })] }];
    expect(endedSignInOf('m-mail', both)).toEqual({ byGoogle: false, mends: { by: 'unknown' } });
  });

  it('reads only this migration, and only a sign-in that ended', () => {
    const other = account({ standingFailures: [ended({ mappingId: 'm-other' })] });
    expect(endedSignInOf('m-mail', [other])).toEqual({ byGoogle: false, mends: { by: 'unknown' } });
    const full = account({ standingFailures: [ended({ category: 'target_full' })] });
    expect(endedSignInOf('m-mail', [full])).toEqual({ byGoogle: false, mends: { by: 'unknown' } });
  });

  it('says neither while the accounts are not read, or from a server that lists no standing failures', () => {
    expect(endedSignInOf('m-mail', undefined)).toEqual({ byGoogle: false, mends: { by: 'unknown' } });
    expect(endedSignInOf('m-mail', [account({ standingFailures: undefined })])).toEqual({
      byGoogle: false,
      mends: { by: 'unknown' },
    });
  });
});
