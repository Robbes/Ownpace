# Workplan 0125 — Config a migration can revise

> **In one line:** Revising a live migration's config (`config-revision.ts`): managed's `nativeFilePolicy` edit form, the appliance's boot-time `revision_state` check, the `policy_refused` failure category, adding a data type, a switched-off data type shown as `stopped`, and the schedule changed on the migration page.

## Status — 2027-01-02 (update this block at the end of every session)

**2027-01-02: five failures are five in a row (T9).** The tries of an item were counted over all the time of a migration. A
copy that is written from the same item of the old account ends the run now, and its park with it.

**2026-12-24: the source's account and its tenant are refused in words (0108 T8 (e); merged in
#2514).** The route answered 200 with a `sourceConfig.username`, `userId` or `tenantId` it was sent,
and stored none of them, as it had with the name and the folders before. T1's table has
`source.account` and `source.tenantId` now: refused whether or not anything was copied, since both
belong to the saved account, which other migrations may share, and naming the *Accounts* page, where
they are put right. Neither is in what the appliance compares at boot (`revisionSnapshotOf`): no
snapshot stored before has them, so its first boot would have refused every running migration. So a
changed `source.user` in a mapping file is still not noticed there, as it was not before.

**2026-10-04: the name and the source root folder written by the update route (0153 open question
5, item 4).** The route wrote neither: a `name` was answered 200 and dropped, `rootFolderId` was
refused on every migration, and Dropbox's `rootPath` was dropped. T1's table now answers
`source.rootFolderId` with what it knows of the ledger (`RevisionFacts.copiedAnything`): a
migration with no item may still choose its folder, and one with an item, or a caller that cannot
say (the appliance's comparison), is refused as before. 0153 records the build.

**2026-09-28: T8, the schedule changed on the migration page, BUILT (the owner's (c)).** The
owner asked whether his hourly Dropbox migration could run every 15 minutes, and it could not: the
update route did not write a schedule, so a cadence was fixed when the migration was made, although
T1's table had always permitted the change. Of the three ways out he chose (c). §11 has the
detail.

- **The route** takes `syncConfig.schedule`, refuses one the tick cannot read in create's words
  (one function for both doors), puts it to `mayRevise`, and stores it. The tick reads the row
  on every firing, so the next pass follows it.
- **The panel** is on the migration page, under the export format: the wizard's four cadences
  through the wizard's own control, the one in force selected, and a line instead of a selection
  for a migration holding none of the four.
- **Two defects on the way.** The update body parsed to a `syncConfig` claiming email on every
  save, because zod 4 applies create's `domains` default inside `.partial()`. And the wizard said
  *"Six times per day"* for a schedule that runs four times.

**2026-09-26: the export-format key will carry Dropbox Paper docs too (0150 D7).** Workplan 0150
reuses `nativeFilePolicies` with a `paper` kind rather than adding a Dropbox key. So when 0150 T3
is built, the may-change row for `source.nativeFilePolicy` widens its wording to name Paper docs:
§3's `sourceConfig.nativeFilePolicy` row, and the consequence in `config-revision.ts`, which says
*"Every Google document whose format changes"*. 0150 T3 (c) carries the change. The verdict,
*may change*, stays as T1 decided it. None of it is built yet.

**2026-09-23, later still: T7 is BUILT, all three steps.** A switched-off data type with copies is
`stopped` (migration 0057 widens the state CHECK), and `skipped` keeps its meaning: switched off
with nothing copied.

- **The word, in one statement.** `markSwitchedOff` counts the data type's items in the same
  statement that writes its state, from the same list `itemsSynced` counts (`copied`, `updated`,
  `skipped`), so the startup line and the status page give one number. It replaces `markSkipped`;
  there is no longer a way to write `skipped` over copies.
- **(1) The startup line.** `recordSwitchedOff` runs for every migration that is not `done`, before
  it is scheduled, and the appliance says one line per stopped data type: *"acme-mail:
  domains.calendar is switched off. Its 412 copies stay on the target and no longer follow the
  source; switching it back on continues where it stopped."* It writes the state too, so the page
  is right from boot rather than from the next pass, and a data type switched back on is `pending`
  at once rather than `stopped` until its pass. A finished migration is left as it was.
- **(2) The status.** Every pass records the same thing through `runAllDomains`. The progress strip
  keeps a stopped data type's line (a `skipped` one still has none), in yellow, with its count and
  *"Switched off: these copies stay, but no longer follow the source."* The completion report
  names it apart from a data type nobody selected.
- **(3) Finish.** Step 3, *Run one final pass*, names each stopped data type: *"Calendar is stopped
  and not in this pass: its 412 copies stay as they were."* Both modes of the checklist read it;
  per mapping, from whichever payload the edition serves (`fetchMappingDomains`), and a failed read
  says so rather than reading as none.
- **Proved** against real Postgres on PGlite: the store (which items count, the upsert, switching
  back on), and the appliance booted twice with the ledger edited between, for the line, the status,
  switching back on and a finished migration. Managed writes no `stopped` yet; that is 0128 T4.

**2026-09-23, later: the appliance's switched-off data type is DECIDED: said, not refused (T7).**
The owner: *"yes, don't refuse but do the 3 steps that you proposed"*. A boot refusal would stop
every migration on the appliance, and its web page, over a change that loses nothing and can be
undone. What was wrong is that it was silent: a switched-off data type showed `SKIPPED`, the same
word as one the migration never had. T7 is the three steps that say it. §10.

**2026-09-23: T6, a running migration may GAIN a data type (owner decision).** The day Google
Tasks became a face of a Google account (0126), the owner reconnected with Tasks ticked and his
running migration had no way to take them: `scope_selection` was written once, at creation. A
second migration between the same two accounts is refused (migration 0022), and deleting and
recreating would have adopted everything already copied. His answer to *"add a kind to a running
migration?"*: **yes**. Adding only, §10. `kindChoices` in `shared` decides, per data type, on,
addable, or refused and why; the migration page shows that list and `POST …/domains` accepts
exactly what it calls addable.

**2026-09-19, later: T2 is built — the appliance now has something to compare against.**
The owner picked **A** (2026-09-19): persist the revision-relevant fields at boot and compare on
the next one. The cheaper option needs no migration and cannot see a source or target TYPE change
at all — it would guard the cheap case and leave the dangerous one open, which is close to the
shape this plan is about.

- **Migration 0054** adds `mailbox_mapping.revision_state`, one jsonb keyed by the dotted paths
  `mayRevise` already speaks, so the snapshot and the rule that judges it are one vocabulary and
  cannot drift into needing a translation. A column rather than a table: this IS a fact about the
  mapping, it is one row per mapping either way.
- **`compareRevision` and `revisionSnapshotOf` in `shared`**, called by the appliance. Hard rule
  5: a refusal the appliance invents is one that can disagree with managed's, and the way that
  happens is a second table.
- **NULL means the first boot since this shipped, and it RECORDS.** Not "nothing changed" — an
  appliance upgrading into the column has a live migration and no snapshot, and refusing it on a
  comparison that was never made is hard rule 9's exact confusion. `compareRevision` answers
  `firstRecord` and refuses nothing *by construction*, not by a caller remembering to check.
- **Absent is a value.** Dropping `source.rootFolderId` widens the scope to the whole account —
  the change T1 refuses — so present→absent and absent→present both count. The export policy is
  snapshotted EFFECTIVE (absent means `refuse` to the engine), or the first operator to spell the
  default out in their own file would be told their config changed.
- **It throws at boot**, like `assertMappingPattern` beside it: the appliance's own vocabulary for
  "this config cannot run". Starting anyway with that one mapping skipped is how somebody ends up
  with half a migration and no idea which half. The message carries T1's reason verbatim, both
  values, and the two ways out.

The guard order matters and is pinned: the check runs after the row exists and **before** anything
is discovered or scheduled, and the snapshot is written **after** the refusal check — writing
first would overwrite the evidence with the values being refused, and the next boot would find
them agreeing with themselves. Six mutations, each reverting one of those decisions, each red.

**2026-09-19, last: T5 is whole — the save says how many, or says nothing about how many.**
§7 asked the change to report *"21 items were refused under the old policy"* and the panel shipped
that sentence without its number, because nothing on the detail payload carries failures by
category. It is counted from the failures queue instead — the same one the Failures screen reads,
under the same query key, so the two share a cache rather than each holding their own idea of it.

Three things this had to get right, and each is a guard:

- **It is not read on a normal page load.** The number is part of what a SAVE reports, so the
  query is enabled only once one has landed. Opening the migration page costs nothing.
- **A count nobody took never reads as a count of nothing.** `refusedByPolicy` answers `undefined`
  for "did not ask, or could not" and `0` for "asked, and there are none"; the sentence keeps its
  number-free wording for both, and only a KNOWN count above zero puts a number on screen. Hard
  rule 9, in the one spot on this panel where a silence could pass for an all-clear.
- **Zero is not an all-clear either.** The link to Failures stays whatever the count says,
  because the owner's own thirty read `unknown` until they are next attempted (the practical note
  below) — a zero here would be a true count of a category, not a promise that nothing is waiting.

Proved by mutation: defaulting a missing queue to zero, printing the number at zero, counting only
the rows waiting on a decision, reading the queue on every load, and dropping the counted wording
each redden a guard.

**2026-09-18, last: T3's FORM is built, and the door in front of the whole plan was shut.**
The panel is on the migration's own page: the policy in force, the wizard's chooser, T1's
consequence before the press, and a 409 rendered as the reasons it carries. Three things were
found on the way, and the first is the one worth reading:

**`UpdateMappingSchema` was `CreateMappingBase.partial()`, and `.partial()` is SHALLOW.**
`sourceConfig` became optional; the object inside it stayed as strict as create's, where
`username` is required. So a body proposing only an export policy — the thing twenty-one of the
owner's files tell him to go and set — was answered `400 Validation error: sourceConfig.username`,
and so was a body proposing a new root folder. **Everything T1 and T3 shipped sat behind that
400**: the refusal written to say *"items already copied would sit outside the new folder"* had
never once fired for the case it exists to catch, and could not. Hard rule 9 twice over — the
caller is told the wrong reason, and a refusal nothing can reach is not a refusal anybody should
trust. Its own comment said a partial body "may legitimately omit" fields; that is now true of
the nested objects too, which is what it always meant. Create is untouched and guarded.

**`MaskedConfigSchema` did not name `nativeFilePolicy`, and `z.object` strips what it does not
name.** #1005 changed the detail route to answer the mapping's own merged override *"precisely so
a screen could show the current value"* — and the client threw it away one line after it arrived.
From a component's side that is indistinguishable from a migration with no policy at all: the
wire was right, the schema was silent, and nothing was red. It surfaces only when somebody
finally builds the screen.

**The chooser moved out of the wizard rather than being copied into the panel.** Two `<select>`s
saying different things about somebody's Docs is this plan's own defect one level up, so there is
one `NativeFilePolicyChooser` and both arrivals render it, with guards holding its options against
the measured coverage table and against the parser both editions validate with.

**And one guard of mine was vacuous, twice over.** The panel asserted a 409 does not also claim a
save; the mutation passed, because `saved` is only set after a successful await and a compound
render condition guarded it as well. The condition was unreachable — a branch nothing can execute
is a branch nothing can prove, the same finding as T4's `hasAWayOut` — so it is gone, and the claim
is held by the sequence that actually happens instead: a refusal, then a press that fixes it, and
the old reasons must not still be on screen under a line saying it saved.

**2026-09-18, later still: T1 and T3 built, and §5 was wrong about the cost.** It said managed's
edit path meant "writing across `mailbox` / `connection` / `scope_selection` in one transaction".
For the field this plan exists for, it does not. `nativeFilePolicy` is a PER-MAPPING override in
`mailbox_mapping.source_config_override` — `sourceConfigOverride()` builds it at create, and the
column's own comment says why it exists: *"a shared connection cannot answer something that is
true of one mapping only."* So the PUT handler's note is true of a connection's server and
credentials and false of the override fields, and changing the export policy is a merge into one
jsonb column in the transaction that was already there. That also settles a question §3 left
open: the override is per mapping, so a change cannot reach another migration sharing the same
Google connection.

T1's two "needs a decision" rows are both **refused**, and the asymmetry is the argument:
permitting a change that orphans copied items is irreversible for the person it happens to, and
loosening a rule later is a line in a table. Neither refusal claims the change is impossible —
each says this product will not do it to a ledger that already holds items, and names the way
round it. T2 is untouched and §4 needs a decision first (see there). T5 untouched.

**2026-09-18, later: T4 built.** `policy_refused` is the ninth category, and the mechanism beside
it is the half worth reading: an error may now STATE its category, and a stated one beats a
matched one. §6 predicted both; one thing in it turned out to be wrong and the correction is
recorded there — the refinement that would only call it `policy_refused` when another policy is
measured stable **cannot fire**, because the three branches that reach it are all below the
`EXPORTABLE_NATIVE_TYPES` guard and every exportable type has two stable policies. A branch
nothing can execute is a branch no test can prove, so the claim is held by a guard over the
measurement table instead: add a Google type with nothing measured and it goes red, naming the
type. T1, T2, T3 and T5 are untouched.

**2026-09-18: opened.** The owner's live Google migration refused thirty files, and reading why
found three defects stacked on one another. The third is the one that shapes this plan, and it
is his: the two editions **disagree about whether a setting can change**, which is precisely
what hard rule 5 forbids about what a setting can *mean*.

| Task | Status | Notes |
|---|---|---|
| T1 What may change, and what it costs | ✅ Done — §3 | `config-revision.ts` in `shared`, called by both editions. A verdict per field, each refusal naming what to do instead; the export policy carries its consequence rather than hiding it. |
| T2 The appliance honours it at load | ✅ Done — §4 | **Owner picked A, 2026-09-19**: migration 0054's `revision_state` snapshot, `compareRevision` in `shared` called by the appliance at boot, refusing what T1 refuses before anything is discovered or scheduled. NULL = first boot, which RECORDS rather than refuses. Was: **Blocked on a decision, not on work.** The appliance keeps no copy of its previous config — `ensureMappingRecords` persists the tenant, the mapping id, source/target user and pattern, and nothing else — so there is nothing to compare a boot against. §4 |
| T3 Managed's edit path | ✅ Done — §5 | The route applies the export policy and refuses what T1 refuses, all at once; **the form is on the migration's page**, and the update body is partial all the way down so a revision can reach the rule at all. |
| T4 `policy_refused`, and an error that carries its own category | ✅ Done — §6 | Ninth category, migration 0051 (COMMENT only, as 0048 predicted). `NativeFileRefused` states its category; `classifyFailure` prefers a stated one. The owner's thirty split 21/9 the next time they are attempted. |
| T5 What happens to items refused under the old policy | ✅ Done — §7 | **Offered**, never automatic: a save says the already-refused stay refused and links to the group press, which `resolveFailureGroup` already clears `parkedAt` for. **The count landed 2026-09-19**, read from the failures queue only once a save has landed, and shown only when it is known and above zero — `undefined` (could not ask) and `0` (asked, none) both keep the number-free sentence and the link. |
| T6 A running migration gains a data type | ✅ Done — §10 | **Owner, 2026-09-23: yes, add-only.** `kind-addition.ts` in `shared`: `kindChoices` (on / addable / refused with a reason) and `kindAdditionRefusal`, read by the detail route, the new `POST /api/migrations/:id/domains` and the migration page's panel, so the three cannot disagree. One transaction: the scope row, `updated_at` (the next preflight counts afresh), and for a running migration the new path's slot, only its own. The appliance is unchanged; the owner's answer to §10's question is T7. |
| T7 A switched-off data type is said, not refused | ✅ Done — §10 | **Owner, 2026-09-23: don't refuse; do the three steps.** (1) At startup, one line per switched-off data type that has copies: how many stay, that they no longer follow the source, and that switching it back on continues where it stopped. (2) Status says `stopped`, with that count, where `markSkipped` (`runAllDomains`) says `SKIPPED` today, so it no longer reads like a data type the migration never had. (3) The Finish checklist names a stopped data type, so nobody finishes believing those copies are current. The word and its meaning are the ones 0128 T4 would give managed. |
| T8 The schedule, changed on the migration page | ✅ Done — §11 | **Owner, 2026-09-28: (c)**, of (a) passes back to back until the first copy is done, (b) an hourly default, (c) the schedule editable on the migration page. The route writes `syncConfig.schedule` through the table and the create route's check; the panel offers the wizard's four through one shared control. (a) and (b) are not built. |
| T9 Five failures are five in a row | ✅ **Done 2027-01-02** | An item that fails five times is put before its owner. The five were counted over the life of its row. So an appointment that failed once in some months, and was written at the next pass each time, stood on *Could not be copied* at the fifth hiccup, and its change waited for an answer. **Now** a copy that is written ends the run, and the park with it (`itsRunIsOver`). Only one from the same item of the old account: a contact that stands in two of its address books goes into the one of the new account, and two appointments can have one number in a calendar at Microsoft, so two items are written to one row. A first version ended the run for anybody. Then the one that was refused was sent on every pass for ever, and was on no list, for the other one that went well. A reading by somebody else found that. `five-failures-in-a-row.unit.test.ts`, and on the real table `a-run-of-failures-that-a-copy-ends.unit.test.ts` |

## 1. What the owner found

Thirty of his files sit `failed` on a live migration. Every one of them is a Google-native file
and every one carries prose that names the item and explains the trade — the 0042/#215–#219 work
doing exactly its job. Twenty-one of them say:

> *"…is not copied here because this migration is configured with `nativeFilePolicy="refuse"`.
> **Set an export policy on the mapping** — "export-odf", "export-office" or "export-pdf" — to
> migrate these, or move them out of scope."*

**Neither instruction can be carried out.** `nativeFilePolicy` appears in the entire web app in
one file, `CreateMapping.tsx` — the creation wizard. `PUT /api/migrations/:mappingId` parses a
`sourceConfig` and then drops it, saying so:

> *Note: name, sourceType, targetType, **sourceConfig**, targetConfig, syncConfig are not direct
> fields of mailbox_mapping — they would require updating related tables (mailbox, connection,
> scope_selection, collection_mapping)*

So the remedy names two actions the product does not have. That is the third instance of the
same shape in one day, after an Exchange PowerShell cmdlet offered to a Gmail account and a
refusal categorised `unknown` whose remedy is "send it to us".

And all thirty read `last_error_category = unknown`, so the Failures page — which groups by kind
× category and offers a press per group (#223) — puts the twenty-one a setting would fix in the
same bucket as the nine that can never move. Opposite remedies, one button.

## 2. The asymmetry, and why it is a rule violation

The owner's instinct was that the export picker *"should be a shared feature, not only in
appliance"*. The picture is the inverse of that, and the inverse is the stronger argument.

| | A picker | Changeable after creation |
|---|---|---|
| **Appliance** | ✗ none — `nativeFilePolicy` appears nowhere in `apps/selfhost/src` | ✓ it is a line in `mapping.json`; edit and restart |
| **Managed** | ✓ the wizard | ✗ frozen in the database |

The appliance has **changeability with no interface**. Managed has **an interface with no
changeability**. Neither has "change the format later" as a feature; the appliance gets it for
free because its config is a file its operator owns.

`config.ts:1087` already states the rule these two are breaking:

> *Exported, and called by both editions, because **hard rule 5** says they do not differ in
> behaviour: a `nativeFilePolicy` the appliance refuses must not be a `nativeFilePolicy` the
> managed edition silently accepts and then ignores.*

That rule is enforced for what the value **means** — one parser, both editions, and
`index.ts:191` says so from the managed side. It is not enforced for whether the value may
**change**, and there the two editions differ today. This plan extends the same rule one step.

**And the groundwork is already paid for.** ADR-0046 / 0042 T7(d) made the rendering scheme
travel with the content hash so no comparison crosses schemes — work that only matters if a
migration's export policy can differ over its life. Somebody left this door ajar deliberately.

## 3. T1 — what may change, and what it costs

A shared function, beside `parseGoogleDriveSource` and called by both editions: given the config
a mapping holds and the config somebody proposes, answer whether the change is allowed and what
it means for items already copied.

**Not a switch — a table with a reason per field**, because the fields are not alike:

| Field | May change | Why |
|---|---|---|
| `name` | yes | A label. Nothing reads it to decide anything. |
| `syncConfig` (cadence) | yes | The next pass simply happens sooner or later. |
| `sourceConfig.nativeFilePolicy` | **yes** | Safe *because* of ADR-0046: a rendering made under one policy is distinguishable from one made under another, so no later pass reads a policy change as a content change. This is the field the owner needs. |
| `sourceConfig.rootFolderId` | needs a decision | Narrowing scope leaves copied items outside it. Are they still ours? This plan must answer, not assume. |
| `sourceType` / `targetType` | **no** | A ledger full of items keyed against one system, pointed at another. Refused, loudly, with a sentence that says start a new migration. |
| `targetConfig` | needs a decision | Same shape as `rootFolderId`: what becomes of what is already there. |

The two "needs a decision" rows are the plan's real content. Guessing at them is how a config
edit quietly orphans somebody's data.

## 4. T2 — the appliance honours it at load

Today the appliance reads `mapping.json` and runs it. Change `sourceType` on a live migration
with a ledger full of items from the old source, restart, and **nothing stops you**. The
appliance has never had a rule about revision because it has never had a revision *event* — a
file is just read.

T1 gives it one. The appliance compares the mapping it is loading against the state the ledger
records and refuses what T1 refuses, in the appliance's own vocabulary, at boot, before a pass
runs. That is the guard it never had, and it is why this work is not "managed catches up":
**both editions gain something neither had.**

### And the thing that has to be decided before it can be built (2026-09-18)

**There is nothing to compare against.** `ensureMappingRecords` persists the tenant, the mapping
id, the source and target user and the pattern. Not the source type, not the target type, not the
root folder, not the export policy. The mapping file IS the appliance's record of itself, so "the
mapping it is loading" and "what it was last time" are the same string.

Two ways, and the choice is the owner's:

- **Persist the revision-relevant fields at boot** and compare on the next one. Honest, and the
  only one that can see a `sourceType` change — the case §4 leads with. Costs a migration, and the
  first boot after the upgrade has nothing stored, so it must record rather than refuse.
- **Use only what already persists** (`mailbox.address`, for the source and target user). No
  migration, and it cannot detect a source or target type change at all — it would guard the cheap
  case and leave the dangerous one open, which is close to the shape this plan is about.

## 5. T3 — managed's edit path

The same rule, a different arrival. A form and a route that change what T1 permits and refuse
what it does not, writing across `mailbox` / `connection` / `scope_selection` in one transaction.

**The note that stood in the way was half true, and the half that was false was load-bearing.**
It said name, sourceType, targetType, sourceConfig, targetConfig and syncConfig *"would require
updating related tables"*. True of a connection's SERVER and CREDENTIALS. Not true of the fields
that say whose data this mapping moves: those are per-mapping and live in
`source_config_override` on the row the route already updates. So what shipped is narrower than
this section imagined and does more:

- **The export policy is applied**, merged over whatever the override already holds — never
  replaced. That column also carries a Box subject, a Drive root and an archive path, and a fresh
  object would blank them and fall the next pass back to the connection's own subject, undoing
  ADR-0033's one-subject-per-mapping rule with a settings save. It is validated through
  `parseGoogleDriveSource`, so a value the appliance's mapping file refuses is not one this route
  stores.
- **A refused field is refused out loud**, 409, every one of them at once, each with T1's reason.
  Dropping it silently is what the route did, and it is the failure hard rule 9 is about: a caller
  who changed the root folder and got 200 back has been told the change landed.
- **`name` is permitted by the table and not written here.** This route does not have it yet, and
  collecting it into the refusal check would put it through a test it passes and change nothing,
  which reads like support it does not have. **`schedule` was in the same position until T8
  (2026-09-28)**, which writes it and puts it to the table (§11).

### The form, and the door that was shut in front of it

**The panel is on the migration's own page**, which is where the person reading a
`policy_refused` remedy already is — the failures screen hangs off it. It shows the policy in
force, offers the wizard's chooser, states T1's consequence before the press, and renders a 409 as
the reasons it carries. It asks `mayRevise` rather than knowing the answer: refuse this field in
the table and the panel stops offering the press and says why, with no second copy of the rule.

**ONE chooser, not two.** The wizard's `<select>` moved into `NativeFilePolicyChooser` and both
screens render it. Building a second one for the panel would have been this plan's own defect a
level up — two controls drifting, and a person told different things about their Docs depending on
which screen they read. Guards hold its options against `NATIVE_POLICY_COVERAGE` (a measured policy
that reaches no screen goes red, naming it) and against `parseGoogleDriveSource` (an option the
parser would refuse is a menu entry that saves as a 400).

**And the thing that made all of the above unreachable.** `UpdateMappingSchema` was
`CreateMappingBase.partial()`, and `.partial()` is SHALLOW: `sourceConfig` became optional and the
object inside it stayed as strict as create's, where `username` is required. So a policy-only body
was answered `400 Validation error: sourceConfig.username` — and so was a body proposing a new root
folder, which means the refusal above had never fired for the case it exists to catch and could
not. Every bullet in this section shipped behind that 400.

Widening what PARSES is not widening what is WRITTEN: the handler writes status, mode, pattern and
the export policy, and every other field goes through `mayRevise` first — which is the point of the
table. Create is untouched, and a guard says so. `syncConfig` was left strict here, because this
route did not write a schedule; since T8 it carries the schedule and nothing else (§11).

**One more, on the client side.** `MaskedConfigSchema` did not name `nativeFilePolicy` and
`z.object` strips what it does not name — so the value #1005 put on the wire *"precisely so a
screen could show the current value"* was discarded one line after arriving, and from a
component's side that is indistinguishable from a migration with no policy at all. Nothing was red;
it surfaces only when somebody finally builds the screen.

## 6. T4 — `policy_refused`, and an error that carries its own category

The owner chose this on 2026-09-18, asked which of two shapes: one category for all thirty, or a
new one separating the twenty-one a setting would fix. He picked the second.

**Adding a category is cheap, and migration 0048 says why.** The column is plain `text` with no
CHECK, deliberately:

> *the six are product vocabulary, expected to be revisited against real incidents (`unknown`
> staying large is the signal), and a database enum makes each revision a migration with a lock.
> The application owns the vocabulary.*

0048 was the first revision and needed no lock: *"two values added to a TypeScript array and a
COMMENT that stops being wrong."* This is the second, and takes the same shape.

**The second half is the mechanism, and 0048 is the precedent there too.** It faced exactly this
problem — a source refusal and a target one read identically, *"so matching harder could not have
found this"* — and solved it by carrying what the throw site knew:

> *the category is now `classifyFailure(error, side)` where it was `classifyFailure(error)`, and
> nothing else moved.*

`classifyFailure` is a regex over message text. `NativeFileRefused` is **our own** error, built
by us, which already knows exactly what it is — it carries `markNeedsDecision(this)` and nothing
else. So a classifier written to guess at other people's error strings is left guessing at ours,
and guesses `unknown`. The error carries its category the way it already carries its decision
marker, and `classifyFailure` prefers a stated category over a guessed one.

The split, by the code that already exists:

- **not in `EXPORTABLE_NATIVE_TYPES`** (forms, maps, the shortcut) → `source_refused`. Drive
  cannot produce a file in any format; no setting changes it.
- **`policy === 'refuse'`, or a policy with no rendering, or measured `unstable`** (the last
  until 2026-09-23, when that refusal went: ADR-0046, amended) → `policy_refused`. The source
  would hand it over; this migration declined.

**Rows written before today keep the category they were given**, which is 0048's rule and right
for the same reason: rewriting them would be a claim about a failure nobody re-observed. They
reclassify when they are next attempted, which T5 is how.

### What was built, and the one thing above that was wrong

The split shipped is the **exportable / not-exportable** one and nothing finer. The bullets above
add a condition — `policy_refused` only where another policy is measured stable — and it was
written, and then removed, because **it cannot fire**. All three of its branches sit below the
`!EXPORTABLE_NATIVE_TYPES.has(mimeType)` guard, and every exportable type has at least two stable
policies (`EXPORT_STABILITY`, complete since 2026-09-17). A branch nothing can execute is a branch
no test can prove, and this repository's rule is that every guard is proved by breaking it.

The claim is still worth holding, so it is held where it is checkable: a guard asserts that **every
exportable type keeps a stable policy to switch to, whichever one is in force**. The way it would
break is ordinary — Google releases a type, somebody adds it to `EXPORTABLE_NATIVE_TYPES` so the
refusal stops saying it can never be exported, and nobody runs the instrument — and the guard goes
red naming the type and the policy, rather than a `policy_refused` shipping with a remedy that
names no format.

**The boundary this task did NOT cross: the domain level.** `markFailed` still classifies from the
message and the side. A `NativeFileRefused` is per item and parked on sight, so it cannot reach
there, and building an untested path for a case that does not arise would be the speculative half
of this work. When something does state a category at the domain level, that is the day to plumb
it — one line, beside `failureSideOf`, exactly as here.

## 7. T5 — the items refused under the old policy

Change the policy and the twenty-one should become eligible again. Two ways, and the house has a
strong preference:

- **Automatic** — the change resets them. A silent bulk mutation of the ledger, which this
  codebase consistently refuses to do.
- **Offered** — the change reports *"21 items were refused under the old policy"* and the owner
  presses. The bulk press already exists (#198/#199, "Retry all N matching this"), and
  `policy_refused` from T4 makes them exactly the group it selects.

Offered. And one thing this task must establish rather than assume: whether a
`markNeedsDecision` item is retryable by that press at all. If it is not, that is part of this
work — a decision recorded is not a decision that can never be revisited.

### What is built, and the half that is not (2026-09-18)

**The question is answered: a parked item IS retryable by that press.** `resolveFailureGroup` sets
`attemptCount: 0, parkedAt: null` over every row matching the selection, scoped to
`status='failed'` — so a `markNeedsDecision` item is not a decision that can never be revisited,
and nothing had to be built for it.

**The OFFER is built**, in T3's panel: a save says the files already refused stay refused until
somebody retries them, and links to the Failures screen, where `policy_refused` from T4 is exactly
the group the bulk press selects. Automatic was never a candidate — a settings save that silently
emptied a queue of recorded decisions is the bulk mutation of the ledger this codebase refuses to
make, and it is the one thing a person could not undo.

**The COUNT landed 2026-09-19.** It is the second of the two routes this section weighed — a
request from the panel, not a field on the detail payload — and the reason is cost: a count on
the detail route runs on every load of the migration page, and the number is part of what a SAVE
reports. So the panel reads the failures queue under the SAME query key the Failures screen uses
(one cache, not two ideas of the queue), `enabled` only once a save has landed, and counts the
rows whose category is `policy_refused` across both halves of it — a policy refusal is recorded as
a decision and normally waits in `needsDecision`, but "refused by the format you had" is true of
the row wherever the queue files it, and a count that depended on the bucket would be a fact about
our plumbing.

**And what the number does when there is no number.** `refusedByPolicy` returns `undefined` for a
queue that was not read and `0` for one that was read and held none; the sentence takes its
number-free wording for BOTH, and only a known count above zero prints one. Zero does not remove
the link either, and that is not timidity: it is the practical note below. The owner's thirty
still read `unknown`, so a zero here is a true count of a category and not a promise that nothing
is waiting.

**And the practical note for the owner's own thirty** (from T4): rows keep the category they were
given, so his existing thirty still read `unknown` until they are next attempted. His FIRST press
is the coarse one — retry all thirty matching `unknown` — and they split 21/9 from then on.

## 8. Gates

Standard: `pnpm lint`, `SKIP_STALWART=true SKIP_NEXTCLOUD=true pnpm test`, then `pnpm typecheck`
**last** — vitest strips types, so a typecheck run before the final file is written has not run.

Every guard proved by breaking the code it guards. For T1 that means a fixture per row of the
table, including both refusals; for T2, a mapping file that changes a forbidden field and a boot
that stops because of it.

## 9. Not in this plan

- **The wizard's chooser** — it exists and works (#988 made it reachable for the Google account
  kind). This plan is about afterwards.
- **A second export measurement.** `EXPORT_STABILITY` is filled (0042 T0 Q3, closed 2026-09-17);
  T1 leans on it and adds nothing to it.
- **Re-reading items to heal old categories.** See §6: rows keep what they were given.

## 10. T6 — a running migration gains a data type

**The owner's decision, 2026-09-23:** a migration that already exists may gain a data type. Not
lose one: a data type taken off would leave what it copied on the target with nothing keeping it
in step, and nothing in this plan decides what those copies then are.

**One rule, three readers.** `kindChoices` (`packages/shared/src/kind-addition.ts`) lists, in the
order a person ticks them, each data type the migration has (`on`) and each one both sides could
carry: `addable`, or `refused` with the reason. The rules are the ones the migration was created
under, from the same tables:

- the source serves it: an account's ceiling is this deployment's (`providerAccountDomains`), a
  single-purpose source serves its one kind (`SOURCE_TYPE_DOMAINS`), and a source whose ceiling
  nothing declares (a plain IMAP server) is offered nothing new;
- the target receives it (`TARGET_TYPE_DOMAINS`);
- neither side's last Test measured that it cannot (`measuredNoRefusal`; an unknown never refuses);
- the migration has not reached cutover (`isAfterCutover`).

`GET /api/migrations/:id` carries the list, the migration page shows it
(`MigrationKindsPanel`, beside the export format), and `POST /api/migrations/:id/domains`
accepts exactly what it calls addable, refusing anything else with `kindAdditionRefusal`'s
sentence (409 `kind_refused`).

**What an add moves, in one transaction:** the `scope_selection` row; the migration's
`updated_at`, which the preflight's join key includes, so the next count is asked afresh; and,
for a running migration, the new data type's path takes its slot through `activateAddedPath`.
Only its own: `movePathsWithMapping` would re-activate every path. A paused migration's new path
takes its slot at the next start, with the rest. Nothing is enqueued; every pass reads the
included data types afresh (`enabledDomains`), so the next pass copies the new one in full.

**The appliance is unchanged.** Its mapping file already adds a data type (`domains.<kind>.enabled`)
and the boot comparison (T2) does not look at data types, so it can also *remove* one without a
word. That left one question for the owner: should the boot check refuse a removed data type, as
it refuses a changed root folder?

**Decided 2026-09-23: said, not refused (T7).** The owner: *"yes, don't refuse but do the 3 steps
that you proposed"*. The reasoning, kept because it is why the refusal was not built:

- **A boot refusal stops the whole appliance**: every migration on it, and the web page with
  them, until the file is edited back. T2 refuses only what cannot be undone, where carrying on
  would copy everything a second time. A switched-off data type loses nothing. Its copies and its
  ledger rows stay, and switching it back on continues where it stopped: new items are copied,
  edits are picked up, and deletions at the source are reported.
- **People switch a data type off on purpose**, for instance to stop one that keeps failing while
  the rest finishes. In the sync and migration tools people know, unticking a type means *stop
  copying this, keep what is there*. Nobody expects the tool to refuse to start.
- **Friction matches how hard a change is to undo.** That is the owner's own rule for the delete
  button (0037 T5, 2026-09-03).

What was wrong is that it was **silent**. `markSkipped` gave a switched-off data type the same
`SKIPPED` as one the migration never had, and its copies stopped following the source without a
word, to be found at the end, if at all. T7 is the three steps that say it: a startup line, a
`stopped` status with the count, and the Finish checklist naming it.

**Built 2026-09-23.** `stopped` is a state of its own (migration 0057), written by
`markSwitchedOff` when the data type has copies and never otherwise. The appliance records it at
startup and on every pass, says the line at startup, and the Finish checklist and the completion
report name it. The status block at the top has the detail.

## 11. T8 — the schedule, changed on the migration page

**What the owner asked, 2026-09-28.** His Dropbox migration was made hourly: *what if I had picked
15 minutes, and could I edit it as a user?* No. The wizard was the only place a schedule was ever
chosen, and `PUT /api/migrations/:id` did not write one, although T1's table has permitted the
change from the start (*"The next pass simply happens sooner or later"*). An operator could change
the row in the database; a person could only make a new migration.

**The three ways out, as offered.** The question came with a second finding: a migration made with
no schedule picked is stored as daily at 02:00, and a pass stops itself at 50 minutes, so a large
first copy on that default gets one 50-minute pass a day.

- **(a)** While the first copy is unfinished, run passes back to back whatever the schedule, and
  apply the schedule once everything is copied. Recommended at the time.
- **(b)** Change the wizard's default to hourly.
- **(c)** Make the schedule editable on the migration page.

**The owner chose (c).** (a) and (b) are not built. The daily default stands, and the panel says
what it means for a large first copy, folded under its one line.

**What was built.**

- **The route.** The update body's `syncConfig` is `{ schedule? }` and nothing else. A schedule
  the tick cannot read is refused with create's sentence, through `refuseUnreadableSchedule`, the
  one function both doors call, so a cadence create refuses is not one the page can store later.
  `proposedRevisions` names `schedule` when a body sends one, so the table is asked rather than
  assumed, and the handler stores it in `mailbox_mapping.schedule`. The tick
  reads that column on every firing (`isSyncDue`, from the last pass's start), so nothing else has
  to be rescheduled.
- **A defect on the way.** Create's `syncConfig` defaults `domains` to `['email']`, and zod 4 applies
  that default inside `.partial()`. So every update body, a pause or an export-format save, parsed
  to a `syncConfig` claiming email, and the route echoed it in its answer. Nothing wrote it, and
  the web client read none of it back; the echo was still false. A data type is added through
  `POST …/domains`, never here.
- **The panel** (`SchedulePanel`), on the migration page under the export format, managed only
  like that one: it renders on the detail read, which the appliance does not serve, and the
  appliance's schedule is its owner's mapping file. It offers the wizard's four cadences through
  `ScheduleChooser`, which the wizard now renders too, so the two screens cannot offer different
  ones. The one in force is selected. A migration holding none of the four gets a line instead: no
  schedule runs every 15 minutes (the tick's default), and a cadence set through the API is named
  as it is. It asks `mayRevise('schedule')` rather than assuming the answer, sends only the
  schedule, and shows a refusal or a failure as what it is.
- **The wizard's words.** *"Every 6 hours"* said *"Six times per day"* in English and *"Zes keer
  per dag"* in Dutch. It runs four times a day, and now says so.

**Not in T8.**

- **A floor under the cadence.** Both doors accept any schedule the tick can read, `* * * * *`
  included. 0143 T2b proposes a 15-minute floor; built there, it goes into
  `refuseUnreadableSchedule`, where it covers both doors at once.
- **"Daily at 2 AM" is 02:00 by the server's clock**, which is UTC in the containers, so 04:00 in
  the Netherlands in summer. The words are the wizard's and are unchanged; 0118's copy review is
  where they are read again.

**Guards.** `apps/api/src/routes/migrations/a-cadence-fixed-at-creation.unit.test.ts` (the body,
the refusal in create's words, the table, and the route against real rows on PGlite: stored,
answered by the detail route, nothing else moved, a refused one writes nothing) and
`apps/web/src/components/a-cadence-with-nowhere-to-change-it.unit.test.tsx` (what the panel shows
first, the press, a refusal and a failure, one control for both screens, every cadence one the
route accepts, and the six-hourly words).
