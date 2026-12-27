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
 * ## A dot alone gets a sentence of its own (2026-12-27)
 *
 * *Fam.Jansen*, *St.Jan* and *Gebr.Bakker* are names, written as many write
 * them, and each is refused: a dot between two words is how a domain is
 * written, and no rule here can tell *jansen* from an ending a domain has
 * without a list of every such ending, which grows. The one sentence for
 * every refusal named a web address, an e-mail address and a line break, and
 * whoever typed *Fam.Jansen* saw none of the three. So a name that is refused
 * for such a dot and for nothing else is told that, and what to do: put a
 * space after the dot (`ORGANISATION_NAME_DOT_SAID`). It is that case only
 * when the name with a space after every such dot is one the rule takes,
 * which comes down to whether it still fits the limit. The sentence is a
 * fixed one and repeats nothing of what was typed. The code every door
 * answers stays the same.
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
 * A web address by what marks one: `http://`, `www.`, or one letter or digit
 * before one of the endings a one-letter domain has.
 */
const A_WEB_ADDRESS_BY_ITS_MARK =
  /https?:\/\/|(?<![\p{L}\p{N}])www\.|(?<![\p{L}\p{N}-])[\p{L}\p{N}]\.(?:com|co|nl|org|net|io|eu)(?!\p{L})/iu;
/** A dot between two words of two characters or more, with letters after it: how a domain is written. */
const A_DOT_BETWEEN_WORDS = /[\p{L}\p{N}-]{2,}\.\p{L}{2,}/u;
/** Each such dot with the word before it, to put a space after. */
const EVERY_DOT_BETWEEN_WORDS = /([\p{L}\p{N}-]{2,}\.)(?=\p{L}{2,})/gu;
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

/**
 * What somebody reads whose name is refused for a dot between two words and
 * for nothing else: what the rule read, and what to do. A fixed sentence,
 * with an example of its own and nothing of what was typed.
 */
export const ORGANISATION_NAME_DOT_SAID: Bilingual = {
  en: 'A dot between two words is read as a web address. Put a space after the dot, as in "Fam. Jansen".',
  nl: 'Een punt tussen twee woorden wordt gelezen als een webadres. Zet een spatie na de punt, zoals in ‘Fam. Jansen’.',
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
    return refused(ORGANISATION_NAME_REFUSED_SAID);
  }
  const breaksAnother = breaksAnotherRule(typed);
  if (!breaksAnother && !A_DOT_BETWEEN_WORDS.test(typed)) return { ok: true, name: typed };
  // Refused. For a dot alone, and only then, the sentence that says what to
  // do. A space after each such dot takes away the one thing this name is
  // refused for and adds nothing another rule reads, so all that is left to
  // ask of the name it would be is whether it still fits. No expression
  // reads that name: the rule's tests hold that each one told is then taken.
  if (!breaksAnother) {
    const spaced = typed.replace(EVERY_DOT_BETWEEN_WORDS, '$1 ');
    if ([...spaced].length <= ORGANISATION_NAME_MAX_LENGTH) return refused(ORGANISATION_NAME_DOT_SAID);
  }
  return refused(ORGANISATION_NAME_REFUSED_SAID);
}

/** Every rule but the length and the dot between two words. Asked only of a name that is not too long. */
const breaksAnotherRule = (typed: string): boolean =>
  typed === '' ||
  NOBODY_SEES.test(typed) ||
  A_WEB_ADDRESS_BY_ITS_MARK.test(typed) ||
  A_MAIL_ADDRESS.test(typed) ||
  !A_LETTER_OR_DIGIT.test(typed);

const refused = (said: Bilingual): OrganisationNameVerdict => ({ ok: false, code: ORGANISATION_NAME_REFUSED, said });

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
