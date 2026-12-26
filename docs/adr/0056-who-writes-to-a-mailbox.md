# ADR-0056: Who writes to a mailbox is read from header lines, after a yes, and nothing is sent

- **Status:** **Accepted 2026-12-26** by the owner (*"accept ADR-0056"*), as workplan 0188 proposed it, built behind the switch `OWNPACE_WHO_WRITES`, which is off by default in both editions; accepting it turns nothing on. **Two amendments of 2026-12-26 are drafted and wait for the owner** (no wait for the first copy of mail; a list made from an account): the Amendment log.
- **Date:** 2026-12-25
- **Deciders:** owner
- **Relates to:** [ADR-0003](./0003-two-editions-one-core.md) (one core, two editions),
  [ADR-0004](./0004-orchestration-triggerdev-and-inprocess.md) (a job carries ids only),
  [ADR-0026](./0026-one-operating-ui-one-contract.md) (one contract),
  [ADR-0035](./0035-who-signs-in-and-who-gets-a-link.md) (whose data it is),
  [ADR-0043](./0043-a-migration-is-silent-by-default.md) (nothing sent unless a person presses),
  [ADR-0050](./0050-a-move-is-a-persons-migrations.md) (a person, and *This is me*),
  [ADR-0053](./0053-a-test-organisation-copies-only-what-is-marked.md) (the marker),
  [ADR-0055](./0055-a-new-address-is-a-declared-change.md) (an address that changes),
  [workplan 0188](../workplans/0188-who-writes-to-a-mailbox.md)

## Operative rules

- **Behind a switch, off by default** (workplan 0188): `OWNPACE_WHO_WRITES`
  (`whoWritesAvailability`). On managed it is turned on only after the privacy texts that say it
  are approved by the owner and merged.
- **A yes per mailbox comes first.** No header line is read for the list before a person said
  yes on a screen that carries the notice; the row records which notice. Deleting the list takes
  the yes back, and everything hangs on that row (`correspondent_list`, `ON DELETE CASCADE`).
- **Header lines only, by a written list** (`HEADER_LINES_READ`): never a message's text,
  subject or attachments. Junk, Trash, Sent and Drafts are not read. The source is still only
  read (`scripts/a-source-that-only-reads.unit.test.ts`).
- **Written rules sort and group; no language model.** A message with no sign of a list or a
  machine is not counted and **no row is kept for a person who simply wrote**
  (`packages/shared/src/correspondents.ts`).
- **One row per sender, and no link is stored.** A link is read again from the one message when
  the person opens the sender, shown with its host, `https:` or `mailto:` only, and only where the
  mailbox's own provider confirmed the sender (workplan 0188 §2.5).
- **Nothing is sent.** No request leaves for an address or link from a message. The person
  unsubscribes or changes the address themselves; one-click is not built.
- **Only the person signed in, for their own mailbox** (`whose-mailbox.ts`), and a list is its
  yes's person's: no owner's view, no link's page, nothing shown to a mailbox's next person.
  Support sees counts. No sender's name reaches a log, a job or the audit log.
- **Kept until deleted, at most 90 days after the mail migration finished**; purged with the
  organisation (`PURGED_TABLES`). In code a sender is a *correspondent*, never a *subscription*
  (a plan) or a *sender* (who sent a link).

## Context

Ownpace moves a person's mail, and since ADR-0055 it corrects the person's own address in the
family's contacts and calendars. For everybody outside the family it has words only: the site says
to tell people the new address, and Finish step 4 says to turn on forwarding. The shops, banks,
newsletters and clubs that hold the old address are left to the person, and nobody knows that list
by heart. So the old account stays open, which is the opposite of what the person came for.

The old mailbox itself knows who still writes to it. A message from a list says so in its header
lines (`List-Id`, `List-Unsubscribe`), and a machine's message often does too (`Auto-Submitted`,
`Feedback-ID`). Reading those lines is enough to make a list of senders, and none of it needs a
message's text.

Three forces shape the decision:

