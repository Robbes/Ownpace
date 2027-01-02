# Feature matrix — what migrates, per object type, and what does not (yet)

**Ground truth, not aspiration.** Every row below mirrors the engines and the two shared
coherence matrices (`SOURCE_TYPE_DOMAINS` / `TARGET_TYPE_DOMAINS` in
`packages/shared/src/target-domains.ts`) — the same tables *Start a migration* offers destinations from and
the create API refuses against. When this document and the code disagree, the code is right
and this file has a bug; the per-domain detail links the ADR or workplan that carries each
decision.

**What ✅ means here, and what it does not.** `gmail`, `google-calendar` and `google-contacts`
are ✅ because they have been run against the owner's real Google account routinely. That
evidence does NOT cover a SECOND account — another org's sharing policy, scopes a user
declines, a Workspace admin's restrictions — so each row says so rather than letting ✅ imply
more than one person has ever used it. The Microsoft Graph rows are ⏳.

Legend: ✅ migrates · 🔁 detected & reported, owner decides (never acted on silently) ·
⏳ built, awaiting first contact with reality (owner runbook stage named) ·
⛔ not yet built · 🚫 deliberately not done, with the reason.

---

## Email

| | generic IMAP | Microsoft 365 | Gmail |
|---|---|---|---|
| **Source** | ✅ password (`imap`) | ✅ IMAP+XOAUTH2 with your Entra app (`oauth2`), Graph fallback behind it; ✅ Graph REST (`graph`) | ✅ IMAP+XOAUTH2 with your Google client (`gmail`, workplan 0044) — **run against the owner's real Google account**, not yet against a second one |
| **Target** | ✅ IMAP half of `imap-dav` | — (targets are where you migrate *to*) | 🚫 never a target |

Also a target: **JMAP** (`jmap` — Stalwart / La Suite / mosa.cloud), and **Soverin**
(`soverin`, workplan 0106 T4b) — the account kind's mail face: the IMAP half of `imap-dav`,
driven from the mail server the person STORED on the connection (`mailHost` — demanded by
name when email is ticked, never guessed from the provider's name).

Also a target: **Cirrux** (`cirrux`, workplan 0160) — the same mail face, from the same stored
`mailHost`, which the form pre-fills with the server Cirrux publishes (`imap.cirrux.co:993`,
read from `https://cirrux.co/help/setup` on 2026-11-19); the password is an app password made
per mailbox, since Cirrux refuses the account's own. ✅ run by the owner against a live Cirrux
mailbox, on their word of 2026-12-31; its counts were not taken (0160 T2). Cirrux keeps folders as
labels and shows them as IMAP folders, so a folder this tool creates becomes a label.

Also a target: **Infomaniak** (`infomaniak`, workplan 0161) — the same mail face, from the same
stored `mailHost`, pre-filled with the server Infomaniak publishes (`mail.infomaniak.com:993`,
read from `https://www.infomaniak.com/fr/support/faq/2427/synchroniser-les-e-mails-sur-tous-vos-equipements`
on 2026-11-19), signed in with a login of its own: the full address and the password made for it
on the address's Devices tab, stored as `mailUsername`/`mailPassword` beside the sync login its
DAV faces use, because Infomaniak refuses an application password for mail. ⏳ built, not yet run
against a live Infomaniak account (0161 T2).

Also a source: **Apple** (`apple`, workplan 0115) — the mail face of the iCloud account
kind, over IMAP at `imap.mail.me.com:993`. Where Soverin's mail face is driven from a host
the person **stored**, Apple's is driven from a host Apple **publishes**: `apple` is the
only kind in `PROVIDER_ENDPOINTS` today, so its card carries no server field at all and the
person types an address and a password and nothing else. The credential is an
**app-specific password**, because every Apple Account has two-factor authentication and a
two-factor account's own password is refused by IMAP, CalDAV and CardDAV by design — see
[`apple-setup.md`](apple-setup.md).

What migrates: messages as **verbatim RFC822 bytes**, the folder tree, and the seven marks the
engines map (`$seen`, `$flagged`, `$draft`, `$answered`, `$forwarded`, `$junk`, `$notjunk`; the
Graph source gives the first three, and the others are omitted rather than guessed). Idempotent
on Message-ID: a re-run copies nothing twice, even after a wiped ledger. Several emails with one
Message-ID, as some scanners make them, are told apart by their date, and each arrives (2027-01-01,
0092 T17); those that say no date, or the same one, are taken for one. Each folder is made
at its own place in the tree, whatever either server puts between folders, and sent mail,
drafts and the archive go to the new account's own folder for them (by role on JMAP, by its
RFC 6154 mark on IMAP), whatever each side calls it, with the folders that lie in them
(2026-12-31). A draft is copied once nothing in it has changed for a day, or at once by *Sync now*
(0092 T19). Trash and Junk are
**left behind by default** (`excludeSpecialUse`; set `[]` to take them), while the trash is still
read as deletion evidence. *Review and start* says how much stays behind, and in which folders
(2026-12-23). Gmail: labels arrive as folders; Starred and Important are dropped by attribute, and All
Mail is read last into **Archive** (the destination's own archive folder: by role on JMAP, by
`\Archive` on IMAP), so it adds only label-less archived mail; a multi-label
message is copied once (first folder seen) and is not reported as a move. A name the
server lists as `\Noselect` or `\NonExistent` — Gmail's `[Gmail]`, and the namespace
containers other servers publish — is a **container, not a folder**: it holds no mail and
cannot be opened, so it is neither counted nor scanned nor created on the target.

Detected & reported, never auto-acted: 🔁 a message moved between folders (stable key —
there is no old copy to remove, so `keep` is the only action); 🔁 a message the owner
binned on the source (positive `trashed` evidence; `apply` may remove the target's copy
behind ADR-0024's gates, per item, per decision). Not one that is in a second folder as well,
which is copied once: that copy is the only one of both (2026-12-23).

Not (yet) migrated:
- 🚫 **Server-side rules/filters (sieve), signatures, auto-reply/out-of-office, delegation
  and folder ACLs** — server configuration, not mailbox content; migrating them means
  writing to the target's admin surface, which no engine here touches.
- 🚫 **A shared mailbox as a by-product** — it is an ordinary mapping instead
  (`pattern: shared_s`, `source.mailbox` on the Graph source; §14.1). A **distribution
  list** is refused as a mapping outright: it has no message store, and a "successful,
  empty migration" is the lie that refusal prevents (workplan 0027; manual runbook for the
  definition + members).
