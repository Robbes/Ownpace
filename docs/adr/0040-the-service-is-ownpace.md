# ADR-0040: The service is Ownpace; the project keeps its own name

- **Status:** Accepted 2026-08-20 — owner decision in conversation ("Ok, i picked ownpace.eu"),
  closing the naming question opened by [ADR-0039](./0039-no-open-core-and-what-ops-privacy-means.md)'s
  finding that the trademark is the mission-compatible moat; updated three times the same day;
  amended on 2026-10-03 and 2026-12-23 (the mark is registered): *Amendment log*.
- **Date:** 2026-08-20
- **Deciders:** owner
- **Relates to:** [ADR-0001](./0001-license-apache-2.0.md) (Apache-2.0 §6 grants no trade-mark
  rights — which is why a mark is worth having), [ADR-0009](./0009-repo-strategy-public-monorepo.md)
  (one public repo), [ADR-0015](./0015-backup-scope.md) (the backup is a second mapping, not a
  second product — which bears on the open question below),
  [workplan 0088](../workplans/0088-a-price-you-can-see-before-you-connect.md) (whose
  "the service name" hold this releases).

> **Update 2026-08-20** — the owner extended this decision the same day: *"i want the repo
> rename to Ownpace, and i want all copyright headers updated to the new name."* Open question
> (a) below is therefore **partly answered** — project and service share one name — and the
> operative bullets are amended in place accordingly (ADR-0038). What that instruction did
> **not** reach, and what is deliberately untouched, is the third rename surface found while
> executing it: the operational identifiers. See the amended bullet and the Consequences.

