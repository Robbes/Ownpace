// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT A PERSON'S LINK ASKS OF ONE ACCOUNT, as a table (`what-a-link-asks.ts`;
 * workplan 0176 T4, §8.4). The page, the buttons' routes and the count the
 * person's page is told all read this one rule, so it is held here by itself:
 * the routes' own tests say what each does with the answer.
 */

import { describe, expect, it } from 'vitest';
import type { GrantRole, GrantWay, PersonGrantAccount } from './person-grant-subject.ts';
import {
  ASK_DATE_PASSED,
  STOPPED_BY_YOU,
  aLinkAsksFor,
  namesOf,
  theAskDatePassed,
  whatALinkAsksOf,
  whatALinkStillNames,
} from './what-a-link-asks.ts';

const M1 = '0176c401-0000-4000-8000-000000000001';
const M2 = '0176c401-0000-4000-8000-000000000002';
const account = (
  over: { ref?: string; way?: GrantWay; granted?: boolean; stopped?: boolean; endedByItself?: boolean; migrations?: string[] } = {},
) => ({
  ref: over.ref ?? 'the-ref-of-one-account',
  way: over.way ?? 'password',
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
/**
 * WHAT A LINK NAMES (2026-12-30). A migration has two accounts, so a link that
 * named migrations mixed them up; one made before still does, and is read as it
 * was until an account is connected through it.
 */
describe('what a link names to ask for an account again', () => {
  const card = (over: {
    ref: string;
    role?: GrantRole;
    way?: GrantWay;
    provider?: string;
    granted?: boolean;
    stopped?: boolean;
    asked?: boolean;
    migrations?: string[];
  }) =>
    ({
      ...account({ ...over }),
      role: over.role ?? 'target',
      provider: over.provider ?? 'nextcloud',
      ask: { ok: over.asked ?? true },
    }) as unknown as PersonGrantAccount;
  /** Anna's old mail and their new cloud: the two accounts of one migration. */
  const OLD_MAIL = card({ ref: 'old-mail', role: 'source', provider: 'imap', granted: true });
  const NEW_CLOUD = card({ ref: 'new-cloud', granted: true });
  const connected = (ref: string, way: GrantWay = 'password') => (a: PersonGrantAccount) => a.ref === ref && a.way === way;

  it('is a uuid, which its column holds, and another one for each account and each way in', () => {
    const names = [OLD_MAIL, NEW_CLOUD, card({ ref: 'new-cloud', way: 'sign-in' })].flatMap(namesOf);
    expect(new Set(names).size).toBe(3);
    for (const name of names) expect(name).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(namesOf(NEW_CLOUD)).toEqual(namesOf(card({ ref: 'new-cloud', stopped: true, migrations: [M2] })));
  });

  it('asks for the account it names, and not for the other account of the same migration', () => {
    const link = { ...ONE_LINK, asksAgain: namesOf(NEW_CLOUD) };
    expect(whatALinkAsksOf(link, NEW_CLOUD)).toBe('again');
    expect(whatALinkAsksOf(link, OLD_MAIL)).toBe('connected');
    expect(whatALinkAsksOf(link, card({ ref: 'new-cloud', stopped: true }))).toBe('asks');
  });

  it.each([
    ['by their own names', [...namesOf(OLD_MAIL), ...namesOf(NEW_CLOUD)]],
    ['by their migration, as a link made before does', [M1]],
  ])('keeps the second account of a migration once the first is connected: named %s', (_how, asksAgain) => {
    const link = { ...ONE_LINK, asksAgain };
    const left = whatALinkStillNames(link, [OLD_MAIL, NEW_CLOUD], connected('old-mail'));
    expect(left).toEqual(namesOf(NEW_CLOUD));
    expect(whatALinkAsksOf({ ...link, asksAgain: left }, OLD_MAIL)).toBe('connected');
    expect(whatALinkAsksOf({ ...link, asksAgain: left }, NEW_CLOUD)).toBe('again');
    expect(whatALinkStillNames({ ...link, asksAgain: left }, [OLD_MAIL, NEW_CLOUD], connected('new-cloud'))).toEqual([]);
  });

  it('names no account that was not asked for, nor one it cannot ask, and nothing on a link that asks nothing again', () => {
    const link = { ...ONE_LINK, asksAgain: namesOf(NEW_CLOUD) };
    expect(whatALinkStillNames(link, [OLD_MAIL, NEW_CLOUD], connected('old-mail'))).toEqual(namesOf(NEW_CLOUD));
    const two = { ...ONE_LINK, asksAgain: [...namesOf(OLD_MAIL), ...namesOf(NEW_CLOUD)] };
    const cannot = card({ ref: 'new-cloud', granted: true, asked: false });
    expect(whatALinkStillNames(two, [OLD_MAIL, cannot], connected('old-mail'))).toEqual([]);
    expect(whatALinkStillNames(ONE_LINK, [OLD_MAIL, NEW_CLOUD], connected('old-mail'))).toBeNull();
  });

  // A Cirrux account gives a password and then its Drive, which has no card
  // until the password is stored. Both are the person's to stop, at once.
  it.each([
    ['by its own names', (stopped: PersonGrantAccount) => namesOf(stopped)],
    ['by its migration, as a link made before does', () => [M1]],
  ])('still asks for a Drive after the password of an account they had stopped: named %s', (_how, names) => {
    const cirrux = { ref: 'cirrux', provider: 'cirrux' };
    const stopped = card({ ...cirrux, stopped: true });
    const link = { ...ONE_LINK, asksAgain: names(stopped) };
    expect(whatALinkAsksOf(link, stopped)).toBe('asks');
    // The password is typed. The Drive's card appears, and is held by the same stop.
    const password = card({ ...cirrux, granted: true });
    const drive = card({ ...cirrux, way: 'sign-in', stopped: true });
    const after = { ...link, asksAgain: whatALinkStillNames(link, [password, drive], connected('cirrux')) };
    expect(whatALinkAsksOf(after, password)).toBe('connected');
    expect(whatALinkAsksOf(after, drive)).toBe('asks');
    expect(whatALinkStillNames(after, [password, card({ ...cirrux, way: 'sign-in', granted: true })], connected('cirrux', 'sign-in'))).toEqual([]);
  });
});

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
