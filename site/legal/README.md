<!-- Copyright 2026 The Ownpace authors (Apache-2.0) -->

# `site/legal/` — the published legal surface

Source of truth for the documents the managed service publishes. Markdown here, rendered in
both languages into the public site by [`site/build.mjs`](../build.mjs)
([workplan 0091](../../docs/workplans/0091-the-names-on-one-box.md) T2), whose `--public` build
refuses while any placeholder below is unfilled, and while any legal page it renders says on its
*Version* line that it is a draft or not yet published (workplan 0139 T2). They live outside every
workspace package for the same reason `site/prices.mjs` does — nothing in `apps/` or `packages/`
may import them, and nothing here may import anything.

| File | Published at | Required by |
|---|---|---|
| [`privacy.md`](./privacy.md) | `https://www.ownpace.eu/privacy.html` (Dutch: `/nl/privacy.html`) | GDPR; Google OAuth verification; Mollie onboarding |
| [`terms.md`](./terms.md) | `https://www.ownpace.eu/terms.html` (Dutch: `/nl/voorwaarden.html`) | Taking money; Google OAuth verification |

**Support address: `support@ownpace.eu`.** It appears in every document here and must appear on
the front door and in the Google consent-screen configuration. Google's verification requires a
support contact, and a policy naming an address nobody answers is worse than no policy.

**Brand assets** live in [`../brand/`](../brand/) — `logo-120.png` is the one Google's
verification requires (≥120×120, PNG or JPG). Regenerate with `python3 scripts/make-logo.py`;
never hand-edit the PNGs, because the sizes are generated from shared constants precisely so
they cannot become different drawings.

---

## Where each text stands (2026-10-05)

**Final since the owner's final-text pull request (2026-10-05).** The privacy policy is 1.2 and
the terms 1.3, with no draft words on their *Version* lines, and `LEGAL_DRAFTS` in
`packages/managed/src/legal-versions.ts` says so; their words are pinned in `ACCEPTED_WORDS`
(`scripts/a-version-the-tester-accepted.unit.test.ts`), as the Alpha conditions' were. From the
release that carries them, a deployment that runs the Alpha asks every member to accept the three
texts. **From now on every change gets a new number**, in both languages and in `LEGAL_VERSIONS`,
and every tester accepts again (*What a final Version line looks like*, below). The *Last
updated* lines say 2026-10-05, in all six files; they move to the day the pull request merges,
and the six pins move with them, in that pull request, before it merges. The owner's words of 2026-10-05 that
settle the texts, verbatim:

- The lawyer, asked whether the lawyer reads the texts before the first invitation, or whether
  the Alpha goes on the owner's own approval with the lawyer before the first paid tier:
  *"Lawyer is fine, we move forward. Finalize what is left."* Read as the second: the Alpha on
  the owner's approval, the lawyer's pass before the first paid tier. The owner may correct that
  reading in the pull request.
- The closing sentence (terms §11, privacy §9, Alpha conditions §10): *"Reword to match the
  code"*. The three now say what the code does after a close (*To build or to do*, below).
- The language: *"English governs, with the exception"*. Terms §13 is unchanged, and the note
  above the Dutch privacy and terms pages now carries its exception.
- *"Two tags"*: v0.2.0-alpha.1 as soon as the pull requests in flight merge, to stand up live and
  rehearse, with these texts still drafts; the final texts come in alpha.2, with its own freeze
  (0141 T14 says what a freeze is), two nights and a deploy, before the first invitation. So this
  pull request merges only after alpha.1 is tagged, and after the owner has read it.

Changed in the same pull request, under the numbers above: the closing sentence in all three, in
both languages, and the Alpha conditions §8, which now say that an admin cannot *"change or
remove an owner or an invitation as owner"* / *"een eigenaar of een uitnodiging als eigenaar een
andere rol geven of verwijderen"* either, as the code refuses since #1484. Kept as drafted, by the owner's leave: privacy §4.4's *"in which language"*
and §9's row for a member who leaves. Under the same numbers because nobody can have accepted
any of them: the API records an acceptance only when no text is a draft (`acceptanceAsked` in
`apps/api/src/conditions-not-accepted.ts`, the one writer `POST /api/me/acceptance`), and
`LEGAL_DRAFTS` had privacy and terms as drafts from the commit that made the table and the route
(#1360) until this one.

**Visits to this website, counted from its server logs** (privacy 1.3, 2026-10-11: drafted under
1.2 for that pull request, which merged without it; 1.2 was final by then, so the words take 1.3). The owner, 2026-10-05, verbatim: *"go with GoAccess on the logs and the
sentence. id and status we skip for now, no netbird api tokens..."* Privacy §4.5 now says, after
the server-logs paragraph, *"From these logs we also count visits to this website (pages, the
site you came from, the kind of browser), as totals only, which identify nobody."* / *"Uit deze
logs tellen we ook bezoeken aan deze website (pagina's, de site waar u vandaan kwam, het soort
browser), alleen als totalen, die niemand identificeren."*; §5's server-logs purpose adds
*"and counting visits in totals"* / *"en bezoeken in totalen tellen"*, and its *"There is no
analytics tracker on the application or on this website"* stays, with where the counting comes
from; §9 has a row for the totals, *"As long as we run this website"*, the period for the
owner's reading. Nothing counts yet: the run that does is not part of this pull request, and
what it must and must not keep is in *What must stay true in them*, below, and beside privacy
§4.5. The privacy pins moved with it.

The record of 2026-09-28, as it stood then:

On 2026-09-28 the owner asked for the privacy policy and the terms to be revisited: *"Can you
revisite the privacy policy and terms? Make changes if needed, and i'll review them."* The
drafts below are that revision, for the owner's review first. The lawyer's pass is deferred:
*"legal: keep as is for now"* (2026-09-27,
[workplan 0139](../../docs/workplans/0139-the-legal-gate-for-the-alpha.md) T1). What changed, by
section, is in the briefing comment at the top of each file and in 0139's Status block. Asked
the same day whether to take them as final or wait for the lawyer, the owner answered *"park
them in PR that i will review."*: they stay drafts, in the pull request, and no *Version* line
changes until the owner approves the text. The owner's other answers of 2026-09-28 fill five
placeholders (below); 0139's Status block quotes every answer in full.

**The owner's 71 answers, 2026-09-28.** The questions still open in the briefings and in 0139 went
to the owner on one answer page, each with its options and a recommendation. The owner answered
all 71 the same day: *"all Ownpace Legal Choices where answered (71). Can you processess the
answers?"* Each text follows the option the owner chose, also in the 11 answers where it is not
the one recommended, and the owner's notes are part of the answer. Each briefing comment lists the
answers that touch its text, by id. 0139's Status block lists all 71, with the owner's notes. No
placeholder is left in a text the site renders.

