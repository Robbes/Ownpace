# Workplan 0093 — a front door somebody can knock on

> **In one line:** Invite-only onboarding: the `access_request` table and public `POST /api/access-requests` with its rate limit, the RequestAccess and AccessRequests screens, Zitadel OIDC sign-in with PKCE, `GET /api/me`, and grant and invitation claim under RLS.

## Status — 2026-12-27 (update this block at the end of every session)

**2026-12-27: the rest of the presses read against their doors; going back is said, and three
more are mended.** What 2026-12-26 left unread (presses on one item of a running migration,
anything a screen builds from a name, a person's own pages) was read against its door, some fifty
forms and presses, and each thing that looked wrong was read again on both sides before it was
changed.
- **Going back to an address once left**, the point open below, is said now: by the table's
  rule at every door, and by the step before the answer (0168's Status).
- **The export format on the page of a migration through the Drive card** was not drawn at all:
  the page is told the connection's kind and the section asked in the wizard's word (0153's
  Status).
- **The switch on Deletions** (0019 T3, ADR-0031) is the owner's alone at its door,
  `requireRole('owner')`, and its two presses were drawn for whoever opened the page. An admin
  pressed, twice for *on*, and read *"Insufficient permissions"*, in English; since the roles
  became two, every former member is an admin. Whoever is not the owner is told who can change
  it and is offered no press. The panel's own test carried a refusal that door never sent, and
  carries the door's now.
- **The folder press on the Sharing checklist** (0104 T3). For a WebDAV source a container's key
  is the folder's path, and both doors trimmed the key they were sent before looking for its
  group. A folder whose name begins or ends with a space answered `no_such_folder` at every
  press. The key is compared as it is stored, at the managed door and the appliance's.
- **Read, and left:** a link on *Finish* that is built from an appliance's migration id without
  encoding it, which an id holding `/`, `?`, `#` or `%` would break; the appliance's download of
  the permission list, which trims an id a mapping file may hold with a space at its end; and
  the withdrawal form on *Billing*, whose address is checked by a narrower rule than the sign-in
  service may admit, not traced to its end. None was met by anybody.

**2026-12-27: a name refused for a dot alone is told what to do.** Seen on 2026-12-26 while the
forms were read against their doors, and not built then: *St.Jan* is refused. So are *Fam.Jansen*,
*Gebr.Bakker* and *Chr.Lyceum*, names as many write them. The rule reads a dot between two words
of two characters or more as a web address, on purpose: nothing but a list of every ending a
domain has could tell *jansen* from one, and such a list grows. The answer was the one sentence
for every refusal, which names a web address, an e-mail address and a line break; whoever typed
*Fam.Jansen* at the form that asks for access saw none of the three, at the first thing this
product asks of them.
- **What is refused does not change.** A name that is refused for such a dot and for nothing else
  gets a sentence of its own, in both languages: what was read, and to put a space after the dot
  (`ORGANISATION_NAME_DOT_SAID`). It is that case only when the name passes once every such dot
  has its space, and that name is held to the limit before anything reads it. The sentence is a
  fixed one, with an example of its own and nothing of what was typed. The code stays
  `organisation_name_refused`.
- **Every door answers the rule's verdict**, so the form, the operator's grant and *Rename* say it
  without a change of their own, and each screen shows the door's sentence as it is.
- **Held by:** the rule's unit tests (eight names told, each taken with its space; six that keep
  the one sentence because something else is wrong too; the limit; what an expression reads), an
  integration test at each of the three doors, the Team page's unit tests, whose stand-in now
  answers with the rule's own verdict where it carried a sentence written by hand, and a browser
  case on a phone, in Dutch.
- **Not taken, the owner's to choose:** telling a name from a web address by a list of the
  endings domains have. It would let *Fam.Jansen* through as it is typed, and would have to be
  kept up: an ending the list lacks is a web address in a mail of ours.

**2026-12-27, records: the fixes of 2026-12-26 are on live.** alpha.50 took at 10:42 UTC (0132's
Status). With it: renaming an organisation that is still called after an address, the Nextcloud
address without a sign-in in it (0078), the folder named after a login with a backslash (0153), a
second move at *Your new address* (0168), and *Replace credentials* showing where the server is
(0078). Still open, as the entry below says: somebody going back to an address they once left.

**2026-12-26, afternoon: the two points left open that morning are built.** The owner asked for
them the same day (*"Add what you found but not build in the alpha."*).
- **A second move** is built in the step itself (0168's Status): the rows that end at an address
  being left move on with it, said before the answer and written first.
- **The *Replace credentials* panel** no longer shows a server's address, host and port as boxes,
  and its door no longer asks for them (0078's Status).
- **Still open: somebody going back to an address they once left.** The table then holds *A
  becomes B* and the step proposes *B becomes A*. Moving the earlier row on would say that A
  becomes A, and taking a row away is not the step's to do: it never deletes a row it did not
  add. The table refuses the proposal with *"A is changing too, to B. Use B as the new address"*,
  which is no way out for this person. The way out is to remove the earlier row on the Team page,
  and nothing says so yet.

**2026-12-26, later: every form read for the fault of that morning, and three more of its kind
mended.** The card's fault was one of a kind: a screen filled in what nobody typed, and its own
door refused it. So each form of the app was read against the door it sends to, for a box that
starts with something stored, computed or copied. Four more were found.
- **Renaming an organisation nobody named.** Such an organisation is called after what its first
  person wrote, in the end their address (this door's grant, and the code door), and the rename
  door refuses an address. *Rename* started its box with the stored name, so with what its own door
  refuses. For such a name the box now starts empty, the rule stands under the box before the door
  can say it, and whoever can rename the organisation reads once that its invitations leave the
  name out, with the door's own sentence behind the fold. Nothing tested renaming on that page at
  all. Ten cases do now, and the browser suite names such an organisation on a phone, in Dutch,
  where the name is an address of 63 characters.
- **Replacing a Nextcloud destination's password** asked for its address again (0078's Status),
  and **a folder named after a login with a backslash** was refused at *Set up* (0153's Status).
- **Open, not built: a second move.** Where somebody leaves an address that an earlier address
  change already ends at, *Your new address* proposes a change the table refuses (`chainedBack`).
  The refusal says what to change instead, in both languages. The page could offer that change
  itself: two writes, and a question of its own.
- **Open, seen on the way:** the *Replace credentials* panel shows a server's address, host and
  port as boxes, and that door stores none of them: a rotation replaces a secret, not where a
  migration is rooted (`connections.ts`). An address changed there is not stored, and nothing on
  the panel says so.
- **What this reading is.** Nearly forty other forms and presses were read once, each against its
  door, and found sound; the list is in the pull request. That is a reading, not a proof: the four
  above were read again and are held by tests. Not read: the presses on one item of a running
  migration (deletions, moves, failures, verify, finish), the folder pickers, and the presses on a
  person's own pages.
- **The managed gate lets somebody in who asked with an address alone** (0179's Status).

**2026-12-26, records: the fix for letting somebody in is on live.** alpha.49 took at 09:38 UTC
(0132's Status), an hour and a half after the owner reported the fault. In between, the owner let
somebody in by typing a name into the box (*"I let him in with changes organisation"*).

**2026-12-26: somebody who asked with an address alone can be let in again.** In #2546. The owner,
that morning, on live with alpha.48: *"I have people that want in alpha but organization has
mailadres. I can not let them in."* The card of a request filled its name box with `organisation`,
or else `name`, or else the asker's address, and sent whatever stood there back as the name. The
rule of 2026-12-25 holds a name typed on that card to a shape an address has not, so *Grant access*
answered `organisation_name_refused` for everybody who had asked with an address alone. The rule's
own tests typed a name into the box, and none let in a request that held an address alone. Two
changes. The box starts with what they told us only where that can be a name
(`nameToStartWith`), and is empty otherwise, with in grey what the organisation is called when it
stays empty and a line that says so. And the API judges the name once it has read the request: a
name that is refused and stands in the request as it came (its organisation, its name or its
address) was typed by nobody, and the organisation is named as with the box left empty. Any other
address, their own in other letters or with a word beside it, is refused as before, and the
request stays open. An organisation nobody named is still called after the asker's address, and
such a name is still left out of the invitation mails. Proofs: on PostgreSQL, a request of an
address alone let in with the box empty, with its own address sent back, and three words stored
before the rule sent back; three addresses still refused and the same request then let in under a
name. The card in a document, and in a browser on a phone: the box empty, the address in grey, and
a press that sends no name. On alpha.48 the way round it is to empty the box or type a name.

**2026-12-25, late: a name that is too long is refused before anything reads it.** Two of the rule's
expressions take time that grows with the square of what they read: the one for a mail address took
half a second on 32,000 characters. The rule had its length as the second of six conditions, so no
expression read a long name, and two million characters of the worst case were refused in 17 ms; but
only for as long as nobody moved that condition, and nothing tested the order. It is a statement of
its own now, before the expressions: by code units first, since a character is two at most and twice
the limit refuses without counting, then by characters as a person counts them. Five cases watch
what each expression read and whether the characters were counted; six breaks, each failing a case.
Nothing a name may be has changed.

**2026-12-25: what an organisation may be called, for alpha.48.** The sweep of 2026-12-23 noted it
(0006 §AH): the organisation's name is free text, and the invitation mail (0156 T3) carries it to
any address an owner or admin names, from Ownpace's own sender. The owner, asked on 2026-12-25
whether to hold the name to a shape: *"Yes, and check it in mail too"*.
- **Where it is typed.** The request form's `organisation`, the name an operator types at a grant,
  and an owner's rename (`PUT /api/tenants/:id`) go through `organisationNameFrom`
  (`packages/shared/src/organisation-name.ts`): no web address, no e-mail address, no line break and
  no character nobody sees, at most 80 characters. A name that fails is answered with one sentence
  in both languages (`organisation_name_refused`), and nothing is written. Both forms already show a
  server's sentence in the reader's language, so no screen changed.
- **Where it is carried out.** The invitation mail reads the name again
  (`organisationNameForMail`) and leaves its line out where the name would be refused today. That
  covers a name stored before the rule, and the names no door asks about: an organisation that
  nobody named is called after its owner's address, and the door for a recommendation's code asks
  for the person's own name. The mail still says who invited and where to sign in.
- **What it does not do.** It does not tell a real company's name from one somebody borrows: the
  shape keeps an address and a second sentence out, not a claim. Mails to an organisation's own
  people show its name as it is.
- **Tested.** The shape by 44 cases, of names as people write them and of what it keeps out; the
  three doors against PostgreSQL, each with what is stored afterwards; the mail in both languages.
  Eleven breaks, each failing a case.
- **The owner read the sentence** a refused name is answered with, in both languages, on
  2026-12-25 (*"Name rule: yes."*), and it merged in #2524.

**2026-12-23, later: the page for an account in no organisation is one to come back to (T7), for
alpha.42.** Somebody told there that they are in no organisation yet reloads the page to see whether
that changed, or comes back to it from the request form. The answer of the sign-in was still in its
address, so it was used a second time, and the page called a sign-in that had worked a failure and
signed the person out. The address loses the answer once it is used, and the page, opened without
one by somebody who is signed in, asks who they are again: let in or invited meanwhile, they go on
from there. And somebody let in after they signed in has the whole menu at once: the read that takes
them into their organisation tells the app so, where it kept only the answer about the texts.

**2026-12-23: an account has one organisation, at every door (T5, T7).** Somebody in two
organisations could open neither. The API refuses a request that does not say which one it acts on
(*The refusal is the interesting rule*, below), and the web app has no page that asks, so every
signed-in screen answered 400 `tenant_required`, in English, about a header. Two family members who
each ask for access, and one who accepts the other's invitation, is all it takes. Until the app
lets a person choose, no door adds a second organisation. Each refuses in the transaction that
would write it:

- *Join* on an invitation (`acceptInvitation`), which leaves the invitation open (0099);
- *Grant access*, for an address that is in an organisation in any role, or is invited to one.
  *Create a second organisation* is gone from the queue, and the field it sent does nothing;
- the first sign-in after a grant (`claimRequestedMembership`): it takes up one, the oldest, and
  only for somebody in none;
- the statement `operator.sh` prints to put somebody in an organisation by hand. No operator's
  command makes an organisation;
- a recommendation's code refused it already (`already_in`, managed 0066), which a test holds now.

The first two answer 409 `already_in_an_organisation`, *Join* in both languages with what to do.
Somebody in two from before reads on those screens what is so and what to do, in their language.
How one of the two ends is in the operator runbook, *Somebody in two organisations*. A closed
organisation counts until its purge, since a reopen gives it back: *Join* says so, and the runbook
says how to close one again at once.
`one-organisation-per-account.integration.test.ts` holds each door on a real database, and the
managed smoke asks the running API for a second grant and counts the organisations.

**The same day: the first screens say why, and have a way out (T3, T5).** *Request access*, the
sign-in page, the page the sign-in service sends the browser back to, and *Invitations* showed the
transport's own words for a refusal, *Request failed with status code 429*, and lost the reference
of a fault. They say the API's sentence in the reader's language now, as the other screens do
(`serverMessage`), and what goes wrong with the sign-in service has sentences of ours, in both. The
screen that says *Your account is not part of an organisation yet* has *Sign out*, as every
signed-in screen has. *Invitations* asked who is signed in as the sign-in's own pages do, so a
sign-in that had ended left somebody there, under *Nothing is waiting for you*; it goes to the
sign-in page now, and a list that could not be read is not called empty. A browser that keeps
nothing for this site is told what to allow, where it showed that browser's own English.
`scripts/a-caught-error-shown-as-it-is.unit.test.ts` finds the next page or component that shows a
caught error as it is.

**2026-12-18, index pass (0147 T3):** T2's row says `access-requests.integration.test.ts` has *5
cases, **not run***. That was true where the row was written, with no container runtime. CI's
integration job runs every `*.integration.test.ts` (`vitest.config.ts`:60), and T2b's row records
its first run of this file, which is `apps/api/src/routes/access-requests.integration.test.ts`
today. What a given run answered is read from CI and not claimed here. T2 stays ✅.

**2026-10-04: a body that would not parse is the caller's 400, and stays out of the log (T2e).**
Found by #1490's review, on a real local Postgres. A body `express.json()` could not parse
reached the API's last handler. It was answered 500 "a fault on our side", and `serverFault`
logged the error object, whose `body` is the raw request text. So on this route a stranger's
address, note and trap value reached the log, against the rule the route keeps (§17). The fix's
own review found one more: a gzip, deflate or br body that does not decompress was still a 500,
because zlib's error names no type. Now the parsers mark what they hand on, and it is a 400. Fixed on
branch `claude/ownpace-public-readiness-y7orc6-a-body-that-would-not-parse`, not merged.

**2026-10-04: the request form has a spam trap (T2d).** The audit (H14) found nothing in front
of `POST /api/access-requests` but the rate limit, and the public site's buttons lead to it. The
owner was asked whether the form should get a spam trap before the site goes public, and
answered *"Honeypot now (Recommended)"*: *"One hidden field people never see or reach (skipped
by keyboard and screen readers). A submission that fills it gets the same 'received' answer, but
nothing is stored and no mail is sent; only a count is logged. No CAPTCHA, no third party, no
tracking."* Not chosen: *"Honeypot plus a time check"* (the timing comes from the browser, a bot
can fake it, and a fast person with autofill could be caught) and *"Park it"* (rely on the
60-an-hour limit until self-service, T2c). Merged in #1490. T2c stays deferred:
this is a separate measure, and the limit's size is unchanged.

| Task | Status | Evidence |
|---|---|---|
| T0 Self-service or invite-only (owner) | ✅ **Decided 2026-08-22: invite-only** | Asking is part of the service; granting stays the owner's own act. Self-service needs a Mollie checkout in front of everything below and gains nothing the first customers need. |
| T1 Somewhere for a stranger to ask | ✅ **Done 2026-08-22** | `packages/managed/migrations/0002_a_door_somebody_can_knock_on.sql` — `access_request`, the one table in either chain with no `tenant_id` on the way in. 5 cases in `packages/managed/src/access-request-under-rls.unit.test.ts`, served as `app_user`, the role the API really runs as. |
| T2 The route anybody can reach | ✅ **Done 2026-08-22** | `POST /api/access-requests`, unauthenticated like `/health` and `/metrics` and unlike them a WRITE. `apps/api/src/knock-limit.ts` (6 unit tests) + `access-requests.integration.test.ts` (5 cases, **not run** — no docker here). |
| T3 A page to ask on | ✅ **Done 2026-08-22** | `apps/web/src/pages/RequestAccess.tsx` at `/request-access`, public and managed-only, EN + NL. 8 tests, including that a blank optional field travels as ABSENT rather than `''`, and that a `?tier=` nobody offers is ignored. |
| T4 The site's button leads there | ✅ **Done 2026-08-22** | `site/build.mjs` — every call-to-action button now links to the app; the footer's support address stays a support address. 2 guards in `site/site.unit.test.ts`, both shown to fail on revert. |
| T2b The limit that would have refused the sixth customer | ✅ **Done 2026-08-22** | CI's first run of `access-requests.integration.test.ts` failed with `expected 429 to be 400` — the suite's own sixth request. The cause was not the test: `DEFAULT_KNOCK_LIMIT.max` was 5/hour keyed on `req.ip`, which behind an ingress is the ingress, so it was **five access requests per hour for the entire service**. Raised to 60 and sized as a service-wide cap, made configurable (`ACCESS_REQUEST_MAX_PER_HOUR`, refusing a bad value rather than falling back), and `TRUST_PROXY` added so the limiter *can* be per-caller. The 429 now has its own integration file — nothing had tested it, which is why this surfaced as two confusing failures instead of one clear one. |
| T2c The limit is sized for the door it is behind | 🕓 **Deferred, owner 2026-09-01** — do it WITH the self-service change, not after | Sixty an hour service-wide is right while granting is an operator's act: every knock is a row a person reads, so the rate a person can keep up with is the right rate. Self-service ends that premise and the number goes up, sized to what the infrastructure supports. **Raising it alone is the wrong half**: the key is `req.ip`, which behind an ingress is the ingress, so a bigger GLOBAL cap is one runaway script away from refusing every real signup — the 5/hour defect of T2b further along. Set `TRUST_PROXY` so the bucket is per caller, THEN raise `ACCESS_REQUEST_MAX_PER_HOUR` against the relay's send rate and the ingress's own limits. Pinned in `apps/api/src/knock-limit.unit.test.ts`: the set of unauthenticated WRITE routes is asserted, so a self-service signup appearing goes red naming the file, and the note is read at the moment it matters rather than remembered. |
| T2d A trap for a knock no person made | ✅ **Done 2026-10-04, merged in #1490** (the owner, 2026-10-04: *"Honeypot now (Recommended)"*; not *"Honeypot plus a time check"* or *"Park it"*, see the note above the table) | One optional field, `website`. The form draws it off-screen (not `display: none`), under `aria-hidden`, with `tabIndex={-1}` and autofill off, and sends it only when filled, so a person's request is the one it was. The route checks it after the rate limit and the validation: a request that fills it is answered `201` with the same body as an accepted one (one `RECEIVED` value, which carries no id), writes no row, mails nobody, and logs one line with a running count and nothing of the request. It does not wait for a mail, so it can come back sooner; the code is public, so that hides nothing. Empty, spaces, `null` or absent is a person's request, as before. Any other value is filled, a number or a list included: the schema takes any value, so a filled trap never gets a 400 that names it. Guards written first: `apps/api/src/routes/a-knock-no-person-made.unit.test.ts` (PGlite, channel on; 8 of 14 failed on the unchanged code), 3 cases in `access-requests.integration.test.ts` (2 failed before) and 1 in `access-requests-rate-limit.integration.test.ts` (passed before too; it pins that the limit runs first), and `apps/web/src/pages/a-knock-no-person-made.unit.test.tsx` (7 of 7 failed before). All green after; the integration files ran on `scripts/local-pg.sh`. `apps/api/docs/openapi.yaml` documents the field. No new route, so `knock-limit.unit.test.ts` is unchanged. |
| T2e A body that would not parse | ✅ **Done 2026-10-04, merged 2026-10-05 in #1495** (`d6d5f5a1`; found by #1490's review) — *was:* 🔨 **Fixed 2026-10-04 on branch `claude/ownpace-public-readiness-y7orc6-a-body-that-would-not-parse`, not merged** | A body the parser refused went on to the API's last handler as an error: 500 "a fault on our side", and `serverFault` logged the error object. For a body that would not parse, that object carries the raw text as `body`, and V8's message can quote part of it. The same held for a body too large, a charset or an encoding the parser does not read, and the form parser. Now `apps/api/src/unreadable-body.ts`, mounted just before that handler, answers the parser's 4xx refusals with their own status, as `{ error, message }`: 400 `body_not_json`, 413 `body_too_large`, 415 `body_encoding_unsupported`, any other 4xx `body_unreadable`. A gzip, deflate or br body that does not decompress, or a gzip stream cut short, is 400 `body_unreadable` too. Its zlib error has a 4xx status but no `type`, so the review of this fix found it still answered 500 and recorded as `api.unhandled`. Now every body parser is mounted through `readingTheBody`, which marks each error it hands on, and a parser's 4xx is the caller's whatever its shape; the line names it `content.decode.failed`, never zlib's message. Nothing of the body is in the answer. The log gets one line: the parser's type, the method and the path, with a link as `:link` and no query, as `access-log.ts` keeps a path. Never the body, never the parser's message. No reference and no `api.unhandled` event, since it is not a fault of ours. The parser's own 5xx and every other error still go to `serverFault`, which now prints an error without its `body`, in its `cause` and its `errors` too (`loggableError`); an error with no body prints exactly as before, and nothing that calls it relied on a body in the log. The report route's own parser (0130) already answered 400, 413 and 415 and logged nothing; the new guard confirms that on the real app. A compressed body that does not decompress was a 500 there too; its parser is now marked the same way, and it answers `invalid_report`. Guards first: `apps/api/src/a-body-that-would-not-parse.unit.test.ts`, on the real app from `index.ts` (10 of 11 failed on the unchanged code; the report-route case passed), and 2 cases in `server-fault.unit.test.ts` (1 failed before; the other pins that an error with no body prints as before). The review's 7 cases, sent with `node:http` so the bytes arrive as sent: 6 of 7 failed on the first fix (the control, a gzip, deflate or br body that decompresses to bad JSON, passed). 24 of 24 green after. `apps/api/docs/openapi.yaml` says it in its description. |
| T5 An issuer, and a sign-in that is not a paste box | ✅ **Done 2026-08-22 — [ADR-0042](../adr/0042-who-holds-the-passwords.md) accepted by the owner**, on the condition that switching stays cheap; T5b and T5c below are the two halves | The owner asked for research rather than defaulting to the arch doc's Zitadel mention. Six candidates weighed on the stated criteria; the finding that reframed it is that `auth.ts:339` already overwrites the token's `role` from `tenant_member`, so the issuer needs `sub` and `email` and nothing else — which means we are not shopping for a multi-tenant IdP at all. Proposal: Zitadel, pinned, integrated through standard OIDC ONLY so the choice is reversible; Keycloak named as the fallback that move lands on. |
| T5b The claim surface, narrowed | ✅ **Done 2026-08-22** | ADR-0042's second operative rule, implemented. `assertRequiredClaims` is `sub` + `email`; `tenantId` and `role` are optional and read only where an issuer still mints them. Tenant resolution: an explicit `X-Ownpace-Tenant` header, else the claim, else the subject's single membership — and a **refusal** when several are possible, naming the choices. Migration 0003 adds the one SELECT policy that lets a subject read their own memberships; `withSubject` sets `app.current_user` for it. `GET /api/me` answers "where may I go". 6 + 9 + 2 cases; the policy test fails four ways on an over-broad policy. |
| T5c The browser half — a button, not a paste box | ✅ **Done 2026-08-22** | `apps/web/src/services/oidc.ts` — authorization-code + PKCE (S256), **no library and no provider's URL shapes**: every endpoint read from the issuer's discovery document, which is what keeps ADR-0042's replaceability true on this side of the wire too. `/auth/callback` exchanges the code, then `GET /api/me` says which organisation — a token is not a session. The paste box stays for deployments with no issuer yet, but folds behind a disclosure and under its own label once there is one. 19 + 5 + 7 cases; `GET /api/me` gains the 7-case integration file it was missing. |
| T5d The 500 that only a served request could find | ✅ **Done 2026-08-22** | CI's first real `GET /api/me` returned **500** five times out of seven: `invalid input syntax for type uuid: ""`. Not a broken test — a broken policy. `SET LOCAL` reverts to the SESSION value, which for a setting never assigned at session level is the EMPTY STRING, so from the second transaction on a pooled connection `current_setting('app.current_tenant', true)` is `''` and `''::uuid` RAISES. Permissive policies are OR'd and all are evaluated, so a subject-scoped read of `tenant_member` ran the tenant policies too and the query failed. Migration `0004` makes those four policies `NULLIF(…, '')`-safe; `guc-decay-under-rls.unit.test.ts` reproduces the decay and fails four ways without it. |
| T6 A privileged provisioning path | ✅ **Done 2026-08-22** | And the 501's stated reason turned out to be **wrong**: scoping to the id you are about to mint satisfies `tenant_isolation_insert` exactly, so `app_user` can create a tenant with no privileged connection at all (probed, not assumed). What genuinely is privileged is READING the queue — `access_request` refuses `app_user` at the GRANT level. So the privilege went into the database as `platform_operator` + policies (migration 0005), not into the API as an owner-credentialed pool. `GET /api/access-requests`, `POST /:id/grant`, `POST /:id/decline`, behind `authenticateSubject` because an operator has no tenant. Granting writes a tenant, an owner **invitation**, and the settled request in one transaction. 12 + 8 RLS cases, 9 integration. |
| T6b An invitation you can actually accept | ✅ **Done 2026-08-22** | A gap that predates T6: `members.ts` has written `status='invited'` rows with a `pending:` placeholder since workplan 0039, its comment promising the id "is replaced with the real user id on acceptance" — and **nothing ever replaced it**. `authenticate` matches `status='active'` only, so every invitation ever written was unusable. Migration 0006 adds the two policies that let a person claim one, bounded by `app.current_email` (set only when the issuer asserted `email_verified`) on the way in and by "must become active and name this subject" on the way out. |
| T7 The owner's queue, on a screen | ✅ **Done 2026-08-22** | `apps/web/src/pages/AccessRequests.tsx` at `/access-requests`, managed-only, EN + NL. Waiting / granted / declined, each request in the asker's own words, grant with an editable organisation name, decline behind a confirm. The prerequisite is fixed: `/api/me` moved to `authenticateSubject` and now REPORTS resolution instead of refusing — 403-for-no-membership was making the product unusable for the one person meant to grant everybody else's access. 6 screen cases + 7 callback cases; 2 `/api/me` integration cases rewritten. |

## Why this exists

Workplan 0092 T4 established what the path from stranger to signed-in customer
actually was, and it was six steps of which three were the owner's inbox: the
site's only call to action was a `mailto:`, the owner ran `seed-managed.sh` on
the reference box, and a JWT valid for seven days was emailed back to be pasted
into a textarea. The owner chose invite-only on 2026-08-22, which keeps the
shape — a person decides who gets in — and moves the asking into the service.

T1–T4 are that first half, built. What is left (T5–T7) is the half that turns a
granted request into somebody who can sign in, and it forks on a decision that
has never been written down.

## Three constraints that shaped this, none of them obvious

### The form cannot live on the website

`deploy/compose/www-nginx.conf` serves the site with:

```
Content-Security-Policy: default-src 'none'; img-src 'self'; style-src 'unsafe-inline';
                         base-uri 'none'; form-action 'none'; frame-ancestors 'none'
```

`form-action 'none'` forbids every submission and `default-src 'none'` leaves no
`connect-src`, so a `fetch` is out too — and the site ships no JavaScript at all.
That CSP is not an accident to route around; it is what makes the site a
*document*. A form there would need it relaxed on every page.

So the site's button became a LINK to `app.<env>.ownpace.eu/request-access`, and
the form lives in the app — which already has JavaScript, an API client and form
plumbing, and where the request page belongs anyway: it and `/login` are the same
front door, one for people who have an account and one for people who do not.

`site.unit.test.ts` now guards both halves — that the button reaches the app, and
that no `<form>` ever appears in a built page, because that CSP refuses the
submission *silently*, with nothing logged anywhere the owner reads.

### `access_request` cannot be protected the way everything else is

Every other table in both chains is tenant-scoped and protected by
`tenant_isolation_*`. A request PRECEDES a tenant — that is what the row is — so
there is no tenant to scope it to and no policy of that shape to write. Leaving
RLS off is not an option either: `app_user` would then read every request from
any tenant-scoped request thread.

What stands in for it: **RLS on, exactly one policy, for INSERT**, plus an
explicit `REVOKE SELECT, UPDATE, DELETE … FROM app_user` because the shared
chain's `ALTER DEFAULT PRIVILEGES … GRANT SELECT,INSERT,DELETE,UPDATE ON TABLES`
would otherwise hand it over by default. Anyone may knock; nobody holding a
tenant token can read what anybody else wrote. The privileged path connects as
the DB owner, which RLS does not apply to — the same asymmetry that makes
`POST /api/tenants` answer 501 today.

Writing the test found that the two protections are not redundant, and which one
fires: the REVOKE bites first, so a tenant-scoped read gets
`permission denied for table access_request` rather than an empty result. That is
the better failure and it is what the test asserts — an empty result is
indistinguishable from "there are no requests", so a day when both protections
had been dropped would look exactly like a quiet day.

### A public write needs four things, not one

`/health`, `/version` and `/metrics` are already unauthenticated, and the
reasoning for each is written down. This is the first unauthenticated route that
WRITES, which is the whole of the difference:

1. The database grants `INSERT` and nothing else (above).
2. Every field is length-capped in the route, before the insert. Otherwise a
   public form is a free 100kb-per-request writeable store — `express.json()`'s
   default limit being the only other ceiling.
3. A refusing rate limit. **Not** `RateBudget`, whose `acquire` waits rather
   than refuses — right for a provider quota, exactly wrong for an abuse gate,
   where waiting is a queue of attackers holding request threads open. Not
   `express-rate-limit` either: a new runtime dependency for twenty lines on a
   service whose real protection is the ingress.

   **Sized as a service-wide cap, and that took a CI failure to get right.** The
   key is `req.ip`, which without `trust proxy` is the INGRESS's address — so
   one bucket serves everybody. The first version said five an hour, reasoning
   that "too strict is the safe direction to be wrong in". It is not: five an
   hour across the whole service refuses the sixth real person that hour, and
   no log line would say so. Sixty still bounds a runaway to ~1,400 rows a day,
   which is the actual job. `TRUST_PROXY` now exists so a deployment that knows
   its ingress gets true per-caller limiting, because the old comment promised
   that and gave no way to do it.
4. **The response is identical whatever happens** — new address, known address,
   already granted. Anything else is an account-enumeration oracle. It is also
   the honest answer: from the asker's side all three genuinely are "we have it,
   a human will read it".

## T5 — researched, and the question turned out to be a different one

The owner asked (2026-08-22) for research rather than taking the arch doc's Zitadel
mention as decided: open source, low management effort, stable, scales far enough, fits
the product. [ADR-0042](../adr/0042-who-holds-the-passwords.md) is the result and is
**Proposed**, not Accepted — the decision is the owner's.

**The server half already exists.** `apps/api/src/middleware/auth.ts` verifies against a
remote JWKS with `jose`, honours `iss`/`aud`/`exp`, and prefers that over the symmetric
`JWT_SECRET` when `JWT_ISSUER` is set. `tenant_member` keys on a `text` `user_id` — an
external subject — with roles and invite status modelled. No password column anywhere,
which is the design.

**What has never been decided is which issuer.** The arch doc names Zitadel in §7.3 and
§18; there is no ADR, no row in the register, and nothing in `deploy/` mentions it.

### The finding that changed the answer

Every comparison article concludes "multi-tenant product, therefore multi-tenant IdP".
That is wrong here, and the code says so. `assertRequiredClaims` demands `sub`, `email`,
`tenantId` and `role` — and eleven lines later:

```ts
role = membership.role;                       // auth.ts:339
```

**The token's `role` is overwritten from `tenant_member` on every request.** It is
already dead weight. `tenantId` is not a fact about the user either — it is which tenant
the session is acting on, which `tenant_member` can answer from `sub`.

So the issuer must mint `sub` and `email`, both standard OIDC, and nothing else. We are
not shopping for organisations, projects or role mappings — we have those, in tables,
under RLS. We are shopping for the least trouble that is a real OIDC issuer with a login
page, which is exactly what the owner asked for.

It also means **the issuer is replaceable**, and ADR-0042 makes keeping it that way an
operative rule rather than a hope: standard OIDC only, no issuer-side tenancy, no
issuer-specific API in our code.

### What was weighed

| | License | Origin | Shape | Why it did or did not win |
|---|---|---|---|---|
| **Zitadel** | AGPL-3.0 core since v3; APIs/SDKs Apache-2.0 | 🇨🇭 | One Go binary + Postgres, ~256 MB idle | **Proposed.** Reuses the Postgres we run; Swiss jurisdiction is on-message. Against it: documented self-hosting churn — Login UI split into its own service, v1 API deprecations, config "easy to get wrong and hard to diagnose", projection replay on upgrade. Bought down by using none of the surface that churned, pinning, and a cheap exit. |
| **Keycloak** | Apache-2.0 | 🇺🇸 IBM | Java/Quarkus | **The named fallback.** Most mature, genuinely Apache — but a documented 1250 MB base plus ~300 MB non-heap is more than the rest of the managed stack together, and US governance sits badly in a product about leaving US cloud. |
| **Authentik** | MIT | 🇺🇸 | Python: server + worker + Redis + DB | Four moving parts to Zitadel's one; majors carry breaking changes with a mandatory backup and no supported downgrade. |
| **Ory** (Hydra+Kratos) | Apache-2.0 | 🇩🇪 | Two Go services | Best jurisdiction fit, and **neither ships a login UI** — you build the screens, which is the work this exists to avoid. |
| **Logto** | MPL-2.0 | — | Node + Postgres | Reasonable second; lost on jurisdiction with no operational advantage to offset it. |
| **Authelia** | Apache-2.0 | — | Go, YAML | **Disqualified on capability**: a forward-auth product whose OIDC provider is a bolt-on. |
| *Roll our own* | — | — | none | Fewest services, and refused on principle rather than effort: hashing, resets, enumeration, MFA, lockout, revocation and breach response, permanently, for a product sold as a safer place for someone's mail. |

### What was built

Zitadel in `deploy/compose/managed.yml` against the existing Postgres, provisioned by
`setup-zitadel.sh`; `JWT_ISSUER` / `JWT_AUDIENCE` on the API; the claim surface
narrowed; and — T5c — the browser half, so the paste box is no longer the way in.

### The browser half, and the two things it does not do

It uses **no OIDC library**. The flow is ~120 lines of `crypto.subtle` and `fetch`,
and the alternative is a package in the bundle on the path that authenticates people.
It also hard-codes **no endpoint**: `authorization_endpoint` and `token_endpoint` come
from the issuer's own discovery document, exactly as the API reads `jwks_uri` from it.
`no-issuer-lock-in.unit.test.ts` already scans `apps/web/src`, so a convenient
`/oauth/v2/authorize` fails the build rather than quietly pinning the product.

The client is **public** — no secret. This is a single-page app; a confidential client
would mean shipping a secret to every visitor, which is not a secret. What proves the
exchange instead is a verifier only that tab ever held, kept in `sessionStorage` rather
than `localStorage` because it is good for one exchange and a value that outlives the
flow can be replayed against a later one.

Three things are refusals rather than retries, and each has a test that fails on
removal: a **state mismatch** (without it somebody can hand a victim a callback URL
carrying the attacker's code, and the victim ends up signed in as them), a discovery
document **declaring a different issuer**, and a **second exchange of the same code** —
StrictMode double-mounts every effect, an authorization code is single-use, and the
second attempt would draw a failure over a sign-in that actually worked.

**`import.meta.env` is not shared between modules.** Vitest gives each file its own,
so a test cannot set what another module reads — which is why the config is an argument
with the build's value as its default, and the environment read is one pure function.
That is the same conclusion `edition.ts` reached from the other direction.

### Narrowing the claims turned out to need a policy

`assertRequiredClaims` is `sub` + `email` now. `role` was pure ceremony — `auth.ts`
overwrites it from `tenant_member` eleven lines after reading it. `tenantId` was the
real work, because it is not a fact about the user at all: it is which tenant the
session acts on.

Resolving it from the database ran straight into the isolation model. Every policy on
`tenant_member` is `tenant_id = current_setting('app.current_tenant')`, so reading the
table requires already knowing the tenant — and the question is precisely which tenant.
A request carrying only a subject sees no rows and cannot find out.

Two obvious answers were both wrong. **Connecting as the owner** for that one lookup
bypasses RLS entirely, and the API may not even have owner credentials — `getDbPool`
prefers `APP_DATABASE_URL`, because workplan 0011 T1 put the request path on `app_user`
so RLS is always in force. **Putting the tenant back in the token** is the thing
ADR-0042 decided against, and `auth.ts` already shows why it would be theatre.

So: one more SELECT policy (migration 0003), matching `user_id` against a new
`app.current_user` that `withSubject` sets. Policies are permissive and OR'd, so it
ADDS "my own memberships, in any tenant" and takes nothing away — and because
`current_setting(…, true)` answers NULL when unset, `user_id = NULL` is never true and
an ordinary tenant-scoped request sees exactly what it saw before. That last property
is the one worth a test rather than an argument, and it has one.

**`withSubject` is not a lighter `withTenant`.** It sets no tenant, so every other
table's policies still refuse it — and they refuse rather than return empty, because
they cast the setting to `uuid` and a GUC that has been `SET LOCAL` earlier in the
session lingers as an empty string. That is written down where a reader will hit it.

### The refusal is the interesting rule

A subject in two organisations, with no explicit choice, is the one case that cannot
be guessed. Taking the first would silently serve somebody the wrong organisation's
mail, and there is no error afterwards — it just looks like their data. So it refuses
with 400 (they are allowed in; they have not said where) and **names the choices**,
because a client that must ask a person which organisation needs the list.

*2026-12-23:* no web page ever asked, so somebody in two was locked out of both. The refusal still
names the choices, for a program; its sentence is for the person now, and no door adds a second
organisation (Status).

`GET /api/me` is the other half: the one route that works before a tenant is known.

It is also the one the refusal has to carry, because `authenticate` refuses *before*
the route runs — so `/api/me` cannot be what tells a client its options, and the 400
body has to. `me.integration.test.ts` pins exactly that, along with the role coming
from the database on a token that claims a different one.

### What the integration test found on its first run — T5d

Five of its seven cases returned **500**. The route was right; the policy was wrong,
and the reason is worth keeping because the intuition that hides it is so natural.

`SET LOCAL` "reverts at COMMIT" — to the SESSION value. For a custom setting never
assigned at session level, that value is the **empty string**, not unset. So
`current_setting('app.current_tenant', true)` answers `''` from the second
transaction on a pooled connection onwards, and `''::uuid` is not a mismatch, it is
an **error**. Raised inside a policy, it fails the query, which is a 500.

That only bites where a table is read with no tenant set — and migration 0003 had
just created the first such table. Permissive policies are OR'd and Postgres
evaluates all of them, so the subject-scoped read ran the four tenant policies too.

**The sibling unit test could not have caught it.** `own-membership-under-rls.unit.test.ts`
runs on a PGlite connection that has never held a tenant, where the setting really is
NULL and `NULL::uuid` is fine. The decay needs one earlier tenant-scoped transaction
on the same connection — which every served request does and no unit test did. That
gap is now closed by `guc-decay-under-rls.unit.test.ts`, whose every case begins by
serving one tenant-scoped request; without that line they all pass against the broken
policies, which is exactly how this reached CI.

Migration `0004` wraps the cast in `NULLIF(…, '')` **on `tenant_member` only**. The
other 116 tenant policies guard tables reached only through `withTenant`, which always
sets a real uuid, so the empty string cannot reach their cast — and rewriting 116
security predicates to fix a condition that cannot arise is the kind of churn where
one typo silently opens a table. The rule that replaces the churn: *a table reachable
under `withSubject` must have NULL-safe tenant policies*, written down in `withSubject`
itself, where the next person will be standing when it matters.

`set_config('app.current_tenant', NULL, true)` was the other candidate fix and does
not work — it leaves the setting as `''` as well. That is asserted, so nobody has to
re-derive it.

## T6 — the privilege was not where the comments said it was

`POST /api/tenants` has answered 501 with a confident explanation: RLS "requires
the new row's id to equal `app.current_tenant`, which a freshly-created tenant
never satisfies". Migration 0002 repeats it, and concludes that provisioning must
therefore run as the DB owner.

**It is not true.** `tenant_isolation_insert` is `WITH CHECK (id =
current_setting('app.current_tenant')::uuid)` — so scoping to the id you are
*about to mint* satisfies it exactly. Probed under PGlite as `app_user` before
any of this was designed: the tenant and its first member both inserted, no
privileged connection anywhere.

What genuinely is privileged is the other half. `access_request` refuses
`app_user` at the GRANT level — `permission denied for table`, before RLS is even
consulted — because 0002 revoked SELECT deliberately. So the privileged thing was
never provisioning; it was **reading the queue and deciding**.

That inverted the design. The obvious build — an owner-credentialed pool inside
the API — would have put back exactly what workplan 0011 T1 removed, and for a
product whose pitch is custody, "one bug in one route bypasses every policy" is
the wrong trade. Instead the privilege is a row and four policies:

| | |
|---|---|
| `platform_operator` | who may answer the door. No tenant, no role levels, no self-service |
| `own_operator_row` | you can see YOUR row and no other — the check answers "am I one", never "who is" |
| `operator_may_read` / `operator_may_decide` | `access_request` becomes visible and decidable to a subject named in that table |

`app_user` gets SELECT on `platform_operator` and nothing else, so an operator
cannot appoint another one — that stays the owner's own act, over the owner
connection, through `pnpm --filter @openmig/api operator:add`. Asserted, not
just intended: the RLS suite tries the INSERT and the DELETE and gets
`permission denied` for both.

**No DELETE on `access_request` for anybody, operator included.** A request is
decided, never erased. An operator who could delete could make a refusal
disappear, and the queue's whole value as a record is that it cannot.

*2026-09-27, workplan 0139 T6: still true of every person, and a declined request
now ages out on a stated date.* The owner decided that a declined request is
deleted 30 days after its decision (0139 open question 2 (a)). The nightly
retention job does it, over the owner connection; `app_user` still has no DELETE.
A granted request goes with its organisation, and an open one stays while it is
open.

### Granting is three writes or none

A tenant, an owner row, and the request marked granted against that tenant id.
Split across transactions, a failure between them leaves either an organisation
nobody asked for or a request pointing at one that does not exist — so
`withSubjectAndTenant` holds both scopes for the one transaction that does all
three. The tenant it is scoped to is the one being CREATED, which is what makes
holding both unremarkable: the tenant is empty, so the tenant half of the scope
grants sight of nothing.

Said plainly rather than left for a reader: that only an operator may *read or
decide* a request is enforced by the database. That only an operator may *create
a tenant* is not — `tenant_isolation_insert` asks only that the id match the
scope. It is guarded because provisioning only ever happens inside deciding,
which is guarded. A caller that got past that would mint an EMPTY organisation
owning nothing that was anybody else's.

### What CI found, twice

The integration suite is the only place these run — no Docker in the sandbox —
and its first two runs each produced something real.

**One: an assertion that counted the wrong thing.** `expected 8 to be 1`, from
`SELECT count(*) FROM tenant` after granting. That counts every tenant every
other integration file created, not the one this grant made. The 409 assertion
above it passed, so the route was right throughout. It now asks the property
that was meant — the request still points at the organisation the first grant
provisioned.

That failure also exposed something that had not fired yet: this file's
`beforeEach` ran a blanket `DELETE FROM access_request`, and integration files
run in PARALLEL (only the `ui` project sets `fileParallelism: false`). It was
deleting rows out from under two sibling files mid-assertion, and they were
doing the same back. It passed by luck. The rate-limit file had already set the
convention — `WHERE email LIKE 'flood-%'` — so every row this file writes now
carries a `t6-` marker and every cleanup is scoped to it.

**Two: the foreign key and the check constraint were saying different things.**
`access_request.tenant_id` was `ON DELETE SET NULL`, and the row also has
`CHECK ((state = 'granted') = (tenant_id IS NOT NULL))`. Deleting a tenant a
granted request points at tries to null the column and lands on exactly the
state the CHECK forbids — so it fails, with a message naming a constraint on a
column nobody touched in a table nobody mentioned.

The database was right to refuse; the schema was wrong about why. Migration 0007
makes it `ON DELETE RESTRICT`, which is the actual intent: the queue is a
RECORD, and a request that was granted was granted — deleting the organisation
later does not unmake that. Relaxing the CHECK instead would allow a row reading
`granted` while naming nothing, which is the one thing migration 0002 went out
of its way to forbid.

The rule that falls out, worth stating because nothing in the product does this:
**decide what to do with the requests before deleting a tenant.** Non-destructive
by default (ADR-0024) means the product never deletes one; this is for an
operator clearing up by hand, and for tests, where the fix is to delete the
requests first.

## T6b — the invitation nobody could accept

Granting writes an owner row for a person who has never signed in. They have no
subject, and there is no way to know one before they do; keying the row on their
email instead would mean whoever registers that address inherits the
organisation.

`members.ts` has had the answer since workplan 0039 — `status='invited'` with a
`pending:<uuid>` placeholder, and a comment saying the placeholder "is replaced
with the real user id on acceptance."

**Nothing ever replaced it.** `authenticate` matches `status='active'` only, so
every invitation this product has ever written was a row its holder could not
use. That was invisible because nothing downstream of an invitation was tested.

Migration 0006 closes it with two policies, and NEITHER HALF IS ENOUGH ALONE:

- `see_own_invitation` + the `USING` half — the row must be an open invitation
  addressed to `app.current_email`, which `withSubject` sets only when the caller
  passed a verified address, and `auth.ts` passes one only when the issuer
  asserted `email_verified: true`. An issuer that does not assert it gets no
  claim rather than a trusting one.
- The `WITH CHECK` half — what the row becomes must be active and name THIS
  subject. Without it a claimant could rewrite a row they were allowed to touch
  into somebody else's membership.

The SELECT policy is not decoration. An `UPDATE` whose `WHERE` reads the row has
SELECT policies applied too, so without it the claim matched nothing and silently
no-opped — which is what the test caught, and why the happy path is asserted as
loudly as the refusals.

`auth.ts` attempts the claim at exactly one moment: when tenant resolution is
about to refuse with 403. That is the state a person is in on their first sign-in
after being granted, and nowhere else. A 400 (several memberships, none chosen)
does not trigger it — that request is already answerable.

## T7 — the screen, and the refusal that had to become an answer

`/api/me` used `authenticate`, and inherited its refusals: no membership → 403,
several → 400. Both are right for a tenant-scoped route and wrong for the one
route asked from OUTSIDE the boundary, because "nowhere yet" and "two, and you
have not said which" are ANSWERS to the question it exists to ask.

It also made the product unusable for a **platform operator**, who belongs to no
organisation by design — the web app could not hold a session for the one person
meant to grant everybody else's access. So the route moved to
`authenticateSubject`: same verification, same JWKS path, same 401s, no tenant
required. **Every other route keeps `authenticate` and keeps refusing** — the
400 and its list still exist wherever a tenant is genuinely required.

The response gained `operator`, which decides whether the nav offers the queue.
It is a hint and never a permission: the queue is guarded by policies on
`access_request`, so a client that got it wrong shows or hides a link and is
told nothing either way. The route is deliberately NOT gated in the router for
the same reason — a second, weaker copy of a rule the database already enforces
is the copy that rots.

Sign-in now lands somebody in one of three places, and the two that are not the
dashboard are the point: an operator goes to the queue; somebody in no
organisation and not an operator is TOLD SO, rather than being sent to a
dashboard whose first request 403s. That second case is a real state — waiting
on a grant, or holding an invitation that did not bind because the issuer never
verified their address — and the version of it that says nothing is the version
that becomes a support ticket.

The screen says two things out loud rather than implying them: granting creates
the organisation but the person becomes its owner **on first sign-in**, not on
click; and **no email goes out**, because the product does not send invitations
(the same sentence `Tenants.tsx` already has to say about inviting a member).
Somebody still has to tell them.

## Gates

`pnpm lint` · `pnpm typecheck` · `pnpm test` — green (2026-08-22): 307 files, 3452 tests.

`pnpm test:integration` ran for the first time on **PR #494**, and found T2b —
a real bug in the shipped limit, not a broken test. That is what the PR was for.
The database half of T1 was already proven locally: `access-request-under-rls.unit.test.ts`
applies both migration chains under PGlite and serves as `app_user`, which is
the role that matters.
