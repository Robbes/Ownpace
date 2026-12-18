# Workplan 0133 — Mail that reaches a tester

> **In one line:** Real mail for testers on `ownpace-live`: an EU SMTP relay with SPF, DKIM and DMARC for the API, tasks and Zitadel (`setup-zitadel.sh`), Mailpit kept on the OTA stack, no tester before the relay (the by-hand procedure kept, unused), relay as sub-processor.

## Status — 2026-12-18 (update this block at the end of every session)

**2026-12-18, index pass (0147 T3): T2 and T3 are done.** Docs only. T2's row opened with *Decided*
and listed all five of its items as merged: item 1 in #1137 (2026-09-24), item 5 in #1245 and items
2 to 4 in #1249 (both 2026-09-27). T3's row opened with *Decided* for the switch on `ownpace-live`,
with (b) and (c) merged in #1260 (`1ed2c2dc`, on 2026-09-27 at 23:26 UTC; the row dates it
2026-09-28). The switch needed no step of its own: live's first bring-up refuses a `.env` whose
`SMTP_HOST` is empty or `mailpit`, or whose sender is empty or at `.invalid`
(`deploy/compose/stand-up-live.sh`:774-796), so live has named the relay since it was stood up, and
a password-reset mail from live's identity provider arrived on 2026-10-28 (the owner; 0131 T5's row
for this plan). Two things T3's section names are not this row's, and stay open where they are
kept: closing public registration at live's identity provider, which is 0135 T0, the owner's on
live, its read-back not recorded; and whether every mail reaches an outside inbox, which is T4's
walk, the owner's and 📋.

**2026-11-08, records: what Proton publishes about its sending limit (T0).** Docs only, on the
branch `claude/ownpace-public-readiness-y7orc6-a7-records-cleanup`, merged as #1844 (`200185fd`).
The entry of 2026-09-28 below calls the API's 50 report mails a day a guess below Proton's limit for
the login, which nobody had looked up. Looked up on 2026-11-08 through a web search: this session's
network refuses `proton.me`, so the pages were not opened, and what follows is what the search
returned from them, in its words, not quoted.
- *Proton Mail sending limits* (https://proton.me/support/email-sending-limits): the Free plan
  may send 50 mails an hour and 150 a day. On a paid plan the limit changes with the account's
  reputation, and no number is given. A new address with no reputation yet may get less than the
  default, and Proton's spam detection stops sending from an account that looks suspicious, at
  once.
- *SMTP errors* (https://proton.me/support/smtp-errors), as one search summarised it (a second
  did not return the page): a refusal 5.4.5 for a user past a daily SMTP relay limit, and one for
  the customer as a whole, with no threshold named.

SMTP submission needs a paid plan with a custom domain, which `support@ownpace.eu` has. So Proton
publishes no number for this login, and the 50 stays a guess. What that means:
- **The 50 a day** counts report mails only (`REPORT_MAIL_PER_DAY`). The same login also sends
  the identity provider's sign-in and verification codes, the grant mails, the invitations, the
  notices to the owner and the alerts, which nothing here counts. The one number Proton
  publishes, the Free plan's 50 an hour, is what 50 reports in one hour would reach by
  themselves.
- **On a busy day,** an invitation wave, every mail shares the login's one limit. Past it, Proton
  refuses the next mails, a tester's sign-in code among them, and nothing here knows the limit
  before that happens. `report-channel.ts` calls the 50 *"far below what would put the relay's login
  ... at risk"*; that rests on the same guess.
- **The owner's step, to make it a number:** ask Proton's support what the SMTP submission limit
  is for `support@ownpace.eu`, per address and for the organisation, and record it here.

**2026-11-01, records: T5 was done.** Docs only, on the branch `claude/ownpace-public-readiness-y7orc6-e9-records`. T5's
row still said *Proposed*. The relay was named in #1317, merged 2026-09-28 at 22:02 UTC
(`df74a08f`): Proton AG, in Switzerland, in privacy §7 and §8 and in `subprocessors.md`
(`site/legal/privacy.md`:1185, `site/legal/privacy.nl.md`:558,
`site/legal/subprocessors.md`:121), which the owner confirmed the same day
(`site/legal/README.md`:306). Privacy §7 and §8, in English and Dutch, have been on live since
2026-10-28 (0139 T10); `subprocessors.md`, which names the relay too, stays an unpublished draft
until the first business customer (0139 T5). The row says so now.

**2026-09-28, latest: the DMARC report address, added by the owner.** The owner, the same day: *"DMARC record was added"*, the step the entry below left to them: `rua=mailto:support@ownpace.eu` in the domain's DMARC record, so aggregate reports reach the mailbox that already takes `NOTIFY_TO` and `REPORT_MAIL_TO`. Not read back from here: this session's network refuses DNS-over-HTTPS, so the record's text is the owner's word. To confirm it on any machine: `dig +short TXT _dmarc.ownpace.eu` shows `rua=mailto:support@ownpace.eu` beside `p=quarantine`. The first aggregate reports arrive within a day of mail being sent; the support mailbox's retention (until resolved, then 6 months, privacy §9 as drafted in #1317) covers them as it covers any mail there.

**2026-09-28, later still: problem reports share T0's relay (0130 T5, built, not merged).** The
owner chose mail for the report form during the alpha (*"b"*). Each report is a mail from
`NOTIFY_FROM` to `REPORT_MAIL_TO`, both `support@ownpace.eu` on live, through the same Proton
login the identity provider sends its sign-in codes with. So reports draw on the one sending quota
those codes need, and the link door needs no account. The API caps report mails at 50 a day for
the whole service (`REPORT_MAIL_PER_DAY` in `apps/api/src/services/report-channel.ts`) and gives
up on a send within about 20 seconds. Proton's own sending limit for the account was not looked
up, so the 50 is a guess below it, not a measured margin. *(2026-11-08: looked up; Proton
publishes no number for a paid plan, so it stays a guess: the entry at the top.)*
Live's `.env` also needs
`REPORT_MAIL_TO=support@ownpace.eu`.

The owner confirmed the recipients the same day: *"Mail recipients: yes, support@ownpace.eu"*.
So on live `NOTIFY_TO`, `REPORT_MAIL_TO` and the DMARC report address are all
`support@ownpace.eu`. The DMARC record the owner has (`v=DMARC1; p=quarantine; sp=quarantine;
aspf=r`) names no report address yet; adding `rua=mailto:support@ownpace.eu` to it is the owner's
DNS step.

**2026-09-28, later: T0's relay chosen and proved by hand, to Proton and to Microsoft 365.** The
owner: *"I was hoping to reuse my proton SMTP"*. The relay is Proton Mail's SMTP submission, the
host of `support@ownpace.eu` already, so one sub-processor serves the mailbox and the relay:
`smtp.protonmail.ch`, port 587 with STARTTLS, the login `support@ownpace.eu` and an SMTP token made
in Proton's settings for that address, never the account's password. The domain's records were
already Proton's: SPF `include:_spf.protonmail.ch`, DKIM under the selector `protonmail` (three
CNAMEs), and DMARC `p=quarantine; sp=quarantine; aspf=r`.

- **Proved by hand, from the reference machine, with `curl` and no stack involved.** One mail from
  `support@ownpace.eu` through `smtp.protonmail.ch:587`, delivered with `spf=pass`, `dkim=pass`
  (2048-bit key, `header.d=ownpace.eu`, `s=protonmail`) and `dmarc=pass (p=quarantine)`, spam score
  0. The recipient was Proton-hosted too, so this is Proton's internal path. The same send to a
  Microsoft 365 mailbox, minutes later: `spf=pass`, `dkim=pass` (`header.d=ownpace.eu`),
  `dmarc=pass`, `compauth=pass`, spam confidence 1 and not spam, delivered to the inbox. That is the
  path most testers' mail takes. T4's walk, with the stack sending, is still to come on live.
- **Live's `.env` then carries** `SMTP_HOST=smtp.protonmail.ch`, `SMTP_PORT=587`, `SMTP_SECURE`
  empty, `SMTP_USER=support@ownpace.eu`, `SMTP_PASSWORD` the token, `NOTIFY_FROM=support@ownpace.eu`
  (set at live's first bring-up, 0132 T1b; never in the OTA stack's). `SMTP_PORT` must be set:
  `setup-zitadel.sh` falls back to 1025, the catcher's port, when it is empty.
