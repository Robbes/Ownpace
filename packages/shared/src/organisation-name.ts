// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT AN ORGANISATION MAY BE CALLED (the owner, 2026-12-25: *"Yes, and check
 * it in mail too"*; noted by the sweep of 2026-12-23, workplan 0006 §AH).
 *
 * An organisation's name is written by whoever asks for access, by its owner
 * or by the operator, and the invitation mail carries it to any address an
 * owner or admin names, from Ownpace's own sender. Free text there is a
 * sentence of somebody else's choosing in a mail of ours: a web address, an
 * address to write to, a second line.
 *
 * So a name is held to a shape where it is typed or changed
 * (`organisationNameFrom`), and read again where a mail would carry it to
 * somebody outside the organisation (`organisationNameForMail`). A name stored
 * before this rule, or made by a door that asked nobody (an organisation that
 * nobody named is called after its owner's address), is then left out of that
 * mail when it does not pass. Nothing stored is refused or rewritten.
 *
 * ## The shape
 *
 * - at most 80 characters;
 * - no line break, and no character that nobody sees: a control, a zero-width
 *   or a direction mark;
 * - no web address: `http://`, `www.`, or a dot between two words of two
 *   characters or more, which is how a domain is written and a name is not
 *   (*St. Maarten* has a space, *B.V.* has single letters, *Studio 2.0* has a
 *   digit after its dot). A domain of one letter is told by its ending alone,
 *   one of the few that such domains have (*x.com*), so that an initial
 *   written against a surname stays a name (*A.Jansen Bouw*);
 * - no e-mail address, whatever its domain looks like;
 * - at least one letter or digit.
 *
 * Everything else a name is written with stays: digits, `&`, `+`, brackets,
 * quotes, a slash, a comma.
 *
 * The member's own name, which a person's page shows, has a stricter shape of
 * its own (`sender.ts`): a person's name has no digit, and a company's may.
 *
 * ## Nothing reads a name that is too long (2026-12-25)
 *
 * Two of the expressions below take time that grows with the square of what
 * they read: the one for a mail address took half a second on 32,000
 * characters. A name is typed by anybody, at the door that asks for access
 * too. So a name that is too long is refused first, in a statement of its
 * own, and no expression reads more than the limit allows: two million
 * characters are refused in milliseconds. It stood as the second of six
 * conditions before, which held only for as long as nobody moved it. A
 * character can be two code units, so a name of more than twice the limit in
 * code units is refused without being counted.
 */

import type { Bilingual } from './link-holder-refusals.ts';

/** The longest name accepted, in characters as a person counts them. */
export const ORGANISATION_NAME_MAX_LENGTH = 80;

/** A control (a line break and a tab among them), a format character, or a line or paragraph separator. */
const NOBODY_SEES = /[\p{Cc}\p{Cf}\u2028\u2029]/u;
/**
 * `http://`, `www.`, a dot between two words of two characters or more with
 * letters after it, or one letter or digit before one of the endings a
 * one-letter domain has.
 */
const A_WEB_ADDRESS =
  /https?:\/\/|(?<![\p{L}\p{N}])www\.|[\p{L}\p{N}-]{2,}\.\p{L}{2,}|(?<![\p{L}\p{N}-])[\p{L}\p{N}]\.(?:com|co|nl|org|net|io|eu)(?!\p{L})/iu;
/** Something, an at sign, something with a dot in it. */
const A_MAIL_ADDRESS = /[^\s@]+@[^\s@]+\.[^\s@]+/u;
const A_LETTER_OR_DIGIT = /[\p{L}\p{N}]/u;

/** The code every door answers when a name is refused. */
export const ORGANISATION_NAME_REFUSED = 'organisation_name_refused';

/** What somebody reads who typed a name that cannot be one, in both languages. */
export const ORGANISATION_NAME_REFUSED_SAID: Bilingual = {
  en:
    `An organisation's name cannot contain a web address, an email address or a line break, ` +
    `and is at most ${ORGANISATION_NAME_MAX_LENGTH} characters. ` +
    'Write the name as people know it, for example "Family Jansen".',
  nl:
    `De naam van een organisatie mag geen webadres, e-mailadres of regeleinde bevatten ` +
    `en is hooguit ${ORGANISATION_NAME_MAX_LENGTH} tekens lang. ` +
    'Schrijf de naam zoals mensen die kennen, bijvoorbeeld ‘Familie Jansen’.',
};

export type OrganisationNameVerdict =
  | { readonly ok: true; readonly name: string }
  | { readonly ok: false; readonly code: typeof ORGANISATION_NAME_REFUSED; readonly said: Bilingual };

/**
 * What somebody typed, as the name to store, or why it cannot be one. Spaces
 * at its ends go and runs of spaces are folded; a line break inside is
 * refused, never folded, so nobody stores two lines as one. An empty name is
 * no name: a door where the name may be left out asks before it calls this.
 */
export function organisationNameFrom(input: string): OrganisationNameVerdict {
  const typed = input.trim().replace(/ {2,}/g, ' ');
  // Too long, before any expression reads it: by its code units alone, or by
  // its characters where those are worth counting (the header's last part).
  if (typed.length > 2 * ORGANISATION_NAME_MAX_LENGTH || [...typed].length > ORGANISATION_NAME_MAX_LENGTH) {
    return refused();
  }
  if (
    typed === '' ||
    NOBODY_SEES.test(typed) ||
    A_WEB_ADDRESS.test(typed) ||
    A_MAIL_ADDRESS.test(typed) ||
    !A_LETTER_OR_DIGIT.test(typed)
  ) {
    return refused();
  }
  return { ok: true, name: typed };
}

const refused = (): OrganisationNameVerdict => ({ ok: false, code: ORGANISATION_NAME_REFUSED, said: ORGANISATION_NAME_REFUSED_SAID });

/**
 * The name as a mail may carry it to somebody outside the organisation, or
 * null where what is stored would be refused today: read again when read,
 * as a sender's name and an organisation's number are.
 */
export function organisationNameForMail(stored: unknown): string | null {
  if (typeof stored !== 'string') return null;
  const verdict = organisationNameFrom(stored);
  return verdict.ok ? verdict.name : null;
}
