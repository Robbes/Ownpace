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
 *  - **`again`**: connected, and asked for again all the same: a member made
 *    the link while every account was connected (managed migration 0036), so
 *    one of its migrations is named on the link until it is connected through
 *    it. A connection can stop working while its token is still held.
 *  - **`connected`**: nothing more is needed for it.
 *  - **`stopped`**: the person stopped it themselves, and THE ONE LINK holds
 *    back. §8.4 (D4, the owner's answer (a)): *"The person's own stop is never
 *    undone by a page that asks by itself."* The page lists the account with
 *    no button and says why; a press that names it is refused. A member's act
 *    opens it again: a new link, which names the account's migrations on it.
 *
 * A grant link sent before the one link asks as it always did: an account not
 * connected has its button, whoever stopped it. Nothing about a link already
 * in somebody's hands changes with this.
 */

import type { Bilingual } from '@openmig/shared';
import type { PersonGrantAccount } from './person-grant-subject.ts';

/** What of a link decides it: the one link has an ask date, and a link may name migrations to ask again. */
export interface AskingLink {
  readonly asksUntil?: Date | null;
  readonly asksAgain?: readonly string[] | null;
}

export type AskOfAnAccount = 'asks' | 'again' | 'connected' | 'stopped';

export function whatALinkAsksOf(
  link: AskingLink,
  account: Pick<PersonGrantAccount, 'granted' | 'stopped' | 'migrations'>,
): AskOfAnAccount {
  const named = account.migrations.some((m) => link.asksAgain?.includes(m.mappingId) ?? false);
  if (account.granted) return named ? 'again' : 'connected';
  if (link.asksUntil != null && account.stopped && !named) return 'stopped';
  return 'asks';
}

/** Whether the link can be pressed for this account now. */
export const aLinkAsksFor = (link: AskingLink, account: Parameters<typeof whatALinkAsksOf>[1]): boolean => {
  const ask = whatALinkAsksOf(link, account);
  return ask === 'asks' || ask === 'again';
};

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
