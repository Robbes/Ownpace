# Workplan 0158 — What a browser may do with the app

> **In one line:** The managed app, and the appliance's screens, tell the browser which scripts may run in it, where it may send, that no page may frame it, that it is reached over HTTPS only, and that no request carries its address as a Referer; and the sign-in moves out of the browser's storage.

## Status — 2026-12-25 (update this block at the end of every session)

**2026-12-25, last: a sign-out ends the token too, for alpha.47.** Noted by the sweep of 2026-12-23
(0006 §AH); the owner, asked on 2026-12-25 whether to do it now: *"Now, I allow the docs"*, the
documentation being the sign-in service's on ending a session.
- **What was so.** The API verifies the issuer's token by itself: signature, issuer, audience, time.
  None of that knows its person signed out. So T2's sign-out cleared the cookie and ended the
  issuer's session, and the token went on being a sign-in at the API until its own time ran out, for
  anybody who held a copy; and the sign-out put that token in the address the browser is sent to,
  which the issuer and whatever stands in front of it write down.
- **What is so now.** The sign-out writes the token on a list of ended sign-ins (`ended_sign_in`,
  managed migration 0077), and the verification asks that list for every token it has verified:
  on the cookie, as a bearer token, and at the hand-over that would make a new cookie of it. A
  signed-out token is refused with `401` `signed_out`. Only that sign-in ends: the person's sign-in
  in another browser is another token.
- **The address.** The token rides in it only once it is worth nothing at the API: ended by this
  request, ended before, or past its own time. Where that cannot be said (it could not be verified,
  or its end could not be written, each logged as an error) the address carries `client_id` and
  `post_logout_redirect_uri` alone, and the issuer ends the session by its own cookie, which its
  documentation says is all it needs (ADR-0042, *Decision* 7).
- **What names a sign-in.** The SHA-256 of the token's signed part, not of the whole token: the
  issuer's verifier reads the same token with the last character of its signature written another
  way (measured, with real keys, RS256 and ES256), so a list of whole tokens would be passed by
  changing one letter. A row holds that digest and when the token would have ended, and nothing of
  its person.
- **What the database itself says.** The request path asks and writes; it changes no row; and it
  removes a row only once its token has ended by itself, which each sign-out does. So nothing the
  API can be made to do takes a sign-out back.
- **What it does not do.** `POST /api/session/end`, for a sign-in that failed after the hand-over,
  ends nothing but the cookie: nobody signed out. A token an earlier sign-in in the same browser
  was given, and that a later one replaced, ends when its own time does; it was never in an
  address. And where a seed token is pasted to sign in (no issuer), signing out ends that token:
  the seed script makes another.
- **A list that cannot be asked lets nobody in**: the gate answers a fault, never a sign-in.
- **Tested.** The table's rules on PGlite as the request path's role (14 cases); the routes and
  gates with the product's own digest, and with an issuer's real keys (17 cases); the real app on
  PostgreSQL (5 cases); and the stack's smoke, which signs in a second time, signs out, and shows
  the signed-out token again on the cookie and on a header (`smoke-managed.sh`, *signing in by the
  cookie*; its section runs in `scripts/a-sign-in-the-gate-never-made.unit.test.ts`, which also
  fails it on a sign-out that leaves its token a sign-in, and on one that ends a sign-in nobody
  signed out of).
- **One-way.** The migration makes the deploy that takes it one-way, by `deploy-live.sh`'s rule.

**2026-12-23, last: the way back from the sign-in service (T2), for alpha.42.** The page a sign-in
comes back to checks first that the sign-in started in this tab, and says what went wrong in the
reader's language and in our own words; the service's words go to the browser's console. A sign-in
that failed before its token was handed over ends nothing: the browser's own sign-in stands. The
sign-in page's sentence for a sign-in that has ended also says that what was not saved yet has to be
filled in again, since the page comes back without it. A page to go back to is held to its rule a
second time, as it is written back, and the sign-in's own pages are known in any spelling the router
takes for them.

**2026-12-23, later: the managed gate signs in by the cookie (T2).** Until now no gate did on a
real stack. The managed smoke signs its requests by header, which the API reads first, so a cookie
the web's nginx did not pass on, or one a browser refuses to keep, would have left nobody able to
sign in on a stack whose gate was green. The smoke's section *signing in by the cookie, as a
browser does* (0179 T9) hands the token over through the web's own address, holds the cookie to
what T2 says of it, reads and changes something with it alone, has another site's change refused
by its `Sec-Fetch-Site` and by its `Origin`, and signs out: the next read is a 401. The other
sections sign by header as before. Merged in #2498, after two green runs of E2E (managed) on the
real stack that evening (51433328715 and 51439580615).

**2026-12-23, build: the public site sends the app's HSTS (D12), and the app's headers stand in one
more location, for alpha.42.** The site's nginx (`deploy/compose/www-nginx.conf`) sent no
Strict-Transport-Security; every answer of it now carries the app's line, the redirects and the 404
too. `site/www-nginx.unit.test.ts` reads both files and holds the one to the other; five mutations
of the site's file and one of the app's each turned it red. The app's hashed files have a location
of their own since the same day (0145's Status, *a tab left open across a deploy*), which states the
five headers again (D6), so a 404 there carries them too. The page now says `Cache-Control:
no-cache`, and T4's two readers hold it to that too, since they read every header the template
states. Live's deploy of the first release with this, which reads the tag's own template, is the
first to ask whether the front passes that line on.

**2026-12-23: a sign-in that ends says so, and signing in again brings the person back (T2).** The
cookie ends when the token does, after a day at most. The first request after that sent the browser
to the sign-in page with nothing on it to say why, and whoever signed in again was on the list of
migrations, wherever they had been. The sign-in page says it in one sentence now, and both ways of
signing in lead back to that page, its query and its place on the page too. An open invitation is
still asked first. What is kept, and how (`apps/web/src/services/sign-in-ended.ts`):

- the page and the person's subject, in the tab's own storage (`sessionStorage`), as the sign-in
  keeps its two values. It is gone when somebody signs in, signs out or closes the tab;
- only for that person: somebody else who signs in there lands where everybody lands;
- only a page of this app. It is written from the browser's own address, so no link and no
  parameter can name one, and it is checked again when it is read;
- not after a membership that ended (`not_a_member`), where there is nothing to come back to;
- not to *Invitations*, which a sign-in opens by itself while one waits. That page goes to the
  sign-in page too when the sign-in has ended.

Privacy §5 is not changed. It names the language and a few choices as what the browser's storage
holds; this is kept like the sign-in's own two values, which it does not name either. Whether it
should name them is the owner's. `a-sign-in-that-ends.unit.test.tsx` holds this over the real pages.

**2026-12-23: T2 merged, and released in alpha.40 (records).** Docs only. Merged at 07:47 UTC as
#2469 (`c9e16d47`), after E2E (managed) #721 on its branch and one sign-in on the OTA stack (the
owner, 2026-12-23: *"OTA ok"*), and folded into alpha.40 (#2471), tagged that morning (0146).
Live has it from alpha.40's deploy, from 2026-12-25 18:12 UTC (0132); until then live's page keeps
the token in the browser's storage, under the policy of *What the policy does for the token
meanwhile*. The cookie was the trigger of 0178's parked ZAP scan (T11, *the app gains cookies*),
and 0178's Status reads it again.

**2026-12-22: T2 built, for alpha.40; its pull request waits for the owner.** An outside,
read-only check of 2026-12-22 named the token in `localStorage` again (RSK-02), and T2 went to
alpha.40 with that check's other answers (0006 §AG). Built as *The change* below says, with the
three choices it left to the building:

- **The page hands the token to the API once**, the second way, at the issuer's callback as the
  paste box does: `POST /api/session` (`apps/api/src/routes/session.ts`) verifies it as every
  request is verified (`verifyToken`) and answers with the cookie. The first way, the API making
  the code exchange itself, needs the API to know the web client's id: a new setting in every
  stack's environment and in the deploy's checks. The second needs none, and the token is in a
  script for one request.
- **The header wins.** A request that carries `Authorization: Bearer` is read by it and is never
  held to the cross-site check, which a page on another site cannot pass with a header it cannot
  set; one whose `Authorization` is not a bearer is refused without the cookie being read. The
  managed smoke, the scan of the running API and the second identity sign as before.
- **The cross-site check sits where the cookie is read**: in `tokenOrRefusal`
  (`apps/api/src/middleware/auth.ts`), so every route signed in by the cookie has it, and in both
  session routes, whatever they carry. A request that changes something passes on
  `Sec-Fetch-Site: same-origin`, else on an `Origin` that is `WEB_URL`'s, else is refused (`403`,
  `cross_site`). A read is refused too when `Sec-Fetch-Site` says `cross-site` or `same-site`:
  the cookie is `SameSite=Lax`, so it rides along when a person follows another site's link to
  the API, which a header never did, and a read is not always free of effects (`GET /api/me`
  claims an invitation). `session-cookie.ts` holds the rule with the cookie.
