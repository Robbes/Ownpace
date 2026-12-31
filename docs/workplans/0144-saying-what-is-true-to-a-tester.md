# Workplan 0144 — Saying what is true to a tester

> **In one line:** What a tester is told: a Dutch tester guide, a known-limitations page guarded by the feature matrix, corrected read-only wording on site and grant page, `APPLY_FLAG_WARNING`, a support contact, Request access on sign-in, organisation closure.

## Status — 2026-12-30 (update this block at the end of every session)

**2026-12-30: the nightly check of the operator's mail could be answered by an earlier night's
(T8).** Found and mended in a pull request of its own, for alpha.56. The managed gate closes an
organisation of its own every night, and then asks the mail catcher whether the operator was told.
That organisation had the same id every night, and the catcher keeps its last 500 mails. So from the
second night on an older mail could answer, with nobody told. The script said that the id was this
run's own, and so did the guard beside it. **Nothing says that a mail was ever missing:** the mail
has tests of its own, and they passed. **Now** each run makes organisations with an id and a name of
their own, and first removes what a run that died left. It also asks for the mail that the
organisation's own owner gets since alpha.55 (0189 T22). **Held by**
`scripts/the-mail-the-issuer-could-not-send.unit.test.ts`, which reads every search the gate makes in
the catcher for something that no earlier run can have had, and by
`scripts/a-mail-an-earlier-night-answered-for.unit.test.ts`, which runs the close and its mails
against stand-ins, with earlier nights' mails in the catcher. On the script as it was, that one hears
that the operator was told when nobody was.

**2026-12-24: the page of known limitations is built, and the app links it (T2, and 0131 T2 (b)).**
For alpha.43, merged in #2506.
`/known-limitations.html` and `/nl/bekende-beperkingen.html`, in every build of the site, in the
three parts §3 names. The home page's *Whatever cannot be moved* leads there, where it led to a file
of code; the fold beside the app's *Experimental* tag ends in a link to it, in a new tab, because
the form beside it is half filled in; and the tester guide links it under *Wat experimenteel is* /
*What is experimental*. The entries are in `site/limitations.mjs`, and
`scripts/a-limitation-the-tester-can-read.unit.test.ts` fails when the matrix's open gaps or the
app's own verdicts say something else. What differs from the plan:

- **Most of the third part stays after the Alpha.** Very large files, a new home that is not empty,
  a permission broader than needed and what ending a migration does are true in every build, so they
  have a kind of their own, `always`. The Alpha's part holds what the Alpha itself brings: no
  backups, Google's list of addresses and its seven days, and links opened in a chat or mail app.
- **The tagged sources are drawn from the *Leaving…* pages' data** (`site/sources.mjs`), so the two
  cannot say different things, on a stack that asks Google once or per product. The export archive
  is in it as those pages say it, *through an export*.
- **Two new homes not tried yet are named under that list**: Infomaniak, and Cirrux for mail and
  tasks. The app's tag is on sources only (0131, open question 5). *(Since 2026-12-31 it is
  Infomaniak alone: the owner tested Cirrux in full, 0160.)*
