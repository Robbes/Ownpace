// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A VERSION THE TESTER ACCEPTED (workplan 0139 T3).
 *
 * When somebody creates their account, the app shows the Alpha conditions, the
 * privacy policy and the terms, each with its version number, and records which
 * version of each they accepted (terms §1, Alpha conditions §2, privacy §4.4).
 * The number the app asks for is a constant, `LEGAL_VERSIONS` in
 * `packages/managed/src/legal-versions.ts`, because nothing in `apps/` or
 * `packages/` may import `site/legal/` (its README). So two places say which
 * version is current: the text's own *Version* line, and the constant.
 *
 * If a text's number changes and the constant does not, the screen goes on
 * asking for the old number, the record says the tester accepted a version
 * they never read, and nobody is asked again, which is the one thing the
 * record exists to show. This guard fails until the two agree.
 *
 * ## How a draft line compares, and why a draft is asked for by nobody
 *
 * By its number: `**Version:** 1.2 (draft — not yet published)` is version
 * 1.2. The constant is the number alone, in the shape the table's CHECK holds
 * (`1`, `1.2`, `1.2.3`), and never carries the draft words. But the draft
 * words are not nothing (review of 2026-09-29). The owner's final-text pull
 * request drops them and keeps the number (the legal README, *What a final
 * Version line looks like*), and the text may change before then. A tester
 * who accepted draft 1.2 would be recorded as having accepted final 1.2, a
 * text they never read, and never be asked again. So `LEGAL_DRAFTS` says which
 * texts are drafts, this guard holds it to the *Version* lines as the site
 * build reads them (`DRAFT_WORDS`), and while any text is a draft the API asks
 * nobody and records nothing (`acceptanceAsked` in
 * `apps/api/src/conditions-not-accepted.ts`).
 *
 * ## The words a tester accepted, pinned to their number
 *
 * Once no text is a draft, the app asks, and from the first acceptance on a
 * text that changes must get a new number, or the record says somebody
 * accepted words they never saw. The owner's rule for the Alpha conditions
 * says the same (alpha-version-number (a): *"every change after that gets a
 * new number"*). So every final text is pinned: `ACCEPTED_WORDS` holds a
 * digest of its words under its number, outside the HTML comments (the
 * lawyer's briefings may change freely) and with runs of white space counted
 * as one. A final text whose words change under the same number fails here:
 * give the text a new number, change `LEGAL_VERSIONS`, and pin the new words
 * under the new number.
 *
 * Until the launch on 2026-12-22 a pin also changed under its number, while
 * some text was still a draft, since the API then asks nobody, or on the
 * owner's word that no tester had accepted any version (alpha-version-number
 * (a); the comments beside the pins record each).
 *
 * ## Since the launch, a number is kept only on the owner's recorded decision
 *
 * On 2026-12-23 privacy §5 changed under 1.0. The owner had decided to keep the
 * number, and a comment beside the pin said so; had they not, nothing would
 * have asked. Now it does, whoever has accepted what: words that are not the
 * first under their number (`FIRST_WORDS`; for 1.0, the words at the launch)
 * need a decision in a field of the pin's own, `kept`: that the owner decided,
 * on which day, and the file it is written in. That file names these words
 * beside the day, by the start of their digest, so the next change cannot stand
 * on a decision made for this one.
 *
 * ## What it reads
 *
 * Each document's English and Dutch file, through the site build's own
 * `versionLineOf` (outside HTML comments, where the lawyer's briefings quote
 * old lines on purpose), in a child process because the build refuses to load
 * without `OWNPACE_APP_URL`. And the build's `SOURCE`, so every accepted text
 * is a page the site writes, under the key the app links it by
 * (`apps/web/src/services/legal-links.ts`).
 *
 * ## Where each text stands, in the legal README
 *
 * The legal README's table says each text's number and the day it was last
 * updated, and lists every edit in place by its day. On `main` at `4f0c0cde`
 * the privacy row still said 2026-12-06, while the text said 2026-12-08, and
 * named no edit of 2026-12-08 or of 2026-11-29: each edit changed the text and
 * its pin, and the table was left behind. So this guard reads the table too:
 * its *Version* cell is the number and the *Last updated* date of both files,
 * and its row names that date.
 *
 * ## What changed is said with a new number, and not for an edit in place
 *
 * From 2026-12-29 each text listed, under its *Last updated* line, the days
 * since the launch on which its words had changed (workplan 0189 T18, small
 * finding o). The owner took those lists out on 2026-12-30: *"Haal ook het
 * noemen van de oudere wijzigingen weg, zodat die er alleen bij komen bij
 * versie wijzigingen."* So while a text has its first number, nothing under its
 * header says what changed, in either language. The *Last updated* line still
 * says the day, the README's row says what changed on it, and the file's history
 * on GitHub has the words, where privacy §13 sends a reader.
 *
 * A text that takes a new number says there what changed, in both languages: a
 * line for each number after the first, oldest first, with the day that number
 * came, `- **1.1, 2027-01-15.** ...`. This guard holds both halves, so a new
 * number cannot come without its line.
 */

import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LEGAL = join(REPO_ROOT, 'site', 'legal');

/** Each accepted document's files, English first. The Dutch one is read too. */
const FILES = {
  alpha: ['alpha.md', 'alpha.nl.md'],
  privacy: ['privacy.md', 'privacy.nl.md'],
  terms: ['terms.md', 'terms.nl.md'],
} as const;

/** The launch. From this day on, words that change under their number need the owner's `kept`. */
const LAUNCH = '2026-12-22';

/** How much of a digest names a text's words where a person reads it: its first characters. */
const NAMED_BY = 12;

/** A final text's words under its number, and the owner's decision to keep that number for them. */
interface Pin {
  /** The digest `wordsOf` gives. */
  readonly words: string;
  /** Needed once the words are no longer the first ones under this number (`FIRST_WORDS`). */
  readonly kept?: {
    readonly by: 'the owner';
    /** The day the owner decided. */
    readonly on: string;
    /** The file it is written in: one paragraph names that day and these words, by `NAMED_BY`. */
    readonly where: string;
  };
}

/**
 * The first words of each number a tester can accept: for 1.0 the words at the launch, for a later
 * number the words it was first final with. Never changed. Named short, so that replacing a pin's
 * digest below does not move them.
 */
const FIRST_WORDS: Readonly<Record<string, string>> = {
  'alpha.md@1.0': '517a714b6059',
  'alpha.nl.md@1.0': '3857bb59704e',
  'privacy.md@1.0': 'f6ee0d962294',
  'privacy.nl.md@1.0': '42a10e7f3fa5',
  'terms.md@1.0': 'c51009e68216',
  'terms.nl.md@1.0': '95a253c3d06c',
};

/**
 * The words of each final text, as a tester accepts them under its number: a
 * sha256 of the file outside its HTML comments, white space collapsed
 * (`wordsOf`). A draft needs none. Words that change take a new number, or the
 * owner's decision to keep it, in the pin's `kept` (the header says why).
 */
const ACCEPTED_WORDS: Readonly<Record<string, Pin>> = {
  // The Last updated line is part of the words, in all six files: moving it to the merge day means
  // pinning all six again, in the owner's final-text pull request (0139), before it merges.
  //
  // Re-pinned under 1.0 on 2026-09-29 (the Dutch says migratie, 0152 D6) and again on 2026-10-05,
  // in that pull request: §8's "change or remove an owner or an invitation as owner" and §10's
  // closing said as the code does it. Both times privacy and terms were still drafts, so the API
  // asked nobody and nobody can have accepted 1.0.
  //
  // Pinned a third time on 2026-10-07, in this pull request, the day it merges: the Last updated
  // line moved to the merge day (the files' own briefing), and merging main's #1537 — billing in
  // advance, §7 and §8 — changed the terms' words under 1.3. All six are pinned together, as the
  // header's note requires. No tester has accepted any of these numbers: privacy and terms carried
  // their draft markers until this pull request, and the API asks nobody while any text is a draft.
  //
  // RESTARTED AT 1.0 on 2026-10-14 (the owner: "go on the 1.0 reset"). Privacy had been final as
  // 1.2 to 1.5 and the terms as 1.3 to 1.6, and their pins stood here, but no tester had accepted
  // any of them: the Alpha had not opened, and only the owner's own accounts and test accounts
  // hold acceptances. No acceptance anywhere records privacy 1.0 or terms 1.0 (the screen began at
  // 1.2 and 1.3, managed 0032), and the app compares the number for equality, so every older
  // acceptance is simply asked again. A restart is made only before any tester has accepted
  // (the header says so). The older pins are in git, with the texts.
  //
  // RE-PINNED UNDER 1.0 on 2026-10-21 (the owner: "no-one accepted the terms so far, so keep them
  // on version 1.0"): the words the owner approved on 2026-10-19 (#1639, alpha §6 and §8, terms
  // §2, privacy §3 to §10), which #1639 pinned under 1.1. No tester had accepted any version, so the
  // number goes back to 1.0, edited in place, as alpha-version-number (a) says until the first
  // tester accepts, and the 1.1 pins go. An acceptance of 1.1 asks again; one of 1.0 recorded
  // before these words reached a stack counts for them, and only the owner's own and test
  // accounts can hold one.
  //
  // PRIVACY RE-PINNED UNDER 1.0 on 2026-11-22 (the owner, verbatim: "Option A, but keep the policy
  // on 1.0, since no tester has yet accepted it"): §9's Server logs row has the background tasks
  // follow the app's rule, at each update of the service, because alpha.16 runs them as processes
  // in one long-lived worker container instead of a container per run (ADR-0054, workplan 0167),
  // and the Last updated line moved to 2026-11-22, in both languages. No tester had accepted any
  // version, so the number stays 1.0, edited in place, as on 2026-10-14 and 2026-10-21. Only the
  // two privacy pins move; the alpha and terms texts are unchanged. As on 2026-10-21, an acceptance
  // of 1.0 recorded before these words reach a stack counts for them, and only the owner's own and
  // test accounts can hold one.
  // PRIVACY RE-PINNED UNDER 1.0 again on 2026-11-23 (the owner, 2026-11-22, of workplan 0168's D8,
  // verbatim: "1.0 ok"): §4.6 gains the addresses that change and §9 a row for them, for a new
  // address for one you cannot take along (ADR-0055, workplan 0168), and the Last updated line
  // moved to 2026-11-23, in both languages. Re-pinned once more the same day, under the same word,
  // after the review: those lines now name everything the change keeps (whose address it is, and
  // who added, confirmed and applied it) and the tasks it reaches; that who added, confirmed, sent
  // back or deleted a change stays in the audit log under a reference that is not the address; and
  // that a person's progress link also shows the new address set up for them. No tester had
  // accepted any version, so the number stays 1.0, edited in place, as on 2026-10-14, 2026-10-21
  // and 2026-11-22. Only the two privacy pins move. As before, an acceptance of 1.0 recorded before
  // these words reach a stack counts for them, and only the owner's own and test accounts can hold
  // one. From the first tester's acceptance on, a change of words takes a new number (1.1); the
  // pins of earlier words are in git, with the texts.
  // PRIVACY RE-PINNED UNDER 1.0 once more on 2026-11-23 (the owner, verbatim: "it stays version
  // 1.0: ok"): §4.5's last lines say a request for access, and our decision on it, are logged by
  // the request's reference, not by the address it gives (the log does so since #2077), and that
  // the sign-in service logs the address a person registers with when they arrive from the mail
  // that grants them access. No tester had accepted any version, so the number stays 1.0, edited
  // in place, as on 2026-10-14, 2026-10-21, 2026-11-22 and earlier on 2026-11-23. Only the two
  // privacy pins move. As before, an acceptance of 1.0 recorded before these words reach a stack
  // counts for them, and only the owner's own and test accounts can hold one.
  // TERMS AND ALPHA RE-PINNED UNDER 1.0 on 2026-11-25 (the owner, of workplan 0173's Q4,
  // verbatim: "terms or the privacy policy: no one but me accepted then, so change them and stay
  // on 1.0"): alpha.21 removes the switch for deleting by hand (ADR-0024 gate 1, workplan 0173
  // §10). Terms §2's first bullet says nothing is deleted at the target unless the customer
  // approves it on the migration's Deletions page, each deletion or a list after one confirmation
  // that names how many. On the owner's read of the Dutch the same day, the Dutch terms say
  // bestemming for the target throughout, where they said doel ("All 8: yes");
  // alpha §8's list of what an admin cannot do loses deleting by hand. The
  // Last updated line moved to 2026-11-25 in those four files. No tester had accepted any
  // version, so the numbers stay 1.0, edited in place, as on 2026-10-14, 2026-10-21, 2026-11-22
  // and 2026-11-23. Only the alpha and terms pins move; privacy is unchanged. As before, an
  // acceptance of 1.0 recorded before these words reach a stack counts for them, and only the
  // owner's own and test accounts can hold one.
  // PRIVACY AND TERMS RE-PINNED UNDER 1.0 on 2026-11-25 (the owner, of workplan 0174's D8,
  // verbatim: "terms or the privacy policy: no one but me accepted then, so change them and stay
  // on 1.0"): from alpha.21 a grant link can ask a person to type their own password (workplan
  // 0174, ADR-0035's amendment of 2026-11-25). Privacy §4.1's first sentence names a password and
  // who can type it, §4.6's family-member bullet says what is done with a password typed on the
  // grant page, and §9 gains a row for the count of wrong tries; the Dutch privacy policy says
  // bestemming for the target where it said doel, as the Dutch terms do, and keeps Doel as a
  // purpose. Terms §5 gains one sentence: a grant link that asks for a password names the person's
  // own provider's server. The Last updated line moved to 2026-11-25 in those four files. No tester
  // had accepted any version, so the numbers stay 1.0, edited in place, as on 2026-10-14,
  // 2026-10-21, 2026-11-22 and 2026-11-23. Only the privacy and terms pins move; alpha is
  // unchanged. As before, an acceptance of 1.0 recorded before these words reach a stack counts
  // for them, and only the owner's own and test accounts can hold one. Pinned again the same day
  // after the owner's read of the Dutch ("all ok, advice yes"): §4.6 tries the password "with the
  // server the page names", not "once", as every press is one try of five; and a password the
  // person typed is withdrawn on their progress page for a source and a destination alike, as the
  // grant-link branch builds it (0174 §4.3).
  // The terms' pins are of both changes together: workplan 0173's §2 (#2158, merged first) and this
  // §5, recomputed on the merged files.
  // PRIVACY RE-PINNED UNDER 1.0 on 2026-11-29 (the owner, verbatim: "§9: ok", then "approve the
  // alpha's legal texts, keep it version 1.0, today."): §9 gains a row for the notice of a request
  // for access we granted and our answer, and the copy of an invitation, in the support mailbox,
  // kept until the end of the Alpha and 6 months more: the owner's rule for the list of testers
  // (workplan 0134 T4). The Last updated line moved to 2026-11-29, in both languages. No tester had
  // accepted any version, so the number stays 1.0, edited in place, as on 2026-10-14, 2026-10-21,
  // 2026-11-22, 2026-11-23 and 2026-11-25. Only the two privacy pins move. As before, an acceptance
  // of 1.0 recorded before these words reach a stack counts for them, and only the owner's own and
  // test accounts can hold one.
  // PRIVACY RE-PINNED UNDER 1.0 on 2026-12-06 (the owner, verbatim: "We have no users yet, so text
  // versioning stayes 1.0"): §11 gains a line, after the certificate sentence, that connections to
  // Microsoft Graph and Microsoft's sign-in, to Google and to Dropbox use TLS 1.3 or are refused
  // before anything is sent, and that every test of a connection shows the TLS version each of its
  // connections used (workplan 0185 T2, ADR-0037's floors built). The Last updated line moved to 2026-12-06, in both languages. Only
  // the two privacy pins move.
  // ALL SIX RE-PINNED UNDER 1.0 on 2026-12-19 (the owner, that day, asked whether to approve the
  // texts as they read and whether four parked wording changes go in now or after the lawyer,
  // verbatim: "D: yes and now"; workplan 0139's Status). Alpha §1 says private individuals, with
  // their own accounts or those of family and acquaintances they help (workplan 0176 D19). Privacy
  // §4.4's Gifts is Recommendations, a code letting its person in at once, with §5's and §9's rows
  // and §5's sentence on automated decisions (workplan 0177 T7); §3 cites alpha §1; §4.6 keeps how
  // a person's own pages speak to them and says what they show of the member who sent the link
  // (workplan 0176 T10). The Dutch terms name the free plan Gratis in §6 and §8 (workplan 0180 L2).
  // The Last updated line moved to 2026-12-19 in all six files. No tester had accepted any
  // version, so the numbers stay 1.0, edited in place, as on every date above. As before, an
  // acceptance of 1.0 recorded before these words reach a stack counts for them, and only the
  // owner's own and test accounts can hold one. four-changes-that-waited-for-the-lawyer holds the
  // new words and refuses the old ones.
  // ALL SIX RE-PINNED UNDER 1.0 on 2026-12-24, on the owner's "yes to all" that day to three lines
  // asked with their words: ten wrong codes lock a sign-in account as ten wrong passwords do (privacy
  // §4.4, §5, §9), the sign-in service logs the address of who comes from an invitation too (privacy
  // §4.5), and an owner can close the organisation in the app (Alpha §10, terms §11). Workplan
  // 0139's Status has the day and these words; the Last updated line moved to it in all six files.
  // ALL SIX RE-PINNED UNDER 1.0 on 2026-12-29, for a list under the Last updated line (workplan
  // 0189 T18, small finding o). Since the launch the privacy policy had changed under 1.0 on five
  // days, the terms on two and the Alpha conditions on one, and no page said so. Put to the owner
  // as three small findings of the review that needed a yes, the third being a dated line of what
  // changed under the Last updated line of the legal texts, the owner answered: "18: yes to each".
  // Each text now lists those days there, with what changed, and a line for the list's own day,
  // in both languages; no section changed. The Last updated line moved to 2026-12-29 in the terms
  // and the Alpha conditions; the privacy policy's read that day already. Workplan 0139's Status
  // has the day and these words. The last cases of this file hold each list to the README's row.
  // ALL SIX RE-PINNED UNDER 1.0 on 2026-12-29 once more, for the word of the one link (workplan
  // 0176 T10, §14 and §22.4). Since that day a member makes one link for a person, which asks and
  // is afterwards that person's own page (#2655, #2656), and the screens, the guides and the site
  // call it a link (#2657). The legal texts still said grant link and progress link. Three
  // proposals stood at the foot of #2657, each sentence old beside new. Asked "Change the three
  // legal texts as proposed at the foot of #2657?", the owner answered: "Yes", and, asked whether
  // that was their own yes, to build after alpha.54: "yes". Privacy §4.1, §4.5, §4.6, §6, §9's
  // table and §12, terms §5 and Alpha §9 and §10 say "a link" / "een link". Privacy §4.6 says
  // that the same link is afterwards the person's own page, for ninety days from the day it is
  // made or longer if the member extends it, that it asks for an account again when a connection
  // stops by itself, and that the day until which it asks is kept. Alpha §8 says which link to
  // send to somebody who wants to follow a migration. Two things differ from what the owner
  // read, and the pull request says each apart: privacy §12's sentence is a ninth that says the
  // same word, and §8 names the person where the proposal said "that person's link". Each list
  // under a header says it in its line for that day. Workplan 0139's Status has the day and
  // these words.
  // ALL SIX RE-PINNED UNDER 1.0 on 2026-12-30, without those lists (workplan 0189 T18, small finding
  // o). The owner, the day after they came: "Haal ook het noemen van de oudere wijzigingen weg, zodat
  // die er alleen bij komen bij versie wijzigingen." The list of what changed since the launch is out
  // of the three texts, in both languages, and no section changed. The Last updated line moved to
  // 2026-12-30 in the privacy policy and the Alpha conditions; the terms' read that day already, for
  // the sentence below. A text says what changed when its number does, and the header of this file has
  // the shape. Workplan 0139's Status has the day and these words.
  // ALL SIX RE-PINNED UNDER 1.0 on 2027-01-02, for one sentence in each text (workplan 0190). From
  // 0.2.0-alpha.63 on a migration can start over, which takes its copies out of the new account after
  // one confirmation that names how many. §2 of the terms named two places where something is removed
  // there, and names this one too. §4.2 of the privacy policy lists what is kept with a migration, and
  // has which folders, calendars, address books and task lists we made as well: only those go, where they
  // are empty. And §8 of the Alpha conditions lists what an admin cannot do, and only an owner can have a
  // migration start over. Asked "May I change these three sentences in the terms, the privacy policy and
  // the Alpha conditions, in Dutch and English, and keep version 1.0?", with each sentence written out,
  // the owner answered: "Yes". Workplan 0139's Status has the day and these words.
  'alpha.md@1.0': {
    words: '4264982dbe0fcd3bb346982ff99a78ba1ad8eacd2775b2b48bc955229307dcd0',
    kept: { by: 'the owner', on: '2027-01-02', where: 'docs/workplans/0139-the-legal-gate-for-the-alpha.md' },
  },
  'alpha.nl.md@1.0': {
    words: 'bc173bfd2416f36ce40f91552d0af8d6dbeaf0ec7a0379b74f3aa2282df385a0',
    kept: { by: 'the owner', on: '2027-01-02', where: 'docs/workplans/0139-the-legal-gate-for-the-alpha.md' },
  },
  // PRIVACY RE-PINNED UNDER 1.0 AGAIN on 2026-11-25, for alpha.21's gift invitations (workplan
  // 0172; the owner's read of the gift's privacy sentence, verbatim: "ok, I take your advice"):
  // §4.4 ends with Gifts (Cadeaus): what is kept of a gift, and nothing of the person it is for;
  // §9 gains a row, a gift kept until the giver's organisation is deleted. Only the privacy pins
  // move; the terms and the Alpha conditions are unchanged. Pinned again the same evening, on the
  // owner's answers to two additions advised for the gift (each verbatim "Ok"): Gifts (Cadeaus)
  // says that a declined request gives the gift back, so the giver can tell, and §5 gains a row
  // for a gift, its purpose and its lawful basis.
  // PRIVACY RE-PINNED UNDER 1.0 on 2026-12-08 (the owner, 2026-12-06, verbatim: "We have no users
  // yet, so text versioning stayes 1.0"; "4 yes" to workplan 0177's T9; and, on reading these
  // sentences on 2026-12-08, "2360: ok"): §4.4's Gifts (Cadeaus) gains one sentence, that whoever
  // types a code sees the giver's name, if the giver gave one, on that page and in the email that
  // lets them in, and §5's row for a gift gains that purpose. The Last updated line moved to
  // 2026-12-08, in both languages. Only the two privacy pins move.
  // Re-pinned on 2026-12-19 with the other four (the comment above the alpha pins), and again
  // the same day when the owner dropped #2198's sentence that a declined request with a code lets
  // the giver recommend someone else (verbatim: "drop the §4.4 sentence"), in both languages.
  // Re-pinned on 2026-12-21, in both languages, when the owner, having read the new Dutch, had §5's
  // "een mens" become "een medewerker" (verbatim: "change 'mens' into 'medewerker'. Other texts: ok,
  // go with that."). Nobody had accepted any version.
  // Re-pinned on 2026-12-23, in both languages, for workplan 0158 T2, on the owner's word that day
  // ("1: yes" to §5's new paragraph, and "2: no, keep 1.0"): §5 says that the app keeps the sign-in
  // in one cookie of its own, `__Host-ownpace-session`, and only the language and a few choices in
  // the browser's storage; the Last updated line moved to 2026-12-23, in both languages.
  // Re-pinned on 2026-12-24 with the other four (the comment above the alpha pins).
  // And once more the same day, on the owner's "Yes, add" to the words: the count keeps whose a
  // calendar is that somebody else shares with the account (§4.3, §4.6; workplan 0171 T6), in both
  // languages.
  // PRIVACY RE-PINNED UNDER 1.0 on 2026-12-26, for the list of who writes to a mailbox (workplan
  // 0188, ADR-0056): a new §4.7, and lines in §2, §4.6, §5, §6, §9 and §10, in both languages, as
  // drafted in 0188 §5.3 and read by the owner (2026-12-26, verbatim: "Privacy words are fine").
  // The number stays 1.0 with no new acceptance step: the owner decided so for this change on
  // 2026-12-25 (0188 §10 D9: nobody has accepted the present version yet), and said it again on
  // 2026-12-26, asked whether to open this pull request with the policy at 1.0 (verbatim: "yes,
  // open the privacy PR, keep 1.0"). Workplan 0188's Status has the day and these words; the Last
  // updated line moved to 2026-12-26 in both files. Only the two privacy pins move.
  // PRIVACY AND TERMS RE-PINNED UNDER 1.0 on 2026-12-28, for one English word (workplan 0189 T8).
  // English had three words for what the Dutch calls a pakket: tier in the terms and in the app,
  // package in this policy and on the request form, and plan on the pricing page. The owner chose
  // plan (verbatim: "Pick English word for 'pakket': plan") and, asked whether the site and the
  // conditions say it too, answered: "Yes, site and conditions as well. Keep all on 1.0 though."
  // Privacy §4.4 says "the plan you had in mind" and "the organisation and plan you named", where
  // it said package. Terms §5, §6, §7 and §8 say plan where they said tier, eleven times. No
  // sentence says another thing than it did. The Dutch said pakket all along: its two files move
  // only their Last updated line, to 2026-12-28 with the English. Workplan 0189 has the day and
  // these words; the Alpha conditions hold neither word and are unchanged.
  // PRIVACY RE-PINNED UNDER 1.0 on 2026-12-28 once more, for one sentence (workplan 0139). Under
  // its contact address the policy said "A person reads what arrives there." and "Een mens leest
  // wat daar binnenkomt." The owner had the same words taken out of the mail that says no, the
  // recommendation card, the page after a request and the accessibility page that day, was asked
  // about this policy, and answered: "Yes, remove it from both", and of the number: "Privacy
  // policy stays on 1.0". The sentence is out in both languages. The five working days and the
  // GDPR's one month stay, and so does the Last updated line, which read 2026-12-28 already.
  // Workplan 0139 has the day and these words. Only the two privacy pins move; the terms' pins
  // of the same day still point at workplan 0189.
  // PRIVACY RE-PINNED UNDER 1.0 on 2026-12-29, for one line (workplan 0139). §4.6 said that the
  // pages of the people a member sends a link to show the name and phone number the member gave
  // "under Team & organisation". The form that makes a link asks for the name too since workplan
  // 0176, and for the number since 2026-12-29 (workplan 0189 T15), saved in the same place and
  // shown on the same pages. The line now says "under Team & organisation or where you make a
  // link" and "bij Team & organisatie of waar u een link maakt". The owner was shown the line as
  // it was and as proposed, in both languages, to be changed in place under 1.0, and answered:
  // "The privacy policy sentence: ok". The Last updated line moved to 2026-12-29 in both
  // languages. Workplan 0139 has the day and these words.
  // Re-pinned on 2026-12-29 once more, with the other four (the comment above the alpha pins).
  // PRIVACY RE-PINNED UNDER 1.0 on 2026-12-29 a fourth time, for one sentence (workplan 0176 T4).
  // One link asks a person to connect their accounts and is afterwards their page. While it asks,
  // it shows the account's address and who sent it, which §7 did not say of a link that also
  // shows progress. It was the third of three points put to the owner, who answered:
  // "2 and 3: Add those both in the alpha". The list
  // under the header says so in its line for that day. Workplan 0139 has the day and these words.
  // PRIVACY RE-PINNED UNDER 1.0 on 2026-12-29 a third time, for one sentence (workplan 0189 T18,
  // small finding i). §4.6 said that everybody you invite gets a mail that says who invited them.
  // Since that day the page where they answer says it too. The review proposed "The page where
  // they answer says it too." / "Op de pagina waar ze antwoorden staat het ook.", and the owner
  // answered: "Yes, start the run, merge 2646 and add the sentence". The list under the header
  // says so in its line for that day. Workplan 0139 has the day and these words.
  // Re-pinned on 2026-12-29 a fifth time, with the other four (the comment above the alpha pins).
  // And on 2026-12-30 with the other four, without the list (the same comment).
  // And on 2027-01-02 with the other four, for §4.2 (the comment above the alpha pins).
  'privacy.md@1.0': {
    words: 'a0eb93b9ec534932fac35f10945befe00bc7b09a4f4de15e6a8b313b5220c4b1',
    kept: { by: 'the owner', on: '2027-01-02', where: 'docs/workplans/0139-the-legal-gate-for-the-alpha.md' },
  },
  'privacy.nl.md@1.0': {
    words: '4f03eb7d00a3bd1d4ac615e2e81cb51a83de6d52a90969d420ab7fd35040208a',
    kept: { by: 'the owner', on: '2027-01-02', where: 'docs/workplans/0139-the-legal-gate-for-the-alpha.md' },
  },
  // TERMS RE-PINNED UNDER 1.0 on 2026-12-06 (the owner, verbatim: "We have no users yet, so text
  // versioning stayes 1.0"): plans are counted in people since ADR-0014's amendment of 2026-12-06,
  // each person counting for 12 migrations at the same time, so §6's Free bullet says "for one
  // person, 12 migrations at the same time and up to 150 GB" / "voor één persoon, 12 migraties
  // tegelijk en tot 150 GB", where it said six / zes. The Last updated line moved to 2026-12-06,
  // in both languages. No tester had accepted any version, so the number stays 1.0, edited in
  // place, as on 2026-10-14, 2026-10-21, 2026-11-22, 2026-11-23, 2026-11-25 and 2026-11-29. Only
  // the two terms pins move. As before, an acceptance of 1.0 recorded before these words reach a
  // stack counts for them, and only the owner's own and test accounts can hold one.
  // Re-pinned on 2026-12-19 with the other four (the comment above the alpha pins): the Dutch
  // names the free plan Gratis; the English moves only its Last updated line.
  // Re-pinned on 2026-12-24 with the other four (the comment above the alpha pins).
  // Re-pinned on 2026-12-28 with the privacy policy (the comment above the privacy pins): the
  // English says plan where it said tier, and the Dutch moves only its Last updated line.
  // Re-pinned on 2026-12-29 with the other four (the comment above the alpha pins).
  // And once more that day with the other four, for the word of the one link (the same comment).
  // TERMS RE-PINNED UNDER 1.0 on 2026-12-30, for one sentence (workplan 0189 T21). A plan somebody
  // picked for a year paid ahead goes on for that year since #2668, a migration or none, until they
  // lower it, and §8 did not say so. The owner was shown the sentence in Dutch, was asked whether to
  // leave the three rules as they are and to put it in §8, and answered: "Ja, laat de regels staan
  // en voeg de zin toe". Asked about its last words: "Ja, voeg "tot u het verlaagt" toe. Blijf op
  // versie 1.0 van voorwaarden en dergelijke. De wijzigingen hoeven nu nog niet vermeld te worden.
  // Die is waarschijnlijk de laatste keer dat dit kan/ we dit zo doen." So §8 gains it in both
  // languages. Workplan 0139 has the day and these words.
  // And once more that day with the other four, without the list (the comment above the alpha pins).
  // TERMS RE-PINNED UNDER 1.0 on 2027-01-02, for one page's name (workplan 0058 T31). §2 says that
  // nothing is removed at the target unless the customer approves it on the migration's *Deletions*
  // page. The *Moves* page has such a press too, for the old copy of a file that moved, and since
  // that day one for all of them, and the terms did not name it. Asked whether to add it in both
  // languages, with both texts staying at 1.0, the owner answered: "Yes, add the verplaatsingen and
  // stick with version 1.0". Workplan 0139 has the day and these words.
  // And once more that day with the other four, for *Start over* (the comment above the alpha pins).
  'terms.md@1.0': {
    words: '866495f55f7db26888cb1334538d2594db7b15ab489437d63fe197ac0fa7d377',
    kept: { by: 'the owner', on: '2027-01-02', where: 'docs/workplans/0139-the-legal-gate-for-the-alpha.md' },
  },
  'terms.nl.md@1.0': {
    words: '9af4b6079fee895af9606c1d062ee3cd89a6363ec2f28c6e0e88eb6a46f9ae2a',
    kept: { by: 'the owner', on: '2027-01-02', where: 'docs/workplans/0139-the-legal-gate-for-the-alpha.md' },
  },
};

/**
 * The text without its HTML comments, found by scanning rather than by a regular expression that
 * CodeQL reads as an incomplete HTML sanitizer: nothing is sanitized here, the files are our own. A
 * comment ends at the first `-->` after its `<!--`, as in Markdown, and one left open runs to the end.
 */
function withoutComments(text: string): string {
  let out = '';
  let at = 0;
  for (let open = text.indexOf('<!--'); open !== -1; open = text.indexOf('<!--', at)) {
    out += text.slice(at, open);
    const close = text.indexOf('-->', open + 4);
    if (close === -1) return out;
    at = close + 3;
  }
  return out + text.slice(at);
}

/** A text outside its HTML comments, where the lawyer's briefings quote old lines on purpose. */
function proseOf(file: string): string {
  return withoutComments(readFileSync(join(LEGAL, file), 'utf8'));
}

/** The digest `ACCEPTED_WORDS` pins: the text outside HTML comments, white space collapsed. */
function wordsOf(file: string): string {
  const text = proseOf(file).replace(/\s+/g, ' ').trim();
  return createHash('sha256').update(text).digest('hex');
}

/** Why a final text's words may not stand under its number, or undefined when they may. `record` reads a file, or answers undefined. */
function notKept(key: string, pin: Pin, record: (where: string) => string | undefined): string | undefined {
  const first = FIRST_WORDS[key];
  const named = pin.words.slice(0, NAMED_BY);
  if (first === undefined) return `FIRST_WORDS names no first words for ${key}: they are '${named}'.`;
  if (named === first) return undefined;
  const { kept } = pin;
  const other = `The words pinned under ${key} (${named}) are not its first (${first})`;
  if (kept === undefined) {
    return (
      `${other}, and the pin does not say that the owner decided to keep the number. Give the text a new number, or, ` +
      "once the owner has decided, write that down with its day and these words, and add kept: { by: 'the owner', on, where }."
    );
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(kept.on) || kept.on < LAUNCH) return `${other}, and kept.on, "${kept.on}", is no day since the launch, ${LAUNCH}.`;
  const text = record(kept.where);
  if (text === undefined) return `${other}, and kept.where, "${kept.where}", is no file of this repository.`;
  if (!text.split(/\n\s*\n/).some((paragraph) => paragraph.includes(kept.on) && paragraph.includes(named))) {
    return `${other}, and no paragraph of ${kept.where} names both ${kept.on} and ${named}: a decision made for other words does not cover these.`;
  }
  return undefined;
}

/** A file of this repository, or undefined. */
const recordOf = (where: string): string | undefined => (existsSync(join(REPO_ROOT, where)) ? readFileSync(join(REPO_ROOT, where), 'utf8') : undefined);

/** The legal README, whose table says where each text stands. */
const README = 'site/legal/README.md';

/** The date on a text's *Last updated* / *Laatst bijgewerkt* line, outside HTML comments. */
const lastUpdatedOf = (file: string): string | undefined =>
  /^\*\*(?:Last updated|Laatst bijgewerkt):\*\*\s*(\d{4}-\d{2}-\d{2})\s*$/m.exec(proseOf(file))?.[1];

/** The README's row for one document, found by its two files: its *Version* cell and the rest. */
function readmeRow(en: string, nl: string): { version: string; stands: string } | undefined {
  const lead = `| \`${en}\`, \`${nl}\` | `;
  const line = readFileSync(join(REPO_ROOT, README), 'utf8')
    .split('\n')
    .find((l) => l.startsWith(lead));
  if (line === undefined) return undefined;
  const [version = '', ...rest] = line.slice(lead.length).split(' | ');
  return { version: version.trim(), stands: rest.join(' | ') };
}

/** A text between its *Last updated* line and its first section, outside HTML comments: where it says what changed. */
function underTheHeader(file: string): string {
  const prose = proseOf(file);
  const header = /^\*\*(?:Last updated|Laatst bijgewerkt):\*\*.*$/m.exec(prose);
  if (header === null) return '';
  const rest = prose.slice(header.index + header[0].length);
  const section = /^## /m.exec(rest);
  return section === null ? rest : rest.slice(0, section.index);
}

/** The number each text was first accepted under: with it, no page says what changed. */
const FIRST_NUMBER = '1.0';

/** What a text says of its changes: a line for each number, `- **1.1, 2027-01-15.** ...`, in the order it writes them. */
const namedChanges = (under: string): Array<{ readonly number: string; readonly day: string }> =>
  [...under.matchAll(/^- \*\*(\d+(?:\.\d+)*), (\d{4}-\d{2}-\d{2})\.\*\* \S/gm)].map((m) => ({ number: m[1]!, day: m[2]! }));

/** Whether `a` is an older number than `b`: 1.2 before 1.10. */
function older(a: string, b: string): boolean {
  const [x, y] = [a, b].map((n) => n.split('.').map(Number)) as [number[], number[]];
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) < (y[i] ?? 0);
  }
  return false;
}