- **One cookie, every tab** (added 2026-12-24, for alpha.43). Somebody who signs in in one tab is
  signed in in all of them, so a page another person left open says whose it is with every request,
  and is refused (409 `somebody_else_signed_in`). 0099's Status has it.

The sign-out is a navigation now: the page leaves for `GET /api/session/end`, which expires the
cookie and answers `303` to the issuer's end-session address built from the token the cookie
held, or to the sign-in page; `signOutUrl` left `oidc.ts`, and its cases of no address moved to
the API's test. **A review of the pull request on 2026-12-23** found the first version answering
that address as JSON from `POST /api/session/end`: the address carries the token as
`id_token_hint`, so any script on the page could have read the token from it, which is the one
thing T2 is for. No answer a script can read carries the token now; `POST /api/session/end` only
drops the cookie, for a sign-in that failed after the hand-over (the callback and the paste box
call it, so a refusal on the screen leaves no live cookie). The same review had the cookie read
by its exact name only once (a lookalike, or a second of the name, is no sign-in), every
cookie-signed answer marked `Cache-Control: private, no-store`, and tests for the tenant gate on
the cookie, the cap of a day and the hour, and the store's migration. The token is in a script
once, at sign-in, when the page hands it over: that is the second way's cost, and `SECURITY.md`
says so. The
two recipes that copied the token from the browser console (`docs/managed-bring-up.md`,
`docs/soverin-supervised-run.md`) copy the cookie's value from the browser's list of cookies,
since no script reads it; `a-placeholder-with-no-way-to-fill-it` reads the cookie's name from the
API. What holds T2: `apps/api/src/the-sign-in-in-a-cookie.unit.test.ts`,
`apps/web/src/services/a-link-page-that-carries-no-cookie.unit.test.ts`, the UI suite's *SIGNS IN
WITH A COOKIE NO SCRIPT CAN READ* (in Chromium, over the built bundle: the cookie kept and sent,
the screen's data back on it, nothing a script reads), and
`scripts/the-privacy-text-names-the-sign-in-cookie.unit.test.ts`. Privacy §5's new words, in
both languages, are the owner's of 2026-12-23 (*"1: yes"*, and *"2: no, keep 1.0"*): still 1.0,
edited in place, and pinned as `3ca2abc565d8` (English) and `d64216dc68dd` (Dutch). It merges after
E2E (managed) on the branch and one sign-in on the OTA stack.

**2026-12-19: T2 planned now, to be built in alpha.35.** The sign-in token in a cookie no script
can read was put to the owner on 2026-12-19, as item 11 of a numbered list of what blocked work,
with the advice to plan it now and build it in alpha.35. The owner answered: *"No wait in accept
for now, drop the §4.4 sentence, rest as advised"*. The reply does not name item 11, so item 11
takes its advice. The plan is §T2's new part, *The change for alpha.35*: where the token lives
today, read from the code on `main` at `4f0c0cde`; what changes; the privacy sentence it changes,
in both languages, and `SECURITY.md`'s; and what has to be proved before it merges. Nothing is
built, and no code changed: this entry plans only. T2's row says alpha.35 from today. The entry
of 2026-12-06 below stays, as that day's decision.

**2026-12-18: `SECURITY.md` still said the appliance sends no policy.** T3 gave the appliance the
policy in alpha.32, and its pull request changed the code, the guard and this plan. Two documents
kept the sentence from before it: `SECURITY.md`'s browser line (*"the appliance's screens send no
policy yet"*) and `apps/web/README.md` (*"The appliance sends no policy yet"*). A read of the
documents against the tree found both on 2026-12-18, a release late. Both now say what the
appliance sends: the managed app's policy without the sign-in host, `nosniff`,
`X-Frame-Options: DENY` and `Referrer-Policy: no-referrer` on every answer, and no HSTS (D11).
The same read found `SECURITY.md`'s supply-chain line naming the Trigger.dev SDK and images,
ClickHouse, MinIO and the tasks' Node as pins that are ignored or watched, fourteen releases after
alpha.18 removed them (0167 T9); the line now names what `.github/dependabot.yml` ignores today
and no pin that is gone. The README's *Status* said the same of the product itself: every managed
job *"as a deployed Trigger.dev task ... there is no worker container"*, the managed images as
`-api` and `-web`, and no invoice made *"until invoices are raised by tier"*. It now says the jobs
run on pg-boss in the `worker` service (ADR-0054), lists `-worker`, and says a scheduled job
drafts the month invoices by tier and makes none while `OWNPACE_BILLING_FROM` is empty.
`scripts/a-security-page-that-named-what-had-gone.unit.test.ts` holds both pages to the tree: to
the headers the appliance sets, to the stack files' image lines and services, to Dependabot's
ignores and to the images the workflow publishes. Six of its nine cases failed on the text before.
The entry of 2026-10-05 below says *"send no policy yet"* as it was true that day, and stays.

**2026-12-12: the policy caught a test, and the test changed, not the policy.** The PGlite run of
the night of 2026-12-10, run 48586032488 on `133ea22e`, stopped at its first gate. The queue
screens' test waited with a string, which Playwright evaluates inside the page when it has to
poll, and the appliance's `script-src 'self'` refuses that (an `EvalError`). The other eight
scheduled runs on the same head, PGlite and Postgres, passed. #2370 (`27dfd556`, merged
2026-12-12 at 21:08 UTC) waits with a locator instead, which evaluates nothing in the page; its
PGlite run, 49025036632, passed, the UI smoke included. The product did not change.