- **For the legal texts (T5, the owner's final-text pass):** Proton AG is the mail provider, in
  Switzerland, which has an EU adequacy decision; `site/legal/README.md` says the provider *"Must
  be EU"*, which the lawyer's pass reads against that. `«EMAIL_PROVIDER»` and `«EMAIL_REGION»` stay
  placeholders until then.

**2026-09-28: the owner answered open questions 5 and 1: no interim on live.** *"mail at the
start: real mail relay day one."* That is open question 5's alternative: nobody is invited to
`ownpace-live` until T3 is done, so no tester's mail is caught on live and T1's passing by hand is
not used. Open question 1 follows: the first invitations do not go out on T1 alone, and T4's walk
comes before the first invitation, as 0131 T5's row for this plan already asks. T1's and T4's rows,
§3 T1, §5, open question 4's aside and the one line above say so. The guide's subsection from T1
(#1217), *Before a relay: passing mail on by hand* in `docs/managed-bring-up.md`, is kept. It now
opens with a note that it is not used on live, and its sentence that called open question 5
unanswered now says that a tester's request waits in the queue until the switch.

**2026-09-27, late: T3's gating and its note built (0131 §6, group M5, step 2)** on branch
`claude/mailbox-sync-errors-c2xsw2-the-catcher-only-where-it-catches`, not merged. T3's switch on
live's `.env` stays the owner's, after T0, T2 and 0132's live.

- **Mailpit only where something sends to it (T3 (b)).**
  - `phase_app` no longer starts `mailpit` on every stack. It adds it only with `--with-demo`,
    whose Nextcloud sends to it, or while `SMTP_HOST` is `mailpit` (`catcher_needed`). So the OTA
    stack and every development one keep their catcher, and live with its relay set runs none.
  - A catcher still running where nothing sends to it is named, with
    `docker compose -f deploy/compose/managed.yml stop mailpit`. The bring-up never stops it: what
    it caught is the owner's to read and delete first (`note_catcher_left_running`).
- **A note for `.invalid` addresses on a real relay (T3 (c)).** `note_relay_to_nowhere`, beside
  `note_mail_goes_nowhere_real`, speaks when `SMTP_HOST` is a relay and `NOTIFY_FROM` or
  `NOTIFY_TO` still ends in `.invalid`, in either address form. It names the relay and the
  `env-upsert.sh` line that fixes it. It is a note, not a refusal.
- **The guide** says when the bring-up starts Mailpit, that a leftover one is named and not
  stopped, and that the `.invalid` note exists.
- **Proved.**
  - `scripts/the-catcher-only-where-it-catches.unit.test.ts`, 7 cases, run in bash against the
    script's own functions: the catcher is absent from the list every stack starts and added under
    `catcher_needed`; that says yes with the demo and with `mailpit`, and no with a relay or
    nothing; a leftover catcher is named with the stop command, and the bring-up only asks `ps`.
  - `scripts/the-stack-knew-and-did-not-say.unit.test.ts` gains 4: the note speaks for both
    variables with a relay, and stays quiet with real addresses, with the catcher, and with no mail.
  - All 11 fail on `main`.

**2026-09-27, evening: the owner answered open question 2, and with it 3: the platform's mail is
sent as `support@ownpace.eu`** (*"ok, support@ownpace.eu"*), which the owner already has and
reads. That is (a): an address a person reads, so a reply to the decline mail reaches a person,
and no `NOTIFY_REPLY_TO` is built. `NOTIFY_FROM` in live's `.env` is that address, set with the
relay's other settings (T0). The owner had first thought of a `no-reply@` address, since the
domain is a catch-all; with no Reply-To, that sender would tell testers not to write, where the
decline mail says to. The relay itself, its login and its SPF and DKIM are still T0's.

**2026-09-27: T2 items 2 to 4 built (0131 §6, group M5, step 3, which calls it T2 (b))** on
branch `claude/mailbox-sync-errors-c2xsw2-the-issuers-relay-over-tls`, not merged. Both are in
`setup-zitadel.sh`'s "mail this instance sends" section, which the other session's #1233 (0132 T1)
also changed; it merged first.

- **Item 2, TLS for any relay that is not the catcher.** `tls` is true whenever `SMTP_HOST` is not
  `mailpit`, whatever `SMTP_SECURE` says, and false for the catcher. With TLS on, Zitadel v4.17.3
  tries implicit TLS and falls back to STARTTLS, so 465 and 587 are both covered (§1).
- **Item 3, one provider, updated in place.** The script finds the provider by its description,
  the stack's name (`$COMPOSE_PROJECT`), and not by its relay address. #1233 made the description
  the stack's name. The OTA stack's older provider was described `ownpace-managed`, which is also
  that stack's project name, so it is found. The provider is updated with
  `PUT /admin/v1/email/smtp/{id}` to `.env`'s sender, host, TLS and user, and to the password when
  one is set.
  - Where several carry the name, the active one is updated and the others are named for removal
    in the console.
  - A refused update is reported, and the bring-up goes on.
- **The calls, read in v4.17.3's source rather than seen on a running server.**
  - `UpdateEmailProviderSMTP` and `UpdateEmailProviderSMTPPassword` are implemented in
    `internal/api/grpc/admin/email.go`, and their names match the proto's RPCs.
  - The test verb's name does not: the Go method is `TestEmailProviderById`, and the proto's RPC is
    `TestEmailProviderSMTPById`. That is why the reference box got a 501.
  - The update carries its own `password` field, so the password call is not needed.
  - An update sent without a password keeps the stored one (`smtpPlainAuthChanges`), and one that
    changes nothing is accepted without an event.

  No Zitadel runs where this was built. *E2E (managed)* runs the script twice on a runner whose
  identity provider persists, so its first run after the merge makes the call on the pinned
  server. Its log says *"updating it"*, or that the provider refused the update. A refusal does
  not fail the gate, so that line is what to read.
- **Proved.** Four new cases in `scripts/the-mail-the-issuer-could-not-send.unit.test.ts`, each
  failing on `main`:
  - the script's settings prologue, run in bash: `tls` is true for a relay on 587 or 465 whatever
    `SMTP_SECURE` says, and false for the catcher;
  - no "already configured", and a `PUT` on the provider found;
  - the script's own jq programs, run on a sample search answer: the stack's providers by name,
    the active one whatever the order, and the others named;
  - the update carries the password only when one is set, and a refused update does not end the
    bring-up.
  - **Mutations:** 11, all killed: TLS from `SMTP_SECURE` again, for the catcher too, or off for
    a relay; any provider, or an HTTP one, taken as the stack's; no preference for the active one;
    the password always sent, or never; "already configured" again; no update sent; and the
    chosen provider named among the others.
- **Item 4, the guide**, once the other session's #1236, which also changed
  `docs/managed-bring-up.md`, had merged (0131 §6's out-of-turn rule):
  - its "For real delivery" steps say that the identity provider takes the same relay, login and
    sender, with TLS whatever `SMTP_SECURE` says, and that `bootstrap-managed.sh --only app`
    applies it, beside `set-task-env.sh` for the tasks;
  - "Two different things send mail" no longer says the script reads `SMTP_SECURE`, and says
    where the identity provider's TLS comes from;
  - the paragraph that said the script only creates a provider says it updates the stack's own.

  A fifth new case in the guard reads the steps and the list of settings the script reads. It
  fails on `main`.

**2026-09-27: T2 item 5 built (0131 §6, group M5, step 1, which calls it T2 (c))** on branch
`claude/mailbox-sync-errors-c2xsw2-a-login-never-sent-in-the-clear`, merged as #1245. The API's half
of the rule that a login is never sent without TLS. `smtpTransport`
(`packages/connectors/src/smtp-transport.ts`) sets nodemailer's `requireTLS` when a login is set
and `secure` (implicit TLS) is not. Before, nodemailer upgraded to STARTTLS when a relay offered
it, and sent the login over plain SMTP when it did not. The catcher, with no login, is untouched,
and so is a login on implicit TLS. The transport is shared, so the appliance's mail follows the
same rule.

- **Proved.** `packages/connectors/src/a-login-sent-in-the-clear.unit.test.ts` reads the options
  the transport creates nodemailer with: a login on 587 insists on STARTTLS, and so does a user
  name alone; a login on 465 needs nothing more; the catcher has neither `requireTLS` nor a login.
  The first two fail on `main`. That a relay accepts the login is T4's test send.
  - **Mutations:** 4, all killed: no `requireTLS` with a login; `requireTLS` on implicit TLS too,
    or for the catcher; `requireTLS` only when a password is set.
- **Not in this change:** items 2 to 4, in `setup-zitadel.sh` and the guide, which the other
  session's #1233 also changes; they wait for it (0131 §6's out-of-turn rule). Item 5 needs no
  relay, so it does not wait on T0.

**2026-09-24: opened from the owner's answers.** The readiness review of 2026-09-23 found that no
mail leaves the OTA stack. The API's mail and the identity provider's mail both go to Mailpit, a
catcher on the compose network. A tester who registers with an email address cannot finish
without the identity provider's verification mail. Without a verified address they cannot join
the organisation they were granted. The owner answered the two questions about this (§2): they
will register a mail-sending account for Ownpace, and until then they pass mail on by hand. This
plan covers the interim (T1), the move to a relay (T0, T2–T5), and one parked task (T6). Apart
from T2's first part, nothing is built. That part, which gives the identity provider the relay's
login, was drafted with its guard in the consistency PR, #1137, which merged on 2026-09-24.

**2026-09-24, later: the owner chose ownpace-live beside ownpace-managed (0132 D-new), and #1137
merged.** Testers use `ownpace-live` at the production names, so the relay is configured there,
for live's API, its tasks and its own identity provider at `id.ownpace.eu`, while the OTA stack
keeps Mailpit for the nightly gate and the demo (D5). The by-hand interim (T1) now applies to live
only, and only until the relay exists; T3 no longer has to separate the gate's mail from the
testers', T4 walks the production names, and T2 item 1 is done.

**2026-09-27, T1: the guide's subsection (0131 §6, R5 step 4).** Built on branch
`claude/ownpace-public-readiness-y7orc6-passing-mail-on-by-hand`, not merged.
`docs/managed-bring-up.md`, "Mail: caught, not delivered", ends with "Before a relay: passing mail
on by hand". It says where the procedure applies: on live only, until live's `.env` names the
relay, with live's own Mailpit. That is open question 5's recommendation, and the subsection says
the owner has not answered it. It says where each mail lands while `SMTP_HOST=mailpit`, which mail
is addressed to a tester and what the owner does with each, which mail goes to `NOTIFY_TO`, what
is never mailed, and what no screen sends today. Then T1's rules: a code goes by mail, only to the address it was sent to;
only codes the owner expects; be there within the hour; tell the tester first. It ends with a
recipe that lists one tester's mail by recipient, and with when the interim ends.

- **No guard.** T1 is documentation and names none, so none was written. Each fact was read at
  `origin/main` (`eba2d108`). The senders: `tellOperator`, `tell` and `tellMessage` in
  `apps/api/src/access-notify.ts`, their calls in `routes/access-requests.ts` and
  `routes/migrations/operating-routes.ts`, and `notifierFromEnv` in the four worker jobs
  (`managed-digest.ts`, `run-rollback.ts`, `managed-group-discovery.ts`,
  `managed-drift-detect.ts`). The subjects come from `EVENT` and `DIGEST_SUBJECT` in
  `packages/shared/src/notifications.ts`, the recipients from `readNotifierConfig` and
  `DIGEST_RECIPIENTS_SQL`, and the queue's words from `strings.ts` (`queue.mailSent`,
  `queue.tellThem`). Where the mail lands comes from `managed.yml` (`mailpit`, `MP_MAX_MESSAGES`,
  no relay setting, `DOCKER_RUNNER_NETWORKS`, `name:` and the 17 `container_name` lines),
  `managed.env.example`, `set-task-env.sh` and `setup-zitadel.sh`. The binding comes from
  `claimRequestedMembership` and `pendingInvitations` in `apps/api/src/middleware/auth.ts`. The
  recipe's `jq` reads the field names in Mailpit v1.31.1's `MessageSummary`, as the smoke does,
  and it was run against a sample answer. The code lifetimes were read at Zitadel v4.17.3:
  `cmd/defaults.yaml` gives `1h` to `EmailVerificationCode` and `PasswordVerificationCode`, and
  `72h` to `InitializeUserCode` and `InviteCode`. The password reset uses the second
  (`internal/command/instance.go`), and an email change uses the first
  (`internal/command/user_v2_email.go`). The *password changed* notice comes from
  `NotificationPolicy: PasswordChange: true` in the same `cmd/defaults.yaml` and
  `reducePasswordChanged` in `internal/notification/handlers/user_notifier.go`; neither
  `managed.yml` nor `setup-zitadel.sh` changes that policy. The alpha paragraph of the grant mail
  comes from `grantedAlpha` in `notifications.ts`, added when `OWNPACE_STAGE=alpha`
  (`alphaFrom` in `access-notify.ts`). The stop and delete commands at the end read
  `phase_app`'s `services=(…)` list in `bootstrap-managed.sh`, which starts `mailpit` on every
  stack, and `DeleteMessages` in Mailpit v1.31.1's `server/apiv1/messages.go`, which deletes all
  messages when no IDs are sent.
- **Departures from §3's table.** The guide lists one more mail to the tester: the identity
  provider's *password changed* notice after a reset or a change of password. It carries no
  code, and there is nothing to pass on. And two more mails that never go to the tester, relay or not.
  `decision_raised` (from `managed-group-discovery` and `managed-drift-detect`) and
  `rollback_finished` (from `run-rollback`) go to `NOTIFY_TO` through `notifierFromEnv`. The
  guide lists them as mail to the operator. `run-rollback`'s option is called `notifyUsers`, but
  on managed the notice reaches the operator, and a tester whose migration is rolled back hears
  nothing from the product. **Recorded, not changed**; the guide says to tell them by hand.
- **§1 corrected by the guide.** §1 says the fallback announcement goes out "on a press".
  `POST /api/migrations/:mappingId/sharing/announce` exists and mails each by-hand grantee when it
  is called, but no screen in `apps/web` calls it, so no screen offers it. The guide files it under
  "Not sent from any screen today", not under what is never mailed, and says that a share applied
  on the *Sharing checklist* is announced by the target's own invite.
- **§3 T1 corrected, from review.** §3 T1 said that if T0 is ready before live's first bring-up,
  the relay goes in live's `.env` from the start. That also needs T2 in the tag live is brought
  up from, or the identity provider takes `tls` from an empty `SMTP_SECURE` and its codes do not
  arrive (§1, "No TLS on a 587 relay"), and 0135 T1 and T2, because 0135 §4 advice 3 closes
  registration before live's mail reaches a relay. §3 T1 and the guide now say both, and the
  guide's "When it ends" waits on T3 (and so on T2 and 0135 T0) and on T4. §3 T1's grant-mail row
  and the guide both say to copy the alpha paragraph when writing the grant mail by hand. The
  guide gives the commands that empty and stop live's Mailpit, with live's project named, and
  says that until T3's gating is built every bring-up of live starts it again. These fixes are
  documentation too, so no guard; each new fact was read at `origin/main` and at the pinned
  Zitadel and Mailpit tags (listed under "No guard").
- **Live cannot run on `main` yet.** `managed.yml` pins `name: ownpace-managed` and gives 17
  services a fixed `container_name`, `ownpace-mailpit` among them. Also,
  `DOCKER_RUNNER_NETWORKS: ownpace-managed_ownpace-network` would put live's task runs on the OTA
  stack's network, where `mailpit` is the OTA stack's catcher. 0132 T1 comes first (R7), and the
  guide says so.
- **Fixed in passing.** The section's second paragraph ("Two different things send mail") said
  the API sends "the daily digest". The tasks send it (`managed-digest.ts`), weekly by default,
  with the settings `set-task-env.sh` uploads. The clause now says so, so the section no longer
  contradicts the new subsection.
- **Open.** Open questions 1 and 5 are the owner's. So is the passing itself, if testers reach
  live before the relay. 0132 T1 is R7's, and nothing here can run before it.

| Task | Status | Notes |
|---|---|---|
| T0 The mail-sending account, the sending address and its DNS | ✅ **Relay chosen and proved by hand 2026-09-28**: Proton Mail's SMTP submission; SPF, DKIM and DMARC passing, to a Proton-hosted mailbox and to a Microsoft 365 inbox (not junk); the values go in live's `.env` at its first bring-up — *was:* ⏳ **Owner** (D1) for the relay, its login and the DNS; the sending address 📋 **Decided 2026-09-27**: `support@ownpace.eu` (open question 2 (a)) | §3. An EU relay with a login, SPF, DKIM and DMARC, a `NOTIFY_TO` a person reads, and a `NOTIFY_FROM` whose replies reach a person. The values go in `ownpace-live`'s `.env` only. |
| T1 Until then: the owner passes each mail on by hand | ✅ **done** in #1217, merged 2026-09-27: the guide's subsection. The passing itself is not used: nobody is invited to live before T3 (open question 5, answered 2026-09-28), which makes T1 unnecessary. *Was:* 📋 **Decided 2026-09-24** (D2, D3); on `ownpace-live` only (D5) | §3. Only if testers are on live before the relay exists, and then from live's own catcher, never the OTA stack's (open question 5). Which mails matter, which of them carry a code, how long a code lives, and the one rule for passing a code on. Procedure only, no code. |
| T2 The identity provider sends with the relay's login, over TLS, and follows `.env` | ✅ **Corrected 2026-12-18 (0147 T3): all five items merged (#1137, #1245, #1249)** — *was:* 📋 **Decided 2026-09-24** (D1); item 1 ✅ **done** in #1137, merged 2026-09-24; item 5 ✅ **done** in #1245, merged 2026-09-27 (`requireTLS` with a login); items 2 to 4 ✅ **done** in #1249, merged 2026-09-27 (TLS for any relay but the catcher, one provider updated in place, the guide) — *was:* items 2 to 4 🔨 built 2026-09-27, not merged | §3. The provider is created with `SMTP_USER` and `SMTP_PASSWORD` since #1137. Left: TLS for any relay that is not the catcher, and the existing provider updated rather than reported as "already configured". |
| T3 Both senders point at the relay, and Mailpit runs only where something needs it | ✅ **Corrected 2026-12-18 (0147 T3): (b) and (c) merged in #1260, and live's first bring-up refuses a `.env` that names the catcher, so live names the relay; each mail reaching an inbox is T4's walk** — *was:* 📋 **Decided 2026-09-24** (D1, D5) for the switch on `ownpace-live`, and for no Mailpit there once the relay is set; (b) and (c) ✅ **done** in #1260, merged 2026-09-28: the gating and the `.invalid` note — *was:* 🔨 **(b) and (c) built 2026-09-27, not merged**; before that **Proposed** for how the bring-up gates Mailpit | §3. Live's `.env` only; the OTA stack keeps `SMTP_HOST=mailpit`. Waits on T0, T2, 0132 T1 and T1b to T1d, and 0135 T0. |
| T4 One outside mailbox, walked end to end | 📋 **Proposed**; the owner walks it after T3, and before the first invitation (open question 1, answered 2026-09-28) | §3. On `ownpace-live`, at `app.ownpace.eu` and `id.ownpace.eu`. Request, knock notice, grant mail, identity-provider verification, first sign-in, Join. Headers checked at two mail providers. |
| T5 The relay named as a sub-processor | ✅ **Done** in #1317, merged 2026-09-28 (`df74a08f`), carried by 0139: Proton AG, in Switzerland, fills both tokens in privacy §7 and §8 and in `subprocessors.md` (`site/legal/privacy.md`:1185, `site/legal/privacy.nl.md`:558, `site/legal/subprocessors.md`:121), confirmed by the owner on 2026-09-28 (`site/legal/README.md`:306); privacy §7 and §8 (EN and NL) on live since 2026-10-28 (0139 T10), `subprocessors.md` an unpublished draft until the first business customer (0139 T5); corrected 2026-11-01 — *was:* 📋 **Proposed**; carried by 0139 | §3. Fills `«EMAIL_PROVIDER»` and `«EMAIL_REGION»` in three legal pages. |
| T6 A password on Mailpit's web page | 🅿️ **Parked (trigger: a second person on the mesh, or Mailpit's page on a name or port a tester can reach)** | §3. `MP_UI_AUTH_FILE` is named in two docs and not passed to the container. |