| File | *Version* line | Where it stands |
|---|---|---|
| `privacy.md`, `privacy.nl.md` | `1.0`; 2027-01-02 | Final, on the owner's approval (2026-10-05), without the lawyer's pass. **Numbered 1.0 since 2026-10-14** (the owner: *"go on the 1.0 reset"*): it was final as 1.2 to 1.5, but no tester had accepted any of those, so the first version testers accept is 1.0. The drafts' history, in the file's comments: 1.3 says visits to this website are counted from its logs (below); 1.4 adds the invoice email address to §4.4; 1.5 says in §9 that invoices are kept in the bookkeeping system and that an erasure deletes our copy and keeps the numbers (workplan 0111 T10). **Edited in place on 2026-10-19**, on the owner's approval: §4.3 names the count when you review your migration (no longer "preflight"), §4.4, §5, §9 and §10 name a second step or passkey, every failed attempt and the lock after 10 wrong passwords, and the Dutch says *aanmelden*/*afmelden*; the briefing at the top of `privacy.md` has the detail. Nobody besides the owner had accepted 1.0 (the owner, 2026-10-19: *"Nobody yet"*), so §13's 30 days' notice was owed to nobody and the words apply from publication. #1639 numbered them 1.1; **1.0 again since 2026-10-21** (the owner: *"no-one accepted the terms so far, so keep them on version 1.0"*). **Edited in place again on 2026-11-22** (the owner: *"Option A, but keep the policy on 1.0, since no tester has yet accepted it"*): §9's *Server logs* row has the background tasks follow the app's rule, at each update of the service, because the switch to the job runner on our own Postgres (workplan 0167 T7, ADR-0054) runs them as processes in one worker container instead of a container per run. The owner approved the Dutch row the same day, at about 18:03 UTC: *This is the new Dutch wording: ok*; the briefing at the top of `privacy.md` has the detail. **Edited in place on 2026-11-25** (the owner: *"terms or the privacy policy: no one but me accepted then, so change them and stay on 1.0"*, workplan 0174 D8): §4.1 names a password and who can type it, §4.6's family-member bullet says what is done with a password the person types on their grant page, and §9 gains a row for the count of wrong tries on a link; `privacy.nl.md` says *bestemming* for the target where it said *doel*, as the Dutch terms do, and keeps *Doel* as a purpose. **Edited in place again the same day** for alpha.21's gift invitations (workplan 0172; the owner: *"ok, I take your advice"*): §4.4 ends with *Gifts*, what is kept of a gift and nothing of the person it is for, and §9 gains a row for a gift. **And once more that evening** (the owner's *"Ok"* to each of two additions advised for the gift): *Gifts* says that a declined request gives the gift back, so the giver can tell, and §5 gains a row for a gift, its purpose and its lawful basis. **Edited in place on 2026-12-06** (the owner: *"We have no users yet, so text versioning stayes 1.0"*): §11 says that connections to Microsoft Graph and Microsoft's sign-in, to Google and to Dropbox use TLS 1.3 or are refused before anything is sent (Exchange Online's mail servers keep TLS 1.2 as the floor, workplan 0185 §5), and that every test of a connection shows the TLS version each of its connections used, now that ADR-0037's floors for the named providers are built (workplan 0185 T2; privacy-tls-wording (a)). **Edited in place on 2026-11-29** (the owner: *"§9: ok"*): §9 gains a row, after the one for support mail, for the notice of a request for access we granted and our answer, and the copy of an invitation, in the support mailbox: until the end of the Alpha, and then 6 months more (workplan 0134 T4). **Edited in place on 2026-12-08** (the owner: *"2360: ok"*): *Gifts* says that whoever types a code sees the giver's name, if the giver gave one, and §5's row for a gift gains that purpose (workplan 0177 T9). **Edited in place on 2026-12-19** (the owner: *"D: yes and now"*): §4.4's *Gifts* is *Recommendations*, a code letting its person in at once, with §5's and §9's rows, and §5 says that a person decides every request made without a code (workplan 0177 T7); §3 says that only private individuals take part (workplan 0176 D19); §4.6 keeps how a person's own pages speak to them, and says what those pages show of the member who sent the link (workplan 0176 T10). **Edited in place on 2026-12-21** (the owner, having read the new Dutch: *"change 'mens' into 'medewerker'. Other texts: ok, go with that."*): §5 says that a member of staff, *een medewerker*, decides every request made without a code. **Edited in place on 2026-12-23** (the owner: *"1: yes"*, and *"2: no, keep 1.0"*; workplan 0158 T2): §5 says that the app keeps the sign-in in one cookie of its own, `__Host-ownpace-session`, sent to the app alone and ending at sign-out or when the sign-in ends, after a day at most, and keeps only the language and a few choices in the browser's storage. **Edited in place on 2026-12-24** (the owner: *"yes to all"*; workplan 0139): §4.4, §5 and §9 say that ten wrong passwords or codes in a row lock a sign-in account, where they named passwords (workplan 0135 T4b), and §4.5 names the mail that invites you beside the one that grants you access. **And once more the same day** (the owner: *"Yes, add"*; workplan 0171 T6): §4.3 says that the count also stores whose a calendar is that somebody else shares with the account, and §4.6 names those people. **Edited in place on 2026-12-26** (the owner: *"Privacy words are fine"* and *"keep 1.0"*; no new acceptance step, as decided on 2026-12-25, workplan 0188 §10 D9): a new §4.7 for the list of who writes to a mailbox, read from header lines after a yes per mailbox, and its lines in §2, §4.6, §5, §6, §9 and §10 (workplan 0188, ADR-0056). **Edited in place on 2026-12-28** (the owner: *"Yes, site and conditions as well. Keep all on 1.0 though."*; workplan 0189 T8): the English §4.4 says *the plan you had in mind* and *the organisation and plan you named*, where it said *package*, because *plan* is the one English word for what the Dutch calls a *pakket* (the owner, the same day: *"Pick English word for 'pakket': plan"*); the Dutch changes only its *Last updated* line. The same day the sentence *A person reads what arrives there.* went from under the contact address, in both languages (the owner: *"Yes, remove it from both"*, and of the number: *"Privacy policy stays on 1.0"*; workplan 0139). **Edited in place on 2026-12-29** (the owner: *"The privacy policy sentence: ok"*; workplan 0139): §4.6's line about the pages of the people you send a link to says *under Team & organisation or where you make a link*, where it named *Team & organisation* alone, because the form that makes a link asks for a name and a phone number too (workplan 0189 T15); both are saved in the same place and shown on the same pages, and nothing new is stored. **And once more the same day** (the owner: *"18: yes to each"*; workplan 0189 T18, small finding o): under its *Last updated* line the policy lists, by its day, what changed since the launch on 2026-12-22, in both languages; no section changed. **And a third time that day** (the owner: *"Yes, start the run, merge 2646 and add the sentence"*; workplan 0189 T18, small finding i): §4.6's line on the people you invite says that the page where they answer says who invited them too, as the mail does, because the invitation's page names the inviter since that day; the list's line for the day says so. **And a fourth time that day** (the owner, to the third of three points: *"2 and 3: Add those both in the alpha"*; workplan 0176 T4): §7 says that a link, while it asks a person to connect an account, also shows that account's address and who sent the link, because one link does both jobs since that day; the list's line for the day says so. **And a fifth time that day** (the owner, asked whether to change the three legal texts as proposed at the foot of #2657: *"Yes"*; workplan 0176 T10): the policy says *a link* where it said *grant link*, in §4.1, §4.5, §4.6, §6, §9's table and §12, because a member now makes *a link* for a person; and §4.6 says that the same link is afterwards the person's own page, for ninety days from the day it is made or longer if the member extends it, that it asks for an account again when a connection stops by itself, and that the day until which it asks is kept with it; the list's line for the day says so. **Edited in place on 2026-12-30** (the owner: *"Haal ook het noemen van de oudere wijzigingen weg, zodat die er alleen bij komen bij versie wijzigingen."*; workplan 0189 T18, small finding o): the list of what changed since the launch, which stood under the *Last updated* line since 2026-12-29, is out, in both languages; no section changed, and the page says what changed again when the number does. **Edited in place on 2027-01-02** (the owner, asked about one sentence in each of the three texts: *"Yes"*; workplan 0190): §4.2 says that we also keep which folders, calendars, address books and task lists we made at the target, because a migration that starts over takes those away again, where they are empty. Pinned in `ACCEPTED_WORDS` under 1.0; from the first tester's acceptance on, a change gets a new number (1.1). No placeholder. |
| `terms.md`, `terms.nl.md` | `1.0`; 2027-01-02 | Final, on the owner's approval (2026-10-05), without the lawyer's pass. **Numbered 1.0 since 2026-10-14** (the owner): it was final as 1.3 to 1.6, but no tester had accepted any of those. The drafts' history, in the file's comments: 1.4 is the owner's own text review; 1.5 puts §7's request to begin within the 14 days in one sentence beside the order button (workplan 0111 slice 7e); 1.6 says in §8 that closing the account ends a year's credit left, and the credit in plain words (workplan 0111 T11). **Edited in place on 2026-10-19**, on the owner's approval: §2 names the two deletion switches as the app does, *deleting by hand* and *the automatic removal of moved files' old copies*. #1639 numbered the words 1.1; **1.0 again since 2026-10-21** (the owner), as no tester had accepted any version. **Edited in place on 2026-11-25** (the owner: *"change them and stay on 1.0"*): §2 no longer names *deleting by hand* as a switch, because alpha.21 removes it (workplan 0173); nothing is deleted at the target unless the customer approves it on the *Deletions* page. On the owner's read of the Dutch, the same day, `terms.nl.md` says *bestemming* for the target throughout, where it said *doel* (*bestemmingsaccount* beside *bronaccount*). **Edited in place again the same day** (workplan 0174 D8): §5 says a grant link that asks somebody for a password must name their own provider's server, and that one naming a server the customer runs, to receive the password, closes the account. **Edited in place on 2026-12-06** (the owner: *"We have no users yet, so text versioning stayes 1.0"*): §6's Free bullet says *for one person, 12 migrations at the same time and up to 150 GB* / *voor één persoon, 12 migraties tegelijk en tot 150 GB*, where it said six, because plans are counted in people since ADR-0014's amendment of 2026-12-06; the rest of §6 stands. **Edited in place on 2026-12-19** (the owner: *"D: yes and now"*): the Dutch §6 and §8 name the free plan *Gratis*, where they said *Free* (workplan 0180 L2); the English changes only its *Last updated* line. **Edited in place on 2026-12-24** (the owner: *"yes to all"*; workplan 0139): §11 says that you can also close your account yourself, in the app on the *Team* page (workplan 0144 T8). **Edited in place on 2026-12-28** (the owner: *"Yes, site and conditions as well. Keep all on 1.0 though."*; workplan 0189 T8): the English §5, §6, §7 and §8 say *plan* where they said *tier*, eleven times, because *plan* is the one English word for what the Dutch calls a *pakket* (the owner, the same day: *"Pick English word for 'pakket': plan"*); no sentence says another thing than it did, and the Dutch changes only its *Last updated* line. **Edited in place on 2026-12-29** (the owner: *"18: yes to each"*; workplan 0189 T18, small finding o): under their *Last updated* line the terms list, by its day, what changed since the launch on 2026-12-22, in both languages: §11's sentence of 2026-12-24 and the English word of 2026-12-28; no section changed. **And once more that day** (the owner, asked whether to change the three legal texts as proposed at the foot of #2657: *"Yes"*; workplan 0176 T10): §5 says *a link that asks somebody for a password* where it said *a grant link*, in both languages, because a member now makes *a link* for a person; the rule is the same; the list's line for the day says so. **Edited in place on 2026-12-30** (the owner: *"Ja, laat de regels staan en voeg de zin toe"*, and then: *"Ja, voeg "tot u het verlaagt" toe. Blijf op versie 1.0 van voorwaarden en dergelijke. De wijzigingen hoeven nu nog niet vermeld te worden. Die is waarschijnlijk de laatste keer dat dit kan/ we dit zo doen."*; workplan 0189 T21): §8 says that a higher plan somebody chose for a year paid ahead applies in every month of that year, also in a month in which no migration runs, until they lower it, as the app has billed it since #2668; one sentence, in both languages, and no rule changed. By the owner's word it is probably the last change made under the number that stands, so the next one is asked about first. **And once more that day** (the owner: *"Haal ook het noemen van de oudere wijzigingen weg, zodat die er alleen bij komen bij versie wijzigingen."*; workplan 0189 T18, small finding o): the list of what changed since the launch, which stood under the *Last updated* line since 2026-12-29, is out, in both languages; no section changed, and the page says what changed again when the number does. **Edited in place on 2027-01-02** (the owner: *"Yes, add the verplaatsingen and stick with version 1.0"*; workplan 0058 T31): §2 names the migration's *Moves* page beside its *Deletions* page as the place where a customer approves a removal at their target. **And once more that day** (the owner, asked about one sentence in each of the three texts: *"Yes"*; workplan 0190): §2 names *Start over* beside those two pages, and says in a sentence of its own how a removal is approved. Pinned in `ACCEPTED_WORDS` under 1.0; from the first tester's acceptance on, a change gets a new number (1.1). No placeholder. |
| `alpha.md`, `alpha.nl.md` | `1.0`; 2027-01-02 | The owner's text for the Alpha, taken as final without the lawyer's pass. Edited in place with the owner's answers, and on 2026-10-05 in §8 and §10, because nobody had accepted it: it stayed 1.0 (alpha-version-number (a)), and every change from the first acceptance on gets a new number. **Edited in place on 2026-10-19**, on the owner's approval: §8 names the two deletion switches as the app does, and the Dutch §6 says *aanmelden*. #1639 numbered the words 1.1; **1.0 again since 2026-10-21** (the owner), as no tester had accepted any version. **Edited in place on 2026-11-25** (the owner: *"change them and stay on 1.0"*): §8's list of what an admin cannot do loses *deleting by hand* (workplan 0173). **Edited in place on 2026-12-19** (the owner: *"D: yes and now"*): §1 says *Private individuals only*, with your own accounts or those of family and acquaintances you help, where it said *Households only* (workplan 0176 D19). **Edited in place on 2026-12-24** (the owner: *"yes to all"*; workplan 0139): §10 says that you can also close your organisation yourself, in the app on the *Team* page (workplan 0144 T8). **Edited in place on 2026-12-29** (the owner: *"18: yes to each"*; workplan 0189 T18, small finding o): under their *Last updated* line the conditions list, by its day, what changed since the launch on 2026-12-22, in both languages: §10's sentence of 2026-12-24; no section changed. **And once more that day** (the owner, to the same question: *"Yes"*; workplan 0176 T10): §9 and §10 say *a link* where they said *grant link*, and §8 says to send somebody who wants to follow a migration the link of the person it is for, which shows counts and states once every account is connected, where it said *that migration's progress link*; the list's line for the day says so. **Edited in place on 2026-12-30** (the owner: *"Haal ook het noemen van de oudere wijzigingen weg, zodat die er alleen bij komen bij versie wijzigingen."*; workplan 0189 T18, small finding o): the list of what changed since the launch, which stood under the *Last updated* line since 2026-12-29, is out, in both languages; no section changed, and the page says what changed again when the number does. **Edited in place on 2027-01-02** (the owner, asked about one sentence in each of the three texts: *"Yes"*; workplan 0190): §8 lists having a migration start over among what an admin cannot do. Pinned in `ACCEPTED_WORDS` under 1.0. No placeholder. Rendered since 0139 T3, outside the site's nav, at `/alpha.html` and `/nl/alpha.html` (below) |
| `subprocessors.md` | `0.2 (draft — not yet published)`; 2026-09-28 | English only. Unpublished until the first business customer: during the Alpha, privacy §7's table is the complete list (rec-subprocessors-url (a)). Not rendered (below) |
| `dpa.md` | No *Version* line: its *Status* line says `draft v0.2`; 2026-09-28 | English only, on purpose. Unpublished until the first business customer, and corrected in one pass before then (dpa-unpublished-until-business (a)). Not part of the Alpha, which admits private individuals only (Alpha conditions §1; 0139 open question 6) |

**The three rendered texts are final.** On 2026-10-05,
`OWNPACE_APP_URL=https://app.ownpace.eu node site/build.mjs --public --check` reports
`0 legal page(s) marked draft` and `0 unfilled placeholder(s)` and exits 0. Until then it
reported `4 legal page(s) marked draft` and refused. `subprocessors.md` and `dpa.md` stay drafts,
and the site does not render them.

## The placeholders

The documents carry `«PLACEHOLDER»` tokens for facts only the owner can supply. **Every
placeholder used in a document must be listed in the table below** — `scripts/legal-docs.unit.test.ts`
fails if one is not, which is what stops a new placeholder being added and quietly forgotten
until a customer reads it. The test reads the privacy policy, the terms and the Alpha
conditions, in both languages (its `DOCS`). The table also lists what `subprocessors.md` and
`dpa.md` use, by hand, until the build renders them. A token that is filled, or no longer used,
leaves the table, and the list under it says what became of it.

| Placeholder | Used in | What fills it | Who |
|---|---|---|---|
| `«REGISTERED_ADDRESS»` | `dpa.md` (the parties, briefing). No rendered text | Archico B.V.'s registered address: its vestigingsadres as the KvK register shows it. **The owner, 2026-09-28** (rec-address (c), *"Leave the address out during the Alpha"*): it is out of privacy §1 and terms §1 and §15 during the Alpha (below). The DPA is for business customers, who come after the Alpha, so its parties keep the token. It is filled before 0086 T5 publishes `dpa.md`, with the address privacy §1 and terms §1 print by then | The owner (0139 T0), before the first business customer |
| `«SUBPROCESSORS_URL»` | `dpa.md` (§8, Annex C, briefing); `subprocessors.md` (briefing). No rendered text | The address at which `subprocessors.md` is published. **The owner, 2026-09-28** (rec-subprocessors-url (a), *"§7's table is the complete list"*): during the Alpha, privacy §7's table is the complete list of sub-processors, and says so (*"This table is the complete list of our sub-processors."* / *"Deze tabel is de volledige lijst van onze subverwerkers."*). `subprocessors.md` is published with the DPA, when the first business customer arrives (0086 T5; dpa-unpublished-until-business (a)), with a Dutch text and the same version, and the token is filled then. It left privacy §7 on 2026-09-28 | The owner decides when; 0139 T10 renders it |

**Filled, or no longer used.** None of these is in a rendered text any more. Some briefing
comments still name them, to say what filled them.

- `«REGISTERED_ADDRESS»`: left out of the rendered texts on 2026-09-28, for the Alpha. The owner
  first asked *"My address, is it needed? I also live there, and rather have correspondance by
  email."*, and then chose rec-address (c), *"Leave the address out during the Alpha"*, with the
  note *"KVK number: 73922706"*. Privacy §1, terms §1 and the §15 model form now name Archico
  B.V., trading as Ownpace, its KvK number, its VAT number and `support@ownpace.eu`, and say we
  correspond by email. A hidden comment beside each says the address returns before the first
  paid tier, after the lawyer's pass, or sooner if the lawyer asks for it. `dpa.md`'s parties
  keep the token, not rendered (the table above). The option said what it costs: BW 3:15d asks
  a company that offers an online service to show the address where it is established, probably
  also for a free service, so leaving it out probably breaks that rule. The risk is small for an
  Alpha by invitation, and the KvK register shows the address anyway. The lawyer confirms (terms briefing, question 22). No
  address is written in this repository.
- `«VAT_NUMBER»`: filled 2026-09-28 in privacy §1, terms §1 and `dpa.md`'s parties (fact-vat
  (a)), written exactly as the owner gave it: *"NL8597.110.06.B01 (VIES might validate it only
  without dots/spaces, but in legal document that doesnt mater.)"*. Its form is that of a Dutch
  btw-id, and its nine digits pass the 11-proof; it was not checked against VIES from here. The
  same number qualifies VIES checks on live, in `VIES_REQUESTER_VAT_NUMBER` beside
  `VIES_REQUESTER_MEMBER_STATE=NL` (both or neither; 0111 T2). The owner sets both in live's
  `.env`. A VAT number in a unit test's fixture is a format example, never this one.
