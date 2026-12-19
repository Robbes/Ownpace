# Workplan 0086 — a front door for the managed service

> **In one line:** Public unauthenticated pages in `apps/web` for the managed service: features and refusals, prices from `@openmig/managed`, a request-access form with no public tenant creation, privacy and terms under `site/legal`, and the Mollie payment journey.

## Status — 2026-12-18 (update this block at the end of every session)

**2026-12-18, index pass (0147 T3):** the paragraph below says *"**Nothing here is built.**"* That
stopped being true on 2026-08-20, two days after it was written. The rows now say where each task
went.

- T1, the public pages, became a site of its own in 0091 T2 (2026-08-20): `site/build.mjs`, served
  by `deploy/compose/www.yml`, and not routes in `apps/web`.
- T2: the published price list is `site/prices.mjs`, a copy and not an import. It is held to
  ADR-0014's own tier table by `site/site.unit.test.ts`, and the tiers the invoice reads are held to
  it in turn (`packages/managed/src/tier-calculator.unit.test.ts`, *"has the same plans, people,
  paths, data and prices as site/prices.mjs"*). One price, in another shape than T2 planned.
- T3: the home page says what the product will not do (`site/copy.mjs`, *What makes this different*
  and *What it will not do*: nothing deleted at the source, no syncing backwards), and
  `site/pages/en/how-it-works.md` says the source is only read. T3's third refusal, removal off by
  default, changed with workplan 0173: deleting by hand needs no switch, and the Alpha guide says
  how it works (`site/pages/en/alpha-guide.md`).
- T4, a request for access with no public way to make an organisation, is 0093 T1 to T7
  (2026-08-22). Its T2c is deferred by the owner.
- T5 stays 🟡. Privacy and terms are final and on live since 2026-10-28 (0139 T10). The
  data-processing agreement and the list of sub-processors stay drafts until the first business
  customer (0139 T5), and the lawyer's pass comes before the first paid tier (0139 T1).
- T6 and T7 are left as written. Nobody has walked the payment journey from request to paid invoice:
  the Alpha charges nothing (0131 D1), and the owner on 2026-11-24: *"the payment roundtrip will
  come later"* (0171 §1). T7 asked for nothing to be built, and what it wanted kept true is how the
  site was made: it imports nothing from the workspace, and its prices are the guarded copy above,
  not generated from `@openmig/managed`.

**Nothing here is built.** This is a plan, written 2026-08-18 at the owner's
request, with two decisions already taken (recorded below).

| Task | Status | Notes |
|---|---|---|
| T1 public routes in `apps/web`, behind a seam | ✅ **Corrected 2026-12-18 (0147 T3): built as a site of its own, in 0091 T2** — *was:* ⬜ **Planned** (owner decision) | One app, one deploy, one design system — **and built so that splitting it out later is cheap**, which is what the owner asked for: the separate-site option "might be more secure in the long run". So: public routes in their own directory with **no imports from the authenticated console**, no auth context, no API client. The seam is a rule about dependency direction, and it is worth a lint rule rather than a comment, because the drift here is somebody importing one shared component and quietly welding the two together. |
| T2 the price list comes from `@openmig/managed` | ✅ **Corrected 2026-12-18 (0147 T3): one price list in another shape: `site/prices.mjs`, held to ADR-0014, and the invoice's tiers held to it** — *was:* ⬜ **Planned** | `pricing.ts` already owns `DEFAULT_PRICING`, `pricingFromEnv` and `VAT_RATE = 0.21`, and invoices are generated from it. It moved out of `@openmig/shared` on 2026-08-19 (ADR-0036) — shared is loaded by the appliance too, and an appliance is never invoiced — so the public page imports `@openmig/managed`, which is a MANAGED-only package and therefore exactly the right dependency for a page that only the managed edition serves. **A public page that quotes its own numbers will eventually quote a price we do not charge** — and unlike most drift, that one is visible to a customer and arguably actionable. One source. If T7's split ever happens, the prices are generated from `@openmig/managed` at build time rather than re-typed. |
| T3 what it does, and what it refuses to do | ✅ **Corrected 2026-12-18 (0147 T3): on the site's home page and *How a migration works*; the third refusal changed with 0173** — *was:* ⬜ **Planned** | The features page. The interesting half is the refusals, because they are the product's actual position: **nothing is ever deleted at the source** (hard rule 2); **reverse sync does not exist and will not** (§20, retracted 2026-08-03 — the source IS the fallback); the apply path is off by default and gated per item. A migration product that is candid about what it will not do is making a claim its competitors cannot copy cheaply. |
| T4 request access — no public write path | ✅ **Corrected 2026-12-18 (0147 T3): built as 0093 T1 to T7** (its T2c deferred) — *was:* ⬜ **Planned** (owner decision) | `POST /api/tenants` is **501 Not Implemented** today, deliberately: *"provision tenants via the onboarding/seed flow (a privileged, non-tenant-scoped path)"*. That stays true. The public form captures a request; it does not create a tenant. So there is no public write path into tenancy, no fraud surface, and no abuse story to build before launch. Needs: spam protection on the form, a place for requests to land, and an honest response time on the page. |
| T5 the legal surface, which gates taking money | 🟡 **Corrected 2026-12-18 (0147 T3): privacy and terms final and on live since 2026-10-28 (0139 T10); the data-processing agreement, the sub-processor list and the lawyer's pass are 0139 T5 and T1** — *was:* 🟡 **Drafted, not published** | **2026-08-20:** [`site/legal/privacy.md`](../../site/legal/privacy.md) and [`site/legal/terms.md`](../../site/legal/terms.md) written, plus [`site/legal/README.md`](../../site/legal/README.md) and a guard (`scripts/legal-docs.unit.test.ts`, 6 assertions, two mutation-verified). Written against what the code actually does — the ledger holds metadata not bodies, self-host sends us nothing, nothing is deleted at the source — rather than from a template. **Both carry `«PLACEHOLDER»` tokens and must not be published as they stand**; the README lists all twelve and the guard fails on an unlisted one. **Still missing and still the critical path: the DPA and the sub-processor list**, which the privacy policy links to and a business customer cannot lawfully be onboarded without. Brand assets landed with them (`site/brand/`, generated by `scripts/make-logo.py`) because Google's OAuth verification needs a ≥120×120 logo and a support address — see [`docs/google-oauth-verification.md`](../google-oauth-verification.md). **Still the real critical path, and it is not the pages**: the DPA (§17 makes the operator the processor and the tenant admin the controller, so it is not optional once a real customer's mail is involved), the sub-processor list, and the legal entity, VAT registration and invoice address that `pricing.ts` already knows how to raise — all twelve of which are the `«PLACEHOLDER»` rows in the README. **Widened 2026-08-28 by [workplan 0111](0111-an-invoice-that-is-a-document.md), because the market is consumer-primary:** (a) **the processor framing does not hold for households.** privacy.md §3 says the customer is controller for migration content and we are processor — sound for a business, but GDPR art. 2(2)(c) puts a natural person acting for purely personal or household purposes OUTSIDE the Regulation, and recital 18 keeps the PROVIDER inside it. There is then no controller for us to be a processor for, and we determine purposes and means anyway, so §3 needs a third branch — a private individual migrating their own or their family's mail, with Ownpace controller on Art. 6(1)(b). The README's summary line ("a processor for migration content") becomes true-for-business, incomplete-for-consumers. The **DPA stays a business instrument** — a family neither gets nor needs one, so the privacy policy must carry what the DPA would have said. And a child's mailbox holds mail from teachers, friends and other families who contracted with nobody: the parent's household exemption covers the parent and nothing for us. **Wants a lawyer, not this plan.** (b) **consumer contract law**: prices must be shown INCLUDING VAT (which makes 0088's calculator a required field, not a courtesy), the 14-day right of withdrawal needs explicit consent-to-begin plus acknowledgement that it is lost, and the current terms are written business-shaped. |
| T6 pay: wire the Mollie path that exists | ⬜ **Planned** | `services/mollie/` (payments, customers, methods), `routes/billing/` and `webhooks.ts` already exist, as do invoice generation and `usage_metric`. The gap is not payment — it is the **journey**: request → approved → first invoice → mandate → active. Nobody has walked it end to end, and 0082's finding that a whole edition can be untested applies here too. |
| T7 the split, kept cheap rather than done | ⬜ **Planned** | Not built now. Written down so T1's seam has a stated purpose: if the public pages ever move to their own deploy, what must be true is that they import nothing from the console and that prices are generated from `@openmig/managed` at build time. **Both are properties of the code as first written, or they are a migration later.** |

## What this is

The owner's requirement: *"someone publicly needs to be able to see an overview
of the Ownpace managed service, have insight in features and costs,
register for it / buy it / pay, and then use it."*

Most of the machinery for the second half already exists — Mollie, invoices,
pricing, usage metering, tenants, RBAC. What does not exist is a way in: there
is no unauthenticated surface at all, and tenant creation through the API is a
deliberate 501. So this workplan is mostly **a front door and a legal
envelope**, not a billing system.

## Decisions already taken (owner, 2026-08-18)

| Question | Answer |
|---|---|
| How does someone become a customer? | **Request access, the owner provisions.** Self-serve is a later workplan once demand is real |
| Where do the public pages live? | **Inside `apps/web`** — built so a later split to a separate site with build-time prices stays cheap, because that may be the more secure long-run shape |

## The ordering that matters

The instinct is to build the pages first, because they are the visible part.
The correct order is close to the reverse:

1. **T5 (legal)** — it is the longest lead time and the only item that can stop
   a launch outright. A DPA is not something written the evening before.
2. **T4 (request → provision)** — because until a request can become a working
   tenant, the pages advertise something that cannot be delivered.
3. **T6 (the journey, walked)** — end to end, with a real Mollie test mandate.
4. **T2, T3, T1** — the pages themselves, which are the least risky part.

Building 1–3 first also means the pages get written by somebody who has just
watched the whole thing work, which is when the copy is honest.

## Two things worth flagging now

**Cost-recovery pricing is a promise, and a public page makes it a public one.**
ADR-0014 says price ≈ allocated infrastructure + operations, reviewed
periodically to stay break-even. Once that is on a public page it is a statement
customers can hold the operator to — including "why did it go up?". Worth
deciding whether the page states the *principle* (cost-recovery, reviewed, not
for profit) or the *numbers*, or both. Stating the principle without the numbers
is a legitimate answer and probably the durable one.

**The console assumes a tenant exists.** Every page in `apps/web` today is
behind auth and inside a tenant context. A public visitor has neither, so the
router change in T1 is not cosmetic — it is the first time this app has two
kinds of visitor, and getting the seam wrong shows up as an authenticated
component rendering for somebody who is not logged in.

## What is NOT in scope

- **Self-serve signup**, per the owner's decision. It becomes a workplan when
  request-access volume justifies it — and it will need email verification,
  rate limiting, VAT-number validation and an abuse story, none of which are
  needed now.
- **A designer's marketing site.** These pages should be honest, fast and
  accessible; making them beautiful is worth doing later and by somebody else.
- **Trials, discounts, self-serve plan changes.** No pricing tiers exist; the
  model is cost-recovery, and inventing tiers to fill a pricing table would be
  designing the product from the marketing page backwards.