- ⛔ **Category/label colours and other keywords**, a mail program's own tags among them — only
  the seven mapped marks travel.

## Calendars

| | generic CalDAV | Microsoft 365 | Google |
|---|---|---|---|
| **Source** | ✅ (`caldav`) — on the managed door since alpha.19 (workplan 0169), labelled **experimental** there until a run through it is recorded | ⏳ Graph (`graph-calendar`), wired in workplan 0054; appliance mapping files; shared mailbox via `source.mailbox` | ✅ CalDAV with OAuth (`google-calendar`, workplan 0045) — **run against the owner's real Google account**, not yet against a second one |
| **Target** | ✅ CalDAV only | — | 🚫 never a target |

Also a target: **Soverin** (`soverin`, workplan 0106 T4a+T4b) — the first provider-named
**account** kind: one connection row, one app-password, carrying email, calendar *and*
contact mappings through the same writers the protocol kinds use (mail via the stored
`mailHost`, see Email). What the account actually answers per face is measured and stored
(the 0106 qualification), never assumed. One card serves both kinds of Soverin mailbox
(workplan 0175): the Test records which answered in `qualification.soverin`, `personal` when
Soverin's own DAV server (`caldav.soverin.net`) names the mailbox and lists its collections,
`unknown` with the server's words otherwise, and the DAV writers go to the root it recorded. A
row tested before 0175 is measured once by its next pass. **Suite** (a licence that moves a
mailbox's calendars and contacts to Soverin's Nextcloud, with its own app-password login) is
not told apart yet: that, and files to Suite, wait for a measured run on a real Suite mailbox
(0175 T0, T4). A personal mailbox's files face is a reasoned no.