- `«PRIVACY_HISTORY_URL»`: filled 2026-09-28 in privacy §13 (rec-privacy-history-url (a),
  *"Link to the file's history in the public repository"*): one link per language,
  `https://github.com/Robbes/Ownpace/commits/main/site/legal/privacy.md` and
  `https://github.com/Robbes/Ownpace/commits/main/site/legal/privacy.nl.md`. §13 also says that
  the history shows drafts that were never published, each marked by its *Version* line. GitHub
  is in the US; privacy §8 names it only as a route the reader chooses. Keeping each published
  version on `www.ownpace.eu` itself stays a later build change (0139 T10).

- `«HOSTING_REGION»`: filled 2026-09-28 in privacy 1.2 (§7) and `subprocessors.md` 0.2 with
  *the Netherlands* (NL: *Nederland*). The owner: *"app/site hosting is in The Netherlands,
  through NetBird (Germany) delivers the forward proxy."* The machine that the service, its
  databases, its sign-in service and this website run on during the Alpha (0139 D5; T0 fact 6)
  is in the EU, as privacy §8 requires. No company houses the machine or can reach it: the owner
  chose subprocessors-machine-housed (a) on 2026-09-28, *"No. I keep it and run it myself, for
  Archico B.V."*, so there is no hosting row. If that changes, the company is a row in privacy §7
  and `subprocessors.md`, with its own data-processing agreement, before the first tester is let
  in.