- **Who writes to somebody says what they read, buy and belong to.** That is theirs alone, in a
  family too, and it is data about a mailbox that Ownpace was let into for another purpose: to
  copy it.
- **The providers' terms name this.** Google's API Services User Data Policy asks that users are
  told, and consent to an updated privacy policy, before their data is used in a new way, and it
  holds data derived from Google user data to the same rules. Microsoft's APIs Terms of Use allow
  mail protocols for syncing and backing up unless the customer expressly grants more, and ask
  for additional consent when the processing changes. Both were read on 2026-12-25; workplan 0188
  §5.4 quotes them.
- **A link in a stranger's mail is not to be trusted with a request of ours.** A mail's
  unsubscribe link is whatever its sender wrote. Opening it from Ownpace's servers would make
  Ownpace reach a host a stranger chose.

## Decision

The owner decided eleven points on 2026-12-25; workplan 0188 §10 restates each with its reason.
This ADR records what they make of the product:

1. **A list of who writes to a mailbox, per mailbox, after a yes.** A separate, explicit yes per
   mailbox comes before the first scan, on a screen that carries the notice itself. Taking it
   back deletes the list.
2. **Read from header lines of the source mailbox, and nothing else.** One more read on the mail
   sources, header fields only: IMAP's `BODY.PEEK[HEADER.FIELDS (…)]` on a mailbox opened with
   EXAMINE, and Graph's `internetMessageHeaders`, of which only the listed lines are kept. Mail in
   Junk is left out; Trash, Sent and Drafts are not looked at.
3. **Sorted by written rules, with no language model.** The list claims newsletters and
   marketing, and accounts and services that wrote. It claims nothing about what a person pays
   for, and it keeps no row for a person who simply wrote.
4. **One row per sender and no links.** What a message offers to unsubscribe is kept as kinds
   (`https`, `mailto`, one-click), never as a link. The link is read again from the mailbox when
   the person opens the sender.
5. **The first version sends nothing.** It explains for each sender what the person can do: a
   link they open themselves, shown with its full host; a draft in their own mail program; the
   sender's last message, opened in the old mailbox; and for moving, the new address first and
   the old one stopped after. The one-click request of RFC 8058 is not built until testers ask
   for it, and workplan 0188 §9 says under what rules it would be.
6. **Only the person signed in, for their own mailboxes.** Not for somebody else's mailbox, also
   not one the owner connected for them, and not on a grant or progress link's page. Support sees
   counts, never a name. Households only.
7. **For every mailbox that is added, in both editions and every plan.** Where the address
   changes (a confirmed row in `address_change`, ADR-0055) a sender can be moved or stopped;
   where it stays, only stopped; the screen says which. The code is shared and outside
   `packages/managed`.
8. **Kept until the person deletes the list, and at most 90 days after the mail migration
   finished.**
9. **The privacy texts say it before it runs on managed.** The texts are the owner's to approve,
   and the switch is off until they are merged.

## Consequences

- **A third thing Ownpace does with a mailbox.** Until now it copied a mailbox and counted it.
  This reads it for a list the person asked for. The yes, the notice on the screen and the
  privacy texts exist because of that, and the switch keeps the code and the words in step.
- **A new read on the mail sources**, which every wrapper of a source must hand on. A wrapper
  that forgot would make the list silently absent for that kind of source, so each is pinned by a
  test.
- **Three tables in the shared chain**, purged with the organisation, deleted with the migration,
  and cleaned up 90 days after the mail migration finished.
- **A new job on managed**, started by a person and never by a pass, within the provider's
  patience. As accepted it also ran only after the first copy of mail; *an amendment drafted on
  2026-12-26 takes that wait out (Amendment log), and is the owner's to accept.*
- **Limits that are stated, not hidden.** A server that writes no `Authentication-Results`
  confirms nobody, so its mailboxes get a list and no links. Whose mailbox it is rests on what the
  organisation's members say, which any member can change today (workplan 0188 §4, §11 A14). The organisation's domain is worked
  out by a written rule, which can put two organisations in one row under a suffix the rule does
  not know. A sender that gives every mailing its own `List-Id` shows as many rows.