Also a target: **Cirrux** (`cirrux`, workplan 0160) — Soverin's account shape for a second
provider: calendars and task lists (Cirrux's per-mailbox Reminders list included) over the one DAV
host Cirrux publishes for its Calendar, Contacts and Reminders, `api.cirrux.co`, with the DAV base
URL left empty because Cirrux publishes no path: the calendar home is found from the host's root.
✅ calendars run against a live Cirrux mailbox on the test environment on 2026-11-19 and 2026-11-20
(0160 T2): calendars made there, 6,211 events written, and a later pass writing none of them
again; ✅ its task lists too, on the owner's word of 2026-12-31. Since 2026-11-20 (ADR-0043) its events
and tasks keep their guests and organiser again, each marked `SCHEDULE-AGENT=CLIENT`, as at Nextcloud,
on Cirrux's word that its server, which mailed the guests of what was written on 2026-11-19, keeps
to the marker now. The owner's test on the test environment, on 2026-11-20, saw no mail at a first
write, a change or a guest taken off; a removal was not reached, because Google's calendars
reported no deletions then (0160 §4, steps 10 and 11). They do since workplan 0164 T2, and the owner has
removed one since: the guests got no mail (2026-12-31). It is tested further.

Also a target: **Infomaniak** (`infomaniak`, workplan 0161) — Soverin's account shape again:
calendars and task lists over `sync.infomaniak.com`, the one server Infomaniak names for them,
signed in with the account's sync login (a short username such as `AB12345` and an application
password, or the account's password without two-step validation), with the DAV base URL left
empty: the server answers `/.well-known/caldav` with a redirect to its own root, where the homes
are discovered. Since 2026-11-20 (ADR-0043) its events and tasks keep their guests and organiser,
each marked `SCHEDULE-AGENT=CLIENT`, as at Nextcloud; what its SabreDAV does with the marker is not
yet observed. ⏳ built, not yet run against a live Infomaniak account (0161 T2).

Also a target: **Nextcloud** (`nextcloud`) — the second **account** kind, and the
one a person is most likely to be running themselves: one connection row carrying calendars,
address books, files *and* task lists through the same DAV writers the protocol kinds use,
instead of a `caldav`, a `carddav` and a `webdav` connection each retyping the same URL,
username and password. **No email face**: Nextcloud
Mail is an IMAP *client*, not a server, so a Nextcloud carries no mailbox to write into.
The file face resolves its own root, since Nextcloud serves files at
`…/remote.php/dav/files/{username}/` while calendars and address books sit under
`…/remote.php/dav/`.

Also a source: **Google** (`google`, workplan 0106 T3b) — the same account shape on the
grant side. One connection row, one OAuth grant, several faces: **calendars, contacts and
tasks today** (tasks over Google's Tasks API, workplan 0126). Mail and files are absent
for a reason that is Google's rather than ours — it prices `calendar` and `carddav` as
*sensitive* scopes (brand verification, free), and `tasks.readonly` too
(`google-oauth-verification.md`), and Gmail's `https://mail.google.com/` and `drive.readonly` as
*restricted*, needing an annual third-party security assessment. Asking for all five in one
consent would push the managed client into that tier for every customer, including one who
only wanted their contacts. So
`gmail`, `google-calendar`, `google-contacts` and `google-drive` **stay and cohabit**: a
person migrating a mailbox uses `gmail` today, and when the assessment is bought those
faces join `google` rather than the kinds being replaced. The constraint binds the managed
client alone — an appliance registers its own OAuth client and does its own verification
(ADR-0041). A managed deployment whose own Google application carries the restricted scopes may
declare `GOOGLE_ACCOUNT_SCOPE_CLASS=restricted`, and the `google` kind then also offers mail and
files (`GOOGLE_RESTRICTED_ACCOUNT_DOMAINS`; `docs/managed-bring-up.md` §8e). Which faces any account kind serves lives in one table
(`PROVIDER_ACCOUNT_DOMAINS`), so a provider gaining one is a row edit rather than a branch.

Also a source: **Apple** (`apple`, workplan 0115) — the fourth account kind, and the one
with **no button at all**. Google and Microsoft carry a consent screen; Apple publishes no
OAuth scope for Mail, Calendar, Contacts, Reminders or iCloud Drive to anybody outside
Apple, so there is nothing for a button to do and the connection is an address and an
app-specific password. It carries **four faces — mail, calendars, contacts and reminders**
— and refuses the fifth with a reason rather than a `?` (see Files). Of the reminders only a
list that was never upgraded can be read: since iOS 13 and macOS Catalina, an upgraded list is
read by Apple's own apps only. Calendars and contacts
sit on **two different hosts** (`caldav.icloud.com`, `contacts.icloud.com`), and iCloud
partitions accounts across hundreds of hosts, answering the home set with an absolute URL
naming yours — which is why every DAV href is normalised host-preservingly (0115 T1).

Also a source: **Microsoft 365** (`microsoft`, workplan 0114) — the third account kind, and
the asymmetry with `google` runs the **other way**. It carries **mail, calendars, contacts and
OneDrive**, because Microsoft's delegated read
scopes over the signed-in user's own data (`Mail.Read`, `Calendars.Read`, `Contacts.Read`,
`Files.Read`) carry no equivalent of Google's restricted tier and its annual third-party
security assessment — and a **fifth face, Microsoft To Do**, which Graph serves at
`/me/todo/lists` under `Tasks.Read` and `graph-todo-source` reads, building the `VTODO` the
task domain expects (title, notes, status, importance, due and start dates, completion,
categories, checklist, recurrence). `oauth2` and `graph` **stay and
cohabit** — they mean "the customer's own Entra app registration", which may carry
application permissions this delegated grant never will, and which is what an administrator
migrating other people's mailboxes needs.

What migrates: events as **iCal objects**, with recurring series and their exceptions
preserved over CalDAV; incremental sync via RFC 6578 sync-tokens (ctag fallback); the
shadow-sync **update path** rewrites an event the source changed — unless the target's copy
was edited there, which is detected and left alone (`conflicted`, hard rule 2). Deletions
arrive as **`reported` evidence** (the DAV sync answer names the removed object), the
strongest class, and `apply` may follow them through per owner decision.
**From Microsoft 365** the update path reads Graph's `changeKey`. A copy made before
2026-09-23, when the listing carried no version, records its version on the next pass, and
the next real edit is the one that is copied.
**A calendar somebody else shares** with the account is left to its owner's migration and
listed before *Start*, with *Copy anyway* (`calendars.copyNotOwned`, workplan 0171 T6), for a
migration made since 2026-12-24 and a source that says whose a calendar is: a CalDAV server,
Microsoft, and Google where its Calendar API is on in the Google Cloud project.

Not (yet) migrated:
- 🚫 **JMAP as a calendar target** — parked (workplan 0031 T1): recurring
  events cannot round-trip over JMAP yet, and a target that flattens a series into single
  events is data loss wearing a green checkmark. CalDAV is the calendar target until that
  changes upstream.
- 🚫 **Live invitation state** — events are copied as data; nobody is re-invited, no
  organiser is re-pinged. That is the correct behaviour for a migration and it is stated
  here so nobody expects otherwise.
- ⛔ **Calendar colours and notification defaults** — the engines carry events;
  per-calendar server settings stay where they are.
- 🔁 **Who a calendar is shared with** — no pass carries it: it is a row per person on the Sharing
  checklist (below), which a person applies after the switch at a Nextcloud, and shares by hand
  anywhere else (workplan 0171 T7).

**Tasks are their own domain now** (workplan 0113), not a calendar footnote: ✅ `VTODO`
objects over CalDAV, with their own natural key and their own ledger rows, because filing a
reminder as an event produces something that looks migrated and is wrong. The target must
advertise `VTODO` in its `supported-calendar-component-set` to receive them, and the domain
step says so before a run rather than halfway through one. **Apple's Reminders** are the
first provider-named source of them (`apple`, 0115) — `VTODO`s on the same CalDAV host as
the calendars, reached by the same credential. **Microsoft To Do** is the second (0114 T9):
Graph serves it under `Tasks.Read`, and because a To Do list is not a CalDAV collection the
`graph-todo-source` connector builds the `VTODO` itself — a full listing per pass, Graph's own
status and importance kept beside the lossy RFC 5545 mapping, the checklist as lines in the
description, the recurrence as an `RRULE`. **Google Tasks** is the third (workplan 0126), and
for the same reason: Google's CalDAV carries no `VTODO`, so `google-tasks-source` reads the
Tasks API and builds the `VTODO` itself. It carries every list, including the tasks completed
in Google's own apps and the ones assigned from Docs or Chat, with subtasks under their parent.
Due dates arrive as dates, because Google keeps no time of day. Repeats are not carried,
because the API has none. A task deleted in Google goes to the Deletions queue.

## Contacts

| | generic CardDAV | Microsoft 365 | Google |
|---|---|---|---|
| **Source** | ✅ (`carddav`) — on the managed door since alpha.19 (workplan 0169), labelled **experimental** there until a run through it is recorded | ⏳ Graph (`graph-contacts`), wired in workplan 0054, as calendars; appliance mapping files; shared via `source.mailbox`. **Photos**: Graph lists a contact without its photo, so the photo is read per card when the card is written. A card copied before 2026-09-23 has none until the contact changes in Outlook (after one pass on the new version, which records each card's version and rewrites nothing), and older cards are not re-copied; a new contact brings its photo at once | ✅ CardDAV with OAuth (`google-contacts`, workplan 0045) — **run against the owner's real Google account**, not yet against a second one |
| **Target** | ✅ CardDAV | — | 🚫 never a target |

Also a target: **JMAP** (workplan 0031 T2), **Soverin** (`soverin`), **Nextcloud**
(`nextcloud`), **Cirrux** (`cirrux`, ✅ workplan 0160) and **Infomaniak** (`infomaniak`, ⏳
workplan 0161) — the account kinds' contact face, riding the same CardDAV writer (see Calendars).
Over JMAP, a contact copied before alpha.44 has a version that cannot tell whether somebody edited it
on the new side: its next change from the old side still goes through, and until then deleting it is
left to you.
Cirrux's ran against a live mailbox on the test environment on 2026-11-19 (0160 T2): 1,244
contacts arrived in the mailbox's own address book, and the next pass skipped every one.

Also a source: **Apple** (`apple`, workplan 0115) — the contact face of the iCloud account,
at `contacts.icloud.com`. Worth stating separately because it is a **different host** to the
calendars on the same credential: one `host` for both would send CardDAV to the calendar
service, so each face is measured at its own endpoint (0115 T6) rather than at a shared
root the way Soverin's are.

What migrates: contacts as **vCards** (photos ride inside), with the same
update/conflict/adoption behaviour as calendars, incremental sync, and `reported` deletion
evidence with the owner-decided `apply`. From Microsoft 365 too since 2026-12-23: a contact
deleted there is named by the change feed and goes to the Deletions queue, where before it arrived
as a card named *Unknown*. From Microsoft 365, a copy made before 2026-09-23 picks up the update
path as under Calendars. Microsoft gives fields rather than a card, and the card is made of the
name, phone numbers, email and postal addresses, company, department, job title, birthday, notes,
categories and photo; no other field comes across.

Not (yet) migrated:
- 🚫 **Distribution lists / contact groups as mappings** — same refusal and reason as
  mail's (workplan 0027); the group **definitions** are discovered and listed (managed
  group discovery) so the manual step is a checklist, not archaeology.
- ⛔ **Address-book sharing/ACLs** — server configuration.

## Files

| | generic WebDAV (Nextcloud, …) | Google Drive | Microsoft 365 | Dropbox | Box |
|---|---|---|---|---|---|
| **Source** | ✅ (`webdav`), incl. trash-bin read for deletion evidence — on the managed door since alpha.19 (workplan 0169), labelled **experimental** there until a run through it is recorded; a Nextcloud is left through these three cards, with no Nextcloud source card | ✅ (`google-drive`, workplan 0042), My Drive, a **shared drive** or a **folder shared with the account** by id — browsable (workplans 0049/0051); bin read for evidence; **orphan check** (`scripts/list-drive-orphans.ts`, workplan 0058) reports owned files under no folder at all — Drive's `is:unorganized`, which no walk from a root can reach | ⏳ OneDrive only (`graph-drive`, workplan 0054): the signed-in account's own drive (`{scope}/drive/root/delta`), no site or drive id — SharePoint and Teams libraries and *Shared with me* are **not read**, and the scope manifest says so (2026-11-24); appliance mapping files; deletions arrive as **`reported`-class evidence** from the delta stream's `deleted` facets (pinned by test); another user's drive via `mailbox` needs `Files.Read.All` (see the setup doc's consent note) | ✅ (`dropbox`, workplan 0055), recorded on a real account under *Live proofs*: the whole Dropbox or a `rootPath` — **browsable** via `sharing/list_folders` (*Start a migration*'s **Show shared folders** + appliance script; mounted shares carry the path, optional `sharing.read` scope); the owner's own read-only app; `content_hash` change detection; **tombstone read** (`include_deleted`) gives `trashed`-class deletion evidence, absence-counting covers the rest; a **Paper doc**, or any file Dropbox marks as not downloadable, is refused by name and parked on first sight, not exported (workplan 0150) | ⏳ (`box`, workplan 0056): All Files or a `rootFolderId`; the owner's own read-only platform app via the **Client Credentials Grant** — no refresh token, because Box rotates refresh tokens on every use and stored credentials are never written back (ADR-0052 makes one exception, for Cirrux Drive, which has no other grant; Box keeps this one); the numeric subject user id rides the mapping (one subject per mapping); `sha1` change detection; **bin read** (`/folders/trash/items`, original paths recovered from the `path_collection` ancestor chain the listing already carries) gives `trashed`-class deletion evidence, so a Box deletion can be APPLIED, not only reported; **web links** are pointers, not files — not enumerated |
| **Target** | ✅ WebDAV | 🚫 never a target | 🚫 never a target | 🚫 never a target | 🚫 never a target |

Also a target, ✅ run against a live Cirrux client on the test environment on 2026-11-24 (0160 T2b): **Cirrux Drive** (`cirrux`,
workplan 0160 T5; ADR-0052). Cirrux Drive speaks no WebDAV; it is reached through Cirrux's own
HTTP API (`https://cirrux.co/help/api/drive`) with a person's OAuth sign-in, from one public
client per deployment that Cirrux registers by hand (`CIRRUX_OAUTH_CLIENT_ID`, PKCE `S256`, no
secret). So the file face is a GRANT stored on the `cirrux` account beside its app password,
added by **Connect Cirrux Drive** on the Accounts page, and the face exists only once the grant
is stored: until then its Test answers a measured no (*not connected*, or *no Cirrux client on
this deployment*, with no button), and *Where does it go?* offers a saved Cirrux account for
files only once its record measured the Drive. The refresh token rotates on every refresh and is
written back under the row's lock, one refresh at a time (ADR-0052). Files up to 100 MB go as a
simple upload, and up to 2 GiB through the chunked upload, each part encrypted here in Cirrux's
`CXDRV2` format and streamed, never held whole; a changed file is replaced under `base_ctag`
through the same parts, and a copy edited in Cirrux since is left alone; folders are found by
name, case-insensitively, and a name whose capitals alone change is still that file (0058 T19);
`content_modified_at` is kept; an approved deletion moves the copy to
Cirrux's trash, never a permanent delete; storage is checked before the first upload, and `429`
is waited out. A file over 2 GiB is refused before it is read, with the reason; Cirrux itself
stores no file over 2 GB (its Drive page). The owner's live run, 0160 T2b, from a Dropbox folder
of four files (~2.4 GB): 2 copied (10 bytes simply, 160.5 MB through the chunked upload, which
plays in full from Cirrux), 2 refused with their reasons (a name Cirrux holds in other capitals,
left untouched; 2.2 GB, over the limit); a replace of the small file; an approved removal, to
Cirrux's trash; the next passes, one nineteen minutes on with a refresh, creating nothing; the
counts compared on Cirrux's own screen; a disconnect refusing the files, and a reconnect. Not
observed: a conflict at Cirrux (`409 version_conflict`), which its web app cannot provoke.

**Not a files target yet, and a measured "later" with its reason: kDrive** (`infomaniak`,
workplan 0161). kDrive has WebDAV, at an address of its own for each drive,
`https://<kDrive ID>.connect.kdrive.infomaniak.com`, which Infomaniak does not offer on kSuite
Free, kSuite Standard, my kSuite or my kSuite+
(`https://www.infomaniak.com/fr/support/faq/2409/se-connecter-a-kdrive-par-webdav`, updated
12/11/2026). The `infomaniak` account therefore carries no file face, its Test says why, and
*Where does it go?* does not offer it for files. ⛔ 0161 T3: a field for the drive's address, and
a measurement of it, before the face is claimed.

Also a target: **JMAP files** (workplan 0031 T3). A file larger than 8 MB arrives as a stream, and
is uploaded as one. A file larger than the server takes in one upload (its session's
`maxSizeUpload`) is refused before a byte is read, with a sentence that names the file, its
size and the server's limit, and waits for a person.

**The largest file, on managed: 10 GB** (`LARGEST_FILE_MB`). A pass may run an
hour and a file is copied in one go, so a listed file larger than that is refused before a byte is
read, and parked for a person with a sentence that names the file and its size and says to copy it
by hand. The Failures page files it as *too large*. *Review and start* says the limit before a
migration starts, with how many migrations an organisation may have (`GET /api/limits`). A file
under that limit can still be too slow for a pass, over a slow connection: once three passes ended
while it was being copied, each of which began it in its first quarter of an hour, it is not started
again and is parked the same way. *Try again* gives it three more. The appliance has no such limits,
and no runner that ends a pass.

**Not a source, and it is a measured no rather than a `?`: iCloud Drive** (`apple`,
workplan 0115). Apple publishes **no API for iCloud Drive — to anyone**, not just to us:
there is no endpoint, no scope and no documented protocol a third party could implement.
Every other file store in this table is read over a published API; this one cannot be. So
the Apple card answers the file face with **no, and a sentence** — the distinction being
that a `?` means *we could not find out* and a **no** means *we found out*. The only route
to those files is the customer's own Data & Privacy export at `privacy.apple.com`, which
Apple hands to the person and not to us. Reading such an archive is the export archive's job
(below, where its Apple reader is not built yet), and an archive with a date on it is a
different shape of thing to a live account.

**A file source that is not an account: the EXPORT ARCHIVE** (`archive`, workplan 0116 T1).
Every column in the table above is a live service reached with a credential. This one is a
**file the person already downloaded** — a Google Takeout archive or an Apple Data & Privacy
download — and its credential is a *location*, not an account. It exists because it is the
only route to two bodies of data no API here can reach: **Google Photos** (Google closed the
Library API to general access on 31 March 2025) and **iCloud Drive** (never open at all).
Which export a connection holds is a value on the row (`google-takeout` / `apple-privacy`),
not a connection kind of its own, so a third export is a new reader and nothing else.

It **connects, tests and measures** — how many distinct items, how many bytes, how many
folders, and the date range the export covers, which is what somebody wants before committing
to a multi-gigabyte import — and it **migrates**: albums become folders under the target
root, a photo in several albums is written under each, a photo in none lands under its year, edited versions and motion clips are distinct files beside their
originals, and one manifest at the root carries everything the export knew about every item.
Idempotency is the file domain's own ledger rule applied to the archive: a second import
writes nothing, a later export in the series writes only what is new. Two properties hold
from the start and are the reason the shape is worth being careful about: an archive that
cannot be opened reads as **unknown with the reason** and never as an empty archive, and an
archive is a **snapshot with a date** — so an archive import **only ever adds**. The source
declares itself a snapshot (`FileSource.snapshot`) and the sync loop's absence-counting is off
for it, so nothing is inferred, reported or even suspected from an item's absence between two
exports. The Google reader is built; the Apple reader is deliberately absent rather than
stubbed, because a stub answering "0 items" is indistinguishable from an export that really was
empty. It waits for a second Apple export: the one opened so far could not show how a
multi-part download splits, what an iWork package arrives as, or which timezone its dates are
in. The import is gated end to end in the self-host E2E: a fixture Takeout imported into the
real Nextcloud, placement and the manifest read back, a second pass writing nothing. On the
managed edition an archive has to arrive through a cloud this product reads or an upload — its
run containers share no disk with the API. Not yet: taken-time and GPS written into the copy's
EXIF, and reading a zip without extracting it.

What migrates: file **bytes, verbatim**, hashed (`contentHash`) so unchanged files are never
re-sent and changed ones are updated (with the same edited-on-target conflict protection);
each file's own date (Nextcloud and Cirrux Drive; not over JMAP yet); the folder tree; optional
`targetFolderPrefix` to merge several sources into one account (merge is the default) or keep a
subfolder per source.

The file domain is where **relocations** live, because its natural key is the path: a moved
or renamed file is 🔁 detected by the number that Dropbox, OneDrive, Google Drive and Box give
each file (0058 T25, 2027-01-01), elsewhere by content-hash correlation, and may be **applied** —
the old copy removed only after the target itself confirms the new one under the new key
(ADR-0030 and its amendments) — and, per mapping opt-in, applied **unattended** behind four
extra gates (ADR-0031: unique pairing, survived-a-pass, breaker-decides-for-the-pass,
per-pass cap, `system:auto-apply` audit rows, digest narration). A renamed or moved **Google
document** exported as Office or OpenDocument has other bytes in every export, and a file can
have changed since it moved, so there the **number** is the evidence (ADR-0030): the old copy is
removed only when the new one is the same file, written by this migration and confirmed on the
target, and only by a person, never unattended. Deletions: a file in the
source's **bin** is positive evidence, reported at once; an emptied bin falls back to
absence-counting (`inferred`, two clean passes, and gate 3 bars applying it).

Every file source enumerates by walking DOWN from its configured root, so anything not
reachable that way is not migrated. What can float differs per provider, and is stated rather
than assumed: **WebDAV** nothing (the server mounts received shares into the tree); **Box**
nothing structural (every item has a parent, collaborated folders appear in "All Files");
**Dropbox** unmounted shared folders (shown in the browse), Business team namespaces, and Paper docs
kept outside the file tree on an account with legacy Paper (⛔, workplan 0150 T7);
**Drive** shared-with-me items (root a separate mapping) and genuinely orphaned owned files
(⏳ reported by the 0058 orphan check, not migrated); **OneDrive** `sharedWithMe` (⛔ not
enumerated; a shortcut to such a folder, and a OneNote notebook, are one refused line each, 0058 T18).

Every bin read distinguishes **two kinds of skip** (workplan 0057): an entry whose original
location is outside the migration's root is not counted — it was never copied, so no target copy
exists to reconcile — while an entry the source could not NAME (a permanently-deleted Drive
ancestor, a Box item with no `path_collection`, a tombstone with no path) is counted and
explained on the pass result. Those deletions are still found by absence-counting, but their
evidence drops to `inferred`, which gate 3 will not apply — so the count is what tells an owner
why an apply button is missing rather than leaving them to guess.

**Names that Drive allows and a path does not** (workplan 0042 T11): of several files of one
name in one folder the oldest keeps the name and the others get a number, folders of one name are
copied as one, a file beside a folder of its name gets a number (T13), and a slash in a folder's name
becomes a dash. Until 2026-12-31 this page called the
first a hard stop. It was not: the files were written over each other, pass after pass.

Not (yet) migrated:
- ⏳ **Google Docs / Sheets / Slides / Drawings** — left behind by default, each named with the
  reason: they have no bytes, only exports. An owner chooses a format **per kind**
  (OpenDocument, Microsoft Office or PDF), and **every format carries every kind**. All twelve
  (policy, type) combinations were measured on a real tenant (workplan 0042 T3), and two
  differ between two exports of an unchanged document: Slides as `.pptx` and Docs as `.odt`.
  They are copied all the same: a document is exported again only when Drive's modified time
  for it moves, and a renamed one is paired by its Drive id (ADR-0030), so no rewrite and no
  deletion report depends on the bytes. Drive **shortcuts** are refused (pointers, not files).
- 🚫 **Sharing permissions / ACLs, version history, comments, stars** — the file's bytes
  and place migrate; its social metadata does not. The Finish screen's **permissions
  handover** document is the deliberate substitute for ACL migration.
- ⛔ **Incremental Drive delta** — every pass lists every folder (the ledger still copies
  nothing twice; the cost is listing time, not correctness). `changes.list` is deliberately
  unused for now (workplan 0042 T1 records why).

## Shared content

"Shared" means a different thing per provider, so its migration state is stated per case
rather than as one row:

- ✅ **A shared drive (Google)** is a first-class root: `rootFolderId` names it by id
  (browsable, workplan 0049), and the connector always sends the two query parameters
  without which the Drive API *pretends a shared drive is empty* — the silent-empty-pass
  failure that guard exists for is documented on the connector itself.
- ⏳ **A shared mailbox or a shared mailbox's calendar (M365)** is an ordinary mapping via
  `source.mailbox` — see the Email and Calendars sections. Built, and not yet copied from a
  real shared mailbox, so the scope manifest shows it under *Partial* (workplan 0141 T10). It
  needs application permissions; the Microsoft 365 account's delegated grant cannot read one.
- ✅ **Received shares over WebDAV (Nextcloud and friends)** need no feature at all: the
  server mounts them into the account's tree, and the connector migrates whatever the tree
  presents. They arrive as ordinary content.
- ✅ **A folder shared with the account (Drive)** migrates by rooting a **separate mapping**
  at the folder's own id (workplan 0051) — the same parent-scoped, all-drives-guarded
  listing every root uses. The browse (**Show shared drives and shared folders** on
  *Start a migration*, `scripts/list-shared-folders.ts`) lists these folders beside the
  shared drives, sharer's address included. "Shared with me" itself is a view, not a
  folder — no walk from My Drive reaches it, which is why the root is the mechanism.
- ✅ **A collaborated folder (Box)** needs no feature: Box places a folder you were
  invited to into the account's own tree ("All Files"), so it migrates as ordinary
  content — the WebDAV posture, not the Drive one. Rooting a mapping at its
  `rootFolderId` scopes to just that folder.
- ✅ **A mounted shared folder (Dropbox)** lives in the account's own tree and migrates as
  ordinary content — its path is a valid `rootPath`. The browse (**Show shared folders** on
  *Start a migration*, `scripts/list-dropbox-shared-folders.ts`; optional `sharing.read`
  scope, which the button asks for where the person ticks it) lists what the account can see; an **unmounted** share is shown path-less — it has
  no place in the tree until the account mounts it in Dropbox itself, which no migration
  tool should do for it.
- ⛔ **Loose shared files (Drive)** — shared with the account but not inside a folder it can
  root at — are still not enumerated by any pass. A **shortcut** the owner added to My
  Drive surfaces as a per-item refusal in the failures queue (a pointer, not a file) —
  loud, never a silent skip.
- 🚫 **The share itself does not survive the copy, on purpose.** A migrated file is the new
  account's own bytes: the link to the original is severed, later edits flow nowhere, and
  two mappings migrating the same shared item produce two independent copies — one per
  account, exactly like every other item. A migration copies data; it does not re-plumb
  collaboration.
- ✅ **Re-creating a share on the target is an owner decision, per grant** (ADR-0032;
  workplan 0052): every inventoried grant is a row on the **Sharing checklist**
  — apply it through the target's own share API (Nextcloud OCS first; the target then
  sends its own invitation, so the invite IS the notification and Ownpace never
  mails third parties), tick it off as done by hand, or skip it deliberately. Applies are
  gated behind cutover, link shares are never auto-recreated, the grantee address is
  confirmed by a person, and every settled row keeps who decided and when. Targets
  without a share API keep their rows as manual steps, said per row. **A shared calendar**
  is applied at a Nextcloud with the calendar's own share over CalDAV, never the share API
  for files (workplan 0171 T7): one person who could read or change it, with that access,
  and called done only when the calendar's own list has them. A share that is there already
  stays as it is. A group, a whole organisation, a public calendar, an unanswered invitation
  and somebody who saw less than the events are a person's step, and so is every calendar on
  any other target.