- `«INGRESS_PROVIDER»`, `«INGRESS_REGION»`: filled 2026-09-28 in privacy 1.2 (§6's transfer
  bullet, §7's first row) and `subprocessors.md` 0.2 with *NetBird GmbH*, in *Germany (EU)*
  (NL: *Duitsland (EU)*), from the same answer. *"Forward proxy"* is read as the service in
  front of the machine that ends TLS for `app.`, `id.`, `status.` and `www.ownpace.eu`, which is
  what the repository says of it (`managed.yml`: *"netbird terminating TLS on 443"*; 0091:
  *"Routing and TLS are netbird's"*), and NetBird's documentation says its hosted proxy, for an
  HTTP service, *"terminates TLS at the edge"*. Germany is in the EU, so privacy §8 needs nothing
  for NetBird GmbH itself; where its proxy and its log run, the owner keeps Germany and asks
  NetBird (below). **The owner, 2026-09-28** (dpa-netbird-agreement (a), *"Yes, it is already
  accepted"*): *"NetBird GmbH ("NetBird") terminates the TLS, and uses WireGuard tunnel with the
  backend towards the hosting provider. Check https://trust.netbird.io (whitelisted for you) for
  overview, subprocessors and other info. https://netbird.io/terms lists the reverse proxy in
  3.1"*. So the entity name is the owner's, the agreement is accepted, and TLS ends at NetBird in
  HTTP mode, not passthrough. Privacy §7's row and `subprocessors.md` now say that NetBird carries
  connections on to our machine through a WireGuard tunnel, and that it keeps its own log of each
  request for 7 days: the time, the IP address and a location derived from it, the page asked
  for, including the secret part of a link, how much was sent each way, and the answer's status
  and how long it took (ops-trust-proxy: that line comes in every option). **Read 2026-09-28:**
  NetBird's terms (`https://netbird.io/terms`), privacy policy (`https://netbird.io/privacy`) and
  imprint; the data behind its trust center, from the API `trust.netbird.io` loads
  (`https://api.eu.scytale.ai/views/trust-center/public/page-data`), because the egress proxy
  still refuses `trust.netbird.io` itself; and its documentation, from its source
  (`github.com/netbirdio/docs` at `33d1b212`). They confirm the entity (NetBird GmbH, Berlin, HRB
  237529 B, in the imprint and the privacy policy; the terms give no address), that the proxy
  ends TLS for HTTP services and forwards through an encrypted NetBird (WireGuard) tunnel, what
  its log holds and its 7 days on NetBird's cloud, and that terms §3.1 say NetBird *"does not
  monitor or control the content of traffic transmitted via Reverse Proxy"*. Terms §13 say
  NetBird's data-processing agreement applies to processing on the customer's behalf; the trust
  center lists it as a PDF, not restricted, uploaded 2026-06-23, which could not be downloaded
  here. The trust center lists 18 sub-processor entries, each with no location. **Not stated in
  any source read:** where the proxy and its log run (the documentation calls the cluster
  *"eu"*; terms §3.1 promise no *"specific geographic routing"* and let NetBird *"Modify,
  suspend, or discontinue certain proxy endpoints or regions"*), at which provider, and whether
  any of NetBird's own sub-processors receives the proxy's traffic or its log. **The owner's
  answers, 2026-09-28** (privacy's to-do on NetBird, (a) to (e); 0139's Status quotes each):
  (a) NetBird's terms and data-processing agreement were accepted on 2026-08-01 (the owner:
  *"01-08-2026"*, in Dutch date order). (b) The agreement covers the Reverse Proxy, the traffic
  it decrypts and its access log (*"It's covered"*), recorded as the owner's confirmation. What
  it says of sub-processors, of announcing a new one and of objecting, and whether it states the
  7 days, is for the lawyer's pass, and does not block the Alpha. (c) *"Take Germany, I'll ask
  later on"*: privacy §7's and `subprocessors.md`'s *Where* stays *Germany (EU)*, the owner's
  choice, while the owner asks NetBird where the proxy and its log run (`app.`, `id.` and
  `status.ownpace.eu` resolved to the cluster `eu1.netbird.services` on 2026-09-28), at which
  provider, and whether any of NetBird's own sub-processors receives either. If the answer puts
  the proxy, its log or such a sub-processor outside the EU, privacy §7's *Where*, privacy §8 and
  DPA §12 name it. An owner's to-do, not before the first invitation. (d) *"No pin, but SSO
  on"*: no PIN, and NetBird's sign-in (SSO) on for the hosts NetBird serves; then the owner's
  choice, *"Off everywhere at launch"*: SSO off on every `ownpace.eu` host, `app.`, `id.`,
  `status.` and `www.ownpace.eu`, before the first invitation (*To build or to do*, below), so
  no NetBird sign-in sits in front of the service and NetBird's log keeps no user ID for testers.
  (e) Terms §3.1 say the Reverse Proxy cannot be used to *"Resell, sublicense, or
  commercially exploit Hosted Proxy Services unless explicitly authorized in writing by
  NetBird"*. *Hosted Proxy Services* is not defined, and the terms do not say whether running
  one's own paid service behind the proxy is commercial exploitation. The owner: *"I need to ask
  commercial usage."* The owner asks NetBird in writing, and whether the free Alpha itself counts
  is part of the question; the answer is needed before the first paid tier at the latest. The
  proxy is *"currently in beta"* (the documentation), and *"provided on a shared, best-effort
  basis"* (terms §3.1). **Our own logs**
  (ops-trust-proxy (b), *"Keep visitors' addresses in all our logs"*): live sets `TRUST_PROXY`,
  so the API reads the visitor's address from what NetBird passes on, and both nginx logs record
  that address: the app's (`apps/web/nginx.conf.template`, format `ownpace_combined`, which
  records `$remote_addr` only today) and the website's (`deploy/compose/www-nginx.conf`, which
  sets no `access_log` or `log_format` today, so the image's default applies). Privacy §4.5 says
  our server logs record *"your IP address, which NetBird passes on to us"*; a comment beside it
  says what live must set. Check a log line of each on live (0132 T3 (d)).
- `«UNADMITTED_SIGNIN_RETENTION»`: filled 2026-09-28 in privacy 1.2 (§9): 30 days after the
  sign-in account was created, unless a request for access with that address is still open (NL:
  *30 dagen nadat het is aangemaakt, tenzij een aanvraag voor toegang met dat adres nog
  openstaat*). The row now says such an account opens nothing. The owner: *"30 days is ok, but
  those are free no further used accounts?"* Unused, yes; free-tier, no, and nobody is billed.
  Self-registration is on at `id.ownpace.eu` (0095), so anyone can create a sign-in account, and
  it opens nothing in Ownpace until an operator grants a request for that address
  (`setup-zitadel.sh`: *"An account here grants nothing on its own"*). The sign-in service still
  holds a name, an email address, a user name, a password hash, sessions and its event history
  for each, and sends each a verification mail through Proton; hence a period. **Decided
  2026-09-28** (ops-unadmitted-signin-cleanup (a), *"A daily script, built before the first
  tester"*): 0135 T8's script (`idp-strays.sh`) removes them, run with the machine's daily
  duties. It is **built** (0135 T8 (a) and (b)): `box-duties.sh` runs `idp-strays.sh --remove
  --at-most 20` on live once a day, once live's timer is installed (`docs/managed-bring-up.md`,
  *Live's daily duties*), and more than 20 at once waits for a person. Privacy §9's 30 days stay
  as drafted, and the first tester waits for live's first run. T8's rule also spares an address
  with an open invitation (0135, 2026-09-28).
- `«LOG_RETENTION»`: filled 2026-09-28 in privacy 1.2 (§9, *Server logs*) with a criterion, not
  a number: until the part of the service that wrote them is replaced (the app, its background
  tasks and this website at each update of the service; the sign-in service when its version or
  settings change), with no fixed period. Until the switch to the job runner (workplan 0167 T7),
  the row said *"for a background task, when its run ends"*, which held while Trigger.dev ran each
  task in a container of its own and removed it when the run ended. From the switch, the jobs run
  as processes in one worker container, which each deploy recreates with the app's (2026-11-22, the
  owner: *"Option A, but keep the policy on 1.0, since no tester has yet accepted it"*). The owner: *"Server logs: check
  ownpace repo on this."* What the repository shows: no compose file for live sets `logging`, so
  every container writes with Docker's default log driver, which keeps a container's output
  until the container is removed, with no limit of age or size. `deploy-live.sh` recreates the
  app's containers (a new image for each tag) and the website's (`--force-recreate`) at each
  deploy; the sign-in service's only when its image or configuration changes; the worker, which
  runs the background tasks, is recreated with the app's (Trigger.dev, which removed a task's
  container when its run ended, 0134 open question 6, is gone since alpha.18, workplan 0167 T9). The owner's month for
  container logs (0129 D2) exists as guidance only: `docs/managed-bring-up.md` tells the operator
  to set the journald log driver with `MaxRetentionSec=1month`, and lists it among the owner's
  steps for live, while 0134 open question 6 was answered (a), which is no journald. Nothing
  checks which driver the machine uses. **What would make a fixed period true**: the owner
  re-decides 0134 open question 6 for journald on the machine (`/etc/docker/daemon.json`
  `{"log-driver": "journald"}`, a journal retention of 30 days, and a short `MaxFileSec` such as
  `1day`, because journald deletes whole journal files, as systemd documents it); a check that
  fails when `docker info --format '{{.LoggingDriver}}'` is not `journald`, in `stand-up-live.sh`
  or `box-duties.sh`; then the row reads *30 days* / *30 dagen*. A size cap per service limits
  volume, not age, so it cannot support a number of days. **Decided 2026-09-28** (ops-log-driver
  (a), *"Docker's default, as the text says"*, with the note *"needs checking"*): the criterion
  stays. The owner checks the machine with `docker info --format '{{.LoggingDriver}}'` and undoes
  the journald setting if it is there, and the journald step comes out of
  `docs/managed-bring-up.md`. **If the machine logs to journald** until then, the row is wrong
  for that time. (Since 2026-09-29, on the branch named under *To build or to do*, the step is
  out and `stand-up-live.sh` refuses a machine whose driver is not `json-file` or `local`.)

