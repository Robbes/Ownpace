// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT A PERSON'S LINK ASKS OF ONE ACCOUNT (ADR-0035, amended 2026-12-29;
 * workplan 0176 T4, §8.4).
 *
 * One rule, read by the page that asks, by each route a button on it
 * presses, by the count the person's page is told, and by the ending. They
 * were three copies of `granted && !asksAgain`; a fourth would have had to
 * learn about a stop.
 *
 *  - **`asks`**: not connected. The page shows its button.
 *  - **`again`**: connected, and asked for again all the same: a member asked
 *    for it while every account was connected (managed migration 0036), so it
 *    is named on the link until it is connected through it. A connection can
 *    stop working while its token is still held.
 *  - **`ended`**: connected by the person, and the connection stopped by
 *    itself since. THE ONE LINK asks for it again by itself, for as long as
 *    its page lives: nobody has to make or send anything (§8.4, D4 (a)).
 *  - **`connected`**: nothing more is needed for it.
 *  - **`closed`**: not connected, and the one link's ask date has passed.
 *    Giving permission ends; a member opens it again.
 *  - **`stopped`**: the person stopped it themselves, and THE ONE LINK holds
 *    back. §8.4 (D4, the owner's answer (a)): *"The person's own stop is never
 *    undone by a page that asks by itself."* The page lists the account with
 *    no button and says why; a press that names it is refused. A member's act
 *    opens it again: a new link, or *Ask again*, which names the account on it.
 *
 * A grant link sent before the one link asks as it always did: an account not
 * connected has its button, whoever stopped it. Nothing about a link already
 * in somebody's hands changes with this.
 *
 * ## What a link names (2026-12-30)
 *
 * Each thing an account gives: its password, or its sign-in ({@link namesOf}).
 * Until then a link named the account's MIGRATIONS, and a migration has two
 * accounts. So the first of the two that was connected took the other off the
 * link, though it was asked for as well, and one the person had stopped had the
 * other asked for beside it, though that one was connected. And a typed password
 * took nothing off: the one link went on asking for it until its ask date.
 *
 * A link made before still names migrations, and is read as it was. The first
 * account connected through it writes the rest by their own names
 * ({@link whatALinkStillNames}).
 */

import { createHash } from 'node:crypto';
import { GRANTED_TARGET_FACES, type Bilingual } from '@openmig/shared';
import type { GrantWay } from '../grant-providers.ts';
import type { PersonGrantAccount } from './person-grant-subject.ts';

/** What of a link decides it: the one link has an ask date, and a link may name what a member asked for again. */
export interface AskingLink {
  readonly asksUntil?: Date | null;
  readonly asksAgain?: readonly string[] | null;
}

export type AskOfAnAccount = 'asks' | 'again' | 'ended' | 'connected' | 'stopped' | 'closed';

/** What of an account decides it. */
export type AskedAccount = Pick<PersonGrantAccount, 'ref' | 'way' | 'granted' | 'stopped' | 'endedByItself' | 'migrations'>;

/**
 * One thing an account gives, as the uuid a link's column holds
 * (`person_link.asks_again`): a hash of the card's ref and the way. The ref
 * alone would not do. A Cirrux account gives a password and then its Drive's
 * sign-in, on two cards with one ref.
 */
function nameOf(ref: string, way: GrantWay): string {
  const hex = createHash('sha256').update(`${ref}\u0000${way}`).digest('hex');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20, 32)].join('-');
}

/**
 * What a link names to ask for this account again. For a destination whose
 * sign-in is offered only once its password is stored (Cirrux Drive, workplan
 * 0174 §4.4), both: the sign-in has no card yet while the account is stopped,
 * and it would come back as one the person had stopped, with no button on it.
 */
export function namesOf(account: Pick<PersonGrantAccount, 'ref' | 'role' | 'way' | 'provider'>): string[] {
  const signsInNext =
    account.role === 'target' && account.way === 'password' && Object.hasOwn(GRANTED_TARGET_FACES, account.provider);
  return [nameOf(account.ref, account.way), ...(signsInNext ? [nameOf(account.ref, 'sign-in')] : [])];
}

/** Whether a member asked for this account again on the link: by its own name, or by a migration's on a link made before. */
function isNamed(link: AskingLink, account: AskedAccount): boolean {
  const names = link.asksAgain ?? [];
  return names.includes(nameOf(account.ref, account.way)) || account.migrations.some((m) => names.includes(m.mappingId));
}

/**
 * What the link still names once an account was connected through it: every
 * other one that was named, by its own name. `accounts` is read after the
 * account was stored, so a sign-in that its password has just brought is among
 * them. Null for a link on which nothing was asked for again.
 */
export function whatALinkStillNames(
  link: AskingLink,
  accounts: readonly PersonGrantAccount[],
  connected: (account: PersonGrantAccount) => boolean,
): string[] | null {
  if (link.asksAgain == null) return null;
  return [...new Set(accounts.filter((a) => a.ask.ok && isNamed(link, a) && !connected(a)).flatMap(namesOf))];
}

export function whatALinkAsksOf(link: AskingLink, account: AskedAccount, now: Date = new Date()): AskOfAnAccount {
  const theOneLink = link.asksUntil != null;
  // A grant link's own life is its door's to check; the one link asks until its date.
  const open = link.asksUntil == null || link.asksUntil.getTime() > now.getTime();
  // Named on the link by a member's act, which the ask date ends too.
  const named = open && isNamed(link, account);
  if (account.granted) {
    if (theOneLink && account.endedByItself) return 'ended';
    return named ? 'again' : 'connected';
  }
  if (theOneLink && account.stopped && !named) return 'stopped';
  return open ? 'asks' : 'closed';
}

/** Whether the link can be pressed for this account now. */
export const aLinkAsksFor = (link: AskingLink, account: AskedAccount, now: Date = new Date()): boolean => {
  const ask = whatALinkAsksOf(link, account, now);
  return ask === 'asks' || ask === 'again' || ask === 'ended';
};

/** Whether the one link's ask date has passed: it then shows only what it still asks for. */
export const theAskDatePassed = (link: AskingLink, now: Date = new Date()): boolean =>
  link.asksUntil != null && link.asksUntil.getTime() <= now.getTime();

/**
 * What the page says on the card of an account the person stopped, where a
 * button would be, and what a press that names it is answered with.
 */
export const STOPPED_BY_YOU: Bilingual = {
  en:
    'You stopped the copying for this account. This page asks nothing for it. ' +
    'Want to continue later? Ask the person who sent you the link.',
  nl:
    'U heeft het kopiëren voor dit account gestopt. Deze pagina vraagt er niets meer voor. ' +
    'Later toch verder? Vraag het de persoon die u de link stuurde.',
  nlJe:
    'Je hebt het kopiëren voor dit account gestopt. Deze pagina vraagt er niets meer voor. ' +
    'Later toch verder? Vraag het de persoon die je de link stuurde.',
};

/** What a press is answered with for an account never connected, once the one link's ask date has passed. */
export const ASK_DATE_PASSED: Bilingual = {
  en: 'The date to connect through this link has passed. Ask the person who sent you the link to ask again.',
  nl: 'De datum om via deze link te verbinden is voorbij. Vraag de persoon die u de link stuurde het opnieuw te vragen.',
  nlJe: 'De datum om via deze link te verbinden is voorbij. Vraag de persoon die je de link stuurde het opnieuw te vragen.',
};