- 🔁 **The sharing state is inventoried first** (§14.2, workplan 0029): every
  grant in the source's own words (`raw`, verbatim), link-grants flagged apart from
  person-grants (`viaLink` — "anyone with the link can edit" is the one to catch before
  cutover), and rights that *could not be read* named as such — `not_discoverable` is a
  different value from "none found" (hard rule 9). It lands in the Finish screen's
  **permissions handover** document and feeds the Sharing checklist's
  rows — the handover stays the substitute for a full ACL translator, which remains
  deliberately unbuilt. Coverage, honestly, per source: **M365**
  calendar sharing is scanned, of the mailbox's own calendars (application permissions
  required); OneDrive/SharePoint
  sharing sits behind the deliberately-unconsented `Files.Read.All` flag; mailbox
  delegation can never be read through Graph and is always a stated blind spot. **Google
  Drive** outbound shares on files the account owns are scanned with the Drive scope the
  pass already holds (workplan 0029 T5) — shared-drive membership and Contacts sharing are
  stated blind spots. **Google Calendar**, and **a CalDAV server** that keeps a list of who a
  calendar is shared with (Nextcloud, Apple, sabre/dav): each calendar the account owns and
  the migration copies, read when somebody asks (workplan 0171 T7). What a real Google and a
  real Apple account answer is not proven yet. A server that names no such list is said not
  to be read, as is a Microsoft account connected with one person's own sign-in. **Dropbox**
  (workplan 0055 T6): the people and groups in each shared folder the account owns, those a
  single file is shared with, and the links that open for somebody, never with the link's
  address. That needs `sharing.read`, which *Connect with Dropbox* asks for only where the
  person ticks it; without it the checklist says so, with the way to allow it. Not yet read
  from a real Dropbox. Every other source states its blind spots rather than omitting the
  section. **Only what the migration copies is read**, and a migration without an address, as a
  Dropbox's is, is read all the same: only Microsoft is asked by address, and says so there.
  What somebody else shares with the account is copied and not listed, and the checklist says so.