## 1. What there is today

Each fact below was checked at the current checkout on 2026-09-24. The facts #1137 touched, and
the ones about a second stack, were checked again at `main` after it merged. The reference
machine's own `.env` is not in this repository. Where a statement depends on it, this plan relies
on `docs/first-live-run.md` and the review, and says so.

**Two senders.** The product sends, from the API and from the tasks the worker runs:

- to the operator (`NOTIFY_TO`): the notice that somebody asked for access (`access_requested`,
  sent from `POST /api/access-requests` through `tellOperator` in `apps/api/src/access-notify.ts`);
- to the person who asked: the grant mail (`access_granted`, subject *"Ownpace — uw toegang staat
  klaar"* in Dutch) and the decline mail (`access_declined`), both from
  `apps/api/src/routes/access-requests.ts`, in the language of the request;
- from the tasks: the "what needs attention" digest, daily or weekly as each organisation chooses,
  to its active owners and admins (`apps/worker/src/jobs/managed-digest.ts`), and the rollback
  notice (`run-rollback.ts`);
- on a press, the fallback announcement to the people a by-hand share was given to
  (`POST /api/migrations/:mappingId/sharing/announce`, 0104).

It reads `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`,
`SMTP_ALLOW_SELF_SIGNED`, `NOTIFY_FROM`, `NOTIFY_TO`, `NOTIFY_LOCALE` and `NOTIFY_DIGEST`.
`managed.yml` passes all ten to the API as an explicit list. `set-task-env.sh` uploads eight of
them to the task environment: the five `SMTP_*` connection settings, `NOTIFY_FROM`, `NOTIFY_TO`
and `NOTIFY_LOCALE`. It skips a setting whose value is empty.

The identity provider sends its own mail, which never passes through the API: the verification of
a new account's address, an email-change confirmation and a password reset
(`docs/managed-bring-up.md`, "Mail: caught, not delivered"). `setup-zitadel.sh` creates its SMTP
provider from `SMTP_HOST`, `SMTP_PORT`, `NOTIFY_FROM` and `SMTP_SECURE`, and since #1137 (merged
2026-09-24) from `SMTP_USER` and `SMTP_PASSWORD` as well.

