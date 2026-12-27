// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A SIGN-IN THAT ENDED AT AN ACCOUNT: WHO ENDED IT, AND WHOSE PRESS MENDS IT
 * (workplan 0189 T2, F15).
 *
 * A migration whose sign-in ended said *Failed* on a person's card, in red,
 * with no reason and no way back. Google ends a sign-in after about seven days
 * while its application is in Testing, so every tester who leaves Google read
 * that word about once a week. The remedy stood three presses further, on the
 * migration's own page, in the smallest print.
 *
 * The card now says what happened and where it is mended
 * (`SignInEnded.tsx`). What it may say is read here, from the accounts list,
 * which already carries each migration's standing failure on the account it
 * happened at (`standingFailures`, workplan 0094 T5):
 *
 * | what the list says of this migration | who ended it | whose press |
 * |---|---|---|
 * | one account, named by the pass, and it is a Google account | Google | below |
 * | one account, named by the pass, of another provider | not said | below |
 * | that account's row has a button (*Reconnect*, *Replace credentials*) | | the member's, on Accounts |
 * | its person signed in to it through their link, so its row has none | | the person's, with a new link |
 * | no account, two accounts, or the pass could not tell the side | not said | not said: Accounts shows it |
 *
 * NEVER GUESSED (hard rule 9). A pass that could not tell the side puts its
 * failure on both accounts, and names neither. A migration from Google that
 * failed on an unknown side is not said to be Google's doing.
 *
 * `ended-account-sign-in.unit.test.ts` holds each row.
 */
import { wizardTypeForConnectionKind } from '@openmig/shared';
import type { ConnectionSummary } from './mapping-service.ts';

/** Whose press mends it. `unknown`: the Accounts page shows which account, and how. */
export type Mends =
  | { readonly by: 'member' }
  | { readonly by: 'person'; readonly personId: string; readonly name: string }
  | { readonly by: 'unknown' };

export interface EndedSignIn {
  /** The one account it ended at is a Google account: the sentence may name Google. */
  readonly byGoogle: boolean;
  readonly mends: Mends;
}

const NOT_KNOWN: EndedSignIn = { byGoogle: false, mends: { by: 'unknown' } };

/** Google's kinds, as the page where a person's link is made groups them (`isGoogleKind`). */
const isGoogle = (kind: string): boolean => {
  const type = wizardTypeForConnectionKind(kind);
  return type === 'gmail' || type.startsWith('google');
};

/**
 * What the card may say of `mappingId`'s ended sign-in, from the accounts
 * list. `accounts` is undefined while the list is not read, and where it could
 * not be.
 */
export function endedSignInOf(mappingId: string, accounts: readonly ConnectionSummary[] | undefined): EndedSignIn {
  const at = (accounts ?? []).filter((account) =>
    (account.standingFailures ?? []).some(
      (f) => f.mappingId === mappingId && f.category === 'auth_expired' && (f.side === 'source' || f.side === 'target'),
    ),
  );
  if (at.length !== 1) return NOT_KNOWN;
  const account = at[0]!;
  const theirs = account.connectedBy ?? account.waitingFor;
  return {
    byGoogle: isGoogle(account.kind),
    mends: theirs ? { by: 'person', personId: theirs.personId, name: theirs.name } : { by: 'member' },
  };
}
