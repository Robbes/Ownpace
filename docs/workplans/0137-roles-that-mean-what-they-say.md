# Workplan 0137 — Roles that mean what they say

> **In one line:** Role enforcement in the managed API: a role matrix amending ADR-0035, `requireRole` on write routes with a route-table guard, owner-role guards, audit rows for deletes, credential swaps and cutover preparation, viewer-aware web buttons.

## Status — 2026-12-25 (update this block at the end of every session)

**2026-12-25, records: managed migration 0078 ran on live.** With alpha.48's deploy, at 23:44 UTC
(0132's Status): `after` found both chains at the tag's last file, and the new migrations applied
under the hold. What it changed for an organisation stands in that organisation's own record, and is
written down nowhere else.

**2026-12-25: two roles, owner and admin, for alpha.47.** The owner, asked on 2026-12-24 what
becomes of the two roles the product no longer grants (*"Perhaps one should be able to add a member
with equal rights, but not a viewer, since viewing doesn't add any features"*), and on 2026-12-25
which of the ways: *"Member to admin"*.
- **What was so.** `member` and `viewer` stayed in the database after T7 stopped granting them, and
  T1, T2, T5 and T6 planned a matrix of what each may do, a named role on every write route, and a
  screen that shows a viewer no button it cannot press.
- **What is so now** (managed migration 0078). A member is an admin: they could do what an admin
  does already, on every route but the Team page's own, and the name now says so. A viewer's row is
  removed, as the Team page's *Remove* takes one, and the links that person made end by the rule a
  removed member's end by. The organisation's own record says each (`member.role_changed`,
  `member.removed`, with how many links ended), for every row that granted something or could. The
  column takes the two roles and no other, and has no default: every writer names the role it gives.
  Somebody who should only watch a migration is given a progress link, which shows it and can change
  nothing. A viewer's sign-in account meets what a removed member's meets: the strays duty reads the
  record of the removal and keeps the account seven days from it (0135 T8; privacy statement,
  section 9).
- **What that settles.** T1, T2, T5 and T6 are not needed: there is no role below admin left to
  gate, to hide a button from, or to refuse. `requireRole('owner', 'admin')` stays on the routes
  that carry it, as the place a third role would be named. The routes that only an owner may use
  (T3) are as they were.
- **What went with it.** The operator's check for a role below admin (`operator.sh check
  role-below-admin`), and the rule that such a check holds a step back, which nothing else used:
  the column cannot hold what it looked for. The Team page no longer shows a role it cannot grant,
  and the two words for them (`role.member`, `role.viewer`) left the app's texts.
- **One-way.** A viewer's row is gone, and which admin was a member before is said only by the
  record. Before the deploy that takes it, the check that is still in the release before it says who
  holds one of the two roles on live.
- **Tested.** The migration on PGlite, applied to a database as it could stand the day before
  (every state of a member and of a viewer, links that end and links that stand in both tables of
  links, a person a viewer had said they were, a second organisation), and applied twice
  (`two-roles.unit.test.ts`); the code's own schema is held to the column there. Thirty-four
  deliberate breaks, of the migration and of the code, were each noticed. On PostgreSQL, with the
  migration applied as a deploy applies it, the door refuses an invitation as either and the
  column refuses a row of either, and a row without a role (`members.integration.test.ts`). The
  suites that seeded one of the two roles now seed what the column takes.

**2026-12-24, night: the links a removed member made end with their membership, for alpha.46.**
Found by the sweep of 2026-12-23 (0006 §AH): a link asks nobody who made it, so one made by
somebody who was then removed worked on until its date, a progress link for up to 180 days. The
owner: *"end those links when the member is removed."*
- **What ends**, in the removal's own transaction: every link they made in that organisation that
  could still be used, a person's and a migration's, to give access and to follow progress. Each is
  switched off as *Revoke* switches one off (`links-a-removed-member-made.ts`).
- **What stays**: a link that could not be used anyway keeps its state; other members' links; and
  the progress page of somebody who gave access themselves, where *Stop copying* stands. The page a
  grant hands over is made by no member, and a progress link a member made by hand for a person or
  a migration that a grant link was used for stays too.
- **Both doors, one statement.** The Team page's *Remove* and `operator.sh leave` send the same
  text, and the removal's record says how many ended (`linksEnded`).
- **Said before the press.** An armed *Remove* says under its row that their links end with it.
- **Tested** through the Team page's route on a real database (PGlite, both chains, as `app_user`):
  every kind of link beside what stands, the record, a refused removal, a record that cannot be
  written, and the same statements over the owner's connection, where no row security narrows them.
  Thirteen breaks, each failing a case.

**2026-12-24, for alpha.44 (merged in #2511): who changed what a migration does.** The audit log had
who moved a migration to another state, and who added a data type. The rest of what a member changes
on its page left nothing: the name, the schedule, the folders, the file format, *Copy everything*,
and since 0171 T6 which of the calendars that somebody else shares are copied. One press leaves one
row now, in its own transaction: **`mapping.revised`** `{ mappingId, changed, sharedCalendars? }`,
with the caller as actor and the names of the settings, never what they hold, because a name, a
folder and a calendar's path can say who somebody is. A press that changes nothing leaves none
(`who-changed-what-a-migration-does.unit.test.ts`).

Found on the way: the settings are one value in one column, and the door laid its own over what it had
read, so of two changes at the same moment one was lost. It holds the row from that read on now, no
harder than its own write does, so a press does not wait for a pass that is recording an item
(`copy-everything-under-row-security.integration.test.ts`, on PostgreSQL).

**2026-12-24: three more answers keep to ADR-0035 decision 5** (the first item under *Not in this
plan*), for alpha.43; merged in #2506. For a migration whose account a person connected through their
own link, three answers could still name that person's folders to the organisation: the count before
*Start*, the run history and the check's technical details. The server leaves the names out of them
now.

- The count keeps its numbers, and says what stays behind by its reason, *Trash* or *Spam*. The
  history says which data type failed. A finding of the check keeps our words and leaves out what it
  quotes from an account. A migration whose account the organisation connected shows everything, as
  before.
- `what-the-owners-pages-do-not-name.unit.test.ts` opens every read the migrations router answers,
  over a ledger with one name planted wherever a job can leave one, so a page that is new is held to
  the rule without a line for it. `a-check-that-quotes-an-account.unit.test.ts` runs the real check
  once for each way it quotes an account. Each rule was broken once and noticed.
- *Deletions*, *Moves* and *Sharing* name their items as before, since the owner decides on them.
  *What is confirmed* and its export did too, which nobody had decided (0006 §AH, 13). The owner's
  answer came the same day, *"yes to all"*: for such an account both count, and name nothing. Merged
  in #2507, for alpha.43 as well.

**2026-12-23: open question 4 answered yes.** Asked on the morning list whether invitations and
role changes are recorded in the audit log, the owner answered: *"3: yes"*. The rows built the
day before (below) merge with it.

**2026-12-22: open question 4's rows built, waiting on the owner's answer.** The go-live list of
2026-12-21 asked the owner to accept, for now, that invitations and role changes are not
recorded during the Alpha. On 2026-12-22 the owner asked for what go-live with the alpha needs,
and the plan's recommendation is yes, so the two rows are built, on their own branch: one
`audit_log` row in the act's own transaction, with the caller as actor and no address.
`member.invited` carries `{ memberId, role, via }` and `member.role_changed` carries
`{ memberId, userId, from, to, status, via }`, written only when the role changed. A refused
invitation or change records nothing, and a record that cannot be written leaves no invitation
or changed role behind (`an-invitation-and-a-role-change-are-recorded.unit.test.ts`, on PGlite as
`app_user`). An invitation sent again changes no membership and is not recorded. Accepting and
declining an invitation are recorded as before: the auth path's log line, no row. It merges on
the owner's yes to open question 4.

**2026-10-21: T4 built, without the membership rows, in #1648, merged 2026-10-21 (`efcaeef8`).**
Four acts now leave one `audit_log` row with the caller as actor, so the operator's log page says
who did them without a database query. Open question 4 (`member.invited`,
`member.role_changed`) stays the owner's, and those rows are not built.

- **`mapping.deleted`** `{ mappingId, statusBefore }`, in the delete's own transaction, after the
  sharing list, and only when the delete gave back a row. A 404 writes none. The row outlives the
  cascade. `support_log` shows the migration's id, without a name, and the member's address.
  Narrowing by that id finds only the audit rows, because the migration's errors and warnings
  lose it (`app_event.mapping_id` is set to null).
- **`connection.deleted`** `{ connectionId, side, kind }`, in the delete's own transaction. A 409
  or 404 writes none. The delete gives back the row it removed. The second of two overlapping
  deletes removes none, so it answers 404, records nothing and does not revoke again.
- **`connection.credentials_replaced`** `{ connectionId, side, kind, accountStored }`, and since
  2026-12-24 `addressChanged` or `tenantChanged`, where another address or tenant was typed for the
  account (0108 T8 (e)): whether that was stored, never which:
  - `true` in the update's own transaction, only when the update changed the row. A connection
    deleted while the new account was probed stores nothing and answers 404.
  - `false` in a transaction of its own when the probe refuses the new account: somebody tried.
  - A request refused before the probe writes none, but for another address or tenant that is
    refused: somebody asked to point the account elsewhere.
- **`cutover.preparation_requested`** `{ mappingId, runId, revokesApproval }`, and `domain` when
  one data type was named.
  - `revokesApproval` is the door's reading of the ledger. The job re-reads it and remains the
    authority.
  - Written after the enqueue, because the run id exists only then and the enqueue is in no
    transaction. A refusal writes none.
  - A record that cannot be written keeps the 202, because the preparation is under way (hard
    rule 10). It is logged, and recorded as `cutover.preparation_not_recorded` on the log page.
- **One transaction.** For the two deletes and a stored replacement, a record that cannot be
  written keeps the migration, the connection or the old account (500).
- **No address, user name, password or name goes in a record.** The new keys are `keep` in
  `AUDIT_DETAIL_FIELDS`, so the audit export carries them.
- **The appliance has none of the four acts.** A migration there is its config file, and it has
  no connection, credential or cutover-preparation route. So T4 changes nothing there.
- **§1's bullets now describe `main` before T4:** *"Nothing records who deleted it"* and *"The
  only audit row is `connection.qualified`"*.
- **Docs.** `docs/managed-bring-up.md` (*The log*: "Who deleted it") and the OpenAPI entries say
  the same. The page does not show a row's detail.
- **Proved** against a local Postgres (`scripts/local-pg.sh`):
  - On `main`'s routes, with this branch's tests: 15 failed and 30 passed of 45, in
    `migrations.integration.test.ts`, `connection-delete-revokes.integration.test.ts` and the new
    `an-account-replaced-is-recorded.integration.test.ts`. After: 45 of 45. The 7 suites that
    drive these routes: 84 of 84.
  - Two overlapping deletes are lined up by an advisory lock, not by timing.
  - `every-audit-field-is-classified` failed without the classification.
  - Thirteen changes were each made for one run and then undone, and each failed one case:
    - a delete's record outside its transaction (migration, connection);
    - a stored replacement's record outside the update;
    - the organisation as actor;
    - a refused replacement said stored, or not recorded;
    - `revokesApproval` always false;
    - a failed preparation record answering 500;
    - `side` fixed to `target` (delete, replacement);
    - `domain` dropped;
    - a record for a delete or an update that changed no row.

**2026-10-04: T3 (b) and (c), decided and built on branch
`claude/ownpace-public-readiness-y7orc6-the-owner-guarded-on-every-door`, not merged.** The owner was asked
*"0137 T3 is still 'Proposed'. What should I build?"* and answered *"(b) and (c) together
(Recommended)"*. The option not chosen was *"(b) only"*.

- **(b) Only an active owner counts.** The count reads `status = 'active'`, as `other_owners`
  in `operator.ts` does, and the guard protects only an active owner. So an invitation as owner
  or a declined owner row no longer keeps an organisation owned, and the one active owner can
  still withdraw either. PATCH and DELETE each run in one `withTenantDb` transaction. It locks
  the organisation's owner rows, whatever their status, and the target with `SELECT … FOR
  UPDATE` (`lockOwnersAndTarget` in `members.ts`), decides, then writes. DELETE writes its
  `member.removed` record in the same transaction, as before.
- **(c) Only an owner can demote or remove an owner.** `changesOwnerWithoutPermission` in
  `member-guards.ts`. An admin's PATCH or DELETE on an owner row answers 403 before any write:
  *"Only an owner can change an owner's role"* or *"Only an owner can remove an owner"*. The
  order is: not found (404), self-removal (400, DELETE), granting owner (403, PATCH), changing an
  owner (403), last active owner (400). So an admin gets 403 whatever the count. Every message
  the web or the operator docs quote is kept.
- **Who is an owner is read from the locked rows** (review of 2026-10-04). Both owner checks,
  granting owner and changing an owner, ask `isActiveOwnerAmong` in `member-guards.ts` whether
  the caller's own row is among the locked rows as an active owner. They no longer use the role
  `authenticate` read before the lock. Before this, an owner demoted or removed while their
  request waited could still demote or remove a third owner, or make themselves owner again.
  Now that request answers 403. Two owners demoting or removing each other at once give `[200,
  403]` and `[204, 403]`: the loser is no longer an owner when its turn comes. So DELETE's
  *"Cannot remove the last owner"* is reached by no request now: the caller is an active owner
  other than the target, so two are left. It stays as defence in depth. PATCH's *"Cannot demote
  the last owner"* is still reached when the one active owner demotes themselves.
  `docs/managed-bring-up.md` §8 and the comments in `operator.ts` say an admin removing a sole
  owner now gets *"Only an owner can remove an owner"*.
- **Confirmed by the owner: an admin may no longer withdraw an invitation as owner.** It
  answers 403; on `main` it answers 204. The owner's first answer said an owner can still
  withdraw one, and not whether an admin may, so it was asked as open question 5. The owner
  answered the same day: *"0137, open question 5: no"*, which is (a), as built.
- **A member id in capitals.** The lock finds the target by Postgres's uuid comparison, as GET
  does, not by comparing strings in JavaScript. An id in capitals answered 404 on PATCH and
  DELETE in the first build on this branch.
- **The admin line follows the code.** `tenants.invite.adminCan` now ends *"make somebody an
  owner, and change or remove an owner"* / *"iemand eigenaar maken en een eigenaar een andere
  rol geven of verwijderen"*. The route-reading case in
  `a-role-that-promises-less-than-it-allows.unit.test.ts` failed on the two new reads of the
  caller's role, as it was written to, and now names them. Since the review it also finds every
  guard handed `requesterIsOwner`, the locked rows' answer; it lost the PATCH and DELETE doors
  until it did. `docs/managed-bring-up.md` §8c and the OpenAPI entries for the two routes say
  the same. Those entries also said `409` and `200` where the routes answer `400` and `204`.
- **`a-member-removed-is-recorded.unit.test.ts` changed with the route.** Its sign-in between
  the read and the delete can no longer land there: the read and the delete are one locked
  transaction. The case now fails if they are split again. Its refused removal is an admin's
  (403) and the owner's own (400).
- **Not changed: the Alpha conditions.** §8 of `site/legal/alpha.md` and `alpha.nl.md` still
  ends the admin clause with *"and make somebody an owner"*. It now leaves out that an admin
  cannot change or remove an owner. It is the owner's text, version 1.0, pinned in
  `ACCEPTED_WORDS`, so the words are the owner's to change. 0139's Status says so too.
- **The Team page follows (c).** On an owner's row, active, invited or declined, an admin now
  sees the role as text, as a member or viewer does, and no Remove (`canChangeRow` in
  `Tenants.tsx`). Before, the admin got an enabled role select and a Remove there, and both
  always answered 403. An owner keeps both on another owner's row, an admin keeps both on an
  admin's row, and *Send again* on an open invitation as owner stays: it is not part of (c).
  Guard: `a-role-that-promises-less-than-it-allows.unit.test.tsx`, five cases, each in English
  and Dutch. They are T3's, not T7's, so they stay when T2's PR undoes T7. On the page before this change 6 failed and 17 passed of 23; after, 23 of 23. Each
  change below was made for one run and then undone. Leaving the role select, or leaving the
  Remove, fails 6. Hiding both from an owner too fails 3. Hiding them only on an active owner's
  row fails 4. The owner answered open question 5 with (a), so an invitation as owner keeps
  neither control for an admin.
- **Left for T5: other refusals read in English.** Every refusal but `owner_or_admin_only` (T7)
  still shows the server's sentence as it is, in the Dutch interface too, such as *"Cannot
  demote the last owner"*.
- **Proved.** Red before, on `main`'s route and guards with this branch's tests:
  `members.integration.test.ts` 14 failed and 23 passed of 37, and `member-guards.unit.test.ts`
  10 failed and 8 passed of 18. After: 37 of 37 and 18 of 18. The integration file ran against
  a local Postgres (`scripts/local-pg.sh`). The new cases each use an organisation of their
  own. Two race cases hold the owner rows locked on the test's own connection until both
  requests wait behind the lock, then let go. On the old route both writes landed, `[200, 200]`
  and `[204, 204]`, and no active owner was left. On the new route one passes and the other
  answers 403. Three more cases hold the owner rows, send one owner's request, and demote or
  remove that owner on the test's connection first. With three owners the count never stops
  them. On the first build on this branch, which read the caller's role from `authenticate`,
  they answered 200, 204 and 200, and the case with an id in capitals answered 404: 6 failed
  and 31 passed of 37, and the unit file 5 failed and 13 passed of 18. Each change below was
  made for one run and then undone. With `.for('update')` taken out, the two race cases and
  the three held-row cases fail (5). Counting every owner row fails 3, and 1 unit case. The
  caller's role from `authenticate` again fails the same 5. Applying PATCH's 403 only to an
  active owner, checking the last owner before the 403, or protecting any owner row as the last
  one each fail 1 or 2. The owner-invites-owner case leaves its invitation beside the old
  last-owner case, which failed on the old route.
- **Left open: the invite route.** POST still reads the caller's role as `authenticate` found
  it, as every `requireRole` does. An owner demoted while their invitation as owner is on its
  way can still send it. It is an invitation, not an owner, and an owner can withdraw it.

**2026-10-03: which errors an owner sees, decided and built** (the first item under *Not in this
plan*). The owner chose ADR-0035 decision 5's option C: the provider's text and the items' names
follow whose data it is. For a migration whose account a person granted through their own link,
the owner's migration page and failure queue show the category, the side and a reference, and the
server withholds the rest, so no browser receives it; the group action refuses a substring of text
it does not show. Accounts the organisation connected show everything, as before. Guards: the two
`a-failure-that-names-someone-elses-files.unit.test.ts`. The completion report and the preflight's
count follow the same rule since (a stopped count says so, without the text). Still open: what the
privacy policy says about who sees which migration data (0139), which should now say this too.

**2026-09-24: opened from the owner's answers.** The readiness review of 2026-09-23 found that a
person with the role *viewer* in an organisation can delete a migration, replace the target's
credentials, prepare a cutover and, once the owner has allowed deletions, apply them. The owner
asked *"Explain risk and advice. Are permissions not implemented?"* and, on who may do what,
answered *"I am the gate for letting people in the test."* (§2).

The short answer to the question: permissions are implemented as a mechanism and only partly
applied. The four roles exist in the database. The middleware that refuses a role exists
(`requireRole`). It is applied route by route, and 22 of the 58 write routes a signed-in member
can reach carry it. The other 36, which include creating, changing and deleting a migration or a
connection, check only that the caller belongs to the organisation (§1). §4 explains when that
matters and gives the advice for the alpha.

Two pieces are built, both in the consistency PR, #1137, which merged on 2026-09-24: the invite
route refuses an admin who invites somebody as owner (T3 (a)), and `docs/grant-links.md` points a
person who wants to watch progress to the view link, the product's progress link. Nothing else is
built. 0131 T5 carries this plan's minimum for the first invitation.

**2026-09-24, later: the owner chose ownpace-live beside ownpace-managed (0132 D-new), and #1137
merged.** T3 (a) is done: on `main` an admin's owner invitation answers 403 and writes no row.
Testers use `ownpace-live`, a fresh stack without the demo (0132 T1b), so T7's check for existing
`member` and `viewer` rows is made there, and an invitee's verification code comes from live's own
catcher until 0133's relay exists.

**2026-09-28: the owner answered T0, and T7 is built on branch
`claude/ownpace-public-readiness-y7orc6-an-owner-or-an-admin-for-the-alpha`, not merged.** The owner chose
(b) of open question 1: *"6. The Roles (0137 T0): b"*. Testers invite nobody and share progress
links, and until T2 lands the product offers owner and admin only.

- **The API.** `InviteMemberSchema` and `UpdateMemberRoleSchema` in `members.ts` accept `owner`
  and `admin`. Any other role, sent as a string in a body with nothing else wrong, answers 400
  before the database is touched, with `{ error: 'owner_or_admin_only', message }` and the
  message *"During the alpha, a person can only be an owner or an admin."* A body with no role,
  or with a bad address as well, keeps the `Validation error` answer with every issue in
  `details`. That is the shape of `too_many_tests` (0136 T3): a code, the English beside it, and
  the Team page says the sentence in the reader's language through `ownerOrAdminOnly` in
  `apps/web/src/services/api.ts` (*"Tijdens de alfa kan iemand alleen eigenaar of beheerder
  zijn."*, with *alfa* as the shipped Dutch copy spells it). An admin's owner invitation still
  answers 403 (T3 (a)).
- **The Team page** offers owner and admin, defaults an invitation to admin, and says in one line
  what an admin can do. A row that already holds `member` or `viewer` still shows it, as an option
  that cannot be chosen, and offers owner and admin.
- **The admin line, checked against the code.** T0's draft says an admin can do everything the
  owner can except close or delete the organisation, allow deletions and make somebody an owner.
  The owner-only acts in `apps/api/src/routes` today are closing and reopening
  (`POST /api/tenants/:tenantId/close`, `…/reopen`), `DELETE /api/tenants/:tenantId`, which is
  owner-only and answers the owner 410, because closing is how an organisation ends, the
  deletions flag (`PATCH …/:mappingId/apply-deletions`), which also sets auto-applying relocations
  (`autoApplyRelocations`) and is owner-only to turn on and to turn off, and granting owner
  (`members.ts`). So the line reads *"except close or reopen the organisation, turn applying
  deletions or auto-applying relocations on or off, and make somebody an owner"* / *"behalve de
  organisatie sluiten of heropenen, het toepassen van verwijderingen of het automatisch toepassen
  van verplaatsingen aan- of uitzetten en iemand eigenaar maken"*, in the product's own words for
  the two flags (`applyFlag.on`, `autoApply.on`). It differs from the draft in three places:
  reopening is the owner's too, deleting is not a separate act, and an admin cannot turn deletions
  off either. 0139's alpha conditions, which carry T0's sentence, should take the same words.
- **Listing the rows below admin.** `./deploy/compose/operator.sh check role-below-admin`, a new
  report-only kind in `operator-housekeeping.ts`: every `tenant_member` row whose role is `member`
  or `viewer` and whose status is not `declined` or `removed`, as address, role, status and
  organisation. It prints `none` when there are none, and exits 1 while there is one (the kind's
  new `gates` field), and so does the full `check`. `docs/managed-bring-up.md` says to run it
  from live's own checkout, `cd ~/ownpace-live && ./deploy/compose/operator.sh check
  role-below-admin`, before the first invitation. It has not been run there.
- **Proved.**
  - `apps/api/src/routes/tenants/a-role-that-promises-less-than-it-allows.unit.test.ts`, 10 cases
    against PGlite as `app_user`: an owner inviting a `viewer` or a `member` gets 400 and no row;
    a change to `viewer` or `member` gets 400 and the row keeps its role; owner and admin are still
    granted; a `member` row moves up to admin; an admin inviting an owner gets 403. Five of them
    fail on `main`'s `members.ts`.
  - `apps/web/src/pages/a-role-that-promises-less-than-it-allows.unit.test.tsx`, 13 cases: no
    `member` or `viewer` option in the invite select, admin the default, the admin line in both
    languages, a `member` or `viewer` row shown and offered owner and admin, and the refusal in
    Dutch on a Dutch page. Nine fail on `main`'s `Tenants.tsx`.
  - `members.integration.test.ts` invites as admin and demotes the last owner to admin, and asserts
    the last-owner sentence, so its 400 is still that guard's. It and the housekeeping integration
    case ran against a local Postgres 16 (`scripts/local-pg.sh`): 18 and 14 passed. The check ran
    by hand against the same database: `none` and exit 0, then one line and exit 1 with an invited
    viewer.
- **Not done:** the check on `ownpace-live`. T2's PR widens the schemas again and replaces these
  tests with T6's.

**2026-09-28, later: the review's fixes, on the same branch, not merged.**

- **The admin line** said an admin could not *allow* deletions or automatic moves, which read as
  though an admin could turn them off. `PATCH …/apply-deletions` is owner-only in both directions,
  so the line now says *turn … on or off*, in the product's words for the two flags (the bullet
  above). The Dutch refusal says *alfa*, as `alpha.note.lead` and `alpha.nothingCharged` do.
- **The owner-only acts are read from the routes.** The API test file now reads
  `apps/api/src/routes` for every `requireRole` whose roles are `owner` alone and every place a
  route reads `req.userRole`, and pins the six it finds (the four owner-only routes above and the
  two `grantsOwnerWithoutPermission` call sites). A new owner-only route from T2, or T3 (b)'s
  guard on demoting an owner, fails it with a message that sends the reader back to
  `tenants.invite.adminCan`. It failed when one `requireRole('owner', 'admin')` in `decisions.ts`
  was made owner-only for the run, and passed again when it was put back.
- **The refusal answers the role alone.** It answered the alpha's sentence to any body with an
  issue at `role`, hiding a bad address beside it, and to a body with no role at all. Now it
  answers it only when a string role is the only thing wrong.
- **`role-below-admin` skips `declined` and `removed`,** as every other membership check in the
  file does: those rows grant nothing, and a declined one is a refusal 0099 keeps. Its remedy
  prints one statement, the `UPDATE` to admin, and names the Team page's Remove for the other
  choice; it printed the `UPDATE` and a `DELETE` one under the other, which pasted together
  promote somebody and then delete them.
- **The Team page test** for another person's row now demotes a second owner to admin, so it
  still tells "arm your own demotion" from "arm every demotion". The build had turned its
  member-to-viewer demotion into a member-to-admin promotion, which passes either way.
- **Proved.** The API file has 16 cases (the refusal with a bad address beside it, with no role,
  with a non-string role, a change with no role, and the two route-reading cases are new), the
  housekeeping unit file 24, the web file 13, `Tenants.unit.test.tsx` 22. The Team page test
  failed when `isSelf &&` was dropped from `changeRole` for the run. `members.integration.test.ts`
  and the housekeeping integration file, with a declined and a removed row added, ran against a
  local Postgres (`scripts/local-pg.sh`): 18 and 14 passed. By hand on the same database,
  `check role-below-admin` said `none` and exited 0 with only a declined viewer and a removed
  member in an organisation, and printed one line, one `UPDATE`, and exit 1 once an invited
  viewer was added; the full `check` exited 1 as well.
- **Not changed:** the web `MemberStatusSchema` has no `declined`, while `GET …/members` returns
  declined rows, so one declined invitation makes the Team page's list fail to read. That predates
  T7 and goes to its own change.

| Task | Status | Notes |
|---|---|---|
| T0 The alpha rule for a second person in a tester's organisation | ✅ **Answered 2026-09-28: (b)**, *"6. The Roles (0137 T0): b"* | §4 and open question 1. Testers add nobody and share progress links, and T7 keeps the product from offering a role that promises less than it allows. The sentence goes to 0139's alpha conditions, with T7's checked wording for what an admin can do. |
| T1 The role matrix, written down | ⏹ **Not needed since 2026-12-25**: there is no role below admin to gate (Status) — *was:* 📋 **Proposed** (D1, D2) | §3. An amendment to ADR-0035: which acts are owner only, owner and admin, or open to every role, and what a member may do that a viewer may not. |
| T2 Every write route names its roles, and a guard fails when one does not | ⏹ **Not needed since 2026-12-25**: there is no role below admin to gate (Status) — *was:* 📋 **Proposed** (D2) | §3. Named role constants on 34 of the 36 ungated writes, and an allowlist with reasons for the other two; a route-table guard in `scripts/` that fails today. The 36 are 2026-09-24's (§1). Counted the same way on 2026-12-23, 29 writes name a role, 55 carry none, and one asks it in its handler (`PUT /api/address-changes/:oldKey`), so T1's matrix has to take in the new ones first. |
| T3 The owner role is guarded on every door | ✅ **done**: (b) and (c), decided 2026-10-04, in #1484, merged 2026-10-04 (`7126b8e3`); (a) the invite half in #1137, merged 2026-09-24 — *was:* 🔨 **(b) and (c) built on branch `claude/ownpace-public-readiness-y7orc6-the-owner-guarded-on-every-door`, not merged** | §3. An admin cannot invite as owner (done). The last-owner guard counts active owners only, in one locked transaction. Only an owner can demote or remove an owner; an admin gets 403. The owner's answer: *"(b) and (c) together (Recommended)"*, not *"(b) only"*. |
| T4 Who deleted it, who replaced the password, who prepared the cutover | ✅ **done** without the membership rows, in #1648, merged 2026-10-21 (`efcaeef8`); `member.invited` and `member.role_changed` ✅ **merged 2026-12-23** as #2467 (`8c6befd3`), in alpha.40, on the owner's yes to open question 4 (*"3: yes"*); `mapping.revised` ✅ **merged 2026-12-24** in #2511, for alpha.44 — *was:* 📋 **Proposed** | §3. An `audit_log` row with the actor for deleting a migration or a connection, replacing credentials, and preparing a cutover. |
| T5 The web app shows a viewer no button it cannot press | ⏹ **Not needed since 2026-12-25**: there is no role below admin to gate (Status) — *was:* 📋 **Proposed**, after T2 | §3. One table in the web app that mirrors T1, checked against the API's. |
| T6 A viewer and a member are refused, and a test says so | ⏹ **Not needed since 2026-12-25**: there is no role below admin to gate (Status) — *was:* 📋 **Proposed**, with T2 | §3. 403 cases for every gated write, driven by T2's table; the migrations suite stops asserting that a member may delete. |
| T7 Until T2 lands: nobody is invited or moved below admin | ✅ **done** in #1294, merged 2026-09-28 (`a1625f08`); the check run on `ownpace-live` on 2026-10-29, exit 0 (0139 Status, 2026-10-29) — *was:* the check not yet run on `ownpace-live` — *was:* 🔨 **Built on branch `claude/ownpace-public-readiness-y7orc6-an-owner-or-an-admin-for-the-alpha`, not merged** (2026-09-28) | §3 and the Status block. The invite and role-change routes answer 400 `owner_or_admin_only` for any role but owner and admin; the Team page offers those two, defaults to admin and says what an admin can do; `operator.sh check role-below-admin` lists the rows below admin and exits 1 while there is one. T2's PR undoes it. |

## 1. What there is today

Each fact below was checked on 2026-09-24 at the current checkout. The route table was checked
again at `main` after #1137 merged: #1137 changed the invite handler (*The owner role*, below)
and no route or its middleware. This plan concerns the managed edition only: the appliance has
one operator, and `apps/selfhost` reads no role.

**The roles exist.** `tenant_member.role` is constrained to `owner`, `admin`, `member` and
`viewer` by `tenant_member_role_check` in
`packages/managed/migrations/0001_the_managed_service.sql`, and `schema-managed.ts` declares the
same four. A new row defaults to `member`.

**The role is a database fact.** `authenticate` in `apps/api/src/middleware/auth.ts` looks up the
caller's **active** `tenant_member` row and sets `role = membership.role` from it. Outside `dev`
mode, a role claim in the token is not used. Row-level security keeps each organisation to its
own rows (`docs/rls-guide.md`). No policy reads the role, so inside one organisation it draws no
line between members. That is where this plan works.

**The refusal exists.** `requireRole(...allowedRoles)` in the same file answers 401 without a
user and 403 when the role is not in the list. It has no default by method, and nothing applies
it globally: `apps/api/src/index.ts` applies only `helmet`, `cors`, the access log and the body
parsers to every request, and mounts each router with a plain `app.use('<path>', router)`.
`routes/migrations/index.ts` mounts the operating, OAuth and link routers with a plain
`router.use('/', …)`.

**Where it is applied.** There are 125 routes under `apps/api/src/routes`, 68 of them writes
(POST, PUT, PATCH, DELETE). The count is from each file's `router.<method>(` calls with their
middleware, cross-checked against a plain grep, which found one more hit, and that one is inside
a comment.

- **10 writes are not reached with a member's session**, so roles do not apply to them: the
  operator's routes under `authenticateSubject` (`platform-pause` ×2, `support` ×1, access-request
  grant and decline), an invitation's accept and decline by the invited person, the grant link's
  consent (`grant.ts`, link bearer), the public access request, and the Mollie webhook.
- **22 writes carry a role.** Billing's seven writes (`requireBillingWrite`, and
  `requireBillingRead` on `POST /estimate`), the decisions queue (3), links (2, `MAY_ISSUE`),
  organisation settings and closing (6: three owner/admin, three owner only), members (3), and one
  operating route: arming deletions (`PATCH /:mappingId/apply-deletions`, owner only). Every one
  names `owner`, `admin` or both, so the API treats `member` and `viewer` the same everywhere.
- **36 writes carry `authenticate` and nothing else**:
  - migrations (12): create, change (`PUT`), delete, start, sync, discover, add a data type
    (`/domains`), prepare a cutover (`/cutover`), and four probes (`/test-connection`, Google
    shared drives and folders, Dropbox shared folders);
  - operating routes (14): the five sharing writes (rescan, decide, apply all, apply a folder,
    announce), keeping a deletion or a move, the two failure actions, finish (including
    `?force=true` over unresolved failures), verification, applying a deletion, applying a move,
    and the confirmation pass;
  - connections (4): create, test, replace credentials (`PUT /:id/credentials`), delete;
  - consent (3): Google, Dropbox and Microsoft `…/authorize`;
  - one each for the setup checklist (`PUT /api/setup/…`), the problem report, and
    `POST /api/tenants`, which always answers 501.

None of those 36 handlers reads `req.userRole`. In `apps/api/src/routes` the role is read in a
handler only by the members route, for the owner grant.

**Reads.** 35 GET routes are reached with a member's session. Billing's six are owner and admin
only. The other 29 are open to every role, which is what ADR-0035 §5 decides: *"An admin signs in
and sees their tenant"*.

**The code says it meant otherwise.** `link-routes.ts` explains `MAY_ISSUE`: *"the same two roles
that may change the migration itself … never a viewer's."* The Team page tells a member or viewer
*"Your role here is read-only. An owner or admin manages members."* (`tenants.readOnly`), and the
Dutch label for a viewer is *"Kijker"*.

**A test asserts the gap.** `migrations.integration.test.ts` seeds its user as `member` and
expects `200` for a change and a delete, and `202` for a cutover preparation. Refusals of a
viewer or member are tested for billing, links, the deletion flag, decisions, members and
organisation settings. They are not tested for connections, migrations or the other operating
routes, and no guard checks the route table.

**What a second person can do today, whatever their role:**

- **Delete a migration.** `DELETE /api/migrations/:mappingId` removes the row, and the ledger's
  items, verification runs and apply receipts go with it by cascade (ledger migrations 0001 and
  0042). The copies at the target stay. What outlives it is the `audit_log` rows already written
  and the metered run rows, whose mapping is set to null (`run_mapping_id_fkey`). Nothing records
  who deleted it: the handler writes no audit row.
- **Replace a connection's credentials.** `PUT /api/connections/:id/credentials` keeps the
  connection's server (*"The CONFIG is deliberately left alone"*) and replaces the account: for a
  target, `{ username, password }`. The new account is probed and, if the probe passes, stored.
  Every migration on that connection then writes into the new account. The route handles a source
  the same way. The only audit row is `connection.qualified`, with the actor, written by
  `qualifyAndRemember` for every kind that has a qualifier. That includes every target kind:
  `nextcloud`, `webdav`, `imap` and `jmap` are in `QUALIFIABLE_KINDS`. (The review said the row is
  written only for Microsoft, Dropbox and archive connections; that part did not hold.) The row
  records what the new account can carry, not that the account was replaced, and a plain Test
  press (`POST /api/connections/:id/test`) writes the same row.
- **Prepare a cutover.** `POST /api/migrations/:mappingId/cutover` enqueues the final sync and the
  gate. Pressed on an approved cutover, it revokes the approval. It does not execute a cutover:
  approve and execute are the operator's command-line steps (0128 §1).
- **Apply deletions and moves** once the owner has armed the flag: `POST …/deletions/:hash/apply`
  and `…/moves/:hash/apply` remove an item from the target. The flag is owner only; each item's
  removal is not. These two routes do write an audit row with the actor (0042).
- **Mail people outside the organisation.** Sharing's *apply all* creates the shares, which makes
  the target notify each grantee, and *announce* sends a digest to each grantee of a share made
  by hand.
- **Start, finish, force-finish, add a data type.** Start and finish record the actor
  (`recordMappingStatusChange`). Start and a new data type take a slot, and billing reads the
  slots. Nothing is charged during the alpha (0131 D1), so this costs nothing today.

**Who can create that second person.** Only an owner or an admin can invite
(`requireRole('owner', 'admin')` on `POST /api/tenants/:tenantId/members`). The form defaults to
`member`, and no mail goes out (*"No email yet; tell them yourself"*). The invitee signs in at the
identity provider, which accepts self-registration (`allowRegister: true`, 0135 §1), and accepts
the invitation for their verified address (`acceptInvitation`). None of this passes through the
access queue. Until mail leaves the machine (0133), an invitee who registers with an email address
needs the identity provider's verification code, which lands in a catcher the owner reads: for
testers, `ownpace-live`'s own, never the OTA stack's (0133 T1). So for now the owner would pass
that code on. That is relaying mail, not deciding a role, and it
ends with 0133. What a sign-in through Google does here is not established (0133 §1).

**The owner role.**

- Until #1137, `POST …/members` accepted `role: 'owner'` from an admin, and acceptance keeps the
  invited role, while the PATCH route refused the same grant (`grantsOwnerWithoutPermission`).
  The Team page disables the owner option for an admin, so it took a direct API call. Fixed
  in #1137, merged 2026-09-24: the invite route applies the same check before it touches the
  database and answers 403.
- The last-owner guards (`demotesLastOwner`, `removesLastOwner`) count every owner row. The count
  in `members.ts` filters on the organisation and the role, not on the status, so an invited or a
  declined owner row counts. The operator's script already counts only active owners
  (`other_owners` in `apps/api/src/scripts/operator.ts`). The count and the write are separate
  transactions.
- Neither PATCH nor DELETE compares the caller's role with the target's. An admin may demote or
  remove an owner whenever the count reads two or more.

Together: an organisation can be left with no active owner, and the owner-only routes can then
only be reached through the database.

**What the web app hides.** Only the billing link (`Layout.tsx`), `Billing.tsx`, `Tenants.tsx`
and `Decisions.tsx` read the role. Delete on the migrations list (`Mappings.tsx`), remove and
replace on `Connections.tsx`, and the controls on deletions, moves, failures, sharing, finish,
verify and the wizard are shown to every role.

**What the review found that this plan does not take on, and why.**

- The review's claim that household members see each other's item names *"contrary to ADR-0035
  §5"* was only partly confirmed. ADR-0035 decides that people being migrated get links, not
  accounts, and that signed-in members see the whole organisation. What survives is narrower:
  §5 says *"The admin's board shows a classified error"*, and the failures page shows the verbatim
  error under the category, as 0110 T3 chose. See *Not in this plan*.
- The privacy policy does not say who in an organisation sees which migration data, and §4.2
  leaves out display names and stored error text. That was partly confirmed, and it goes to 0139.

## 2. The owner's decisions (2026-09-24)

Each decision gives the question in plain words, then the answer as given, typos included. Where
an answer needed a reading, the reading is stated.

**D1 — who is let in.** *What may a member and a viewer do, and should only owners and admins
invite?* — *"I am the gate for letting people in the test."* *A tester stack separate from CI and
the nightly gate, reachable from the internet?* — *"Yes, but its a controlled rest. I Let people
in and support them. Max 10/20 people"* ("rest" is read as "test"). *The Google client is in
Testing, so tokens expire after about seven days* — *"I add people, controlled small test
Group."*

The tester stack is `ownpace-live`, beside the OTA stack, on the production names (0132 D-new).
So the owner decides which organisations exist in the alpha, one access request at a time (0131
D2). The answer does not say what a second person inside a tester's organisation may do, and the
product does not route that person through the owner (§1). §4 explains the gap, and T0 asks the
owner to close it.

**D2 — an explanation, then advice.** *Roles do not restrict writes: a viewer can delete and
change migrations. What should happen?* — *"Explain risk and advice. Are permissions not
implemented?"* The answer is in the status block and §1, the risk and the advice in §4. The
advice waits on the owner (T0, open questions 1 to 3).

**D3 — the alpha is small, free and Dutch.** *What is the test: free or paid, for how many
people, how long, in which language?* — *"Free and invite only. 10 to 20 people max. Dutch."* So
every new sentence in this plan (T5's and T7's refusals, the role descriptions) is written in
Dutch and English. And since nothing is charged, the part of the risk that is about cost (start,
a new data type) waits for the end of the alpha.

## 3. What each task does

### T0 — the alpha rule for a second person (owner)

The owner chooses one of the options in open question 1, and the alpha conditions (0139) carry
the sentence. A draft, Dutch first:

- NL: *"Nodig tijdens de Alpha niemand anders uit in uw organisatie. Wil iemand een verhuizing
  volgen, stuur dan de voortgangslink van die verhuizing: die toont aantallen en status, nooit de
  inhoud. Nodigt u toch iemand uit, geef die persoon dan de rol beheerder, en weet dat een
  beheerder alles kan wat u kunt, behalve de organisatie sluiten of heropenen, het toepassen van
  verwijderingen of het automatisch toepassen van verplaatsingen aan- of uitzetten, en iemand
  eigenaar maken."*
- EN: *"During the Alpha, do not invite anyone else into your organisation. If somebody wants to
  follow a migration, send them that migration's progress link: it shows counts and states, never
  content. If you do invite someone, invite them as an admin, and know that an admin can do
  everything you can except close or reopen the organisation, turn applying deletions or
  auto-applying relocations on or off, and make somebody an owner."*

**Answered 2026-09-28: (b)**, *"6. The Roles (0137 T0): b"*. The draft above is the alpha
conditions' §8 (0139 T2, `site/legal/alpha.nl.md`), reworded the same day: *alfa* and
*verhuizing*, the product's and the legal texts' words; the role given to the person invited,
which *"doe dat dan als beheerder"* left open; and the last clause, checked against the code when
T7 was built, which reads *"behalve de organisatie sluiten of heropenen,
het toepassen van verwijderingen of het automatisch toepassen van verplaatsingen aan- of
uitzetten en iemand eigenaar maken"* / *"except close or reopen the organisation, turn applying
deletions or auto-applying relocations on or off, and make somebody an owner"*: the Team page's
line says that, and the Status block gives the routes.

"Voortgangslink" and "progress link" are the product's own words (`viewLink.title`:
*"Voortgangslinks"*, *"Progress links"*). The progress link is 0122's: `GET /api/view/:link`
answers with counts and states, and never with the provider's error text. It is issued from the
migration's page by an owner or admin.

### T1 — the role matrix, written down

An amendment to ADR-0035 (`## Amendment, <date>: what each role may do`), plus an operative-rule
bullet amended in place and `OPERATIVE.md` regenerated with
`node scripts/adr-operative.mjs --write`. It defines what ADR-0035 §1 only names: *"`member` to
mean a person who can sign in with limited rights"*. The README index row for ADR-0035 says it
was amended.

The proposal, for the owner to confirm or change (open questions 2 and 3):

| Act | Routes (under `/api`) | Today | Proposed |
|---|---|---|---|
| Close, reopen or delete the organisation | `tenants/:id` DELETE, `…/close`, `…/reopen` | owner | owner |
| Allow deletions on a migration | `PATCH migrations/:id/apply-deletions` | owner | owner |
| Grant the owner role; change or remove an owner | members POST, PATCH, DELETE | owner (grant since #1137; change or removal since 0137 T3 (c)) | owner (T3) |
| Remove from the target | `…/deletions/:hash/apply`, `…/moves/:hash/apply` | every role, once allowed | owner |
| End a migration over unresolved failures | `…/finish?force=true` | every role | owner |
| Delete a migration | `DELETE migrations/:id` | every role | owner |
| Change a migration | `POST migrations`, `PUT …/:id`, `…/start`, `…/domains`, `…/cutover`, `…/finish` | every role | owner, admin |
| Connections and consent | `connections` POST, `…/:id/test`, `…/:id/credentials`, DELETE; the three `…/authorize`; the four probes | every role | owner, admin |
| Sharing | `…/sharing/rescan`, `…/:grantId/decision`, `…/apply-all`, `…/apply-folder`, `…/announce` | every role | owner, admin |
| Decide about an item | keep a deletion or a move, accept a failure for good (one item, or a group through `POST …/failures`) | every role | owner, admin |
| Check and keep going | `…/sync`, `…/discover`, `…/verify/start`, `…/confirm`, retry a failure (one or a group), `PUT setup/…` | every role | owner, admin, and member (open question 2) |
| Links, decisions, organisation settings, members, billing | as today | owner, admin | owner, admin |
| Report a problem | `POST problem-reports` | every role | every role |
| Read | every GET except billing's six | every role | every role |
| Create an organisation | `POST tenants` | answers 501 | on the guard's allowlist, with its reason |

Three routes carry a lighter and a heavier act: `finish` with and without `force`, and both
failure routes, `failures/:hash/:action` and the group action `POST …/failures`, each with
`retry` and `accept`. For those, the heavier half is checked in the handler, with the same
helper, and T6 tests both halves.

The matrix also narrows who can make the server reach a host that somebody typed. The probes and
the connection test become owner and admin only. That is not a fix for 0136, only a smaller set of
people who can trigger it.

### T2 — every write route names its roles

**The constants.** In `apps/api/src/middleware/auth.ts`, or a small module beside it, one named
constant per row group of T1: for example `ownerOnly`, `operates` (owner, admin) and `keepsGoing`
(owner, admin, and member if the answer to open question 2 is (b)), each `requireRole(...)`.
Billing's `requireBillingWrite` and links' `MAY_ISSUE` become aliases or stay, as long as the
guard knows them. Each of the 36 routes in §1 gets the constant its row names, after
`authenticate`, except the two the guard allowlists below.

**The guard.** `scripts/a-write-that-says-who-may-make-it.unit.test.ts`, in the style of
`apps/api/src/openapi-spec.unit.test.ts`, which already reads every router's routes from source
and checks its table of mounts against `index.ts`. It:

1. reads every `router.post|put|patch|delete(` under `apps/api/src/routes`, with its middleware
   up to the handler;
2. fails when a route that carries `authenticate` names none of the role constants, unless the
   route is on an allowlist with a reason (`POST /api/problem-reports`: every role may report;
   `POST /api/tenants`: 501);
3. holds T1's table as data and fails when a route's constant differs from its row, or when a
   row names a route that no longer exists;
4. checks the ADR amendment's table against the same data, as `scripts/adr-operative.unit.test.ts`
   does for operative rules, so the document cannot drift from the code.

On today's tree it fails and names the 34 routes of the 36 that are not on the allowlist. After
T2, removing any one constant turns it red. Because it is in `scripts/`,
`node scripts/lessons.mjs --write` indexes it in `docs/LESSONS.md` under the route files it
constrains, so the next person editing `connections.ts` finds the rule.

T2 and T6 are one PR: the gate without the tests is unproven, and the tests without the gate fail.

### T3 — the owner role is guarded on every door

- **(a) An admin cannot invite as owner.** ✅ Done in #1137, merged 2026-09-24: the invite
  route applies `grantsOwnerWithoutPermission` before it touches the database, and
  `members.integration.test.ts` has *"refuses an admin inviting an owner (no self-escalation)"*,
  which expects 403 and no row. The commit records that the old route answered 201.
- **(b) The last-owner guard counts active owners only.** The count adds
  `status = 'active'`, as `operator.ts` already does. The guard applies only when the target is
  itself an active owner, so an owner can still withdraw a pending owner invitation. The count
  and the write run in one `withTenantDb` transaction, with the owner rows locked
  (`SELECT … FOR UPDATE`), so two demotions at once cannot both pass. The helpers in
  `member-guards.ts` change their inputs, so their unit tests change with them.
- **(c) An admin cannot demote or remove an owner** (T1's row). One more pure helper in
  `member-guards.ts`, applied in PATCH and DELETE.

**Decided 2026-10-04: (b) and (c) together.** Asked *"0137 T3 is still 'Proposed'. What should
I build?"*, the owner answered *"(b) and (c) together (Recommended)"*, described as: *"(b) The
last-owner guard counts active owners only, in one locked transaction, so a pending or declined
invitation never counts and two demotions at once cannot both pass. (c) Only an owner can demote
or remove an owner; an admin gets a 403. An owner can still withdraw a pending owner
invitation."* The option not chosen was *"(b) only"*. Built on branch
`claude/ownpace-public-readiness-y7orc6-the-owner-guarded-on-every-door`, not merged; the Status block says what was proved.

Who is an owner, for (c) and for granting owner, is read from the same locked rows, not from the
role `authenticate` read before the lock (review of 2026-10-04). So an owner demoted or removed
while their request waited is refused as an admin is, and two demotions at once cannot both pass
with three owners either. DELETE's last-owner refusal is then reached by no request: it stays as
defence in depth. An admin withdrawing an invitation as owner gets 403 (on `main`, 204). The
owner confirmed that reading of (c) on 2026-10-04 (open question 5: *"no"*).

Guards, in `members.integration.test.ts`. These fail on today's tree: demoting the only active
owner while an owner invitation is pending answers 400 (today 200); the same with a declined owner
row; an admin's PATCH and DELETE on an owner answer 403 (today 200 and 204 whenever the count reads
two). One more case passes today and must keep passing: withdrawing a pending owner invitation
with one active owner answers 204. It is what stops (b) from counting too little.

The file warns today that seeding a second owner row *"would break the last-owner guard tests"*,
and the case #1137 added avoids an owner-invites-owner case for the same reason.
After (b) an invited or declined owner row no longer counts, so it no longer breaks them, and the
suite should prove that with an owner-invites-owner case beside the last-owner cases.

### T4 — who deleted it, who replaced the password, who prepared the cutover

An `audit_log` row, with `actor = req.userId`, written in the same transaction as the act:

| Act | Action | Detail |
|---|---|---|
| Delete a migration | `mapping.deleted` | the mapping id (as `mappingId`) and its status before |
| Replace a connection's credentials | `connection.credentials_replaced` | connection id, side, kind, whether the new account was stored, and whether another address or tenant typed for it was |
| Delete a connection | `connection.deleted` | connection id, side, kind |
| Prepare a cutover | `cutover.preparation_requested` | the mapping id (as `mappingId`), the run id, and whether it revoked an approval |

No address, user name or password goes in `detail`. The mapping id goes under `mappingId`,
because that is the key the operator's log view (`support_log`, managed migration 0025) reads to
link a row to its migration. `audit_log` has no foreign key to the mapping and is not pruned
(0042's own reasoning), so the delete row outlives the cascade it describes. The operator's log
page shows the actor and the action (0129 T2), so *"who deleted my migration"* can be answered
without a database query.

Proposed with it, for the owner to confirm (open question 4): the same for membership:
`member.invited`, `member.role_changed`, `member.removed`. The Team page's removal writes
`member.removed` since 2026-09-29, for 0135 T8 rather than for this task: the removal deletes the
member row, and the record is what keeps the daily run from removing a used sign-in account as one
nobody let in. Its detail is `memberId`, `userId`, `role`, `status` and `via`, with no address.
`member.invited` and `member.role_changed` are still proposed.

Guard: one integration case per act, in the suites that already drive those routes
(`migrations.integration.test.ts`, `connection-delete-revokes.integration.test.ts` and the
connections suites), each asserting exactly one row with the action and the caller's subject as
actor. Each finds zero rows today.

### T5 — the web app shows a viewer no button it cannot press

One table in the web app, `can(act, role)`, with the rows of T1, used by every page with a
write control: Mappings (delete), Connections (remove, replace), CreateMapping, Deletions, Moves,
Failures, Sharing, Finish, Verify and the migration page's controls. A control the role may not
use is not shown. Where a whole panel would be empty, one sentence says who can act, in Dutch and
English. The server's refusal still renders verbatim if a control slips through. The table does
not replace T2.

The role comes from `GET /api/me` (`apps/api/src/routes/me.ts`), which reads the caller's active
memberships. The web app takes it through `apps/web/src/services/session.ts`, as the Team and
Billing pages already do.

Guard: a web unit test that renders each page as a viewer and finds none of the write controls
(it fails today on `Mappings.tsx` and `Connections.tsx`), and a test that compares `can()`'s table
with T2's data by reading the API's file as text. The web app does not import the API.

### T6 — a viewer and a member are refused, and a test says so

A table-driven integration suite over T2's data. For every write that is not open to every role,
a request as `viewer` answers 403 and leaves the database as it was, and so does one as
`member`, except on the member rows. One allowed role is shown to succeed. A route added to T2's
table is covered without a new test.

`migrations.integration.test.ts` seeds its user as `owner`, and keeps one `member` case that now
expects 403 for delete. `docs/rls-guide.md`, which cites only *"the apply-flag suite proves
role-from-row"*, names the new suite.

### T7 — until T2 lands: nobody is invited or moved below admin

The stopgap, if the first invitation goes out before T2 and T6 are merged.

- `InviteMemberSchema` and `UpdateMemberRoleSchema` in `members.ts` accept `owner` and `admin`.
  Anything else is a 400 with one sentence: *"Tijdens de Alpha kan iemand alleen eigenaar of
  beheerder zijn."* / *"During the Alpha, a person can only be an owner or an admin."*
- The Team page offers owner and admin, defaults to admin, and says in one line what an admin can
  do.
- Rows that already hold `member` or `viewer` are listed before the first invitation, on
  `ownpace-live`. It is a fresh stack brought up without the demo (0132 T1b, T5), so there should
  be none.

Guard: an owner inviting a `viewer` gets 400 and no row (today 201), and a web test finds no
`viewer` or `member` option in the role select. T2's PR widens the schemas again and replaces
these tests with T6's.

**Built 2026-09-28**, on branch `claude/ownpace-public-readiness-y7orc6-an-owner-or-an-admin-for-the-alpha`,
not merged (the Status block). The third bullet is `./deploy/compose/operator.sh check
role-below-admin`, which exits 1 while any such row exists.

## 4. Explaining the risk (D2)

**When it matters.** Only when a tester's organisation has a second signed-in person. A tester
who invites nobody is the organisation's only member, and as its owner may do everything anyway.
Nothing here reaches across organisations: row-level security keeps each organisation to its own
rows, and the role comes from the database, not the token (§1).

**What the second person can do, whatever role they were given.** Everything in §1's list. The
two that matter most:

- **Replace the target's credentials.** Suppose a family migrates to its own Nextcloud, and the
  second person has an account on the same server. They replace the target connection's user
  name and password with their own. The probe passes, because it is a real account on the same
  server. From the next pass on, the migrated person's files, calendars and contacts are copied
  into the second person's account. The audit log gains one `connection.qualified` row with the
  second person as actor, the same row a Test press writes, and nothing in it says the account
  changed. The migration looks healthy.
- **Delete a migration.** The migration, its ledger and its apply receipts are gone. The copies
  already at the target stay, but the record of what was copied and what was decided goes with the
  ledger. Nobody can see who did it.

Preparing a cutover can revoke an approval but cannot switch a mail domain, because execution is
the operator's step. Applying a deletion needs the owner to have allowed deletions first. Start
and a new data type would cost money, but not during the alpha.

**Why the role name makes it worse.** The Team page offers *Kijker* (viewer), says a member or
viewer's role is *"alleen-lezen"*, and defaults an invitation to *Lid* (member). A tester who
picks "viewer" for a family member believes they gave read-only access. They gave the power to
repoint the target.

**Why "I am the gate" does not cover it.** The owner decides who gets an organisation. After
that, the tester invites whom they like: no mail goes out, the invitee registers at the identity
provider on their own, and accepts. The access queue never sees them. For now the owner passes on
the invitee's verification code (§1), but that is relaying mail, not deciding what the person may
do, and it stops when 0133 lands. The owner stays the gate for the alpha. The tester is the gate
for their own organisation, and today the role they choose limits almost nothing that person can
do to a migration or a connection.

**The advice.**

1. **Before the first invitation:** testers add nobody, and anyone who wants to follow a
   migration gets its progress link (T0). This is what ADR-0035 already says the product is: *"A
   family is one account and three mappings."* The progress link was built for it (0122).
2. **In the product, at the same time:** T7, so that a tester who invites somebody anyway can
   only choose a role whose name tells the truth. With T3 (a), merged in #1137, an admin cannot
   make somebody owner.
3. **During the alpha:** T1 (the owner confirms the matrix), then T2 with T6 in one PR, then T3
   (b) and (c), T4 and T5. T2's PR undoes T7.

Waiting for T2 and T6 before the first invitation is safe too, but T2 changes 34 routes and
needs the owner's matrix first. Advice 1 and 2 do not restrict an admin. What they do is leave no
role whose name promises less than it allows. A second person then exists only if a tester
chooses to give them everything except closing or deleting the organisation, allowing deletions
and making somebody owner. For at most 20 organisations, each meant to have one person, that is
enough for the alpha, at a fraction of T2's work.

## 5. Order

T0 and T7 before the first invitation; T3 (a) is already on `main` (#1137). Then T1,
because T2's constants are its rows. Then T2 and T6 together, which undo T7. T3 (b) and (c) can go
with them or right after, since they touch the same suite. T4 is independent and small. T5 goes
last, because it mirrors T2's table.

## Not in this plan

- **Which errors an owner or admin sees.** ADR-0035 §5 says the admin's board shows a classified
  error. The failures page shows the verbatim `lastError` under the category (0110 T3's choice),
  so a migrated person's folder or file name can reach the organisation's owner. In the alpha the
  owner usually is the migrated person. This is a decision between two recorded choices, not an
  access-control gap, and it is left for a later plan. *(2026-12-24: decided and built, in ADR-0035,
  decision 5. For an account that a person connected through their own link the organisation reads a
  category, a reference and counts, and no name from the account; the queues that it decides on name
  their items.)*
- **The privacy policy on who in an organisation sees what**, and §4.2's missing display names
  and stored error text: 0139.
- **A family member's permission for a password-type connection** (a checkbox and an audit row):
  0139, with the lawyer's pass.
- **Refusing internal hosts**: 0136. T1 only narrows who can trigger the probes.
- **Organisation roles at the identity provider.** Ownpace reads the role from `tenant_member`,
  and 0135 keeps it that way.

## Open questions

1. **The alpha rule for a second person (T0).** **Answered 2026-09-28: (b)**, *"6. The Roles
   (0137 T0): b"*. T7 is built (the Status block).
   - **(a)** Testers add nobody, and progress links are for anyone who wants to watch. The
     conditions say so. The product does not enforce it.
   - **(b)** (a) and T7: if a tester invites somebody anyway, the product offers owner and admin
     only. *Recommended.* It matches 0131 T5's row for this plan.
   - **(c)** T2 and T6 are built and merged before the first invitation. Safe, and slower.
   - **(d)** No invitations at all during the alpha, so every person passes the access queue
     (0131 open question 6 (b)). Then T7 is not needed and T0's sentence is one line. Nothing in
     the code switches invitations off today, so this is a small change of its own, and it rules
     out a family or a small office trying the service together.
2. **What may a member do that a viewer may not (T1)?**
   - **(a)** Nothing. Both only read and report a problem. Then the Team page should offer one of
     the two, not both.
   - **(b)** A member may also check and keep a migration going as it is configured: sync now,
     discover, verify, confirm, retry a failed item, tick a setup step. Nothing that removes,
     repoints, takes a slot, or mails anyone. *Recommended*, because the product already shows
     two names and (b) is the smallest difference that is useful.
3. **The owner-only acts (T1).** Today: close, reopen and delete the organisation, and allow
   deletions. Proposed in addition: apply a deletion or a move, finish over unresolved failures,
   delete a migration, and change or remove an owner. *Recommended:* yes to all of them.
   Preparing a cutover stays owner and admin, since executing it is the operator's step. The
   owner may prefer owner only. Changing or removing an owner was decided on its own on 2026-10-04,
   with T3 (c).
4. **Membership changes in the audit log (T4)?** ✅ **Answered 2026-12-23: yes.** The owner:
   *"3: yes"*. Invitations, role changes and removals were not recorded. *Recommended:* yes, in
   the same PR as T4. T4 merged without them on 2026-10-21 (#1648), so the yes is a pull request
   of its own, built on 2026-12-22 (Status).
   Removals are recorded as `member.removed` since 2026-09-29 (0135 T8, §3 T4).
5. **May an admin withdraw an invitation as owner (T3 (c))?** ✅ **Answered 2026-10-04: (a).**
   The owner: *"0137, open question 5: no"*. Asked after the build, because the owner's answer
   on T3 said an owner can still withdraw one, and not whether an admin may.
   - **(a)** No: 403. The invitation is a grant an owner made, so only an owner undoes it.
     *Built* on T3's branch.
   - **(b)** Yes: 204, as on `main`. An invitation is not an owner yet, and withdrawing it takes
     power from nobody. Then PATCH should let an admin change one too, and the Team page should
     offer an admin the role select and Remove on an invitation as owner again.