> **Update 2026-08-20 (second)** — the owner authorised the third surface too: *"we keep the
> @openmig/* but do take on the Operational identifiers: nothing is live."* The bullet below
> that said operational identifiers are not renamed is amended in place accordingly; the
> reasoning that produced it is kept above, because it stays true of anything that IS live —
> this was safe only because nothing was. Surveying it also found that **`Open Migrate` was
> still the live customer-facing brand** in the web UI and in every notification e-mail
> subject, EN and NL — missed by the first pass, which grepped only for "Open Migration Stack".

> **Update 2026-08-20 (third)** — `ownpace.eu` is registered, the TMView check ran, and the
> owner asked for the mark to be asserted. The held item below is therefore **decided**;
> the evidence is in "The trade-mark check" at the end of this file.

## Operative rules

<!-- What holds NOW. Amend these bullets in place when a later decision changes them;
     the narrative below stays append-only. Assembled into OPERATIVE.md by
     scripts/adr-operative.mjs (drift-guarded by scripts/adr-operative.unit.test.ts). -->

- **One name: Ownpace** (`ownpace.eu`), service *and* project: the repository, every copyright
  header, `NOTICE`, the README and API titles and the root package. The split this ADR first
  recorded is superseded (owner, 2026-08-20; the updates above).
- **Never draw a name from the category's own vocabulary**: a candidate gets a prior-user check
  **before** a domain is bought (*Context*). The **GDPR Article 20 framing belongs in the copy,
  never in the name** (*Alternatives considered*).
- **A domain is not clearance.** DNS availability is a hint; **TMview classes 9, 38 and 42**
  before any filing or any assertion of the mark (*The trade-mark check*).
- **Renamed to `ownpace-*`:** compose project, container, network and volume names, the persist
  directory, and GHCR image names after the rename. **This is not a rename on a live stack**: it
  detaches the volumes, so an operator with data destroys the old project deliberately
  (`docker compose -p <old> down -v`): `docs/managed-bring-up.md`.
- **Kept, deliberately:** the npm scope **`@openmig/*`** (13 packages, all `private: true`), the
  `openmigrate` Postgres role/database and the **`openmigrate_*` Prometheus metric prefix**.
  Rename what is named after the *product*, keep what is named after the *scope*
  (`CONTRIBUTING.md`).
- **An image already published never moves.** Tags up to `v0.1.0-rc.1` live at
  `ghcr.io/robbes/open-migrate-selfhost` forever; `v0.1.0` on lives at `ownpace-selfhost`.
  `scripts/upgrade-drill.sh` derives its registry from the tag; every documented cosign identity
  regexp accepts **both** repository names and no other
  (`a-signature-checked-under-either-name.unit.test.ts`).
- **The mark is Archico B.V.'s; the copyright stays The Ownpace authors'** (owner, 2026-10-03).
  `NOTICE` names the owner `TRADEMARK.md` names, says the mark is registered (`®`), and states
  what needs **no** permission as explicitly as what does: `scripts/notice-and-trademark.unit.test.ts`.
- **An EU application follows the Benelux one**, after the two searches *The trade-mark check*
  names; **the post-cutover backup has no brand of its own**, being the continuous lane of
  ADR-0014 (owner, 2026-10-03: *"yes"*).

## Context

**The project answers to four different names in five places today**, which is the disorder this
ADR starts to resolve rather than the problem it solves:

| string | where | note |
|---|---|---|
| `open-migrate` | the GitHub repository | the name people cite |
| **Open Migration Stack** | `README.md` H1, `NOTICE`, and every file's copyright header | the *public product* name today |
| `sovereign-migration-stack` | root `package.json` `name` | internal only |
| `@openmig/*` | 13 workspace packages | **all `private: true`** — nothing is published to npm |

**Why a distinct service name was needed at all.** ADR-0039 established the trademark as the one
moat that costs the mission nothing: Apache-2.0 §6 grants no trade-mark rights, so a fork may run
every line and still may not trade under our name. That only works if the name is *ownable*.
"Open Migrate" is not: it is inherently descriptive of the goods (EUTMR Art. 7(1)(c)), **and**
TSG has shipped an ECM migration product called OpenMigrate since 2006 — EMC "Designed for
Documentum" accreditation, a product page, a CMSWire profile, and a GitHub repository archived in
August 2023. A mark that is both descriptive and second-in-use is not a moat.

**A pattern emerged over three rounds of candidates, and it is the transferable lesson.** Every
name built from the category's own vocabulary already had an established owner *in the category*:

| our word | prior user |
|---|---|
| **migrate** | TSG OpenMigrate — ECM migration since 2006 |
| **safe** | SETsafe \| SETfuse — circuit protection, ~40–50 countries, class 9, and it markets into data-centre power |
| **keep** | Keepit A/S — Copenhagen, 2007, SaaS backup for M365/Google/Salesforce, GDPR- and NIS2-positioned, ~$90M raised in 2024 |

The third is the sharpest, because it killed a recommendation made in this same conversation
(`ownkeep`) *after* it had been given. Recorded here rather than quietly dropped: the analysis
that produced it had not checked the category for prior users, which is exactly the check the
operative rule above now requires.

**Why "pace" survives all three rounds.** It is not category vocabulary. "Data portability",
"migration", "backup" and "safe" describe the *goods*; pace describes the **promise** — migration
that runs for as long as the customer wants, cutover on their word, the service ending when they
say so. A name drawn from the promise rather than the goods is suggestive, not descriptive, which
is the side of Art. 7(1)(c) a registrable mark sits on. "Own" carries the second meaning for
free: it is *your* pace, and it is *yours*.

## Decision

The managed service is **Ownpace**, at `ownpace.eu`.

The project keeps a separate name. Which one, and whether the repository, the npm scope and
`NOTICE` are brought into line with each other or with the service, is **not decided here**.

## Consequences

- **Workplan 0088 is unblocked** on this point: its "Not in this plan — the service name" line
  can retire, and `site/pricing/` may carry a brand.
- **Asserting the mark in `NOTICE` becomes decidable.** `NOTICE` today disclaims Microsoft's
  marks and asserts nothing about ours. ADR-0039 recommended asserting; the owner held it
  ("hold on a bit longer"), and it stays held. **Do not assert it before the TMview check.**
- **A repo rename is now a coherent option, and its cost is measured rather than feared:** 541
  files carry one of the name strings; a GitHub repository rename 301-redirects clones, issues
  and pull requests, so old remotes keep working; and because all 13 `@openmig/*` packages are
  `private: true`, a scope rename is a mechanical sweep with the test suite as its guard — no
  external consumer exists. The copyright header is the one string to change deliberately.
  **Recommended sequencing if it happens: one commit, all identities at once, tests as the
  gate — never a rename per identity.**
- The backup product's naming (ADR-0015 already holds that a backup *is* a second mapping
  through the same tested machinery, not a second build) is **recommended** as a plan name under
  Ownpace rather than a second brand: a separate brand would create a marketing boundary the
  code deliberately does not have, double the trademark and support surface for a solo operator,
  and introduce a second unfamiliar name at cutover — the exact moment continuity is the value.
  Not decided.
- One copy fix falls out and is worth doing whenever the brand lands anywhere public: the
  repository description reads *"Migrate anywhere in your own pace"*; idiomatic English is
  **"at your own pace"**, and the preposition ships with the brand.

## Alternatives considered

- **Keep "Open Migrate" as the service name and assert it anyway.** Rejected: descriptive *and*
  second-in-use. Asserting a mark we would likely lose is worse than asserting none.
- **`setsafe.eu`** — chosen by the owner in an earlier round and withdrawn on evidence: SETsafe
  is an established international brand whose goods sit in class 9 alongside software, and the
  search collision reproduces the Open Migrate problem exactly.
- **`ownkeep.eu`** — recommended and then withdrawn on the Keepit finding above.
- **The `port` family** (`rightport`, `doport`, `moveport`, …) — legally apt, since Article 20 is
  literally the right to *port* data, and rejected for that reason: it is the category's own
  vocabulary again. `doport` additionally reads as *deport*, which is disqualifying for a product
  about moving people's data in Europe.
- **The `leap` family** (`ownleap`, `shadowleap`, …) — rejected on positioning: a leap is sudden
  and taken on faith, and this product exists to replace faith with evidence. `sovleap` also
  reads as "sleep-leap" in Danish, Norwegian and Swedish.
- **Coined names.** `lentara.eu` cleared best of the invented set — no exact prior mark found,
  `.nl` and `.de` both open, and it reads as *lente* (Dutch: spring) at home and *lento* (the
  musical tempo marking) abroad. `solvara.eu` was rejected: 10 of 12 tested TLDs resolve
  including `.nl` and `.de`, a UK wellness brand and a brand-design studio both trade as Solvara,
  and "solv-" reads as *insolvent* for a company that sends invoices. Coined was declined
  overall for a simpler reason — `ownpace` states the differentiator with no explanation,
  and `lentara` needs a sentence.

## The trade-mark check (2026-08-20)

TMView, search *Merknaam (bevat): Ownpace*. **Two hits, both dead, neither in the EU, and
neither ever in our classes:**

| mark | filed | office | classes | proprietor | status |
|---|---|---|---|---|---|
| OWNPACE (86572163) | 2015-03-21 | US | 16, 41 | Gorodnitskiy, Oleg | **Ended** |
| AMERIDREAM.TRAVEL EXPERIENCE AMERICA AT YOUR OWNPACE (77296704) | 2007-10-04 | US | 39 | Canadream Corporation | **Ended** |

Classes 16 (printed matter), 41 (education/entertainment) and 39 (travel) are nowhere near 9,
38 or 42. So: no live mark anywhere, nothing in the EU at all, and no history in the classes a
software service files in. That is ample grounds for the unregistered assertion made in
`NOTICE`.

**What this search does NOT establish, stated so nobody treats it as clearance.** It matched
names *containing* "Ownpace", which is the right first search and not a sufficient one — an
EUIPO opposition can be founded on **similarity**, not identity alone. Two searches should run
before any filing: **"Own Pace"** as two words, and a phonetic/visual neighbourhood sweep
(`ONPACE`, `OWNSPACE`, `OWNPAY`), none of which a `contains` search returns. TMView also says
nothing about unregistered rights, company-name registers, or common-law use.

Asserting in `NOTICE` needs none of that — an unregistered mark is asserted by using it and
saying so. **Filing does.**

## Amendment 2026-10-03 — who owns the mark, and a regexp a rename broke

**Who owns the mark.** `NOTICE` was written on 2026-08-20, before the repository recorded a
company, and named *"the Ownpace project maintainers"*. On 2026-08-30 the mark was filed in
**Archico B.V.**'s name (Benelux application 1556706, registration pending), as `TRADEMARK.md`,
the README and `site/legal/` say; `NOTICE` was not changed with them. Asked whether the company
should hold the copyright as well, the owner chose to keep the two apart: *"A, split the two"*.

- **The mark is Archico B.V.'s**, and `NOTICE` says so, naming the same owner as `TRADEMARK.md`.
  `NOTICE` is the file Apache-2.0 §4(d) makes every redistributor copy, so a stale owner there
  travels into every copy; the guard now compares the two files.
- **The copyright stays with The Ownpace authors.** Under Apache-2.0 §5 a contributor keeps the
  copyright in what they contribute, so no contributor agreement is needed, and no single party
  can relicense the code alone, which fits [ADR-0039](./0039-no-open-core-and-what-ops-privacy-means.md).
  The other option, Archico B.V. everywhere, needed a written assignment, a contributor licence
  agreement before the first outside pull request, and every header rewritten.
- **Twenty-three files said *"Copyright 2026 OpenHands Agent"***, against the first operative rule
  (every copyright header carries the one name). They name The Ownpace authors now; an agent that
  wrote code holds no copyright in it.

**A regexp a rename broke.** The rule that the documented cosign identity regexp matches both
repository paths was written together with a blanket `open-migrate` → `ownpace` rename. That rename
had turned three of the four `(open-migrate|Ownpace)` alternations into `(ownpace|Ownpace)`, one
name in two spellings, so the command a reader copied refused an image signed under the old name,
and the fourth, unanchored, also accepted any repository whose name began with `Ownpace`. All four
read `^https://github\.com/Robbes/(open-migrate|ownpace|Ownpace)/` now, and
`scripts/a-signature-checked-under-either-name.unit.test.ts` checks every documented pattern against
both identities and against lookalikes. `CHANGELOG.md`'s `v0.1.0-rc.1` entry keeps the old identity:
that release was signed under it.

**The two items still open, closed the same day.** Asked whether an EU filing goes ahead, as
`TRADEMARK.md` already said it would, and whether the post-cutover backup could be closed as
needing no brand of its own, the owner answered *"yes"*. The EU application follows the Benelux
one, and the two searches *The trade-mark check* says no `contains` search covers ("Own Pace", and
the phonetic and visual neighbours) run before it is filed. There is no backup product to brand:
keeping copying after cutover is ADR-0014's continuous lane, a part of Ownpace, priced as a path.

## Amendment 2026-12-23 — the mark is registered

The word mark, filed on 2026-08-30 with the Benelux office as application 1556706 in Archico
B.V.'s name, is registered. The office's mail, which the owner passed on on 2026-12-23, says the
® may now be used. The rule that `NOTICE` claims no registration was written for an application,
and would now hide a right the company holds.

- `NOTICE`, `TRADEMARK.md`, the README and every page's footer on the site say *registered*, with
  ®. They do not say where (the owner, 2026-12-23: *"leave out the Benelux mention"*).
  `TRADEMARK.md` keeps the application number, by which the register finds the mark, and an EU
  application follows (*Amendment 2026-10-03*).
- `scripts/notice-and-trademark.unit.test.ts` holds the three files to it: the name with ®, no ™
  left, and the application number in `NOTICE` and `TRADEMARK.md`.
  `site/a-footer-that-names-the-company.unit.test.ts` holds the footer.

## Amendment log

- **2026-08-20** — The owner extended the decision: the repository and every copyright header take
  the name too, so project and service share one. Record: *Update 2026-08-20*.
- **2026-08-20** — The owner authorised the operational identifiers' rename ("nothing is live");
  `@openmig/*` kept. Record: *Update 2026-08-20 (second)*.
- **2026-08-20** — `ownpace.eu` registered, the TMView check run, and the mark asserted in `NOTICE`
  at the owner's request. Record: *Update 2026-08-20 (third)* and *The trade-mark check*.
- **2026-10-03** — Operative rules cut to the [ADR-0051](./0051-an-adr-reads-as-it-stands.md) budget; nothing was
  decided. Their earlier wording, with the reasons and examples the budget left out, is in the
  record: [history/0040-the-service-is-ownpace.md](./history/0040-the-service-is-ownpace.md).
- **2026-10-03, later** — The mark is Archico B.V.'s and `NOTICE` says so; the copyright stays with
  The Ownpace authors (owner: *"A, split the two"*). The cosign identity regexp accepts both
  repository names again, under a guard. Record: *Amendment 2026-10-03 — who owns the mark, and a
  regexp a rename broke*.
- **2026-10-03, last** — The EU application follows the Benelux one, and the post-cutover backup
  has no brand of its own (owner: *"yes"*); nothing is left open. Record: the same amendment, *The
  two items still open, closed the same day*.
- **2026-12-23** — The mark is registered. `NOTICE`, `TRADEMARK.md`, the README and the site's
  footer say so, with ®, under the same guard and the footer's. Record: *Amendment 2026-12-23 — the
  mark is registered*.
- **2026-12-30** — The site has *About Ownpace*, which every page's footer links: why it was made, who
  makes it, that anybody can run it, who owns what, and how people can help (owner: *"Now add a page that
  explains, like 'About' on the www. It can be about ownpace and myself and why it was created, aswel how
  people can help out and that one can run it themself."*). Who owns what was proposed as a page of its own;
  the owner: *"Add the part on 'Yesterday's page about who owns what' on the page about Ownpace, not with a
  separate page."* The words are the owner's: they rewrote the Dutch text, the English follows it, and their
  word on it was *"Update the pages, finalize the alpha to get all we have then, and let me tag."* It says
  that the code stays open source. No rule of this decision changed. The page sums up `LICENSE`,
  `TRADEMARK.md`, the terms and the Alpha conditions, and `site/an-about-page.unit.test.ts` holds it to
  them. `TRADEMARK.md` names *powered by Ownpace* now, as a way to say truthfully that one runs it.
