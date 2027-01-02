# ADR-0032: The sharing queue — re-sharing on the target as an owner decision, invites through the target's own messaging

- **Status:** Accepted (owner decision, 2026-08-16 — "yes, accepted") — first slice built
  the same day, the folder press 2026-09-19; **amended** 2026-09-26 (each share at its own data
  type's cutover), 2026-12-20 (the evidence kept), 2026-12-24 (a calendar), 2026-12-25 (the one
  mail outside) and 2027-01-01 (only what is copied is read). Dated history: the Amendment log
  at the end.
- **Date:** 2026-08-16
- **Deciders:** owner
- **Relates to:** workplan 0029 (the permission inventory — §14.2's read half; this is the
  deferred write half, revisited), ADR-0024 (`apply` — one destructive path, per item, per
  decision; this ADR borrows its shape for a non-destructive act with an audience),
  workplan 0027 (Pattern D: definitions discovered, a person executes), ADR-0030/0031
  (the queue-and-gates idiom this reuses). Arch doc §14.2.

## Operative rules

<!-- What holds NOW. Amend these bullets in place when a later decision changes them;
     the narrative below stays append-only. Assembled into OPERATIVE.md by
     scripts/adr-operative.mjs (drift-guarded by scripts/adr-operative.unit.test.ts). -->