/** What is wrong with what a text says of its changes under the number it has, or nothing. `updated` is its *Last updated* line. */
function changeGaps(under: string, number: string | undefined, updated: string | undefined): string[] {
  const items = [...under.matchAll(/^- .*$/gm)].map((m) => m[0]);
  if (number === FIRST_NUMBER) {
    const says = items.length > 0 || /What changed since|is gewijzigd sinds/.test(under);
    return says ? [`it says what changed, and its number is still ${FIRST_NUMBER}`] : [];
  }
  const gaps: string[] = [];
  const named = namedChanges(under);
  if (items.length !== named.length) gaps.push(`${items.length - named.length} of its lines name no number with its day`);
  if (named.some((n, i) => i > 0 && !older(named[i - 1]!.number, n.number))) gaps.push('its numbers are not each once, oldest first');
  if (named[named.length - 1]?.number !== number) gaps.push(`its number is ${number ?? 'none'}, and its last line does not say what changed with that`);
  for (const { number: at, day } of named) if (day > (updated ?? '')) gaps.push(`${at} came on ${day}, after the day it was last updated`);
  return gaps;
}

/** The number on a version line: the first word after `**Version:**` / `**Versie:**`. */
const numberOf = (line: string | null | undefined): string | undefined =>
  /^\*\*[^*]+:\*\*\s*(\S+)/.exec(line ?? '')?.[1];