## Everything, by design

These hold across all object types, and are features rather than gaps:

- **The source is never written to** (retracted `bidirectional`/`asymmetric` modes stay
  retracted) and **the target is never overwritten or emptied by the machine**: collisions
  adopt or fail (`onCollision`, no `overwrite` without an ADR), and the ONLY destructive
  operation is `apply` on an individually evidenced deletion or relocation, behind its
  gates, attributed — to a person, or to `system:auto-apply` where a mapping opted in.
- **An item a pass meets and cannot copy stands on *Failures***, by itself, and the Check counts
  it as missing until it is copied or left behind: one the destination refuses, one the source
  will not hand over, and since 2026-12-23 one a source lists and cannot read (a contact or an
  event with no UID, a file without its folder) and a message without a Message-ID whose body
  cannot be fetched. Mail read over Microsoft Graph is the exception: a message with no id is
  counted on the confirm screen as not migrated, and only logged after that.
- **Accounts, passwords and server settings do not migrate.** Mappings copy data between
  accounts that already exist; provisioning is out of scope on purpose.
- **Both editions behave identically** (hard rule 5): every source and target above works
  the same from a mapping file on the appliance and from *Start a migration* on managed, refusing
  the same mistakes in the same words.

## The open gaps, in one place

A person reads these on the public site's page *Known limitations*, in Dutch and English. Each row
has its answer in `site/limitations.mjs`, or the reason why it is not for them; a row without one, or
an answer whose row has gone, fails `scripts/a-limitation-the-tester-can-read.unit.test.ts`.