**Two things are never mailed.** A grant link: *"You send the link. We never do."*
(`docs/grant-links.md`). And an invitation to an existing organisation:
`apps/api/src/routes/tenants/members.ts` inserts the row and sends nothing. The invited person
finds the invitation when they sign in with that address (0099).

**Where it all goes.** `deploy/compose/managed.env.example` defaults to `SMTP_HOST=mailpit`,
`SMTP_PORT=1025`, `NOTIFY_FROM=ownpace@ownpace.invalid` and `NOTIFY_TO=operator@ownpace.invalid`.
The bring-up guide gives exactly those values *"For the OTA/dev stack"*. `docs/first-live-run.md`
(status of 2026-09-22) says the OTA deployment's `SMTP_HOST` points at mailpit, that this *"is the
thing that blocks inviting anybody"*, and that SPF, DKIM and DMARC (its §3) *"has never been
exercised, because nothing has ever left the machine"*. 0095 T4 (deliverability) is still
📋 Planned, *"needs DNS, so it is the owner's"*.

A send to the catcher reports `sent`, because the mail was sent. The access queue therefore says
*"We emailed {email}."* after a grant. `bootstrap-managed.sh` prints a note when `SMTP_HOST` is
`mailpit` and `WEB_URL` is a real https origin (`note_mail_goes_nowhere_real`), but the note does
not stop anything.

