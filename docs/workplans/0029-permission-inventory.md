# Workplan 0029 — the permission inventory & guidance report

> **In one line:** Read-only permission inventory and handover report: calendar sharing (Graph, Google and CalDAV), OneDrive sharing over Graph, Google Drive shares, `mapGrant` to a target equivalent or manual, `renderPermissionReport` Markdown on the Finish checklist; mailbox delegation named as unreadable.

## Status — 2026-12-24 (update this block at the end of every session)

**2026-12-24:** who a calendar is shared with is read at Google and at a CalDAV server that keeps a
list of it too, for the calendars that the account owns and the migration copies (workplan 0171 T7).
And a calendar's right is `clean` only for one person who saw its events, where the calendars go to a
Nextcloud: there a press shares it again. T5's *Not done* and T2's *Clean* below are as they stood.

**2026-12-18, index pass (0147 T3):** T1's status cell says *the wiring that produces a report is
the next slice*, and its evidence cell says *"**The wiring landed the same day.**"* The second is
the later fact: the report has been reachable from Finish in both editions since 2026-08-04 (T4's
row). T1 stays 🟡 for the reason its cell gives further on, that one of its two scans is switched off
by the owner's decision (`Files.Read.All`: no), and not for want of wiring. The cell is left as
written.

| Task | Status | Evidence |
|---|---|---|
| T1 Discover: delegations + shares, read-only over Graph | 🟡 **The read layer is built 2026-08-04; the wiring that produces a report is the next slice** | **The finding worth leading with: Graph cannot read mailbox delegation.** FullAccess, SendAs and SendOnBehalf are Exchange recipient permissions, and the Graph API this tool speaks does not expose them — the way to enumerate them is Exchange Online PowerShell (`Get-MailboxPermission`, `Get-RecipientPermission`), a different credential, consent model and protocol. `mailboxDelegations()` therefore always returns `not_discoverable`, naming those cmdlets, and it is a tested function rather than an omission — because those are exactly the rights whose silent loss on cutover day this plan exists to prevent, and a report that skipped them would read as *nothing was delegated* (rule 9). **What IS readable**, both read-only and both behind 0027 T0's application-permission mode: calendar sharing (`calendarPermissions`) and OneDrive/SharePoint sharing (a drive item's `permissions`). Sharing LINKS are told apart from people-grants — *anyone with this link can edit* is a different risk from *Anna can edit*, and it is the finding an owner most often does not know about. Every failure path returns `not_discoverable` with the reason, never `[]`: no permission, an error status carrying Graph's own words, a transport failure, a non-JSON body, paging that will not end. The vocabulary lives in `@openmig/shared` (`PermissionGrant`, `PermissionListing`) for the same reason `DirectoryListing` does — the connector that produces findings and the report that consumes them are in different packages. `raw` carries the grant verbatim and is never parsed downstream: it is evidence, not a model. 13 tests. **Owner decision needed before this can run live:** the two Graph scopes it uses — `Calendars.Read` and `Files.Read.All` — are NOT in `docs/o365-application-access.md`'s consented set, and that runbook says adding a permission is *worth a conversation rather than a click*. This is that conversation. **Answered 2026-08-04: `Calendars.Read` yes, `Files.Read.All` no** — see the closing note on this plan. **The wiring landed the same day.** `scanCalendarPermissions` reads every calendar in a mailbox and merges the shares into ONE listing — a mailbox with eight calendars would otherwise produce eight sections of which seven say nothing — and fails the whole listing if any single calendar cannot be read, because *these are your calendar shares, except the ones we could not read* is the half-truth this module exists to avoid. `scanDrivePermissions` is where the awkward trade-off lives: a tenant's drive can hold a hundred thousand items, so it asks only about items carrying Graph's own `shared` facet (an unshared item's permission list holds nothing to act on — the difference between a handful of requests and a hundred thousand), and it CAPS both the folder walk and the permission reads. **A hit cap returns `not_discoverable`, never a short list**, because a partial inventory presented as complete is exactly the report that gets an owner to cut over believing nothing was missed. `resolveUserDriveId` is a separate step rather than a concatenated path, for the same reason `graph-scope.ts` validates rather than concatenates. 10 more tests. **The drive scan now sits behind a consented flag** rather than being deleted or left to fail: `driveSharingAvailability` reads `GRAPH_FILES_READ_CONSENTED`, defaults OFF, and off produces a STATED blind spot naming the scope and the decision. A flag because the choice belongs to whoever runs the product — a deployment that granted the scope gets the section with no code change and no fork. And a flag rather than letting the scan run and 403, because those two produce the same shape and opposite meanings: *Insufficient privileges* reads as a consent to go fix in the portal, and sends an operator on an errand with no end. 9 tests. **Not done:** live proof, which needs the consent runbook run on the test tenant. |
| T5 The Google half: Drive outbound shares | ✅ **Done 2026-08-16** | `GoogleDriveSource.listOwnedShareGrants()`: ONE paged `files.list` over `'me' in owners and trashed=false` with `permissions` riding along in the fields — Drive populates them on owned My-Drive files, so this never becomes the per-file crawl the Graph scan's second phase is, and it needs **no new consent**: the Drive scope a pass already holds reads them. The owner's own permission row is skipped (not a share); `anyone` grants are flagged `viaLink`; `raw` keeps Drive's fields verbatim, file id included. Capped like the Graph scan — a hit cap answers `not_discoverable`, never a short list dressed as the whole one; so does any failed listing (hard rule 9). Scope is exactly *files the account owns*: a shared drive's membership is drive-level and its files are owned by the drive, so nothing here speaks for shared drives, and the docs say so. Both editions wire it into the same report: managed branches on the tenant's source connection KIND (stored credentials via SecretStore), the appliance on a mapping's source type — same factory and env names as a pass. **Corrected 2026-09-17, and the correction is the finding:** for thirteen months each edition asked for the literal `google-drive`, and on the managed side that value has never been storable — `connection.kind` is CHECK-constrained and spells it `google_drive` (migration 0008); `google-drive` is the WIZARD's word. So the managed lookup matched no row for anybody, ever, and the appliance's matched only the legacy type, missing the `google` ACCOUNT kind Connect with Google creates. The owner found it the honest way: a live Google-to-Nextcloud migration full of shares whose Sharing page said nothing was there. Managed now asks `connectionKindsWithFace('file', 'google-drive')`, derived from the face tables, and the appliance asks the shared `carriesGoogleNativeFiles`. A second defect sat behind the first: a Connect-with-Google row stores a refresh token and NEITHER half of the client (ADR-0041, option B), so the credentials went to the builder and it refused for values that are deliberately absent — `resolveGoogleClient` now fills the deployment's pair in, as every other Google door does, and a refusal is a sentence rather than a throw. Three guards, each proved by restoring the defect: `a-kind-the-column-cannot-hold.unit.test.ts` reads the CHECK constraint out of PGlite rather than trusting a list, `a-share-scan-that-never-ran.unit.test.ts` runs the real resolver over a fake pool that filters by the query it is given, and `a-google-mapping-the-share-scan-could-not-see.unit.test.ts` holds the appliance to the shared list. A Google-only deployment's calendar section now states the honest Google sentence instead of a Graph-worded errand about an app registration it never had. 3 unit tests. **Not done:** live proof (rides the owner runbook's Google stages), and Google Calendar/Contacts sharing scans — stated blind spots, not silent ones. |
| T2 Map: each right to its target equivalent (or "manual") | ✅ **Done 2026-08-04** | A **table, not a translator** — §14.2 is explicit that a fragile full ACL translator is the thing not to build, so `mapGrant` has exactly two verdicts and no confidence score: a right maps cleanly or a person decides. Reviewing one file is enough to know what the report will say about any grant. Clean: calendar shares and per-person file shares, read or write, which are the same idea on both sides. Manual: a sharing LINK (not a right held by anybody — recreating one carries that access across without anybody choosing to, so it is a decision, not a translation), FullAccess (the target has no per-person mailbox ACL; app passwords are §14.1's convention and can be withdrawn individually), Send-As (a target platform setting). **Total by construction:** a right the table has never seen falls through to `manual` with *no equivalent is known* rather than being dropped or guessed — an unrecognised right is exactly the one an owner must be told about. **`clean` never means `handled`:** the apply step is deferred, so it names what a right corresponds to on the target, not something that will be created. 8 tests. |
| T3 Guide: the runbook the owner actually reads | ✅ **Done 2026-08-04** | `renderPermissionReport` is pure — listings in, Markdown out, no clock — so what it says is testable without a tenant. **Two structural choices, both about what a reader does with it.** Blind spots come **first, above the findings**: the instinct is to lead with what was found, but a *could not be inventoried* section under two pages of successful findings gets skipped, and it is the dangerous half — mailbox delegation is always in it. And **`clean` never reads as `handled`**: the document says nothing has been applied and nothing will be applied automatically, before the first finding, because §14.2's apply step is deferred and a clean mapping is still a step for a person. The findings table renders the grantee as *anyone with the link* rather than a blank cell for link shares, escapes the source's own words so a pipe cannot break the row, and gathers every manual item into a closing checklist. Three empty states, each refusing the reading that would be convenient: *no rights found* points back at the uninventoried section before anybody concludes nothing is shared; *no manual steps* says that is not the same as nothing to do; and no sections at all still produces a document. 12 tests. **`runPermissionInventory` composes it** behind a deps seam, and enforces one rule on its own: **the mailbox-delegation section is always present** — not a dep, not optional, not conditional on anything a caller passes. FullAccess and SendAs cannot be read through Graph at all, a report is only honest if it says so, and the way that sentence would get lost is the way sections always get lost: a caller that forgot one. A category with no reader, and a scan that throws, both become STATED blind spots rather than vanishing — a category that disappeared would be indistinguishable from one that came back empty. 7 tests. |
| T4 Surface + manifest truth | ✅ **Done 2026-08-04** | The Permissions row said *"inventoried and guided; only the clean, reversible subset is auto-applied"*. Nothing was inventoried and nothing is applied — the write step is deferred by decision and has no code — so the sentence promised that permissions largely take care of themselves. Corrected ahead of the rest of T4 because it was false in shipped text, not merely incomplete: it now says NOT yet inventoried, that nothing is ever auto-applied, that the reading and the report exist but are not reachable from a screen, and that mailbox delegation is not readable through Graph at all and must be captured with Exchange Online PowerShell before cutover. **Then, the same day, it became reachable and the row was corrected again**: `GET /api/permissions/report?mailbox=…` and the appliance's `/permissions/report`, both `text/markdown`, both derived on every read — a permission granted this morning belongs in the report this afternoon, and a stored snapshot goes stale exactly when it matters. Per MAILBOX rather than per tenant: a whole tenant's rights merged into one document would be unreadable at the moment it is needed. The row now says INVENTORIED and GUIDED, nothing auto-applied, and names the Graph blind spot. **And the surface landed the same day.** The handover sits on the **Finish** checklist, which is when it matters — and deliberately as a PANEL rather than a numbered step: the numbered steps are things the tool can check or make you attest to, while this is a document you take away and work through on systems it never touches, so numbering it would put it in a list somebody could reasonably expect to be ticked off. It sits **above** the steps because of when it has to happen — rights carried across after delivery moves were missing for however long that took, and the assistant who cannot open the shared mailbox on Monday morning is the failure this prevents. **The blind spot is named on screen, not only inside the document**, so somebody who never opens the file still learns that FullAccess and Send-As cannot be read at all. The report is asked for **by mappingId**, with both editions resolving the address server-side (managed from `mailbox.primary_address`, the appliance through `resolveCoverage`) — a screen knows which migration the operator is looking at, not which mailbox is behind it, and asking somebody to retype their own address is a way to get it wrong; a mapping whose address was never recorded answers 409 saying which fact is missing rather than a bare 400. A refusal renders the server's words verbatim, because *this migration does not record which mailbox it reads* is actionable and *the request failed* is not. **SAD §14.2 carries the dated note.** 5 component tests. **Corrected again 2026-08-04, after the scope decision:** the panel's body promised *who had access to which shared files*, which most installations will not have read — `Files.Read.All` is not consented by default. It now says the list names what it could not read, and the on-screen blind spot covers BOTH mailbox delegation (never readable) and drive sharing (readable only where that permission was granted), pointing at the document for which of the two this run actually managed. 6 component tests. **The one thing left is not code:** running the consent runbook on the test tenant. |

## Why this exists

Owner decision 2026-08-02 (0026 T3 row 4): **keep, scoped — "perhaps the
writes later."** SAD §14.2 promises a four-step permission module and the
scope manifest tells owners "inventoried and guided; only the clean,
reversible subset is auto-applied" — with zero code behind any step. This
plan builds the first three steps as a **read-only report**; the fourth
step, **apply where safe** (Nextcloud OCS shares, group folders, DAV ACLs),
is **deferred, not retracted** — its revisit trigger is the report proving
useful in a real migration, and T4 makes the manifest say exactly that
until then.

Why it earns its keep: a cutover that nobody inventoried is how SendAs on
the shared address, the assistant's FullAccess and the family calendar
share all break silently on day one. The discover step rides on
infrastructure workplan 0027 already needs (application permissions +
Application Access Policy — 0027 T0 is the shared prerequisite; its
discovery already reads shared-mailbox membership).

## Tasks

- **T1 — discover.** Read-only Graph reads, least-privilege, behind 0027
  T0's auth mode: FullAccess/SendAs/SendOnBehalf delegations,
  shared-mailbox members (from 0027's `group_def` where already
  discovered), shared-calendar permissions, OneDrive/SharePoint sharing
  links and folder ACLs. Stored per mapping/tenant as inventory rows with
  the raw grant verbatim. IMAP-only sources: the inventory says
  "not discoverable over IMAP" (rule 9), never an empty report.
- **T2 — map.** A static, reviewable mapping table from each source right
  to its target equivalent where one cleanly exists (shared calendar →
  Nextcloud calendar share; folder share → group folder; SendAs → the
  target's alias/app-password convention per §14.1) and an explicit
  **manual** verdict where none does. No fuzzy translation — a right maps
  cleanly or it is named manual (the SAD's own "no fragile full ACL
  translator").
- **T3 — guide.** The §14.2 runbook, generated from T1+T2: readable
  Markdown per mapping — what exists on the source, what lands where, the
  step-by-step for every manual item, simplification advice where the
  inventory shows accumulated cruft. Rendered where reports live; EN frame
  via the dictionary if surfaced in the UI, grant names verbatim.
- **T4 — surface + truth.** The report reachable from the mapping hub and
  the Finish checklist (the cutover is when it matters); the manifest's
  Permissions row reworded to what is true after this plan: *inventoried
  and guided; nothing is auto-applied yet* — the "clean, reversible
  subset" wording returns only if the write half is built. SAD §14.2 gets
  the dated note recording the split.
  **2026-12-29:** the panel said to carry the rights across *before* delivery
  moves. It says now to get the list before the switch and to share again
  right after it, as ADR-0032 has it. The owner that day: *"Right after the
  switch, as the rule says"* (workplan 0189 T1, F22). It still stands above
  the steps, because the list is read from the old account.

## The scope decision (owner, 2026-08-04)

Asked as one question and answered as two, because the two scopes are not
alike.

**`Calendars.Read` — granted.** It is an Exchange-family permission, so the
Application Access Policy in `docs/o365-application-access.md` step 4 narrows
it to exactly the same mailbox group that already narrows `Mail.Read`. It is
not new reach; it is one more data type over mailboxes the app can already
read.

**`Files.Read.All` — declined.** Application Access Policy is an Exchange
mechanism and does not apply to SharePoint or OneDrive, and `Files.Read.All`
has no narrowed variant: it is read over every file in every OneDrive and
every site collection, with nothing in this runbook able to fence it in.
(SharePoint's own scoping mechanism, `Sites.Selected`, is a different
permission with a per-site grant model this code is not written against.) A
tenant-wide standing file read, bought for one section of a handover report,
is the wrong trade — and the section is *stated as unread*, not omitted, so
nobody is misled by leaving it out.

**Revisit when the drive migration itself needs file access**, because the
grant then pays for the migration rather than for a report about it. Nothing
has to change in the code first: `GRAPH_FILES_READ_CONSENTED=true` turns the
section on.

## The deferred half (recorded so it is findable)

**Apply where safe** — automating the clean, reversible subset (Nextcloud
OCS Sharing API / group folders, CalDAV/CardDAV share ACLs). Deferred
2026-08-02 by the same owner decision. Revisit when the report has been
used in a real migration and the manual steps it generates are demonstrably
the ones an API could do reversibly. Until then the module writes nothing
(rule 2 stays untouched: inventory is read-only by construction).

## Hard rules that bite here

- **Rule 9:** blind spots are named — IMAP sources, rights Graph does not
  expose, targets with no equivalent. A report that omits what it could
  not see is worse than no report.
- **Safety note:** the test O365 tenant is real — discovery scopes are
  read-only and least-privilege behind the Application Access Policy.
- **Rule 6:** the runbook generator's output is per-tenant data, not
  repo docs; only its template/format is documented in `docs/`.
