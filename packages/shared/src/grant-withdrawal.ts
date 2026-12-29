// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A GRANT TAKEN BACK (workplan 0108 T8 (c); the owner, 2026-09-23: *"C: yes,
 * after B. Also: if we cannot revoke at the sources, we do revoke/remove in our
 * system and tell the person that revokes."*).
 *
 * The person who granted a migration access through a link can take it back
 * from their progress page. The token is revoked at Google where Google will,
 * and deleted here whatever Google answers; the person is told which of the
 * two happened.
 *
 * What is written down here is what both sides of that are told, and the one
 * refusal every reader of the source meets afterwards: while a mapping's grant
 * is withdrawn, nothing reads the account, on that token or on any other
 * credential the connection holds. The person said no to being read; a pass
 * that fell back to the organisation's own credential would read them anyway,
 * and nobody would notice.
 */

import { isCredentialRefusal, type BilingualRefusal } from './credential-refusals.ts';
import { ACCOUNT_CLOSED, organisationClosedRefusal } from './organisation-closed.ts';

/**
 * What Google said when it was asked to revoke the token.
 *
 * `revoked` includes a token Google reports was already invalid: the state is
 * what matters (it does not work), and sending somebody to remove an access
 * that is not there wastes the one thing they came to do.
 */
export type WithdrawalAtGoogle = 'revoked' | 'not_confirmed';

/** The progress page's answer to a withdrawal. */
export interface GrantWithdrawal {
  /** When it was withdrawn here, which is also when nothing reads the account any more. */
  readonly withdrawnAt: string;
  readonly atGoogle: WithdrawalAtGoogle;
}

/**
 * The progress page's answer to removing a destination's password (workplan
 * 0174 §4.3). There is no provider to revoke a password at, so there is no
 * `atGoogle`: the page says to change it at the provider (§5.9).
 */
export interface DestinationWithdrawal {
  /** When it was removed here, which is also when nothing writes to the account any more. */
  readonly withdrawnAt: string;
  /** The destination's kind, for the sentence that names the provider. */
  readonly provider: string;
  /** A Cirrux Drive sign-in was removed with it. */
  readonly drive: boolean;
}

/** The refusal's code, as the routes and the builders say it. */
export const GRANT_WITHDRAWN = 'grant_withdrawn';

/** The day a withdrawal is named by: its UTC date, which reads the same in both languages. */
function day(at: Date): string {
  return at.toISOString().slice(0, 10);
}

/**
 * Why nothing reads a migration's source: the person took the grant back.
 *
 * Written for the OWNER, who is the one who can act on it: the pass's run
 * log, a preflight, and the refusals of Start and Sync now all say this. The
 * person being migrated reads their own sentence on the progress page.
 */
export function grantWithdrawnRefusal(at: Date): BilingualRefusal {
  return {
    code: GRANT_WITHDRAWN,
    fields: [],
    en:
      `The person being migrated withdrew their permission on ${day(at)}, so nothing reads ` +
      'their account. If they agree to continue, ask them again through their link, or send them a new one.',
    nl:
      `De persoon van wie het account is, heeft op ${day(at)} de toegang ingetrokken, dus er wordt ` +
      'niets meer uit het account gelezen. Is die persoon akkoord om verder te gaan? ' +
      'Vraag het dan opnieuw via de link van die persoon, of stuur een nieuwe.',
  };
}

/**
 * WHY A MIGRATION'S STORED ACCESS MAY NOT BE USED ANY MORE (2026-12-23): its
 * organisation was closed, or the person who gave the access took it back. In
 * the words a sync pass stops by (`PassHalt`). A count, a check and a
 * read-back ask it between their steps, whatever the migration's own state:
 * paused, which is where a migration not started yet is counted, is no reason
 * to stop one of them.
 */
export type AccessEnded =
  | { readonly because: 'organisation_closed' }
  | { readonly because: 'grant_withdrawn'; readonly at: Date };

/** What it is said with: the refusal every builder of a reader throws for the same reason. */
export function accessEndedRefusal(ended: AccessEnded): BilingualRefusal {
  return ended.because === 'grant_withdrawn'
    ? grantWithdrawnRefusal(ended.at)
    : organisationClosedRefusal({ closedAt: null, purgeAfter: null });
}

/**
 * Whether an error is that refusal. It is every data type's, never one's: a
 * loop over the data types stops at it rather than noting this one and going
 * on to the next.
 */
export function isAccessEndedRefusal(error: unknown): boolean {
  return isCredentialRefusal(error) && (error.refusal.code === ACCOUNT_CLOSED || error.refusal.code === GRANT_WITHDRAWN);
}