**Two stacks, two `.env` files.** 0132 D-new puts testers on `ownpace-live`, a second compose
project beside `ownpace-managed`, with its own `.env` and its own identity provider (0132 T1b,
T1d). A first bring-up copies `managed.env.example` to `.env` when there is none
(`bootstrap-managed.sh`), so live starts with `SMTP_HOST=mailpit` unless its `.env` names the relay
before that. `mailpit` would then mean live's own catcher: the compose network carries no fixed
`name:`, so each project has its own and the name resolves only inside it, and `managed.yml`
publishes only Mailpit's web page (on `MAILPIT_BIND`, loopback by default), not its SMTP port. So
live cannot send mail into the OTA stack's Mailpit, and the OTA stack cannot send into live's.

**Why a tester is stuck without mail.** The grant mail says: *"Heeft u nog geen account, maak er
daar dan een aan met dat adres en bevestig de bevestigingsmail."* The binding needs that
confirmation:

- `pendingInvitations` in `apps/api/src/middleware/auth.ts` returns nothing unless the token says
  `email_verified === true`;
- accepting (`apps/api/src/routes/invitations.ts`) is bounded by `app.current_email`, which
  `auth.ts` sets only when the issuer asserted `email_verified: true` (managed migrations 0006 and
  0008, in `packages/managed/migrations`);
- since 0099 the person accepts on purpose, on the Invitations page (*Meedoen* / *Afwijzen* /
  *Nu niet*, `apps/web/src/pages/Invitations.tsx`).

The review also read the identity provider's login code and found that an account whose address is
not verified cannot finish signing in. This plan did not re-read that code.

Signing in with Microsoft does not avoid the verification mail. `setup-zitadel.sh` sets
`emailVerified: false` on the Microsoft provider on purpose, so the identity provider sends its own
verification mail at the first Microsoft sign-in. The guide says that on the OTA stack this code
has to be read from Mailpit. This plan has not established what Google, GitHub and Apple sign-in
do here. T4 records it for whichever one it walks.

**How long a code lives.** The repository does not set the identity provider's code lifetimes, and
`managed.yml` overrides no `ZITADEL_DEFAULTINSTANCE_SECRETGENERATORS_*` setting. Zitadel
v4.17.3's `cmd/defaults.yaml`, read for this plan, gives `Expiry: "1h"` for both
`EmailVerificationCode` and `PasswordVerificationCode`. Whether anyone changed the values in the
OTA instance's console is not visible from here. Live's instance is new (0132 T1d) and starts from
the same `managed.yml`, so it starts with those defaults.

**The identity provider's SMTP provider** (`deploy/compose/setup-zitadel.sh`, "mail this instance
sends"):

- **A login since #1137.** Until #1137 (merged 2026-09-24) the create call sent `user: ""` and
  `password: ""`, and the script never read `SMTP_USER` or `SMTP_PASSWORD`, although the API did.
  It now reads both and passes them to the provider it creates. Empty stays empty, so the catcher
  is unchanged. The case *hands the provider the relay credentials the API is handed* in
  `scripts/the-mail-the-issuer-could-not-send.unit.test.ts` fails if either is hard-coded empty
  again. A provider that already exists keeps the login it was created with (the third point).
- **No TLS on a 587 relay.** `tls` comes from `SMTP_SECURE`, which defaults to false.
  `managed.env.example` says *"a relay is usually 587 (STARTTLS), or 465 with SMTP_SECURE=true"*,
  so the documented setting for 587 leaves `SMTP_SECURE` empty. Zitadel v4.17.3's SMTP channel
  (`internal/notification/channels/smtp/channel.go`, read for this plan) behaves like this:
  - with TLS off, it makes a plain connection and never tries STARTTLS;
  - with TLS on, it tries implicit TLS and falls back to STARTTLS when the server answers in plain
    text (on a `tls.RecordHeaderError`);
  - it logs in only when the provider holds a login.

  The API is different. It negotiates STARTTLS when the relay offers it (`smtp-transport.ts`) and
  sends the login. So on one relay, the API's mail can arrive while the identity provider's does
  not.
- **Not reconciled.** An existing provider is found by `host:port` alone. When one is found, the
  script says *"already configured"* and changes none of its settings (it only activates it if it
  is inactive), so a later change to the sender, the TLS setting or the login never reaches the
  identity provider. Changing `SMTP_HOST` creates a second provider and activates that one. Since
  #1137 the bring-up guide says so: a login added or changed later for the same relay *"reaches the
  API and not the issuer"*.
- **Not proved against a real relay.** The script sends a test mail only when the relay is
  `mailpit` and the catcher answers. Against any other relay it says *"configured, not proved"*.

**Mailpit** (`deploy/compose/managed.yml`, service `mailpit`):

- **It starts on every stack.** `phase_app` in `bootstrap-managed.sh` lists `mailpit`
  unconditionally, and only `nextcloud` is gated on `--with-demo`. The bring-up guide says the
  opposite: *"A production stack points `SMTP_HOST` at a real relay and never starts this
  service."* The demo's Nextcloud is wired to `SMTP_HOST: mailpit` on purpose (0103). So
  `ownpace-live`, brought up without `--with-demo` (0132 T1b), would still start a Mailpit of its
  own today, whatever its `SMTP_HOST` says.
- **It is published on `MAILPIT_BIND`**, at `MAILPIT_PORT` (3127 by default). The default bind is
  loopback. Every interface is refused by a rule in
  `scripts/the-mail-the-issuer-could-not-send.unit.test.ts`. A mesh address is the documented
  alternative. Which of the two the OTA stack uses is not in the repository.
- **Its web page has no password.** The guide and `managed.env.example` both say to set
  `MP_UI_AUTH_FILE` when more than one person is on the mesh. `managed.yml` passes only
  `MP_SMTP_AUTH_ACCEPT_ANY`, `MP_SMTP_AUTH_ALLOW_INSECURE`, `MP_MAX_MESSAGES` and `MP_DATABASE`,
  and mounts no file, so setting `MP_UI_AUTH_FILE` in `.env` does nothing.
- **It keeps what it caught.** Messages are stored on a volume (`MP_DATABASE`), capped at 500
  (`MP_MAX_MESSAGES`). That includes every verification code and password-reset link it has
  caught.

**The nightly gate reads the OTA stack's catcher.** Before it brings the stack up with
`--with-demo`, `.github/workflows/e2e-managed.yml` copies `.env` from a directory kept on the
runner (`MANAGED_ENV_PERSIST_DIR`, by default `$HOME/.persistent/ownpace-managed`). The smoke then
sends a request from a `smoke-knock-…@example.invalid` address. It expects the notice, and the
identity provider's test send, to land in Mailpit. The gate rebuilds the same stack the OTA
addresses serve (0131 §1, 0132), so one `.env` decides the mail for both, and it has to stay
`SMTP_HOST=mailpit`. CI never touches `ownpace-live` (0132 D-new), so live's `.env` is the only one
that names the relay.

**No Reply-To.** `smtpTransport` sets `from`, `to`, `subject` and `text`, and nothing else. A reply
therefore goes to `NOTIFY_FROM`. The decline mail says *"Denkt u dat wij verkeerd hebben begrepen
wat u nodig heeft, beantwoord deze e-mail dan; hij komt bij een mens terecht."* That holds only if
a person reads `NOTIFY_FROM`.

**The legal pages.** `site/legal/subprocessors.md`, `privacy.md` and `privacy.nl.md` still carry
`«EMAIL_PROVIDER»` and `«EMAIL_REGION»`. `site/legal/README.md` says of them *"Must be EU"*.

## 2. The owner's decisions (2026-09-24)

Each decision gives the question in plain words, then the answer as given, typos included. Where
an answer needed a reading, the reading is stated.

**D1 — the relay.** *Which EU mail relay and which sending domain should the alpha use, and does a
person read support@ownpace.eu?* — *"I'll register a ownpace ampt, a todo"*. This is read as: the
owner will register a mail-sending (SMTP) account for Ownpace, as a to-do. The answer does not
name the relay or the domain, and it does not answer the support@ part. Both stay open (T0, open
questions 2 and 3).

**D2 — until then, by hand.** *Mail has to leave the machine before anybody is let in. Today
product mail and the identity provider's verification mail go to the catcher. What happens until
it does?* — *"I will practically forward / help"*. Asked what a member and a viewer may do, and
whether only owners and admins may invite, the owner answered: *"I am the gate for letting people
in the test."* That answer belongs to 0137, and it is used here only for what it says about
admission: every tester comes in through the owner. So, until the relay exists, the owner reads
each tester's mail in a catcher and passes on what they need (T1). Since D5 that is live's mail,
caught on live, and never the OTA stack's Mailpit.