- **What the person does is only what they say they did.** Ownpace sends nothing, so *stopped*
  and *moved* are the person's own marks. The watch of step 2 is what would show a sender that
  wrote again.

## Alternatives considered

- **Sending the unsubscribe request for the person** (RFC 8058's one-click POST, or a mail).
  Declined for the first version: it makes Ownpace reach a host a stranger's mail named, and act
  under the person's name at a third party. Explaining ends most of the work without either.
- **Reading a message's text to find the unsubscribe link at its bottom.** Declined: header lines
  are enough for the senders that follow the standards, and the text of a mailbox is what this
  product promises not to read for anything but copying it.
- **A language model to classify senders.** Declined: every row must be explainable by a line the
  person can look up, and no mail data goes to a model.
- **Storing the links.** Declined: an unsubscribe link can be a key to somebody's account at a
  sender. Read when needed, it is never at rest with us.
- **A list for the whole family, shown to the owner.** Declined: it would show one person what
  another reads and buys.
- **A list hung on the connected account instead of the migration.** Not chosen when this was
  accepted: the 90 days, the person and the purge are all facts of a migration, and the appliance
  has no account rows. The owner asked for it the same day; what was built in answer, behind a
  switch of its own, is in the Amendment log and in workplan 0188 §12.

## Amendment log

- **2026-12-26, drafted and not yet accepted: a reading does not wait for the first copy of the
  mailbox's mail.** As accepted that morning, the scan started only after that copy was in, so
  that it never competed with it for the old provider's patience (Consequences). The owner's
  first reading on the OTA stack met the wait, and the owner asked: *"Why can it not read it
  before a migration?? Maybe one likes to cleanup first?"* The wait was the workplan's own
  caution and no decision of the owner's, and tidying up before or while the mail is copied is
  what the list is for. What the wait guarded is guarded otherwise: a reading asks nine header
  lines a message and no message, in parts, and a provider that refuses ends that part, to be
  gone on with later (workplan 0188 §8.4, §11 A21). No operative rule changes. **This is a
  question the owner asked, not yet the owner's decision: the change is built on a branch, and
  it is accepted when the owner asks for it to be merged.**
- **2026-12-26, the same change, and no amendment: no list is made once its 90 days are over.**
  The rule *kept until deleted, at most 90 days after the mail migration finished* stood, and the
  doors did not hold it: a yes given later made a list that was kept until the next nightly
  clean-up. The yes and the scan now refuse it (workplan 0188 §11 A22).
- **2026-12-26, drafted and not yet accepted: a list can be made from an account that is in no
  migration.** The owner, on first using the list: *"I want to use this new features after a
  mailbox was added as an account. So, even before it was added within a migration."* Built on a
  branch, on managed, behind a second switch that is off by default
  (`OWNPACE_WHO_WRITES_ACCOUNTS`), so that the rules above stay true of everything that is on.
  **Where that switch is set, two of the operative rules read differently for an account's list,
  and they are the owner's to accept before it is set anywhere** (workplan 0188 §12):
  - *whose it is.* An account in no migration is with no person. Its list is the member's whose
    yes it carries, and that yes says the mailbox is their own: the member's word, where a
    migration's list rests on which person the member said they are. No owner's view either way.
  - *how long it is kept.* At most 90 days from the yes, since there is no mail migration to
    count from. Once the account is read by a migration of that member, the list is that
    migration's, with its senders and what was marked, and is kept by that migration's 90 days.

  Everything else holds as written: a yes per mailbox first, to a notice of its own; header lines
  only; no link stored; nothing sent; no name in a log. A list hangs on a migration or on an
  account by a key of its own (ledger 0079), and the appliance, which has no account apart from
  its migrations, is unchanged. Not offered in a test organisation: a marker is a migration's
  (ADR-0053).