- **Two lines of the plan are left out, because they are no longer true.** A file over 8 MB reaches
  a JMAP target (0143 T3b, #1355), and a large Microsoft 365 mailbox no longer holds up its
  calendars, contacts and files (0143 T5, #1262).
- **It links nothing that is the Alpha's.** A visitor comes to it from the home page, and no page a
  visitor reaches links the tester guide or the conditions. So its Alpha part says each thing whole.
- **Lines the plan did not have**: Trash and Spam, a calendar somebody shares with you, Gmail's
  labels, and two files with one name in one folder.

Rows of the matrix that are no limit to a person taking part keep their reason in the file, and the
page does not show them. The owner read the Dutch on 2026-12-24: *"That reads correct."*

The browser suite walks to the page and on from it: from the home page's words, on a phone, to a
limit that stands on another page, with an accessibility check on the way; and from the fold in the
app, in a tab of its own, with the form still as it was. The Alpha's part is there in a build for the
Alpha and in no other.

**2026-12-23, later: five more sentences that were not right (T1, T2).** Found in a review of the
entries below, before they merged.

- **Billing** said, above a list that gives every tier its own limits, that the limits are the same
  on every tier. It says now that the list counts from the end of the Alpha, and that the Alpha has
  limits of its own, which a person sees before they start.
- **The largest file** of a deployment set below a gigabyte read *0.488 GB*. It is said in whole
  megabytes: *500 MB*.
- **Trash and Spam.** *A folder it does not mark is copied like any other* was not true of a folder
  inside one of them. Such a folder, one deleted in Outlook for example, stays behind now, in the
  copy and in the count, and the sentence says so (0162's entry of the same day).
- **The Apple card's Dutch** said that reminders are *onleesbaar*, a word for bad handwriting: they
  *kunnen niet mee*.
- **The first-copy email** and the 90 days' refusals: 0154's and 0170's entries of the same day.

The new Dutch is the owner's to read, with the rest.

**2026-12-23: the guide on Google asking again has a step less, and names the mail (T1).** *When
Google asks again* / *Als Google opnieuw vraagt* told the reader to press *Reconnect*, then *Connect
with Google*, and then *Check and replace*. The connection is now stored and tested as soon as Google
has answered (0140 T2 (b)), so the third step is gone. The passage also says that an email comes when
a migration stops for it (0030 T2). T1's read does not cover the two changed sentences yet: they wait
for the owner.

**2026-12-23: an owner closes their organisation from the screen (T8; open question 5).** Asked, the
owner answered: *"Close an organisation from the screen (0144 T8): yes. We need it."* T8 is built as
§3 says it, and §3 now says how. What the plan did not have:

- **The operator hears of it by mail.** Until now every close was the operator's own, so they knew
  the day on which two steps are theirs by hand (Alpha conditions §10): the Google addresses taken
  off Google's list of test users, and the sign-in accounts removed. An owner's own close tells
  nobody, and with a window of 0 the rows that say who was a member are gone within the hour. So the
  close mails the operator the organisation's id, the day, and the sign-in subjects, with no name and
  no address. The runbook's *Tenant offboarding* has both steps in order; the one for Google's list
  was in the conditions and in no procedure.
- **The guide has two ways to stop** (T1): *Sluit uw account zelf* / *Close your account yourself*,
  and *Of vraag het ons* / *Or ask us*, where it said that there was no button.
- **The sentence on when the erasure is complete is the Alpha's own.** It said that *backups that
  still contain* the data expire within 7 more days, to somebody who accepted *We make no backups*.
  While only the operator closed, they sent that sentence on; now an owner reads it on their screen.
  During the Alpha it says that there are none, apart from one copy before each update, kept up to
  7 days, in the words of the mail that let them in. Both dates are as before, and at the owner's
  screen, on the support page and at the command it is the same sentence (`erasureTimelineText`).
- **The accepted texts are not changed.** Alpha conditions §10 and terms §11 say that a tester asks
  us to close, which stays true. Saying there that they can also do it themselves is a sentence for
  the owner to approve.

The Dutch of the section, of the line at the top of the pages and of the guide's two bullets waits
for the owner's read.

**2026-12-23: the limits are said before *Start*, in a short place; the page of T2 stays proposed
(T2, T1).** A person met each limit instead of reading it. *Review and start* and the check step of
*Start a migration* now say four in one list (`LimitsBeforeStart.tsx`): the largest file, mail in
Trash and Spam, how many migrations an organisation can have at once, and that they take turns. The
numbers are the deployment's (`GET /api/limits`), each read through the function that enforces it,
so none is typed twice; the Billing page no longer says every tier is free *whatever its
concurrency*. The guide says, in *Voordat u begint* / *Before you start*, that Trash and Spam stay
behind, and in step 6 what the last screen tells. T2's page, held to the feature matrix, is not
built.

**2026-12-23: sentences that said more than the code does.** Said as they are now: who could still
read a password typed on a link's page (0174 §5.8's `grant.password.nobody`, and the same promise in
eight guides in both languages); the marks and the contact fields that travel, and that a calendar
somebody shares with you arrives as your own copy (`scope-manifest.ts`); calendars and contacts on
the site's page for a mail provider; reminders on the Apple card, the site and the operator's Apple
document; who may recommend somebody during the Alpha (the page about a recommendation, 0177 D18);
and, on *Finish*, a migration paused half way, which was told it was never started. The new Dutch is
the owner's to read.

**2026-12-23: the guide's Google section says what *Access blocked* means (T1).** The app links
that section above the first Google sign-in (`AlphaGoogleLine.tsx`), and says it tells what to do.
The section told of Google's first warning only: that Google lets in nobody but the addresses on
its list of test users stood in *Voordat u begint* / *Before you start*, which the link does not
open. It now ends on one sentence: *Meldt Google «Toegang geblokkeerd»? Dan staat uw adres
waarschijnlijk nog niet op de lijst van testgebruikers bij Google: mail het naar
support@ownpace.eu, en probeer het opnieuw na ons antwoord.* It says *waarschijnlijk* because
Google's page opens with the same words for other causes, as seen on 2026-09-01
(`google-consent.ts`). `AlphaGoogleLine.unit.test.tsx` holds the sentence in both languages, in the
section the link opens. The owner's read of the Dutch is open.

**2026-12-21: the guide's bullet on who takes part says the conditions' §1 (T1).** The guide's
bullet under *Wat de Alpha is* / *What the Alpha is* still said *Alleen voor huishoudens* / *Households
only*, with *uw gezin* / *your family's*, while the Alpha conditions' §1 says *Alleen particulieren* /
*Private individuals only*, with family and acquaintances, since 2026-12-19 (0139). Asked, the owner
answered: *"align the guide with §1."* So the bullet now reads, in the conditions' own words:
*Alleen particulieren. U doet mee als particulier, met uw eigen accounts, of die van familie en
kennissen die u helpt.* / *Private individuals only. You take part as a private individual, with your
own accounts, or those of family and acquaintances you help.* The words are §1's, which the owner
read in the same pull request (#2417), so nothing new waits for the owner's read.

**2026-12-19: the three passages accepted, with the fix (T0, T1).** The three passages the entry of
2026-11-30 below names, #2158's, #2198's and #2196's, were put to the owner again on 2026-12-19, as
item 7 of a numbered list of what blocked work, with the advice to accept them with the one fix
advised then. The owner answered: *"No wait in accept for now, drop the §4.4 sentence, rest as
advised"*. The reply does not name item 7, so item 7 takes its advice: the owner accepted the fix,
and the passages with it. The fix is made. Under *Als een familielid een link krijgt*, the guide
now says *Stuur ze zelf … Wij sturen ze nooit*, where it said *hem*; under *When a family member
gets a link*, *Send both yourself … We never send them*, where it said *it*. The member sends two
things there, the link and the message that comes with it. The home page's block for families
(`site/copy.mjs`) speaks of the link alone (*Stuur de link zelf … Wij sturen hem nooit*, *Send it
yourself … We never send it*), so it stays as it is. `site/site.unit.test.ts` holds the new words
in both guides and refuses the old; its case failed on the guide before the fix. **T1's read now
covers the guide's Dutch as it reads with the fix, those three passages included**, by the
owner's *"rest as advised"* to item 7.

**2026-12-18, index pass (0147 T3): T6 (a)'s refusal is merged.** Docs only. The entry of 2026-11-30
below, and T6's row, said the refusal of a live `.env` without a usable support address was on a
branch, not merged. It merged that day as #2246 (`dd06d59f`), is in every tag from
`v0.2.0-alpha.24`, and stands in `deploy/compose/deploy-live.sh` (:657-675) and `stand-up-live.sh`
(:736-737).

**2026-11-30, records: the guide's Dutch since the owner's read (T0, T1).** The owner's read of
2026-10-17 covered the Dutch guide as it then read, unchanged since 2026-10-11. Seven pull
requests changed its Dutch since. #1843's sentence under *Geen back-ups* is in the owner's own
words (2026-11-08, below). *Firefox* comes first among the browsers on the owner's instruction
(#2142; 0140's Status, 2026-11-25). The owner read the part on a family member's link and its
closing sentence (#2180, #2197; 0176's Status). Three changes have no read recorded of the guide's
own words: *U kiest zelf wat er wordt verwijderd* under *Voordat u begint* (#2158); the sentence
under *Google-adressen eerst* for a person who came in with a code (#2198); and, under *Als een
familielid een link krijgt*, the choices when making the link, the printed sheet, and the name
and number the page shows (#2196). They were put to the owner on 2026-11-30, with one fix advised
in the third: *Stuur ze zelf … Wij sturen ze nooit*, where the guide says *hem*, and in English
*We never send them*, where it says *it*. Until the owner answers, T1's read covers the guide but
for those three passages.

**2026-11-30: live's deploy refuses a support address testers cannot use (T6 (a)).** On the
branch `claude/ownpace-public-readiness-y7orc6-a24-support-address`; not merged. T6 (a) showed a
person to write to only once `VITE_SUPPORT_EMAIL` was in live's `.env`, and nothing refused a
`.env` without it: the pages then show a tester nobody to write to, before and after sign-in,
while the sign-in mails fall back to the service's public address. Advised to make the deploy
stop on it, the owner answered on 2026-11-29: *"support yes"*. So `deploy-live.sh`, at every
deploy, and `stand-up-live.sh`, at the first bring-up, refuse live's `.env` while the key is
empty as the web reads it, or is not one address as `setup-zitadel.sh` reads it, double quotes
and all, on which the bring-up stopped after the hold and the copy. Each refusal names the key,
never its value, with the line that sets it, before anything is fetched or written. The shape of
one address is spelled once, `SUPPORT_ADDRESS_SHAPE` in `stack-kind.sh`, and `setup-zitadel.sh`
reads it there. A deploy runs the checks of the script in live's checkout before it moves, so
the refusal first stands at the deploy after alpha.24 is on live; alpha.24's own deploy is run by
alpha.23's script, and its sheet reads the key by hand, by key and never the value. That the
line answers on live stays the owner's to see.

**2026-11-17: the operator closes an organisation from its support page (0139 T7 (b)); T8 is
unchanged.** A tester who asks to end their account is now closed by the operator from the
organisation's page under Support, or at the machine, through the function the owner's route
calls (`closeAccount`). T8, the owner's own Close on `Tenants.tsx`, is still proposed, and its
guard files still fail. The owner's reopen route now records `tenant.reopened`, which T8's Reopen
would call.

**2026-11-08: the guide says how long the copy before an update is kept (T1); T5's advice was done
(T5).** On the branch `claude/ownpace-public-readiness-y7orc6-a7-records`, merged as #1843
(`d227b15f`), on the owner's *"Build the recommended for alpha 7."* (2026-11-08, about 01:50 UTC).
- **T1.** *Geen back-ups* and *No backups* gain one sentence each, on the copy's 7 days. The Dutch
  is the owner's, given the same day on reading the first draft: *"Wij bewaren deze tot de update
  succesvol is doorgevoerd, en nooit langer dan 7 dagen."* The English follows it: *"We keep it
  until the update has been applied successfully, and never longer than 7 days."* The number is the
  Alpha conditions' §6, and both Alpha mails say the 7 days too (*"kept up to 7 days"*, *"die
  hoogstens 7 dagen wordt bewaard"*). The entry of 2026-10-04 left this to the owner because the
  Dutch needs the owner's read (0152 T0): the Dutch is that read; the English, made to follow it,
  waits for theirs. `site/site.unit.test.ts` now fails when either guide stops saying its sentence,
  or when the guide's days and §6's part.
- **T5.** Its row said *Proposed*. The advice before anybody connects, start with an empty
  destination or choose a target folder, has been in the guide since #1439 (merged 2026-10-04,
  `d7ffc16e`), in both languages (`site/pages/nl/alpha-handleiding.md`, *Begin met een lege
  bestemming* and *Is uw bestemming niet leeg?*; `site/pages/en/alpha-guide.md`, the same two
  bullets). The confirm screen's half, after, is still proposed.

**2026-10-17: the owner's Dutch read-through of the tester guide (T0 item 3, T1).** The owner,
verbatim: *"The Dutch read-through of the tester guide: ok"*. That is the Dutch tester guide of T1,
`site/pages/nl/alpha-handleiding.md` (served at `/nl/alpha-handleiding.html`), and nothing else:
the owner's answer names that guide only, so it is recorded as done for it alone. It does not
cover 0148 T0's reading of the Dutch card guides, which stays the owner's. The answer does not say
whether it was read against live's screens. The guide's text is unchanged. Recorded on
branch `claude/ownpace-public-readiness-y7orc6-the-owners-sign-in-answers`, not merged.

**2026-10-16: the permission report in the reader's language. On
`claude/ownpace-public-readiness-y7orc6-a-report-in-the-readers-language` (#1609), merged with
main after #1605.** The document a tester downloads from every migration's Finish page was
English only. Now `PermissionsHandover` asks for it in the screen's locale
(`fetchPermissionReport(mappingId, lang)`), `GET /api/permissions/report` and the appliance's
`/permissions/report` read `lang` with `localeOf` (Dutch only for exactly `nl`; nothing or
anything else is English, never a 400, so the smoke script and an operator's curl keep English),
and `renderPermissionReport`, `runPermissionInventory` and `mapGrant`'s `target` take it. The
Dutch headings, in #1605's words: *Wie kan wat zien, en wat gebeurt ermee*; *Wat het nieuwe
systeem doet met wat wij schrijven*; *Lees dit eerst: wat NIET is gelezen*; *Wat is gevonden*;
*De stappen die alleen u kunt doen*; the table *Wat | Wie | Recht | Op het nieuwe systeem*.
Values stay as found: addresses, folder names, rights (FullAccess, SendAs). A blind spot is said
in Dutch where #1605 wrote its Dutch (`reasonNl`, and `delegationReasonNl` passed through the
pass), which on managed is every sentence of ours. **Still English, and said so in the report
where it happens:** a provider's or an error's own words, the appliance's blind spots (its scans
carry no `reasonNl`), and the target's measurements (`measureTargetScheduling`,
`qualificationReportLines`). The Dutch report adds *"Een deel van de uitleg hieronder staat nog
in het Engels."* only when a blind spot has no Dutch, and *"Deze metingen staan nog in het
Engels."* under the target's heading only when its lines are the target's. `openapi.yaml`
documents `mailbox`, `mappingId` and `lang`. Proof:
`packages/core/src/a-report-in-the-readers-language.unit.test.ts` (no English fixed sentence left
over a fixture reaching every branch; `reasonNl` used; each note only when true),
`apps/api/src/routes/a-report-in-the-readers-language.unit.test.ts` (a source with no reader of
its own: fully Dutch, no note), a case in `apps/selfhost/src/decisions-routes.unit.test.ts` (the
note present), and the web's `operating-service.unit.test.ts` and
`PermissionsHandover.unit.test.tsx`: 14 failed before the change (10 `unit`, 4 `unit-browser`)
and pass after; `pnpm lint` and `pnpm typecheck` green. Open: the appliance's blind spots and the
target's measurements, in Dutch.

**2026-10-16: the last developer sentences a tester read.** What
#1592, #1595, #1596 and #1598 left, each said truthfully, in English and Dutch, with any
technical detail in the server log:

- **A Microsoft account connected with its own sign-in has its own sentences.** The
  `microsoft` kind (*Connect with Microsoft*, one person's delegated grant, the way an
  Outlook.com account is connected) was told to run `Get-MailboxPermission` in Exchange Online
  PowerShell, and that sharing needed an administrator's app registration. The kind is what
  tells it from `o365`, an organisation's own registration (`familyOf` in
  `apps/api/src/routes/permissions.ts`, the `o365`-only `APPLICATION_REGISTRATION_KIND` in
  `directory-availability.ts`). Nothing stored says whether such an account is personal or a
  work or school one (the consent goes through `common` and asks no `openid`), so the three
  sentences (`microsoftAccount…NotRead` in shared) are true of both: Ownpace does not read who
  else could open the mailbox, calendar sharing or OneDrive sharing for a Microsoft account
  connected with your own sign-in; note it from Outlook's settings. No menu path: Microsoft's
  own page could not be read from here to confirm one. `o365` keeps the PowerShell sentence.
  The Finish page's line follows (`permissions.blindSpot.microsoftAccount`).
- **The blind-spot frame in plain words.** *"These permissions could not be inventoried … at
  cutover"* is *"Who has access here was not read: … This does not mean nothing is shared —
  nothing was looked at, and any access given here stops working without warning when you
  switch over."* / *"Wie hier toegang heeft, is niet gelezen: …"*; the report's headings and
  the Sharing heading say *was NOT read* / *Niet gelezen*.
- **The Sharing checklist in Dutch.** A listing carries `reasonNl` where the sentence is ours;
  the rescan answers `blindSpotsNl` beside `blindSpots` (same order, the English where a
  sentence has none), and the page shows it to a Dutch reader.
- **Connect with Microsoft's failed code exchange** says a plain sentence per way of failing
  (`MICROSOFT_EXCHANGE_FOR_THE_OWNER`) and logs Microsoft's answer (`log.warn`), as Google's
  and Dropbox's do. Entra's named policy refusals keep their sentence.
- **A consent nobody is waiting for** is *"This sign-in cannot be finished: …"* /
  *"Deze aanmelding kan niet worden afgerond: …"* on all three callbacks, in the browser's
  language (`Accept-Language`), since no state says which.
- **JMAP's test lines** say *"Not measured: the server did not accept this user name and
  password (it answered 401)."* where they named the session document.

Proof: the new tests failed against the code before this change (14 in the API, shared, core
and orchestration, 5 in the web app) and pass after it; `pnpm lint`, `pnpm typecheck`, the unit
gate and the Finish and Sharing browser tests green. Left as they are, and why: Entra's
AADSTS65001/90094 sentences and the typed-registration one naming `MICROSOFT_OAUTH_TENANT`
(English only, pinned by 0148 T2 (d)); `MICROSOFT_ACCOUNT_IS_DELEGATED` (the appliance's
and the worker's, no longer on the managed report); the lifecycle, deletion and half-pair
refusals in shared and core that still say *cutover*, *mapping* or *deployment* (not shown to a
managed tester in any flow this branch could confirm); the web's *"not a DAV, JMAP or IMAP
error"* and *Unmeasured —* prefix.

**2026-10-16: T4 built, with 0149 T6. Merged in #1607
(`256734c2`).** The warning in front of the delete switch listed *"never a copy somebody has since
edited"* among the gates every removal passes, in both languages. Since 0149 T3 that holds for
files, calendar entries and contacts, and it never held for mail, which the tester guide already
said (*"With mail it does not check that"*, `site/pages/en/alpha-guide.md`:57-58, Dutch
`alpha-handleiding.md`:88-89). The warning now says it per data type:

- **EN:** *"… Every removal still has to pass every gate — positive evidence only (never an
  inferred absence), only items this tool wrote, and the mass-deletion breaker. A file, calendar
  entry or contact is also not removed if someone has changed it in the new system since this
  tool wrote it, or when that cannot be checked. Mail is not checked for changes: an email this
  tool wrote can be removed even if someone has changed it in the new system since. While this
  is off, nothing can be removed however the endpoint is called."*
- **NL:** *"… alleen items die dit programma zelf schreef, en de
  massaverwijderings-stroomonderbreker. Een bestand, agenda-item of contact wordt bovendien niet
  verwijderd als iemand het in het nieuwe systeem heeft gewijzigd sinds dit programma het schreef,
  of als dat niet kan worden gecontroleerd. E-mail wordt daar niet op gecontroleerd: een e-mail
  die dit programma schreef, kan worden verwijderd, ook als iemand die sindsdien in het nieuwe
  systeem heeft gewijzigd. Zolang dit uit staat, …"*

The opening sentence and the closing one are unchanged, so the switch still says it is the only
way anything is removed, and that nothing is while it is off. The drafted condition in §3 (*"where
it gave none, or cannot be asked, the removal goes ahead"*) was false after 0149 T3 and is not
used: the fail-closed half is *"or when that cannot be checked"*. Still in `@openmig/shared`
beside each other (class 4), so the appliance's panel says the same.

**Guard.** `scripts/a-warning-the-check-keeps.unit.test.ts`, keyed on the writers, as 0149 T6
said, not on core's `row.targetVersion !== undefined ?` form. It finds every class in
`packages/connectors/src` and `packages/engines/src` with a `removeItem` (seven), reads its data
type from the port it implements, and reads from the parsed source whether it refuses an edited
copy (`conflicted: true`, or the version handed to `removeDavResource`, which sends `If-Match`)
and whether it refuses one it cannot check (`unversioned: true`). Then, in each language: the
sentence listing the gates every removal passes names no edit check while a data type has none;
the refusal sentence names exactly the protected types and carries the fail-closed half; the
mail sentence names exactly the others. **Proved:** six of its eleven cases fail against the old
warning and pass on the new. **Mutations, all killed (6):** JMAP contacts stops answering
`conflicted`; `removeDavResource` removes without a version; JMAP mail starts refusing an edit
while IMAP does not; the English drops *contact*; the Dutch drops *of als dat niet kan worden
gecontroleerd*; the English puts an edit check back among every gate. **Gates:** `pnpm lint`,
`pnpm typecheck`, `packages/shared` and `scripts` unit (115 files, 1893 tests; 245 files, 5274
tests), the panel and i18n suites in `unit-browser` (2 files, 29 tests).

**Not changed:** `DELETION_GUIDANCE.apply` (`operating-contract.ts`, the API's English
`howToResolve`) still says *"refused for an item somebody has since edited on the target"* for
every data type. It is API prose, not what a tester reads in front of the switch, and is left
for whoever owns that text. The narrow gap 0149 T6 names on JMAP contacts and files (the read and
the destroy are two calls) is not in the warning.

**2026-10-16: T6 (c) is built: GitHub's issue chooser sends a tester to a person first.** What it
waited for, T1's *Hulp* section, exists (`site/pages/nl/alpha-handleiding.md` `{#hulp}`). The
chooser's first contact link is *"Using the hosted Ownpace Alpha? / Gebruikt u de Alpha van
Ownpace?"*, to `https://www.ownpace.eu/nl/alpha-handleiding.html#hulp`; its `about` says, in both
languages, not to open an issue, to use *Report a problem* / *Een probleem melden* in the app or
the guide's address, and never to post mailbox contents, addresses or screenshots. The bug form's
opening says the same in one sentence. The security and self-host links and the blank issue stay
(D6). `scripts/an-issue-route-for-the-hosted-service.unit.test.ts` holds it, the URL built from
the site's own page names; four of its five cases failed before. The link answers once A5
publishes the site; until then it is the only place it leads, and nobody is invited yet.


**2026-10-14: the web app's words, in a tester's words. On
`claude/ownpace-public-readiness-y7orc6-the-app-in-a-testers-words`, not merged.** The owner
wants every text a managed-edition Alpha tester reads written for testers, and said *"build"* on
a scan of developer words in the app. This branch is the web app's half (`apps/web`; the API's
and the packages' halves are other branches). The facts each sentence states are kept; the words
changed:

- **Connect buttons.** *"Opens Google's consent screen and fills in the refresh token"* is
  *"Opens Google's sign-in page, where you give Ownpace access to this account"* (Dropbox,
  Microsoft the same; Dutch *aanmeldpagina … toegang geeft*). *"Pasting a token you already have
  keeps working"* folds under the button only where the token box is in view (the appliance, a
  provider the deployment has no app for, *Replace credentials*), as
  `account.consent.pasteToken`; on managed Ownpace's app folds the box away. The own-app folds
  say *"Ownpace has its own Google app; fill in both only to use your own instead"* / *"… uw
  eigen oauth-app …"*, not *"This deployment"* / *"Deze installatie"*.
- **No answer, in the reader's language.** `serverMessage` says `answer.unreachable` (the
  words `acceptance.unreachable` already used) for a network error, a timeout and a 502, 503 or
  504 without a sentence of ours, and puts axios's English in the console (status or code, and
  its message, never the request). The sign-in page leads it with *"Signing in is not possible
  right now."*
- **The grant page's permission, in words.** Each scope the link asks for is a line saying what
  it allows (*"Gmail: read, send and permanently delete all your email."*), both languages, from
  `i18n/google-scope-words.ts`; the exact string is still on the page, in a closed *Technical
  details* / *Technische details* fold (ADR-0041 *Decision* 4), and a scope without words is
  said as *another permission*, never dropped.
- **The rest of the dictionary.** Failures (no *sync cursors*, *parked*, *%* and *_*), Finish
  (*migration* not *mapping*, no *queue* or *job*, step 3 points at the run history on the
  migration's page and step 2), the removal receipt (*"Removal requested. We check again that
  it is safe before anything is removed."*), the Microsoft blind spot (in step with the managed
  report's `DRIVE_SHARING_NOT_INVENTORIED_FOR_A_TESTER`), the company path's options (*Through
  your organisation's app*, which read as Ownpace's; glossary row updated), step 2's fold
  without protocol names, the Takeout test (*your new files*, *when you review the migration*),
  *Connected.* for JMAP, the Dutch *noProbe* without *Todo*, sign-in without *this deployment*
  or *operator*, and the check's SKIPPED help covering its three causes.

Proof: `pnpm lint`, `pnpm typecheck`, `pnpm exec vitest run --project unit-browser` and
`pnpm exec vitest run --project unit scripts` green on the branch; the tests that pinned old
words read the new ones, and new ones hold the unreachable sentence (`services/api.unit.test.ts`,
both languages), the grant page (`pages/Grant.unit.test.tsx`, both languages, the raw scope only
inside the closed fold) and the token sentence only where its box is in view
(`pages/a-hint-that-knows-the-service-has-an-app.unit.test.tsx`); each failed against the code
before this change. Left as they are: axios's own words for any other status without a
body (a 500 says *Request failed with status code 500*), the *Use your own Google client*
summaries, and the token sign-in strings a tester never meets (no identity provider).

**2026-10-05: the owner chose the site's words, and T3 (b) and the setup title are built. On
`claude/ownpace-public-readiness-y7orc6-the-site-says-ownpace-only-reads`, not merged.** Open
question 2 asked whether to approve T3's drafts, rewrite them or keep today's text. The owner
was given eleven places, each with its choices in English and Dutch, and answered: *"Item 9: B.
P1a, P2a, P3b, P4a, P5a, P6a, P7a, P8 keep, P9a now, P10b later, P11b. Dutch as written."*
Option B: say what Ownpace does everywhere, name the providers once, on how-it-works, and keep
*Nothing is deleted at the source*.

- **P1a, how-it-works §2's heading.** *"Connect the account you are leaving — Ownpace only
  reads"* / *"Koppel het account dat u verlaat — Ownpace leest alleen"*, for *— read-only* /
  *— alleen-lezen*.
- **P2a, its body.** *"The connection is **read-only**"* is gone. The body says Ownpace only
  reads and a test in the public code checks it; that the permission is read-only itself for
  Google Drive, Google Tasks and *Connect with Microsoft*; that for Gmail, a Google account's
  calendars and contacts, Microsoft 365 over IMAP and any password it also allows changes, and
  there the guarantee is the software's; and that the app says so beside Google's button. The
  Dutch first said *Google Taken*, as written; the same evening the owner corrected it: *"Google
  just names there service Google 'Tasks' as webapp name, also for dutch."* So the Dutch says
  *Google Tasks*, here and in the in-app Google guide (`docs/guides/nl/google.md`).
- **P3b, the home page's *Nothing is deleted at the source* card.** *"Ever. Your old account is
  your fallback, and Ownpace leaves it as it is: the software has no code that changes or
  deletes anything at a source. Some permissions allow more than Ownpace uses; How it works
  says which."* The linked words are new, so `claims-you-can-check` pins them; the link still
  goes to `a-source-that-only-reads`. *"That is not a promise about our intentions"* is gone.
- **P4a, *It does not sync backwards*.** *"Ownpace never writes to your old account"* / *"Ownpace
  schrijft nooit naar uw oude account"*, for *"Your old account never changes"*.
- **P5a, the hero's first paragraph.** *"…, for as long as you keep it."* / *"…, zolang u het
  aanhoudt."*, for *"until you say otherwise"* / *"tot u iets anders zegt"*.
- **P6a, Leaving Google's steps.** The Google step adds *"For calendars and contacts, Google
  describes a broader permission than Ownpace uses; Ownpace only reads."*, and the Gmail step,
  after its first sentence, *"For mail too, Google describes a broader permission than Ownpace
  uses."* In `copy.mjs` the Dutch apostrophe is *’*, as every other Dutch string in that file
  writes it (*agenda’s*); the words are as written.
- **P7a, the Alpha guide's *When you connect Google*.** It adds the app's own sentence: *"For
  mail, calendars and contacts, Google describes a broader permission than Ownpace uses.
  Ownpace only reads; it changes and deletes nothing in your account."*, and the Dutch.
- **P8, how-it-works §5's *untouched*.** Kept.
- **P9a, now: the setup step's title.** *"Consent a refresh token for that product"* / *"Laat
  een refresh-token voor dat product toestemmen"*, for *"Consent a read-only refresh token"*.
- **P10 (b), later.** The app's three other *read-only* strings (scanning, the check's two
  sides, *Test*) become *"Reading your source…"*, *"…; it only reads, and writes to neither
  side."* and *"… Test only reads."*, with their Dutch, after the first invitation. Not done
  here.
- **P11b, the home page's three-step strip, step 1.** *"Ownpace changes nothing there."* /
  *"Ownpace wijzigt daar niets."*, for *"Your old account stays as it is."*

The guard. `scripts/a-read-only-claim-with-its-scope` excused both how-it-works pages and the
setup title in `PENDING`. On c25534b4 all 16 cases of it and `claims-you-can-check` passed, the
four pending ones because each still broke the rule. With the new words and the old `PENDING`,
those four failed (*"no longer calls anything read-only without its scope"*), so `PENDING` is
empty now and every surface is under the rule. Restored on a scratch copy, each failed: the old
how-it-works sentence, the old Dutch heading and the old setup title (`a-read-only-claim`), and
the card's old link text (`claims-you-can-check`). Nothing else is guarded: P3's sentences
outside its link (*"That is not a promise about our intentions"* among them), P4, P5, P6, P7
and P11. Their old words, put back together on a scratch copy in both languages, failed no
unit test that reads the site's copy, its pages or the Alpha guide.

Still open: the password hint (after), P10 (b) (later), and T0's read of T1's Dutch. Readers see
the site's words when the OTA site is rebuilt from `main` (`deploy/compose/www.yml`), and the
setup title at the next build of the OTA app.

**2026-10-04, later: the guide carries facts the note dropped.** The alpha note is now the
owner's welcome and its two links (0131 D4's amendment). So the guide, with both Alpha mails and
the conditions, is where a tester reads what the Alpha means: nothing is charged, the Alpha can
end, no backups apart from one copy before each update, and keep your old account. The guide
already says each of them; nothing in it changed. It does not say how long the copy is kept: the
7 days are in both mails and the conditions §6 only. Adding *"kept up to 7 days"* to both guides
is an owner item, because the Dutch needs the owner's read. Not done here. *(2026-11-08: added,
on the owner's "Build the recommended for alpha 7.", the Dutch in the owner's own words:
the entry at the top.)*

**2026-10-04: the spelling is *Alpha*, the guide's Dutch address moved, and the app and the mails
link the guide. On `claude/ownpace-public-readiness-y7orc6-the-alpha-by-its-name`, not merged.**
The 2026-10-03 entry left the spelling to the owner. On #1439 the owner answered *"akkoord,
Alpha"*: the test phase is *Alpha*, a proper name with a capital, in both languages, as the
conditions write it.

- **The pages.** The guide says *Alpha* in its title, its headings and its text, in both
  languages. The Dutch file moved by `git mv` to `site/pages/nl/alpha-handleiding.md`, served as
  `/nl/alpha-handleiding.html`, and its first section's id to `wat-de-alpha-is`. The other ids
  stay, `#hulp` among them. The English stays `site/pages/en/alpha-guide.md` at
  `/alpha-guide.html`, with all its ids; only its heading reads *What the Alpha is*. The page
  titles are *Handleiding voor de Alpha* and *Guide to the Alpha*. **No redirect:** the old
  address was never published. Live's `WWW_LIVE` is false, and the OTA site was built without
  `OWNPACE_STAGE`, so no build anyone could reach ever wrote it.
- **The links.** The alpha note (0131 T1 (b)) links the Alpha conditions and then the guide, on
  every page it stands on, `/request-access` included; the request page has no guide link of its
  own besides the note's. The access-granted mail and the invitation mail end their alpha
  paragraph with the conditions' address and the guide's, in the mail's language: EN *"Read the
  guide to the Alpha before you start:"*, NL *"Lees de handleiding voor de Alpha voordat u
  begint:"*. The API's copy of the file names is `TESTER_GUIDE_FILE` in `privacy-policy-link.ts`,
  held to the web's `TESTER_GUIDE_FILES` and to the alpha build's files by
  `a-policy-link-that-answers`.
- **The OTA site.** `www.yml`'s documented build, the bring-up's site section and the command
  the build prints when `OWNPACE_APP_URL` is missing hand the stack's own `OWNPACE_STAGE`, read
  from its `.env`, to `node site/build.mjs`. So `www.ota.ownpace.eu` carries the guide when its
  stack runs the alpha, once a person rebuilds it.
- **Proved.** The renamed guide's cases in `site.unit.test.ts` (7 failed on cd318823), the new
  `scripts/the-alpha-by-its-name.unit.test.ts` (13 of 17 failed: among them the guide's file
  name, its titles and its text, and the note's name for it, which is the page's title), and the
  link cases in `an-alpha-said-out-loud`, `a-policy-link-that-answers` and the mail tests. All
  green after.

Still the owner's: the read of the Dutch against live's screens (T0).

**2026-10-03: T1 built on `claude/ownpace-public-readiness-y7orc6-a-guide-for-the-alpha-tester`,
not merged. The owner reads the Dutch before it merges (T0).** The owner was advised where the
guide goes, and answered: *"Agreed, write the Dutch version on the site"*. So it is one page on
the public site, outside the nav, beside the Alpha conditions, Dutch first. This is the short
form, before the first invitation. The full text is written later, against the first tester's
real screens (T0).

- **The pages.** `site/pages/nl/alfa-handleiding.md`, served as `/nl/alfa-handleiding.html`,
  and its translation `site/pages/en/alpha-guide.md`, served as `/alpha-guide.html`. Six
  sections, each a heading with an explicit id: `wat-de-alfa-is`, `voordat-u-begint`,
  `zo-begint-u`, `wat-experimenteel-is`, `hulp` and `stoppen`, and in English
  `what-the-alpha-is`, `before-you-start`, `how-to-start`, `what-is-experimental`, `help` and
  `stopping`. The site's renderer learnt `## Heading {#id}`, so T6 (c)'s link to `#hulp`
  survives a reworded heading. Under *Zo begint u* two `###` headings carry ids too,
  `google-koppelen` and `google-opnieuw` (`google-connect` and `google-again`). The Dutch is
  about 1,050 words. It links the conditions
  (`./alpha.html`, the same language's), and says it is not a contract and that the conditions
  are what bind. The request page is `[[REQUEST_ACCESS]]` in the Markdown, which the build
  fills with that environment's address, as it fills the site's buttons.
- **Only for the alpha, with a gate built new.** §3 says "rendered only when the site is built
  with 0131 T1's alpha setting", and the task said to follow the conditions page. On `main` the
  conditions are rendered in EVERY build (`OUTSIDE_NAV`, with no stage check), and neither the
  site build nor live's deploy knew the setting. So there was no gate to copy, and §3 is
  followed. `site/build.mjs` reads `OWNPACE_STAGE` by the rule the API and the web use
  (`alpha`, trimmed, in any case) and renders `ALPHA_ONLY` (`guide`) only then. `build({ alpha
  })` is exported, so the tests render both builds. `deploy-live.sh` hands live's own value,
  read from its `.env` with `env_value`, to all three of its site builds (`--public --check`,
  the test build and the build in the checkout). It is empty when the `.env` names none, and
  never the shell's. The OTA site (`www.yml`) does not set it, so `www.ota.ownpace.eu` has no
  guide. A build by hand shows it with `OWNPACE_STAGE=alpha node site/build.mjs`.
  `docs/managed-bring-up.md` says both.
- **What it says, and where each point comes from.** Each sentence is the conditions', an app
  string's or the code's. The choices where §3 and the code differ: the page is *Accounts*, as
  the Dutch app says, not §3's *Verbindingen*. Closing is "ask us": there is no button (T8 is
  not built). The tester chooses when the data is erased (at once, or after 7, 30 or 90 days),
  and the account is closed within 7 days (conditions §10). *Apply deletions* is described as
  0149 T1 to T3 made it: off until switched on, per item, only a copy Ownpace wrote, never a
  file, calendar entry or contact changed at the new provider, and for mail no such check. The
  second button, *Automatisch toepassen van verplaatsingen inschakelen*, is named, said to be
  off by default and shown only once deletions are on, and to clear up the old copy of a moved
  file without a choice per item. The target folder is promised for mail, and for files only
  on a *WebDAV* or *Nextcloud* destination (see the review below). It says *Ownpace
  leest alleen*, never *alleen-lezen* (T3). It says "een kleine groep", with no number. It does
  not say that nothing uses the access after closing, which is not yet true (0139 T7).
- **Left out, because it is not proven.** Also listed in the Dutch file's comment, for the
  owner. Google's own Dutch words on its unverified-app screen (0140 T2 (a)): the guide says
  only that a warning comes, that this is expected, to go on to Ownpace, and to tick everything
  Ownpace asks for. It names no button, because whether a test user's screen has an advanced
  option was not seen. The sign-in
  service's screens: registration and the confirmation mail. The number of testers (D1 says 10
  to 20; the conditions say "a small group"). 0145 T9 (a)'s paragraph on phones and screen
  readers, which is written after 0145 T10's walk on two phones. A list of what is experimental,
  which is T2's page. The guide says instead: if you are unsure, ask before connecting.