- Grants are **rows** (`share_grant`) with verbatim source evidence, less what opens a share without its owner (a link's token, address or password hash), rewritten by each rescan (0006 §AD); applying a share is a **per-grant owner decision** (apply/skip/edit) — never a pass side-effect; bulk is a loop over the same gated per-row apply.
- **Nextcloud is the only apply-capable target**: files and folders over OCS, one person's read or write access to a calendar over CalDAV, settled only once the calendar's own list has them. A share that is there already stays as it is. Every other row stays manual and says why. Link shares are **never auto-recreated**.
- Who something is shared with is read when a person asks, and **only for the kinds of data the migration copies**. What was not read is said as that, never as *nobody*. A permission only this reading needs (Dropbox's `sharing.read`) is asked for only where the person ticked it.
- **A press shares the copy that our books know of, with no more than the person had, or refuses.** A whole reading takes the last one's place, and after the switch only adds; settled rows stay.
- The **target's own messaging notifies the grantee** of a share Ownpace applies. Apply is refused until the share's **own data type** is at or past its cutover (`cutover`, `done` or `continuous`; 0128 T5, slice 6).
- **Ownpace mails somebody outside the organisation only to announce shares a person carried by hand** (0104 T3): at that person's press, once per data type at its own cutover, each grantee their own items, again only on purpose and at most once a day, and never more than fifty such mails a day for one organisation.
- Grantee addresses are proposed by the machine and **confirmed by a person**; attribution names the decider.

## Context

The inventory half of §14.2 exists: every grant on the source, in the source's own words,
link-shares flagged, blind spots stated — rendered into the permissions handover the owner
works through by hand. Workplan 0029 deferred the write half ("apply where safe") until the
report proved there was something worth applying. The Google Drive scan (0029 T5) closes
the last read gap for the first Drive customer, so the revisit trigger has fired: an owner
holding a handover document listing forty grants is now doing forty manual steps on the
target, each a chance to mistype an address or skip a row.

And there is a second half to the problem the handover cannot solve at all: **the people
on the other end of those grants.** A migration moves Anna's files; the colleagues she
shared them with wake up with dead links and no idea where the content went. Telling them
is today entirely the owner's problem, by hand, with no tooling.

## The question

May Ownpace **recreate a share on the target** — and if so, who says so, when does it
happen, and **who tells the person on the receiving end**?

## Decision (proposed)

### 1. A sharing queue, in the image of the existing queues

Grants stop being only a rendered document and become **rows**: the inventory scan writes
`PermissionGrant`s to a `share_grant` table (per mapping, per item, per grantee — the
grant's `raw` kept verbatim as evidence). The operating UI gains a **Sharing** queue beside
Moves / Deletions / Failures: each row shows what was shared, with whom, at what level, in
the source's words. Nothing about storing them changes the read-only promise — a stored
row is still only a fact.

### 2. Applying a share is an owner decision, per grant — never a pass side-effect

The house rule extended one step: relocations and deletions are destructive and gated;
**a share is outward-facing** — it grants a person access and (see §4) *messages* them —
so it gets the same per-item ceremony even though nothing is destroyed. Owner actions per
row: **apply** (create the share on the target), **skip** (recorded, so the closing report
can say "deliberately not carried over"), or **edit-then-apply** (change the grantee
address or level first). A bulk "apply all clean rows" button may exist, but it is a loop
over the same gated per-row apply with one attribution per row — never a different code
path (the ADR-0031 lesson).

### 3. What "apply" does, per target

Only targets with a real share API get the action:

- **Nextcloud (the WebDAV file target):** OCS Share API
  (`POST /ocs/v2.php/apps/files_sharing/api/v1/shares`) — user shares, group shares, and
  link shares with optional password/expiry. This is the tractable, first target.
- **CalDAV / CardDAV / JMAP / plain WebDAV without OCS:** no portable share verb. Rows for
  these targets stay **manual**, rendered exactly as the handover does today — the queue
  refuses `apply` with the reason naming the protocol gap, verbatim.

`mapGrant`'s verdicts (0029 T2) gate the button: a `clean` grant is applicable; a `manual`
one (FullAccess, Send-As, and — see below — sharing links) never gets an enabled apply
button, only guidance.

### 4. The invite IS the notification — the target's own messaging does the telling

This is the core of the proposal, and the answer to "how do we help users message the
people affected". **When a share is applied through the target's API, the target itself
notifies the grantee** — Nextcloud sends its own share notification (in-app + email, per
that server's configuration) exactly as if a person had shared the file in its UI. That is
deliberately the preferred channel, for four reasons:

- The message comes **from the platform the person will actually use**, in its branding
  and language, carrying a **working link** to the content in its new home — not a
  hand-written email pointing at a URL somebody may mistype.
- It arrives **only when the share is real**: notification and access cannot disagree,
  because they are the same act. No "you've been invited" mail before the grant exists, no
  grant nobody was told about.
- Ownpace **never emails third parties itself**. The digest mails the owner; grantees
  are reached only through the target platform's own machinery, triggered by an
  owner-decided apply. This tool holding its own list of other people's addresses and
  mailing them is a line this ADR proposes never to cross.
- Deliverability and consent are the platform's, already configured by its admin.

Where the target's API offers a notify flag, the apply carries an owner choice
(default **on** — the invite is the point); where it does not, the platform's default
behaviour is stated on the queue row before the owner presses apply, in the target's own
terms.

### 5. Timing: shares apply at or after cutover, gated

An invite is an announcement that the new system is live. A share applied mid-migration
mails a colleague a link into a half-filled target — the wrong announcement, at the wrong
time, from the right channel. So `apply` on a share row is **refused until the mapping's
lifecycle says done/cutover** (same gate the completion report derives its verdict from),
with the refusal naming the gate. The intended flow: copy everything → cut over → work the
sharing queue → the invites land in inboxes as the new system's first act.

### 6. Grantee addresses: mapped by proposal, confirmed by a person

`anna@old-domain.nl` is usually `anna@new-domain.nl` — but "usually" is not a rule the
machine may act on. The queue proposes a candidate mapping (same local part, the mapping's
target domain) **rendered as a suggestion the owner confirms or edits per grantee**, once
— confirmed pairs apply to that grantee's other rows. An address with no confident
candidate proposes nothing. This is Pattern D's shape again: discovery automated,
judgment human.

### 7. Sharing links are never auto-recreated

A link grant has no addressable audience: recreating it re-opens access to an unknown set
of people, and no platform can notify "whoever had the old link". Link rows stay `manual`
with guidance (0029 T2 already says why); if the owner creates a new link on the target,
the queue row records that decision and the NEW link, so the closing report can carry it —
distributing it remains a human act.

### 8. What lands in the record

Every applied share writes an audit row (`system:sharing-queue` acts only ever on behalf
of a named owner decision — attribution names the decider, ADR-0031's idiom), lands on
the completion report as an "access carried over" section (applied / skipped / manual
remaining), and the digest narrates counts, never addresses.

## Consequences

- Two new surfaces (table + queue), one new connector capability (OCS shares), and a
  lifecycle gate — meaningfully more machinery than the handover document. The trade is
  forty error-prone manual steps against one reviewed queue.
- The tool gains its first **outward-facing** apply. The containment is §2 (per-grant
  owner decision), §5 (timing gate), §4 (no self-authored mail to third parties, ever).
- Nextcloud-first leaves every other target manual — the queue must say so per row rather
  than looking broken.
- The share_grant snapshot can go stale against the source; rows carry their scan
  timestamp and the queue offers re-scan (mirroring how the report is derived fresh
  today).

## What acceptance would build (first slice)

1. `share_grant` table + scan-to-rows (both editions), queue UI with verbatim evidence.
2. Nextcloud OCS share creation in the WebDAV target connector, capability-probed.
3. The lifecycle gate, the per-row apply/skip/edit with attribution, audit + report +
   digest wiring.
4. Grantee address proposal/confirm flow.

## Build record (2026-08-16, workplan 0052)

Built as accepted, with the checklist framing the owner added: migration 0016
(`share_grant`, decisions surviving rescans by `grant_hash` identity), the ledger port
trio (`upsertShareGrants` / `listShareGrants` / `decideShareGrant` — only an open row
settles, every settled row keeps who and when), `share-queue.ts` in core (refresh /
apply / mark, every gate of §§2–7 answering with its own sentence), the Nextcloud OCS
client (origin-rooted endpoint, envelope-trusted answers, refusals verbatim), the three
routes in both editions behind the parity and OpenAPI drift locks, and the Sharing
checklist screen (progress line, per-row apply with editable owner-confirmed address /
done-by-hand / skip, blind spots listed verbatim as the checklist items the tool cannot
enumerate). Deferred within the decision, recorded in workplan 0052: the digest's
sharing counts, the completion report's "access carried over" section, the
confirm-once-apply-to-all-rows address flow, and a real-Nextcloud integration proof.

## Build record (2026-09-19, the folder press)

The owner's call, after the sharing page learned to fold a folder into one row (workplan 0123
T4): **`apply` over a folder scope, behind a confirm-first gate.** §2's per-grant owner decision
is not weakened — what is batched is the pressing, and the thing that keeps it a decision rather
than a volume discount is §6, applied to the whole folder at once:

> Every distinct grantee the press would reach must carry an address a person confirmed, or
> nothing is sent, and the refusal names exactly who is missing.

`applyShareGrantsInFolder` (core) holds that gate for both editions; the screen shows each address
editable with its own Confirm, and the request carries them, so the browser is not vouching for
itself. The folder's membership is derived from the shared grouping rule rather than taken from
the caller, so a press cannot reach rows the screen did not fold — and a row that DEVIATES from
its container is never in the press, which is the reason the fold surfaces it separately.

§7 is untouched: link rows have no addressable audience, so a folder holding only those has
nobody to confirm; the press applies nothing there and counts them for the checklist.

**And §8 gained a field.** An applied share recorded `grantee` — the address the SOURCE named —
even when §6's confirmation had redirected the invitation somewhere else. The audit row now also
carries `sentTo` when the two differ. A record of an outward-facing act that names the wrong
recipient is worse than one that names none.

## Build record (2026-09-19, later: pressed on a real Nextcloud)

Workplan 0052 deferred "a real-Nextcloud integration proof". The managed gate now carries it for
the folder press: the seed shares a folder **and a file inside it** to one address at one level,
and the smoke presses `apply-folder` over that folder *before* `apply-all` — which settles every
open clean row and would otherwise leave the press nothing to press. It asserts §6's gate against
the live stack in the order that makes it a proof: the unconfirmed press is refused, it **names**
the grantee it is waiting on, and the mail catcher confirms **nothing was sent** — a gate that
refuses after the invitations have left is not a gate. Only then does the confirmed press run, and
the target's own announcement has to arrive carrying the note only that press writes.

Building the seed found the hole underneath it. The fold this ADR's folder scope is derived from
(workplan 0123 T4) was measured and built on Google Drive, where placement rides free on the
listing the scan already makes. The Nextcloud source arm had never been asked the question:
`scanNextcloudShares` discarded the `path` and `item_type` that OCS hands it in the response it
was already parsing, so every row came back unplaced, nothing folded, and a folder press on the
one platform this gate runs against would have answered `no_such_folder` forever. Reading the two
fields costs no extra request and no new permission.

## Amendment, 2026-09-26: each share at its own data type's cutover (workplan 0128 T5, slice 6)

The owner's D8 gave each data type its own cutover: mail can be cut over while the files keep
running as an ordinary sync until theirs. §5's rule holds for each of them. A share is an
announcement that the new system is live for the thing it shares, so it waits for **its own data
type's** cutover: `share_grant.subject` says which (`calendar` is calendars, `drive_item` files,
`mailbox` mail), and the gate asks that data type's phase as every other gate reads it
(`readShareGate`, over `readPathPhases`). A share the gate cannot place waits for the whole
migration.

At or past its cutover is `cutover`, `done` or `continuous`. The gate had allowed `done` only,
where §5 says done or cutover; from the cutover on, the new system is the one people use.

The presses keep their shapes, and each asks per row. The one-go press applies the shares of the
data types that are cut over and leaves the rest open, counted (`waitingForCutover`), for the press
at their own cutover: one wave per data type, never a trickle. With none of them cut over it is
refused as before, naming the data types that wait. A folder press is all or nothing, as its
grantees' gate is.

The announcement of the shares carried by hand (0104 T3), the slice's second part, goes the same
way. One press announces the shares carried by hand of each data type that is cut over, and leaves
the others, counted, for the press at their own cutover. Each data type is announced once: every
press is remembered in the audit log with the share subjects it announced, and a data type
announced before is mailed again only on purpose (`confirmResend`). A press made before the
waves, for the whole migration, announced every data type (`announceByHandShares`, core).

Gates: `packages/shared/src/a-share-waits-for-its-own-cutover.unit.test.ts` (the rule),
`packages/core/src/share-queue.unit.test.ts` (each press),
`packages/ledger/src/the-share-gate.unit.test.ts` (the reader), and the doors on both editions:
`apps/api/src/routes/migrations/a-share-waits-for-its-own-cutover.integration.test.ts` and
`apps/selfhost/src/a-share-waits-for-its-own-cutover-on-the-appliance.unit.test.ts`. For the
announcement: `packages/core/src/the-announcement-per-data-type.unit.test.ts` (the press),
`packages/ledger/src/each-data-type-announced-once.unit.test.ts` (its memory), and the doors,
`apps/api/src/routes/migrations/each-data-type-announced-once.integration.test.ts` and
`apps/selfhost/src/each-data-type-announced-once-on-the-appliance.unit.test.ts`.

## Build record (2026-10-25: a press meets the target's limit on new shares, workplan 0104 T5)

The amendment of 2026-09-26 says the one-go press is "one wave per data type, never a trickle".
On a Nextcloud target a wave has a size. Nextcloud lets one account create a set number of shares
in ten minutes (20 on Nextcloud 31 to 35; 60 on its main branch, for 36), failed attempts
included, and answers the next one 429. A row whose grantee has no account there costs two calls,
so a press over more than about ten such rows meets the limit.

A refusal on one row still never stops the next. The limit does: both presses stop at the first
429, and that row and every row after it stay open and untried, answered as `waitingForLimit`,
never as refused, with a sentence saying when to press again (`ShareLimit`, `@openmig/shared`). A
press after the wait tries the open rows in the same order, so it goes on from there only when
nothing was refused before the limit: a refused row stays open and unchanged, is asked for again
first, and its attempt counts toward the same limit. A press that met the limit after refusals
says so, and to correct, skip or mark those rows done before pressing again
(`limitAfterRefusals`); ten refused outsiders spend Nextcloud's twenty calls on every press. So on
such a target a large wave arrives in parts, each still pressed by a person: §2 is unchanged, and
no press is ever repeated by the machine on its own.

Gates: `packages/core/src/share-queue.unit.test.ts` (both presses stop),
`packages/shared/src/share-refusals.unit.test.ts` (the sentence), and the doors,
`apps/api/src/routes/migrations/a-press-that-meets-the-share-limit.unit.test.ts` and
`apps/selfhost/src/a-press-that-meets-the-share-limit-on-the-appliance.unit.test.ts`.

## Amendment, 2026-12-24: a calendar, over CalDAV, at a Nextcloud (workplan 0171 T7)

§3 knew one share verb, Nextcloud's for files, and left every other row to a person. Nextcloud's
calendars have a verb of their own, where they live: a POST to the calendar's address over CalDAV,
as its own calendar page sends it. So a calendar's row is applied there, in both editions, one row
at a time and all in one go, with every gate a file's row has: a person presses, the calendars have
switched, an open row is settled once, and the audit row names who decided and where it went. A
calendar's row never goes to the verb for files, which takes a path.

Where a calendar is not a file:

- **The list is the answer, not the status.** Nextcloud answers 200 to a share with somebody it does
  not know, and makes none. So the calendar's own list of who it is shared with is read back, and a
  row is settled only when the person is in it with the access they had.
- **What is there already stays.** Somebody in that list was put there by hand, or by an earlier
  press. Nextcloud would change their access without a word. The press leaves it, and says so
  (ADR-0048).
- **Never more than they had.** A share shows the whole calendar, but for events marked as private.
  So whoever saw less, such as only when there is an event, is a person's to decide about, and so
  are a group, a whole organisation, a public calendar and an invitation nobody answered.
- **One calendar's own copy.** The calendar is the one the migration's items were written into, read
  from what it keeps of each, and never made again from a name. One that also holds the copies of
  another calendar is not shared, since its people would see the other's events.
- **An account, and no mail.** A calendar cannot be shared by mail. A grantee is the account of that
  name, else the one account that has the address; for none, or several, a person says which.
- **Whether anybody is told is the target's** (§4), and for a calendar that can be nobody. So the page
  promises no invitation, where a file's does.

Who a calendar is shared with is read when somebody asks for the list, for the calendars the account
owns and the migration copies: from Google's access list, a CalDAV server's own list of the people
invited, and Graph. A source that does not say is a blind spot, and never *nobody*. A row that was a
person's to do from before this becomes one the press can do once the list is read again, while
nobody has settled it.

And §6 reaches every press: a grantee with a confirmed change of address (ADR-0055) is sent to the
new one by the press of one row and by the one-go press too, for files as for calendars. Only the
folder press did that before.

Gates: `packages/core/src/a-calendar-shared-again.unit.test.ts` (the table and the presses),
`packages/connectors/src/who-each-calendar-is-shared-with.unit.test.ts` and
`packages/connectors/src/a-calendar-shared-at-nextcloud.unit.test.ts` (what is read and asked),
`packages/ledger/src/where-a-calendar-went.unit.test.ts` (which calendar), and the doors:
`a-calendar-shared-again.unit.test.ts`, `a-calendar-shared-again.integration.test.ts` and
`a-calendar-shared-again-at-nextcloud.integration.test.ts`, a real one, in
`apps/api/src/routes/migrations`, and
`apps/selfhost/src/a-calendar-shared-again-on-the-appliance.unit.test.ts`. No test shows what a real
Google account and a real Apple account answer.

## What this ADR does not decide

Group shares (needs the target's group model — Pattern D covers discovery), DAV ACLs
(`setacl` support is too uneven to promise), any Google-as-target sharing (Google is never
a target), and any automated re-pointing of the SOURCE's shares (the source is never
written, rule 2 — the old links die when the source is retired, which is the cutover
announcement's job to say).

## Amendment, 2026-12-25: the one mail to people outside the organisation (workplan 0104 T3)

The operative rule said that Ownpace never emails third parties, ever. The product has mailed the
people whom shares carried by hand name since 2026-08-26, when workplan 0104 T3 built the
announcement: at a person's press, one digest for each of them, of their own items. The rule and
the code disagreed for four months, and the sweep of 2026-12-23 named it (workplan 0006 §AH,
question 5). The owner decided on 2026-12-24 that the record follows the product, with the limits
the code holds, and read these words on 2026-12-25: *"Yes to all three"*, this record with
ADR-0006 and ADR-0041.

What the rule says now, and what holds each part of it:

- **Only this mail.** A share Ownpace applies is told to its grantee by the target's own
  messaging, as before. No pass mails anybody outside the organisation.
- **At a person's press**, never by itself: `POST …/sharing/announce`, on both editions.
- **Once for each data type, at its own cutover** (the amendment of 2026-09-26). A second mail
  about the same data type goes out only on purpose (`confirmResend`), and at most once a day.
- **Each grantee their own items**, one digest each, and nobody else's.
- **At most fifty such mails a day for one organisation**, over all its migrations, taken whole or
  not at all: a press that would pass the number sends nothing (`announcement-mails.ts`,
  2026-12-23).

Nothing in the code changed with this amendment.

## Amendment, 2027-01-01: only what is copied is read, and a Dropbox where its owner allows it (workplans 0055 T6 and 0052 T7)

The owner opened the page for three migrations and it said something untrue each time. A Dropbox
was refused because it *does not record which mailbox it reads*, and it has none. A finished
migration was told to note things before it switched over. And a Microsoft account got three
paragraphs that said one thing. He asked for the reading at Dropbox, and for a page that says what
is true.

- **Only what the migration copies is read.** The scans read who an account's files and calendars
  were shared with, whatever the migration took along. Nothing of a kind that stays behind can be
  shared again from here, and who it is shared with is no business of this migration. So a kind it
  does not copy is not asked about and is not on the page, and the report names it at its end, apart
  from what was not read and ends at the switch.
- **No address is no reason to refuse.** Only Microsoft's directory is asked by somebody's address,
  and says so as a line of its own. Everything else is read from the account that signed in. What is
  still refused is a migration whose old account is not to be found in its organisation.
- **Dropbox is read**, for what the account owns: the members of its shared folders, those of a file
  that is shared by itself, and the links that open for somebody. In Dropbox's own words, as §1
  asks. A link's address is a key and is never kept, as since 2026-12-20. More than 500 shared
  things are not listed at all, because a part of a list reads as all of it.
- **Its permission is the person's to give.** `sharing.read` is asked for only where they tick it,
  because Dropbox refuses the whole sign-in when it is asked for and the app does not carry it. A
  Dropbox that may not be read yet is an answer of its own, `needs: 'permission'`, with the account
  whose *Reconnect* can change it. Another provider with a permission of its own can answer the same.
- **A press shares the copy of that very thing, or nothing** (`whereFilesAreShared`). It went by the
  path, and in the new account that can be another file that had the name already, one that was there
  before, or nothing. Now our books say it: a file's own row has a copy of ours, or the very file that
  its owner had there. The place is the row's too, for what was renamed after the switch keeps its copy
  under the old name. The folder that a migration began at is never shared, nor one around it: what was
  in it stands at the top of the new account, or in a folder that can hold another old account as well.
  And an address that ends in a folder puts the copies in there.
- **That very file is told by its number**, where the old account gives a file one, as Google Drive and
  Dropbox do. The list and the books both have it, and where the two differ another file has the name by
  now. Where either has none, as at a Nextcloud, the name decides.
- **A folder is shared whole and under its own name.** Every copy of ours from it stands in the folder
  of that name in the new account, at least one does, and no copy from another folder stands in there.
  Renamed after the switch, a folder keeps its copies under the old name, and another one can have got
  that name since. Then the two cannot be shared apart, so it is a person's step.
- **With no more than they had.** A share shows all of a folder. In a Dropbox team a folder can be kept
  apart from the one around it, and whoever could not open it, or could do less in it, is a person's
  step. So is a right of a group, of a whole organisation, of a name without an address, and one that
  the old account does not name. Two folders of Google Drive with one name in one place are one folder
  in the new account, and whoever had the one never had what is in the other. At a Nextcloud only a
  person of that very server, or an address, can be pressed: a group, a team, a room of Talk and
  somebody on another server are names that in the new account are somebody else's, or nobody's. An
  account name is pressed only from its own row or folder, where a person confirms it (§6).
- **A reading takes the last one's place, before the switch.** A list kept what was on it, so somebody
  whose access was taken back since was still offered. An open row that a whole reading did not bring
  goes, and so does one of a kind that is not copied. **After the switch a reading only adds.** That is
  when people clear out the old account, and what is missing there proves nothing. Nor does it describe
  what was copied any more, so a row that is there keeps the name and the words that it had. A folder
  that somebody had a part of says so behind the right. Once the rest of it is thrown away in the old
  account, that word would go, and a press would give them the folder with its copy still in it. It is
  asked for each kind of data at the moment the list is written, for a reading takes minutes.
- **An answer stays with the thing** for as long as the old account gives it the same name. At Google it
  stays under another name too, because there a row is known by the file's number. At Dropbox and at a
  Nextcloud it is known by its path, so what was renamed there comes back on the list unanswered.
- **Every refusal of a press is said in both languages**, in both editions, whichever press it was.
- **The list is what its owner shares.** What somebody else shares with the account is copied too, and
  who else can open it is theirs to say. So no sentence says that nothing is shared with anyone, and
  the page says that the others do not come along (`fromOthers`). In such a folder Dropbox can mark a
  file as shared by itself, without saying who shared it. That one is not on the list either, and the
  page says so in place of *you share nothing* (`apartInTheirs`).
- ***Try again later* only for what passes**: a server that is busy, away or slow (`whyNotRead`). A
  sign-in that has ended is said as that, with where to make it again, and so is a folder that is gone.
  Anything else has the old account's own words, and never the address that was asked.
- **A press on a folder says that it shares all of it**, with what is in it there, on the page.
- **The page says each thing once** (§1's blind spots, as a person reads them): one title, a short
  line for each thing that was not read, and one closing line, in the words of before the switch or
  of after it. The report keeps its paragraphs.

Gates: `packages/connectors/src/who-a-dropbox-is-shared-with.unit.test.ts` (what is read, and what is
not), `packages/core/src/share-queue.unit.test.ts` (the answer in parts),
`packages/orchestration/src/where-the-copy-of-a-shared-file-stands.unit.test.ts`,
`packages/orchestration/src/what-a-press-shares-after-real-passes.unit.test.ts` and
`packages/ledger/src/where-the-copy-of-a-shared-file-is.unit.test.ts` (the press, and the list that a
reading takes the place of), the doors on both editions, `apps/api/src/routes/a-dropbox-read-without-an-address.unit.test.ts` and
`apps/selfhost/src/a-dropbox-read-without-an-address-on-the-appliance.unit.test.ts`, and the page,
`apps/web/src/pages/what-the-sharing-page-says-after-a-reading.unit.test.tsx`. No test shows what a
real Dropbox answers.

## Amendment log

- **2026-08-16** — Accepted; first slice built the same day, with the owner's own addition:
  **every manual step is a trackable checklist row**, not only the applicable ones (workplan
  0052). Record: *Build record (2026-08-16, workplan 0052)*.
- **2026-09-19** — Built: the folder press, the owner's call — `apply` over a folder scope,
  behind a confirm-first gate (§6 applied to the whole folder at once) — and §8's audit row
  gains `sentTo`. Record: *Build record (2026-09-19, the folder press)*.
- **2026-09-19**, later — Built: the folder press proved on a real Nextcloud by the managed gate,
  and `scanNextcloudShares` reads the `path` and `item_type` OCS returns. Record: *Build record
  (2026-09-19, later: pressed on a real Nextcloud)*.
- **2026-09-26** — **Amended**: each share waits for its own data type's cutover, and the shares
  carried by hand are announced once per data type, at its cutover (workplan 0128 T5, slice 6,
  the owner's D8); see the amendment at the end. Record: *Amendment, 2026-09-26: each share at
  its own data type's cutover (workplan 0128 T5, slice 6)*.
- **2026-10-25** — Built: a press stops at the target's limit on new shares and leaves the rows
  from there open, untried and not refused, for a press after the wait (workplan 0104 T5, #1704).
  Record: *Build record (2026-10-25: a press meets the target's limit on new shares, workplan 0104
  T5)*.
- **2026-12-20** — **Amended**: the evidence leaves out what opens a share without its owner, and
  a rescan rewrites it (workplan 0006 §AD). An outside, read-only check found a Nextcloud link's
  token, address and password hash, and a Graph link's address, in `share_grant.raw`, which the
  sharing door returns with the whole row; nothing read them, since a link share is never applied.
  The scans now leave those keys out (and a Graph link's embed code and share id), keeping
  everything else as the source sent it, and a rescan rewrites `raw`, which it wrote once before,
  so a row stored earlier loses them at the next scan. No migration rewrites the old rows.
- **2026-12-23** — Built: a calendar's share is a person's to make. The mapping table called every
  calendar `clean`, so *Apply* and both presses sent its row to Nextcloud's share API for files with
  the calendar's name for a path: refused every time, one of the shares an account may create in ten
  minutes spent on it, and a folder of that same name shared where there is one. The table now says
  `manual`, with who to share it with and at what level, and a row stored as `clean` before is judged
  again when it is read (`asJudgedNow`, `packages/core/src/share-queue.ts`), so no press reaches the
  target with one. Workplan 0171 T7 builds a calendar's own share and turns this back.
- **2026-12-24** — **Amended**: a calendar's row is applied at a Nextcloud too, over CalDAV, and
  settled only when the calendar's own list has the person with the access they had; what is shared
  there already stays as it is. Everybody who saw less than its events, and everybody who is not one
  person, stays a person's step. And a confirmed change of address is used by every press, where
  only the folder press used it (workplan 0171 T7). Record: *Amendment, 2026-12-24: a calendar, over
  CalDAV, at a Nextcloud (workplan 0171 T7)*.
- **2026-12-25** — **Amended**: the rule that Ownpace never mails third parties now names the one
  mail it does send, the announcement of shares a person carried by hand, with the limits the code
  holds (the owner, 2026-12-24; the words read 2026-12-25). Nothing in the code changed. Record:
  *Amendment, 2026-12-25: the one mail to people outside the organisation (workplan 0104 T3)*.
- **2027-01-01** — **Amended**: only the kinds of data a migration copies are read, a migration
  without an address is read all the same, and a Dropbox is read where its owner ticked that
  (workplans 0055 T6 and 0052 T7). Record: *Amendment, 2027-01-01: only what is copied is read, and a
  Dropbox where its owner allows it (workplans 0055 T6 and 0052 T7)*.
