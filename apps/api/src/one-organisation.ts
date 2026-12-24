// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * ONE ORGANISATION PER ACCOUNT, in the words a person reads (2026-12-23).
 *
 * A request says which organisation it acts on by a header, a claim, or the
 * subject's one membership (`resolveTenant`), and the web app sends neither of
 * the first two. So somebody in two organisations was refused by every
 * signed-in screen, in English, about a header they cannot send. Until the app
 * lets a person choose, no door gives an account a second organisation: each
 * asks inside the transaction that would write the membership, and answers
 * with this code.
 *
 *  - accepting an invitation, and taking up a granted organisation at sign-in:
 *    `acceptInvitation` and `claimRequestedMembership` (`middleware/auth.ts`),
 *    by the account. Since 2026-12-24 an invitation is accepted all the same
 *    by somebody whose own organisation holds nothing and nobody else: they
 *    leave it first (`own-organisation-gives-way.ts`);
 *  - granting an access request (`routes/access-requests.ts`), by the address,
 *    because the person has no account here yet;
 *  - a recommendation's code asks the same of the address in managed migration
 *    0066's function (0076 since, which leaves out a row waiting in a closed
 *    organisation, as the grant does), and keeps its own code and sentence
 *    (`already_in`, `GIFT_ALREADY_IN`).
 *
 * What the operator does when somebody writes to us is in
 * docs/operator-runbook.md, *Somebody in two organisations*.
 */

import type { Bilingual } from '@openmig/shared';

/** The refusal's code, at every door that would write a second membership. */
export const ALREADY_IN_AN_ORGANISATION = 'already_in_an_organisation';

/** To somebody who presses Join and is in an organisation already. Nothing was written. */
export const IN_ONE_ALREADY: Bilingual = {
  en:
    'Your account already belongs to an organisation, and for now an account can belong to only one. ' +
    'One that you closed counts until its data is deleted. ' +
    'Nothing was changed. Please contact us if you want to belong to this one instead.',
  nl:
    'Uw account hoort al bij een organisatie, en voorlopig kan een account maar bij één organisatie horen. ' +
    'Een organisatie die u hebt gesloten, telt mee tot de gegevens ervan zijn verwijderd. ' +
    'Er is niets gewijzigd. Neem contact met ons op als u in plaats daarvan bij deze organisatie wilt horen.',
};

/** To somebody who is in more than one already, on every screen that needs to know which. */
export const IN_MORE_THAN_ONE: Bilingual = {
  en:
    'Your account belongs to more than one organisation, and for now Ownpace cannot open any of them then. ' +
    'Please contact us, and tell us which one you want to keep.',
  nl:
    'Uw account hoort bij meer dan één organisatie, en voorlopig kan Ownpace er dan geen openen. ' +
    'Neem contact met ons op, en laat ons weten welke u wilt houden.',
};