interface Read {
  readonly lines: Record<string, string | null> | null;
  /** Whether each file's version line holds the site build's `DRAFT_WORDS`. */
  readonly drafts: Record<string, boolean> | null;
  readonly sources: Record<string, Record<string, string>> | null;
}

let cached: Read | null = null;
/** The version lines and `SOURCE`, as `site/build.mjs` reads them, in a child process. */
function read(): Read {
  if (cached) return cached;
  const build = pathToFileURL(join(REPO_ROOT, 'site', 'build.mjs')).href;
  const files = Object.values(FILES).flat();
  const out = execFileSync(
    'node',
    [
      '-e',
      `Promise.all([import(${JSON.stringify(build)}), import('node:fs'), import('node:path')])
         .then(([m, fs, path]) => process.stdout.write(JSON.stringify({
           lines: typeof m.versionLineOf !== 'function' ? null : Object.fromEntries(
             ${JSON.stringify(files)}.map((f) => [f,
               m.versionLineOf(fs.readFileSync(path.join(${JSON.stringify(LEGAL)}, f), 'utf8')) ?? null])),
           drafts: !(m.DRAFT_WORDS instanceof RegExp) || typeof m.versionLineOf !== 'function' ? null : Object.fromEntries(
             ${JSON.stringify(files)}.map((f) => [f,
               m.DRAFT_WORDS.test(m.versionLineOf(fs.readFileSync(path.join(${JSON.stringify(LEGAL)}, f), 'utf8')) ?? '')])),
           sources: m.SOURCE ?? null,
         })))
         .catch((e) => { process.stderr.write(String(e && e.message)); process.exit(1); });`,
    ],
    {
      env: { ...process.env, OWNPACE_APP_URL: 'https://app.ota.ownpace.eu' },
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'] as const,
    },
  );
  cached = JSON.parse(out) as Read;
  return cached;
}