- `«SUPPORT_RETENTION»`: filled 2026-09-28 in privacy 1.2 (§9, the row *Support mail and problem
  reports*): until the question or problem is resolved, and then 6 months more. The owner chose
  *"Until resolved + 6 months"* the same day, when asked how long report mails in
  `support@ownpace.eu` are kept (recorded in 0139's Status). Proton keeps a copy of the
  service's own sent mail in that mailbox (the owner's *"yes"*, 2026-09-28), so since that day
  privacy §4.5 says so, as do privacy §7's Proton row, `subprocessors.md` and, for the mail to
  people items were shared with, privacy §4.6. **The owner, 2026-09-28**, for those copies
  (privacy-sent-mail-copies (b), *"The support-mail rule: until resolved, then 6 months"*): the
  same rule as support mail, in the owner's own words, and privacy §9's rows say so. The option
  named its cost: a mail that answers no question, such as a sign-in code, has no clear end date.
  Nothing prunes the Sent folder; the owner does it by hand (*Before the draft markers come
  off*).
- `«LEGAL_ENTITY»`: filled 2026-08-30, Archico B.V., the owner's existing BV (the spelling
  checked against public KvK-registry mirrors). Whether "Ownpace" is registered as its
  handelsnaam is a question in the terms briefing (question 22). The owner, 2026-09-28:
  *"Ownpace is registered, check Ownpace-repo for the info: TRADEMARK.md"*. `TRADEMARK.md`
  then recorded a Benelux trademark *application* (1556706, filed 2026-08-30), and the texts
  could say *"Ownpace is a trademark of Archico B.V."*, with ™, and never *registered
  trademark* or ®. **2026-12-23:** it is registered, so the texts may say *registered
  trademark* and use ®, and every page's footer says *"Ownpace® is a registered trademark of
  Archico B.V."*. A registration is still not a handelsnaam: that is an entry of its own in the
  KvK register. **The owner,
  2026-09-28** (fact-trademark (b), *"Add it now; the KvK already shows it"*): privacy §1, terms
  §1 and `dpa.md`'s parties say *"Archico B.V., trading as Ownpace"* / *"Archico B.V., handelend
  onder de naam Ownpace"*. The option was for when the KvK extract lists the name; the owner's
  note is empty, and no extract was seen here.
- `«COMPANY_NUMBER»`: filled 2026-08-30, Archico B.V.'s KvK number.
- `«COURT_DISTRICT»`: filled 2026-08-30, Overijssel, from the seat (Wijhe). Since terms 1.3 it
  is the court for business customers only (§13); the lawyer confirms the wording (terms
  briefing, question 14).
- `«EMAIL_PROVIDER»`, `«EMAIL_REGION»`: filled 2026-09-28 in privacy 1.2 (§7, §8) and
  `subprocessors.md` 0.2 with Proton AG, in Switzerland, which sends the service's mail and holds
  the support mailbox. The owner chose the relay: *"I was hoping to reuse my proton SMTP"*
  (workplan 0133, Status, 2026-09-28). 0133 kept both as tokens until the owner's final-text
  pass; this revision fills them for the owner's review. **The owner confirmed them on
  2026-09-28** (*"yes"*): Proton AG, in Switzerland, stays; Proton's data-processing agreement is
  accepted for the account behind `support@ownpace.eu`; that account is Archico B.V.'s, not only
  the owner's own, as 0133 had it (*"my proton SMTP"*); and Proton keeps the service's sent mail
  in that mailbox (see `«SUPPORT_RETENTION»` above). Privacy §8 and `subprocessors.md`'s opening
  now name the adequacy decision, *(Art. 45 GDPR; Commission Decision 2000/518/EC)*
  (privacy-switzerland-wording (b)), and `dpa.md` §12 names Proton AG (dpa-q1-transfers (c)).
  Still to check: where Proton's agreement says Proton processes (the *Where* column says
  Switzerland). Switzerland is outside the EU, under an EU adequacy decision, so the old rule that
  the mail provider "must be EU" does not hold as written (see *What must stay true*, below).