- **The app's address for it.** `apps/web/src/services/tester-guide-link.ts`:
  `TESTER_GUIDE_FILES` and `testerGuideUrl(locale)`, on the origin `legalSiteFrom` makes from
  `VITE_LEGAL_SITE_URL`. It is a module of its own and not in `LEGAL_PAGES`. That list is held
  to exactly the pages the build renders from `site/legal/`, in every build, and the grant page
  shows each of them. The guide is a page of `site/pages/` and only in an alpha build. Nothing
  links it yet.
- **Not linked from the alpha note.** `AlphaNote.tsx` renders on `/request-access` too, which
  another branch is changing. And a link there would be a 404 on live until `www.ownpace.eu` is
  published. The note's links to the conditions and the guide are 0131 T1 (b), with the
  follow-up below.

Guards. `site/site.unit.test.ts` has a new block of 7 cases: an alpha build writes both pages;
a build without the setting writes neither and still writes the conditions; the six ids, in
order, in both languages; the conditions linked and "not a contract" said; every link a file
the alpha build writes, an app route in `AppRoutes.tsx`, an id on the page or the support
address; nothing in the nav of any page; and, in a child process, `alpha`, ` Alpha ` and
`ALPHA` render the guide, while unset, empty, `beta` and `alpha2` do not. The *verhuizen* case
and the renderer case now read the alpha build too. `scripts/a-policy-link-that-answers` has a
point 7 with 6 cases, which build the site for the alpha in a child process.
`scripts/a-read-only-claim-with-its-scope` scans both guide pages. In
`scripts/a-deploy-from-a-named-tag` the site-build stub records the stage. The switched-on case
now exports `OWNPACE_STAGE=alpha` in the shell and expects an empty stage, and a new case puts
`OWNPACE_STAGE=alpha` in live's `.env` and `beta` in the shell, and expects `alpha` in all three
builds.

On the unchanged code, 18 of 86 cases in the first three files failed, and both deploy cases
(the shell's stage reached the build, and the `.env`'s did not). Mutations, each restored: the
gate ignored (3 fail), the rule not trimmed (1), the guide in the nav (3), a link to a file not
written (1), the request page written into the Markdown (1), the token left unfilled (2), no
"geen contract" (1), *verhuizen* in the guide (1), *alleen-lezen* in it (1), the module's wrong
Dutch file (2), the module's own host (4), another web file naming the guide (1), `site_up`
without the stage (2), and the stage never read from the `.env` (1). Removing an id from a
heading changes nothing, because each id equals its heading's slug today. Rewording *Hulp* to
*Hulp krijgen* without its id fails the ids case, and passes with `{#hulp}`.

**Review, 2026-10-03, fixed on the branch.** Ten findings on the text, all read against the
code; nine fixed, one in part.

- **Blocking: the target folder for files.** The guide said everything goes under the target
  folder, for mail and files. For mail that holds (`reconcile.ts`). For files it holds only on
  a WebDAV or Nextcloud destination: `WebDAVTargetWriter` is the one writer with
  `ownsTargetFolderPrefix`, and `buildFileTargetFor` builds `JmapFileTarget` without the
  folder. `dav-sync.ts` then prefixes only the directories, and the JMAP writer puts every file
  at the account root under its source path: the split tree WebDAV had before 2026-09-22. The
  wizard keeps `jmap` as the target for Drive, Dropbox, Box and the archive, and the API does
  not refuse a folder there. The guide now promises the folder for mail, and for files only on
  *WebDAV* or *Nextcloud*, and says to ask first. **Not fixed here, a follow-up:** the writer
  itself, and the wizard's own hint `wizard.targetPrefix.hint` ("Alles komt onder deze map
  terecht"), which makes the same promise for every target.
- **The mail has no sign-in link.** Step 3 said "via de link in die e-mail", and the
  access-granted mail says it holds no link or code. It now says to go to the address after
  *Meld u hier aan*, the mail's own words.
- **Google first, with a channel.** The bullet is first in *Voordat u begint* and names
  `support@ownpace.eu`. Step 5 says to connect Google only after we answer.
- **Google's warning screen.** A `###` *Als u Google koppelt* says a warning comes, that this is
  expected, and to tick everything. It quotes no Google words (above; since 2026-12-23 two of
  them, *Toegang geblokkeerd*, Status).
