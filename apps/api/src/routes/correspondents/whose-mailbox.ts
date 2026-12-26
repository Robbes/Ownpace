// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHOSE MAILBOX A LIST OF WHO WRITES IS (workplan 0188 §4, D4; ADR-0056).
 *
 * Who writes to somebody says what they read, buy and belong to. That is
 * theirs alone, in a family too. So the list is only for the person signed
 * in, for their own mailbox: the migration is with the person they said they
 * are (`person.user_id`, ADR-0050's *This is me*).
 *
 * Decided here once, for every door of `routes/correspondents.ts`, as
 * `routes/migrations/whose-data.ts` decides what an owner's pages name. Three
 * things follow from the one comparison, and `whose-mailbox.unit.test.ts`
 * holds each:
 *
 *  - **No role opens it.** The function is not given a role, so an owner or
 *    an admin cannot read another member's list by being one.
 *  - **A mailbox with nobody is nobody's.** A migration that is with no
 *    person, or with a person who is no member, has no reader at all; the
 *    refusal says to say first which person you are.
 *  - **Not through a link.** A grant link's page and a progress link's page
 *    sign nobody in, so they have no viewer, and the routes behind them never
 *    reach these doors: every door here goes through `authenticate`.
 *
 * The comparison itself is `listIsYours` (`@openmig/shared`), which the
 * appliance asks too, with nobody signed in.
 */

import { listIsYours } from '@openmig/shared';

/** Is this mailbox the signed-in member's own? */
export function whoseMailbox(who: {
  /** The member who asks: the sign-in's subject. */
  readonly viewer: string | undefined;
  /** The member the migration's person is, or null where it is with nobody. */
  readonly personIsMember: string | null;
}): boolean {
  return listIsYours({ signedIn: true, viewer: who.viewer ?? null, personIsMember: who.personIsMember });
}