**D3 — who can read the catcher.** *Are the database and service ports reachable from outside,
were the database passwords changed, and does the live identity provider hold other
organisations?* — *"No, these ports are not reachable outside of private
network/NetBird. Usernamea changed. No other organisations are hosted."* Mailpit's port (3127 by
default) was not among the ports that question named, so its bind on the OTA stack is still not
recorded (§1). Asked whether the demo stack's secrets must be rotated if that stack is
reused for the alpha, the owner answered: *"Who would need/het credentials? I aupporrthe test. No
one will be added to NetBird network. Devs need to setup own private test/dev environments. GitHub
PRs and git is the bridge."* ("het" is read as "get", and "aupporrthe" as "support the".) So
nobody else is added to the mesh, and only the owner reads Mailpit. As long as that holds,
Mailpit's missing password is not an alpha task (T6 is parked on it). Since D5 the alpha does not
reuse the demo stack at all, and what D3 says about the mesh holds for both stacks.

**D4 — the language.** *What is the test: free or paid, for how many people, how long, in which
language?* — *"Free and invite only. 10 to 20 people max. Dutch."* The grant and decline mails
follow the language of the request, so a Dutch request gets them in Dutch. T4 walks the Dutch path
and records which language the identity provider's mail arrives in, which this plan has not
checked. 0135 T6 limits the identity provider to `nl` and `en` and rewrites its verification and
reset mails.

**D5 — which stack sends to testers (0132 D-new).** Later on 2026-09-24 the owner asked: *"check,
can't i just (as a start) host a 'ownpace-live' as production, next to the current
'ownpace-managed' on OTA-domain? What would i need to do to keep alle seperate from each other?"*
The proposal back was to make that the decision in 0132, with testers on `ownpace-live`. The
owner's answer: *"Yes! [The machine] has a lot free memory and disk, it will fit."* For mail this
means:

- the relay is configured on `ownpace-live`: its API, its tasks on its own Trigger.dev plane
  (0132 T1c), and its own identity provider at `id.ownpace.eu` (0132 T1d);
- the OTA stack keeps `SMTP_HOST=mailpit` and its Mailpit, for the nightly gate and the demo, and
  the relay's login never goes in its `.env`;
- live runs without the demo (0132 T1b) and, once the relay is set, without Mailpit;
- the by-hand interim (T1) applies to live only, and only until the relay exists.

## 3. What each task does

### T0 — the mail-sending account, the sending address and its DNS (owner)

1. **An EU relay with a login.** SMTP submission on 587 with STARTTLS, or on 465 with implicit TLS.
   The relay's data processing agreement is needed for 0139 (T5).
2. **The From address.** `NOTIFY_FROM` is also the identity provider's sender. Because no Reply-To
   is set (§1), replies go to it. So it must be an address a person reads, or the decline mail's
   promise is false. Open question 2 sets out the choice.
3. **DNS for the sending domain:**
   - **SPF.** A domain has one SPF record. If it already has one, the relay is added to it. Two
     records make SPF fail altogether.
   - **DKIM.** The relay's public key, under the selector the relay names.
   - **DMARC.** `p=none` to start, with reports to a mailbox the owner reads (`first-live-run.md`
     §3). DKIM alone lets DMARC pass when it signs for the From domain. If the relay offers its
     own bounce (return-path) domain, setting it up aligns SPF as well.
4. **`NOTIFY_TO`:** the mailbox where the owner wants to hear that somebody asked for access.
5. **Where the values live:** only in `ownpace-live`'s `.env` (0132 T1b). None of them goes in the
   repository, or in the OTA stack's `.env`, which the nightly gate works from (D5). T3 applies
   them, and §4 says who holds the login.

### T1 — until then: the owner passes each mail on by hand (decided, D2, D3; on live only, D5)

*Not used: open question 5, answered 2026-09-28.* Nobody is invited to `ownpace-live` before T3,
so no tester's mail is caught on live and nothing below is passed on. The procedure, and the
guide's subsection that #1217 wrote, are kept, and the subsection says at its top that it is not
used.

**Where it applies.** On `ownpace-live` only, and only until the relay exists. If T0 is ready
before live's first bring-up, and the tag live is first brought up from carries T2 (TLS for the
identity provider) and 0135 T1 and T2 (public organisation registration off, and the project
admitting its own organisation only), the relay goes in live's `.env` from the start and T1 is
never used. Without T2 the identity provider
takes `tls` from an empty `SMTP_SECURE` and speaks plain text to a 587 relay (§1), so its codes
would not arrive. If any of these is missing, live starts with `SMTP_HOST=mailpit` (§1) and its
mail is caught by a Mailpit in live's own project, which T3 later empties and stops. That catcher
holds only the owner's own checks: nobody is invited before T3 (open question 5, answered
2026-09-28). The OTA stack's Mailpit never holds a tester's mail: it is the gate's, and the gate's
smoke reads it every night.

This is a procedure, not a build. It lives in this plan and in one short subsection of
`docs/managed-bring-up.md`, "Mail: caught, not delivered", titled "Before a relay: passing mail on
by hand". There is no code, so there is no guard test.

**Which mails matter.**

| Mail | Sent by | To | Carries a code | What the owner does |
|---|---|---|---|---|
| Somebody asked for access (`access_requested`) | API | `NOTIFY_TO`, caught | No | Nothing to pass on. The request is in the access queue. |
| *Ownpace — uw toegang staat klaar* (`access_granted`) | API | the tester | No. The mail says it is safe to forward. | Forward it. Or write the tester yourself with the same three facts (the app address, the address to register with, and that they must confirm the confirmation mail), and on live copy the alpha paragraph from the caught mail word for word. |
| *Ownpace — over uw aanvraag* (`access_declined`) | API | the person who asked | No | Forward it, or untick *"Email them if you decline"* in the queue and write yourself. |
| Verify your address | identity provider | the tester | **Yes**, a code and a link that carries it. One hour by the default (§1). | Pass it on within the hour, by mail, to the address it was sent to. |
| Password reset | identity provider | the tester | **Yes**, one hour by the default | The same. |
| Email-change confirmation | identity provider | the new address | **Yes** | The same, to the new address. |
| The digest, daily or weekly | tasks | the organisation's active owners and admins | No | Nothing. The tester sees the same on screen. |

**The one rule: a code goes by mail, and only to the address it was sent to.** An invitation binds
on a verified address (§1). While the owner passes codes on, the owner's forward is the proof that
the tester reads that mailbox. Sent to the same address, it still proves that. Sent anywhere else,
such as a chat message or a text to a phone number, it would let whoever received it verify an
address they may not own. An invitation addressed to that address would then be theirs to accept.

**Only codes the owner is expecting.** The owner passes on a code only when it was sent to an
address the owner granted and is waiting for. A code for any other address stays in Mailpit. Until
0135 T0 has closed public organisation registration at live's identity provider (`id.ownpace.eu`),
such a code may belong to somebody founding an organisation of their own, and a forward would
complete the step that 0135 §4 says holds that chain back today.

**Be there when they register.** A code lives an hour. The owner agrees a moment with each tester,
watches Mailpit while they register, and passes the code on within that hour. If a code lapses,
the tester asks for a new one on the same screen and the owner passes on the new one. This plan
does not propose lengthening the lifetimes for the alpha: a longer-lived code is a longer window
for anybody who can read the catcher.

**Tell the tester first.** The confirmation will come from the owner's own address, not from
Ownpace. A code from an unexpected sender looks like phishing, and a careful tester is right to
distrust it. The owner says so in the invitation they write, before the tester registers.

**Reading live's Mailpit.** Live's `MAILPIT_PORT` differs from the OTA stack's 3127, like its
other published ports (0132 T1b), since two stacks cannot publish one port on one address. From
the reference machine: `curl -s localhost:<live's MAILPIT_PORT>/api/v1/messages`. From the
owner's laptop: the SSH tunnel in the bring-up guide, with live's port, or the mesh address if
live's `MAILPIT_BIND` is set to one. Search by recipient to find one tester's mail. Only the owner
reads it (D3).

### T2 — the identity provider sends with the relay's login, over TLS, and follows `.env` (decided, D1)

