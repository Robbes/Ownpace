// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT A PERSON'S LINK ASKS OF ONE ACCOUNT, as a table (`what-a-link-asks.ts`;
 * workplan 0176 T4, §8.4). The page, the buttons' routes and the count the
 * person's page is told all read this one rule, so it is held here by itself:
 * the routes' own tests say what each does with the answer.
 */

import { describe, expect, it } from 'vitest';
import { ASK_DATE_PASSED, STOPPED_BY_YOU, aLinkAsksFor, theAskDatePassed, whatALinkAsksOf } from './what-a-link-asks.ts';

const M1 = '0176c401-0000-4000-8000-000000000001';
const M2 = '0176c401-0000-4000-8000-000000000002';
const account = (over: { granted?: boolean; stopped?: boolean; endedByItself?: boolean; migrations?: string[] } = {}) => ({
  granted: over.granted ?? false,
  stopped: over.stopped ?? false,
  endedByItself: over.endedByItself ?? false,
  migrations: (over.migrations ?? [M1]).map((mappingId) => ({ mappingId })) as never,
});
const NOW = new Date('2026-12-29T10:00:00Z');
const GRANT_LINK = { asksUntil: null, asksAgain: null };
const ONE_LINK = { asksUntil: new Date('2027-01-28T10:00:00Z'), asksAgain: null };
/** The same link once its ask date has passed: its page lives on. */
const PAST_ITS_DATE = { asksUntil: new Date('2026-12-01T10:00:00Z'), asksAgain: null };

describe('a grant link sent before the one link', () => {
  it('asks for an account that is not connected, whoever stopped it', () => {
    expect(whatALinkAsksOf(GRANT_LINK, account())).toBe('asks');
    expect(whatALinkAsksOf(GRANT_LINK, account({ stopped: true }))).toBe('asks');
    expect(whatALinkAsksOf({}, account({ stopped: true }))).toBe('asks');
  });

  it('asks nothing for one that is connected, unless the link names a migration of it', () => {
    expect(whatALinkAsksOf(GRANT_LINK, account({ granted: true }))).toBe('connected');
    expect(whatALinkAsksOf({ ...GRANT_LINK, asksAgain: [M2] }, account({ granted: true }))).toBe('connected');
    expect(whatALinkAsksOf({ ...GRANT_LINK, asksAgain: [M2] }, account({ granted: true, migrations: [M1, M2] }))).toBe('again');
  });
});

describe('the one link', () => {
  it('asks for an account never connected', () => {
    expect(whatALinkAsksOf(ONE_LINK, account())).toBe('asks');
    expect(aLinkAsksFor(ONE_LINK, account())).toBe(true);
  });

  it('holds back for one the person stopped themselves', () => {
    expect(whatALinkAsksOf(ONE_LINK, account({ stopped: true }))).toBe('stopped');
    expect(aLinkAsksFor(ONE_LINK, account({ stopped: true }))).toBe(false);
  });

  it('asks for it again once a member named it on the link', () => {
    expect(whatALinkAsksOf({ ...ONE_LINK, asksAgain: [M1] }, account({ stopped: true }))).toBe('asks');
    // Another migration's name on the link opens nothing for this account.
    expect(whatALinkAsksOf({ ...ONE_LINK, asksAgain: [M2] }, account({ stopped: true }))).toBe('stopped');
  });

  it('asks nothing for a connected account, and again for one a member named', () => {
    expect(whatALinkAsksOf(ONE_LINK, account({ granted: true }))).toBe('connected');
    expect(aLinkAsksFor(ONE_LINK, account({ granted: true }))).toBe(false);
    expect(whatALinkAsksOf({ ...ONE_LINK, asksAgain: [M1] }, account({ granted: true }))).toBe('again');
    expect(aLinkAsksFor({ ...ONE_LINK, asksAgain: [M1] }, account({ granted: true }))).toBe(true);
  });
});

// §8.4 (D4, the owner's answer (a)): a connection that stopped by itself is
// asked for again by the person's own link, for as long as its page lives.
describe('the one link, and a connection that stopped by itself', () => {
  it('asks for it again by itself, before the ask date and after it', () => {
    expect(whatALinkAsksOf(ONE_LINK, account({ granted: true, endedByItself: true }), NOW)).toBe('ended');
    expect(aLinkAsksFor(ONE_LINK, account({ granted: true, endedByItself: true }), NOW)).toBe(true);
    expect(whatALinkAsksOf(PAST_ITS_DATE, account({ granted: true, endedByItself: true }), NOW)).toBe('ended');
    expect(aLinkAsksFor(PAST_ITS_DATE, account({ granted: true, endedByItself: true }), NOW)).toBe(true);
  });

  it('is nothing a grant link sent before acts on', () => {
    expect(whatALinkAsksOf(GRANT_LINK, account({ granted: true, endedByItself: true }), NOW)).toBe('connected');
  });
});

describe('the one link, once its ask date has passed', () => {
  it('asks for nothing that was never connected: giving permission ends', () => {
    expect(theAskDatePassed(PAST_ITS_DATE, NOW)).toBe(true);
    expect(theAskDatePassed(ONE_LINK, NOW)).toBe(false);
    expect(theAskDatePassed(GRANT_LINK, NOW)).toBe(false);
    expect(whatALinkAsksOf(PAST_ITS_DATE, account(), NOW)).toBe('closed');
    expect(aLinkAsksFor(PAST_ITS_DATE, account(), NOW)).toBe(false);
  });

  it('no longer asks again for what a member named on it', () => {
    expect(whatALinkAsksOf({ ...PAST_ITS_DATE, asksAgain: [M1] }, account({ granted: true }), NOW)).toBe('connected');
    // And what the person stopped stays stopped.
    expect(whatALinkAsksOf({ ...PAST_ITS_DATE, asksAgain: [M1] }, account({ stopped: true }), NOW)).toBe('stopped');
  });
});

describe('what the card of a stopped account says', () => {
  it('is said in English, in Dutch with u and in Dutch with je, each in short sentences', () => {
    for (const text of [STOPPED_BY_YOU.en, STOPPED_BY_YOU.nl, STOPPED_BY_YOU.nlJe!, ASK_DATE_PASSED.en, ASK_DATE_PASSED.nl, ASK_DATE_PASSED.nlJe!]) {
      expect(text).not.toMatch(/[—–;]/);
      for (const sentence of text.split(/(?<=[.?])\s+/)) expect(sentence.split(/\s+/).length).toBeLessThanOrEqual(25);
    }
    expect(STOPPED_BY_YOU.nl).toMatch(/^U heeft /);
    expect(STOPPED_BY_YOU.nlJe).toMatch(/^Je hebt /);
    expect(STOPPED_BY_YOU.nlJe).not.toMatch(/\b[Uu]w?\b/);
  });
});