- `«HOSTING_PROVIDER»`: dropped from privacy §7 and `subprocessors.md` on 2026-09-28. During the
  Alpha the owner administers the machine (0139 D5, the owner: *"It's all controlled by me and
  invite only."* and *"No one will be added to NetBird network."*; the plan reads it as *"Only
  the owner administers either."*). The service in front of it that ends TLS is not a hosting
  provider; it had tokens of its own, `«INGRESS_PROVIDER»` and `«INGRESS_REGION»` (above). A
  provider the service moves to after the Alpha is named in privacy §7 and `subprocessors.md`
  before any data goes there (Alpha conditions §11). **Owner, 2026-08-20: self-hosted today,
  landing on OVH (EU).** Do not write "OVH" into a text until the service actually runs there —
  a privacy policy naming a host the service is not on is the kind of inaccuracy that is worse
  than a placeholder, because a placeholder is visibly unfinished and a wrong name is not.
- `«DPA_URL»`, `«PRICING_URL»`: no longer used since 2026-08-30. Privacy §3 and terms §4 say the
  data-processing agreement is "available on request" until it is published (the draft is
  [`dpa.md`](./dpa.md), 0086 T5, **not optional** once a business customer's mail is involved),
  and terms §6 links [the pricing page](../../site/pages/en/pricing.md) directly.
- `«ALPHA_NOTICE_PERIOD»`, `«UPDATE_COPY_DAYS»`, `«ACCOUNT_CLOSE_PERIOD»`: filled 2026-09-28
  with 7 days each, in the Alpha conditions 1.0 (§5 and §11, §6, §10).

**What a final *Version* line looks like.** A `--public` build reads each rendered document's own
`**Version:**` / `**Versie:**` line, outside the briefing comment, and refuses while it says
*draft*, *concept*, *ontwerp*, *voorlopig*, *not yet published* or *nog niet gepubliceerd*, in any
case and anywhere in the line, or when there is no such line (`DRAFT_WORDS` in `site/build.mjs`,
[workplan 0139](../../docs/workplans/0139-the-legal-gate-for-the-alpha.md) T2). A final line is
the version number and none of those words, the same number in both languages: `**Version:** 1.2`
and `**Versie:** 1.2`. The owner's final-text pull request writes them once the owner approves
the text: after the lawyer's pass (0139 T1), or without it, as the owner did for the Alpha
conditions (1.0, 2026-09-28). `node site/build.mjs --public --check` then prints
`0 legal page(s) marked draft` and exits 0.

**The same pull request sets `LEGAL_DRAFTS`** in `packages/managed/src/legal-versions.ts` to
match, and pins the final words in `ACCEPTED_WORDS`
(`scripts/a-version-the-tester-accepted.unit.test.ts` fails until both agree with the texts). The
app asks nobody to accept anything while any text is a draft, because a draft's number is the one
its final text carries: an acceptance of draft 1.2 would be recorded as one of final 1.2 (0139 T3,
review of 2026-09-29). **From then on, a text that changes gets a new number**, in both languages
and in `LEGAL_VERSIONS`, and every tester is asked again; the guard fails when a final text's words
change under the same number. This is the owner's rule for the Alpha conditions
(alpha-version-number (a)), applied to all three. Its other half applied until the launch on
2026-12-22: while no tester had accepted any version, a text stayed 1.0 and was edited in place, on
the owner's word that no tester had accepted (the comment beside `ACCEPTED_WORDS` records each
time). Since the launch, words that change need a new number, or the owner's recorded decision to
keep the one they have: `kept`, beside the words in `ACCEPTED_WORDS`, names its day and the file it
is written in, and the guard fails without it (0139 T3).

**A text says on its page what changed when its number changes, and not for an edit in place**
(the owner, 2026-12-30: *"Haal ook het noemen van de oudere wijzigingen weg, zodat die er alleen
bij komen bij versie wijzigingen."*). From the day before each of the three texts listed, under its
*Last updated* line, the days since the launch on which its words had changed under 1.0 (workplan
0189 T18, small finding o). Those lists are out, in both languages. What changed under 1.0 stands
in the table above, by its day, and in each file's history on GitHub, where privacy §13 sends a
reader. The *Last updated* line keeps saying the day. **A text that takes a new number** says there
what changed, in both languages: a line for each number after 1.0, oldest first, with the day it
came, `- **1.1, 2027-01-15.** ...`. The guard holds both halves, so a new number cannot come
without its line. `site/a-legal-page-that-says-what-changed.unit.test.ts` holds what the page draws
at its header.

**Before the draft markers come off**, some sentences need code, machine or owner steps that are
not done yet. The markers came off on 2026-10-05, in the owner's final-text pull request, on the
owner's approval; what is still open below is owed before the first invitation, or later where
it says so. The owner decided each on 2026-09-28 (the answer's id is in brackets). Each is also
a comment beside the sentence, in both languages, where the text rests on it. **Done:**

- *Problem reports by mail* (privacy §4.5): merged as #1318 (`0c019ab8`, 0130 T5), and on this
  branch. True on live once live's `.env` has no `ZAMMAD_URL`.
- *Acceptance, with version and time* (terms §1, Alpha conditions §2, privacy §4.4;
  terms-acceptance-route (b)): the in-app screen, 0139 T3, built 2026-09-28. While the deployment
  runs the Alpha (`OWNPACE_STAGE=alpha`, which live sets), the app shows the Alpha conditions, the
  privacy policy and the terms, each linked in the reader's language with its version, after
  sign-in and before any other page; records one row per text with the version, the language and
  the time (`legal_acceptance`, managed migration 0032); asks again whenever a version changes;
  and refuses to store any access (adding a connection, giving one a new key, creating a
  migration, issuing a grant link) until the current versions are accepted. The app's numbers are
  `LEGAL_VERSIONS` in `packages/managed/src/legal-versions.ts`, and
  `scripts/a-version-the-tester-accepted.unit.test.ts` fails when a text's *Version* line and
  that number differ: **a new number here is a text every tester accepts again, so change both in
  one commit.** **Nobody is asked while any text is a draft** (`LEGAL_DRAFTS`, review of
  2026-09-29): on live, asking starts with the release that carries the final texts (*To build or
  to do*, below). The record is kept with the account and erased with it (0139 open question 4,
  answered 2026-09-29: erased with the organisation), and a member who leaves keeps theirs until
  then (privacy §9's row). Not built: Alpha conditions §11's *"your migrations carry on under the
  new conditions only once you have accepted them"*, for after the Alpha.

**To build or to do**, before the first invitation unless it says otherwise:

- *Acceptance starts with the final texts* (terms §1, Alpha conditions §2, privacy §4.4; 0139
  T3): **built 2026-10-05** in the owner's final-text pull request, which drops the draft words
  from privacy 1.2 and terms 1.3, sets `LEGAL_DRAFTS` to match, and pins their words in
  `ACCEPTED_WORDS` (*What a final Version line looks like*, above). **Still to do:** merged after
  v0.2.0-alpha.1 is tagged and the owner has read it, then alpha.2, with its own freeze (0141 T14
  says what a freeze is), two nights and a deploy (the owner, 2026-10-05: *"Two tags"*). Until
  that release is on live, live asks nobody, so the first invitation waits for it. The API's
  start log says which. **Done 2026-10-28:** live runs alpha.2, which carries the final texts.
  On 2026-10-29 its acceptance screen asked for 1.0, and the six texts on `www.ownpace.eu` read
  1.0, dated 2026-10-19 (0139 Status, 2026-10-29).
- *The language on the record* (privacy §4.4; review of 2026-09-29): the record keeps the
  language each text was accepted in, and the draft of §4.4 now says so in both languages
  (*"in which language"* / *"in welke taal"*), as does the screen. **Kept** in the final text
  (2026-10-05), with the column (`legal_acceptance.language`, managed 0032).
- *A member who leaves* (privacy §9's new row; built with 0139 T3's review, and not covered by
  open question 4's answer, which is about the record after an erasure): the acceptance record of
  a member who is removed stays with the organisation until its data is erased. **Kept** in the
  final text (2026-10-05).

- *After closing, what the code does* (privacy §9, terms §11, Alpha conditions §10; terms briefing,
  precondition B): **done by rewording, 2026-10-05** (the owner, asked to reword the sentence or
  build the rest first: *"Reword to match the code"*). The three texts said *"nothing uses the
  access you gave us"*; they now say, in both languages, that no new work starts with it, that work
  already running finishes what it is doing and then stops, that a pass can carry on for about
  fifteen seconds and then finishes what it began, and that a daily check already under way can
  read, once, a whole Microsoft 365 organisation's list of mailboxes, and the list of its
  distribution lists and groups with their members' addresses (the members said so in review, the
  same day). What the code
  does, read on main `c25534b4` (the comment beside terms §11 has it in full): nothing new starts
  (the sync tick, `managed-sync-tick.ts:415`; a queued pass or a retry, `stopping-a-pass.ts:96`,
  `:114`; the credential builders, `build-deps-from-mapping.ts:300`, `:574`; every door,
  `closed-organisation.ts`). The close cancels the runs whose row names one, best effort
  (`close-account.ts:147-162`). A verification, a confirmation and a discovery ask before each
  listing, sample, item or collection (#1377); what is in flight finishes, with all its pages, and a
  file source's folder walk at the start of a discovery runs to its end (`discovery.ts:68-73`). A
  pass the cancel did not stop asks at most every 15 seconds at its gates (#1405;
  `pass-deadline.ts:138`, `domain-sync.ts:1505`, `:1517`, `:1688`) and finishes what is in flight;
  before its one read after the last item's gate, the owner's bin, it asks again whatever the clock
  says, and skips the read on a stop (review of 2026-10-05). The daily shared-address discovery
  (06:30 UTC) and drift check (07:00 UTC) read the list of open organisations once, at their start
  (`task-pools.ts:212`), and read only an `o365` source's directory
  (`directory-availability.ts:72-75`): the discovery its mail-enabled groups with each one's
  members' addresses (`graph-groups.ts`), the drift check its mailboxes (`graph-directory.ts`). No background task runs longer than an hour,
  a cutover three (each queue's limit in `JOB_CATALOG`, `packages/scheduler/src/pg-boss/catalog.ts`;
  until alpha.18, `apps/worker/trigger.config.ts`'s `maxDuration`); the texts promise no period. The DPA's Annex A, unpublished,
  still has the old sentence, and is corrected in the DPA's one pass before the first business
  customer. The app's own sentence for a closed organisation said *"nothing uses the access it
  gave"* too; since the review of 2026-10-05 it says *"No new work starts with the access it
  gave."* / *"Er begint geen nieuw werk meer met de toegang die zij gaf."*
  (`packages/shared/src/organisation-closed.ts`), and the API's answer to `DELETE
  /api/tenants/:id` (`apps/api/src/routes/tenants/index.ts`) says the same, in the same pull
  request.
- *The copy made right before an update, never longer than 7 days* (privacy §9, Alpha
  conditions §6; rec-copies (a)): built (0139 T6, 2026-09-28, review fixes 2026-09-29).
  `deploy/compose/copy-before-update.sh`, one directory,
  `~/.persistent/ownpace-live/copy-before-update`: `deploy-live.sh` takes the copy right before
  its checkout (the app's database, the sign-in service's database and the roles; until alpha.18
  also the task runner's database before a Trigger.dev upgrade, which `take --trigger` now
  refuses, workplan 0167 T9); `copy-before-update.sh delete`, or live's box
  checks every ten minutes by the same rule and stricter (`delete-if-proven`, 0132 T9), removes
  it once the update is proven (the last deploy since the copy took, its hold lifted, a pass
  since completed) and refuses before; the daily duties delete it once it is older than 6 days
  less an hour; `dump-idp.sh` writes only there on live (`trigger-version.sh` did too, until
  alpha.18 removed it). A rollback by
  day 6 starts with `copy-before-update.sh since`, which does again after the restore what was
  erased, closed or deleted after the copy (the operator runbook, *The copy before an update*).
  **Done 2026-10-28:** live runs alpha.2, which carries it. Its deploy took the copy on
  2026-10-27 at 20:56 UTC, which `take` does only while the daily duties' timer runs. The
  rollback was run once on live itself, before any tester, from alpha.2 back to alpha.1 (the
  operator runbook's steps 1 to 10, and step 11 as far as lifting the hold). No migration has
  run on live, so alpha.2's update is not proven, and unless a pass proves it first that copy
  goes after day 6 (0132 Status, 2026-10-29). *(Was: still to do: live
  runs a tag that carries it, with the daily duties' timer installed; the rollback run once on
  the test stack.)*
- *No daily copies of the task runner's database on live* (privacy §9; rec-drill (a)): built on
  the same branch. The drill is off live's duties in `box-duties.sh` (its duty is the copy's
  backstop, `copies`). Since alpha.18 there is no task runner's database to copy (workplan 0167
  T9): pg-boss's tables are in the service's own database, which the copy before an update
  holds, and the gate's restore drill is the sign-in service's database (`dump-idp.sh --drill`,
  on the test stack only). Privacy §9 no longer names the drill.
- *A sign-in account nobody let in, 30 days* (privacy §9; ops-unadmitted-signin-cleanup (a)):
  0135 T8's script, `idp-strays.sh`, run with the machine's daily duties. Built; it runs once
  live's timer is installed. The same run removes the sign-in account of someone removed from an
  organisation, 7 days after they were removed (privacy §9's row beside it; 0135 open question
  13, answered 2026-09-29: *"Samen number of days"*, and then *"7 days"*, the erasure window's),
  unless they are a member again or have an open request or invitation. An organisation erased
  less than 7 days after a removal takes the record with it; the runbook's *Tenant offboarding*
  removes such an account at the purge.
- *Searches and downloads on the support screens, 12 months* (privacy §4.5, §9;
  privacy-search-records (a)): a daily duty deletes those log records older than 12 months, over the
  owner's connection at the machine: `app_user`, the role every request runs as, cannot delete from
  that log, and after 0138 T3 step 2 the tasks' system role can, for the purge of an erased
  organisation, but its grant lets it pick rows by organisation, never by age. Built (0139 T6):
  `box-duties.sh` runs `support-read-prune.sh --delete` on live once a day as the duty `searches`;
  it runs once live's timer is installed. It deletes every read recorded with no organisation at 12
  months: besides a search and a download, the organisation list, the invoices kept after an
  erasure, and a log page not filtered to one organisation.
- *The sharing list goes with its migration* (privacy §4.6, §9; privacy-sharing-list (b)): built
  (0139 T6, 2026-09-29) on branch
  `claude/ownpace-public-readiness-y7orc6-the-sharing-list-goes-with-its-migration`, not merged.
  Deleting a migration (`DELETE /api/migrations/:id`) deletes that migration's `share_grant` rows,
  which have no foreign key to the migration, in the same transaction as the migration itself: a
  list that cannot be deleted keeps the migration too. A sharing rescan writes no list for a
  migration deleted while it scanned: the list's one writer holds the migration's row, so a delete
  either waits for the list and takes it, or comes first and the rescan writes nothing. The
  rollback from the copy before an update deletes them again with a migration deleted after the
  copy (`copy-before-update.sh since`); the erasure already deleted them by organisation, and
  `operator.sh clean empty-tenant` now deletes them with an organisation it removes. **Still to
  do:** merged, and live runs a tag that carries it. A list whose migration was deleted before
  that stays until the organisation's erasure, or until `clean empty-tenant` removes the
  organisation. Privacy's briefing and the comments beside §9 in both languages still say it is
  not built.
- *Server logs until the part that wrote them is replaced* (privacy §9; ops-log-driver (a), the
  owner: *"needs checking"*): the owner runs `docker info --format '{{.LoggingDriver}}'` on the
  machine and undoes a journald setting if there is one; the journald step comes out of
  `docs/managed-bring-up.md`. **Built** on branch `claude/ownpace-public-readiness-y7orc6-the-visitors-address-from-netbird` (0132's and 0139's
  Status, 2026-09-28 and 2026-09-29), not merged: the journald step is out of the managed guides,
  the breach procedure and the audit section read container output from Docker, not the journal,
  and `stand-up-live.sh` refuses a machine whose driver is not `json-file` or `local`. **Checked
  on the machine, 2026-10-05:** `docker info --format '{{.LoggingDriver}}'` printed
  `json-file`, so `stand-up-live.sh`'s check and privacy §9's row hold, and there is no journald
  setting to undo.
- *Visitors' IP addresses in our own logs* (privacy §4.5; ops-trust-proxy (b)): `TRUST_PROXY` in
  live's `.env`, and both nginx configurations (`apps/web/nginx.conf.template`,
  `deploy/compose/www-nginx.conf`) recording the address NetBird passes on. **Built** on the same
  branch: both nginx logs record the header NetBird sets as a field of their own, last, without
  believing it; live's `TRUST_PROXY` is 2 (3 if NetBird's cluster adds a hop), and
  `stand-up-live.sh` refuses anything else; the managed gate's public log replaces that field
  with `<client-ip>`. **Still to do:** 0132 T3 (d)'s check, one log line of each on live, once live
  stands.
- *Email and password only at the sign-in page* (privacy §4.4, §7, §8; ops-social-signin (a)):
  live's `.env` sets no `IDP_*` key.
- *Telemetry off* (privacy §8's negative; ops-telemetry (a)): the sign-in service checked and
  switched off. (Until alpha.18 also `TRIGGER_TELEMETRY_DISABLED`, ClickHouse and MinIO, which
  workplan 0167 T9 removed with Trigger.dev's plane.)
- *The service's mails go to the support mailbox* (ops-notify-addresses (a); privacy-tester-list
  (a)): `NOTIFY_TO`, `ALERT_TO` and `REPORT_MAIL_TO` in live's `.env` are all
  `support@ownpace.eu`. The request notices there are also the list of testers kept off the
  machine.
- *What the app says* (ops-app-sentences (a)): the grant mail (`packages/shared/src/notifications.ts`),
  the Alpha note (`apps/web/src/i18n/strings.ts`, `alpha.note.terms`) and the request form
  (`access.privacy`) are reworded, in both languages: *"we store only a hash of it, in the
  sign-in service we run"*; *"no backups, apart from one copy before each update, kept up to 7
  days"*; *"We keep what you type to decide on your request and to answer you; asking creates no
  account."* Built (0139 T4, 2026-09-29), merged the same day in #1375: all three, in English
  and Dutch, and the grant mail's alpha paragraph with the note, whose words it shares. Since
  2026-10-03 (0139 T4, merged in #1440) the request form's line also names privacy §9's period
  for a request, and links the policy, and the Alpha conditions during the alpha. Since
  2026-10-04 (0131 T1 (b), not merged) the Alpha note links the conditions and the tester
  guide on every page it stands on, and the grant mail and the invitation end their alpha
  paragraph with both addresses, in the mail's language. The app and the mails write *Alpha*,
  as these texts do (the owner, 2026-10-04, on #1439). Since 2026-10-04, later (the owner's
  welcome, 0131 D4's amendment, not merged), the Alpha note is the welcome and its two links.
  The *"no backups, apart from one copy before each update, kept up to 7 days"* sentence is in
  both mails, after the same welcome, and the conditions §6 say the same. The tester guide names
  the one copy before an update, but not its 7 days.
  `alpha.note.terms` is gone.
  **Still to do:** live runs a tag that carries it. *(2026-11-08: done since 2026-10-28, when live
  first ran `v0.2.0-alpha.2`, which carries #1460, merged 2026-10-04 with the welcome; live runs
  alpha.6 now. And since 2026-11-08 the tester guide says the copy's 7 days too.)*
- *A privacy line in the mail to people items were shared with* (privacy §4.6;
  privacy-share-mail-notice (a)): one sentence and a link to the policy, in both languages, in
  `packages/shared/src/share-announcement.ts` and its copy in
  `docs/cutover-communication-templates.md`, before the first tester uses the feature. Built on
  the same branch, merged the same day in #1375: on the managed service the mail closes with
  *"Ownpace, the migration service that sent this message, keeps your address and the names
  of these items; its privacy policy says why, and for how long:"* and the policy's address in
  the mail's language, and Template 6 carries the same line. The address is on the site the app links:
  `managed.yml` hands `VITE_LEGAL_SITE_URL` to the api as `LEGAL_SITE_URL`
  (`packages/shared/src/privacy-policy-link.ts`). An appliance's mail has no such line; its
  owner sends it, and this policy is not theirs. **Still to do:** live runs a tag that carries
  it; the lawyer reads the sentence with question 2 of the privacy briefing.
- *By hand, by the owner*: the service's sent mail and support mail pruned in Proton, until
  resolved and then 6 months (privacy §9; privacy-sent-mail-copies (b)); a family member's
  Google address taken off Google's test list with the tester's, at erasure, or sooner if asked
  (privacy §6, §9, Alpha conditions §9, §10; alpha-s9-family-google (a)); and the query that
  answers a request for what the support log records about someone, written once in the operator
  runbook (privacy §4.5; privacy-read-log-copy (a)).
- *The sign-in service's history* (privacy §4.4, §9; privacy-signin-history (a), the owner:
  *"still needs to be checked."*): remove a test account on the test stack and look at what
  stays. §9 now says the entries are kept as long as we run this sign-in service, because it
  cannot remove them; if the check shows they go, the comment beside §9 has the other wording.
  **The owner's one check before the final-text pull request merges** (2026-10-05): if it shows
  the entries go, §4.4 and §9 change in that pull request, under 1.2, before anybody can accept.
- *No NetBird sign-in in front of the service* (privacy §7's row and the comment beside it;
  privacy's to-do on NetBird, (d)): the owner, 2026-09-28, *"No pin, but SSO on"*, so NetBird's
  sign-in (SSO) is on for the hosts NetBird serves; then the owner's choice, *"Off everywhere at
  launch"*. Before the first invitation it goes off on every `ownpace.eu` host, `app.`, `id.`,
  `status.` and `www.ownpace.eu`, and no other NetBird sign-in (password or PIN) takes its place,
  so NetBird's log keeps no user ID for testers, as §7's row says. To check: from outside the
  NetBird network, a request to each of the four hosts is answered by the app, the sign-in
  service, the status page or the website itself, not by NetBird's sign-in page. **The check is
  built** on the same branch: the exposure probe (0132 T3 (c)), dispatched on a GitHub-hosted
  runner, asks each of the four and fails a redirect to NetBird's identity provider, NetBird's own
  page, anything else that is not the service, and no answer. **The dashboard half, 2026-10-05:**
  *"Netbird: no SSO or password, i checked."* (the owner). **Still to do:** the proof from outside
  the NetBird network, a dispatch of the probe that passes, which comes with live.
- *VIES on live* (fact-vat (a)): `VIES_REQUESTER_MEMBER_STATE` and `VIES_REQUESTER_VAT_NUMBER` in
  live's `.env`.

**Later, not before the first invitation:** the export of the migration records that terms §11
and DPA §10 promise (terms-s11-export (a), dpa-q3-return-of-data (c)), made by hand until
[workplan 0155](../../docs/workplans/0155-the-migration-records-handed-over.md) builds it; the
background tasks' records reset at the end of the Alpha (privacy §9; privacy-task-records (a)),
one step in the end-of-Alpha routine; the order button, the confirmation step and the withdrawal
function before the first paid tier (terms-unbuilt-paid-steps (a)); ADR-0037's minimum TLS
versions, after which privacy §11 gains a line (privacy-tls-wording (a)); and NetBird's two
answers to the owner (privacy's to-do on NetBird; the filled list above): where its proxy and its
log run, at which provider, and whether its own sub-processors receive either ((c); privacy §7's
*Where* and §8 change only if the answer is outside the EU), and, in writing, whether the Alpha
or a paid service behind the proxy is commercial use under its terms §3.1 ((e); before the first
paid tier at the latest). The lawyer's pass reads NetBird's agreement for its sub-processors, how
a new one is announced, the right to object and the 7 days ((b)).

The full list is in the terms briefing (A to F), the privacy briefing (*Still to do before the
first invitation*), the Alpha conditions' briefing and 0139's Status block of 2026-09-28.

**Which language counts: the English, with §13's exception** (the owner, 2026-10-05:
*"English governs, with the exception"*). `privacy.nl.md` and `terms.nl.md` follow the English
section for section. Terms 1.3 §13 keeps v1.2's rule: the English governs, except where
mandatory consumer law provides otherwise. The note the site prints above the Dutch privacy and
terms pages (`translationNote` in `site/copy.mjs`, which `site/build.mjs` prints for those two
pages only) says the same since 2026-10-05: *"Deze vertaling is er voor uw gemak. Bij verschillen
is de Engelse versie de tekst die geldt, behalve waar dwingend consumentenrecht anders
bepaalt."* Until then it left the exception out. The privacy policy and the Alpha conditions have
no language clause of their own. Whether Dutch consumer law permits a translation to be purely
"for convenience", for a Dutch-first Alpha, is a question that cannot be answered from inside
this repository, and stays the lawyer's (terms briefing, question 15).

**A lawyer reads them before the first paid tier.** The owner deferred that pass on
2026-09-27, and on 2026-10-05, asked whether the lawyer reads the texts before the first
invitation, answered *"Lawyer is fine, we move forward. Finalize what is left."*, read as the
Alpha on the owner's own approval and the lawyer's pass before the first paid tier. The owner
reviews the texts first; the questions for it are in the briefing comments at the
top of `privacy.md`, `terms.md`, `alpha.md` and `dpa.md`. The texts are written to be accurate
about what the software does — which is the half that is hard to get right from outside and easy
to get wrong from inside — not to be a substitute for advice about Dutch and EU law.

## What must stay true in them

These are not stylistic preferences; each one is a claim the code currently supports, and a
change to the code that falsifies one is a change that has to update the document in the same
commit.

- **Self-host sends us nothing.** No telemetry, no usage counts, no error reports. The privacy
  policy opens with it because it is the strongest thing there is to say and it is checkable.
  Counting visits to this website (below) does not touch it: the appliance serves no website
  (`deploy/selfhost` has no website service) and counts nothing.
- **Visits to this website are counted from its server logs, as totals that identify nobody**
  (privacy §4.5, §5 and §9; the owner, 2026-10-05: *"go with GoAccess on the logs and the
  sentence. id and status we skip for now, no netbird api tokens..."*). Only
  `www.ownpace.eu`, from the access log its nginx writes (`deploy/compose/www-nginx.conf`,
  format `ownpace_site`), on our machine; nothing on `app.`, `id.` or `status.ownpace.eu`, no
  script, cookie or banner on the page, nothing sent to anyone (the owner reads the report of
  totals on the machine, or on their own device over the mesh), and NetBird's own log not read.
  The sentence is true only of a GoAccess run that keeps its report of totals and **no database
  of its own**: `--persist` keeps, per day, a fingerprint of each visitor (a hash of the full IP
  address and the browser) and which pages each one asked for, and `--anonymize-ip` masks the
  address only in the report. So no `--persist` or `--restore`; `--ignore-panel` for `HOSTS`,
  `GEO_LOCATION`, `ASN`, `REFERRERS` and `REMOTE_USER`; and no copy of the log left behind, a
  killed run's included, so §9's *Server logs* row holds. **And nothing but totals reaches the
  report**, because GoAccess copies text a visitor or a link chose into it word for word: no
  campaigns (`--ignore-panel=UTM_CAMPAIGNS`, or the query cut before GoAccess reads it: it keeps
  nine `utm_` values as the link carried them, a name or an email address among them, and the
  sentence names no campaigns); a request answered with a 4xx or 5xx status counted under a
  fixed name, not its path; a browser and a system by name and a version of digits and dots;
  and a referring site by its name, never an IP address. The reports are deleted when the
  website is taken down for good (§9's *"As long as we run this website"*), and the run counts
  on live only once the site publishes the sentence and §5's purpose. The comment beside privacy
  §4.5 cites GoAccess's source (the tag v1.12, `ef3c4f3c`) for each. Unlike the claims around
  it, this one has no code behind it yet: until the run exists, nothing is counted, which is
  less than the text says, never more; the run must meet this bullet when it is built.
- **We are controller for the account; for migration content it depends on the customer**
  (privacy §3): processor for an organisation (ADR-0035 §17), and — draft position, lawyer to
  confirm — controller for a household migration, because Art. 2(2)(c) leaves the migrating
  parent outside the GDPR while recital 18 keeps the provider inside it (workplan 0111 §"Who
  is the controller"). It decides the whole shape of the DPA, which stays a business
  instrument; the privacy policy carries the household half itself. During the Alpha only
  households take part (0139 open question 6, *"tester: households only for now."*), so only
  the household half applies there, and no DPA is involved.
- **The ledger holds metadata, not bodies** — natural keys, hashes, sizes, folders, timestamps,
  the name a person knows an item by (an event's or task's title, a contact's name, a file's
  name, and since 2026-09-18 a message's subject, once it is fetched) and the provider's error
  text (privacy §4.2). No body, no attachment, no file content. Saying "technical data" instead
  would be vaguer and no more honest, and §4.2 says plainly that the metadata can be revealing.
- **Nothing is deleted at the source, ever.** At the target nothing is deleted unless the
  customer approves it on the migration's *Deletions* or *Moves* page, or with *Start over*: each
  deletion, or a list after one confirmation that names how many (ADR-0024, ADR-0030; since
  alpha.21 no switch comes first, workplan 0173; *Start over* since alpha.63, workplan 0190). A switch, *the automatic removal of moved files' old copies*, removes the old copy of a
  file that moved at the source, after strict checks and without asking each time; deletions
  never apply unattended (ADR-0031). It is off until turned on (terms §2).
- **There is no reverse sync**, so the source stays the customer's fallback.
- **Everything runs in the EU, with one named exception.** Privacy §8 says the service runs in
  the EU; the machine is in the Netherlands, and the service in front of it that ends TLS,
  NetBird GmbH, in Germany (the owner, 2026-09-28). Where NetBird's proxy and its log run, no
  NetBird source states; the owner keeps Germany and asks NetBird (*"Take Germany, I'll ask later
  on"*, above). If NetBird's answer puts either outside the EU, §7's *Where* and §8 name it
  too. The exception is mail: Proton AG, in Switzerland, under an EU adequacy decision, sends the service's mail and
  holds `support@ownpace.eu` (the owner's choice, 0133, 2026-09-28). During the Alpha a tester
  also asks us to enter a Google address in Google's list of test users (privacy §6, §8). Since
  2026-09-28 §8 also names two routes to the US that the reader chooses, without calling them
  transfers: a vulnerability report through our GitHub form, and our mail to a mailbox at a US
  provider (privacy-other-transfers (b)). Whether the Google step stands beside the product's
  premise is the lawyer's to word (privacy-google-testlist-basis (a), left for the lawyer's
  pass). A migration off US cloud through a US-hosted tool is
  self-defeating; this is the product, not a compliance line, and anything else that leaves the
  EU changes privacy §8 in the same commit.
- **Google is offered as a source only**: there is no Google target to choose (privacy §6).
  The connections API has no Google target kind (`TARGET_KINDS` in
  `apps/api/src/routes/connections.ts`); a generic IMAP or DAV target is whatever server the
  customer names, which is why the policy says *offered* rather than *never*. The Limited Use
  commitments in privacy §6 are the ones
  [`docs/google-oauth-verification.md`](../../docs/google-oauth-verification.md) maps to
  Google's policy.
- **The billing promises are ADR-0014's**: tier derived not chosen, finishing lowers the bill,
  setup charged once on the highest tier, no billing from inattention, nothing past twelve
  months without re-confirmation. If ADR-0014 changes, terms §6 and §8 change with it. During
  the Alpha nothing is charged, and the Alpha conditions §2 set terms §6 to §8 aside.

## What is deliberately not here yet

- **The alpha conditions, as a published page** ([workplan 0139](../../docs/workplans/0139-the-legal-gate-for-the-alpha.md)
  T2). [`alpha.nl.md`](./alpha.nl.md), the text testers read first, and [`alpha.md`](./alpha.md)
  were drafted on 2026-09-28 as version 0.1, at the owner's request, for the owner's reading and
  the lawyer's pass. The owner reviewed them the same day and set their *Version* line to 1.0,
  with no draft marker. The owner's answers of the same day changed §2, §4, §5, §6, §9, §10 and
  §11, on 2026-10-05 §8 and §10, and on 2026-10-19 §6 and §8, and the text stays 1.0 until the
  first tester accepts it; every change after that gets a new number (alpha-version-number (a)).
  #1639 numbered the words of 2026-10-19 1.1, and the owner put them back under 1.0 on
  2026-10-21, as no tester had accepted any version. The
  site build renders them since 0139 T3, outside the site's nav, and the app's acceptance screen
  links them (`LEGAL_PAGES` in `apps/web/src/services/legal-links.ts`); a `--public` build refuses
  them while their *Version* line says draft. They are published once live serves the site
  (0139 T10).
- **The DPA and the sub-processor list, as published pages** (0086 T5, 0139 T10). Drafts exist —
  [`dpa.md`](./dpa.md) and [`subprocessors.md`](./subprocessors.md), first written 2026-08-30
  and revised 2026-09-28, both at 0.2 — but they are not rendered by the site build, not linked
  from any published document, and not yet offered to anyone; until the DPA is published,
  privacy §3 and terms §4 say it is "available on request". Both stay unpublished until the
  first business customer (the owner, 2026-09-28: dpa-unpublished-until-business (a) and
  rec-subprocessors-url (a)). Before then, one pass fixes the DPA's known errors, answers the
  lawyer's questions, gives it a *Version* line, and publishes it with the list. During the Alpha,
  privacy §7's table is the complete list of sub-processors. Once the build renders
  `subprocessors.md`, it needs a Dutch text with the same version, because
  `scripts/legal-docs.unit.test.ts` holds every rendered document to one. A business customer
  cannot lawfully be onboarded without the DPA; the Alpha admits none.
- **A cookie statement of its own.** Privacy §5 says what there is: since workplan 0158 T2
  the app keeps its sign-in in one cookie of its own, `__Host-ownpace-session`, set by the API
  (`apps/api/src/routes/session.ts`) and readable by no script, and keeps only the language and a
  few choices in the browser's own storage; this website sets none and loads nothing from other
  servers, and the sign-in page sets the cookies that signing in needs. Until T2 the app kept the
  sign-in in the browser's storage and set no cookie (checked 2026-09-28).
  `scripts/the-privacy-text-names-the-sign-in-cookie.unit.test.ts` holds the sentence to the
  code: it fails on a cookie the API sets that §5 does not name, and on the token kept in the
  browser's storage again. The website's Content-Security-Policy starts `default-src 'none'`
  (`deploy/compose/www-nginx.conf`). Whether a separate cookie page is still wanted is the
  lawyer's question.