Changes in `deploy/compose/setup-zitadel.sh`, section "mail this instance sends":

1. **The login. ✅ Done in #1137, merged 2026-09-24.** The script reads `SMTP_USER` and
   `SMTP_PASSWORD` and passes them to the provider when it creates it, and the bring-up guide
   names every setting the script reads. On `ownpace-live` the identity provider is new, so the
   provider for the relay is created with the login, whether live starts with the relay or moves
   to it from its own catcher (a new `SMTP_HOST` creates a new provider, §1).
2. **TLS for any relay that is not the catcher.** `tls` is true whenever `SMTP_HOST` is not
   `mailpit`, whatever `SMTP_SECURE` says. In Zitadel, TLS on covers both 465 and 587 through the
   STARTTLS fallback (§1). It stays false only for the catcher, which speaks plain SMTP on 1025. A
   login is never sent without TLS.
3. **One provider, updated in place.** The script finds the provider it made by its description,
   `ownpace-managed`, not by address. It updates that provider to what `.env` says: host, sender,
   TLS and user, and the password when one is set, since a password cannot be read back to
   compare. Zitadel v4.17.3's `admin.proto` declares `PUT /admin/v1/email/smtp/{id}` and
   `PUT /admin/v1/email/smtp/{id}/password`. The script's own comment on the test verb warns
   *"DECLARED IS NOT IMPLEMENTED"*, so T2 proves both calls against the pinned server before
   relying on them. A refused update is reported and does not end the bring-up, which is the rule
   the script already follows for its test send. An earlier change of `SMTP_HOST` may have left
   more than one provider with that description. Then the script updates the active one and names
   the others, and removing them is done in the console. On `ownpace-live` this is what lets a
   rotated login (§4) or a changed sender reach the provider item 1 created. The description is
   the literal `ownpace-managed` today; if 0132 T1 makes the script write the stack's own name
   there instead, T2 matches on that same value. Each stack has its own identity provider (0132
   T1d), so the two stacks never share a provider.
4. **The guide.** The "For real delivery" steps in `docs/managed-bring-up.md` say that the
   identity provider takes the same login, and that `bootstrap-managed.sh --only app` is what
   applies it. Since #1137 the section's opening paragraph names the settings the script reads;
   the steps themselves do not say it yet.
5. **Proposed, the API's half of the same rule.** `smtpTransport` sets nodemailer's `requireTLS`
   when a login is set and `secure` is not. Then the API cannot send a login in the clear either.
   Today it upgrades when the relay offers STARTTLS and does not insist.

**Guards that must fail without the change**, in `scripts/the-mail-the-issuer-could-not-send.unit.test.ts`:

- *hands the provider the relay credentials the API is handed* fails while the create call
  hard-codes `user: ""` or `password: ""`. This case is on `main` since #1137 (merged
  2026-09-24), with item 1;
- *never speaks to a relay that is not the catcher without TLS* fails while `tls` comes from
  `SMTP_SECURE` alone;
- *updates the provider it made instead of calling it configured* fails while the only branch on a
  found provider is `say "already configured"`.

For item 5, a new unit test beside `packages/connectors/src/smtp-transport.ts` (only an
integration test sits there today) asserts the options the transport is created with, and fails
without `requireTLS`. A text guard cannot show that a relay
accepts the login. T4 shows that.

### T3 — both senders point at the relay, and Mailpit runs only where something needs it (decided, D1, D5; the gating proposed)

**On `ownpace-live`, and only there.** The nightly gate and the OTA addresses stay one stack, so
the OTA stack's `.env` keeps `SMTP_HOST=mailpit`. It has to: the smoke grants and declines requests
from `@smoke.local` addresses and expects each run's knock notice, from a `@example.invalid`
address, in Mailpit. Through a real relay that mail could not be delivered, the knock notices
would land in the owner's real `NOTIFY_TO`, and the smoke would fail because it finds nothing in
Mailpit. Before D5 the testers' stack was that same stack, and neither value was right for both.
With testers on `ownpace-live`, which CI never touches, only live's `.env` changes.

**It waits on 0132 for that stack.** Live has to exist with its own checkout and `.env` (0132 T1,
T1b), its own Trigger.dev plane for `set-task-env.sh` to upload to (T1c), and its own identity
provider for `setup-zitadel.sh` to configure (T1d).

**It waits on 0135 T0 as well.** Today one thing holds back the takeover chain that 0135 §4
describes: somebody founding an organisation of their own must confirm their address, and that
mail never leaves the machine. The switch to a relay removes that obstacle. Public organisation
registration at live's identity provider is therefore closed before the switch, not after it.

**The switch.** On `ownpace-live`'s `.env`, with `env-upsert.sh`:

```
SMTP_HOST=<the relay's submission host>
SMTP_PORT=587
SMTP_SECURE=
SMTP_USER=<from the relay>
SMTP_PASSWORD=<from the relay>
NOTIFY_FROM=<T0's From address>
NOTIFY_TO=<the owner's mailbox>
NOTIFY_LOCALE=nl
```

`NOTIFY_LOCALE` is the language of the owner's own notices. Testers' grant and decline mails follow
the language of their request. Then:

1. From live's checkout, run `./deploy/compose/bootstrap-managed.sh --only app`. The API reads the
   settings at boot, and `setup-zitadel.sh` re-applies the identity provider's provider (T2).
2. Run `./deploy/compose/set-task-env.sh`, because tasks inherit nothing from compose. First check
   that live's `TRIGGER_API_ORIGIN` names live's own plane. The script uploads to that origin, and
   `managed.env.example` gives it as `http://localhost:3090`, the default `TRIGGER_PORT`, with
   nothing deriving one from the other. A live `.env` that moved only the port would send live's
   settings, the relay's login among them, to whichever plane answers on 3090, which is the OTA
   stack's while it keeps the defaults. 0132 T1b and T1c own the setting; T3 checks it before the
   upload.
3. Check what the processes actually received, using the commands in the guide's "Is it actually
   pointed at the catcher?", run with live's project name: `managed.yml` pins
   `name: ownpace-managed`, so a bare `docker compose -f deploy/compose/managed.yml exec api`
   reaches the OTA stack (0132 T1).

**Proposed: Mailpit only where something needs it.** `phase_app` in `bootstrap-managed.sh` starts
`mailpit` only with `--with-demo`, or when `SMTP_HOST` is `mailpit`. The review offered either
condition. This plan takes both: the demo alone would leave a development stack without the demo,
whose mail still goes to `mailpit`, sending into nothing. The demo's Nextcloud needs
the catcher (0103).

On `ownpace-live`, once the relay is set, neither condition holds, so Mailpit is not started there.
On the OTA stack both hold, and it keeps running. The gating is what makes D5's "no Mailpit on
live" true: without it, live's bring-up starts an idle Mailpit even with the relay set (§1). While
T1's interim runs, live's `SMTP_HOST` is `mailpit`, so the second condition starts live's own
catcher, which is what T1 reads.

If live's Mailpit from the interim is still running, the bring-up says so and names
`docker compose -f deploy/compose/managed.yml stop mailpit` for live's project (0132 T1). It does
not stop the container itself. Once T4 has passed, the owner deletes what Mailpit caught on live
and stops it. The codes have expired by then, but the store still holds testers' addresses and
grant mails. The guide's sentence *"never starts this service"* then becomes true of
`ownpace-live`, the production stack it describes.

**Proposed: a note for `.invalid` addresses on a real relay.** When `SMTP_HOST` is not `mailpit`
and `NOTIFY_FROM` or `NOTIFY_TO` still ends in `.invalid`, `bootstrap-managed.sh` prints a note.
It sits beside `note_mail_goes_nowhere_real`, and like that function it is a note, not a refusal.
A relay refuses or bounces those addresses, so the owner would never hear that somebody asked for
access.

**Guards that must fail without the change:**

- in a new `scripts/the-catcher-only-where-it-catches.unit.test.ts`: *does not start mailpit on a
  stack without the demo whose mail goes to a relay*. It fails while `mailpit` sits in
  `phase_app`'s unconditional `services=(…)` list;