/** Loaded inside the tests, so a missing module fails each case by name. */
const loadVersions = () => import('../packages/managed/src/legal-versions.ts');

describe('the versions the app asks a tester to accept', () => {
  it('names the three texts a tester accepts, and no other', async () => {
    const { LEGAL_DOCUMENTS, LEGAL_VERSIONS } = await loadVersions();
    expect([...LEGAL_DOCUMENTS].sort()).toEqual(Object.keys(FILES).sort());
    expect(Object.keys(LEGAL_VERSIONS).sort()).toEqual(Object.keys(FILES).sort());
  });

  it('holds each as a bare number, never a draft word', async () => {
    const { LEGAL_VERSIONS, VERSION_SHAPE } = await loadVersions();
    for (const [document, version] of Object.entries(LEGAL_VERSIONS)) {
      expect(version, `${document}'s constant`).toMatch(/^[0-9]+(\.[0-9]+)*$/);
      expect(VERSION_SHAPE.test(version), `${document}'s constant, by the module's own shape`).toBe(true);
    }
  });

  it('reads a version line in every file, so the comparison below compares something', () => {
    const { lines } = read();
    expect(lines, 'site/build.mjs no longer exports versionLineOf').not.toBeNull();
    for (const file of Object.values(FILES).flat()) {
      expect(numberOf(lines?.[file]), `site/legal/${file} has no **Version:** / **Versie:** line`).toBeTruthy();
    }
  });

  it.each(Object.entries(FILES).flatMap(([document, files]) => files.map((file) => [document, file] as const)))(
    '%s: the constant is the number on site/legal/%s',
    async (document, file) => {
      const { LEGAL_VERSIONS } = await loadVersions();
      const line = read().lines?.[file];
      expect(
        LEGAL_VERSIONS[document as keyof typeof LEGAL_VERSIONS],
        `site/legal/${file} says "${line}", and LEGAL_VERSIONS.${document} in ` +
          'packages/managed/src/legal-versions.ts says otherwise. A text with a new number is a text ' +
          'every tester is asked to accept again: change the constant in the same commit.',
      ).toBe(numberOf(line));
    },
  );

  it.each(Object.entries(FILES).flatMap(([document, files]) => files.map((file) => [document, file] as const)))(
    '%s: the constant says it is a draft exactly when site/legal/%s says so',
    async (document, file) => {
      const { LEGAL_DRAFTS } = await loadVersions();
      const { drafts, lines } = read();
      expect(drafts, 'site/build.mjs no longer exports DRAFT_WORDS').not.toBeNull();
      expect(
        LEGAL_DRAFTS?.[document as keyof typeof LEGAL_DRAFTS],
        `site/legal/${file} says "${lines?.[file]}", and LEGAL_DRAFTS.${document} in ` +
          'packages/managed/src/legal-versions.ts says otherwise. While a text is a draft nobody is asked to ' +
          'accept it, because its number is the one the final text will carry: change the constant in the ' +
          'same commit as the Version line.',
      ).toBe(drafts?.[file]);
    },
  );

  it('while any text is a draft, the API asks nobody: the rule reads the drafts, not only the stage', async () => {
    const { LEGAL_DOCUMENTS, draftTexts } = await loadVersions();
    expect(typeof draftTexts, 'legal-versions.ts no longer exports draftTexts').toBe('function');
    const none = Object.fromEntries(LEGAL_DOCUMENTS.map((d) => [d, false])) as Record<(typeof LEGAL_DOCUMENTS)[number], boolean>;
    expect(draftTexts(none)).toEqual([]);
    expect(draftTexts({ ...none, terms: true })).toEqual(['terms']);
  });

  it.each(Object.values(FILES).flat())(
    'site/legal/%s, once final, keeps the words a tester accepted under its number',
    (file) => {
      const line = read().lines?.[file];
      const draft = read().drafts?.[file];
      expect(draft, 'the draft reading above failed').not.toBeUndefined();
      if (draft) return; // A draft is accepted by nobody, so its words may change under its number.
      const key = `${file}@${numberOf(line)}`;
      expect(
        ACCEPTED_WORDS[key],
        `site/legal/${file} is final ("${line}") and ACCEPTED_WORDS pins no words for ${key}. Pin ` +
          `'${wordsOf(file)}' under that key, in the commit that drops the draft words.`,
      ).toBeDefined();
      expect(
        wordsOf(file),
        `site/legal/${file} changed under ${numberOf(line)}. A tester who accepted ${numberOf(line)} accepted ` +
          'the words pinned in ACCEPTED_WORDS, and would be recorded as having accepted these. Give the text a ' +
          'new number (both languages, and LEGAL_VERSIONS), and pin the new words under it. Change the pin ' +
          "under the same number only on the owner's decision to keep it, with kept beside the words (the header says how).",
      ).toBe(ACCEPTED_WORDS[key]?.words);
    },
  );

  it.each(Object.entries(ACCEPTED_WORDS))('%s: words that are not the first under their number have the owner’s decision to keep it', (key, pin) => {
    expect(notKept(key, pin, recordOf)).toBeUndefined();
  });

  // Until 2026-12-23 a pin was a digest and nothing else, so an edit in place passed with no word of why.
  it('refuses words changed under their number without that decision, or with one made for other words', () => {
    const digest = (start: string) => start.padEnd(64, '0');
    const words = digest('b'.repeat(NAMED_BY));
    const key = 'terms.md@1.0';
    const kept = { by: 'the owner', on: '2026-12-23', where: 'docs/a-record.md' } as const;
    const written = `An entry of another day.\n\n**2026-12-23:** the owner keeps 1.0;\nthe words are pinned as \`${words.slice(0, NAMED_BY)}\`.\n`;
    const record = (where: string) => (where === kept.where ? written : undefined);

    expect(notKept(key, { words: digest(FIRST_WORDS[key]!) }, record), 'the first words need no decision').toBeUndefined();
    expect(notKept(key, { words, kept }, record)).toBeUndefined();
    expect(notKept(key, { words }, record)).toMatch(/does not say that the owner decided to keep the number/);
    for (const on of ['2026-12-21', '', 'today']) expect(notKept(key, { words, kept: { ...kept, on } }, record), on).toMatch(/is no day since the launch, 2026-12-22/);
    expect(notKept(key, { words, kept: { ...kept, where: 'docs/elsewhere.md' } }, record)).toMatch(/is no file of this repository/);
    // The next change re-pins and leaves the decision as it stood: that one was not for these words.
    expect(notKept(key, { words: digest('c'.repeat(NAMED_BY)), kept }, record)).toMatch(/a decision made for other words does not cover these/);
    // The day alone, in another paragraph than the words, is not the record of the decision.
    expect(notKept(key, { words, kept }, () => `2026-12-23\n\n${words.slice(0, NAMED_BY)}`)).toMatch(/names both 2026-12-23 and/);
    // A number of its own starts its own count.
    expect(notKept('terms.md@1.1', { words }, record)).toMatch(/FIRST_WORDS names no first words for terms\.md@1\.1/);
  });

  it('every accepted text is a page the site build renders, from that file, in both languages', () => {
    const { sources } = read();
    expect(sources, 'site/build.mjs no longer exports SOURCE').not.toBeNull();
    for (const [document, [en, nl]] of Object.entries(FILES)) {
      expect(sources?.en?.[document], `the site renders no English "${document}" page`).toBe(`legal/${en}`);
      expect(sources?.nl?.[document], `the site renders no Dutch "${document}" page`).toBe(`legal/${nl}`);
    }
  });

  it.each(Object.entries(FILES))(
    '%s: the legal README says its number and its last date, and what changed that day',
    (document, [en, nl]) => {
      const date = lastUpdatedOf(en);
      expect(date, `site/legal/${en} has no **Last updated:** line`).toBeTruthy();
      expect(lastUpdatedOf(nl), `site/legal/${nl} and site/legal/${en} were last updated on different days`).toBe(date);
      const row = readmeRow(en, nl);
      expect(row, `${README} has no row for ${en} and ${nl}`).toBeDefined();
      const number = numberOf(read().lines?.[en]);
      expect(
        row?.version,
        `${README} says "${row?.version}" for ${document}, and the text says ${number}, last updated ${date}. ` +
          'Every change to the text moves its row: the Version cell, and an entry for the day.',
      ).toBe(`\`${number}\`; ${date}`);
      expect(
        row?.stands.includes(`${date}**`),
        `${README}'s row for ${document} names no edit of ${date}, the day the text was last updated. ` +
          'Add it in the row\'s own shape: **Edited in place on <day>** (the owner\'s words), and what changed.',
      ).toBe(true);
    },
  );

  it.each(Object.entries(FILES))(
    '%s: each language says what changed when its number changes, and not for an edit in place',
    (document, [en, nl]) => {
      for (const file of [en, nl]) {
        expect(
          changeGaps(underTheHeader(file), numberOf(read().lines?.[file]), lastUpdatedOf(file)),
          `site/legal/${file}: under its Last updated line a text says nothing of an edit in place, and what changed when ` +
            'it takes a new number, one line for each: - **1.1, 2027-01-15.** What changed. (the owner, 2026-12-30)',
        ).toEqual([]);
      }
      expect(namedChanges(underTheHeader(nl)), `${document}: the two languages name different numbers, or other days`).toEqual(
        namedChanges(underTheHeader(en)),
      );
    },
  );

  // Until 2026-12-30 each page listed its edits in place, and nothing asked for a line with a new number.
  it('tells a first number that says what changed, and a later one that does not say it, or says it wrong', () => {
    const note = '\n> A note in a box.\n';
    const listed = '\n**What changed since the Alpha opened on 2026-12-22.** The version is still 1.0.\n\n- **2026-12-24.** §11 says a thing.\n';
    expect(changeGaps(note, '1.0', '2026-12-30')).toEqual([]);
    expect(changeGaps(listed, '1.0', '2026-12-30')).toEqual(['it says what changed, and its number is still 1.0']);
    expect(changeGaps('\n**Wat er is gewijzigd sinds het begin.**\n', '1.0', '2026-12-30')).toHaveLength(1);
    expect(changeGaps('\n- **1.0, 2026-12-30.** §8 says a thing.\n', '1.0', '2026-12-30')).toHaveLength(1);

    const first = '\n- **1.1, 2027-01-15.** §8 says a thing.\n';
    const second = '- **1.2, 2027-03-01.** §9 says a thing.\n';
    expect(changeGaps(first, '1.1', '2027-01-15')).toEqual([]);
    expect(changeGaps(first + second + note, '1.2', '2027-03-01')).toEqual([]);
    // An edit in place under a later number moves the day at the top, and adds no line.
    expect(changeGaps(first, '1.1', '2027-02-01')).toEqual([]);
    expect(changeGaps(note, '1.1', '2027-01-15')).toEqual(['its number is 1.1, and its last line does not say what changed with that']);
    expect(changeGaps(first, '1.2', '2027-03-01')).toEqual(['its number is 1.2, and its last line does not say what changed with that']);
    expect(changeGaps(listed, '1.1', '2027-01-15')).toHaveLength(2);
    expect(changeGaps(second + first, '1.1', '2027-03-01')).toEqual(['its numbers are not each once, oldest first']);
    expect(changeGaps(first, '1.1', '2027-01-14')).toEqual(['1.1 came on 2027-01-15, after the day it was last updated']);
    expect(older('1.2', '1.10')).toBe(true);
    expect(older('1.1', '1.1')).toBe(false);
  });
});