- **Deletions.** It now says what a deletion is (something deleted in the old account), and
  names the second button and its default, in short sentences. Both languages say
  *knop*/*button*.
- **B1.** The reason for an empty destination is four short sentences, and "daar" is now *bij uw
  nieuwe aanbieder*. *Wat de alfa is* opens with what Ownpace does and what a migration is.
  *beheerde*, *token*, *issue* and *ronde* are gone.
- **The by-hand route.** The target-folder bullet says it is not step 5's route.
- **Headings.** *Als Google opnieuw vraagt* is a `###` with an id, so a heading list finds it.
  The six `##` ids are unchanged.
- **Length, in part.** Cut: the one-copy and acceptance details of *Na de alfa*, the version
  example, and what the report form sends by itself. Not cut to the 750 words asked: the fixes
  above add about 130 words a tester needs before connecting, and short sentences cost words.
  The page went from about 945 words to about 1,050, now under eight headings a reader can scan.

After merging main, the *Verwijderingen* bullet names the two switches as #1429 (0156 T6) renamed
them: *Handmatig verwijderen inschakelen* and *Automatisch verwijderen inschakelen* (*Turn on
deleting by hand*, *Turn on automatic removal*). The second still shows only once the first is
on. Every label either page puts in italics was then checked against the app's strings on the
merged head, and each is there.

Linking the guide is unchanged by the review: the request page and the access-granted mail are
on the other branch, and follow it.

Follows, after the other branch merges (it changes `RequestAccess.tsx`, the access-granted mail
and others): the link from the request page, and the link in the access-granted mail, beside
0131 T1's alpha paragraph. The web takes the address from `tester-guide-link.ts`. The API needs
its own copy of the file name, as the privacy link has in `privacy-policy-link.ts`. Then the
alpha note's links (0131 T1 (b)).

Unblocked: T6 (c), the GitHub chooser. Its URL is this page's `#hulp` on the production site.

Waits for the owner: the read of the Dutch against live's screens, before merge (T0), and the
spelling. The conditions and the acceptance screen write *Alpha*, the app's note and the mail
*alfa*, and the guide *alfa*. When the guide can be seen: only on a `--public` site, which is
refused while privacy 1.2 and terms 1.3 say draft, and live keeps `WWW_LIVE=false` until they
are final (0139 T10). So the guide's step 4, "accept the three texts", holds whenever it is
served: once no text is a draft, live asks for acceptance (`LEGAL_DRAFTS`, held to the version
lines by `a-version-the-tester-accepted`).

**2026-09-28: T6 (a) built on `claude/ownpace-public-readiness-y7orc6-a-person-to-write-to`, not
merged.** This is 0131 §6's group R1, step 4, without its (c). T6 (a) is the address on the pages
before sign-in and in the sidebar; (c) is the GitHub chooser.

T0's address is in. The owner answered 0133's open questions 2 and 3 on 2026-09-27: the
platform's mail is sent as `support@ownpace.eu` (*"ok, support@ownpace.eu"*), which the owner
already has and reads (0133's Status and its open question 3). This plan reads that as T0's
address, the one testers write to: its open question 1 asked the same two things, which address
and whether a person reads it. That is a reading, not the owner's words about this plan. It goes in `ownpace-live`'s `.env` as `VITE_SUPPORT_EMAIL`. It is not in the code, and the
example's default stays empty. §3's T0 said the address would never be written in this plan. It
is quoted here from 0133's record, and the site's footer already shows it (`SUPPORT_EMAIL` in
`site/prices.mjs`).

- **The address, as a build setting.** `VITE_SUPPORT_EMAIL` is a web build argument, as
  `VITE_OIDC_ISSUER` is. `managed.yml` passes it to the web build from `.env`, empty by default.
  `apps/web/Dockerfile` declares it as `ARG` and `ENV` before the build. `SupportLine.tsx` reads
  `import.meta.env.VITE_SUPPORT_EMAIL`. `managed.env.example` names it, empty, beside the other
  `VITE_` settings, and says to rebuild the web image. Step 8h of `docs/managed-bring-up.md` says
  the same. Unset, empty or blank, nothing new is shown anywhere. On the appliance nothing is
  shown either, whatever its bundle was built with.
- **Before sign-in.** One line, in §3's words: EN *"Stuck? Mail {address} and name the page you
  are on. Never send a password."*, NL *"Komt u er niet uit? Mail naar {address} en noem de
  pagina waarop u bent. Stuur nooit een wachtwoord."* The address is a `mailto:` link.
  - `/login`: above the status link, outside the auth-mode branches. So it is there while the
    page asks the API, and when the API cannot be asked.
  - `/request-access`: under the form, and after the request was sent.
  - `/auth/callback`: in the no-organisation state and in the failed state, not while it works.
  - `/invitations`: above the build stamp.
- **After sign-in.** When the report form is off and the address is set, the sidebar shows
  *"Help: {address}"* / *"Hulp: {address}"* where *Report a problem* would be, as a `mailto:`
  link. It appears only once the API has answered whether the form is on, so the one never swaps
  for the other. With the form on, the sidebar shows the form's link and no address.
- **Keys.** `help.line` and `help.sidebar`, in both languages. `support.*` is the operator's
  support screen, so they are not under it.

Guards: `apps/web/src/pages/a-person-before-sign-in.unit.test.tsx` (38 cases) and a new block in
`scripts/a-helpdesk-the-api-was-never-handed.unit.test.ts` (3 cases). On `main`, 17 of the 38
failed, each with *"one mailto: link, not none and not two: expected [] to have a length of
1"*: the four pages in each state above and the sidebar, each in both languages, and a padded
address. The other 21 passed, as they should. They hold that nothing is shown without the
setting, with it empty or blank, with the form on, before the form's answer, and on the
appliance. All 3 script cases failed on `main`: `SupportLine.tsx` did not exist, `managed.yml`
did not pass the argument, and the example did not name it. The Dockerfile's `ARG` is held by
`the-issuer-the-bundle-never-learned`, which derives it from what the app reads. Mutations, each
restored: the sidebar's address whatever the form says (2 cases fail), before the form's answer
(1), the setting not trimmed (2), empty taken as an address (2), the appliance not excluded (1),
no line under a failed sign-in (2), the address as text without a link (15), and the Dockerfile
without the `ARG` (1, in `the-issuer-the-bundle-never-learned`).

Departures from §3: the line is also on `/request-access` after the request was sent, and on
`/login` when the API cannot be asked. §3 gives the sidebar's words in Dutch only, and its English
is *"Help: {address}"*. The appliance never shows either, which §3 does not name.

Deferred: T6 (c), the GitHub chooser. Its contact link's URL is T1's *Hulp* section, on the site
that publishes the alpha's texts (0139 T10), and that section does not exist yet. So the link in
`.github/ISSUE_TEMPLATE/config.yml`, the sentence in `bug_report.yml` and
`scripts/an-issue-route-for-the-hosted-service.unit.test.ts` wait for T1. None of them was built.

Waits for the owner: `VITE_SUPPORT_EMAIL` set in `ownpace-live`'s `.env`, and its web image
rebuilt, once this branch merges and live exists (0132). T0's other two items stay open: the site
copy (T3 (b)) and the read of T1's Dutch.

**2026-09-27: T7 built on `claude/ownpace-public-readiness-y7orc6-a-door-from-the-sign-in-page`,
not merged.** This is 0131 §6's group R1, step 3. Under the sign-in button in `Login.tsx` there
is now one link, `login.requestAccess`, in §3's words: EN *"No account yet? Request access."*, NL
*"Nog geen account? Vraag toegang aan."* It goes to `/request-access?locale=en` or
`/request-access?locale=nl`, in the language the page is drawn in (`useLocale`). The request page
reads `?locale=` (#1137), and the locale it sends is the one the answer is written in.

- **Only under the button, and only where the API has an issuer.** The link sits in the block
  that draws the sign-in button. A deployment without an issuer shows the paste box instead, and
  no link. There, a granted request could never be taken up: it is claimed at the first sign-in
  only when the token says the issuer verified the address (`claimRequestedMembership` in
  `apps/api/src/middleware/auth.ts`), and a seed token carries no such claim. The issuer that
  counts is the API's, so the link also reads the API's answer. It shows only when
  `acceptsSeedToken` is `false`, which is the API saying it has an issuer, the same reading
  `login.providerNotBuilt` makes. Where the bundle has an issuer and the API has none, the page
  draws the button and the folded paste box, and no link. There is no link either while the page
  is still asking the API what it accepts, or when it could not ask, because there is no button
  then.
- **Only on managed, by the route table.** §3's fact holds: `/login` and `/request-access` each
  sit under `ManagedOnly` in `AppRoutes.tsx`. The appliance builds the bundle with
  `VITE_EDITION=selfhost` (`build:selfhost`, `apps/selfhost/Dockerfile`) and serves it under `/ui`,
  where an unknown path gets `index.html` (`apps/selfhost/src/static-ui.ts`). So `/ui/login` and
  `/ui/request-access` reach the router, and both land on Review & confirm. The page therefore has
  no edition test of its own. The guard renders the real route table instead, and holds the link
  and the page it opens to the same edition.

Guard: `apps/web/src/pages/a-door-from-the-sign-in-page.unit.test.tsx`, 12 cases. It renders the
real `AppRoutes` with the real sign-in and request pages, with an issuer configured, in both
languages. It checks the link's words and `href`, that there is one, and where it is: inside the
button's own block, after the button, and before the build stamp at the foot of the page. It
checks that following the link opens the request form in the same language. There is no link with
no issuer, with an issuer in the bundle and none in the API, while the page is still asking the
API, or when it could not ask. On the appliance, `/login` and `/request-access` both land on
Review & confirm, and neither the link nor the form mounts. On `main`'s `Login.tsx` 4 cases fail:
the link, and following it, in both languages. The other 8 pass, as they should, because they
hold what must stay true. Each fails under a mutation. Mutations, each restored: the link without
`?locale=` (2 cases fail), the locale fixed to `en` (2: the Dutch `href`, and the Dutch form opens
in English), the link on every sign-in page, ungated and outside the button's block (4), the link
gated on the bundle's issuer alone (1), the link above the button (2), the link moved out of the
button's block to the foot of the page, after the build stamp, under `issuer &&` (5: both
placement cases, the bundle-only issuer, the page still asking, and the page that could not ask),
the same link just above the status link (5), a wrong path (4), `/login` without `ManagedOnly` (2), and
`/request-access` without it (2).

After review, the same day. The first guard had 9 cases and held the link's place only as "after
the button", so a link moved to the foot of the page passed all 9. It now also holds the link
inside the button's block and above the build stamp, and holds that there is none while the page
asks or when it could not ask. Those cases passed on the reviewed code, as they should, and fail
under the two foot mutations above. The reviewed code gated the link on the bundle's issuer
alone, so a bundle with an issuer and an API without one showed it. The case for that failed on
the reviewed code (1 of 12) and passes now. The comment in `Login.tsx` now says "the only way
from the app", since the website's *Request access* also links to the page. The guard's header
now says that `Login.tsx` had no link of its own to the request page, not that the page had no
link: it carries the status link.

Departures from §3: the case without an issuer, above, the gate on the API's answer, and a guard
that also renders the route table. §1's *"`Login.tsx` … contains no `Link` and no `href`"* was
true on 2026-09-24, and is no longer true on this branch.

Departure from §4: its step 2 put T6 and T7 in one web PR, after T0's address (its step 1). This
build follows 0131 §6 R1 instead, where this plan's T7 is step 3 and T6 (a) and (c) are step 4,
because T6 waits on T0's address. So T7 goes alone, before T0. §4 now puts T7 first, and T6
after T0's address.

Still open: nothing of T7. It reaches `main` when the branch merges. T6's line on `/login`, which
goes near this link, waits on the owner's address (T0) and is T6's. The identity provider's own
registration page, and accounts that nobody let in, are 0135's (T5, T8), as §3 says.

**2026-09-26: T3 (a) and (c) after review, on the same branch, still not merged.** `main` was
merged into `claude/ownpace-public-readiness-y7orc6-read-only-where-it-is-true` first, with
#1177, #1178 and #1180 among others, so the branch is no longer stacked on #1177. Then every
review finding was checked against the merged code. What changed:

- **The ending judges what Google recorded.** `readOnlyAtProvider` is a claim about the ASK:
  every data scope the link asks for is one Google holds to reading. But `consentUrl` asks with
  `include_granted_scopes`, so Google's answer also carries every permission the same account
  already gave the same app. On the managed edition every organisation's links use that one
  app. And the link's ending (`grantResultPage`) said *"Access is read-only"* after every
  grant, Gmail's included. Now `recordedPermission` judges the scopes Google recorded, through
  `heldToReadingByGoogle`, the same judge the ask uses. The ending says *read-only* only when
  every recorded data scope is read-only. Otherwise it says *Ownpace only reads* and that the
  permission also allows changes. When the link asked for Drive or Tasks only and the answer
  carries more, it says that Google added a permission this account had already given the same
  app. The grant is stored either way: over-receiving is reported, never refused
  (`unsatisfiedScopes`). The field's comments, the OpenAPI text and `docs/grant-links.md` now
  say "asks for", and the guide describes the ending. The ending stays English until 0145 T6.
- **The Connect line is §3's two sentences, whole.** Since #1180 no line outside a hint, an
  intro, a placeholder or a title has a word budget, and 0118 §2 keeps consent sentences
  verbatim. So the line is §3's English and Dutch, deletion included, and it has no fold:
  `wizard.google.readsOnly.why` is gone. Its key is not a `.hint`, and `ALLOWED_OVER` stays
  empty.
- **The wizard's line reads what the deployment serves.** The wizard's source step offers all
  five faces, and a face outside `/api/provider-accounts`' answer is refused before Google is
  asked. `consentAsks` now takes the served faces, and the wizard passes `sourceAllowed`, so
  such a tick brings no line. `ConsentLines`' comment no longer says both doors offer only
  served faces.
- **The scan takes Microsoft only as *Connect with Microsoft*** or *Verbinden met Microsoft*.
  Microsoft 365 through the IMAP card asks `IMAP.AccessAsUser.All`, which can write (§1). That
  is narrower than §3's *"names Drive, Tasks or Microsoft"*.
- **The glossary row says where it holds.** Today: the grant page's box and its ending, the
  Connect line and `docs/grant-links.md`. Still to follow, with whose they are: how-it-works
  (T3 (b)) and the setup title (T3, after). Not yet decided, and left as they are: the
  software-sense uses (`discovery.scanning`, `wizard.testConnections.hint`, `verify.intro`,
  `connections.intro`), and the Dropbox and Box uses, where read-only is how the person's own
  app is set up.
- **Dutch.** `grant.readsOnly` now ends *"Ownpace brengt er geen aan."*, not §3's *"Ownpace
  doet er geen."*: changes are *aangebracht*, not *gedaan*. T0's Dutch read covers both
  sentences.
- **A route case for `true`.** A Google Drive link answers `readOnlyAtProvider: true` through
  `GET /api/grant/:link`, so a route that sent a constant `false` fails.

Two bullets of the 2026-09-25 note below no longer hold. The Connect line is no longer shorter
than §3's, and the budget it was cut for is gone. `grant.readsOnly` is on no `ALLOWED_OVER`
list, because the list is empty on `main`.

Guards shown failing on the unchanged branch: `a-permission-described-as-it-is` (4 of 28
failed: the line names the three and the whole promise, and an unserved tick brings no line, in
both languages). `grant.unit.test.ts`, `google-consent.unit.test.ts` and the scan (7 of 123
failed: the ending for Gmail and for a widened Drive grant, `recordedPermission` twice, two of
the three ending texts, and Microsoft over IMAP). The route case for `true` and the Drive-alone
ending passed there, as they should, and fail under a mutation. Mutations, each restored: the
route answering a constant `false` (1 fails), the ending always *read-only* (2), the ending
judging the ask instead of the grant (2), the ending never *read-only* (2), and the wizard
ignoring the served faces (2).

Expectations changed on purpose: the Gmail ending in `grant.unit.test.ts` expected
*read-only* and now expects *Ownpace only reads* and *also allows changes*, and no
*read-only*. `grantResultPage`'s success now requires `permission`, so its two existing calls
in `google-consent.unit.test.ts` pass `'read-only'`.

**2026-09-25: T3 (a) and (c) decided by the owner, and built on a branch, not merged.** The
owner was asked *"The rest of group R2 is still Proposed in the plans. Which should I build now,
before the first invitation?"* and chose all three: this plan's T3 (a) and (c), 0140's
consent-screen lines (T2 (b), T3 (a), T6 (b) and T7 (b)), and 0141 T10 (a). This is 0131 §6's
group R2, step 6. It is built on `claude/ownpace-public-readiness-y7orc6-read-only-where-it-is-true`,
which is stacked on #1177 (0148 T2 (a), (b) and (d)), because that pull request lays out the
lines around the same button.

- **(a) One line beside *Connect with Google*.** When the consent asks for mail, calendars or
  contacts: in the wizard, for the Gmail, Google Calendar and Google Contacts cards and for a
  Google account with any of the three ticked; in the Connections page's panel, both for adding
  and for *Replace credentials*. Not for Drive or Tasks alone, and not beside Dropbox's or
  Microsoft's button. EN *"Google says this permission also allows changes; Ownpace only reads
  and changes nothing."* NL *"Volgens Google staat deze toestemming ook wijzigen toe; Ownpace
  leest alleen en wijzigt niets."* Its fold names mail, calendars and contacts, and says that
  for Google Drive and Google Tasks the permission itself is read-only. Whose app asks makes no
  difference, because the scope Google describes is the same. The deployment's fact that
  applies is which faces an account may tick, from `/api/provider-accounts`, and the line reads
  the ticks.
- **(c) The grant page says "read-only" only where Google enforces it.** `grantLinkAsk` returns
  `readOnlyAtProvider`, true only when every data scope it asks is on
  `GOOGLE_SCOPES_READ_ONLY_AT_GOOGLE` (`drive.readonly`, `tasks.readonly`), a list beside
  `GOOGLE_SCOPES_ASKED_BY_DOMAIN` in `account-qualification.ts`. The sign-in scopes are added
  after the decision. `GET /api/grant/:link` answers it, the OpenAPI document lists it, and the
  page's box shows `grant.readOnly` when it is true and `grant.readsOnly`, in §3's words, when it
  is false. `docs/grant-links.md` says the same.

Guards: `apps/web/src/a-permission-described-as-it-is.unit.test.tsx` (26 cases, 24 failed on the
unchanged code), six new cases in `grant-link-readiness.unit.test.ts` (all failed), three in
`domains-to-scopes.unit.test.ts` (all failed), one new case and two changed ones in
`grant.unit.test.ts` (all failed), and `scripts/a-read-only-claim-with-its-scope.unit.test.ts`
(10 cases, 1 failed: `docs/grant-links.md`). Each was then shown to fail by a mutation: the
decision always read-only (6 cases fail), the sign-in scopes compared (3), `calendar` flipped to
read-only in shared (2 on the server, 6 in the browser), mail's scope put on the read-only list
(6), the line on every Google consent (10), no line (14), the box always *Read-only* (3), a
pending surface fixed but still listed (1), and *"read-only"* put back in `grant-links.md` (1).

Where the build departs from §3:

- **Both doors, one place.** §3 puts the line in `ProviderConsentPanel`, but the wizard's source
  step draws its own button. So the lines under either button are one component,
  `ConsentLines` in `ProviderConsent.tsx`, which both render. It also carries the button's
  existing hint, moved and not reworded. 0140 T3 (a)'s line about in-app browsers goes there
  too.
- **The line is shorter than §3's.** §3's drafts run to 24 words, over the copy budget of 15
  (0118), and they are a proposal rather than the owner's words. So the visible line is 13
  words in English and 14 in Dutch, and the rest folds under *Why?*.
- **The grant page's sentence is §3's, whole.** `grant.readsOnly` joins `grant.readOnly` on the
  copy budget's `ALLOWED_OVER` list, under the owner's rule of 2026-09-05 that consent sentences
  stay verbatim.
- **A second reading of the fact, for the browser.** The web app imports only `@openmig/shared`,
  and the scope tables live in `packages/orchestration`. So the line reads
  `GOOGLE_READ_ONLY_AT_GOOGLE`, one yes or no per data type, through `googleConsentAllowsChanges`
  in shared. A `Record` over every data type, so a sixth does not compile without an answer.
  `domains-to-scopes.unit.test.ts` holds it to the scope list at the table, and
  `grant-link-readiness.unit.test.ts` through the ask a link really makes.
- **The web schema requires the field.** A subject without `readOnlyAtProvider` is refused
  rather than read as either answer.
- **The scan reads what §3 names, with a list of what is not yet under the rule.** The site's
  how-it-works pages (T3 (b), the owner's copy, T0) and the setup step's title (T3, after) are
  on a `PENDING` list with whose they are. The list only shrinks: an entry whose text stops
  breaking the rule fails until it is removed. So today the scan failed only on
  `docs/grant-links.md`, where §3 expected four failures. 0148 §3 proposes that the scan also
  read `docs/guides/`. That is not taken here: the Box and Dropbox guides call their apps
  read-only, which is a provider's app setting and not a scope Google or Microsoft enforces,
  and the rule has no answer for it yet.
- **Line numbers.** §1 and §3 cite the 2026-09-24 lines (`strings.ts`:931 and :2078,
  `grant-links.md`:72). The build found each by its key or its text: the grant-links bullet was
  at :83.

Expectations changed on purpose: `grant.unit.test.ts`'s list of what a link holder may learn
gains `readOnlyAtProvider`. `Grant.unit.test.tsx`'s fixture carries Gmail's scope, so it gains
`readOnlyAtProvider: false`, and its case *"says what will be read, and that nothing is deleted
or changed"* now expects *"Ownpace only reads"* and no *"Read-only"*. `grant-service.unit.test.ts`'s
fixtures gain the field, and one case refuses a subject without it.

Still to do in T3: (b), the site copy, is the owner's (T0), in group R5. The setup step's title,
the source password hint and terms §2's sentence for 0139 stay where §3 puts them: after the
first invitation, and 0139's.

**2026-09-24: opened from the owner's answers.** The readiness review of 2026-09-23 read what the
site and the product say to somebody who is about to try the service, and found it written for
a finished product or for the owner. There is no tester guide and no list of known limitations
a tester can read. The site and the grant page call the connection *"read-only"* while some of
the permissions the product asks for can write. The warning in front of the only destructive
switch promises a check that does not always run. A tester who is stuck before signing in has
nobody to write to. The sign-in page has no way to ask for access. An owner cannot close their
organisation from any screen. The owner chose to write this plan: *"W11 write, W12 write, W13
write, W14 write, W15 explaoin, W16 write, W17 write, W18 explain, W19 write"*. 0131 §5 calls
this work W14.

Nothing is built, apart from the compose fix named at the end of this paragraph. Neighbouring
plans carry parts of what a tester is told, and this plan does not repeat them: the alpha note
(0131 T1), the "experimental" label (0131 T2), "nothing is charged" (0131 T3), the alpha
conditions and the legal texts (0139 T2 and T10), acceptance (0139 T3), and closing an
organisation during the alpha by an operator command (0139 T7). Two fixes on the pages this plan
changes were drafted in #1137, which merged on 2026-09-24: the request page opens in the language
the site linked it with, and the grant page links the privacy policy and terms the site publishes.
One defect was found while writing this plan and is not in the review: the managed compose file
did not hand the API the three settings that switch the problem report form on. It is fixed on the
branch that carries this plan, and not yet on `main` (§1, T6).

**2026-09-24, later: the owner chose ownpace-live beside ownpace-managed (0132 D-new), and #1137
merged.** Testers use a second compose project, `ownpace-live`, at the production names
`app.ownpace.eu` and `id.ownpace.eu`. The OTA stack stays the nightly gate's target and the demo
(0131 D3, 0132 D7). The alpha's texts are published on the production site, `www.ownpace.eu`
(0139 T10 and its open question 1). So the guide (T1) names the production addresses and is
published beside those texts, and T6's GitHub route points there. Every fact in §1 was checked
again at `main` after the merge (`987cb06`), and the line numbers are today's. The grant page's
part of T3 is now tied to 0140's open question 2, as 0145 T6's grant half is: it is needed before
the first invitation only if testers send grant links during the alpha.

**2026-09-24, cross-plan sync: W15 and W18 are 0148 and 0149, and open question 3 is answered.**
Later the same day the owner answered W15 and W18. The in-app guides, which §1 and *Not in this
plan* called W15 and not planned, are 0148, *A guide written for the person using it*. Removal
that fails closed, W18, is 0149, *Removal fails closed, and reads stay reads*. Its D1 answers open
question 3: *"But we do offer 'apply deletions'."* So testers may arm the switch, against this
plan's recommendation (a), and 0149 T1 to T3 make removal fail closed before the first invitation.
T1's line about the switch, T4 and the lists below change with it. T4 stays after the first
invitation: its drafted condition is false once 0149 T3 lands, so it is written after that (0149
T6).

**Before the first invitation.** This is the minimum, and it is kept small:

- T0, the owner's words: the address testers write to, and the site copy;
- T1, the tester guide, in Dutch, in its short form;
- T3's Connect line and site copy, and its grant page if testers send grant links (0140 open
  question 2);
- T6, a person to write to, before and after sign-in;
- T7, *Request access* on the sign-in page.

**After the first invitation**, during or after the alpha: T2 (built 2026-12-24), T4, T5's screen
changes and T8 (built 2026-12-23). Until they land, the guide carries their advice: keep the old
account, and start with an empty target. What it says about *apply deletions* follows 0149 D1 (T1).

Everything a tester reads is written in Dutch first and translated into English (D1).

| Task | Status | Notes |
|---|---|---|
| T0 The owner's words: the address, the site copy, the guide read in Dutch | ✅ **all three answered.** The Dutch read of the tester guide ✅ **answered 2026-10-17**: *"The Dutch read-through of the tester guide: ok"* (T1's guide only); *was:* ⏳ **Owner**: the Dutch read. The site copy ✅ **answered** 2026-10-05 (open question 2): option B, *"P1a, P2a, P3b, P4a, P5a, P6a, P7a, P8 keep, P9a now, P10b later, P11b. Dutch as written."*, built as T3 (b); *was:* ⏳ **Owner**: the site copy and the Dutch read. The address ✅ **answered** 2026-09-27, in 0133 (open questions 2 and 3): `support@ownpace.eu`; it goes in `ownpace-live`'s `.env` as `VITE_SUPPORT_EMAIL`; *was:* ⏳ **Owner**, all three | §3. The address testers write to (0133 open question 3). Approval or rewrite of T3's site copy. A read of T1's Dutch before it is published. **Before the first invitation.** |
| T1 A Dutch tester guide | 🔨 **Built on branch `claude/ownpace-public-readiness-y7orc6-a-guide-for-the-alpha-tester`, merged (#1439)** (2026-10-03), the short form; the Dutch read ⏳ **Owner**. ✅ **2026-10-04, merged in #1460 (`db67747f`):** spelt *Alpha*, served at `/nl/alpha-handleiding.html`, and linked by the alpha note (on every page it stands on, the request page included), the access-granted mail and the invitation. The Dutch read ✅ **2026-10-17**, the owner: *"The Dutch read-through of the tester guide: ok"* (T0) — *was:* the Dutch read ⏳ **Owner**; the 2026-10-04 change on `claude/ownpace-public-readiness-y7orc6-the-alpha-by-its-name`, not merged; 📋 **Proposed** (D1, D3). *(2026-11-08: one sentence added under *Geen back-ups* / *No backups*, how long the copy before an update is kept, in the conditions' §6 words; the owner's read of it is owed, 0152 T0. Status, 2026-11-08.)* *(2026-12-19: the three passages that had no read, #2158, #2198 and #2196, accepted with the fix *Wij sturen ze nooit* / *We never send them*, by the owner's *"rest as advised"* to item 7; T1's read covers them as they read with the fix. Status, 2026-12-19.)* | §3. One page on the site that carries the alpha's texts (0139 T10): what the alpha is, before you start, how to start, what is experimental, how to get help, how to leave. Built only when the site is built for the alpha. **Before the first invitation**, in its short form. |
| T2 A known-limitations page the feature matrix keeps true | ✅ **Merged 2026-12-24** in #2506, for alpha.43; the owner read its Dutch the same day (*"That reads correct."*) — *was:* 📋 **Proposed** (D4) | §3. A copy on the site, in Dutch and English, and a guard that fails when it disagrees with the matrix's open gaps or 0131 T2's verdicts. **After.** |
| T3 "Read-only" replaced by what is true | ✅ **(b), the site copy, and the setup title done** in #1529, merged 2026-10-05 (`08c84e0d`), in the owner's words (open question 2); the guard's `PENDING` is empty. ✅ **(a) and (c) done** in #1188, merged 2026-09-26. 📋 **Decided 2026-09-25 (owner)**. The password hint 📋 **Proposed** (after). The app's other *read-only* strings, P10 (b), 📋 **Later** (the owner, 2026-10-05) — *was:* (b) and the setup title 🔨 built 2026-10-05 on branch `claude/ownpace-public-readiness-y7orc6-the-site-says-ownpace-only-reads`, not merged; (b), the site copy, ⏳ **Owner** (T0); the setup title 📋 **Proposed** (after) | §3. The grant page says "read-only" only when Google enforces it. One line beside *Connect with Google*. Site copy, how-it-works, the grant-link guide and one setup title. **Before the first invitation**: the Connect line and the site copy, and the grant page if testers send grant links (0140 open question 2). |
| T4 The warning in front of the delete switch says what the check does | ✅ **done** in #1607, merged 2026-10-16 (`256734c2`), with 0149 T6; guard `a-warning-the-check-keeps` — *was:* 📋 **Proposed** | §3. `APPLY_FLAG_WARNING` in both languages. Making removal fail closed is W18, now 0149, whose T1 to T3 land before the first invitation (0149 D1). **After**, written once 0149 T3 has landed, because T3 changes what the check does (0149 T6). |
| T5 A destination that is not empty | ✅ **The advice, before, done** in #1439, merged 2026-10-04 (`d7ffc16e`): T1's guide, *Voordat u begint*, in both languages; 📋 **Proposed** (the confirm screen, after) — *was:* 📋 **Proposed** | §3. The advice goes into T1 (**before**). The confirm screen names what adoption means later, and an IMAP target's exception (**after**). |
| T6 A person to write to, before and after sign-in | (a) ✅ **done** in #1269, merged 2026-09-28 (`b2703c6f`); live shows it once `VITE_SUPPORT_EMAIL` is in its `.env` and its web image is rebuilt, and since 2026-11-30 (✅ merged 2026-11-30 as #2246, `dd06d59f`; corrected 2026-12-18, 0147 T3 — *was:* 🔨 on branch `claude/ownpace-public-readiness-y7orc6-a24-support-address`, not merged) `deploy-live.sh` and `stand-up-live.sh` refuse live's `.env` while it is empty or not one address (Status, 2026-11-30; the owner, 2026-11-29: *"support yes"*). (c), the GitHub chooser, ✅ **done** in #1600, merged 2026-10-16 (`8a9a269c`) — *was:* (c) built 2026-10-16 (Status), not merged; (a) 🔨 built on branch `claude/ownpace-public-readiness-y7orc6-a-person-to-write-to`, not merged (2026-09-28); 📋 **Proposed**; the address ⏳ **Owner** (T0) | §3. A support line on the pages outside the app, and in the sidebar when the report form is off. The GitHub chooser gets a route for the hosted service. The report form's settings reach the API since #1148 (2026-09-24) (§1). **Before the first invitation.** |
| T7 *Request access* on the sign-in page | ✅ **done** in #1213, merged 2026-09-27; *was:* 📋 **Proposed** (D3) | §3. One link under the sign-in button, in the reader's language. **Before the first invitation.** |
| T8 An owner can close their organisation from the screen | 🔨 **Built 2026-12-23**, merged in #2487 (`6816a059`), for alpha.42; the owner's read of its Dutch is open — *was:* 📋 **Proposed** | §3. The last section of the Team page for the owner, one line at the top of every page for every member, `GET /api/tenants/:tenantId/closure`, and a mail to the operator, who takes the two steps by hand. The operator's own path and the identity provider's account are 0139 T7's. |

## 1. What there is today

Each fact below was checked on 2026-09-24 at `main` after the merge of #1137 (`987cb06`). The one
change on this plan's branch that bears on it, the compose fix for the report form, is named where
it occurs. Where a fact comes from the review and was not re-checked here, the text says so. The
review's findings this plan carries are `journey-no-beta-framing`, `nondestr-site-claim-overstates`,
`nondestr-grant-page-readonly-vs-scope`, `nondestr-apply-warning-edit-guard-conditional`,
`nondestr-terms-item-by-item`, `nondestr-populated-target-undisclosed`,
`journey-feedback-and-help-channel`, `rootdocs-issue-route-for-managed-testers`,
`journey-login-no-request-link`, `journey-no-account-closure-path`,
`guides-unproven-faces-not-stated` and `journey-billing-undefined-for-testers`. Four were only
partly confirmed by the review's own verifier (the site claim, the destination, the issue route
and the guides), and the limits are stated where they occur.

### What a tester can read before they start

- **No guide, and no list of limitations a tester can reach.** The in-app help serves
  `docs/*-setup.md` (`Docs.tsx`:27), which are setup guides in English. What is not yet proven is
  written down in `docs/feature-matrix.md`, in the repository only: its legend (⏳ *"built,
  awaiting first contact with reality"*) and its table *"The open gaps, in one place"* (:390).
  `docs/owner-test-runbook.md` is written for the owner (*"every test only the owner can
  run"*). The site renders the home page, how-it-works, pricing, the estimate and the two legal
  texts in both languages (`PAGE_KEYS` in `site/build.mjs`:428). None of them is for a tester.
- **What the neighbours add.** 0131 T1 adds the alpha note, and 0139 T2 the conditions. 0131 T2
  adds the "experimental" tag on the cards, and 0131 T3 the Billing sentence. The review's
  `journey-billing-undefined-for-testers` is carried by 0131 T3 and not repeated here.
- **The in-app guides say nothing about proof.** The review's verifier confirmed that the
  Microsoft guide and the whole-domain Google section carry no caveat, and corrected two details:
  the Apple row is its own row of the open-gaps table (now :405), and
  `google-workspace-setup.md`'s *"What only a real account can prove"* (:512) is a second place
  that states it. Gmail, Google Calendar and Google Contacts moved to ✅ on 2026-09-22, for the
  owner's own account only (matrix :10-17). Rewriting the guides for customers is W15, now
  0148. Since #1137 (merged 2026-09-24) the open-gaps table also lists Dropbox and Box
  (:400-401).

### What "read-only" means today

**What the site says.**

- `site/copy.mjs`:74-75 says *"Nothing is deleted at the source"* and *"That is not a promise
  about our intentions — the software has no way to delete from a source."*
- :85 says *"Your old account never changes"*.
- The Dutch equivalents are at :219-220 and :230.
- `site/pages/en/how-it-works.md`:11-15 has the heading *"Connect the account you are leaving —
  read-only"* and the sentence *"The connection is **read-only**: the software has no path that
  writes to a source"*. `site/pages/nl/hoe-het-werkt.md`:12-16 has *"Die koppeling is
  **alleen-lezen**"*.

**What the code asks for.**

| Source | Permission asked | Can it write? |
|---|---|---|
| Gmail | `https://mail.google.com/` (`GMAIL_SCOPE`, `gmail-source-factory.ts`:50). The comment above it: *"Full mail access as far as the SCOPE is concerned — but this product never writes through it"*. | Yes, by the permission |
| Google Calendar, Contacts | `…/auth/calendar` and `…/auth/carddav` (`google-dav-source-factory.ts`:42, :44). The asked table in `account-qualification.ts`:813-815 says the same. | Yes, by the permission |
| Google Drive | `…/auth/drive.readonly` (`account-qualification.ts`:816-819) | No |
| Google Tasks | `…/auth/tasks.readonly` (`google-tasks-source-factory.ts`:26) | No |
| Microsoft 365, *Connect with Microsoft* | `Mail.Read`, `Calendars.Read`, `Contacts.Read`, `Files.Read`, `Tasks.Read` (`microsoft-scopes.ts`:53-57) | No |
| Microsoft 365 through IMAP (`oauth2` card) | `IMAP.AccessAsUser.All`, or `.default` for app-only (`build-deps-from-mapping.ts`:1380-1382) | Yes, by the permission |
| Any password source (IMAP, a Google app password, Apple) | the password itself (`gmail-source-factory.ts`:62) | Yes, by the password |

Two things are true at once:

- **The software keeps the promise.** The review counted every call each source connector makes.
  The HTTP connectors send only GET, PROPFIND, REPORT and OPTIONS, and Dropbox's POSTs are its
  read calls (`nondestr-source-calls-verified`). That census was not repeated here.
  The IMAP source opens a mailbox with SELECT rather than EXAMINE. It fetches with PEEK, so no
  message is marked as read, but the protocol would allow writing. Making it EXAMINE is W18, now
  0149 T5.
- **The permission does not.** The privacy draft already says this correctly
  (`site/legal/privacy.md`:120-122: *"Where a provider offers nothing narrow … we say so rather
  than implying otherwise"*). The review's verifier judged the site sentences about the
  *software* literally true. What is false is how-it-works' *"The connection is read-only"*.
  The framing *"not a promise about our intentions"* overstates on the managed edition, where a
  tester cannot inspect the code that is deployed.

`docs/google-oauth-verification.md`:86-93 records that `calendar.readonly` may work on Google's
CalDAV endpoint, and `docs/owner-test-runbook.md`:302-309 makes that *"question zero"*. The
repository records no answer to it. If it works, the calendar moves to the "no" column above.

**The grant page.** A grant link is Google only (`isGrantableSourceKind`,
`grant-link-readiness.ts`:61-84): the four single-purpose kinds and the Google account.
`Grant.tsx`:185-190 renders a green box, `grant.readOnly`, which says *"Read-only. Nothing is ever
deleted or changed in your account…"* (`strings.ts`:931-932; in Dutch at :3042-3043, *"Alleen
lezen."*). Directly under it (:192-193) comes `grant.scopeIntro` and the scope Google will
record. For a `gmail` link that scope is `https://mail.google.com/` (`GOOGLE_SOURCE_SCOPES`,
`google-consent.ts`:78-83). For a Google account link it is whatever the migration's ticked types
need (`grant-link-readiness.ts`:251-271). The review's verifier corrected one detail: there is no
default ask, and the tick decides it. `docs/grant-links.md`:72 specifies the same promise, *"**that
it is read-only**"*. The setup checklist's step is titled *"Consent a read-only refresh token"*
(`strings.ts`:2078; Dutch at :3833) for every Google product.

**The Connect button.** `ProviderConsentPanel` (`ProviderConsent.tsx`:250-310) shows the types to
tick, the button and a hint. It says nothing about the permission Google will describe.

### The warning in front of the delete switch

`APPLY_FLAG_WARNING` (`packages/shared/src/operating-contract.ts`:675-682, and the Dutch at
:691-701) is shown in front of the switch that enables removal (`ApplyDeletionsPanel.tsx`:38,
:114). Among the gates it lists is *"never a copy somebody has since edited"*. The code:

- **The check runs only when a version was recorded.** `apply-deletion.ts`:357 and :581 pass
  `expectedTargetVersion` only when `row.targetVersion !== undefined`, and
  `apply-deletion.unit.test.ts`:427 pins that. `ports.ts`:561-564 says why: *"Absent means no
  check"*, which covers every row written before migration 0023 and any server that returns no
  ETag on PUT.
- **A failed look counts as unchanged.** `dav-remove.ts`:120-128 asks with HEAD. A HEAD that
  fails is treated as "proceed", and the DELETE that follows carries no `If-Match` (:133-143).
  `apply-deletion.ts`:42-45 says the check happens *"at the moment of removal so there is no gap
  between reading and acting"*. For DAV that is not so. The review's verifier sized the window at
  milliseconds; the fail-open is what matters.
- **Mail has no edit check.** JMAP mail accepts the version and ignores it
  (`jmap-target.ts`:1155-1159). The IMAP target compares UIDVALIDITY, which catches a recreated
  mailbox and not an edit (`imapflow-dav-target.ts`:596-608). The JMAP comment says why: a message
  is immutable apart from its flags and mailbox membership.
- **The switch is off by default** (`allow_apply_deletions … DEFAULT false`, ledger
  `0004_managed_apply.sql`:21), and so is auto-apply for relocations (`0014`:12). The auto-apply
  switch has its own warning, which says it removes old copies of moved files unattended and
  never applies a deletion (`strings.ts`:132-138). It is shown only once *apply deletions* is on
  (`ApplyDeletionsPanel.tsx`:133).
- **A row recorded as copied when the target refused it** (the review's DAV 412 finding) is a
  provenance defect. It is W18, now 0149 T1.

The terms say *"Deletion at the target only ever happens through a path you switch on and
approve item by item"* (`site/legal/terms.md`:91-92; Dutch `terms.nl.md`:38-39). Auto-apply
removes the old copies of moved files without an item-by-item approval, once a person has
switched it on (`autoApplyRelocations`, `apply-deletion.ts`:1090-1106). That sentence is legal
text and belongs to 0139.

### A destination that is not empty

The review's headline, that testers learn about existing items only afterwards, is **refuted**.
Before they press start, the confirm screen (`DiscoveryCounts.tsx`:231-237, shared by both
confirm pages) says: *"N items already on your destination match something in your source. We
will **keep the destination's copy** and not overwrite it. Anything else already there is left
untouched."* (`strings.ts`:97-100). It also shows a column, *"Already on the destination"*
(:88). What remains:

- **An adopted item stays the destination's copy, also later.** `domain-sync.ts`:243-246: when
  the versions differ and the item was adopted, *"leave it"*. So a later change to that item at
  the source is never copied over it. The confirm screen does not say so.
- **An IMAP target counts one way and writes another.** Discovery walks the whole target
  (`discovery.ts`:99 calls `listEntries()` with no mailbox, and the IMAP target then walks every
  folder, `imapflow-dav-target.ts`:439-446). The writer looks for the Message-ID in the one folder
  it writes to (`findByNaturalKey`, :264-320). So a message the tester already keeps in another
  folder is counted as *"keep the destination's copy"*, and is then appended again. That is a
  duplicate, not a loss. JMAP adopts across the whole account (`jmap-target.ts`:636-639). The
  Soverin account's mail face uses the IMAP writer (`target-domains.ts`:52-60).
- **Nobody advises starting empty.** The only related control is the target folder, and its
  hint is written for another purpose: *"Useful when several sources share one target"*
  (`strings.ts`:450-454).

### Reaching a person

- **Inside the app, only through the report form.** No support address is in `apps/web/src`
  (a search for `support@`, `SUPPORT_EMAIL` and `mailto:` finds none). *Report a problem* sits in
  `Layout.tsx`:318-327 and is shown only when `!selfHost && reportingAvailable`. Its route is
  inside the signed-in layout (`AppRoutes.tsx`:343-350), and the API requires sign-in
  (`problem-reports.ts`:61, :65). The failure line's *Send it to us* link to the form (0130 T3,
  #1132) is on `main` too, and it is also for signed-in customers.
- **The form could not be switched on from `.env`; fixed on this plan's branch.** Found while
  writing this plan; it is not in the review. The report route reads `ZAMMAD_URL`, `ZAMMAD_TOKEN`
  and `ZAMMAD_GROUP` from `process.env` (`problem-reports.ts`:44-52, `services/zammad.ts`:45).
  `managed.yml` lists the API's environment key by key (:794 onward), and on `main` none of the
  three is on the list. Step 8f of `docs/managed-bring-up.md` (:1381-1409) says to set them in
  `.env`, restart the API, *"and the link appears"*. On a stack started from `main`'s
  `managed.yml`, it cannot. The branch that carries this plan passes all three to the API, empty
  by default (`managed.yml`:939-941), and
  `scripts/a-helpdesk-the-api-was-never-handed.unit.test.ts` holds it, on the pattern of
  `the-mail-the-api-could-not-send`. It reaches `main` when that branch merges. Whether a Zammad
  is configured for `ownpace-live` is 0139 T0's fact 3, and 0131 T5's row for 0130 depends on
  both.
- **Outside the app, nothing.** `/login` (:137-144), `/auth/callback` (:148-155),
  `/request-access` (:159-166) and `/invitations` (:199-208) sit outside the layout, so they have
  no report link and no address. The site's footer does show one (`site/build.mjs`:517,
  `SUPPORT_EMAIL` in `site/prices.mjs`:89). Whether a person reads that address during the alpha
  is 0133's open question 3.
- **GitHub.** `.github/ISSUE_TEMPLATE/config.yml` has `blank_issues_enabled: true` and three
  contact links: security, the architecture document and the self-host quickstart. None is for
  somebody using the hosted service. `bug_report.yml` asks for an edition (:13-23) and requires a
  build, described as the appliance's first log line (:25-34). Its opening does warn:
  *"**Do not paste credentials, access tokens, or real mailbox contents.**"* (:8). So the review's
  finding holds only in part: the warning is there, but no route leads a tester away. That
  Discussions is off comes from the review and was not re-checked.

### The sign-in page

`Login.tsx` (361 lines, managed only, `AppRoutes.tsx`:137-144) contains no `Link` and no `href`.
It renders the sign-in button, a fallback for pasting a token, the status link and the build
stamp (:272-358). The only way from the app to `/request-access` is on the callback page, after a
completed sign-in that found no organisation (`AuthCallback.tsx`:116-134). The request page links
back to sign-in (`RequestAccess.tsx`:114, :251). Self-registration at the identity provider is on
(`setup-zitadel.sh`:1495, the owner's decision of 2026-08-22, 0095 T0). So somebody given the
app's address registers there first and only then learns they need to ask. Since #1137 (merged
2026-09-24) the request page reads `?locale=` (`RequestAccess.tsx`:50-59).

### Ending an organisation

- **The route exists.** `POST /api/tenants/:tenantId/close` (`routes/tenants/index.ts`:526-645)
  is owner-only. The window is 0, 7, 30 or 90 days (`CLOSE_WINDOWS_DAYS`, `offboarding.ts`:42).
  It answers with everything a screen needs, in both languages: the dates, the erasure sentence,
  the access that outlives erasure, what erasure never touches, and until when it can be
  reopened. `POST …/reopen` (:647 onward) undoes a close while the window is open.
- **Nothing calls it.** A search of `apps/web/src` finds no caller for close or reopen.
- **Nothing reads the state back.** `GET /api/tenants/:tenantId` answers id, name, slug,
  settings and creation time (:181-187), and not the status. The dates live in
  `tenant_closure` (managed migration 0001:773-782: `closed_at`, `purge_after`, `closed_by`).
- **The organisation page exists.** `Tenants.tsx` is *Team & organization* (*Team & organisatie*
  in Dutch), where members are managed.
- 0139 §1 records that `operator.sh` has no close command, and 0139 T7 proposes one. 0134 T1 makes
  the erasure sentence say that there are no backups.

## 2. The owner's decisions (2026-09-24)

Each decision gives the question in plain words, then the answer as given, typos included. Where
an answer needed a reading, the reading is stated, as 0131 reads it.

**D1 — what the alpha is.** *Is the test free or paid, for how many people, and in which
language?* — *"Free and invite only. 10 to 20 people max. Dutch."* On the posture of the test:
*"Free. A few weeks. No obligations both sides."*

So everything a tester reads is written in Dutch first. The guide is short, because the alpha
is short and small. Nothing in it promises what the conditions do not.

**D2 — the word, and the legal texts first.** *A lawyer's pass before the first invitation, or a
labelled test notice? And can you supply the facts the drafts leave open?* — *"Yes before,
Alpha, and i can supply."*

So the guide calls it the alpha, and it is not a contract. The binding words are 0139 T2's
conditions, and the guide links to them.

**D3 — the owner lets people in and supports them.** *What may a member and a viewer do, and
should only owners and admins invite?* — *"I am the gate for letting people in the test."* *A
tester stack separate from CI and the nightly gate, reachable from the internet?* — *"Yes, but
its a controlled rest. I Let people in and support them. Max 10/20 people"* ("rest" is read as
"test"). *Where do testers run, and under which host names?* — *"This machine, ci states. The OTA
address. It's all controlled by me and invite only."* ("ci states" is read as "CI stays".)

Later the same day the owner chose a second stack for testers, `ownpace-live`, at the production
names, beside the OTA stack, which stays the nightly gate's target and the demo. 0131 D3 and 0132
D7 quote the owner's words and carry that decision.

So the person a tester writes to is the owner (T6). *Request access* leads to the owner's queue
on `ownpace-live` (T7). The guide names `app.ownpace.eu` and `id.ownpace.eu`, not the OTA
addresses.

**D4 — unproven sources are labelled.** *For sources nobody has run against a real account:
prove them first, hide them, or label them experimental?* — *"Label"*.

0131 T2 builds the label. T2 lists what it labels, beside the other limitations.

**D5 — no backups.** *How much loss is acceptable, how fast must service come back, and where are
backups kept?* — *"None during the test"*. On the missing database backup: *"No obligations
during controlled test"*.

So the guide says it plainly, with the words 0134 T2 drafts for the conditions.

**D6 — GitHub is the developers' bridge.** *If the current stack is reused, its demo secrets must
be rotated* — *"Who would need/het credentials? I aupporrthe test. No one will be added to NetBird
network. Devs need to setup own private test/dev environments. GitHub PRs and git is the
bridge."* ("het" is read as "get", and "aupporrthe" as "support the".)

So GitHub is where developers work. A tester is supported by the owner, not by a public issue
tracker, and T6's route in the issue chooser sends them there.

## 3. What each task does

### T0 — the owner's words (owner; before the first invitation)

1. **The address testers write to.** It could be `support@ownpace.eu`, which the site's footer
   already shows, or another address a person reads during the alpha (0133 open question 3, 0139
   T0 fact 2). T6 shows it on four pages outside the app, in the sidebar and in the issue
   chooser. The address goes in `ownpace-live`'s `.env` and in the chooser, and never in this
   plan.
2. **The site copy (T3).** The drafts below are proposals. The owner approves them, rewrites them,
   or keeps today's text and says why. Copy on a site the owner publishes is the owner's to
   write.
3. **The guide (T1).** Before it is published, the owner reads the Dutch text against the real
   screens of `ownpace-live`. Google's own Dutch words are used as they appear, as 0140 T2 asks.

The dates go in the Status block.

### T1 — a Dutch tester guide (proposed; before the first invitation, short form)

**Where.** `site/pages/nl/alpha-handleiding.md`, written first, and its translation
`site/pages/en/alpha-guide.md`. They are served as `/nl/alpha-handleiding.html` and
`/alpha-guide.html` on the site that publishes the alpha's texts. Since the owner's ownpace-live
decision that is the production site, `www.ownpace.eu` (0139 T10 and its open question 1). They
are rendered only when the site is built with 0131 T1's alpha setting (working name
`OWNPACE_STAGE=alpha`, handed to `node site/build.mjs` as `OWNPACE_APP_URL` already is; 0131 T1
itself hands it only to the web build and the API). They are not added to the nav (`PAGE_KEYS`),
and the 404 page shows how a page can be left out of it. A build without the setting never
renders them, so they leave the site when the alpha ends.

**Who links to it.**

- 0131 T1's alpha note, on the signed-in pages, the sign-in page and the request page, links to
  it beside the conditions.
- The access-granted mail carries the link in the same sentence as 0131 T1's.
- The owner's own invitation carries it too.

The app builds the address through 0139 T10's module, which turns the site's address into an
address per page and per language. Until that module lands, the mail and the invitation carry
the link.

**What it says.** Six sections, each a heading with a stable id. The Dutch is written first. The
full text is written against the first tester's real screens (T0). The points, and where each
comes from:

1. **Wat de Alpha is.** Free, invited, a few weeks, no obligations either side, no backups
   (D1, D5). The binding words are in the conditions (0139 T2), linked here, and this guide is
   not a contract (D2).
2. **Voordat u begint.**
   - Keep your old account until you have checked what arrived.
   - Use a new, empty mailbox, calendar, address book and folder at your new provider, or set a
     target folder for mail and files (T5).
   - Send the owner every Google address you will connect, and wait until it is added (0140 T0 and
     T2).
   - Open links in Safari or Chrome, not inside a mail or chat app (0140 T3).
   - What the switch *Toepassen van verwijderingen inschakelen* does. This replaces the earlier
     advice to leave it alone, since *apply deletions* is offered during the alpha (0149 D1). It is
     off until you switch it on. Once it is on, a deletion you made in your old account can be
     applied to the copy at your new provider, item by item, and only to a copy Ownpace wrote
     there. The line is written once 0149 T1 to T3 have landed, which is before the first
     invitation (0149 T6).
3. **Zo begint u.** The request, the owner's grant, the mail, signing in at `app.ownpace.eu`
   with an account at `id.ownpace.eu`, the conditions (0139 T3), then *Verbindingen* and a new
   migration. Read the confirm screen before you press start, and run *Verifieer de migratie*
   after the first pass. Google asks again about a week later while the client is in Testing.
   What to do is 0140 T2's steps, which move here.
4. **Wat experimenteel is.** A card or data type marked *Experimenteel* (0131 T2) has not yet
   been run against a real account of that kind. The full list is T2's page. Until T2 exists, this
   section says: if you are unsure, ask the owner before connecting.
5. **Hulp.**
   - Use *Een probleem melden* in the app when it is there (0130). Otherwise, and before you are
     signed in, mail T0's address.
   - Say which page you were on and what you did. Give the build shown at the bottom of the page
     (0146 names it).
   - Never send a password, a token or the contents of a mailbox.
   - The owner answers you personally.
   - Do not open a GitHub issue: GitHub is for developers (D6).
   - 0145 T9 (a)'s paragraph, for people who use a screen reader or magnification, goes here.
6. **Stoppen.** You may stop at any time.
   - Ask the owner to close your organisation, and choose when your data is erased (0139 T7; T8
     once built).
   - What stays: the copies at your new provider, and your old account, which Ownpace never
     changed.
   - What you remove yourself: app passwords, and the Microsoft or Dropbox permission. The close
     answer names each one (`outlivingAccess`, built by `accessThatOutlivesErasure`).
   - What happens at the end of the alpha is 0131 T4's decision, and the guide says it once it is
     decided.

**The short form.** Before the first invitation, sections 1, 2, 5 and 6 are enough, together with
section 3's first sentence. Sections 3 and 4 grow as T2 and the first testers' screens arrive.

**Guard.** A case in `site/site.unit.test.ts`, which fails today because neither page exists:

- with the alpha setting, the build writes both files;
- the Dutch page carries the six section ids;
- every link on it resolves to a file the build writes or to a route in `AppRoutes.tsx`;
- neither page appears in the nav;
- without the setting, neither file is written.

### T2 — a known-limitations page the feature matrix keeps true (built 2026-12-24)

*(Built as below, but for what the Status of 2026-12-24 names.)*

**Why a copy and not an import.** `site/` imports nothing from the workspace. Its prices are a
copy that a guard holds to ADR-0014 (`site/prices.mjs`:3-16), so the public pages can be moved
later without a migration. This page follows the same pattern. "Generated from the matrix" means
here that the matrix and 0131 T2's verdicts decide *which* entries the page has, and a guard
fails when the two disagree. The Dutch sentences are written by hand, once per entry, because the
matrix is English and written for developers.

**The data.** `site/limitations.mjs` holds one entry per limitation:

- `kind`: `experimental`, `gap` or `alpha`;
- `nl` and `en`, a plain sentence each, with the Dutch required;
- for a `gap`, `matrixRow`: the opening words of its row in *"The open gaps, in one place"*;
- for an `experimental` entry, the source kind and face it describes.

A matrix row that is no limitation to a tester, such as the per-domain throttle limiters, gets
an entry with `notForTesters` and a reason instead of text.

**The page.** `/known-limitations.html` and `/nl/bekende-beperkingen.html`, built in every site
build, in three parts:

- *Experimenteel*: what the label marks (D4);
- *Wat (nog) niet mee kan*: the open gaps;
- *Goed om te weten in de Alpha*, only in the alpha build. It covers Google asking again after
  about a week (0140), no backups (0134), in-app browsers (0140 T3), the permission a provider's
  screen describes (T3), a destination that was not empty (T5), and the export archive on managed
  (0131 T2, open question 4). It also says that a cutover cannot be undone from the screen: the
  only way back is a command the owner runs (`rollback`, `apps/worker/src/cli/index.ts`:97).
  Whether that command reaches a managed tenant was not checked here, and it is checked before
  the sentence is written.

  The same part carries the lines 0141 and 0143 hand to this page, each in the owner's number or
  words once they are set:
  - the largest file a pass copies, and that a larger one is refused with a sentence and left to
    copy by hand (0143 T4, with 0143 T0's number);
  - how many days the first copy of a Gmail mailbox takes at Google's daily download limit
    (0143 §1's table);
  - that a file over 8 MB does not yet reach a JMAP target, and a WebDAV target takes it
    (0143 T3, until T3b lands);
  - with a large Microsoft 365 mailbox, that calendars, contacts and files may wait for the
    mail's first copy (0143 T5, until it lands);
  - that Dropbox Business team folders were left out of the build and have not been tried
    (0141 T3; 0055 T3(c) calls them *"untouched"*).

  Each of these is an `alpha` entry, and it leaves the page in the pull request that removes the
  limit.

**2026-09-26, from 0150 (proposed).** 0150 T9 adds a Dropbox native-files row to the matrix's
open gaps, so the page gets a `gap` entry for it: Dropbox Paper docs are not copied yet; each is
refused by name and parked, and can be left behind. Paper docs kept outside the Dropbox file tree
stay behind too (0150 T7). 0150 D6 puts this entry in its alpha minimum, and one part of that
did not hold: this page is T2's, which comes after the first invitation. So the entry is written
with T2, and until then the Dropbox guides carry the limit (0150 T9). When 0150 T4 exports Paper
docs, the first half leaves the page and the second stays.

The guide (T1) links to the page. So can the *why* of 0131 T2's hint, which today names no page; that
is proposed here for 0131 to take up once the page exists.

**Guard.** `scripts/a-limitation-the-tester-can-read.unit.test.ts` fails today, because neither
the data nor the page exists:

- every row of the matrix's open-gaps table matches exactly one entry, and every `gap` entry
  matches a row;
- every *experimental* verdict in 0131 T2's table has an entry, and no entry names a *proven*
  one (the test imports the table; only the site build may not);
- every entry has non-empty Dutch and English;
- the site build writes both pages.

When a live proof recorded under 0141 T1 moves a face to proven, this guard makes the same pull
request remove the entry.

### T3 — "read-only" replaced by what is true (proposed; the site copy is the owner's)

**The sentence everything follows.** Ownpace never writes to the account a person is leaving.
Where the provider has a read-only permission that works for the connection, that is the one it
asks for. Where it does not, the permission the provider's screen describes is broader than what
the software does, and the page says so before the person continues. The privacy draft already
says this (§1).

**The grant page (before the first invitation if testers send grant links, 0140 open question 2;
otherwise after).** 0145 T6 draws the same line for its grant half.

- The grant subject gains `readOnlyAtProvider`, computed in `grant-link-readiness.ts` from the
  scopes asked. It is true only when every data scope is one Google enforces as read-only. Today
  those are `drive.readonly` and `tasks.readonly`. A list beside `GOOGLE_SCOPES_ASKED_BY_DOMAIN`
  in `account-qualification.ts` holds them, and the sign-in scopes are left out of the
  comparison.
- When it is true, the box keeps today's `grant.readOnly`, which is then accurate.
- When it is false, the box shows a new `grant.readsOnly`:
  - NL: *"Ownpace leest alleen. Ownpace verwijdert of wijzigt nooit iets in uw account, en
    niemand — niet de organisatie, niet Ownpace — ziet ooit uw wachtwoord. U logt zelf in bij
    Google, op de pagina van Google zelf. Google kan de toestemming ruimer omschrijven: voor
    e-mail, agenda's en contacten staat de toestemming die Ownpace vraagt ook wijzigingen toe.
    Ownpace doet er geen."*
  - EN: *"Ownpace only reads. Ownpace never deletes or changes anything in your account, and
    nobody — not the organisation, not Ownpace — ever sees your password. You sign in to Google
    yourself, on Google's own page. Google may describe the permission more broadly: for mail,
    calendars and contacts, the permission Ownpace asks for also allows changes. Ownpace makes
    none."*
- `docs/grant-links.md`:72 says the same in the same PR. The privacy and terms links on this page
  have pointed at the addresses the site publishes since #1137 (merged 2026-09-24; `LEGAL` in
  `Grant.tsx`:70-79). This task changes a different part of the same page. 0145 T6 changes the
  "what will be read" sentence just above the box (:183), so the two changes are laid out
  together.

**One line beside *Connect with Google* (before the first invitation).** In
`ProviderConsentPanel`, for a Google kind whose ticked types include mail, calendar or contacts,
and for the `gmail`, `google-calendar` and `google-contacts` cards:

- NL: *"Voor e-mail, agenda's en contacten beschrijft Google een ruimere toestemming dan Ownpace
  gebruikt. Ownpace leest alleen; het wijzigt en verwijdert niets in dit account."*
- EN: *"For mail, calendars and contacts, Google describes a broader permission than Ownpace
  uses. Ownpace only reads; it changes and deletes nothing in this account."*

0140 T3's line about in-app browsers and 0139 T4's links go in the same place, and the three are
laid out together. Microsoft's delegated scopes are read-only, so *Connect with Microsoft* needs
no line. Dropbox asks for whatever its app carries, and 0140 T7 narrows that.

**The site (before the first invitation, T0 approves).**

- `copy.mjs`:75, NL :220:
  - EN: *"Ever. Your old account is your fallback, and it stays intact whatever happens. Ownpace
    only reads from it: the software has no code that changes, moves or deletes anything at a
    source, and the code is open source, so you can check. The permission your provider's screen
    describes can be broader than that — for Gmail, Google Calendar and Google Contacts it is —
    and we say so before you connect."*
  - NL: *"Nooit. Uw oude account is uw vangnet en blijft intact, wat er ook gebeurt. Ownpace
    leest er alleen uit: de software heeft geen code die bij een bron iets wijzigt, verplaatst of
    verwijdert, en de code is open source, dus u kunt het nakijken. De toestemming die het scherm
    van uw aanbieder beschrijft, kan ruimer zijn — bij Gmail, Google Agenda en Google Contacten is
    dat zo — en dat zeggen we voordat u koppelt."*
- `copy.mjs`:85, NL :230:
  - EN: *"Data flows old → new. Ownpace never writes to your old account, which is what keeps it a
    safe place to fall back to."*
  - NL: *"Gegevens gaan van oud naar nieuw. Ownpace schrijft nooit naar uw oude account, en juist
    daarom blijft het een veilige plek om op terug te vallen."*
- how-it-works §2, and its Dutch twin:
  - The heading becomes *"Connect the account you are leaving — Ownpace only reads"* / *"Koppel het
    account dat u verlaat — Ownpace leest alleen"*.
  - The body says what the software does, which providers have a read-only permission that works
    (Microsoft 365 through *Connect with Microsoft*, Google Drive, Google Tasks), and which do not
    (Gmail, Google Calendar and Google Contacts, and any account connected with a password). For
    those, *"the guarantee is the software's"* / *"ligt de garantie bij de software"*.

**After.**

- The setup step's title (`strings.ts`:2078, :3833) loses "read-only": *"Consent a refresh token
  for that product"* / *"Laat een refresh-token voor dat product toestemmen"*.
- The source password field gets a hint, `wizard.sourcePassword.hint`, in 0140 T9's words for
  Apple: a password opens the whole account, and read-only is a property of the software, not of
  the password.

**One legal sentence, for 0139.** Terms §2's *"approve item by item"* (§1) goes on 0139 T1's list
for the lawyer's pass. The review's suggested wording: *"Removal at the target only happens
through a path you switch on: item by item, or, for the old copies of files you moved,
automatically if you choose that separately."* This plan does not edit legal text.

**Guards.** Each fails today:

- `grant-link-readiness.unit.test.ts` gains cases: a `gmail` link and an account link with
  calendar and contacts give `readOnlyAtProvider: false`; `google_drive`, and an account link with
  tasks only, give `true`.
- `apps/web/src/a-permission-described-as-it-is.unit.test.tsx`:
  - with the flag false, the grant page shows the broader sentence in Dutch and English, and the
    box does not open with *"Read-only"* / *"Alleen lezen"*;
  - with it true, it does;
  - the Connect panel shows the line for a Google account with calendar ticked, and not for Drive
    alone.
- `scripts/a-read-only-claim-with-its-scope.unit.test.ts`: in how-it-works (both languages),
  `docs/grant-links.md` and the named setup strings, "read-only", "alleen-lezen" and "alleen
  lezen" occur only in a sentence that also names Drive, Tasks or Microsoft. Today it fails on
  how-it-works, `grant-links.md`:72 and `strings.ts`:2078 and :3833.

### T4 — the warning says what the check does (proposed; after)

**The words.** They stay one source for both editions (ADR-0026), in both languages. The gate
that is conditional is stated with its condition:

- EN: *"… Every removal still has to pass every gate — positive evidence only (never an inferred
  absence), only items this tool wrote, and the mass-deletion breaker. A file, calendar entry or
  contact is also refused when the new system reports it changed since this tool wrote it. That
  check needs a version the new system gave when the copy was written; where it gave none, or
  cannot be asked, the removal goes ahead. Mail has no such version. While this is off, nothing
  can be removed however the endpoint is called."*
- NL: *"… Elke verwijdering moet nog steeds elke controle doorstaan — uitsluitend positief bewijs
  (nooit een afgeleide afwezigheid), alleen items die dit programma zelf schreef, en de
  massaverwijderings-stroomonderbreker. Een bestand, agenda-item of contact wordt bovendien niet
  verwijderd als het nieuwe systeem meldt dat het is gewijzigd sinds dit programma het schreef.
  Die controle heeft een versie nodig die het nieuwe systeem bij het schrijven gaf; waar die er
  niet is of niet kan worden opgevraagd, gaat de verwijdering door. E-mail heeft zo'n versie
  niet. Zolang dit uit staat, kan er niets worden verwijderd, hoe het eindpunt ook wordt
  aangeroepen."*

The opening sentence, up to *"… following a deletion the owner made on the old one"* (*"… in het
oude systeem deed"*), is unchanged.

**The comment.** `apply-deletion.ts`:42-45 is corrected: for DAV the check is a HEAD before the
DELETE, not a condition on it. Sending `If-Match`, and refusing a removal that has no recorded
version, is W18, now 0149 T3, which also takes over this correction (0149 T6). When W18 lands,
the warning can drop its condition, and the guard below says so.

**2026-09-24, after 0149.** 0149 T1 to T3 are in its alpha minimum (0149 D1), so the condition
drafted above, *"where it gave none, or cannot be asked, the removal goes ahead"*, is false before
the first invitation. T4 is therefore written after 0149 T3 lands, and describes the refusal
instead (0149 T6). Until T4 lands, the warning keeps its present words; 0149 T6 says which of
them hold once 0149 T1 to T3 have landed. The guide says what the switch does (T1). The switch is
off by default (§1).

**Guard.** `scripts/a-warning-the-check-keeps.unit.test.ts` fails today. It reads
`packages/core/src/apply-deletion.ts`. While removal passes a version only when one was recorded
(the `row.targetVersion !== undefined ?` form), `APPLY_FLAG_WARNING` and `APPLY_FLAG_WARNING_NL`
must not contain *"never a copy somebody has since edited"* or its Dutch, and must carry the
condition in both languages. When the condition disappears from the code, the test fails with a
message that asks for the warning to be reconsidered. 0149 T3 leaves that form in core, because
the refusal is the writers', so a guard written after 0149 T3 keys on the writers' refusal
instead (0149 T6).

### T5 — a destination that is not empty (proposed; the advice before, the screen after)

**The advice** is in T1's section 2, before anybody connects: for the alpha, use a new, empty
account at the new provider, or at least one where the same data was not already imported by
hand, or set a target folder for mail and files.

**The confirm screen (after).**

- **Later, too.** `discovery.colliding.post` gains the consequence of adoption:
  - EN: *"… and not overwrite it, now or later: a change to that item in your old account is not
    copied over it."*
  - NL: *"… en overschrijven die niet, nu niet en later niet: een wijziging van dat item in uw
    oude account wordt er niet overheen gekopieerd."*
- **An IMAP target.** `DiscoveryCounts` learns the target's kind; today it is not passed
  (`DiscoveryCounts.tsx`:72-86). `ConfirmMigration.tsx` already loads the mapping, whose record
  carries `targetType` (`MappingSchema`, `mapping-service.ts`:257). Whether the appliance's
  `pages/Confirm.tsx`, which reads the status list, has it too is checked when the task starts.
  For an IMAP target, or a Soverin account's mail, the sentence adds:
  - EN: *"On this destination a message is recognised only in the folder it is copied to: one you
    keep in another folder arrives a second time."*
  - NL: *"Op deze bestemming wordt een bericht alleen herkend in de map waarheen het wordt
    gekopieerd: een bericht dat u in een andere map bewaart, komt nog een keer binnen."*

  Whether the IMAP writer should instead adopt across the whole account, as JMAP does, is open
  question 4. That would change what gets written, so it is not decided here.

**Guard.** `apps/web/src/components/confirm/a-destination-that-was-not-empty.unit.test.tsx` fails
today. With colliding items, the sentence says *later* in both languages. With an IMAP target it
adds the folder sentence, and with a JMAP target it does not.

### T6 — a person to write to, before and after sign-in (proposed; before the first invitation)

**The address, as a build setting.** The pages outside the app have no session, so the address
cannot come from the API. It is a web build argument, working name `VITE_SUPPORT_EMAIL`, which
`managed.yml` passes to the web build as it passes `VITE_OIDC_ISSUER`. Its value comes from
`ownpace-live`'s `.env`, and T0 chooses it. When it is unset, nothing below is shown, just as the
report link is hidden when it could reach nobody.

**Before sign-in.** One line on `/login`, `/request-access`, `/auth/callback` (both the
no-organisation state and the failed state) and `/invitations`:

- NL: *"Komt u er niet uit? Mail naar {address} en noem de pagina waarop u bent. Stuur nooit een
  wachtwoord."*
- EN: *"Stuck? Mail {address} and name the page you are on. Never send a password."*

**After sign-in.** When the report form is not available and the address is set, the sidebar
shows *"Hulp: {address}"* where *Report a problem* would be. A signed-in tester then always has
one of the two.

**The report form's settings reach the API: done on this plan's branch.** `managed.yml` passes
`ZAMMAD_URL`, `ZAMMAD_TOKEN` and `ZAMMAD_GROUP` to the `api` service, empty by default, so that
step 8f of the bring-up does what it says, and
`scripts/a-helpdesk-the-api-was-never-handed.unit.test.ts` fails without it (§1). It is not on
`main` until the branch merges. 0131 T5's row for 0130 then has a way to become true, once a
Zammad is configured for `ownpace-live` (0139 T0 fact 3); until then the address above is the
tester's way to a person.
*(2026-09-28: no Zammad runs for `ownpace-live` during the alpha (0139 T0 fact 3), and none is
needed for the form. With the API's mail set up and no Zammad, a report goes by mail to the
support mailbox (0130 T5), so 0131's row for 0130 becomes true once live's `.env` has
`REPORT_MAIL_TO` and a test report arrives. The address above is the tester's way to a person
where the form is off, as the sidebar line says.)*

**The GitHub chooser.**

- A first contact link in `config.yml`, in English and Dutch: *"Using the hosted Ownpace Alpha? /
  Gebruikt u de Alpha van Ownpace?"*. Its `about` says: do not open an issue here; use *Report a
  problem* in the app or the address in the tester guide; never post mailbox contents, addresses
  or screenshots of your data. Its URL is T1's *Hulp* section, on the site that publishes the
  alpha's texts (0139 T10).
- `bug_report.yml`'s opening block gains one sentence to the same effect.
- The security and self-host links stay as they are.
- `blank_issues_enabled` is left alone, because developers use it (D6).

**Guards.** Each fails today:

- `apps/web/src/pages/a-person-before-sign-in.unit.test.tsx`: with the setting stubbed, the four
  pages render a `mailto:` link in both languages, and so does the layout when reporting is
  unavailable. Without the setting, none of them does.
- A case in `scripts/a-helpdesk-the-api-was-never-handed.unit.test.ts`, which already holds the
  report form's three settings: `managed.yml` passes `VITE_SUPPORT_EMAIL` among the web build's
  arguments.
- `scripts/an-issue-route-for-the-hosted-service.unit.test.ts`: the first contact link's URL is
  not on github.com, and its `about` carries the warning in both languages. `bug_report.yml`'s
  opening names the hosted service.

### T7 — *Request access* on the sign-in page (proposed; before the first invitation)

Under the sign-in button in `Login.tsx`, one link:

- NL: *"Nog geen account? Vraag toegang aan."*
- EN: *"No account yet? Request access."*

It goes to `/request-access?locale=<the reader's language>`. The request page has read `?locale=`
since #1137 (merged 2026-09-24). Both routes are managed only (`AppRoutes.tsx`:137-166), so the
appliance never sees the link. The identity provider's own registration page, and accounts that
nobody let in, are 0135's (T5, T8).

**Guard.** `apps/web/src/pages/a-door-from-the-sign-in-page.unit.test.tsx` fails today. With an
issuer, `Login` renders a link to `/request-access?locale=nl` in Dutch and
`/request-access?locale=en` in English.

### T8 — an owner can close their organisation from the screen (built 2026-12-23)

**Where.** A last section on `Tenants.tsx`, *Organisatie sluiten* / *Close this organisation*
(`CloseOrganisation.tsx`). It is shown to the owner only, on the managed edition only. The route is
owner-only already (`requireRole('owner')`).

**What it does.**

1. **The window.** The owner chooses 0, 7, 30 or 90 days from `CLOSE_WINDOWS_DAYS`, and none is
   chosen beforehand. Each choice says what it means. For 0, that is *within about an hour, and you
   cannot undo this*: the purge runs every hour.
2. **Arming.** The button arms first, as *apply deletions* and auto-apply already do. For a 0-day
   window, the owner also types the organisation's name; a phone's own apostrophe, a capital or a
   space more is not a wrong name.
3. **The answer.** After the POST, the screen shows the route's answer in the reader's language:
   the erasure sentence, which during the Alpha says that no backups are made, as the conditions
   do; the access that outlives erasure with where to remove it; what erasure never touches; and
   until when it can be reopened.
4. **Reopen.** While the window is open, the same section offers *Heropenen* / *Reopen*, which
   calls the existing route. Both refusals an owner can meet, closed already and too late to
   reopen, have their Dutch.
5. **Money.** Outside the Alpha it says that credit left of a year paid ahead ends with the close
   (terms §8). Nothing is paid during the Alpha, so there it says nothing.

**A read for the closed state.** `GET /api/tenants/:tenantId/closure`, managed only, reads
`tenant_closure` and the close's `erasure_record` under the tenant's context
(`organisationClosure`). It answers `{ closed: false }`, or what the close answered, from the same
function: the days and the backups' promise as they were written, so a later change of
`BACKUP_RETENTION_DAYS` moves none of them. Every member of a closed organisation then sees one line
at the top of each page (`OrganisationClosedBanner`), in the sentence every closed door answers
with, and the owner a link from it to the reopen.

**The operator** is mailed after the answer (`closure-mail.ts`, `organisation_closed`), at most
three times a day per organisation; a mail that fails changes nothing for the owner and is said in
the API's log.

**What it does not say.** The sign-in account at the identity provider, which the operator removes
by hand after the erasure (0135 T8): no sentence of the API's says it, and the screen adds none of
its own. The Alpha conditions (§10) and privacy (§9) do.

**Somebody who asks us instead** is closed by the operator, with the command or from the
organisation's support page (0139 T7), as before.

**Guards:**

- `apps/web/src/pages/an-organisation-its-owner-can-close.unit.test.tsx`: an owner sees the
  section, and an admin, a member and a viewer do not. The POST carries the chosen window and
  only after arming. The answer's Dutch renders for a Dutch reader, and again after a reload.
  Reopen appears only while `canReopenUntil` is in the future. The line at the top is there for
  every role, and goes with the reopen.
- `apps/api/src/routes/tenants/a-closure-the-screen-can-read.unit.test.ts`: after a close, the read
  answers what the close did, and before it, `closed: false`. Another tenant's closure is never
  visible. The mail names the accounts the runbook's own statement names, and nobody. *(A unit test
  on PGlite as `app_user`, with both migration chains, where the plan said an integration test.)*
- `deploy/compose/smoke-managed.sh` reads the closure back on a real stack after its close and after
  its reopen, and finds the operator's mail.

## 4. Order

**Before the first invitation**, in this order:

1. T7 (0131 §6 R1 step 3), on its own. It needs nothing from the owner.
2. T0's address.
3. T6 with the chooser, once T0's address is in (0131 §6 R1 step 4). The compose change for the
   report form is already on this plan's branch.
4. T3's Connect line and site copy, once T0 approves the copy, and its grant page if testers send
   grant links (0140 open question 2).
5. T1's short form, last, because it points at all of the above and at 0131 T1, 0139 T2 and
   0140 T2 and T3.

**After:** T2 as soon as 0131 T2's table exists. Then T4 and T5's screen changes, one PR each.
T8 when the owner chooses, and before the paid service, since terms §11 promises a close *"at any
time"*: built 2026-12-23.

Each code task is its own PR with its guard. The site copy changes only in a PR the owner
approves.

## Not in this plan

- The alpha note, the "experimental" label and the Billing sentence: 0131 T1 to T3.
- The conditions, acceptance, notices where data is collected, the operator's close command and
  the identity provider's account after a close: 0139 (T2, T3, T4, T7). Terms §2's *"item by
  item"* goes to 0139 T1's list. The erasure sentence's word on backups: 0134 T1.
- Google's steps for a tester, and the in-app browser line: 0140 T2 and T3. The guide carries
  them.
- The live runs that take a label off, and `calendar.readonly` on CalDAV (question zero): 0141
  (T6 for question zero).
- The limits behind the capacity lines T2 carries (the largest file, Gmail's daily limit, JMAP
  files, the order of data types), and the owner asking about sizes when granting: 0143.
- Who reads the support address, and the mail relay: 0133.
- Phones and screen readers, the grant page's "what will be read" sentence, and the guide's
  accessibility paragraph: 0145 (T6, T9). A build name a tester can quote: 0146.
- The report form itself: 0130, built.
- In-app guides written for customers, in Dutch: W15, now 0148, *A guide written for the person
  using it*. The line in the site guide that points at *Handleidingen* is proposed there for T1.
- Removal that fails closed: `If-Match` on a DAV DELETE, a row recorded as copied after a 412, and
  IMAP opened with EXAMINE. That is W18, now 0149, *Removal fails closed, and reads stay reads*.

## Open questions

1. **The address (T0, T6).** `support@ownpace.eu`, which the site already shows, or another
   address? And does a person read it during the alpha (0133 open question 3)? The chooser in a
   public repository will show it as well. **Answered 2026-09-27, in 0133 (open questions 2 and
   3):** `support@ownpace.eu`, *"ok, support@ownpace.eu"*, which the owner has and reads, read
   here as this question's answer. It goes in `ownpace-live`'s `.env` as `VITE_SUPPORT_EMAIL` once live exists (T6 (a)).
2. **The site copy (T3).** Approve the drafts, rewrite them, or keep today's text? The one
   sentence that must go in any case is how-it-works' *"The connection is **read-only**"*.
   **Answered 2026-10-05:** *"Item 9: B. P1a, P2a, P3b, P4a, P5a, P6a, P7a, P8 keep, P9a now,
   P10b later, P11b. Dutch as written."* Option B, place by place, with the setup title now and
   P10 (b), the app's other *read-only* strings, later. Built on
   `claude/ownpace-public-readiness-y7orc6-the-site-says-ownpace-only-reads`, not merged; the
   Status entry of that day lists each place.
3. **Apply deletions during the alpha.** (a) Testers leave it off until T4 lands, and the guide
   says so. *Recommended.* (b) T4 goes in before the first invitation, and testers may try it.
   *Answered 2026-09-24, by 0149 D1: testers may use it.* The owner: *"But we do offer 'apply
   deletions'."* Neither option as written: removal fails closed before the first invitation
   (0149 T1 to T3), and T4's words follow once 0149 T3 has landed (0149 T6).
4. **An IMAP destination (T5).** (a) The confirm screen says it, and nothing else changes.
   *Recommended for the alpha.* (b) Discovery counts per folder for an IMAP target, so that the
   screen promises only what happens. (c) The IMAP writer adopts across the whole account, as
   JMAP does. (c) changes what is written and costs a lookup across every folder, so it is for
   after the alpha, if at all.
5. **The close screen (T8).** After the alpha, with 0139 T7's command as the alpha's path
   (*recommended*), or before the first invitation? *Answered 2026-12-23, during the alpha: "yes. We
   need it."*
6. **The calendar permission.** Who runs the runbook's question zero, and when? If Google's
   CalDAV accepts `calendar.readonly`, the calendar asks for less, T3's sentences name one
   product fewer, and 0141 records it.