- in `scripts/the-stack-knew-and-did-not-say.unit.test.ts`, with the harness that already runs
  `note_mail_goes_nowhere_real` against a written `.env`: *speaks when a relay is configured and
  `NOTIFY_FROM` or `NOTIFY_TO` is still `.invalid`*. It fails while no such note exists.

### T4 — one outside mailbox, walked end to end (proposed)

This is `docs/first-live-run.md` §6, done on `ownpace-live` after T3, and after 0132 T1e has
routed the production names to live, with a Dutch browser. Use two addresses the owner can open.
Neither may be on the owner's own domains: one at a Google mailbox and one at a Microsoft mailbox,
because §3's check says the two *"disagree more often than you would expect"*.

1. On `https://app.ownpace.eu/request-access`, ask for access. **Check:** the notice reaches
   `NOTIFY_TO`.
2. Grant the request in the access queue. The response says `notified: sent`. **Check:** the grant
   mail arrives in the outside inbox, in Dutch, and not in spam. In *Show original* / *View message
   details*, SPF, DKIM and DMARC all say **pass**.
3. In a private window, register at `id.ownpace.eu` with that address. **Check:** the
   verification mail arrives in the inbox and not in a catcher, with the same header check.
   Record the language it arrived in.
4. Enter the code and sign in. **Check:** the Invitations page offers the organisation. Press
   *Meedoen*, and the dashboard opens as its owner. In live's database, the `tenant_member` row for
   that address reads `status = 'active'`, with a real subject (§6's check).
5. Ask for a password reset for that account. **Check:** the mail arrives.
6. Decline a second request from the other address, with *"Email them if you decline"* ticked, and
   reply to the decline mail. **Check:** the reply reaches a person (open question 2).
7. If the alpha offers Microsoft sign-in (0140), sign in with it once. **Check:** its verification
   mail arrives.

No code changes, so there is no guard. The evidence is the headers and the database row. Record
them in `first-live-run.md`'s status block, which then loses its exception, in 0095 T4, and here.

### T5 — the relay named as a sub-processor (proposed; carried by 0139)

The relay's name and region fill `«EMAIL_PROVIDER»` and `«EMAIL_REGION»` in
`site/legal/subprocessors.md`, `privacy.md` and `privacy.nl.md`, with its data processing
agreement. The relay handles recipient addresses and the whole content of every mail, including
the identity provider's codes. The owner decided that the legal pass comes before the first
invitation (0139 D1), so T5 does too. Whether the support mailbox's host must be listed as well
is 0139's question.

### T6 — a password on Mailpit's web page (parked)

**Trigger:** a second person on the mesh, or Mailpit's page on a name or port a tester can reach.
`managed.yml` passes `MP_UI_AUTH_FILE` and mounts the file it names read-only, or the two docs stop
naming a setting that does nothing. **Guard:** a case in
`the-mail-the-issuer-could-not-send.unit.test.ts` that fails while the docs name `MP_UI_AUTH_FILE`
and `managed.yml` does not pass it. Parked, because D3 says nobody else joins the mesh, and a
tester reaches `ownpace-live` only by the production names, none of which leads to a Mailpit
(0132 T1e).

## 4. Explaining the risk: who holds the relay's login, and who can read the catcher

The owner asked *"Who would need/het credentials?"* 0132 answers that question for the machine.
For mail, the answer is below.

**The relay's login is needed by three processes of `ownpace-live`, and by nothing else.**

- Live's API gets it from live's `.env` through `managed.yml`.
- Live's tasks get it through `set-task-env.sh`, which copies it into the task environment of
  live's own Trigger.dev plane (0132 T1c), where the task platform keeps it encrypted.
- Live's identity provider gets it: since #1137 (merged 2026-09-24) `setup-zitadel.sh` writes it
  into the provider it creates, which is stored in that identity provider's database.

The OTA stack never gets it. Its `.env` keeps `SMTP_HOST=mailpit` (D5), and that is the `.env` the
nightly gate works from.

No tester and no developer needs it. A developer's own stack keeps `managed.env.example`'s default
and catches its own mail, which is the owner's *"Devs need to setup own private test/dev
environments"*.

**What a leaked login costs.** Anyone who holds it can send mail as the sending domain through the
relay, DKIM-signed, and it passes DMARC. That is a phishing mail indistinguishable from the grant
mail. To limit it:

- use a login that can only send, if the relay offers one;
- restrict it to the one From address, if the relay allows that;
- rotate it when the alpha ends. Rotation means live's `.env`, then `--only app`, then
  `set-task-env.sh`, because the login lives in all three places above. Until T2's update in
  place (item 3) is built, `--only app` does not reach a provider that already exists, and the
  identity provider's copy is changed in live's console.

**What a catcher holds.** Whoever can read a Mailpit can take over any account whose
password-reset mail it caught within the last hour, and can verify any address whose code it
caught. With nobody else added to the mesh (D3), that reader is the owner. The OTA stack's Mailpit
holds the demo's and the smoke's mail and whatever the owner tries there, never a tester's (D5).
On `ownpace-live` a catcher holds anything only if T1's interim ran, and that exposure ends once T3
is done and live's Mailpit is emptied and stopped.

## 5. Order

1. T0 now. T1 only if testers are on `ownpace-live` before the relay exists, which the owner ruled
   out on 2026-09-28 (open question 5). Both are the owner's, and neither waits on code.
2. T2 next. It does not wait on T0: the guards are text guards, and the login part merged with
   #1137 on 2026-09-24.
3. T3 once T0 and T2 are done, 0132 T1 and T1b to T1d have brought up `ownpace-live` with its own
   `.env`, task plane and identity provider, and 0135 T0 has closed public organisation
   registration at live's identity provider.
4. T4 straight after T3 and 0132 T1e, and before the first invitation (open question 1, answered
   2026-09-28).
5. T5 with 0139's legal pass, before the first invitation.
6. T6 stays parked.

0131 T5 (go/no-go) carries this plan's minimum. 0135 hardens the sign-in page that sends the
verification mail. 0140 decides which sign-in buttons the alpha offers, and so which of them
trigger a verification mail.

## Open questions

1. **May the first invitations to `ownpace-live` go out on T1 alone?** The owner's *"I will
   practically forward / help"* allows it, but 0131 T5 lists T4 as this plan's minimum.
   *Recommended:* yes, for the first few testers who know the owner and expect a code from the
   owner's address, and T4 before anyone else. 0131 T5 is then adjusted to say so. **Answered
   2026-09-28: no**, with open question 5: *"mail at the start: real mail relay day one."* Nobody
   is invited before T3, and T4 comes before the first invitation. 0131 T5 stays as it is.
2. **Which address the mail is sent from, and where replies go.** No Reply-To is set, and the
   decline mail promises that a reply reaches a person.
   - **(a)** Send as an address on `ownpace.eu` that a person reads, and add the relay to the
     domain's SPF record. No code is needed. *Recommended.*
   - **(b)** Send from a subdomain that only sends, and add a `NOTIFY_REPLY_TO` setting to both
     senders. That is a small build, with a guard in `notifier-from-env.unit.test.ts`.

   **Answered 2026-09-27: (a)**, as `support@ownpace.eu`, *"ok, support@ownpace.eu"*.
3. **Does a person read support@ownpace.eu during the alpha?** The privacy policy says *"A person
   reads that address"*. The question that D1 answers asked this too, and the
   answer did not cover it. **Answered 2026-09-27, with open question 2:** the owner has
   `support@ownpace.eu` and reads it, and it is now the address the platform sends from.
4. **Mailpit's gating (T3).** On `--with-demo` only, or also whenever `SMTP_HOST` is
   `mailpit`? *Recommended:* both, for the reason in T3. The second condition is also what starts
   live's own catcher if live is brought up before its relay, for the owner's own checks only
   (open question 5).
5. **Live's interim catcher.** If testers arrive on `ownpace-live` before the relay exists, is
   their mail caught by a Mailpit in live's own project, which T3 later empties and stops?
   *Recommended:* yes, and never by the OTA stack's Mailpit, which live cannot reach anyway (§1).
   The alternative is to invite nobody to live until T3 is done, which makes T1 unnecessary.
   **Answered 2026-09-28: the alternative**, *"mail at the start: real mail relay day one."* No
   interim catcher on live: nobody is invited to live until T3 is done, so T1 is not used.