**2026-12-08: T3 merged for alpha.32.** #2363 merged at 10:34:19 UTC as `ec950eac`. Its guard (24
of 24) and the UI run against the real appliance (21 of 21: `/` and 17 screens with no violation)
are in the pull request. E2E (self-hosted) on Postgres, run 47944297793 (#696), and on PGlite, run
47945980739 (#697), were green on `efb66c5a` on 2026-12-07. It took `main` in twice after that
(`84123b6a`, `6336e31b`), bringing #2367, #2368 and #2369; the PGlite night on `main` at
`133ea22e`, run 48058105830, which holds all of it, passed. T2 stays decided for after alpha.32.

**2026-12-07: T3 built, for alpha.32**, on branch
`claude/ownpace-public-readiness-y7orc6-a32-appliance-csp`, not merged (it merges after
alpha.31's tag). The appliance now sends the managed image's policy without the sign-in host,
`nosniff`, `X-Frame-Options: DENY` and `Referrer-Policy: no-referrer` on every answer it makes,
set before any route runs (`apps/selfhost/src/what-a-browser-may-do.ts`, called first in
`index.ts`'s request handler). No HSTS (D11). The policy is a constant held to the template word
for word, not the template itself, because the appliance cannot read it (D11). The appliance on
Windows (`scripts/windows/run-appliance.ps1`) starts the same `start.mjs` and serves through the
same Node server over plain http on its own address, so nothing there differs (§T3).

**Evidence.** Tests first, red on `main` at `856e04f6`:
`scripts/what-a-browser-may-do-with-the-appliance.unit.test.ts` 23 failed, 1 passed (24): every
answer of a real appliance on PGlite without the policy, and the constant missing.
`test/ui/appliance-ui.ui.test.ts` 2 failed, 19 passed (21): the header read back from the
appliance, and the listener's control, a `fetch` to another host from the page, which no policy
refused. After: 24 of 24, and 21 of 21: `build:selfhost`'s bundle served by the real appliance
started as `node apps/selfhost/src/index.ts` on PGlite, the policy read back on the page and on
each asset `index.html` names, the control refused with `connect-src`, and `/` and 17 screens
opened in Chromium with 0 violations. Mutations, each alone, all red: `'unsafe-eval'` added (19
failed), `worker-src 'self'` (19), `connect-src` widened (20), `X-Frame-Options: SAMEORIGIN`
(17), HSTS added (17), the call in `index.ts` removed (16), and the managed template's `img-src`
changed without the appliance's (18). The full UI suite, lint and typecheck green.

**2026-12-06: T3 for alpha.32, T2 later.** The owner answered a numbered list on 2026-12-06 with *"1 yes, 2 yes, 3 now, 4 yes, 5 yes, 6 later, 7 yes, 8 yes"*. Item 5, *"5 yes"*: the
Content-Security-Policy on the appliance's screens (T3) in alpha.32. Item 6, *"6 later"*: the
sign-in token in an HttpOnly cookie (T2) after alpha.32, not in it. Neither is built yet.

**2026-11-22, recorded: T4's read by `deploy-live.sh` at live's deploy of alpha.14, the sixth.**
Live's deploy of `v0.2.0-alpha.14` on 2026-11-22 ran alpha.12's `deploy-live.sh`, the checkout's,
which is alpha.11's byte for byte and reads the app's headers after the bring-up as alpha.11's did;
`scripts/app-headers.mjs` and the web's header template are the same at both tags (0132's Status,
2026-11-22). Every check of its own passed, and it says *the deploy took* at 09:20:23 UTC, one-way,
exit 0, which the script says only when no check failed: `app_headers_check` adds a failure for a
page it cannot reach, one that does not answer 200 and one whose headers are not as the tag's
template states them, and any failure is a deploy that did not take. T4's row says so.

**2026-11-20, recorded: T4's read by `deploy-live.sh` at live's deploy of alpha.12, the fifth.**
Live's deploy of `v0.2.0-alpha.12` on 2026-11-20 ran alpha.11's `deploy-live.sh`, the checkout's,
which reads the app's headers after the bring-up as alpha.10's did; the script and
`scripts/app-headers.mjs` are the same at both tags (0132's Status, 2026-11-20). The record of that
run holds its closing lines, not its line for the app's page. It says *Logged as took* at 17:22:57
UTC, one-way, exit 0, which the script says only when no check failed: `app_headers_check` adds a
failure for a page it cannot reach, one that does not answer 200 and one whose headers are not as
the tag's template states them, and any failure is a deploy that did not take. T4's row says so.

**2026-11-18, recorded: T4's read by `deploy-live.sh` at live's deploy of alpha.11, the fourth.**
Live's deploy of `v0.2.0-alpha.11` on 2026-11-18 ran alpha.10's `deploy-live.sh`, the checkout's,
which reads the app's headers after the bring-up as alpha.9's did; the script,
`scripts/app-headers.mjs` and the web's header template are the same at both tags (0132's Status,
2026-11-18). The record of that run lists its other checks, not its line for the app's page. It
says *the deploy took* at 09:51:50 UTC, one-way, exit 0, which the script says only when no check
failed: `app_headers_check` adds a failure for a page it cannot reach, one that does not answer
200 and one whose headers are not as the tag's template states them, and any failure is a deploy
that did not take. T4's row says so.

**2026-11-16, recorded: T4's read by `deploy-live.sh` at live's deploy of alpha.10, the third.**
Live's deploy of `v0.2.0-alpha.10` on 2026-11-16 ran alpha.9's `deploy-live.sh`, the checkout's,
which reads the app's headers after the bring-up as alpha.8's did; the script,
`scripts/app-headers.mjs` and the web's header template are the same at both tags (0132's Status,
2026-11-16). The owner sent only the end of that run's output, so its line for the app's page is
not in the record. The end says *the deploy took* at 07:02:20 UTC, *and answered every check*, exit
0, which the script prints only when no check failed: `app_headers_check` adds a failure for a page
it cannot reach, one that does not answer 200 and one whose headers are not as the tag's template
states them, and any failure is a deploy that did not take. T4's row says so.

**2026-11-15, recorded: T4's read by `deploy-live.sh` at live's deploy of alpha.9, the second.**
Live's deploy of `v0.2.0-alpha.9` on 2026-11-15 ran alpha.8's `deploy-live.sh`, the checkout's,
which reads the app's headers after the bring-up as alpha.7's did; the script and
`scripts/app-headers.mjs` are the same at both tags (0132's Status, 2026-11-15). The owner sent only
the end of that run's output, so its line for the app's page is not in the record. The end says *the
deploy took* at 16:29:16 UTC, *and answered every check*, exit 0, which the script prints only when
no check failed: `app_headers_check` adds a failure for a page it cannot reach, one that does not
answer 200 and one whose headers are not as the tag's template states them, and any failure is a
deploy that did not take. T4's row says so.

**2026-11-14, recorded: T4's read by `deploy-live.sh` itself, at live's deploy of alpha.8.** Live's
deploy of `v0.2.0-alpha.8` on 2026-11-14 ran alpha.7's `deploy-live.sh`, the checkout's, which has
the headers check since #1845 (0132's Status, 2026-11-14). So, for the first time at a live deploy,
the script read the app's headers itself: after the bring-up it asked for the app's page through
the front that ends TLS, as a tester's browser gets it, and held the answer with the tag's
`scripts/app-headers.mjs` to the tag's `apps/web/nginx.conf.template`, the issuer read from live's
`.env`. It printed
`the app's page: Content-Security-Policy, Strict-Transport-Security, X-Content-Type-Options, X-Frame-Options, Referrer-Policy, as the template states them`,
and *the deploy took* at 15:05:12 UTC, exit 0. Until then the probe's dispatch of 2026-11-08 and
the owner's hand run of 2026-11-12 had read them there. T4's row says so.

**2026-11-12, recorded: T4's reader, run on live by hand after alpha.7's deploy.** Live's deploy
of `v0.2.0-alpha.7` on 2026-11-10 ran alpha.6's `deploy-live.sh`, the checkout's, which has no
headers check (0132's Status, 2026-11-12). So, with the hold still on, the owner ran the tag's
own reader on 2026-11-12, as alpha.7's script runs it after a bring-up: `scripts/app-headers.mjs`
over the tag's `apps/web/nginx.conf.template`, the issuer read from live's `.env` with
`env-read.sh`'s `env_value`, as the script reads it, on the answer of `https://app.ownpace.eu/`
through the front that ends TLS, as a tester's browser gets it. The page answered 200 and the
reader printed `Content-Security-Policy, Strict-Transport-Security, X-Content-Type-Options,
X-Frame-Options, Referrer-Policy, as the template states them`, exit 0. `deploy-live.sh`'s own
read runs first at live's next deploy, the first started from alpha.7.

**2026-11-08, later, recorded: T4's first proof through the front.** Docs only, on the branch
`claude/ownpace-public-readiness-y7orc6-a7-records-2`. The owner dispatched *Exposure probe* on
`main` at `200185fd`, with `ota_names=report` and `site_name=required`: run 42448301600, from
04:48:51 to 04:49:20 UTC on a GitHub-hosted runner. It passed, and for the first time something read
the app's headers at live's https address, through NetBird's proxy and over TLS:
`pass  https://app.ownpace.eu/ carries Content-Security-Policy, Strict-Transport-Security,
X-Content-Type-Options, X-Frame-Options, Referrer-Policy, each once, as
apps/web/nginx.conf.template at 59b9145822a1 states them with https://id.ownpace.eu (workplan 0158
T4)`. The commit is the one live's own `/version.json` names: alpha.6's, `59b91458` (#1834), which
live runs since 2026-11-08. So a browser on the internet gets the policy, HSTS and the three beside
them from live, each once and with the template's value. The run's other lines are 0132's (Status,
2026-11-08, later still). `deploy-live.sh`'s own read waits for the first deploy started from
alpha.7 (§T4); until then only a dispatch of the probe reads them at live's address.

**2026-11-08: T4 built: the app's headers are read where a tester's browser gets them**, on
branch `claude/ownpace-public-readiness-y7orc6-a7-headers`, merged as #1845 (`0536708e`). It is
alpha.7's item 4, which the owner took with the rest of the recommended list: *"Build the
recommended for alpha 7."* Until now the smoke asked the image on loopback, on the OTA stack, and
nothing read the headers at live's https address, through NetBird's proxy (T4's row).

- **What the page must carry comes from the template alone.** `scripts/app-headers.mjs` reads
  `apps/web/nginx.conf.template` as the image renders it, the issuer substituted and nginx's
  rule of inheritance applied by `nginx-config.mjs`, and holds an answer to it: the policy, HSTS
  and the three beside them, each once, with the template's value. A template that states no
  policy or no HSTS for the page is refused, so it cannot pass every answer. A finding names the
  header, never the value that arrived. `nginx-config.ts` is now `nginx-config.mjs`, its types in
  `nginx-config.d.mts`, so the probe and the deploy run it with no type stripping (the reason
  `audit-advisories.d.mts` gives); the code is the same, and the seven files that imported it read
  the `.mjs`.
- **The outside probe proves it first.** `exposure-probe.mjs`, on a GitHub-hosted runner, asks
  `https://app.ownpace.eu/` through NetBird's proxy and over TLS, as a browser does. It holds the
  answer to the template at the commit live's own `/version.json` names, read from the
  checkout's git and fetched by its id when the depth-1 checkout of `main` lacks it, with
  `https://id.ownpace.eu` as the issuer. So a change of the template on `main` is not held
  against a live that runs an older one. The probe runs from `main` when it is dispatched, so it
  proves the headers on live from its first dispatch after this merges, on any tag: on alpha.6
  today, whose template is `main`'s, unchanged since 2026-10-05.
- **`deploy-live.sh` proves it after each deploy, from the first deploy started from alpha.7.**
  After the bring-up it asks `/` at the origin in `WEB_URL`, live's public name, so through the
  same front, and holds the answer to the tag's own template with live's `VITE_OIDC_ISSUER`. A
  finding is a deploy that did not take. A deploy runs the script the checkout had before it
  moved: live on alpha.6 deploys alpha.7 with alpha.6's script, which does not ask, so the first
  deploy that does is the next one started from alpha.7. A tag cut before the reader, the way
  back to alpha.6, is read with the copy of the release the deploy started from, out of git's
  objects, so a rollback is checked and not refused for its age.
- **Guards.** `scripts/the-headers-nobody-read-through-the-front.unit.test.ts`, new, 11 cases:
  the reading is `nginx-config.mjs`'s for `/`, the issuer in the policy, a template without the
  policy or HSTS refused, curl's `-D` output read from its last block, the command line's 0, 1
  and 2, and the reader run from a directory of its own. `exposure-probe.unit.test.ts` gains 18
  cases for the page: the five as stated pass, and each of no policy, a second policy, the OTA
  stack's issuer, a policy nobody stated, no HSTS, HSTS without `includeSubDomains` and no
  `nosniff` fails, naming the header and not what arrived; the template is the one at live's
  commit; `version.json` unreadable or naming no commit, the template unreadable or stating no
  policy, a 302 and no answer each fail; the real network lists a header sent twice twice, and
  reads the template from git. `a-deploy-from-a-named-tag.unit.test.ts` gains 10: seven
  breakages that do not take, the tag's template as the source, the way back read with the
  starting release's reader, and a template that states no policy refused. The deploy's fixture
  carries the real template and reader at each commit, and its `curl` stub answers `-D`.
- **Each mutation alone turned a guard red, and each was restored.** In `deploy-live.sh`, six:
  the check never called (11 cases red), a finding said and not counted (6), the template read
  where the deploy started rather than at the tag (2), no reader for a tag without one (1), the
  issuer not handed on (7), and a 404 taken for the page (1). In the probe and the reader, ten:
  the check never run, a header sent twice let through, the template of the checkout rather than
  live's commit, any status taken for the page, a template stating nothing let through, a
  header's name compared with its case, the real network merging a repeated header, the OTA
  names' old words, a value compared on its first 20 characters, and a value that arrived
  printed.

**2026-10-05: opened, and T1 built.** The public-readiness audit (item 10, finding
`sec-spa-no-csp-token-in-localstorage`) found that the web image's nginx served the app with no
Content-Security-Policy, no Strict-Transport-Security, nothing against framing, no `nosniff` and
no Referrer-Policy. The API sent all of them on its own answers, through helmet, and the public
site has had a strict policy since 2026-08-20. The app, which keeps its sign-in in the browser's
storage, had none. The audit's fix: *"CSP, HSTS at the proxy, Referrer-Policy: no-referrer on
/grant and /view"*.

T1 adds a policy and four headers to `apps/web/nginx.conf.template`, in each location that
serves the app, and none to `/api/` (D1 to D6). Zod's probe for `eval` is switched off at the
app's entry, so the built app runs under the policy with no violation (D7). The image takes the
sign-in host for the policy from the argument the bundle is built with (D8), and refuses an API
anywhere but a path of the app's origin (D10). Moving the sign-in out of `localStorage` is T2,
proposed and not built here. The appliance's screens send no policy yet (T3).

**Evidence.** Guards first, red on the unchanged tree:
`scripts/what-a-browser-may-do-with-the-app.unit.test.ts` 27 failed, 28 passed (55), with nginx
1.24 on the machine; `test/ui/managed-ui.ui.test.ts` 1 failed, 28 passed (29), because no policy
was served. With the policy and without D7, the UI suite failed 22 of 29, and every violation was
zod's probe (`script-src eval` in the chunk zod ships in, 77 times). With D7: 55 of 55 and 29 of
29. Mutations of the template and the Dockerfile, each alone: 40 of 40 turned the guard red (each
of the ten header lines dropped, each `always` dropped, a policy or HSTS added on `/api/` or at
the server's level, seven looser policies, four other header values, an opener policy added, the
variable renamed, the issuer's `ENV` removed or cut from its argument, the image's check of the
issuer's path removed or narrowed). The smoke's new check, run against nginx here, passed on the
new template and went red on the old one, on a policy added at the server's level, and on another
issuer than the image's. The built app, with the managed build arguments and a stub sign-in host,
served through the rendered template by nginx and opened in Chromium: 17 loads of the app's page
and one at the issuer, 0 violations. They were the sign-in, request, grant, view and guide pages
and an unknown address without a session; a sign-in through the issuer; six signed-in screens; a
problem report sent with a screenshot; and a completion report downloaded from a `blob:` address.
The same run without the issuer in the policy stopped at the discovery document, with a
`connect-src` violation and *Failed to fetch*.

**2026-10-05, after review.** The review of T1 found these, each checked again here first:

- The policy did not say `worker-src`. A worker falls back to `script-src`, not to
  `default-src`, so a script of the app's own origin could run as one. Checked in Chromium: a
  worker from `/assets/` ran, and a `blob:` worker was refused. The policy now says
  `worker-src 'none'` (D1).
- A bundle built with an absolute `VITE_API_URL` could not reach its API under the policy, and
  `managed.env.example` still offered that. The image now refuses it (D10).
- An issuer whose token endpoint is on another host builds, then fails every sign-in, and an
  issuer with a path, Keycloak's among them, is refused. ADR-0042 said switching is four
  variables and a rebuild. It now says when that holds (D8, ADR-0042's amendment of this date).
- A script that runs can leave with the token over WebRTC: a peer connection to a host it names
  sent STUN packets where `fetch` to that host was refused. No policy governs it (§T2).
- Gaps in the guard: a sixth header on the app's pages passed it, and an `if` block, an
  `error_page` or a `proxy_hide_header` passed its reading and was caught only where nginx runs.
  It now fails on each without nginx.
- Words: a test name gave the wrong reason for leaving off `upgrade-insecure-requests`; D1 said
  five forms where there are 13; the plan dated the site's policy 2026-08-26, the day its
  calculator's script was added, where the policy reached main on 2026-08-20; 0108's known gap
  had no note that the Referer no longer carries the link.

**Evidence after review.** The guard, with the new checks, on the template and Dockerfile
of T1: 25 failed, 35 passed (60). After: 60 of 60. Mutations, each alone: 14 of 14 turned it red.
A sixth header in `location /` (two kinds) failed 13 tests of the reading, one in
`version.json` failed 1. An `if` block, an `error_page`, and `proxy_hide_header` for the policy,
HSTS or the opener policy each failed the reading. `worker-src` dropped or set to `'self'`, and
`upgrade-insecure-requests` added, failed 24 each. The API-address check removed, or letting
`//host` or `http…` through, failed 1 each. The same gap mutations on T1's own template, read by
T1's own guard, passed its reading with 0 failures. `test/ui/managed-ui.ui.test.ts`: 29 of 29 under
the new policy. The browser run, rebuilt and repeated: 17 loads of the app's page and one at the
issuer, 0 violations, and a worker started by hand afterwards was refused with `worker-src`.

| Task | Status | Notes |
|---|---|---|
| T1 The headers on the app | ✅ **Built 2026-10-05** | D1 to D10. The policy and four headers on every page, asset and `version.json`; none added to `/api/`; zod without `eval`; the issuer from the build argument; the API at a path of the app's origin. Guarded by the template's reading, a run on the real nginx, the UI suite under the policy, and the smoke's check through the image. |
| T2 The sign-in out of the browser's storage | ✅ **Merged 2026-12-23** as #2469 (`c9e16d47`), in alpha.40; live from its deploy (Status) — *was:* 🔨 **Built 2026-12-22, for alpha.40**, a draft pull request that merges on the owner's word on privacy §5 (Status); 📋 **Decided 2026-12-19: planned now, built in alpha.35** (§T2, *The change for alpha.35*); 📋 **Decided 2026-12-06: later**, after alpha.32, not in it | The owner, 2026-12-19, item 11, as advised (Status). The owner, 2026-12-06: *"6 later"* (Status). §T2. A cookie no script can read, set by the API at sign-in, with a defence against cross-site requests. Until then the policy narrows what an injected script could do with the token (§*What the policy does for the token meanwhile*). |
| T3 The appliance's screens under a policy | ✅ **Merged 2026-12-08 at 10:34 UTC** as #2363 (`ec950eac`), for alpha.32 — *was:* 📋 **Decided 2026-12-06 for alpha.32** | The owner, 2026-12-06: *"5 yes"* (Status). §T3, D11. The managed image's policy without the sign-in host, `nosniff`, `X-Frame-Options: DENY` and `Referrer-Policy: no-referrer` on every answer the appliance makes; no HSTS. Held by its own guard (the constant to the template word for word, and a real appliance's answers read off the wire) and its own run (`test/ui/appliance-ui.ui.test.ts`: the real appliance serves the built bundle, 0 violations). *Was:* the appliance served the bundle from Node (`apps/selfhost/src/static-ui.ts`) with `content-type` and `cache-control` only, and its API had no helmet. |
| T4 The headers seen through NetBird on live | ✅ **Merged** as #1845 on 2026-11-08 (`0536708e`), and its outside half ✅ **proven** the same day: the owner's dispatch of the probe, run 42448301600 on `200185fd`, found `https://app.ownpace.eu/` carrying the policy, HSTS and the three beside them, each once, as the template at `59b91458`, the commit live's `/version.json` names (alpha.6), states them with `https://id.ownpace.eu`: the first proof through the front (Status, 2026-11-08, later). `deploy-live.sh`'s half ✅ **ran** at live's deploy of alpha.8 on 2026-11-14, the first started from alpha.7: alpha.7's script, the checkout's, printed `the app's page: Content-Security-Policy, Strict-Transport-Security, X-Content-Type-Options, X-Frame-Options, Referrer-Policy, as the template states them` (Status, 2026-11-14), and again at alpha.9's on 2026-11-15, alpha.8's script, at alpha.10's on 2026-11-16, alpha.9's, at alpha.11's on 2026-11-18, alpha.10's, at alpha.12's on 2026-11-20, alpha.11's, and at alpha.14's on 2026-11-22, alpha.12's, whose *the deploy took … and answered every check* each prints only with the headers held to the template (Status, 2026-11-15, 2026-11-16, 2026-11-18, 2026-11-20 and 2026-11-22) — *was:* `deploy-live.sh`'s half to run from the first deploy started from alpha.7 (2026-11-08 to 2026-11-14); 🔨 **Built 2026-11-08**, on branch `claude/ownpace-public-readiness-y7orc6-a7-headers`, not merged; 📋 **Proposed** | §T4. `scripts/app-headers.mjs` holds the app's page to its template. The outside probe reads `https://app.ownpace.eu/` through NetBird's proxy, against the template at live's own commit, from its first dispatch after the merge; `deploy-live.sh` reads it after each deploy, against the tag's, from the first deploy started from alpha.7. *Was:* the smoke read them from the image on the gate's stack, over plain http on loopback, and nothing read them at live's https address; `deploy-live.sh` asked `/version.json` there and threw the headers away. |

## The decisions

**D1. The policy is the tightest the built app passes.**

```
default-src 'none'; script-src 'self'; style-src 'self'; img-src data:;
connect-src 'self' <the issuer>; worker-src 'none'; base-uri 'none'; form-action 'none';
frame-ancestors 'none'
```

Each part is what the built bundle needs, read from it and then run under it:

- `default-src 'none'`: the bundle loads no font, frame, media, object or manifest. The
  built CSS has no `url(`, no `@font-face` and no `@import`.
- `script-src 'self'`: `index.html` has no inline script, only one module script and its
  module preloads, all at the same origin. The lazy screens are chunks at the same origin.
  Nothing in `apps/web/src` uses `eval`, `new Function` or `dangerouslySetInnerHTML`; zod did,
  as a probe (D7).
- `style-src 'self'`: one stylesheet at the same origin, and no `<style>` element. React's
  `style` props set properties through the CSSOM, which the policy does not govern.
- `img-src data:`: the favicon, inline in `index.html`. The app shows no other image. The
  problem report's screenshot is read with `FileReader` and sent inside the JSON, never shown.
- `connect-src 'self' <the issuer>`: the API is at the same origin (`VITE_API_URL=/api`). Sign-in
  fetches the issuer's discovery document and posts to its token endpoint
  (`apps/web/src/services/oidc.ts`). Every other way out of the app is a navigation: the
  authorize and end-session pages, the providers' consent, Mollie's checkout. A policy does not
  govern those.
- `worker-src 'none'`: the bundle starts no worker. Said on its own because a worker does not
  fall back to `default-src`: it falls back to `script-src`. Without it, a worker from the app's
  own origin ran (checked in Chromium); with it, the browser refused one.
- `base-uri 'none'`, `form-action 'none'`: no `<base>`, and every form the app has (13 today, in
  11 files) is sent by script after `preventDefault`.
- `frame-ancestors 'none'`: nothing frames the app.

**D2. HSTS: one year, `includeSubDomains`, no `preload`.** `max-age=31536000; includeSubDomains`
is the value helmet sends on every `/api/` answer on the same host, and every page called
`/api/` on load. So any browser that opened the app already held it for a year. The page says the
same, so the page and its API calls do not reset each other. `includeSubDomains` on `app.…`
covers names below it, and there are none. `preload` is left off: the list takes only the
apex, `ownpace.eu`, and would force HTTPS on every name under it, the test stack's included. That
is a decision about the apex, for the owner. A browser ignores HSTS sent over plain http, so the
loopback address the smoke and the gate use stays reachable. The audit said *"HSTS at the
proxy"*: NetBird's reverse proxy has no setting that adds a response header, so the place in this
repository is the app's nginx.

**D3. `Referrer-Policy: no-referrer`, on every page, not on `/grant` and `/view` alone.** The
grant and view pages' address carries the link, a credential, and every call they made to
`/api/` sent that address as its Referer. Checked in Chromium: a page at
`/grant/<link>?from=mail` without the header sent that whole address as the Referer of its
`GET /api/version` and of its POST; with the header, neither did, and the POST still sent
`Origin`. The two access logs redact the Referer (0108); the web image's nginx error log did not
(0108's known gap; since later that day it writes critical errors only, 0108), and for `GET /api/version` the Referer was the only copy of the link. On every page, because a single-page app keeps the
policy its first page loaded with, and because a header on `/grant` alone needed a location of
its own whose fallback to `index.html` loses it (checked on nginx 1.24), for an address the
router opens in any case and with escapes. helmet already sends `no-referrer` on `/api/`.
Nothing reads the Referer: not the API (only the access log), not the identity provider's
flow, not the site, not the status page.

0122 considered `no-referrer` on the consent callback and declined it, as *"a header with no leak
behind it"*. The callback page already had it, through helmet (0122 now says so). The app's
pages are the other case: a leak is behind it.

**D4. `frame-ancestors 'none'` and `X-Frame-Options: DENY`.** The first is the policy's; the
second says the same to a browser older than it. Nothing in this repository frames the app.

**D5. `X-Content-Type-Options: nosniff`.** A file is the type nginx serves it as.

**D6. In each location that serves the app; never at the server's level, never on `/api/`.**
nginx inherits `add_header` only into a level that sets none of its own. `location =
/version.json` sets its own `Cache-Control`, so a header at the server's level never reached it,
and `location /api/` sets none, so it would have inherited every one. The API's consent callback
pages replace helmet's policy with one that allows their inline script by hash, and keep their
opener (`callbackPageHeaders`). A second policy from nginx would be enforced beside theirs, and
their script would not run: the defect of 2026-09-02 again. So the policy is named once at the
server's level as `$ownpace_csp`, and `location /` and `location = /version.json` each state it
with the four others, as the public site's file does (and `location /assets/`, since 2026-12-23,
0145). Each has `always`, so nginx's own 404 and 301 carry them too.

**D7. Zod without `eval`, at the app's entry.** Zod 4 asks once, at the first object schema,
whether it may build a parser with `new Function`. Under the policy that try is refused, zod
falls back to its plain parser, and the browser reports a `securitypolicyviolation`. So every
page load reported one. Chromium logs nothing to the console for it; only the event shows it.
`apps/web/src/zod-without-eval.ts` sets zod's `jitless`, whose own comment says it exists for
this, and is the entry's first import. Loosening the policy with `'unsafe-eval'` would have let
any injected string run.

**D8. The issuer in the policy is the one the bundle was built with.** The image's runtime stage
declares `VITE_OIDC_ISSUER` again and hands it to the template step as `ENV`, so the bundle and
the policy name one host. A policy source with a path matches that one path, so an issuer with a
path is refused when the image is built: sign-in could not fetch its discovery document.
`setup-zitadel.sh` writes `scheme://host[:port]`. Empty, on a stack without sign-in, the policy
connects to `'self'` alone.

So on managed the issuer has two limits, and ADR-0042 says both (amended 2026-10-05). It is
`scheme://host[:port]`, with no path. And the token endpoint it names in its discovery document
is on that same origin, because the page posts to it and the policy names the issuer alone. An
issuer with the token endpoint on another host builds, then fails every sign-in at the callback
with *Failed to fetch*. Zitadel, the issuer in use, meets both. Keycloak, ADR-0042's named
fallback, has a path (`/realms/<name>`); switching to it means the policy names the issuer's
origin rather than the issuer, a change to the template and the image.

**D9. Left off, each for a reason.**

- `upgrade-insecure-requests`: behind NetBird's TLS it changes nothing. On an address served over
  plain http that is not loopback, it sent the app's own scripts to https, and the page never
  loaded (checked in Chromium).
- `Cross-Origin-Opener-Policy`: the consent window hands its result back to the page that opened
  it (`apps/web/src/services/consent-window.ts`). With `same-origin` the opener was gone.
- `Cross-Origin-Embedder-Policy`: the app needs nothing it would give.
- `Permissions-Policy`: the policy already decides which script runs, and the app opens no
  frame. If one is added, it keeps `clipboard-read` and `clipboard-write` for the app itself:
  the problem report reads a pasted screenshot, and the links panel copies a link.
- Trusted Types (`require-trusted-types-for 'script'`): the app passed the UI suite under it in a
  scratch run. Where the policy above refuses and reports, it makes the page's own code throw,
  so it is a step of its own, if wanted, with its own run.
- A report endpoint (`report-to`): nothing receives reports today. The UI suite is the gate.

**D10. The API is at a path of the app's origin.** The policy connects to `'self'` and the
issuer. A bundle built with an absolute `VITE_API_URL` called an API the policy refuses: the
sign-in page asked the API which sign-in it accepts, was refused, and offered nothing. So the
build stage of `apps/web/Dockerfile` refuses a `VITE_API_URL` that is not a path (`//host` is
not one). The default, `/api`, is what every stack uses, and the image's nginx proxies it. An
absolute address stays possible for `pnpm dev`, which sends no policy.

**D11. On the appliance: the managed policy without the sign-in host, three headers beside it,
no HSTS, on every answer (T3, 2026-12-07).**

- **The policy** is D1's, with `connect-src 'self'`: the appliance has no identity provider, and
  its bundle calls the appliance at its own origin. It is what the managed template renders to
  with an empty issuer.
- **`nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`**: D3 to D5 hold for the
  appliance as they are.
- **No Strict-Transport-Security.** D2's reason was helmet's HSTS on `/api/` on the same host; the
  appliance sends none. It serves plain http and does not end TLS, so it cannot know whether a
  browser reached it over https, nor by which name. Behind somebody's own TLS proxy, HSTS would
  pin https on that name and the names below it for a year, and the appliance could not be reached
  over http on that name again. Over plain http a browser ignores it, so it would protect nothing
  where the appliance runs as shipped.
- **On every answer, not the screens' alone.** On managed, nginx adds nothing to `/api/` because
  helmet already sends its own there (D6). The appliance has no helmet, and no route of its own
  serves a page with an inline script, so one policy fits every answer, refusals included. Set
  once, first in the request handler, so no route can answer without it.
- **One source, and why it is held rather than shared.** The managed policy's source is
  `apps/web/nginx.conf.template`, rendered by the nginx image's `envsubst` when it starts. The
  appliance's payload does not carry it, and it is nginx's syntax with a variable in it. Sharing
  it would mean generating the template from a module, a change to the managed image. So the
  appliance keeps a constant, and its guard renders the template without an issuer and requires
  the two to be the same word for word: a change to either alone fails.

**D12. The public site sends the app's HSTS (2026-12-23).** `deploy/compose/www-nginx.conf` says
`max-age=31536000; includeSubDomains` on every answer, as D2 has it for the app. Of D2's reasons one
does not hold there: the site has no API on its own name, so no second value to agree with. The
others do:

- a browser that came by once asks for the site over https alone, for a year, so nobody on the way
  can answer in its place;
- `includeSubDomains` covers the names below `www.…`, and there are none;
- no `preload`, for D2's reason: that list takes the bare domain, and every name under it;
- over plain http a browser ignores it, so the loopback address the health check asks stays
  reachable.

**For the names below the domain it changes nothing** while the site is served at `www.…` alone. The
day the bare domain is served from this file, the same line would cover every name under it, the
test stack's included, for a year in every browser that came by. That is D2's decision about the
apex, for the owner, and the file says so at the line.

## The facts this plan stands on

Read from the code on 2026-10-05 (main at `5e2e32eb`).

- **The app's front is one nginx**, `apps/web/nginx.conf.template`, rendered by the nginx image's
  `envsubst` step with the variables the image defines (`apps/web/Dockerfile`). Its locations:
  `/api/` (proxied to the API), `= /version.json` (its own `Cache-Control`), and `/` (every other
  address, `index.html` as the fallback). Both stacks run this image (`deploy/compose/managed.yml`),
  behind NetBird's proxy, which ends TLS.
- **The API sends its own headers**: `app.use(helmet())` in `apps/api/src/index.ts`, helmet 8.3's
  defaults: a policy, `Cross-Origin-Opener-Policy: same-origin`, `Referrer-Policy: no-referrer`,
  `Strict-Transport-Security: max-age=31536000; includeSubDomains`, `nosniff` and
  `X-Frame-Options: SAMEORIGIN`. The consent callback pages replace the policy and the opener
  policy (`apps/api/src/routes/migrations/google-consent.ts`, `callbackPageHeaders`).
- **The public site's nginx** (`deploy/compose/www-nginx.conf`) states its policy per location,
  for the reason D6 gives.
- **The sign-in token** is the identity provider's ID token, kept in `localStorage` as
  `auth_token` and in the `auth-storage` store (`apps/web/src/stores/auth-store.ts`). It is read by
  `services/api.ts`, `services/operating-service.ts` and `services/unreadable-answer.ts`.
- **What leaves the page**, from the built bundle: `fetch` and XHR to `/api`, `version.json`, and
  the issuer's discovery and token endpoints; top-level navigations to the issuer, the providers'
  consent and Mollie; one consent popup; five `blob:` downloads; the clipboard. No worker, no
  socket, no beacon, no peer connection, no frame.

## T1 — the headers on the app (built)

What changed:

- `apps/web/nginx.conf.template`: `set $ownpace_csp` at the server's level; the policy and the
  four headers in `location /` and `location = /version.json`, with `always`; a comment in
  `location /api/` saying why it adds none.
- `apps/web/Dockerfile`: the runtime stage takes `VITE_OIDC_ISSUER`, refuses one with a path,
  and hands it to the template. The build stage refuses a `VITE_API_URL` that is not a path
  (D10).
- `apps/web/src/zod-without-eval.ts`, imported first by `apps/web/src/index.tsx`.
- `scripts/nginx-config.ts`: the nginx parser and location choice of
  `a-screenshot-the-front-door-lets-through`, moved out of that test unchanged, with the image's
  `envsubst` and the headers nginx adds for an address.

How it is held:

- `scripts/what-a-browser-may-do-with-the-app.unit.test.ts` reads the template as nginx reads it:
  every address the app is opened at carries the five, word for word, with `always`, and no
  other; `/api/` and the server's level carry none, and nginx hides none of the API's; HSTS and
  the Referrer-Policy are helmet's; every `${NAME}` is defined in the image, and the image
  refuses an issuer with a path and an API address that is not a path. The template has no `if`
  and no `error_page`, which the reading does not see, so a machine without nginx still fails on
  them. Where the machine has nginx (the hosted runners do), it renders the
  template, runs it in front of helmet, and reads the headers off the wire, the 404 and the 301
  included. That run found one thing the reading missed: `/api` without its slash is nginx's 301
  from the API's location, with none of the five.
- `test/ui/managed-ui.ui.test.ts` serves the built app with the headers the template gives each
  file, listens for `securitypolicyviolation` on every page, and fails on one. It opens the
  sign-in page, the request page, a grant link, a view link and a guide without a session, and
  every signed-in screen it already opened.
- `deploy/compose/smoke-managed.sh` asks the image itself, on the stack the gate runs on: one
  policy on each page, naming the stack's issuer, the four beside it, and one policy on
  `/api/health`.

## T2 — the sign-in out of the browser's storage (built 2026-12-22, for alpha.40)

Move the sign-in into a cookie no script can read: `HttpOnly`, `Secure`, `SameSite`, host-only
with the `__Host-` prefix, as 0091 asks of any cookie. The API would set it at sign-in, and the
app would stop writing `auth_token` and `auth-storage`. A cookie goes with every request by
itself, so every request that changes something needs a defence against another site sending it
(`SameSite`, and a check of `Origin` or `Sec-Fetch-Site`, or a token). The link pages' client must
send no cookie: it promises to attach nothing (`apps/web/src/services/link-client.ts`), and a
same-origin request sends cookies unless told `credentials: 'omit'`. Privacy §5, in both
languages, says the app sets no cookie of its own, and changes with it.

### What the policy does for the token meanwhile

- **An injected script does not run.** No inline script, no event-handler attribute, no
  `javascript:` address, no script from another host, no `eval`.
- **A script that does run cannot send the token with `fetch` or XHR** to any host but the app's
  own and the sign-in host, and cannot send it in an image's address or a submitted form
  (`img-src data:`, `form-action 'none'`).
- **What it does not stop**: code inside the app's own bundle, a compromised package for one,
  reading `localStorage`; and a running script leaving with the token by navigating the page,
  opening a window, or over WebRTC, none of which the policy governs. Checked in Chromium: under
  the policy, a peer connection to a STUN host the script named sent it four packets, while a
  `fetch` to that host was refused. Chromium does not honour the draft `webrtc` directive. That
  is the supply-chain row of the threat model, and T2's reason.

### The change for alpha.35 (planned 2026-12-19)

**Where the token lives today.** Read from the code on `main` at `4f0c0cde`. The managed edition
only: the appliance has no sign-in (`apps/web/src/services/edition.ts`), and this change leaves
it as it is.

- **The browser gets it.** The app signs in by authorization code and PKCE, as a public client,
  from the page: `completeSignIn` in `apps/web/src/services/oidc.ts` exchanges the code at the
  issuer's token endpoint with `fetch`, and keeps the **ID token**, not the access token (its
  header says why: the API needs `email`, and Zitadel puts it in the ID token only). The API takes
  no part in the exchange.
- **The browser keeps it, twice.** `AuthCallback.tsx` hands it to the auth store's `login`
  (`apps/web/src/stores/auth-store.ts`), as the sign-in page's paste box (`pages/Login.tsx`)
  does with a pasted token on a deployment that has no issuer yet. `login` writes it to
  `localStorage` as `auth_token`, and holds it as the store's `token`, which the store's
  `persist` writes to `localStorage` as `auth-storage`. Sign-out removes both.
- **Script sends it.** Every call to the API carries `Authorization: Bearer <token>`. Most read
  it back from `localStorage`'s `auth_token`: the request interceptors of `apiClient` in
  `apps/web/src/services/api.ts` and of the axios clients in `services/operating-service.ts` and
  `services/address-change-service.ts`, and the `fetch` of `services/unreadable-answer.ts`. Two
  calls are handed the token instead. `fetchMe` in `services/session.ts` sends the token just
  exchanged through `signInClient`, which has no interceptor; `AuthCallback.tsx`,
  `pages/Invitations.tsx` and the paste box of `pages/Login.tsx` call it. `answerInvitation` sets
  the header itself; `Invitations.tsx` calls it. `Invitations.tsx`, `components/SignOut.tsx`,
  `components/Layout.tsx` and `components/SendItToUs.tsx` read the store's `token`; the last two
  use it only to tell whether someone is signed in.
- **The sign-out hands it to the issuer.** `signOutUrl` in `oidc.ts` puts it in the end-session
  address as `id_token_hint`, so the issuer's own session ends too.
- **The API reads that header and nothing else.** `authenticate`, `authenticateSubject` and
  `optionalAuth` in `apps/api/src/middleware/auth.ts` read `Authorization: Bearer` and verify the
  token's issuer, audience, signature and expiry. The API reads no cookie and sets none.

**What changes.**

1. **The API sets the cookie.** After the code exchange, the API, not the page, holds the token:
   it answers with a cookie named with the `__Host-` prefix, `HttpOnly`, `Secure`, `SameSite`,
   `Path=/`, no `Domain`, ending no later than the token does. Either the API makes the exchange
   itself, with the code and the verifier the page hands it, so no script ever holds the token;
   or the page hands it the token once, at the callback. Which one is chosen when it is built;
   the first is advised, because it is the one that keeps the token out of every script. The
   paste box has only the token, so it hands it to the API once, the second way.
2. **The app stops keeping it.** `login` stops writing `auth_token`, and the store stops
   persisting `token` in `auth-storage`. The clients above stop setting `Authorization`, `fetchMe`
   and `answerInvitation` stop taking a token, and whether someone is signed in is read from the
   store's `isAuthenticated`, not from `token`: the API is at a path of the app's own origin
   (`/api`), so the browser sends the cookie with each of their requests by itself.
3. **The API reads the cookie** in the three functions above. Callers that are not a browser keep
   the header: the managed smoke (`deploy/compose/smoke-managed.sh`), the scan of the running API
   (`scripts/schemathesis-report.mjs`) and the second identity
   (`scripts/another-organisations-ids.mjs`) sign their requests with `Authorization: Bearer`
   today. What the API does when a request carries both is decided when it is built, and tested.
4. **Another site cannot use it.** A cookie goes with every request by itself, so every request
   that changes something is refused unless its `Origin` is the app's own or its
   `Sec-Fetch-Site` is `same-origin`, beside `SameSite`.
5. **The link pages send no cookie.** Their client promises to attach nothing
   (`apps/web/src/services/link-client.ts`), and a request to the same origin sends cookies unless
   told `credentials: 'omit'`. `linkClient` is an axios instance, and axios sends with
   XMLHttpRequest in a browser, which cannot be told that. So `linkClient` takes axios's `fetch`
   adapter (`adapter: 'fetch'`, with which `withCredentials: false` becomes
   `credentials: 'omit'`). `grantApi.putPassword`'s `fetch` is told `credentials: 'omit'` already
   (`services/grant-service.ts`, held by `a-password-sent-by-fetch.unit.test.ts`).
6. **The sign-out ends both sessions.** The API's answer to a sign-out expires the cookie. No
   script can read the ID token for `id_token_hint` any more, so the end-session address is built
   where the token is, by the API.

**The privacy sentence it changes.** Privacy §5, in both languages, the paragraph after the
table. English: *"The app keeps your sign-in in your browser's own storage until you sign out, and
remembers your language and a few choices there; it sets no cookie of its own, and neither does
this website."* Dutch: *"De app bewaart uw aanmelding in de eigen opslag van uw browser tot u zich
afmeldt, en onthoudt daar uw taal en een paar keuzes; zelf plaatst ze geen cookie, en deze website
ook niet."* With T2, the app sets one cookie of its own, for the sign-in, and keeps only the
language and the choices in the browser's storage; the website still sets none. Both languages
change in the same pull request as the code, with the policy's version line (1.0 of 2026-12-08
today). The new words, and whether §13's notice of a material change applies, are put to the
owner before it merges. `SECURITY.md`'s *The browser* bullet ("The sign-in token is still kept in
the browser's `localStorage`") changes in the same pull request.

**What has to be proved before it merges.**

- **No script can reach the token.** In real Chromium over the built bundle (`test/ui`), after a
  sign-in: `localStorage` holds no `auth_token` and `auth-storage` holds no token; `document.cookie`
  does not show the cookie; and the app's screens still load their data.
- **The cookie is what it says**, read off the wire: its `__Host-` name, `HttpOnly`, `Secure`,
  `SameSite`, `Path=/`, no `Domain`, an end no later than the token's; and the sign-out's answer
  expires it.
- **Another site's request is refused.** At every route that changes something, a request with
  the cookie and another site's `Origin`, or `Sec-Fetch-Site: cross-site`, is refused; a guard over
  the routes, as G3 holds sign-in (0178), fails on a route that changes something without the
  check.
- **The link pages carry no cookie:** a test reads `credentials: 'omit'` on the `Request` each
  one sends, `linkClient`'s through axios's `fetch` adapter and `grantApi.putPassword`'s.
- **The sign-out still ends the issuer's session:** the end-session address carries the ID token
  as `id_token_hint`.
- **The lanes still sign in.** E2E (managed) passes, its smoke's requests signed as before; the
  scan of the running API and the second identity still sign theirs, and still find no door that
  answers without sign-in. A browser's sign-in on the cookie is seen through to a screen's data
  in the UI suite, and once on the OTA stack before live's deploy.
- **The policy says what the app does.** Privacy §5 in both languages names the cookie, and a guard
  ties the sentence to the code: it fails while the app writes the token to the browser's storage
  or sets a cookie the sentence does not name.
- **The headers stay as T1 states them.** `scripts/what-a-browser-may-do-with-the-app.unit.test.ts`
  and the UI suite under the policy stay green with `connect-src` unchanged.

## T3 — the appliance's screens under the policy (built)

What changed:

- `apps/selfhost/src/what-a-browser-may-do.ts`: `APPLIANCE_POLICY`, `APPLIANCE_HEADERS` and
  `setBrowserHeaders`. `apps/selfhost/src/index.ts` calls it first in the request handler, before
  the host check, so the 421 and 403 refusals carry them too.

How it is held:

- `scripts/what-a-browser-may-do-with-the-appliance.unit.test.ts` renders the managed template
  without an issuer (`scripts/nginx-config.mjs`) and holds the constant to its policy word for
  word, and the headers to its values less HSTS. It asks that the policy loosens nothing (its own
  scripts only, no `unsafe-`, wildcard, nonce or other host, no worker, nothing may frame it). And
  it starts a real appliance on PGlite and reads every header off the wire, each exactly once,
  with no HSTS, report-only, opener or embedder policy beside them: on the screens, an asset,
  `version.json`, a HEAD, the `/ui` redirect, a missing asset's 404, a bad path's 400, the landing
  redirect, `/healthz`, `/version`, `/status`, an unknown route, and the 421 and 403 refusals.
- `test/ui/appliance-ui.ui.test.ts`, in the UI suite beside `managed-ui.ui.test.ts`, builds
  `build:selfhost`, starts the appliance as its launchers do (`node apps/selfhost/src/index.ts`,
  PGlite, `SELFHOST_UI_DIR` the build), reads the headers back from it, and opens `/` and 17
  screens in Chromium listening for `securitypolicyviolation`, as managed-ui does. Where managed-ui
  serves the bundle from a fixture server with the template's headers, this has no stand-in: the
  appliance is the server. Its first page sends a `fetch` to another host and must hear the
  refusal, so the listener cannot pass the rest by hearing nothing (an `eval` would not do:
  Playwright's `evaluate` is let past the page's eval check).

**On Windows.** `scripts/windows/run-appliance.ps1` sets `HOST`, `PORT` and the PGlite directory
and runs the payload's `start.mjs` with its own `node.exe`: the same bundle of `index.ts`, the same
request handler, the same headers. It serves plain http at its own address, which the Start-menu
shortcut opens in the default browser; D11's reason for leaving HSTS off holds there too. Nothing
in the headers depends on the platform. Not run on Windows in this session: the Windows payload's
own workflow and the runbook's checks are where that is seen.

## T4 — the headers seen through NetBird on live (built)

What changed:

- `scripts/app-headers.mjs` (types in `app-headers.d.mts`): `expectedAppHeaders` reads what the
  template states for `/`, `headerFindings` holds an answer to it, `parseHeaderBlock` reads
  curl's `-D` output, and its command line is what `deploy-live.sh` runs.
- `scripts/nginx-config.ts` became `scripts/nginx-config.mjs` with `nginx-config.d.mts`, unchanged
  in what it does.
- `scripts/exposure-probe.mjs`: `appHeaders`, after the form that founds an organisation, with
  three calls of its network: `version`, `template` and `headers` (Node's raw header list, so a
  header sent twice is seen twice).
- `deploy/compose/deploy-live.sh`: `app_headers_check`, after `/version.json`, with the commit the
  deploy started from read before the checkout moves.

Which proves what, and from when:

| Reader | Where it asks | Held to | First proof |
|---|---|---|---|
| The outside probe, dispatched by hand | `https://app.ownpace.eu/` from a GitHub-hosted runner: the internet, through NetBird's proxy, over TLS | the template at the commit live's `/version.json` names, with `https://id.ownpace.eu` | its first dispatch after the merge, on whatever tag live runs: run 42448301600, 2026-11-08, on alpha.6 (Status) |
| `deploy-live.sh`, after each deploy | `/` at the origin in `WEB_URL`, from the machine: live's public name, so through the same front, over TLS | the tag's template, with live's `VITE_OIDC_ISSUER` | the first deploy started from alpha.7, since a deploy runs the script the checkout had before it moved |

Neither is scheduled, so between a deploy and a dispatch nothing reads them; the probe is
dispatched while the owner is there (0132 open question 6). The deploy reads them from the
machine, which reaches the front as any visitor does, from the internet.