| Gap | Status | Where it is tracked |
|---|---|---|
| Gmail / Google Calendar / Google Contacts against a SECOND real Google account (another organisation's sharing policy, declined scopes, Workspace admin restrictions) — the owner's own account has run all three routinely (see the note at the top) | ⏳ one account proven | Owner runbook Stages 5–6 |
| Google-native file export (Docs/Sheets/Slides) | ⏳ every format carries every kind; unproven beyond the measured tenant | Stage 1; workplan 0042 T6 |
| JMAP calendar target | 🚫 parked (recurrence round-trip) | workplan 0031 T1 |
| Drive loose shared *files* (shared folders root a mapping; shortcuts are refused loudly) | ⛔ not enumerated | Shared content section above; workplan 0051 |
| Sharing checklist: live Nextcloud OCS proof (digest counts, report section and confirm-once addresses shipped) | ⏳ rides the owner runbook | ADR-0032; workplan 0052 T6 |
| M365 calendar / contacts / OneDrive / To Do against a real tenant — reachable on managed as the Microsoft 365 account's faces, through *Start a migration* (delegated: the signed-in user's own data; another user's store still needs `oauth2`/`graph` with application permissions) | ⏳ wired; a live connection Test, no migration measured | workplans 0054, 0114 |
| A shared mailbox (Pattern S) copied from a real tenant — `source.mailbox` over Graph, with application permissions and an administrator's consent; the Microsoft 365 account's delegated grant reads the signed-in person's own mailbox only | ⏳ built, not yet copied from a real shared mailbox; the scope manifest shows it under *Partial* | workplan 0027 T0; workplan 0141 T10 |
| Dropbox native formats: a Paper doc, or any file Dropbox hands over only as an export | ⏳ a Paper doc is exported as Markdown or HTML once the migration names a format: the appliance's mapping file takes it, and *Start a migration* asks for it on *What moves?* with Markdown suggested, the migration's page changes it, and the confirm screen counts the Paper docs left behind before Start; unset, a Paper doc is refused by name and parked on first sight, and every other such file always is | workplan 0150 T3, T4 |
| Box against a real account | ⏳ built, unproven | workplan 0056 T3(a) |
| Cirrux Drive refusing a replace because its copy changed there (`409 version_conflict` under `base_ctag`) | ⏳ built against a fake; everything else of the Drive ran against a live client on 2026-11-24 (Files, above), and Cirrux's web app cannot provoke this one | workplan 0160 T2b; ADR-0052 |
| Cirrux's calendar server and `SCHEDULE-AGENT=CLIENT` at a removal: whether removing a copy whose guests are marked mails any of them | ⏳ guests are written, marked, as at Nextcloud (ADR-0043, 2026-11-20); the owner's test on 2026-11-20 saw no mail at a first write, a change or a guest taken off, and could not reach a removal, because Google's calendars reported no deletions then; they do since workplan 0164 T2. The owner has removed one since, and the guests got no mail (2026-12-31): *"Guests did not get mail, but need additional testing."* | workplan 0160 §4, steps 10 and 11 |
| Infomaniak against a real account: the sync login and the mailbox's login each reaching its faces, one small pass, and whether its SabreDAV mails the guests of an event written into it | ⏳ built, unproven; guests are written, marked `SCHEDULE-AGENT=CLIENT`, as at Nextcloud (ADR-0043, 2026-11-20), and that pass watches whether any is emailed | workplan 0161 T2 |
| Whole-tenant Google migration (domain-wide delegation, opt-in) | ⏳ built, awaiting first contact with a real Workspace | ADR-0033; workplan 0053 |
| Drive incremental delta (`changes.list`) | ⛔ deliberate cost/correctness trade | workplan 0042 T1 |
| Per-domain throttle limiters (today: one merged limiter per mapping) | ⛔ future work | `DomainConfig.throttleConfig` |
| Apple (iCloud) against a real Apple Account — the app-specific password's dashed form, the username's local-part-vs-address question, and the first live face counts | ⏳ built, unproven | `apple-supervised-run.md`; workplan 0115 |
| iCloud Drive as a live source | 🚫 impossible — Apple publishes no API to anyone | Files section above; the archive route is workplan 0116 |
| Microsoft To Do as a task source | ⏳ `graph-todo-source`: the account kind's fifth face, `Tasks.Read` asked only when ticked; unmeasured against a live tenant (needs a consent nobody in CI can press) | workplan 0114 T9 |
| Sieve rules, signatures, OOF, ACLs, invitation state, version history | 🚫 out of scope, stated per domain above | this document |

## Live proofs

What a source has done against a real account, written down. Both doors tag a source card or a
provider's tile, a face on *What moves?* and Google's whole-domain option *Experimental* from
one table, `SOURCE_PROOFS` in `packages/shared/src/front-door.ts`. A verdict there says proven
only by naming a row below. A change to one goes into the
same pull request as the change to the other, and a face whose connector is rebuilt goes back to
experimental in the pull request that rebuilds it. The Email table's ✅ for `oauth2` and `graph`
says the reader is built; no run behind it is recorded, so both cards carry the tag until one
is. A shared mailbox (Pattern S) has a verdict of its own,
`SOURCE_PROOFS.sharedMailbox`, and no tag: the scope manifest shows *Shared mailboxes* under
*Partial* until a row here with the kind `shared-mailbox` and the face `email` records one
copied.

**What counts as a live proof.** All seven:

1. **The product's own path:** *Start a migration* on `ownpace-live`, or on the OTA stack
   where a sitting needs it, or the appliance with a mapping file, through the product's own
   connector for that kind and face. A harness with a client of its own does not count.
2. **A real account at the provider,** with data a person made. A fixture does not count. A server
   we run counts only as *a server we run*, and the row says so.
3. **A completed pass:** it ended `completed`, not paused, failed or stopped.
4. **Counts for the face:** what the preflight found, what was copied, and what was skipped or
   refused, with the reason in the workplan.
5. **A verification:** Verify says PASS for that face. Where Verify does not cover it, the owner
   compares the counts with the provider's own screen and writes down both numbers.
6. **A second pass that creates nothing.**
7. **Silence:** for calendars and tasks with attendees, the catcher or catch-all stayed silent.

A connection Test, a preflight on its own, a gate that stood down and a harness that imports none
of the product's connectors do not count. A row holds no address, no name and no tenant id:
counts and classes only. The source's workplan Status carries a dated paragraph with the same
numbers, and anything the run found.

### Recorded proofs

| Date | Kind | Face | Edition and stack | Tag or commit | Account | Target | Found | Copied | Skipped | Second pass created | Verification | Detail in |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2026-11-24 | `dropbox` | file | managed, the OTA stack | `main`, after `v0.2.0-alpha.19` | the owner's own | `cirrux` | 4 | 2 | 2 | 0 | the owner compared the counts on Cirrux Drive's own screen | 0160 (T2b, Status of 2026-11-24), 0055 (T3 (a)) |

*Account* is one of: *the owner's own*, *a second account*, *a tester's, supervised*
(with their agreement), or *a server we run*.

### Proven before this record

These ran against a real account, or for `imap` against a server we run, before this record
existed. The repository says what ran and where, and does not hold the counts a recorded proof
needs, so *Counts* says "not recorded" where they were not. The table only shrinks: a face leaves it
when a recorded proof replaces its row, and a new proof goes in the first table above, or in the one
below on the owner's own words (`scripts/a-proof-that-was-written-down.unit.test.ts`).

| Kind | Face | Account | What ran | Counts | Where it is written |
|---|---|---|---|---|---|
| `imap` | email | a server we run | The appliance nightly (`e2e.yml`) seeds the Stalwart it runs and migrates it over IMAPS; a restart and a second pass add nothing | 25 copied; 25 after the restart and the second pass (2026-07-27) | `docs/workplans/0010-selfhost-edition.md` (T5), `scripts/connector-coverage.unit.test.ts` |
| `gmail` | email | the owner's own | The owner's own Google account, routinely, for weeks before 2026-09-22 | not recorded | `docs/feature-matrix.md` (the note at the top, and the Email table), `docs/workplans/0141-proof-before-strangers.md` (§1) |
| `google-calendar` | calendar | the owner's own | The same account, the same weeks | not recorded | `docs/feature-matrix.md` (the note at the top, and the Calendars table), `docs/workplans/0141-proof-before-strangers.md` (§1) |
| `google-contacts` | contact | the owner's own | The same account, the same weeks | not recorded | `docs/feature-matrix.md` (the note at the top, and the Contacts table), `docs/workplans/0141-proof-before-strangers.md` (§1) |
| `google-drive` | file | the owner's own | The Drive connector on the owner's live migration, which reaches it through the `google` account's file face | not recorded | `docs/workplans/0042-google-drive-source.md` (T8, what the first live run left open), `docs/workplans/0141-proof-before-strangers.md` (§1) |
| `google` | calendar | the owner's own | The owner's live Google to Nextcloud migration, on the `google` account kind. On 2026-09-22 an update reached the copy and the catcher stayed silent | not recorded | `docs/workplans/0103-the-mail-a-migration-must-not-send.md` (Status, 2026-09-22), `docs/workplans/0141-proof-before-strangers.md` (§1) |
| `google` | contact | the owner's own | The same migration, as 0141 §1 reads it | not recorded | `docs/workplans/0141-proof-before-strangers.md` (§1) |
| `google` | file | the owner's own | The same migration's Drive files. The Sharing page's defect of 2026-09-17 was found on it | not recorded | `apps/api/src/routes/permissions.ts`, `docs/workplans/0042-google-drive-source.md` (T8, T10) |

### On the owner's word

The owner uses Ownpace for accounts of their own, and says of these that they have tested them in
full. Nobody took the counts a recorded proof needs, so a row gives the day and the words instead. A
face leaves this table when a recorded proof replaces its row, and enters it only on the owner's own
words, with its name added to the list in `scripts/a-proof-that-was-written-down.unit.test.ts`.

| Date | Kind | Face | Account | The owner's words | Where it is written |
|---|---|---|---|---|---|
| 2026-12-31 | `google` | email | the owner's own | *"Cirrux is al wel helemaal getest. Net als Google."* | `docs/workplans/0141-proof-before-strangers.md` (Status, T5) |
| 2026-12-31 | `google` | task | the owner's own | *"Cirrux is al wel helemaal getest. Net als Google."* | `docs/workplans/0126-a-task-list-google-kept-apart.md` (Status, T8) |
