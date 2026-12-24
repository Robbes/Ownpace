# Workplan 0135 — The sign-in page is the front door

> **In one line:** Hardening Zitadel sign-in at `id.ownpace.eu` and the OTA instance via `setup-zitadel.sh`: public organisation registration off, `hasProjectCheck`, organisation counts, MFA and lockout, legal links, Dutch and English copy, release watch, orphan accounts.

## Status — 2026-12-24 (update this block at the end of every session)

**2026-12-24: ten wrong codes lock an account too, as ten wrong passwords do (T4b).** The owner's
yes to the half of open question 3 that was left. Upstream's `MaxOTPAttempts` is a nought, so
whoever had somebody's password could try codes from an authenticator app without end. Zitadel
counts each kind of code by itself, starts again after a correct one, and does not count a code
used a second time (`policy.proto`, and `checkTOTP` in `user_human_otp.go`). `setup-zitadel.sh`
writes both limits, `SIGN_IN_LOCKOUT_PASSWORDS` and `SIGN_IN_LOCKOUT_CODES`, when one of them
differs, and reads both back on the instance and the organisation; `managed.yml` gives a fresh
instance the same. An existing stack gets it with its next bring-up. The privacy policy names it
(§4.4, §5, §9). Whether the page says that a login name exists stays open.

**2026-11-29: the OTA instance's set `20261118T212415Z` deleted (T7).** The owner deleted it by
14:56 UTC, with the set taken before v4.20.5, `20261124T151959Z`; the set taken before v4.20.6 had
gone by 14:23 (0119's Status, 2026-11-29). It could go since `main`'s first scheduled E2E (managed)
on v4.20.4 was green, on 2026-11-20 (the entry of 2026-11-22 below). None of the OTA instance's
dumps is left; live's are in the copies its deploys take (0132). T7's row says so.

**2026-11-22: live's dump on v4.20.3 deleted with the copy before alpha.12, and one on v4.20.4 in
the copy before alpha.14 (T7).** Live's deploy of `v0.2.0-alpha.14` (0132's Status, 2026-11-22)
moved no identity-provider pin: live stays on v4.20.4. Before it, on the owner's word, the copy
before alpha.12 was deleted by hand, and with it the dump `dump-idp.sh` had taken there on v4.20.3
(the entry of 2026-11-20, evening). The deploy's take then ran `dump-idp.sh` into the copy before
alpha.14, taken at 09:16:21 UTC, while v4.20.4 ran: 701 entries read back, the dump 410,119 bytes
and its roles file 1,771 bytes. After it, with the hold on, the sign-in service ran
`ghcr.io/zitadel/zitadel:v4.20.4`, at GHCR's `2133708c0093…`; it was ready, still accepting the
provisioning token, with 1 organisation, exit 0, and the owner signed in. The dump stays in that
copy until a pass proves alpha.14, which none can while the only organisation on live is closed
(0139's Status, 2026-11-22), so until the copy expires on 2026-11-28 at 08:16:21 UTC. T7's row says
so.

**2026-11-20, evening: live runs v4.20.4, and its dump on v4.20.3 is in the copy before alpha.12
(T7).** Live's deploy of `v0.2.0-alpha.12` (0132's Status, 2026-11-20) moved the identity-provider
pin from v4.20.3 to v4.20.4, in one step. Before it, on the owner's word, *"A: fix with the
deploy"*, the copy before alpha.11 was deleted by hand, and with it the dump `dump-idp.sh` had taken
there on v4.20.3 (the entries of 2026-11-18). The deploy's take then ran `dump-idp.sh` into the copy
before alpha.12, taken at 17:20:23 UTC, while v4.20.3 still ran: 701 entries read back, the dump
409,236 bytes and its roles file 1,771 bytes. After it, with the hold on, the sign-in service ran
`ghcr.io/zitadel/zitadel:v4.20.4`, at GHCR's `2133708c0093…`; it was ready, still accepting the
provisioning token, with 1 organisation, exit 0. The dump stays in that copy until a pass proves
alpha.12, or until the copy expires on 2026-11-26 at 16:20:23 UTC. On the OTA stack, `main`'s first
scheduled E2E (managed) on v4.20.4, run 44731893238, was green on its second attempt (12:13:48 to
12:20:45 UTC), so the set `20261118T212415Z` may go; its deletion is the owner's, not yet recorded.
T7's row says so.

**2026-11-20: v4.20.4 merged (T7).** #1938 merged at 09:25 UTC (`068182c6`), after E2E (managed)
run 44670840102 on its head (03:54 to 04:02 UTC), which applied it to the OTA instance and passed
its smoke, and after the owner's hand check there, with no E2E (managed) in between: one sign-in in
a browser through login v1, and one forgot-password mail read in the mail catcher with its link
opened to the new-password page. Their answer, at 09:22 UTC: *"Ota: password reset worked, pages
are there and mail is there."* Still owed: the set `20261118T212415Z` is deleted once `main`'s
first scheduled E2E (managed) on v4.20.4 is green. Live takes v4.20.4 from alpha.12's tag.

**2026-11-19: v4.20.4 is taken inside its three-day floor, on the owner's word (T7).** The owner,
on 2026-11-19: *"I waive waiting time / nights if needed."* So the branch of 2026-11-18 (the next
entry) no longer waits for 2026-11-20 at 13:38 UTC. The rest of what it owes stays, in the same
order: E2E (managed) on its head with `main` merged in; the owner's hand check on the OTA stack
after that run, one sign-in in a browser through login v1 and one forgot-password mail read in
the mail catcher with its link opened; then the merge. The image scan on its head reads v4.20.4
as v4.20.3: no critical, and two highs with a fix, x/net's CVE-2026-78661 and the Go standard
library's CVE-2026-97054 (Security Scan runs 44636169423 and 44637576014; 0119's Status). The
dump of the OTA instance on v4.20.3, the set `20261118T212415Z`, was taken before any of it, and
it is deleted once `main`'s first scheduled E2E (managed) on v4.20.4 is green. No exception to
the floor is claimed: none of the six commits reads as a security fix in what runs here.

**2026-11-18, in the evening: the pin to v4.20.4, six commits, none read as a security fix in what
runs here; built on a branch on the owner's yes, after their dump of the OTA instance, for after
its three-day floor, not merged yet (T7).**
On branch `claude/ownpace-public-readiness-y7orc6-zitadel-4-20-4`, from `main` at `f928f021`
(#1933). The pin watch's issue #1934, opened on 2026-11-18 at 15:12:01, names v4.20.4. Read from
upstream's public git (`git ls-remote`, a blobless fetch of the three tags v4.20.3 to v4.20.5) and
GHCR's manifests, without a login; nothing read was run. Times are UTC.
- **What v4.20.4 is.** `refs/tags/v4.20.4` is `384bb9ec…`, six commits after v4.20.3
  (`a8b256c9`), 62 files: 26 of them login v2's (`apps/login`), one in upstream's docs, and 35
  under `internal/`, 19 of those tests. The tag is lightweight, so it carries no date of its own:
  2026-11-17 at 13:38:30 (14:38:30 +01:00) is the committer date of its tip commit, and the six
  were committed within four seconds of it, each a cherry-pick that names its pull request
  (#13044, #13086, #13009, #13100, #13105, #13074). GHCR's index is `2133708c…` (linux/amd64
  `847fc5b9…`, linux/arm64 `72dc5284…`); v4.20.3's is `1b30fea7…` as before. Upstream's release
  notes and advisories were refused to this session, so no advisory is read; no commit message
  names one, and none of the six reads as a fix for a hole in what this stack runs.
- **The sign-in providers send PKCE (9c1c1413, #13086).** `google.New`, `github.New`,
  `gitlab.NewCustomIssuer` and `azuread.New` (`internal/idp/providers/`) now add an S256 code
  challenge to every authorization request, on top of the client secret, and the Azure AD session
  now hands the stored verifier to the token request, in login v1 (`external_provider_handler.go`,
  from `SelectedIDPConfigArgs`) and in the intent API (`internal/api/idp/idp.go`). Upstream's
  message names what it closes, sign-ins *"without protection against authorization code
  injection"*, and says *"No configuration change is required, neither in ZITADEL nor on the IdP
  side."* GitHub Enterprise Server, Apple and the generic OAuth and OIDC providers are unchanged. A
  sign-in started before the upgrade has no stored verifier and completes as before; after a
  rollback, an Azure AD sign-in started on the new version and finished on the old one fails
  once. Read against this stack:
  - `setup-zitadel.sh` adds Google (`/admin/v1/idps/google`), Microsoft
    (`/admin/v1/idps/azure`), GitHub (`/admin/v1/idps/github`, github.com's, not Enterprise
    Server's) and Apple when a provider's client pair is set in `.env`;
  - live sets none (0140 T10: email and password only, refused by `stand-up-live.sh`,
    `deploy-live.sh` and `setup-zitadel.sh` itself), so live meets none of this;
  - on the OTA stack, E2E (managed) writes a placeholder Google pair where none is set, so a
    Google provider is there, and nobody in the gate signs in with it; whether that stack's
    `.env` holds a real client is not in the repository (0140 §1).

  So wherever such a provider is configured, its sign-in sends the challenge. Nothing here
  completes one: read from the diff, not run.
- **Password checks read less of the account's history (e1386736, #13044; 59fecbb8, #13105).**
  `checkPassword` and `passwordWriteModel` (`internal/command/user_human_password*.go`) now look
  up the account's last event that resets its failed count (`lastPasswordCheckResetSequence`: a
  successful check, a password change or an unlock, among others) and load only the password
  checks after it, where they loaded every check the account ever made. `UserV2WriteModel` does
  the same for a user v2 update with the current password, and the query side's
  `HumanPasswordReadModel` loads no checks at all. Here they run in login v1's password check
  (`HumanCheckPassword`), in the session API's (`CheckPassword`, which the smoke's `sign_in_as`
  takes), and in a password change or reset, the forgot-password mail's among them
  (`PasswordCodeSent`, `SetPasswordWithVerifyCode`). Upstream's message: *"The failed count,
  lockout and tarpit behaviour don't change."* That count is the one T4 (b)'s lockout at 10 wrong
  passwords reads. The event store gains a sequence filter on one sub-query and orders the
  sub-queries of one aggregate by sequence: how it queries, not what it stores.
- **Login v1's GitHub Enterprise Server provider (e627c7cd, #13100).** `githubEnterpriseProvider`
  (`internal/api/ui/login/external_provider_handler.go`) reads the client id, secret and scopes
  from the Enterprise Server template, where it read the github.com one and dereferenced nil.
  `setup-zitadel.sh` adds github.com's provider, not Enterprise Server's, so nothing here takes
  that path.
- **Not in what runs here.** Login v2 (`apps/login`), which this stack does not deploy
  (`managed.yml` sets `ZITADEL_DEFAULTINSTANCE_FEATURES_LOGINV2_REQUIRED: "false"`, and
  `setup-zitadel.sh` holds it): a resend countdown on its SMS code page, which also stops a code
  being sent twice, with its text in `internal/query/v2-default.json` (8f22f0fc, #13009), and its
  browser targets put back to those before Next.js 16, for Safari and iOS older than 16.4
  (384bb9ec, #13074); and the tests the six carry.
- **`go.mod` and `go.sum`: unchanged.** Both are v4.20.3's byte for byte: `golang.org/x/net`
  stays v0.61.0, go-jose v4.1.7, go-chi v5.5.0, and the toolchain go1.26.10. The scan of `main`
  after alpha.11's tag (Security Scan run 44260105914, 0119's Status) read one high with a fix in
  v4.20.3, x/net's (CVE-2026-78661, fixed in 0.62.0); v4.20.4 is expected to read the same, and
  its scan on the branch is owed.
- **No setup step is expected**: `cmd/` (so `cmd/setup`, and `cmd/defaults.yaml`, the same file
  byte for byte), `internal/migration`, `internal/repository`, `internal/query/projection`,
  `internal/notification`, `internal/static`, `internal/api/grpc/admin`, `proto/` and `console/`
  are unchanged. Under `internal/query` only the password's read model and login v2's texts
  move. So the schema is expected to stay where v4.20.3 left it, at v4.19.4's step 80, and
  `LoginV2.Required`, `ServicePing`, `Telemetry`, the lockout and privacy defaults, the admin
  SMTP handler's two test verbs and `zitadel ready` hold. All of it is read from the diff, not
  run.
- **What the gate proves, and what it does not.** E2E (managed) on the branch pulls the image,
  brings the OTA instance up on it, and runs `setup-zitadel.sh` and the smoke, whose sign-ins
  check a password through the session API: that covers the bounded check there. It completes no
  sign-in through login v1, asks for no password-reset mail, and signs in through no external
  provider. So the hand check is a condition of the merge, as it was for #1897: after the green
  run the owner signs in once in a browser on the OTA stack, through login v1, and asks for one
  forgot-password mail, reads it in the OTA stack's mail catcher and opens its link to the
  new-password page. An external provider's sign-in is checked by neither; live offers none.
- **The floor, and T7's seven days.** CONTRIBUTING.md holds a release three days: *"Take a
  younger release only when you need it now — a security fix, typically"*. Counted from the tip
  commit, the floor ends on 2026-11-20 at 13:38 at the earliest, and no exception is claimed: no
  advisory could be read, and the PKCE default is a hardening upstream names no advisory for, of
  sign-ins live does not offer. T7's seven days bind a security release, so none are counted. An
  image is no npm package, so `minimumReleaseAgeExclude` takes no entry either way.
- **v4.20.5, left.** Upstream tagged it at 19:17:42 (`59827a8e`, the head of `v4.x`), after #1934
  was opened; the owner forwarded upstream's release mail. It is one commit after v4.20.4, in
  `apps/login` alone: `git diff --name-only v4.20.4 v4.20.5 -- . ':(exclude)apps/login'` prints
  nothing. Its message says login v2 *"allowed a session that had only passed the first factor
  (password or IdP) to add a new authenticator, even when the user already had a second factor
  configured"*, and it now requires that factor first. Login v2 does not run here, so v4.20.5's
  image would change nothing this stack serves. The pin watch keeps #1934 open while v4.20.5 is
  newer than the pin.
- **The owner's yes and dump.** On 2026-11-18 the owner was advised to take v4.20.4 after its
  floor, with their dump of the OTA instance's `zitadel` database first, and to leave v4.20.5. At
  20:53 they answered *"1 yes"*, the first point being v4.20.4. They dumped the OTA instance's
  `zitadel` database first, on v4.20.3, with `./deploy/compose/dump-idp.sh` in the OTA stack's
  checkout, at 21:24:15: the set `20261118T212415Z`, 701 entries read back.
- **Live.** Live runs `v0.2.0-alpha.11`, on v4.20.3, and takes v4.20.4 from the first release tag
  that carries it. That deploy is one-way by `deploy-live.sh`'s rule (*"Any move of that image
  line is called one-way, whichever release it names"*), and the copy it takes before the update
  holds the provider's dump (`copy-before-update.sh` runs `dump-idp.sh`). The way back on live is
  forward, or the copy.
- **Owed before a merge, in this order,** after the owner's yes and dump above:
  1. CI on the pull request;
  2. after the floor, the image scan on the branch, and E2E (managed) on the branch's head, which
     applies v4.20.4 to the OTA instance;
  3. the owner's hand check on the OTA stack after that run, above;
  4. the merge.

  After it, the set `20261118T212415Z` is deleted once `main`'s first scheduled E2E (managed) on
  v4.20.4 is green, and live takes v4.20.4 from the first release tag that carries it.

**2026-11-18: live's dump on v4.20.1 deleted with the copy before alpha.8, and one on v4.20.3 in
the copy before alpha.11 (T7).** Live's deploy of `v0.2.0-alpha.11` (0132's Status, 2026-11-18)
moved no identity-provider pin: live stays on v4.20.3. Before it, under the owner's waiver, *"I
waive the proving, I want to deploy now"*, the copy before alpha.8 was deleted by hand, and with
it the dump `dump-idp.sh` had taken there on v4.20.1 (the entries of 2026-11-14). The deploy's
take then ran `dump-idp.sh` into the copy before alpha.11, taken at 09:49:21 UTC, while v4.20.3
ran: 701 entries read back, the dump 407,640 bytes and its roles file 1,771 bytes. After it, with
the hold on, the provider was ready, still accepting the provisioning token, with 1 organisation,
exit 0, and the owner signed in. The dump stays in that copy until a pass proves alpha.11, or
until the copy expires on 2026-11-24 at 08:49:21 UTC. T7's row says so.

**2026-11-14, latest: the OTA stack's three dump sets deleted (T7).** At about 18:50 UTC the owner
deleted the three sets `dump-idp.sh` had left in the OTA stack's dump directory, nine files (the
dump, the roles file and the note of each), by a block that deleted only if it found exactly those
nine; it printed nine `removed` lines and `deleted: 9 files`. Each set was past its condition,
`main`'s first scheduled E2E (managed) on the pin it was taken before being green:
`20261025T060618Z`, taken on v4.19.5 before v4.20.0 (#1680), whose first scheduled run on `main`,
run 40177302671 (#279), was green on 2026-10-25; `20261113T061939Z`, taken on v4.20.1 before
v4.20.2 (#1877), run 43416255755 green on 2026-11-13; and `20261114T040734Z`, taken on v4.20.2
before v4.20.3 (#1897), run 43586708026 green on 2026-11-14. The directory holds no dump of the
provider now. Live's own dump, taken on v4.20.1 by the deploy, is in the copy before alpha.8, whose
rules delete it. The deletion the entries below leave to the owner is done; T7's row says so.

**2026-11-14, later still: v4.20.3 runs on live, from alpha.8's deploy (T7).** The owner deployed
`v0.2.0-alpha.8` to live the same day, one run of alpha.7's `deploy-live.sh`, which took at
15:05:12 UTC, one-way since the provider's pin moves (0132's Status, 2026-11-14). So live went from
v4.20.1 to v4.20.3 in one step, about 39 hours before T7's seven days for v4.20.2's fix end, on
2026-11-16 at 06:23. The dump before the move is live's own, in the copy the deploy took at
15:01:07: `dump-idp.sh`'s dump of the sign-in service's database, taken while it ran
`ghcr.io/zitadel/zitadel:v4.20.1` (403,680 bytes, 701 entries read back), with its roles file and
its note. After it, with the hold on: the provider on `ghcr.io/zitadel/zitadel:v4.20.3`, pulled by
GHCR's index `1b30fea7ed88…`, ready on loopback, still accepting the provisioning token, with 1
organisation, its service ping and telemetry off; and the owner signed in once through the stack's
login on v4.20.3. The way back on live is forward, or that copy until its day 6, with v4.20.1: no
setup step lies between them (read from the diffs, not run). Still the owner's to report: the
deletion of the OTA stack's dump set `20261114T040734Z`, the command sent at 10:52 (the entry
below). T7's row says so. *(Deleted at about 18:50: the entry above.)*

**2026-11-14, later: alpha.8 is tagged with v4.20.3, and `main`'s first scheduled E2E (managed) on
it is green (T7).** `main`'s first scheduled E2E (managed) on v4.20.3, run 43586708026 on
`20a1c0e1`, the tag's commit, from 10:44 to 10:51 UTC, was green: version 20261114.5 with 17
detected tasks, *verify: done apply: applied*, SMOKE PASS, the identity provider on
`ghcr.io/zitadel/zitadel:v4.20.3`. So the dump set `20261114T040734Z` (the dump, the roles file and
the note) goes from the OTA stack's dump directory, as the entry below says: the owner was sent the
command at 10:52 UTC, and the deletion is theirs to report. *(Deleted at about 18:50 UTC: the
entry of 2026-11-14, latest.)* `v0.2.0-alpha.8` was tagged at 10:02
UTC (0146). Live takes v4.20.3 from it, in one step from v4.20.1, by 2026-11-16 at 06:23 UTC, the
seven days for v4.20.2's fix, which v4.20.3 carries. Live's copy before that update holds live's
own dump, taken on v4.20.1 by `copy-before-update.sh`, which runs `dump-idp.sh` into it. alpha.7's
deploy script calls the deploy one-way, since the provider's pin moves; neither v4.20.2 nor v4.20.3
has a setup step, so the provider's way back is v4.20.1 (read from the diffs, not run).

**2026-11-13: the pin to v4.20.3, eight fixes that read as security fixes, two of them on paths
people here take; built on a branch, taken into alpha.8 by the owner on 2026-11-14 after their dump
of the OTA instance, merged as #1897 (`0b870941`) (T7).** On branch
`claude/ownpace-public-readiness-y7orc6-zitadel-4-20-3`, from `main` at `331222af` (#1886). The pin
watch's issue #1887, opened on 2026-11-13 at 19:29:35, names v4.20.3. Read from upstream's public
git (`git ls-remote`, a blobless fetch of the two tags) and GHCR's manifests, without a login;
nothing read was run. Times are UTC.
- **What v4.20.3 is.** `refs/tags/v4.20.3` is `a8b256c9…`, the head of upstream's `v4.x` branch,
  twelve commits after v4.20.2 (`dce17d59`), 271 files, 219 of them login v2's (`apps/login`). The
  tag is lightweight, so it carries no date of its own: 2026-11-13 at 11:55:38 (12:55:38 +01:00) is
  the committer date of its tip commit. GHCR's index is `1b30fea7…` (linux/amd64 `1c158c5c…`,
  linux/arm64 `4b9a79f6…`); v4.20.2's is `d7ffdecf…` as before. Nine of the twelve were committed
  within five seconds, 09:58:18 to 09:58:22, each cherry-picked from upstream's main; eight of those
  name no pull request, and read as security fixes by their messages and diffs. Upstream's release
  notes and advisories were refused to this session, and pkg.go.dev's vulnerability list, read at
  21:33, has no entry for Zitadel after 2026-10-01. So no severity and no CVE or GHSA id of
  Zitadel's is named here.
- **On a path people take: login v1's authorization code (b977f693).** `SaveAuthCode`
  (`internal/auth/repository/eventsourcing/eventstore/auth_request.go`) now runs the login's
  next steps on the request it loaded, refuses with `Errors.AuthRequest.NotAuthenticated` unless
  the request is done, and stores the request's user beside the code (`CodeUserID`, a new field
  of the request, which `auth.auth_requests` holds as JSON: no column). `codeExchangeV1`
  (`internal/api/oidc/token_code.go`) answers `invalid_grant` unless the request is done and the
  code's user is still the request's user. Upstream's message: *"Codes issued before the upgrade
  have no binding and are rejected once, so the user has to sign in again."* The cache's change
  (copies of cached requests) runs nothing here: `AmountOfCachedAuthRequests` is 0 by default,
  and `managed.yml` does not set it. This is the path the web app's sign-in takes, an
  authorization code with PKCE through login v1 (`apps/web/src/services/oidc.ts`). The smoke
  does not take it: it loads login v1's page through the humans' client and completes no
  sign-in there.
- **On a path every request takes: the public host header (8ce0ac59).** `WithOrigin`
  (`internal/api/http/middleware/origin_interceptor.go`) now answers 400 when a public host header
  carries a value that is not a plain host with an optional port (`ValidateHost`, new in
  `internal/api/http/host.go`) or carries more than one value. `PublicHostHeaders` in
  `cmd/defaults.yaml` names one, `x-zitadel-public-host`. Since v4.19.5 an invalid value was kept
  for the trusted-domain check to refuse (6493aa9, the entry of 2026-10-21). An invalid instance
  host header is still ignored and falls back to the request's Host, and `X-Forwarded-For` is no
  longer read as a host. `internal/notification/handlers/origin.go` validates the origin stored on
  an event the same way before a mail's link is built from it, and falls back to the instance's
  primary domain. Read against this stack:
  - nothing in the repository sends `x-zitadel-public-host`, or sets `ZITADEL_PUBLICHOSTHEADERS`
    or `ZITADEL_INSTANCEHOSTHEADERS` (`git grep`: the one hit is `managed.yml`'s own comment);
  - `setup-zitadel.sh` and the smoke present the public name as Host (`curl --resolve`), and the
    API asks the issuer by its name;
  - the repository's own reverse proxies front other services: `trigger-tls.Caddyfile`
    Trigger.dev's API, and the web container's nginx the app's API;
  - what the proxy in front of the OTA stack and of live adds is not in the repository, and was
    not read.

  So no request here is expected to be answered 400, and a password-reset link is expected to
  start with the origin it had: inferred from the diff, not run. Whether the hole this closes
  was open here is not established: upstream's comment says a public host is checked against
  the instance's trusted domains, the repository configures none, and what the two instances
  hold was not read.
- **In the session API, which only the smoke calls here (b95ebee0, de240980).** A session's
  password check (`CheckPassword`, `internal/command/session.go`; CreateSession and SetSession,
  v2 and v2beta) now loads the login policy of the user's organisation and refuses with
  `Errors.Org.LoginPolicy.UsernamePasswordNotAllowed` when it does not allow username and
  password, as login v1's own check did. The smoke's `sign_in_as` posts `/v2/sessions` with a
  user and a password check, four people a run. `setup-zitadel.sh` writes
  `allowUsernamePassword: true` on the instance policy, deletes an organisation's own policy
  and reads back that people resolve the instance's (`policy_is_right`); the smoke fails when
  the organisation carries its own. `LinkSessionToAuthRequest` and `FailAuthRequest`
  (`internal/command/auth_request.go`), and their SAML twins, now always check `session.link`;
  before, the user an authorization request named as its login client was let through without
  it. The smoke names no login client, so it met that check before: it grants its provisioning
  user `IAM_LOGIN_CLIENT`, the one role in `cmd/defaults.yaml` that carries `session.link`, and
  takes it off again. Both are read, not run: E2E (managed) on the branch is the check.
- **Not in what runs here.** Login v2 (`apps/login`), which this stack does not deploy
  (`managed.yml` sets `ZITADEL_DEFAULTINSTANCE_FEATURES_LOGINV2_REQUIRED: "false"`, and
  `setup-zitadel.sh` holds it): the other four of the eight, which are the OTP setup page
  asking before it adds a factor (f96bbb34, with its texts in `internal/query/v2-default.json`),
  the IdP error pages' back link (77a320ec), server actions restricted and session data read on
  the server (d3175e66), and an external IdP's sign-in bound to the browser that started it
  (4fc0ea68); a retry of gRPC calls that fail to connect (ade3702b, #13063); and go-chi in its
  acceptance tests' IdP (0a039bdb). The tag's own commit keeps passwords allowed in two
  integration tests (a8b256c9).
- **`go.mod`: go-chi alone (d6e4056f).** `github.com/go-chi/chi/v5` moves from v5.2.5 to v5.5.0;
  its message closes a Dependabot alert of upstream's. The server imports chi's router
  (`internal/api/oidc/op.go`, `internal/api/http/middleware/metrics_interceptor.go`), and no Go
  file under `internal/`, `cmd/`, `pkg/` or `backend/` imports chi's `middleware` package, where
  the advisory 0a039bdb's message names is (GHSA-j6qf-3m9c-vwj3, `ClientIPFrom*`).
  `golang.org/x/net` stays v0.61.0 and the toolchain go1.26.10. The image scan of `main` of the
  day (Security Scan run 43492635512, Trivy, linux/arm64) read v4.20.2 at 0 critical and 1 high,
  with a fix: x/net v0.61.0 → 0.62.0 (CVE-2026-78661). v4.20.3 is expected to read the same; its
  scan on the branch is owed.
- **No setup step is expected**: `cmd/` (so `cmd/setup` and `cmd/defaults.yaml`, the same file
  byte for byte), `internal/setup`, `internal/repository`, `internal/eventstore`,
  `internal/api/ui` (login v1's pages and the console's server), `internal/api/grpc/admin`,
  `proto/` and `console/` are unchanged. The one file under `internal/query` is login v2's
  texts, and `internal/static/i18n` gains one error text in each of its 22 languages,
  `Errors.AuthRequest.NotAuthenticated`. So the schema is expected to stay at v4.19.4's step 80,
  and `LoginV2.Required`, `ServicePing`, `Telemetry`, the lockout and privacy defaults, the admin
  SMTP handler's two test verbs and `zitadel ready` hold. All of it is read from the diff, not
  run.
- **What the gate proves, and what it does not.** E2E (managed) on the branch pulls the image,
  brings the OTA instance up on it, and runs `setup-zitadel.sh` and the smoke. Every request of
  theirs passes the origin interceptor, and the smoke's four sign-ins go through the session
  API: that covers b95ebee0, de240980 and a 400 on any header these scripts send. It completes
  no sign-in through login v1 and asks for no password-reset mail. Its sign-ins go through a
  client pinned to login v2, and `smoke-managed.sh` says what that has cost: *"On 2026-08-31
  nobody could sign in to the OTA instance for six days"*, and *"THIS GATE WAS GREEN
  THROUGHOUT."* So the two fixes people meet are checked by hand, as a condition of the merge:
  after the green run the owner signs in once in a browser on the OTA stack (login v1), asks for
  one forgot-password mail, reads it in the OTA stack's mail catcher and opens its link.
- **The floor, and T7's seven days.** CONTRIBUTING.md holds a release three days: *"Take a
  younger release only when you need it now — a security fix, typically"*. Counted from the tip
  commit, the floor ends on 2026-11-16 at 11:55 at the earliest; when GHCR took the image is
  unread, its config being refused here. The exception that applies is the security fix:
  b977f693 is in login v1, which this stack serves. An image is no npm package, so
  `minimumReleaseAgeExclude` takes no entry. Beside it stands the owner's waiver of alpha.8's
  floors, written on 2026-11-13 at 19:26, before #1887 was opened and not about this release:
  *"Waive all waiting time."* T7's seven days apply to a security fix in something this stack
  uses: counted the same way, live runs v4.20.3 by 2026-11-20 at 11:55, at the earliest reading.
- **alpha.8 takes it, in the owner's word.** Asked on 2026-11-14 at 04:04 whether alpha.8 takes
  it (A) or alpha.8 ships v4.20.2 as merged and alpha.9 takes it (B), the owner answered *"A"*.
  They dumped the OTA instance's `zitadel` database first, on v4.20.2, with
  `./deploy/compose/dump-idp.sh` in the OTA stack's checkout, at 04:07: the set
  `20261114T040734Z` (the dump, the roles and the note on the way back), 701 entries read back.
- **Live.** Live runs `v0.2.0-alpha.7`, on v4.20.1. alpha.8 already moves the provider's pin
  (#1877), so its deploy is already one-way by `deploy-live.sh`'s rule (*"Any move of that image
  line is called one-way, whichever release it names"*), and the copy it takes before the update
  already holds the provider's dump (`copy-before-update.sh` runs `dump-idp.sh`). With this
  change in the same release, live goes from v4.20.1 to v4.20.3 in one step, which the OTA
  instance never takes: it goes from v4.20.2. The way back on live is forward, a fix and a new
  tag, or the copy. A person in the middle of signing in at the deploy signs in again, once.
- **Owed before a merge, in this order,** after the owner's decision and dump above:
  1. CI on the pull request, and the image scan on the branch (as run 43209163374 was for
     v4.20.2);
  2. E2E (managed) on the branch's head, which applies v4.20.3 to the OTA instance;
  3. the owner's hand check on the OTA stack, above;
  4. the merge.

  *(Recorded after the merge, 2026-11-14, read from GitHub and relayed:)* `main` at `1a426a19` was
  merged in as `b5b2039f`. The image scan dispatched there, run 43558643544, read
  `ghcr.io/zitadel/zitadel:v4.20.3` at 0 critical, 1 high and 1 with a fix, the x/net high
  v4.20.2 had. CI run 43558594786 (04:50 to 05:02) was green, and E2E (managed) run 43559644844
  (05:03 to 05:11) was green: the bring-up pulled v4.20.3 and recreated the identity provider on
  it, `setup-zitadel.sh` found it ready with one organisation, *Version 20261114.3 deployed with
  17 detected tasks*, SMOKE PASS. The owner's hand check on the OTA stack, asked at 05:12, one
  sign-in through login v1 and one forgot-password mail read in the mail catcher and its link
  opened, was answered *"OK"*, relayed at 07:29. It merged as #1897 at 07:31:10 (`0b870941`).

  After it, the dump is deleted once `main`'s first scheduled E2E (managed) on v4.20.3 is green,
  and live takes v4.20.3 from the first release tag that carries it.

**2026-11-12: the pin to v4.20.2, a security fix, built on a branch, not merged (T7).** On branch
`claude/ownpace-public-readiness-y7orc6-zitadel-4-20-2`, from `main` at `778fd847` (#1874), with
`main` at `2b101fc7` (#1879) merged in since. The pin watch's issue #1867 names v4.20.2, tagged on upstream's v4.x branch on 2026-11-09 at 06:23
UTC; GHCR's index is `d7ffdecf…` (linux/amd64 `b95794a4…`, linux/arm64 `197794a0…`). Read commit
by commit (`git log v4.20.1..v4.20.2`, six commits, 20 files):
- **A security fix in what runs here: go-jose 4.1.4 → 4.1.7 (80d2281a, #13025).** `go.mod` moves
  `github.com/go-jose/go-jose/v4`, the library Zitadel parses JWKs and JWTs with, past
  CVE-2026-116587, which the week's image scans have read in Zitadel's binary since 2026-11-02
  (0119's Status of that day: *may be reachable, as a denial of service*). The scan of 2026-11-09
  read two fixable highs in v4.20.1's Go modules, this one and `golang.org/x/net`'s
  CVE-2026-78661. The branch's image scan, Security Scan run 43209163374 at 11:26, read v4.20.2
  at one: x/net v0.61.0 → 0.62.0 is left, CVE-2026-116587 is gone. So T7's seven days apply,
  from the tag: live takes it by 2026-11-16, from the first release tag that carries it.
- **A server fix this stack meets: the password-change mail (03170a6a, #13057).**
  `reducePasswordChanged` read the organisation's notification policy and, when there was none,
  went on with a nil policy and panicked, which wedged the notification projection for that
  instance. A missing policy now means no password-change mail. The stack sends that mail (T6
  (c)).
- **Not in what runs here.** The Redis cache connector's index keys expire and are invalidated
  past missing keys (d23ae5c7): no `ZITADEL_CACHES` is set, so Zitadel caches in memory. Login v2
  (`apps/login`): a rejected session cookie token treated as no session (dce17d59, the tag's own
  commit) and node-forge 1.4.2 (ea1f0755); this stack serves login v1. A retry in the docs'
  proto-plugin download (16add2c8).
- **No setup step**: `cmd/` (so `cmd/setup` and `cmd/defaults.yaml`), `internal/setup`,
  `internal/command`, `internal/query`, `internal/repository`, `internal/eventstore`,
  `internal/api` (login v1, the console's server, OIDC and the admin API) and `console/` are
  unchanged, still `toolchain go1.26.10`. The schema stays at v4.19.4's step 80, and going back
  to v4.20.1 meets the same schema (read from the diff, not tested). `LoginV2.Required`,
  `ServicePing`, `Telemetry`, the lockout and privacy defaults and `zitadel ready` hold.
- **Owed before a merge**: the owner's dump of the OTA instance's `zitadel` database with
  `./deploy/compose/dump-idp.sh`, on v4.20.1; then E2E (managed) on the branch, whose smoke signs
  four people in. For live, a tag, and the copy before its update holding live's dump.
- **Proved on the branch, and merged** *(recorded after the merge)*. The owner's dump, on
  2026-11-13 with the OTA instance on v4.20.1: `./deploy/compose/dump-idp.sh` dumped its `zitadel`
  database as the set `20261113T061939Z` and read 701 entries back. E2E (managed) run 43378243641
  on the head `44412986`, 06:22:28 to 06:30:01 UTC, brought the OTA instance up on v4.20.2, which
  reported ready on its own readiness signal, and found it set up as before: the built-in login
  page, Dutch and English, the privacy and terms links, a second factor offered, not forced; its
  smoke passed (*verify: done apply: applied*). #1877 merged at 06:32:38 UTC (`c1db4c6a`). The
  dump set is deleted once `main`'s first scheduled E2E (managed) on v4.20.2 is green. Live takes
  v4.20.2 from alpha.8's tag, by 2026-11-16.

**2026-11-08, later, recorded: the outside probe asks live's form that founds an organisation,
and it answers 404 (T1).** Docs only, on the branch
`claude/ownpace-public-readiness-y7orc6-a7-records-2`. The owner dispatched *Exposure probe* on
`main` at `200185fd`: run 42448301600, from 04:48:51 to 04:49:20 UTC, its first run since #1753
merged. It passed, with this line among the rest:
`pass  https://id.ownpace.eu/ui/login/register/org answers 404: the form that founds an
organisation is not served (workplan 0135 T1)`. In the same run the discovery document named
`https://id.ownpace.eu` as issuer, so the page asked was live's. Live runs alpha.6, on Zitadel
v4.20.1 since its deploy of 2026-11-08: the restriction holds there after that upgrade. The probe
is dispatched by hand, when the owner is there to act on what it finds; the smoke asks the OTA
instance's page every night. 0132's Status (2026-11-08, later still) has the whole run.

**2026-11-08, records: open question 7 answered: self-registration stays on.** Docs only, on the
branch `claude/ownpace-public-readiness-y7orc6-a7-records`, merged as #1843 (`d227b15f`). The owner,
at about 01:50 UTC: *"Build the recommended for alpha 7."* The recommendation was to keep it on: it
is how a granted person gets an account without the product creating one; they prove their address
by mail, and T8 removes accounts nobody let in. Nothing is built or changed for it (§4, step 5).

**2026-11-08: open question 4 answered: the console cannot be refused off the mesh at today's front,
so nothing is built (alpha.7's item 5)**, on branch
`claude/ownpace-public-readiness-y7orc6-a7-headers`, merged as #1845 (`0536708e`); records only. The
owner took the recommendation with alpha.7's list: *"Build the recommended for alpha 7."* Both
sign-in names reach the machine through NetBird's hosted proxy, and it cannot tell a peer of the
mesh from a stranger: it knows a peer only over WireGuard, at a proxy of the account's own with the
`Private` capability, which NetBird Cloud's shared clusters do not offer. Behind it, every request
reaches the machine from NetBird's address. What it can do, refuse a path to everybody, would hide
the console's screens and leave the APIs it calls, which the machine's own scripts call at the
public name too; that is a fake guard, so it is not built. T4, the second factors and the lockout,
carries the risk alone. Open question 4 has the reading, the console's calls, and what would make it
possible: a NetBird proxy of the owner's own with the `Private` capability, and a second, mesh-only
name for each sign-in service.

**2026-11-08: live's identity provider runs v4.20.1 (T7).** Live's deploy of `v0.2.0-alpha.6`
(0132's Status, 2026-11-08) moved it from v4.20.0, one-way in alpha.4's script's words. Before the
checkout, the copy's take ran `dump-idp.sh` into the copy before alpha.6 while v4.20.0 ran: its note
names `ghcr.io/zitadel/zitadel:v4.20.0`, and the dump read back 701 entries, as the OTA instance's
did on 2026-11-07. After it, `zitadel` runs `ghcr.io/zitadel/zitadel:v4.20.1` (index `4817dbd8…`),
its two switches that phone home off, and the owner read the organisations count (`setup-zitadel.sh
--count-organisations`, the daily duty's check) and one sign-in of their own, through Zitadel's own
login, as OK. The way back stays a deploy of alpha.4, since v4.20.1 moved no setup step; the dump
stays in the copy until the update is proven or the copy's day 6 ends.

**2026-11-07, later: the OTA instance's dump is deleted, and alpha.6 is tagged (T7).**
`main`'s first scheduled E2E (managed) on v4.20.1, run 42364300447 on `59b91458`, the tag's
commit, from 10:31 to 10:38 UTC, was green: version 20261107.6 with 17 tasks, SMOKE PASS. The
owner then deleted the dump set `20261107T025529Z` (the dump, the roles file and the note) from
the OTA stack's dump directory, as the entry below says. `v0.2.0-alpha.6` was tagged at 11:19
UTC (0146), and live takes v4.20.1 from it as soon as possible, on the owner's word *"I waive
the waits"*. Live's copy before that update holds live's own dump, taken by the copy's take on
v4.20.0 (`copy-before-update.sh` runs `dump-idp.sh` into it). alpha.4's deploy script calls the
deploy one-way, since the provider's pin moves; v4.20.1 has no setup step, so the way back is
still a deploy of alpha.4.

**2026-11-07: the owner's yes for alpha.6, the OTA instance's dump, and E2E (managed) green on
the branch (T7).** The owner, on
2026-11-06: *"Zitadel v4.20.1 in the next alpha"*, and on 2026-11-07, after alpha.5 was tagged
without it: *"Also Zitadel v4.20.1 in alpha.6 (#1829)"*. The owner then dumped the OTA
instance's `zitadel` database on v4.20.0 with `./deploy/compose/dump-idp.sh`, at 02:55 UTC (the
set `20261107T025529Z`, 701 entries read back), to be deleted once `main`'s first scheduled
E2E (managed) on v4.20.1 is green. Its CHANGELOG line sits under `[Unreleased]`. E2E (managed)
run 42331851832, on `1e6d19cf` from 02:59 to 03:07 UTC, applied it to the OTA instance: v4.20.1
pulled and running, version 20261107.1 deployed with 17 tasks, and the smoke's sign-ins, which
post `/v2/sessions` by login name, the lookup that changed, passed: SMOKE PASS. Live takes it
from alpha.6's tag, with the copy before its update holding the provider's dump. v4.20.1 leaves `go.mod` and `go.sum` as they were, so the image's
two fixable highs in its Go modules (the image scan of 2026-11-07, run 42330688192) are not
expected to change with it.

**2026-11-06: the pin to v4.20.1, built for the owner's decision, not merged (T7).** On branch
`claude/ownpace-public-readiness-y7orc6-zitadel-4-20-1`, from `main` at `21e9796e`. The weekly
pin watch's row, run at about 16:00 UTC, read v4.20.0 behind v4.20.1, which upstream published on
2026-11-03 at 08:08 UTC; GHCR's index is `4817dbd8…` (linux/amd64 `ace3cd0a…`, linux/arm64
`9f663585…`). No Zitadel advisory names it, so T7's seven days do not apply, and it is past the
three-day floor. Read commit by commit (`git log v4.20.0..v4.20.1`, ten commits, 31 files):
- **What this stack meets: session creation's lookup by login name (709968c, #13027).**
  `CreateSession` in the session API v2 and v2beta, and SAML's `SetUserinfoWithLoginName`, now
  read the user by login name without triggering the user and login-name projections first
  (`GetUserByLoginName(ctx, false, …)`), as v2's lookup by id already did; v2beta's lookup by
  id now does too. Upstream made it for latency under many parallel sign-ins. The smoke's `sign_in_as` is the one caller here: it
  creates a person with `POST /v2/users/human`, starts an authorization request, and then posts
  `/v2/sessions` with `checks.user.loginName`. The projections are now read as they stand. Their
  handlers subscribe to the event types they fold and trigger on each push
  (`internal/eventstore/handler/v2/handler.go`, `subscribe`), besides the 60-second requeue, so
  a person created a moment before is normally projected; if not, the lookup finds no user and
  the session is refused. E2E (managed) on the branch, four sign-ins a run, is the check. Login v1, which
  this stack serves, has its own user lookups and is unchanged.
- **Not in what runs here.** Login v2 (`apps/login`, which this stack does not deploy): e-mail
  addresses compared without case (13c9bca, #12571, which also requires an unambiguous match
  before an IdP auto-link), the sessions cookie kept under the browser's limit (4930911), and the
  i18n merge without deepmerge (7c6ca4b). The queue log middleware skips nil insert results
  (c9af97c, #12996), a panic with debug logging or an OTEL log exporter, and the OTEL log export
  takes the log level and mask keys (64b3915, #12997); this stack sets neither a debug level nor
  an OTEL log exporter for Zitadel. Two dependency commits (8f60c96, ff6977a) move the console's
  runtime dependencies by a patch (Angular 21.2.25, whose notes name no security fix, and moment
  2.31.0) and the rest of the bumps in login v2, the docs and build tools; two are docs.
- **No setup step**: `cmd/` (so `cmd/setup` and `cmd/defaults.yaml`), `internal/query`,
  `internal/repository`, `internal/api/grpc/admin`, `internal/api/oidc`, `internal/api/http`,
  `internal/api/ui` (login v1 and the console's server), `go.mod` and `go.sum` are unchanged,
  still `toolchain go1.26.10`. The schema stays at v4.19.4's step 80, and going back to v4.20.0
  meets the same schema (read from the diff, not tested). `LoginV2.Required`, `ServicePing`,
  `Telemetry`, the lockout and privacy defaults, the admin SMTP handler's two test verbs and
  `zitadel ready` hold, and `zitadel-image-matches-postgres`'s floor (v4.17.1 for Postgres 18)
  passes.
- **Owed before a merge**: the owner's yes; the owner's dump of the OTA instance's `zitadel`
  database with `./deploy/compose/dump-idp.sh`, on v4.20.0; E2E (managed) on the branch; and,
  for live, a tag and a dump of live's database first.

**2026-11-01, later, records: T1's outside check was merged as #1753.** Docs only, on the
branch `claude/ownpace-public-readiness-y7orc6-records-2026-11-01-later`. The entry of
2026-10-31 below and T1's row said the exposure probe's ask of live's
`/ui/login/register/org` was built and not merged. #1753 merged it on 2026-10-31 at 23:05 UTC
(`d669141d`, GitHub's `merged_at` 2026-10-31T23:05:16Z), so every dispatch of *Exposure probe*
from `main` asks it. No dispatch has run since: the workflow's newest runs are those of
2026-10-29 (40833492206 and 40835664486, read 2026-11-01 at 12:00 UTC), so live's page has not
yet been asked by the probe, and dispatching it is the owner's (0132's Status, 2026-10-31,
*Still the owner's*). The nightly gate asks the OTA instance's page as before: the scheduled E2E
(managed) of 2026-11-01 (run 41298604750) printed *the form that founds an organisation is not
served (404)*.

**2026-11-01, records: T4 (b) and (c) and T6 (c) were merged, and run against a real
instance.** Docs only, on the branch `claude/ownpace-public-readiness-y7orc6-e9-records`. T4's row said the lockout and
the second factor policy were built and not merged, and T6's that the two other mails were,
neither yet run against a real instance. #1612 merged the first two on 2026-10-17 (`780b0fdd`)
and #1611 the mails on 2026-10-16 (`2493d81c`), both in alpha.2 and alpha.3. E2E (managed) run
41264284343 ran `setup-zitadel.sh` against the OTA instance on 2026-11-01 at 02:18 UTC, and it
printed *"a second factor is offered, not forced (forceMfa false, forceMfaLocalOnly false):
allowed ["SECOND_FACTOR_TYPE_OTP","SECOND_FACTOR_TYPE_U2F"]"*, *"an account is locked after 10
wrong passwords in a row, until an operator unlocks it"* and *"the sign-up, address, password and
passkey mails speak Dutch and English, in Ownpace's words, and name support@ownpace.eu"*. The
first two are read back, and the script stops when either differs
(`deploy/compose/setup-zitadel.sh`:2487, :2563); every deploy of live runs it in its bring-up.
T4 (a), the enrolment, is still the owner's; T6's brand is still proposed but for live's
organisation name, which #1612 built (open question 8). The entry of 2026-10-17 below is that
work before its merge.

**2026-10-31: the outside probe asks live's form that founds an organisation (T1's outside
check)**, on branch `claude/ownpace-public-readiness-y7orc6-exposure-probe-registration`,
merged as #1753 on 2026-10-31 at 23:05 UTC (`d669141d`). T1 asked that 0132 T3's probe fetch `/ui/login/register/org` too; until now only the
smoke did, on the OTA instance, and the smoke never runs on live. The owner read live's page as
404 on 2026-10-29. Now every dispatch of *Exposure probe* asks
`https://id.ownpace.eu/ui/login/register/org` from a GitHub-hosted runner, without following a
redirect, and fails unless it answers 404: a 2xx is the form served, a redirect is not the
refusal, NetBird's own page is not the sign-in service's, and no answer is not known to be
closed. So a Zitadel upgrade, or a change to the instance's restrictions, that serves the form
again on live is a finding at the next dispatch, not a stranger's organisation. The URL is the
probe's issuer plus Zitadel's path; no name is typed again. 0132's Status (2026-10-31) has the
cases and the mutations.

**2026-10-31, recorded: on live, one organisation, and the organisation sign-up page answers 404
from outside (T0, T3; the owner, 2026-10-29).** On alpha.2, at 21:37 UTC on 2026-10-29:
`setup-zitadel.sh --count-organisations` on live printed *organisations on this instance: 1, as
it should be*, exit 0: T3's count, which anybody can repeat, though not yet the count after T0
(§3, *When the count runs*), which waits for T0's read-back. From outside, `GET
id.ownpace.eu/ui/login/register/org` answered 404: organisation sign-up is closed, as the handler
answers once the restriction is set (§3, T1, *The outside check*). T0's read-back of the
restrictions through the admin API was not run (optional in the owner's steps), nothing records
the project's check read back on live, and a user of another organisation refused on live is not
recorded. Live runs `v0.2.0-alpha.3` since 2026-10-30, on Zitadel v4.20.0 as before (0132's
Status, 2026-10-31).

**2026-10-22: the pin moves to v4.20.0, the Go 1.26.10 build that closes an unauthenticated CPU
hole in the console (issue #1643)**, merged as #1680 on 2026-10-25 at 06:45 UTC (`359f8e96`), from
branch `claude/ownpace-public-readiness-y7orc6-zitadel-4-20-0`. Upstream tagged v4.20.0 on
2026-10-22, the day #1651 merged. There is no v4.19.6 and no v4.19 branch: v4.19.x and v4.20.0
are cut from the same `v4.x` branch, whose head is v4.20.0, so this is the smallest move. No
Zitadel advisory names it (the newest are #1651's three of 2026-10-15); its security content is
the build, so T7's seven days apply from the tag, to **2026-10-29**, and count until live runs it.
Read commit by commit (`git log v4.19.5..v4.20.0`, twelve commits, 53 files; eleven cherry-picked
from upstream's main, one a `go mod tidy`):
- **Go 1.26.10 and golang.org/x/net v0.61.0 (3fe639d, 1f984a1).** v4.19.5 was built with
  `toolchain go1.25.11`, a line the Go project no longer fixes, and x/net v0.58.0 (the same
  `go.mod` and `go.sum` as v4.19.4). 3fe639d names eleven Go CVEs a Trivy scan of the v4.19.4
  image reported HIGH, three of them fixed only in 1.26.9 and 1.27.2, none on the 1.25 line.
  Read against this stack, each id resolved on pkg.go.dev:
  - CVE-2026-78667 (GO-2026-6609): a `Range` header of many small ranges makes net/http's
    `FileServer`, `ServeContent` and `ServeFile` burn CPU; fixed in go1.26.9. **Reached, without
    signing in**: the console (`internal/api/ui/console/console.go:142`) and login v1's static
    files (`internal/api/ui/login/resources_handler.go:20`) are served by `http.FileServer`, and
    nothing in `managed.yml` filters either path or the header in front of the published port.
  - CVE-2026-78669 (GO-2026-6611): many small HTTP/2 SETTINGS frames burn CPU; x/net/http2 before
    v0.60.0 and net/http before go1.26.9. Zitadel serves its port through x/net's `http2.Server`
    behind `h2c.NewHandler` (`cmd/start/start.go:764-765`), so the code runs; how much a remote
    client's frames reach it depends on what the front passes on.
  - CVE-2026-111943 (GO-2026-6809): `crypto/x509` refuses chains through the compromised eMudhra
    intermediates (zitadel/zitadel#12969), from go1.26.10, with no switch. Outbound TLS only,
    and on live that is the mail relay alone: `deploy-live.sh` refuses every sign-in provider's
    key.
  - CVE-2026-39821 (GO-2026-5026): Punycode labels accepted by the idna copy inside net/http's
    client; fixed in go1.25.13 and go1.26.6, and in x/net/idna since v0.55.0, which v4.19.5
    already had. Client side only; low here.
  - CVE-2026-39822 (GO-2026-4970): an `os.Root` symlink escape, fixed in go1.25.12 and go1.26.5.
    Not reached: no Zitadel code outside its tests calls `os.OpenRoot` or `OpenInRoot`.
  - 1f984a1 also moves grpc to 1.84.0 and grpc-gateway/v2 to v2.32.0, under every REST call
    `setup-zitadel.sh`, the smoke and `idp-strays.sh` make, with prometheus client_golang 1.24.1
    and klauspost/compress 1.18.5 to 1.19.1. 3fe639d's own govulncheck, of its Go 1.26.9 build
    before 1f984a1, left six findings: x/crypto's openpgp, which has no fix, and go-chi/chi,
    gorilla/csrf and klauspost/compress. The compress one should not recur on v4.20.0: the
    module's one Go vuln DB entry, GO-2026-5841 (`s2.NewDict`), is fixed in 1.18.7. chi (v5.2.5)
    and csrf (v1.7.2) stay where they were, so the weekly image scan will not read zero.
- **The console's `api` from the issuer's origin (e01ccc9).** `environment.json` built `api` from
  the request's Host and `ExternalSecure`; it now takes `http_util.DomainContext(ctx).Origin()`,
  what `ContextToIssuer` returns for the issuer (`internal/api/oidc/op.go:256-257`). The two now
  always agree, so `bootstrap-managed.sh`'s console check, which stays, can fire only on an older
  image; its comment and remediation say so, and `managed.env.example` notes the trap is closed
  upstream. `ZITADEL_TLS_MODE=external` stays the setting for a fronted stack.
- **One login v1 text (fb4bc84)**, the reason for the minor version:
  `ExternalNotFound.NoOptionAvailable`, shown where a hard-coded error was when an external IdP's
  user matches nobody and the IdP allows neither creating nor linking an account. Every IdP
  `setup-zitadel.sh` configures has `isLinkingAllowed` and `isCreationAllowed` true, so this
  stack never shows it; `text.proto` gains field 11, and nothing here calls the login-text API.
- **An empty text pattern no longer filters (f8ddee1)**: an empty `STARTS_WITH`, `ENDS_WITH` or
  `CONTAINS` adds no condition instead of `LIKE '%'`, and the console's user search stops sending
  one. Nothing here sends an empty one: the smoke's sweep asks `ENDS_WITH "@smoke.local"`,
  `idp-strays.sh` a type and a user id.
- **Login v2's device-code cookie signed (895a29f)**: `apps/login` only, which this stack does not
  deploy. Five commits are docs (07be432, 9fecc02, d11df32, c6b5509, f54dff7) and 8afa5dd is the
  tidy (`go.sum` only).
- **No setup step**: `cmd/setup`, `internal/query/projection` and `internal/repository` are
  unchanged, so the schema stays at v4.19.4's step 80, and going back to v4.19.5 would meet the
  same schema (read from the diff, not tested). `cmd/defaults.yaml` is unchanged, so
  `LoginV2.Required`, `ServicePing`, `Telemetry`, the lockout and privacy defaults hold, as do the
  admin SMTP handler's two test verbs (`internal/api/grpc/admin` unchanged), `zitadel ready`
  (`cmd/ready` unchanged), `internal/api/oidc` and `internal/api/http`.
- **Go 1.26's defaults** (the release notes, and `crypto/tls` at go1.25.11 and go1.26.10): a URL
  with stray colons in its host is refused (`GODEBUG=urlstrictcolons=0` undoes it). TLS adds the
  SecP256r1MLKEM768 and SecP384r1MLKEM1024 hybrids to the groups it offers, after X25519MLKEM768
  (`GODEBUG=tlssecpmlkem=0` removes the two). Post-quantum key exchange is not new in this build:
  X25519MLKEM768 has led the defaults since Go 1.24, so v4.19.5 offered it too, and the key shares
  Zitadel's SMTP client sends (its `tls.Config` sets no groups) are the same under both,
  X25519MLKEM768 with an X25519 fallback. A relay that refused it would already fail on v4.19.5;
  `GODEBUG=tlsmlkem=0`, not `tlssecpmlkem=0`, is the setting that turns post-quantum off. The new
  outbound-TLS risk is the eMudhra block, which has no switch: a relay whose chain passes through
  one must change its certificate.
- The guards pass: 176 unit files that read `managed.yml`, the workplans, `deploy/compose` or the
  docs, 4994 cases. `a-service-that-phones-home` names v4.20.0 and was red against `main`'s pin
  first (1 of its 39 cases). #1643 stays open while `main`'s pin is behind the newest tag; the pin
  watch's first run after the merge closes it (Mondays 06:23 UTC, so 2026-10-26 if the merge lands
  before then).
- **The dump, the run, the merge.** (1) The owner dumped the OTA instance's `zitadel` database on
  v4.19.5 with `./deploy/compose/dump-idp.sh`, 2026-10-25 06:06 UTC (the set `20261025T060618Z`),
  and deleted the dump of 2026-10-22 21:49 UTC, which was taken on v4.19.4 and did not count (main's
  first nightly on v4.19.5, E2E (managed) #275, had been green since 2026-10-23). (2) E2E (managed)
  #277 on this branch applied v4.20.0 to the OTA instance and was green on its third attempt, 06:37
  to 06:44 UTC. Attempt 1 ran while the OTA's hold on new passes was still open, so its prepare's
  sync was refused and the apply half had no item to apply; the hold lifted during the run, and its
  own share press ran green at 06:23. Attempt 2 failed at the one-go share press, which applied none
  of the run's rows: it reached Nextcloud's limit on new shares, as attempt 1 had pressed eight
  minutes earlier and every press retries the share rows old runs left open (Nextcloud's access log
  shows the 429s; workplan 0104; the gate settles those rows since 2026-10-25). The same code passed
  on attempt 3. (3) The merge followed at 06:45 UTC, before alpha.2's counted nights begin. **Still
  owed:** (4) live from alpha.2 by **2026-10-29**, after a dump of live's `zitadel` database; then
  one mail through live's relay and one sign-in, because no gate run proves Zitadel's outbound TLS
  under Go 1.26.10 (the OTA relay is Mailpit, plain SMTP). alpha.2 brings live v4.19.5's three fixes
  too. Missing 2026-10-29 is a T7 miss, recorded here with its date.

**2026-10-21: the pin moves to v4.19.5, from the watch's issue #1643 (2026-10-19)**, merged as
#1651 on 2026-10-22 at 22:39 UTC (`721c6ea8`). #1643 stays open: upstream tagged v4.20.0 on
2026-10-22, so the pin watch's next run (Monday 2026-10-26) moves the issue on to v4.20.0
rather than closing it. Three of its fixes are security fixes, so T7's seven days apply
(2026-10-19 to 2026-10-26; `main` has it inside them) and count until live runs it, from the
next release tag. Read commit by commit
(`git log v4.19.4..v4.19.5`, eleven commits; four are docs (6a8e5db, 7c87eb4, a224988,
c51dae6), one bumps the console's, login v2's and the docs' npm packages):
- **Device authorizations need consent and a permission (a618740).** Login v2 approved one as soon
  as a signed-in user opened its page; the API's approval now runs the auth code flow's project
  check, and `GetDeviceAuthorizationRequest` needs `session.read`. Not used here: every client
  `setup-zitadel.sh` and the smoke create has the authorization-code grant (and refresh tokens),
  none the device-code grant, and login v1's device page passes the old behaviour on unchanged.
- **Login v2's verification and IdP-link proofs signed with a server secret (e32ba7a).** Only
  `apps/login`, the login v2 application, which this stack does not deploy (`LoginV2.Required` is
  pinned off; `the-login-page-nobody-chose` holds it). Login v1 needs no new secret or setting.
- **An invalid public host header is refused instead of ignored (6493aa9).** Only the headers in
  `PublicHostHeaders` (`x-zitadel-public-host` by default): a value that fails the host check, a
  non-numeric port or userinfo, was dropped, which skipped the trusted-domain check; now it is kept
  and the check answers not found. The instance host (`Host`, `:authority`, `X-Forwarded-Host`,
  `Forwarded`) is untouched: an invalid one is still ignored and the request's host used. Nothing
  here sends that header or sets `ZITADEL_PUBLICHOSTHEADERS`: the API reaches its issuer by
  `ZITADEL_EXTERNALDOMAIN` and port, `setup-zitadel.sh` and the smoke present the public name as
  Host (with `curl --resolve` where it carries a port), `wait_for_idp_ready` and the status page ask
  `/debug/ready`. No change was needed to keep them working.
- **List limits on the v2 and v1 APIs (247d8ce, fe4f4fd), and the console that relied on unbounded
  ones (95dae90).** A v2 list without a limit now returns 100, a v1 list 1000, and a limit above
  1000 is refused (`QUERY-4M0fs`). `idp-strays.sh` asks for 1000 members (the maximum, allowed) and
  pages accounts by 100 to the count; `setup-zitadel.sh`'s lists hold a handful each and its
  organisation count reads `totalResult`; the smoke's leftover sweep asks `/v2/users` without a
  limit and now sees at most 100, against the four people a dead run can leave.
- **No setup step**: nothing under `cmd/setup` changed, so the schema moves no further than
  v4.19.4's step 80. `cmd/defaults.yaml` loses the two unused `SearchLimit` keys and rewords the
  query-limit comments; `LoginV2.Required`, `ServicePing`, `Telemetry`, the lockout and privacy
  defaults are unchanged, as are the admin SMTP handler's two test verbs and `zitadel ready`.
- The pin's guards pass (ten files, 306 cases); `a-service-that-phones-home` names v4.19.5.
- **The dump, then the run.** The owner dumped the OTA instance's `zitadel` database on
  v4.19.4 with `./deploy/compose/dump-idp.sh` (issue #1643's step 1), 2026-10-22 21:49 UTC; the
  script read 701 entries back. E2E (managed) #274 on the branch then applied v4.19.5 to the OTA
  instance, green. Live takes it from a release tag; the dump is deleted once main's first
  scheduled nightly on v4.19.5 is green.

**2026-10-17: the owner's answers, built: a lockout at 10, a second factor offered, and live's
organisation named Ownpace**, on branch
`claude/ownpace-public-readiness-y7orc6-the-owners-sign-in-answers`, not merged. The owner's
words, verbatim: *"The lockout limit: I proposed 10 wrong passwords."* (the proposal, repeated
without change, so accepted at 10; one number to change if the owner says otherwise); *"Two-factor
sign-in: yes. Offer, but not requireding."*; *"The sign-in organisation name on live: "Ownpace":
yes"*. (A fourth, *"The Dutch read-through of the tester guide: ok"*, is 0144's and is recorded
there.)

- **T4b, the lockout.** `setup-zitadel.sh` writes the instance lockout policy with
  `PUT /admin/v1/policies/password/lockout` (`UpdateLockoutPolicy`, `admin.proto` at v4.19.4) and
  `maxPasswordAttempts: 10`, only when it differs, `maxOtpAttempts` copied back as read (codes were
  not answered), and reads it back with `GET /admin/v1/policies/lockout` on the instance and
  `GET /management/v1/policies/lockout` for the organisation, refusing an organisation policy of
  its own. The number is `SIGN_IN_LOCKOUT_PASSWORDS=10`, not a `.env` key; `managed.yml` sets
  `ZITADEL_DEFAULTINSTANCE_LOCKOUTPOLICY_MAXPASSWORDATTEMPTS: "10"` for a fresh instance
  (upstream's is 0, never). The unlock is in `docs/operator-runbook.md`, *A sign-in account locked
  by wrong passwords*: the console, or `POST /v2/users` with a `USER_STATE_LOCKED` state query and
  `POST /v2/users/{userId}/unlock` (`user_service.proto` at v4.19.4), the token in a variable and
  never printed.
- **T4c, open question 2: (c).** The login block writes `forceMfa` and `forceMfaLocalOnly` false
  (it copied them from the instance before) and counts either one true as "not the described
  policy"; `offer_second_factor` reads both back on every run, also when nothing was written, and
  refuses a forced one, and adds `SECOND_FACTOR_TYPE_OTP` or `SECOND_FACTOR_TYPE_U2F` if missing
  (`POST /admin/v1/policies/login/second_factors`, read back with `…/_search`). Both are upstream's
  default at v4.19.4 already; `managed.yml` writes `ZITADEL_DEFAULTINSTANCE_LOGINPOLICY_FORCEMFA:
  "false"` out. T4a, the owner's enrolment, stays the owner's; the bring-up guide now says it.
- **Open question 8, live.** `ZITADEL_ORG_NAME` in `.env` becomes `ZITADEL_FIRSTINSTANCE_ORG_NAME`
  (`${ZITADEL_ORG_NAME:-ZITADEL}`); `stand-up-live.sh` writes `ZITADEL_ORG_NAME=Ownpace` in step
  1's write when the key is empty, before the provider's first start; `setup-zitadel.sh` renames a
  standing organisation with `PUT /management/v1/orgs/me` when the name differs, reads it back,
  and on live treats an empty key as `Ownpace` (`LIVE_ORG_NAME` in `stack-kind.sh`). Elsewhere an
  empty key keeps the name: the OTA instance stays as it is. **The rename's effects**, read in
  `ChangeOrg` and `changeDefaultDomain` at v4.19.4: the organisation keeps its id, so T2's project
  check, idp-strays.sh and the token's organisation are untouched; the generated domain follows the
  name (`zitadel.<host>` to `ownpace.<host>`, primary as before, the old one removed), so a login
  name made from a user name changes, the first human's included; testers sign in by address. The
  domain is made from the host the call is made to, so if the script reached the provider by a
  name other than the one it was initialised with, the name changes and the domain stays.
- **Proved by** `scripts/a-second-factor-for-the-keys.unit.test.ts` (new, 21 cases), the
  organisation's name in `scripts/a-sign-in-page-in-our-own-words.unit.test.ts` (10 cases more, 38
  now) and two assertions in `scripts/a-first-bring-up-of-live.unit.test.ts` (177). Against
  main's scripts: 30 red (20 + 9 + 1), 206 green; with the change, 236 green.
- **Legal texts:** none mentions a lockout. Privacy §4.4 lists what a sign-in account holds and
  names no second factor; a tester who adds one adds a TOTP secret or a security key's public key,
  and a locked account carries its failed-attempt count. Whether §4.4 gains a line is 0139's.
- **Unverified:** nothing here has called a real Zitadel; the paths and fields are from the
  v4.19.4 protos and `internal/command`, read on raw.githubusercontent.com.

**2026-10-16: T6's other mails built**, on branch
`claude/ownpace-public-readiness-y7orc6-the-other-sign-in-mails`, not merged. The first three
were #1604, merged (`664dbbba`).

- **Two more, of the ten mail texts `admin.proto` has at v4.19.4.** **password_change**
  (`PUT /admin/v1/text/message/password_change/{language}`): sent after every new password, a
  reset included, because the default notification policy has `PasswordChange: true` and nothing
  here changes it. It says the password of the Ownpace account was changed and, if the tester did
  not do it, to write to `{support}` at once. **passwordless_registration**
  (`…/passwordless_registration/{language}`): the link to add a passkey on another device, which
  a tester signed in to the console on the public origin can mail to themselves
  (`POST /auth/v1/users/me/passwordless/_send_link`), because the login policy allows passkeys
  (upstream's default, echoed by the script). At v4.19.4 the sign-in page itself sets up a
  passkey only from that mailed link (GHSA-45f2-5q3r-xgg6 removed the other path). Neither has a
  code; the proto lists every variable but `Code` for both.
- **Left in upstream's words, each with its reason in the script's comment.** verifyphone and
  verifysmsotp: SMS is not configured, so no SMS text is sent. verifyemailotp: the instance's
  second factors are TOTP and U2F (`instance.go` at v4.19.4 leaves email and SMS codes out), and
  both the sign-in page's prompt and the console's dialog offer only what the policy lists.
  domainclaimed: no organisation here verifies a domain. invite_user: Ownpace's invitations are
  its own mails, and nothing calls the provider's invite code.
- **The script** lists five types in `SIGN_IN_MAIL_TYPES` and asks `{{.Code}}` of every text but
  those two. Everything else is as #1604 built it: written whole when it differs, read back,
  never fatal.
- **Proved by** `scripts/a-sign-in-page-in-our-own-words.unit.test.ts`, now 28 cases: against
  main's script and file, 11 red and 17 green; with the change, 28 green. It requires both new
  mails in both languages with the same field checks, no `Code` in either, the five types in the
  script's list, the exception for the two in `sign_in_mail_wanted`, and each left-out type named
  with a reason in the section's comment. Dropping the passkey link's exception turns 9 red.
- **Docs:** the bring-up guide's *The mails it sends* and its table of mail to a tester (a row
  for the passkey link), and `VITE_SUPPORT_EMAIL`'s note in `managed.env.example`.
- **Unverified:** nothing has called a real Zitadel. The zitadel.com docs pages could not be
  fetched from this session; the paths and variables are from `admin.proto` at the v4.19.4 tag,
  which those pages are generated from.

**2026-10-16: T6's mails built**, on branch
`claude/ownpace-public-readiness-y7orc6-the-sign-in-mails`, not merged. The languages were #1286;
the brand stays proposed and is not in it.

- **Three mails, where §3 named two.** Read in Zitadel's source at the pin, v4.19.4: a tester who
  registers on the login v1 page with a password gets the **init** mail, not verifyemail.
  `register_handler.go` calls `AddUserHuman(…, allowInitMail=true, …)`, and `shouldAddInitCode`
  is true for an address not yet verified; `admin.proto` says the init mail is sent "when a user
  is created and has either no password or a non-verified email address". So the verification mail
  §3 means, for a tester, is init's; verifyemail follows a changed address. Both are set, with
  passwordreset.
- **The texts** are in `deploy/compose/sign-in-mails.json`, `nl` and `en`, all seven fields of
  each (`title`, `preHeader`, `subject`, `greeting`, `text`, `buttonText`, `footerText`, the
  `SetDefault…MessageTextRequest` fields, camelCase as protojson writes them). Each names
  Ownpace, says the account is for signing in to it and what Ownpace does, and says who to write
  to. Each text carries `{{.Code}}`; the link is the mail's button, which upstream's template
  points at the URL (`{{.URL}}` is not a variable the text has). The Dutch is u-form.
- **Who to write to** is `VITE_SUPPORT_EMAIL` in `.env`, the address the web's pages before
  sign-in show; empty, `support@ownpace.eu`, the site's `SUPPORT_EMAIL`, which the guard holds the
  script's fallback to. A value that is not one address stops the run before anything is written.
- **`setup-zitadel.sh`** writes each mail with `PUT /admin/v1/text/message/{init,verifyemail,
  passwordreset}/{nl,en}` when its seven fields differ from the file, whole, because a field left
  out is a field removed (`setDefaultMessageText` in `internal/command`), and reads it back with
  the `GET` of the same path, asked again for up to five seconds since that read is a projection
  Zitadel does not bring up to date first. A re-run writes nothing. **Never fatal**, like the SMTP
  update: a refused or untaken mail is said, the run goes on, and the summary's `mails` line names
  what keeps upstream's words. After the notice (T5), before the count (T3).
- **Proved by** `scripts/a-sign-in-page-in-our-own-words.unit.test.ts`, now 26 cases: 17 new, all
  red before the change, the 9 of the languages still green. The file: both languages with the
  same mails and fields, none empty; Ownpace in each subject and text, never Zitadel; `{support}`
  in each text and no other placeholder; `{{.Code}}` in each text, only the variables the proto
  lists, no `URL`; u-form and no *verhuizing*. Against a stand-in provider that answers as
  Zitadel does: a fresh instance gets all six, whole, with the address filled; a second run
  writes nothing; empty names `support@ownpace.eu`; only a mail that differs is rewritten; a new
  address reaches all six; three bad addresses stop before any write; a read that lags is asked
  again; a refusal and a write that does not take are said and the run goes on. And the bring-up
  sends them after the notice and says so. 13 mutations, each red: one read and no retry, a
  refusal made fatal, six fields sent, another fallback, `{support}` left unfilled, the address
  passed as an argument (whose refusal `set -e` never sees), a write on every run, `{{.Code}}`
  dropped, `{{.URL}}` used, Zitadel named, *je* in the Dutch, any address accepted.
- **Docs:** the bring-up guide's *The mails it sends*, and `VITE_SUPPORT_EMAIL`'s note in
  `managed.env.example`.
- **Not covered, and why.** The plan asks for these three only. Two more mails can reach a
  tester. **PasswordChange** (*"Password of user has changed"*, no code), after a reset or a
  change, because the default notification policy has `PasswordChange: true`
  (`cmd/defaults.yaml`); its wording is plain and names nobody, and it is the next one worth
  doing (`…/text/message/password_change/{language}`). **VerifyEmailOTP** only with an email
  second factor, which T4 has not decided. Passwordless registration, invite user and domain
  claimed need an operator's action this stack does not take (Ownpace's invitations are its own
  mails, and nothing here calls Zitadel's invite code).
- **Unverified:** nothing has called a real Zitadel. The next E2E (managed) run applies it to
  the OTA instance; once there, one registration and one reset in each language, read in
  Mailpit, settle how they look.

**2026-10-05: the pin moves to v4.19.4, from the watch's issue #1523**, on branch
`claude/ownpace-public-readiness-y7orc6-the-identity-provider-at-4-19-4`, not merged. The owner
dumped the OTA instance's `zitadel` database first, with `deploy/compose/dump-idp.sh`, as the
issue's step 1 asks. Read commit by commit (`git log v4.19.2..v4.19.4`, five commits), none is a
security fix, so T7's seven days do not apply; it is taken now, while only the OTA instance holds
data, so live starts on it instead of upgrading a running live later:
- the invite-code notification handler's ID order (#12846), the instance ID in the actions
  worker's context (#12730), a migration that skips a finished unique-constraint backfill and
  exclusive owner deletes (#12833), and two query changes for listing users (#12826, #12830);
- **one setup step, 80**: an index on `users14` by instance and organisation, and two older
  indexes dropped. One-way, like 76 to 79.
- `cmd/defaults.yaml`, the login v1 UI and every API handler are unchanged since v4.19.2
  (`git diff --stat v4.19.2 v4.19.4`), so `LoginV2.Required`, the service ping's default and the
  privacy policy's fields hold as `managed.yml` and `setup-zitadel.sh` describe them.
- The pin's guards pass (eight files, 246 cases); `a-service-that-phones-home` names v4.19.4.
  E2E (managed) on the branch applies it to the OTA instance before the merge; the issue closes
  at the next weekly watch run once main carries the pin. Live takes it from a release tag.

**2026-10-03: T5 built, with 0139 T4**, on branch
`claude/ownpace-public-readiness-y7orc6-a-notice-where-data-is-collected`, not merged. Asked
whether that change sets the sign-in page's links too, the owner chose *"Yes, include it"*; asked
how the links behave before the texts are published, *"Always shown"*. `setup-zitadel.sh` now
writes the instance privacy policy's terms and privacy links, the Dutch pages on the site
`VITE_LEGAL_SITE_URL` names, on every run, after the page's languages, and reads them back on the
instance and on the project's organisation; `managed.yml` sets them for a fresh instance. §3 T5
says what differs from the proposal and why, and 0139's Status block of the same date has the
guard's counts and the mutations. Not yet run against a real instance: the next E2E (managed)
run applies it to the OTA instance, and live's first bring-up to live's.

**2026-09-29, later still: open question 13 answered, and built: a removed member's sign-in
account goes 7 days after the removal (T8)**, not merged, on branch
`claude/ownpace-public-readiness-y7orc6-a-removed-member-goes-after-seven-days`.

- **The owner's answer.** Asked whether the sign-in account of a member removed on the Team page,
  or by `operator.sh leave`, is kept until the organisation is erased or removed after some number
  of days, the owner answered *"Samen number of days"*, and, asked the same as which rule (the
  30 days of an account nobody let in, or the erasure window), chose *"7 days"*: the erasure
  window, in which a closed organisation, or a tester who does not accept the new conditions, is
  erased 7 days later.
- **Built.** `idp-strays.sh` reads each `member.removed` row's own time (`audit_log.at`) beside
  its subject, and keeps the account while the NEWEST removal recorded for it is younger than 7
  days: `REMOVED_DAYS=7`, beside `DAYS=30`, each saying where its number comes from. From 7 days
  on the account is listed, and removed by the daily duty, subject to every other condition: no
  membership anywhere, no operator row, no open request or invitation for its address, our own
  organisation at the provider, no membership or grant there, and `--at-most 20`. The 30 days
  from creation do not apply to it, on purpose: they are for an account *"that we never let
  in"*, and the owner's 7 count from the removal, so an account created 10 days ago and removed 8
  days ago goes. `--subject` refuses while the removal is younger than 7 days, naming how long
  ago. The listing counts these accounts apart and gives each one's removal age. A record of
  removals in a shape it does not know (a line that is not a subject and whole seconds) refuses
  before the provider is asked anything.
- **Both writers count.** `operator.sh leave`'s record already carried `detail.userId`, the
  subject whose memberships it read by `user_id`; a new case in
  `a-member-removed-is-recorded.unit.test.ts` holds it to the key the script's statement reads,
  and another runs that statement on PGlite: its second column is the row's `at` in whole
  seconds, moved back 8 days when the row is.
- **Privacy §9, both languages:** a new row, *"The sign-in account of someone who was removed from
  an organisation and is no longer a member of any"*, kept *"7 days after they were removed,
  unless a request for access or an invitation with that address is still open"*. The comment
  beside §9 no longer says nothing removes a stray (#1344 and #1345 built it): true on live once
  live's daily duties run. `site/legal/README.md`'s item says the same run covers it.
- **Proved by** `scripts/an-account-nobody-let-in.unit.test.ts`, 85 cases, 14 of them red on
  main's script (the removed member's cases rewritten: 24, among them 6 days ago kept, 7 days
  and an hour ago removed, 8 days ago removed, 8 days ago but a member elsewhere kept, two rows
  with the newest 2 days ago kept in either order, created 10 days ago and removed 8 removed, an
  operator kept), and `apps/api/src/routes/tenants/a-member-removed-is-recorded.unit.test.ts`, 6
  cases on PGlite, 1 red on main's statement, which has no time. Given a stand-in that answers
  main's own statement in its own shape, 21 of the 24 are red on main's script; the other three
  (a member elsewhere, a record naming no subject, an unreadable record) hold on main too. All
  12 mutations were caught: 7 days read as 8, the oldest removal counted, the last row counted,
  the membership check or the operator check skipped for a removed member, every check skipped
  past 7 days, the window dropped, the 30 days from creation applied, the shape check dropped,
  `now()` read for `at`, main's keep-forever rule, and `operator.sh leave` writing another key.
- **Docs:** the runbook's *Sign-in accounts nobody let in* and *Tenant offboarding*, the strays
  duty row in `docs/managed-bring-up.md`, T8 (§3 and the row), open question 13, and 0139's T6
  row. #1367, the review of T8, merged on 2026-09-29 (`c9826dc`); the T8 row says so.
- **Not changed: a rollback loses the record.** After a rollback from the copy before an update,
  a member removed after the copy has no `member.removed` row in the restored database, and
  `copy-before-update.sh since` prints an `idp-strays.sh --subject … --remove` line for them
  (the runbook's step 10), which removes the account at once, not 7 days after the removal.
  Sooner, never later, than privacy §9 says.
- **Review, fixed the same day, not merged.** Four findings, all taken but one part.
  (1) A member removed less than 7 days before their organisation's purge lost the record with
  the purge (`audit_log` is in `PURGED_TABLES`, and a window of `0` purges at the next hourly
  run), so the account then waited 30 days from its creation, or for ever with no creation date,
  and the runbook's *Tenant offboarding* said such a member was "listed with the rest, whatever
  the age of the removal". It now says that holds only for an account older than 30 days, and has
  the operator note, before the purge, the organisation's members and the subjects of its
  `member.removed` rows, and remove each one the listing does not name with `--subject` after
  it. Privacy §9's hidden note and `site/legal/README.md` say so. A new case in
  `a-member-removed-is-recorded.unit.test.ts` runs the runbook's statement on PGlite: members
  and removed subjects, once each, no `pending:` placeholder, no other organisation's; red on the
  runbook before the fix, which gave no statement, and red under four mutations (members only,
  every organisation's removals, the placeholder kept, `UNION ALL`). (2) Nothing held a removed member's account with no creation date to its 7 days: three
  new cases do, and they found the listing printing `created ,` and the removal `created ` with
  nothing after it; both lines now say `no creation date`. Two more cases pin what the
  offboarding step relies on: with the record gone, the daily run keeps a young or undated
  account, and `--subject` removes it. (3) `box-duties.sh`'s header and its duty's description,
  the header of `a-duty-the-gate-used-to-do.unit.test.ts`, the comment on
  `MEMBER_REMOVED_ACTION` in `members.ts`, and `idp-strays.sh`'s `db()` comment (two columns
  now) said the old rule; they say this one. 0139's §3 T6 and its Status bullet still say the
  owner decides: this branch changes only 0139's T6 row, and the branch that adds 0139's Status
  entry today carries the rest. (4) The owner's words are quoted as written, *"Samen number of
  days"*; *"7 days"* is the option the owner chose when asked the same as which rule.
  `an-account-nobody-let-in`: 90 cases, the two line cases red on the unfixed script; six
  mutations each red: a removed member's account needing a creation date (2 red), an undated one
  kept as undated before the removal is weighed (3), the listing's or the removal's empty date
  back (1 each), `--subject` held to the age rule (4), and the 30 days from creation applied to a
  removed member (3).
- **Unverified, as before:** nothing has called a real Zitadel, and live's timer has not run it.

**2026-09-29, morning: 20 a day is the owner's number (T8 (b)).** Asked whether the strays duty's
cap stands, the owner answered *"Yes"*. `--at-most 20` in `box-duties.sh` was this session's
number; it is now the owner's.

**2026-09-29, later: T8's fix reviewed, four minor findings, three fixed and one said (0131 §6,
group M3)**, not merged, on the same branch, a second commit.

- **A role at the provider is read as the provider counts it.** The memberships and grants
  searches read only `result`, so an answer that counted a role and listed it under another name,
  or not at all, read as "no role" and the account was removed. They have met stand-ins only, so
  a shape mismatch is the likely failure. The script now takes the larger of the list's length
  and `details.totalResult`, and refuses an answer whose list is not a list, whose count is not a
  number, or that counts roles and has no list. A refusal names the answer's fields, and no longer
  says "not JSON" when `result` is an object.
- **The Team page's record names the row it deleted.** It named the subject, role and status the
  route read first. An invitee's first sign-in (`claimRequestedMembership`, `auth.ts`) turns that
  same row from a `pending:` placeholder into their subject; between the read and the delete, the
  record said `pending:…`, and the strays duty would have weighed the person's account as one
  nobody let in. The detail now comes from the delete's own `RETURNING`.
- **The listing refuses a count below the accounts already given.** `"totalResult":"0"` beside a
  full page read as the last page and exited 0, and the accounts past it were never weighed.
- **Said, not guarded: a reset that brings the operator row back first.** Live's database reset or
  restored while the identity provider keeps its accounts, with *Become the operator* done first,
  names the operator and none of the testers, and every tester older than 30 days goes, up to 20 a
  day. The runbook's *Sign-in accounts nobody let in* now says to turn the daily duties off before
  such a reset and on again once the members are back, and the duty row in
  `docs/managed-bring-up.md` points there. The optional guard (refuse `--remove` when the database
  names nobody let in besides its operators) was not built: after every tester's organisation is
  erased, at *Tenant offboarding* or the alpha's end, the database says the same thing, and
  removing those accounts is what the duty is for. The script's header and the runbook no longer
  say the operator check covers a wrongly restored database.
- **Proved by** 8 new cases in `scripts/an-account-nobody-let-in.unit.test.ts` (64 in all, the 8
  red on the first commit's script) and 1 in
  `apps/api/src/routes/tenants/a-member-removed-is-recorded.unit.test.ts` (5 in all, red on the
  first commit's route; the invitee's sign-in runs between the route's read and its delete). All 9
  mutations were caught, among them `|| die` in the role count read as `|| n=0`, which the first
  commit's 56 cases let through.

**2026-09-29: T8 reviewed and fixed: an account that was let in is kept, and nothing is removed
while the database names nobody (0131 §6, group M3)**, not merged, on branch
`claude/ownpace-public-readiness-y7orc6-accounts-kept-that-were-let-in`. A review of #1344 and
#1345 found two major defects and two minor ones; each is fixed, guard first.

- **A member removed since keeps their account.** The Team page's removal
  (`DELETE /api/tenants/:tenantId/members/:memberId`, `members.ts`) deleted the member row and
  recorded nothing. The daily run then took that person's used account for one nobody let in, as
  soon as it was older than 30 days. That removes more than privacy §9's row allows (*"that we
  never let in"*) and more than the owner's *"unused, yes"* (open question 6). The removal now
  writes `audit_log` `member.removed` in the same transaction as the delete, as `operator.sh
  leave` already did. The row holds the subject in `detail.userId`, the member row's id, role and
  status, and `via: 'the Team page'`, and no address. The script keeps every subject so recorded.
  It reads them at the machine on the owner's connection (`psql` as `POSTGRES_USER` in the `-db`
  container), because `audit_log` forces row security and `app_user` sees one organisation at a
  time. What finally becomes of such an account is the owner's to decide (open question 13). Until
  then it is kept. A purge deletes the organisation's audit rows, so after an erasure the account
  goes as *Tenant offboarding* says.
- **Nothing is removed while the database names nobody.** `--remove` and `--subject … --remove`
  now refuse when `platform_operator` has no row, before the provider is asked anything. Live has
  one from *Become the operator* on. In the review's stand-in, an empty database beside a provider
  holding three testers lost all three, and `--at-most 20` did not stop it. Listing on a fresh
  stack still works, and says why `--remove` would refuse. The test that asserted the opposite now
  covers listing only.
- **Only our own organisation's accounts are weighed.** The script reads
  `GET /management/v1/orgs/me` and leaves alone any account whose `details.resourceOwner` differs,
  as step 1 of the procedure (§3) always said the listing reads. A listing that names no
  organisation for an account is refused. Each account it would list is asked for a membership
  (`POST /management/v1/users/{id}/memberships/_search`) and a user grant
  (`POST /management/v1/users/grants/_search`). An account with either is left alone, and a search
  that fails refuses.
- **The listing is read to its end, or the run refuses.** A page with accounts and no count, or an
  empty page before the count is reached, used to end the listing early and exit 0.
- **Kept from #1344 and #1345:** `--at-most 20`, the strangers check, and the token in a file.
- **Proved by** `scripts/an-account-nobody-let-in.unit.test.ts` (56 cases, 21 of them red on
  main's script) and `apps/api/src/routes/tenants/a-member-removed-is-recorded.unit.test.ts` (4
  cases on PGlite as `app_user`, 3 of them red on main's route). The API cases include the
  removal and its record in one transaction, and the script's own statement run on the owner's
  connection. All 16 mutations were caught. They include each fix reverted on its own, the audit
  row not written or written in a transaction of its own, the removal record not read,
  `--at-most` dropped, and the operator check skipped for `--subject … --remove`.
- **Unverified, as before:** nothing has called a real Zitadel. The three new provider calls have
  met stand-ins only. Run the script once on the OTA instance without `--remove` and read what it
  lists before live's timer runs it.

**2026-09-28, night, later: T8 (b) built, the accounts removed every day on live (0131 §6, group
M3, before its step 7)**, merged as #1345 (`a4885a5`) on 2026-09-29.

- **Built.** `box-duties.sh` has a sixth duty, `strays`: `idp-strays.sh --remove --at-most 20`,
  after the token's clock, so it asks with a live token. `--at-most N` is new in the script: more
  than N at once removes none and fails, so a day with more strays than a day brings (a wave of
  registrations, or a fault that makes everybody look like one) waits for a person to look. 20 was
  a number of this session's; the owner kept it on 2026-09-29 (*"Yes"*). The service's `TimeoutStartSec` grows
  from 110 to 130 minutes, for six duties of at most 20 minutes each, and the timer's window
  check still holds (the next nightly firing is ten hours after the timer).
- **Proved** by the script's guard (35 cases now: `--at-most` refuses above its number, removes
  up to it, and refuses a number that is not one before any call) and the duties' guard
  (`a-duty-the-gate-used-to-do`: six duties, in order, each named when it fails, and a new check
  that `TimeoutStartSec` covers every duty at its longest).
- **Owner steps once merged,** on live: copy the two units again and reload, as *Live's daily
  duties* in `docs/managed-bring-up.md` installs them (the unit changed), and run
  `./deploy/compose/idp-strays.sh` once by hand, to see what the first daily run will remove.
  `site/legal/README.md` now says the script is built; privacy §9's row still waits for live's
  first run.

**2026-09-28, night: T8 (a) built, the script for accounts nobody let in (0131 §6, group M3,
before its step 7)**, merged as #1344 (`0bcbc25`) on 2026-09-29.

- **Built.** `deploy/compose/idp-strays.sh` lists the accounts at the stack's identity provider
  that match all five conditions of T8's rule (§3), and removes them with `--remove`.
  `--subject <sub> --remove` removes one account at any age, for the runbook's *Tenant
  offboarding*, and refuses while the subject is still a member anywhere, an operator, or holds
  an open request or invitation. The provider's own members (the first human, the organisation's
  managers) are never listed, nor is a machine user, nor an account whose creation date it cannot
  read. The runbook gains *Sign-in accounts nobody let in* and the offboarding step.
- **What makes it refuse, removing nothing:** a database read that fails, a listing in a shape it
  does not know, a token the provider refuses or cannot be read, an instance with no members, and
  a database that names people none of whom has an account at this provider. Each would make
  everybody look like a stranger. A removal's line names the account's id, never its address,
  so a log of a daily run keeps no address of an account it removed.
- **Proved** by `scripts/an-account-nobody-let-in.unit.test.ts` (28 cases, `docker` and `curl`
  stubbed), which fails on today's code; 29 of 29 mutations caught, among them the refusal's
  precedence and the case of an address on either side.
- **Left of T8:** (b), `--remove` among live's daily duties, which the owner chose (above, in
  §3). Until it lands, the owner runs the script by hand, and privacy §9's 30 days wait for it
  (`site/legal/README.md`). Unverified as before: whether removing a user also removes the
  personal data in its earlier events at the provider.

**2026-09-28, evening: open question 6 answered, and T8's rule completed.** Asked in 0139 whether
30 days is the period for accounts nobody let in, the owner answered: *"30 days is ok, but those
are free no further used accounts?"* Privacy 1.2's §9 carries it, in the drafts on draft PR
#1317; `site/legal/README.md` answers the owner's question (unused, yes; free-tier, no). T8's rule
did not spare an address with an open invitation, so a person granted after registering who had
not yet signed in to the app would have been removed at day 30; it now has a fifth condition for
that, and step 2 reads the invited addresses. T8 is still not built. Until it is, either the owner
removes such accounts by hand in the console, or privacy §9's row waits; the owner chooses.

**2026-09-28, afternoon: v4.19.2 merged, and the owner signed in on it.** The pin merged in #1292
(`73d94eb`).

- **The owner's sign-in on the OTA instance,** after E2E (managed) #210 had applied v4.19.2 there:
  *"signing with an account still works in the app.ota.ownpace.eu"*.
- **The watch's first run on GitHub,** started by hand on `main` after the merge: *"identity
  provider: pinned v4.19.2, newest release v4.19.2: current"*, and *"issue: untouched"*. It had
  never run on GitHub before, so no issue had been opened, and none needed closing.

**2026-09-28, midday: the pin moves to v4.19.2 (open question 12).** In #1292. The owner, asked
about v4.19.2: *"v4.19.2: how do i make the dump? Can you give script i can use more often? since i
need it for each update"*. The script merged in #1289 (`d4a0a9b`).

- **What moves.** `managed.yml` pins `ghcr.io/zitadel/zitadel:v4.19.2`, the patch after v4.19.1.
  Its three security fixes are in nothing this stack switches on (open question 12). It adds no
  setup step, so the schema moves no further than v4.19.1 did.
- **Re-read at v4.19.2, against the tag:** the defaults still ship `LoginV2.Required: true`.
  `zitadel ready`, the admin SMTP and notification handlers and the API definitions are
  unchanged. `setup-zitadel.sh` never calls the events API whose order changed.
- **The route, as for v4.19.1, taken.** The owner dumped the OTA instance's `zitadel` database
  with `deploy/compose/dump-idp.sh` first: *"i did the dump by using dump.idp.sh"*. Then E2E
  (managed) #210 on the branch passed, 2026-09-28 from 11:20 to 11:39 UTC, and applied v4.19.2
  to the OTA instance. Live takes it from a tag.
- **The watch.** Its issue closes on its next run once this merges, since the pin is then the
  newest release.

**2026-09-28: the dump before an upgrade, by script (T7, *Before an upgrade*).** Merged in #1289
(`d4a0a9b`). The dump before
v4.19.1 was four commands pasted from a chat. The owner asked the same day, with open question 12
in view: *"Can you give script i can use more often? since i need it for each update"*.

- **`deploy/compose/dump-idp.sh`**, run in the stack's own checkout, dumps that stack's provider
  database (`pg_dump --format=custom`) and the server's roles into `~/ownpace-dumps/<project>/`,
  readable by the owner alone. Nothing is overwritten.
- **It keeps only a dump that reads back**, through the server's own `pg_restore --list`, with
  entries. An empty or unreadable one leaves nothing behind.
- **A note beside them** names the image that was running, the pin, the entry count, and a
  fingerprint of the master key the dump needs, never the key. It also gives the way back with
  the exact file names.
- **The way back was rehearsed** on a scratch Postgres 16 against a simulated upgrade: a new
  column, a new table and a new row. The note's own restore command, pasted, dropped and recreated
  the database as dumped, with its owner and grants. On the same server the roles are not
  restored, since that would set the provider's database password back to the dumped one.
- **It changes nothing on the stack**, and its guard, `a-way-back-before-every-upgrade`, holds
  that every `docker` call it makes is a read. The runbook's *Backup & restore* and the pin
  watch's issue name it.

**2026-09-28: T7 (b), the weekly watch, built; its first run found v4.19.2 (open question 12).**
On branch `claude/mailbox-sync-errors-c2xsw2-a-pin-that-knows-it-is-behind`, not merged. The pin's
move to v4.19.1 merged first, in #1285 (`f839929`).

- **What it compares.** `scripts/idp-pin-watch.mjs` reads the pin from `managed.yml`, its one
  `image:` line for the provider, and upstream's newest release of the same major from
  `git ls-remote`, with no token. Tags are ordered by their numbers. A pre-release and another
  major are not releases of it, and an empty list is an error, never "current".
- **The one issue.** It is opened while the pin is behind. A newer release updates it and says so
  in a comment, since an edit notifies nobody. A week with nothing new writes nothing, and the
  issue is closed when the pin catches up. Its body gives the route: a dump by hand first, by the
  runbook's recipe, then its own PR, the gate, and live from a tag. It opens no pull request.
- **When.** `.github/workflows/idp-pin-watch.yml`, Mondays at 06:23 UTC and on demand, on a
  GitHub-hosted runner, with `contents: read` and `issues: write` and nothing else.
- **Proved by** its guard, `a-pin-that-knows-it-is-behind`, 19 cases, and 25 mutations, all
  killed. `docs/testing.md` and `SECURITY.md` name it.
- **Its first run, by hand before it merged:** pinned v4.17.3, which `main` still held then, newest
  release **v4.19.2**. Upstream tagged v4.19.2 on 2026-09-28 at 04:24 UTC, after this plan's first
  read. Read commit by commit, it holds three security fixes, none in what this stack switches on,
  and adds no setup step (open question 12).

**2026-09-28, morning: the pin moves to v4.19.1 (open question 11: go), and three more answers.**
The owner ran open question 11's two hand steps on the OTA machine first:

- **Nobody used the hole there.** The renames the OTA instance holds, `user.username.changed`: **0
  rows**.
- **A way back.** The OTA instance's `zitadel` database, dumped by hand in the custom format and
  read back with `pg_restore --list` (699 entries), with the server's roles, and the stack's `.env`
  kept beside them, since the dump cannot be read without its `ZITADEL_MASTERKEY`.

Then, in the owner's words, *"dump done"*. `managed.yml` moves to
`ghcr.io/zitadel/zitadel:v4.19.1`, on branch `claude/mailbox-sync-errors-c2xsw2-a-rename-nobody-can-make`,
not merged. The gate run on the branch applies it to the OTA instance, whose schema then moves one
way (setup steps 76 to 79); live starts on it. The three facts `managed.yml` pins about the
provider were re-read at v4.19.1.

- **Open question 5, the watch:** *"a+b, 7 days"*. (a) The owner watches `zitadel/zitadel`'s
  releases and security alerts on GitHub. (b) A weekly job compares the pin with the newest `v4`
  tag and keeps one issue open while they differ; it is built next, with T7's guard. A security
  release is applied within seven days.
- **T0, the owner's sign-in:** *"yes, worked on current running version '1353f06'"*, on the OTA
  instance after E2E (managed) #203 closed the organisation form and turned the project check on.

**2026-09-28: T7's first read, the three releases after the pin (0131 §6, group M7, step 4's
first half).** Read in upstream's repository, commit by commit: v4.18.0 (2026-09-21), v4.19.0 and
v4.19.1 (both 2026-09-23), 13 commits after v4.17.3 (2026-09-04). Nothing was run.

- **One security fix, in login v1, which both instances serve.** `LoginV2.Required` is `false` in
  `managed.yml`. v4.18.0 carries GHSA-4hgj-wm6c-q7p2: login v1's change-username handler renamed
  the account a sign-in flow had bound, without checking that the flow had reached the
  change-username step. A flow binds an account as soon as a login name is typed. So anybody who
  could open the sign-in page could rename any account, an instance administrator's included,
  without its password. The fix gates the handler on that step
  (`internal/api/ui/login/username_change_handler.go`). The advisory before it, GHSA-738m-7888-jfv8,
  is fixed in the pin already.
- **Nothing else touches what the stack calls.** Between v4.17.3 and v4.19.1, none of these
  changed:
  - the API definitions (`proto/`);
  - the notification, admin, management and restriction code `setup-zitadel.sh` relies on;
  - the OIDC endpoints, or the external providers, the GitHub one of open question 10 included.

  The defaults file gains one telemetry setting, off. The two `apps/login` changes are login v2's,
  which this stack does not run. The rest: projections no longer skip events, unique constraints
  gain owners, pool metrics and a hardening guide.
- **An upgrade migrates the schema one way.** v4.19.1 brings four new setup steps, 76 to 79, run at
  start-up: an index for login equality, event positions stamped at insert, owners on unique
  constraints, and their backfill. v4.19.1 rather than v4.18.0, because it fixes v4.19.0's
  backfill step. So T7's *Before an upgrade* holds: the `zitadel` database is dumped first.
- **What it means today.** The OTA instance answers on the internet with the hole open, and live
  does not run yet. On the OTA instance, anybody can rename the owner's account or the demo's. A
  renamed account's owner no longer signs in with the old name, until an administrator changes it
  back. Whether anybody did can be read in the provider's own events: each rename is a
  `user.username.changed` event, with its time and its editor (the query is under open question
  11). Nothing of ours stands in front of the provider to refuse the one route,
  `POST /ui/login/username/change`: its public name reaches it through NetBird.
- **The upgrade is the owner's call**, as 0119 §3 item 2 had it for the last one: its own PR,
  proven by the gate on the OTA instance, and live from a tag. Open question 11 asks for it now,
  ahead of open question 5's watch.

**2026-09-27, night: T6 (a), the page's languages, built (0131 §6, group M7, step 3)** on branch
`claude/mailbox-sync-errors-c2xsw2-a-sign-in-page-in-our-own-words`, not merged, after T1 to T3.
The mails and the brand, T6's other halves, are not in it.

- **Dutch and English, and no other.** `setup-zitadel.sh` writes the instance restriction
  `allowedLanguages: {list: ["nl","en"]}` when it differs, and reads it back.
- **The default from `.env`.** `ZITADEL_DEFAULT_LANGUAGE`, `nl` or `en`, is set when it differs
  and read back. `nl` belongs in live's `.env`. Empty keeps the instance's own default. Any other
  value stops the run before anything is written, and so does an empty one when the current
  default is neither `nl` nor `en`, because the list could not then be written.
- **In that order, read in Zitadel's source at v4.17.3** (`internal/command`): it refuses a default
  the allowed list leaves out, a list that leaves out the default, and a default set to the value
  it already has (NotChanged). So the default goes first, then the list, and neither is sent when
  it is already right. `managed.yml` is not changed. The script relies on the API call, as §3
  says, and a fresh instance gets both on its first bring-up.
- **The summary** prints the two languages and the default. The env example and the bring-up
  guide's 8b name the setting.
- **Proved.** `scripts/a-sign-in-page-in-our-own-words.unit.test.ts`, 9 cases, with a stand-in
  provider that refuses what Zitadel refuses:
  - a fresh instance gets `nl` first, then the list;
  - an empty setting keeps the default and still sets the list;
  - nothing is written when both are right, whatever the list's order;
  - the default moves between the two without touching the list;
  - `de` stops the run before any write, and so does an empty setting over a `de` default;
  - a list or a default that does not take stops the run, naming it;
  - the bring-up sets them on every run, after the form is closed, and its summary says so.
- **Left for the owner (§3):** once on live's instance, that a Dutch browser gets the Dutch page.

**2026-09-27, night: T3 (a) built (0131 §6, group M7, step 2)** on branch
`claude/mailbox-sync-errors-c2xsw2-one-organisation-counted`, not merged, after T1 and T2.

- **Every run of `setup-zitadel.sh` counts the organisations**, once the form is closed:
  `POST /admin/v1/orgs/_search`, reading `details.totalResult`, which proto3 JSON writes as a string.
  - One is said plainly, and the closing summary carries the number.
  - More than one is a loud warning. It says to stop granting until it is checked, and points at
    this task's steps. The run goes on: whoever runs the instance may create a second
    organisation on purpose (§3).
  - It gives the number only, never a name or a domain, because the gate's log is public.
- **So the OTA instance is counted every night** by the gate's own run, as §3 proposed, with no job
  of its own. Live's daily count is 0132 T7's (R7's), read-only.
- **Proved.** `scripts/one-organisation-counted.unit.test.ts`, 6 cases, the script's own functions
  run in bash against a stand-in provider:
  - the number is read as the provider writes it;
  - one is said plainly;
  - two warn, say what to do, and let the run go on, and so does an answer with no count;
  - neither organisation's name nor its domain is printed;
  - the count runs after the form is closed, and the summary carries it.

  5 of the 6 fail without the change. The sixth, that no name is printed, holds when nothing is
  counted.

**2026-09-27, late: T1 and T2 built (0131 §6, group M7, step 1)** on branch
`claude/mailbox-sync-errors-c2xsw2-an-organisation-a-stranger-could-found`, not merged. T0, the
owner's hand step and read-backs on each instance, stays the owner's. Once this merges, every
bring-up sets both settings and reads them back, and the nightly gate does so on the OTA instance.

- **Public organisation registration off (T1).**
  - `managed.yml` sets `ZITADEL_DEFAULTINSTANCE_RESTRICTIONS_DISALLOWPUBLICORGREGISTRATION: "true"`,
    which a fresh instance reads once, at its first init. Live's instance never serves the form if
    the tag it is first brought up from carries this.
  - `setup-zitadel.sh` reads `GET /admin/v1/restrictions`. Only when the setting is not already
    true does it send `{"disallowPublicOrgRegistration":true}`, the one field, so T6's allowed
    languages are left alone. It reads the setting back, and stops with the `curl` lines that set
    it by hand when it did not take (`close_public_org_registration`).
  - The smoke fetches `/ui/login/register/org` from the outside, beside the login page it already
    fetches, and fails unless it answers 404.
  - The *"NOT AN OPEN DOOR"* and *"ONE organisation"* paragraphs in `setup-zitadel.sh` name what
    makes them true, and 0095 has a dated line that points here. `docs/managed-bring-up.md` names
    the two settings under 8b.
- **The project admits its own organisation only (T2).**
  - A new project is created with `hasProjectCheck:true`.
  - For an existing one, the script reads the project. When the check is off, it sends the name
    and the other three settings copied from that read, with the check on, because the update
    takes them all from the body. It reads the check back and stops when it did not take
    (`admit_own_organisation_only`).
- **Proved.**
  - `scripts/an-organisation-a-stranger-could-found.unit.test.ts`, 6 cases, the script's own
    functions run in bash against a stand-in for the provider: an open instance is closed with
    the one field and read back, a closed one is not written, a write that does not take stops
    the run, the block runs before `.env` is written, `managed.yml` sets the first-init value,
    and the smoke fails unless the page answers 404.
  - `scripts/a-project-for-one-organisation.unit.test.ts`, 6 cases, the same way: the create body
    carries the check; an existing project is updated with its other settings copied, including
    a labelling setting it had, and read back; one with the check is not written; an update that
    does not take stops the run; the check runs once the project is known.
- **Seen on the OTA instance, by E2E (managed) #203 on this branch (2026-09-27).** The run's own
  lines say what it found and did:
  - *"it admits users of every organisation: turning the project check on"*, then *"it now admits
    its own organisation only"*;
  - *"anybody who can load the sign-in page can found an organisation here: closing that"*, then
    *"closed: the form that founds one now answers 404"*;
  - the smoke: *"the form that founds an organisation is not served (404)"*. Its people, created
    with `POST /v2/users/human` and no organisation named, signed in through the check, as §3
    expected. The run passed.

  So the OTA instance served the form and admitted every organisation until that run, and has
  both settings since, read back. What T0 still asks there is the owner's own sign-in, once.

**2026-09-24: opened from the owner's answers.** The readiness review of 2026-09-23 read the
identity provider that testers were then to sign in to, Zitadel `v4.17.3` at `id.ota.ownpace.eu`.
Where a public test needs a door closed, it still has upstream's default. The worst case is a
chain of three defaults. Anybody can found an organisation of their own there. An organisation's
owner can create an account whose address the provider calls verified, without any mail being
sent. And the Ownpace project accepts users from every organisation. Ownpace binds a granted
organisation, and an invitation, to a verified address. So the chain ends inside somebody else's
organisation (§1). The owner reported that that instance holds no other organisation, and asked
for advice (§2). The advice is in §4: close public organisation registration and turn on the
project check before the first invitation. Both are settings at the identity provider, not
product code.
The owner can apply them by hand today (T0), and the bring-up then keeps them in place (T1, T2).
The rest of the plan hardens the same page for the weeks of the alpha: T3 counts the
organisations again, T4 adds second factors and a lockout, T5 adds the legal links, T6 puts the
page in Dutch and English in Ownpace's own words, T7 watches the pinned version, and T8 deals
with accounts nobody let in.

Nothing of this plan is built. Three small pieces it relies on were fixed in #1137, merged
2026-09-24, and are on `main`: the identity provider's mail login (`setup-zitadel.sh` creates the
mail provider with `SMTP_USER` and `SMTP_PASSWORD`), which belongs to 0133; the `zitadel`
database in the runbook's backup recipe, which belongs to 0134 and which T7 relies on; and the
wording in `SECURITY.md` that names what Dependabot is told to leave alone (T7).

**2026-09-24, later: the owner chose ownpace-live beside ownpace-managed (0132 D-new), and #1137 merged.**
Testers sign in at live's own identity provider at `id.ownpace.eu` (0132 T1d), which starts
fresh, so T1 and T2 must be in place there before its first invitation: from its first start if
the tag it is first brought up from carries them, otherwise by T0; the same hardening is applied
to the OTA instance too, and the owner's count of one organisation (D1) covers that instance only
(D7). T7 no longer rests on a paused gate, because the gate keeps proving upgrades on the OTA
stack before a tag carries them to live.

Names used from here on: **live** is the identity provider of `ownpace-live`, at `id.ownpace.eu`;
**the OTA instance** is the one of `ownpace-managed`, at `id.ota.ownpace.eu`. Where D1 below says
"the live identity provider", it was asked before D7 and means the OTA instance.

| Task | Status | Notes |
|---|---|---|
| T0 The owner applies T1 and T2 by hand, on each instance, and reads both back | ⏳ **Owner** (D2, D7) for live, where on 2026-10-29 the registration page answered 404 from outside and the restrictions' read-back was not run (Status, 2026-10-31); on the OTA instance ✅ both set and read back by E2E (managed) #203 on 2026-09-27, and the owner's sign-in checked 2026-09-28 on `1353f06` | §3 and §4. The OTA instance now. Live before its first invitation and before 0133 T3; if live's first tag carries T1 and T2, only the read-backs are left there. Minutes each, and no deploy. |
| T1 Public organisation registration off | ✅ **done** in #1261, merged 2026-09-28 (`3be0ef03`): `managed.yml` for a fresh instance, `setup-zitadel.sh` for an existing one, read back, and the smoke asks the page; in place on live before its first invitation (D2, D7); the outside probe asks live's page and fails unless it answers 404 ✅ **merged** as #1753 on 2026-10-31 (`d669141d`), and ✅ **passed** in its first dispatch since, run 42448301600 of 2026-11-08: 404 (Status, 2026-11-08, later; *was:* not yet dispatched since (Status, 2026-11-01, later); 🔨 built 2026-10-31 on branch `claude/ownpace-public-readiness-y7orc6-exposure-probe-registration`, not merged) — *was:* 🔨 **Built 2026-09-27, not merged**; 📋 **Proposed** | §3. The instance restriction `disallowPublicOrgRegistration`, set by `setup-zitadel.sh` and read back, and set by `managed.yml` for a fresh instance, which live's is. |
| T2 The project admits its own organisation only | ✅ **done** in #1261, merged 2026-09-28 (`3be0ef03`): created with the check, an existing project updated and read back; in place on live before its first invitation (D2, D7) — *was:* 🔨 **Built 2026-09-27, not merged**; 📋 **Proposed** | §3. `hasProjectCheck` on the Ownpace project, set at creation and on an existing project, and read back. Live's project is created at its first bring-up. This sits beside `tenant_member`, not in its place. |
| T3 One organisation, recorded and counted again | 📋 **Decided 2026-09-24** (D1) for the record; (a) the count on every run of `setup-zitadel.sh` ✅ **done** in #1272, merged 2026-09-28 (`3408c143`); live's daily count is 0132 T7's; live's count on 2026-10-29: 1, by `setup-zitadel.sh --count-organisations` (Status, 2026-10-31); the count after T0 waits for T0's read-back — *was:* (a) 🔨 built 2026-09-27, not merged; the count 📋 **Proposed** | §3. The owner's answer covers the OTA instance; live's starts with one. The count is per instance: a count anybody can repeat, a line in the bring-up's summary, daily on live by 0132 T7, nightly on the OTA instance by the gate's own run of `setup-zitadel.sh`. |
| T4 Second factors for the accounts that hold the keys, and a lockout | (a) the enrolment ⏳ **Owner**, live first; (b) the lockout at 10 wrong passwords ✅ **merged** as #1612 on 2026-10-17 (`780b0fdd`; *was:* built on branch `claude/ownpace-public-readiness-y7orc6-the-owners-sign-in-answers`, not merged) (open question 3, the owner: *"The lockout limit: I proposed 10 wrong passwords."*): `setup-zitadel.sh` writes it when it differs, the codes' limit copied back, and reads it back on the instance and the organisation, `managed.yml` gives a fresh instance the same; ten wrong codes lock too since 2026-12-24 (Status); the unknown login names stay open; (c) the second factor policy ✅ **decided 2026-10-17 and merged** in #1612 (open question 2, (c): offered, not forced): `forceMfa` and `forceMfaLocalOnly` false and TOTP and U2F allowed, written when they differ and read back on every run; (b) and (c) run against a real instance: the OTA one in E2E (managed) run 41264284343 (2026-11-01, 02:18 UTC), and every deploy of live runs the same script (Status, 2026-11-01; *was:* same branch, not merged; neither yet run against a real instance) — *was:* ⏳ **Owner** for the enrolment; 📋 **Proposed** for the lockout and forced MFA | §3. The first human and every operator, on each instance, live first; the machine user cannot have one and relies on its token's short life. A lockout threshold. Whether a second factor is forced is open question 2. |
| T5 Privacy and terms links on the registration and sign-in pages | ✅ **done** in #1440, merged 2026-10-04 (`cd318823`), with 0139 T4 (the owner, 2026-10-03, asked whether this change sets the sign-in page's links too: *"Yes, include it"*): `setup-zitadel.sh` writes the instance privacy policy's `tosLink` and `privacyLink`, the Dutch terms and privacy pages on the site `VITE_LEGAL_SITE_URL` names (empty: the production site), copies the other five fields back, and reads both links back on the instance and on the project's organisation; `managed.yml` sets them for a fresh instance; always shown, also before the texts are published (the owner: *"Always shown"*); `scripts/a-notice-before-a-password.unit.test.ts`; not yet run against a real instance — *was:* 🔨 **Built 2026-10-03** with 0139 T4 on branch `claude/ownpace-public-readiness-y7orc6-a-notice-where-data-is-collected`, **not merged**; 📋 **Proposed**; lands with 0139's publication (D5) | §3. The instance privacy policy, from `.env`, read back. Live's first. |
| T6 Dutch and English, in Ownpace's own words | 📋 **Decided 2026-09-24** (D4) for the languages, and (a) the languages ✅ **done** in #1286, merged 2026-09-28 (`a0897c0`); (b) the mails ✅ **done** in #1604, merged 2026-10-16 (`664dbbba`): the init (after registering), verifyemail and passwordreset mails in `nl` and `en`, from `deploy/compose/sign-in-mails.json`, naming `VITE_SUPPORT_EMAIL` (empty: `support@ownpace.eu`), written by `setup-zitadel.sh` when they differ, read back, never fatal; (c) the other mails ✅ **merged** as #1611 on 2026-10-16 (`2493d81c`): password_change and passwordless_registration, the other five left with a reason; written on the OTA instance by E2E (managed) run 41264284343 (2026-11-01, 02:18 UTC) and by every deploy of live (Status, 2026-11-01; *was:* 🔨 built 2026-10-16, not merged, on branch `claude/ownpace-public-readiness-y7orc6-the-other-sign-in-mails`; neither yet run against a real instance); 📋 **Proposed** for the brand's label policy and logo, live's organisation name built in #1612 (open question 8) | §3. Only `nl` and `en` allowed, a default from `.env`, and the verification and reset mails rewritten. Logo, colours and the organisation's name follow; live's fresh instance can carry the name from its first start. |
| T7 A watch on the pinned identity provider | ✅ **the pin moved to v4.19.1** in #1285, merged 2026-09-28 (`f839929`) (open question 11: go); the watch 📋 **decided 2026-09-28**: (a) the owner's GitHub subscription and (b) a weekly job, seven days (open question 5); (b) ✅ **done** in #1288, merged 2026-09-28 (`07dd8ff`); its first run found v4.19.2 (open question 12); the pin ✅ **moved to v4.19.2** in #1292, 2026-09-28, after the owner's dump with `dump-idp.sh`; E2E (managed) #210 applied it to the OTA instance (open question 12: go); ✅ **moved to v4.19.4** in #1528, merged 2026-10-05 (`502c52f`), after the owner's dump; ✅ **moved to v4.19.5** in #1651, merged 2026-10-22 (`721c6ea8`) (three security fixes, issue #1643), after the owner's dump of 2026-10-22; E2E (managed) #274 applied it to the OTA instance; ✅ **moved to v4.20.0** in #1680, merged 2026-10-25 (`359f8e96`) (the Go 1.26.10 build, issue #1643; T7's seven days to 2026-10-29), after the owner's dump on v4.19.5 and E2E (managed) #277 on the branch, before alpha.2's counted nights; live runs it since the owner's deploy of alpha.2, before 2026-10-29; ✅ **v4.20.1** in #1829, for alpha.6 on the owner's yes of 2026-11-07, after the owner's dump on v4.20.0 and E2E (managed) run 42331851832 on the branch (2026-11-06: no advisory, no setup step; Status, 2026-11-06 and 2026-11-07); live takes it from alpha.6's tag; ✅ **v4.20.2** in #1877, merged 2026-11-13 (`c1db4c6a`), a security fix (go-jose 4.1.7 for CVE-2026-116587, which the branch's image scan no longer reads; T7's seven days to 2026-11-16), after the owner's dump on v4.20.1 (the set `20261113T061939Z`, 701 entries) and E2E (managed) run 43378243641 on the branch; live never ran it: on 2026-11-14 alpha.8's deploy moved live from v4.20.1 to v4.20.3, which carries its fix (Status, 2026-11-14); ✅ **v4.20.3** in #1897, merged 2026-11-14 (`0b870941`), eight fixes that read as security fixes, two of them on paths people here take, login v1's authorization code and the host handling every request passes (upstream's advisories unread; T7's seven days to 2026-11-20 at 11:55 UTC, at the earliest reading), for alpha.8 on the owner's *"A"*, after the owner's dump on v4.20.2 (the set `20261114T040734Z`, 701 entries), E2E (managed) run 43559644844 on the branch and the owner's hand check of a login v1 sign-in and a forgot-password mail on the OTA stack (Status, 2026-11-13); live runs it since the owner's deploy of alpha.8 on 2026-11-14 at 15:05:12 UTC, from v4.20.1 in one step, inside v4.20.2's seven days, live's own dump on v4.20.1 in the copy before that update (Status, 2026-11-14), deleted with that copy by hand on 2026-11-18 before alpha.11's deploy, whose take put a dump on v4.20.3 in the copy before alpha.11 (Status, 2026-11-18), itself deleted with that copy by hand on 2026-11-20 before alpha.12's deploy; the OTA stack's dump sets of 2026-10-25, 2026-11-13 and 2026-11-14 deleted by the owner the same day (Status, 2026-11-14, latest); ✅ **v4.20.4** in #1938, merged 2026-11-20 (`068182c6`), six commits, none read as a security fix in what runs here: PKCE by default for the Google, GitHub, GitLab and Azure AD providers, which live does not offer, and the password check bounded to the checks since the failed count was last reset (upstream's advisories unread; no setup step expected), on the owner's yes of 2026-11-18, taken inside its three-day floor (2026-11-20 at 13:38 UTC at the earliest) on the owner's word of 2026-11-19 (Status, 2026-11-19; T7's seven days not counted, since it is no security release), and v4.20.5 left, its one commit login v2's; after the owner's dump on v4.20.3 (the set `20261118T212415Z`, 701 entries), E2E (managed) run 44670840102 on the branch and the owner's hand check of a login v1 sign-in and a forgot-password mail on the OTA stack (the image scan on the branch reads it as v4.20.3; Status, 2026-11-19 and 2026-11-20); live runs it since the owner's deploy of alpha.12 on 2026-11-20 at 17:22:57 UTC, from v4.20.3 in one step, live's own dump on v4.20.3 in the copy before that update (Status, 2026-11-20, evening), itself deleted with that copy by hand on 2026-11-22 before alpha.14's deploy, whose take put a dump on v4.20.4 in the copy before alpha.14 (Status, 2026-11-22); `main`'s first scheduled E2E (managed) on v4.20.4, run 44731893238, was green on its second attempt on 2026-11-20, so the set could go, and the owner deleted it on 2026-11-29, by 14:56 UTC (Status, 2026-11-18, in the evening, 2026-11-20, evening, and 2026-11-29) — *was:* 📋 **Proposed**; the three releases after the pin read 2026-09-28: v4.18.0 fixes GHSA-4hgj-wm6c-q7p2 in login v1, which this stack serves (open question 11) | §3. Read the three newer releases now, choose a watch, set a response window, and take a dump before an upgrade. |
| T8 Accounts nobody let in, and erasure that reaches the identity provider | ✅ **(a) done** in #1344, merged 2026-09-29 (`0bcbc25`): `idp-strays.sh`, and the runbook's two steps; ✅ **(b) done** in #1345, merged 2026-09-29 (`a4885a5`): the daily run on live, the owner's choice (0139), once live's timer is installed, which is the owner's step (copy the units again and reload); the review ✅ **fixed 2026-09-29**, merged as #1367 (`c9826dc`): an account that was let in and removed since is kept (the Team page's removal records `member.removed`), `--remove` refuses while the database has no operator row, only our own organisation's accounts with no role at the provider are weighed, and the listing is read to its end or refused; its review ✅ **fixed 2026-09-29**, in the same merge: a role at the provider read as the provider counts it, the Team page's record naming the row it deleted, a count below the accounts given refused, and the runbook holding the duty after a reset that keeps the provider's accounts; a removed member's account 📋 **Decided 2026-09-29**, removed 7 days after the removal (open question 13: *"Samen number of days"*, then *"7 days"*), ✅ **done** in #1382, merged 2026-09-29 (`f1bf47de`), with privacy §9's row in both languages and its review's fixes of the same day: an account with no creation date held to its 7 days, and *Tenant offboarding* removing, at the purge, the account of a member removed less than 7 days before it — *was:* a removed member's account 🔨 built 2026-09-29 and its review fixed, not merged; the owner's (open question 13); the retention period 📋 **Decided 2026-09-28**, 30 days (open question 6), and the rule gains a fifth condition, an open invitation — *was:* 📋 **Proposed**; the retention period is the owner's (→ 0139) | §3. A retention rule, an operator script in `deploy/compose`, and a runbook step. |

## 1. What there is today

Each fact below was checked at the current checkout on 2026-09-24, and the ones #1137 touched
were checked again at `main` after it merged. Upstream facts were read in Zitadel's source at the
pinned tag, `v4.17.3`. None of this was exercised against a running instance: the OTA instance
was not called, and live's does not exist yet.

**Two instances, one recipe (D7).** Live's identity provider is brought up from the same
`managed.yml` and `setup-zitadel.sh` as the OTA instance, in a second compose project with its
own database, masterkey and provisioning token (0132 T1d). So everything below holds for live too,
from its first start, unless a task of this plan is in the tag live is first brought up from.

The review's findings this plan carries are `idp-public-org-registration-verified-email-takeover`,
`idp-no-mfa-no-lockout-privileged`, `idp-admin-consoles-exposure`,
`idp-registration-no-privacy-tos-links`, `idp-language-and-mail-copy`, `idp-branding-is-zitadel`,
`idp-zitadel-release-watch-gap`, `idp-security-md-dependabot-overclaim`,
`idp-orphan-accounts-no-deletion-path` and `legal-idp-identity-not-erased`. The review verified
`idp-language-and-mail-copy`, `idp-security-md-dependabot-overclaim` and
`idp-admin-consoles-exposure` only in part, and each is stated below as far as it holds.

### What the bring-up configures

- **The image.** `managed.yml` runs `ghcr.io/zitadel/zitadel:v4.17.3` as `ownpace-idp`, with the
  built-in login (v1, at `/ui/login`). Of the `ZITADEL_DEFAULTINSTANCE_*` values it sets exactly
  one, `FEATURES_LOGINV2_REQUIRED: "false"`, plus the first organisation's human and machine
  users (`ZITADEL_FIRSTINSTANCE_ORG_*`).
- **The project.** `setup-zitadel.sh` creates the project `Ownpace` with the body `{name:$n}` and
  nothing else. When the project already exists, the script says "found it" and changes nothing.
- **The login policy.** When its probe finds that the policy people resolve is not the described
  one, the script first deletes the first organisation's own login policy
  (`api_try DELETE /management/v1/policies/login`). It then writes the instance login policy with
  `allowRegister: true`, `allowUsernamePassword: true` and `allowExternalIdp` set by whether any
  sign-in provider is configured, and copies every other field back from the instance as it found
  it, including `forceMfa: (.forceMfa // false)`. So a setting made on the organisation's page
  does not survive a bring-up, and `docs/managed-bring-up.md` says so: *"an organisation-page
  toggle is undone by the next bring-up"*.
- **Nothing else.** A grep over `deploy/`, `scripts/` and `docs/managed-bring-up.md` finds none of
  `restrictions`, `register/org`, `hasProjectCheck`, `LOCKOUT`, `PRIVACYPOLICY`,
  `DEFAULTLANGUAGE`, `ALLOWEDLANGUAGES` or `LABELPOLICY`.

So the instance keeps upstream's defaults from `cmd/defaults.yaml` (and, for the first
instance's name, language and organisation, from `cmd/setup/steps.yaml`, which says the same):

- `DisallowPublicOrgRegistration` is empty, so `/ui/login/register/org` is served;
- `ForceMFA: false`;
- `MaxPasswordAttempts: 0` and `MaxOTPAttempts: 0`, which means no lockout;
- `IgnoreUnknownUsernames: false`, so the login page says whether a login name exists;
- `TOSLink`, `PrivacyLink`, `HelpLink` and `SupportEmail` are all empty;
- `DefaultLanguage: en`, and `AllowedLanguages` is empty, which allows every language upstream
  supports;
- `InstanceName: ZITADEL`, a first organisation named `ZITADEL`, and upstream's colours, logo and
  watermark.

**The repository's own comments assume the door is shut.** `setup-zitadel.sh`, above the
self-registration block, says *"THIS IS NOT AN OPEN DOOR"*. A few paragraphs later it says
*"This instance serves ONE organisation … and nothing creates a second"*. The mail block relaxes
the sender-domain policy because the instance is *"single-org"*. And 0095 says *"What A is *not*
is a security hole."* Each statement holds only while nobody founds a second organisation, and
nothing stops anybody from doing so.

### The chain the review described

Each link below was read in code. None was exercised.

1. **Anybody can found an organisation.** Upstream `register_org_handler.go` serves
   `/ui/login/register/org`. Its handler checks one thing, the instance restriction
   `DisallowPublicOrgRegistration`, and answers 404 (GET) or 409 (POST) when it is set. It does
   not look at the login policy's `allowRegister`. The repository never sets the restriction.
2. **The founder can create users.** The handler calls `SetUpOrg` with no roles, so the founder
   gets upstream's default, `ORG_OWNER` (`orgAdminRoles` in `org.go`). In `defaults.yaml`,
   `ORG_OWNER` includes `user.write`.
3. **A created user can have a verified address without any mail.** Upstream `user_human.go`
   records the address as verified when the creator says so (`if human.Email.Verified`). This
   repository's own smoke test does exactly that in the first organisation:
   `smoke-managed.sh` creates its people with `email:{email:$e,isVerified:true}`.
4. **The project accepts every organisation.** `projectRequired` in upstream `auth_request.go`
   returns early `if !project.HasProjectCheck || project.ResourceOwner == request.UserOrgID`.
   The project is created without the check (above). The token's audience is the project's id,
   which is the same for users of every organisation. That id is what the API checks:
   `verifyManagedToken` in `apps/api/src/middleware/auth.ts` verifies issuer, audience and the
   claims `sub` and `email`, and nothing about the organisation.
5. **The API binds by verified address.** At the first `GET /api/me`, `claimRequestedMembership`
   binds every `requested` row addressed to the token's `email`, provided `email_verified` is
   true. That is the organisation an operator granted, with that person as its only owner.
   `pendingInvitations` lists the invitations sent to the same address, and `acceptInvitation`
   binds the one the person says yes to.

**What the chain gives.** Suppose somebody knows the address a tester was granted under, or
invited under, and signs in before the tester does. For a granted request, that person becomes
the organisation's only owner. For an invitation, they join with the invited role, and 0137
explains what a role does and does not restrict today. The window for a row closes when its
rightful person binds it, because both functions match `status = 'invited'` only.

**What it does not give.** It does not make anybody an operator. `platform_operator` is keyed on
the subject, not the address: `isPlatformOperator` looks up `userId`.

**What stops it today, by accident.** The founder of a new organisation has to verify their own
address before the provider lets them sign in. The OTA stack's mail goes to Mailpit, and 0133
keeps it there, so on the OTA instance that mail never arrives. Live is different (D7). 0133 T3
points live's mail at a relay, and from that moment nothing holds the chain back on live. Before
the relay, live's mail is caught by its own Mailpit, and a verification code the owner passes on
by hand would do the same, which is why 0133 T1 passes on only codes for addresses the owner
granted.

### The accounts that hold the keys

- **The first human.** Upstream's comment on this user: *"the initial organization's admin user
  with the role IAM_OWNER"*. `managed.yml` creates it with a password only
  (`ZITADEL_FIRSTINSTANCE_ORG_HUMAN_PASSWORDCHANGEREQUIRED: "true"`). The repository's default
  user name is `owner` (`managed.env.example`). The owner's *"Usernamea changed"* (D1) answered a
  question about the database passwords, so this plan does not read it as covering this account.
  On live the account is new: `ensure-env-secrets.sh` generates `ZITADEL_ADMIN_PASSWORD` at the
  first bring-up, the password must be changed at the first sign-in, and the user name is `owner`
  unless live's `.env` sets `ZITADEL_ADMIN_USERNAME` before the first start.
- **The machine user `ownpace-setup`.** Upstream's `setupAdminMembers` gives it both `ORG_OWNER`
  and `IAM_OWNER`. Its token is the provisioning token. `setup-zitadel.sh` rotates that token. On
  the OTA instance the nightly gate's runs of the script keep it alive; on live, 0132 T7's daily
  duties do.
- **The operators.** `docs/managed-bring-up.md` gives each operator `"roles":["ORG_OWNER"]` on the
  first organisation, so that the support screen's links into the console work. Each instance has
  its own operators; on live the first is the owner (0132 T0).
- **What Ownpace checks.** No second factor. `isPlatformOperator` is a row lookup, and nothing
  under `apps/api/src` or `packages/*/src` reads an `amr` or `acr` claim.
- **Where the console is.** On the same public origin as the sign-in page: the bring-up's summary
  prints `console ${ISSUER}/ui/console`.

### What a registrant sees, and what is kept

- **The form.** The registration form asks for a first name, a last name, an address, a user name
  (when the policy shows one) and a password. Upstream renders the footer links and the
  acceptance of terms and privacy only when a link is set, and none is.
- **The privacy policy.** `site/legal/privacy.md` is a *"draft for legal review — not yet
  published"*. Its §4.4 lists *"Your email address, the tenant you belong to, your role, sign-in
  timestamps"* and nothing the identity provider holds. Its §9 says *"Account and sign-in data |
  While your account exists, then 30 days"*.
- **Language.** Login v1 has no visible language picker; the form's `language` field is hidden.
  So the page's language comes from the browser. The review did not verify whether the OTA
  instance honours the browser's language. Dutch texts exist upstream. The English verification
  mail's subject is plain, and only its HTML title names Zitadel.
- **Branding.** The page shows upstream's logo and watermark. The first organisation is named
  `ZITADEL`, so the owner's login name ends in `@zitadel.<ZITADEL_EXTERNALDOMAIN>`, and
  `managed.env.example` says as much. Whether a label policy was set by hand in the OTA
  instance's console is recorded nowhere. Live's instance starts with upstream's.
- **Nothing removes an account.** Registering without an invitation creates an account at the
  identity provider that nothing removes. The housekeeping findings (`FindingKind` in
  `apps/api/src/scripts/operator-housekeeping.ts`) have no kind for the identity provider.
  `packages/managed/src/offboarding.ts` never mentions it, and neither does the runbook's *Tenant
  offboarding*. ADR-0042 forbids the product from calling the provider's user-management API.

### The pinned version

- **Nothing watches it.** `.github/dependabot.yml` ignores `ghcr.io/zitadel/zitadel` by name,
  with the comment *"One way: Zitadel migrates its schema at boot, on the persistent gate
  stack."* `security-scan.yml` runs Trivy with `scan-type: fs`, which scans files, not images.
  0119's row for the image says *"owner; ignored by name"*. No workflow looks up Zitadel's
  releases; the only release lookups in workflows fetch the Stalwart CLI installer.
- **SECURITY.md now says so.** Until #1137 it said dependencies are *"kept current by
  Dependabot"*, with no exception. Since #1137, merged 2026-09-24, it adds *"except what
  `.github/dependabot.yml` ignores by name (the Trigger.dev images and SDK, the identity provider,
  ClickHouse and MinIO, plus some major versions)"*.
- **The pin is behind.** `git ls-remote` on 2026-09-24 lists `v4.18.0`, `v4.19.0` and `v4.19.1`
  after the pinned `v4.17.3`. Their release notes were not read for this plan.
- **Upgrades are by hand.** ADR-0042: *"Pinned by version; upgrades are deliberate, never
  automatic."*

## 2. The owner's decisions (2026-09-24)

Each decision gives the question in plain words and the answer as given, typos included. Where
an answer needed a reading, the reading is stated.

**D1 — where the sign-in page runs, and what is on it.** *Are the ports 5432, 3001, 3090, 3443
and 3126 reachable from outside? Were the database passwords changed? Does the live identity
provider hold other organisations?* — *"No, these ports are not reachable outside of private
network/NetBird. Usernamea changed. No other organisations are hosted."* ("Usernamea" is read as
"usernames".) *Where do testers run, and under which host names?* — *"This machine, ci states.
The OTA address. It's all controlled by me and invite only."* ("ci states" is read as "CI
stays".)

For this plan, that means:

- the sign-in page was `id.ota.ownpace.eu` on the reference machine; D7 moves the testers to
  live's own instance at `id.ownpace.eu`, on the same machine;
- the OTA instance holds one organisation, which is T3's starting point there; the question was
  asked before D7, so the answer does not cover live, which starts with one (D7);
- "Usernamea changed" answers the question about the database passwords, and 0132 carries it;
  this plan does not assume it covers the identity provider's first human (§1, T4);
- 3126 is the OTA instance's own port, over plain HTTP, and it is not reachable from outside.
  Live's has a port of its own (0132 T1b).

How testers reach `id.ownpace.eu` is 0132's (T1e).

**D2 — advice on public organisation registration.** *Anybody can found an organisation of their
own at the identity provider. Close that before strangers are let in?* — *"Advice"*. The advice
is §4.

**D3 — the owner is the gate.** *What may a member and a viewer do, and should only owners and
admins invite?* — *"I am the gate for letting people in the test."* On the blocker that called for
a tester stack, separate from CI and the nightly gate and reachable from the internet: *"Yes, but
its a controlled rest. I Let people in and support them. Max 10/20 people"* ("rest" is read as
"test").

The access queue is meant to be the only way in. T1 and T2 close the way around it at the
identity provider. With at most 20 people, the owner can also help each tester set up a second
factor (T4).

**D4 — Dutch.** *Is the test free or paid, for how many people, and in which language?* —
*"Free and invite only. 10 to 20 people max. Dutch."* This is T6.

**D5 — the legal pass comes first.** *A lawyer's pass before the first invitation, or a labelled
beta notice? And can you supply the address, the btw-id and the hosting details?* — *"Yes
before, Alpha, and i can supply."* On the legal surface: *"I will update"*. T5's links and T8's
retention sentence go into 0139's pass.

**D6 — no backups.** *How much loss is acceptable, how fast must service come back, and where are
backups kept?* — *"None during the test"*. On the missing database backup: *"No obligations
during controlled test"*.

An upgrade of the identity provider migrates its schema one way. Unless T7 takes a copy first,
an upgrade cannot be undone.

**D7 — `ownpace-live` beside `ownpace-managed` (0132 D-new).** Later on 2026-09-24 the owner
asked: *"check, can't i just (as a start) host a 'ownpace-live' as production, next to the
current 'ownpace-managed' on OTA-domain? What would i need to do to keep alle seperate from each
other?"* The proposal back was to make that the decision in 0132, with testers on
`ownpace-live`. The owner's answer: *"Yes! [The machine] has a lot free memory and disk, it will
fit."* For this plan that means:

- testers sign in at live's own identity provider at `id.ownpace.eu` (0132 T1d), with its own
  database, masterkey, provisioning token and mail relay (0133). T0 to T8 apply there first;
- the OTA instance at `id.ota.ownpace.eu` stays the nightly gate's and the demo's. Its page is
  as public, so the same hardening is applied there too. The gate runs `setup-zitadel.sh` on it
  every night, so a change to the script is proven there before a tag carries it to live (0132
  T1g);
- D1's single organisation is the OTA instance's. Live's instance starts fresh, with the one
  organisation its first start creates, so T3 counts each instance separately;
- live's instance starts fresh, so every setting `managed.yml` gives a fresh instance takes effect
  there from the first start, provided the tag live is first brought up from carries it. Either
  way, T1 and T2 are in place on live, and read back, before its first invitation (T0).

## 3. What each task does

### T0 — the owner applies T1 and T2 by hand, on each instance (owner)

§4 gives the calls. They use the provisioning token the way `docs/managed-bring-up.md` already
does, change two settings, and read both back. Nothing is deployed, and nothing restarts. Once
T1 and T2 are merged, every bring-up applies and reads back the same settings, so the hand step
is not something that has to be remembered.

- **The OTA instance: now.**
- **Live: before its first invitation.** If the tag live is first brought up from carries T1 and
  T2, its instance never serves the organisation form and its project is created with the check,
  so T0 on live is the three read-backs. If live is stood up before they merge, T0 is applied
  there as soon as its identity provider answers at `id.ownpace.eu`, and before the first
  invitation and before 0133 T3 points live's mail at the relay, whichever comes first. T3's count
  on live then shows whether anybody founded an organisation in between.

0132 T0 lists the owner's steps on the machine, and T0 on live belongs among them, once live is
stood up and its names are routed (its steps 3 and 4).

### T1 — public organisation registration off

**The setting.** It is the instance restriction `disallowPublicOrgRegistration`. At the pinned
tag, `admin.proto` declares `SetRestrictions` as `PUT /admin/v1/restrictions` (permission
`iam.restrictions.write`) and `GetRestrictions` as `GET /admin/v1/restrictions` (permission
`iam.restrictions.read`). `IAM_OWNER` holds both permissions in `defaults.yaml`, so the
provisioning token can call them. The proto says *"Undefined values don't change the current
restriction"*. A body that carries only this field therefore leaves the allowed languages (T6)
alone.

**Two populations, as the login-v2 flag beside it has.**

- **A fresh instance.** `managed.yml` sets
  `ZITADEL_DEFAULTINSTANCE_RESTRICTIONS_DISALLOWPUBLICORGREGISTRATION: "true"`, which is the
  environment name `defaults.yaml` gives. Zitadel reads it once, at first init. Live's instance
  is one (0132 T1d): if the tag live is first brought up from carries T1, live never serves the
  form. On the OTA stack the same happens only if 0132 T5's route (a), parked with 0026 row 24,
  is ever taken; it removes the database volume and with it the identity provider's own database.
- **An existing instance.** `setup-zitadel.sh`, in a new block after the login-page block, reads
  the restriction and writes it only when it is not already true. Then it reads it back and
  stops with the `curl` line to run by hand if the value still is not true. The read treats an
  absent field as false, because proto3 JSON leaves a false out. The script's `policy_flag`
  comment explains the same thing for the login policy. This is the OTA instance, and live's too
  if it was first brought up without T1.

**The outside check.** By the handler's code, `GET <issuer>/ui/login/register/org` answers 404
once the restriction is set, at `https://id.ownpace.eu` and at `https://id.ota.ownpace.eu`
alike. By the same reading the OTA instance serves the form today; nobody has fetched it to see.
The smoke's sign-in section already fetches the page a browser is sent to, and it gains this
fetch as well. 0132 T3's outside probe, which tries the production and the OTA names, fetches it
too; 0132 records the ask. *2026-10-31:* it does, at `https://id.ownpace.eu` only, the page the
smoke never asks (Status, 2026-10-31).

**The comments that become true.** The *"NOT AN OPEN DOOR"* and *"ONE organisation"* paragraphs
in `setup-zitadel.sh` name the restriction as what makes them true. 0095 gets a dated line that
points here.

**Guard.** `scripts/an-organisation-a-stranger-could-found.unit.test.ts` checks three things,
and all three fail today:

- `managed.yml`'s `zitadel` environment sets the variable to `"true"`;
- in `setup-zitadel.sh`, with comment lines removed, the `api PUT /admin/v1/restrictions` line
  carries `disallowPublicOrgRegistration` set to true. The check is anchored on the call, not on
  the file, because `the-login-page-nobody-chose.unit.test.ts` found that the script's own error
  text can satisfy a file-wide match;
- a `GET /admin/v1/restrictions` follows the write, and a `die` names the setting.

### T2 — the project admits its own organisation only

**The setting.** `hasProjectCheck` on the Ownpace project. `management.proto` describes it as:
*"Before a user can be authenticated, it is verified that their affiliated organization has been
granted access to this project."*

**Who it lets in.** The project belongs to the first organisation. Upstream's
`determineResourceOwner` puts a person who registers there, or who arrives through Google,
Microsoft, GitHub or Apple, into the organisation the sign-in request names. When the request
names none, it uses the instance's default organisation. `apps/web/src/services/oidc.ts` asks
for `scope: 'openid profile email'` and names none. So testers are in the project's own
organisation and pass the check. A user of any other organisation is refused unless that
organisation holds a grant on the project, and nothing creates one.

**Not `projectRoleCheck`.** That setting needs roles at the issuer, and ADR-0042 rules those out.

**In `setup-zitadel.sh`:**

- A new project is created with `{name:$n, hasProjectCheck:true}`. Live's project is created at
  its first bring-up, so a tag that carries T2 gives it the check from the start.
- For a project that already exists, the script reads `GET /management/v1/projects/{id}`. When
  `hasProjectCheck` is not true, it sends `PUT /management/v1/projects/{id}` with the name and
  the three other fields copied from the read: `projectRoleAssertion`, `projectRoleCheck` and
  `privateLabelingSetting`. The update takes the project's settings from the body, which is the
  same trap the login-policy block documents.
- It reads the project back and stops if the check is still off.
- At the pinned tag an update that changes nothing is not refused (`ChangeProject` in upstream
  `project.go` returns without an event), unlike the login policy's "has not been changed". The
  read-back decides either way.

**ADR-0042 is untouched.** The API does not read this setting. It lives in `deploy/`, beside the
provider paths that are already there, and `no-issuer-lock-in.unit.test.ts` does not change.
Each check has its own job. `tenant_member` still decides what a signed-in person may act on.
The project check decides who can get a token for the app at all.

**Not proposed: a check in the API as well.** The API could also refuse a token from an
unexpected organisation, but it would need a claim only Zitadel issues, and so an amendment to
ADR-0042. T2 does the same job at the issuer (open question 9).

**Unverified.** The gate's smoke creates its people with `POST /v2/users/human` and names no
organisation. By our reading they land in the first organisation and pass the check. T2's PR
runs the managed gate once to see, on the OTA instance. Until then, the owner's own sign-in after
T0, on each instance, is the evidence.

**Guard.** `scripts/a-project-for-one-organisation.unit.test.ts` fails today, because the create
body is `{name:$n}`. It checks that:

- the create body carries `hasProjectCheck:true`;
- a project that already exists is updated when the check is off;
- the value is read back.

### T3 — one organisation, recorded and counted again

**Recorded.** On 2026-09-24 the owner reported that no other organisations are hosted (D1). The
question was asked before D7, about the instance then in use, so the answer covers the OTA
instance. This plan does not know how that was checked. Live's instance starts fresh, with the one
organisation its first start creates; its first count should read 1 by construction, and T3
checks that it does.

**The count anybody can repeat.** It is per instance, run from that instance's checkout (§4).
Using the token recipe from `docs/managed-bring-up.md`, send `POST /admin/v1/orgs/_search` with
`{}`. The answer's `details.totalResult` should be `1` (proto3 JSON writes that 64-bit count as
the string `"1"`, so read it with `jq -r`). When it is more than one:

1. Stop granting.
2. List the users with `POST /v2/users`. Each user names its organisation in
   `details.resourceOwner`.
3. Check whether any of those user ids appears in `tenant_member.user_id`, in the same stack's
   database. Such a row was bound through the chain in §1. It is removed, and the organisation's
   owner is told.

**When the count runs:**

- once after T0, on each instance;
- once on live, on the day of the first invitation;
- on every run of `setup-zitadel.sh`, which prints the number in its summary and warns loudly when
  there is more than one. It warns rather than refuses, because an `IAM_OWNER` may create a
  second organisation on purpose. The line gives the number only, never names, because the
  gate's log is public;
- daily on live, by 0132 T7's duties, read-only, where a count above one fails the duty.
  (2026-09-28: built on 0132 T7's branch, not merged, as `setup-zitadel.sh --count-organisations`,
  which fails on any count but one, a refused search included; a full run still goes on after a
  refused search with an empty count, as 0132's Status says.)

**The OTA instance is counted too, by the gate.** 0132 T7 leaves it to this plan whether the OTA
instance is counted, and from where. The proposal: by the nightly gate, which runs
`setup-zitadel.sh` on the OTA stack every night (`e2e-managed.yml`), so the summary line above
counts it with no new job. Live's duties stay on live, as D7 keeps the two stacks apart. On the
OTA instance a count above one warns and does not fail the gate: that instance holds no tester's
grant, and the gate tests the code.

With T1 in place, only an `IAM_OWNER` can create a second organisation. In the pinned role
mappings, `org.create` is also held by `IAM_ORG_MANAGER` and `SELF_MANAGEMENT_GLOBAL`, and
nothing in this repository gives either role to anybody.

**Guard.** `scripts/one-organisation-counted.unit.test.ts` fails today. It checks that the script
searches `/admin/v1/orgs/_search`, prints the count, and has a warning that fires above one.

### T4 — second factors for the accounts that hold the keys, and a lockout

**Why these accounts.** After T1 and T2, one way is left to make an address the API trusts without
receiving mail at it: an account with `user.write` in the first organisation. (GitHub sign-in may
be a second; that is open question 10.) Three kinds of account have `user.write` there:

- the first human (`IAM_OWNER`);
- the machine user (`IAM_OWNER`);
- every operator (`ORG_OWNER`).

The first human and every operator can also open the console on the public origin. A tester's
own password matters as well, for a different reason. Whoever signs in as a tester acts as that
tester, and the product exists to copy what a person has connected to a target that person
chooses.

**T4a, the owner.** On each instance, live first.

- Enrol TOTP or a passkey on the first human and on every operator account. On live, the first
  human's first sign-in, where its generated password is changed (§1), is the moment.
- Sign in once with each, to confirm the second factor is asked. By our reading of the pinned
  login code (`mfaChecked`), a user who has enrolled a factor is asked for it once the check
  lifetime has passed, whether or not MFA is forced. The sign-in is the check of that reading.
- Read each account back with `POST /management/v1/users/{id}/auth_factors/_search`, which lists
  the factor.

The machine user cannot have a second factor. Its protection is its token's short life, kept
short by the nightly gate on the OTA instance and by 0132 T7 on live.

**T4b, the lockout.**

- **The calls.** `PUT /admin/v1/policies/password/lockout` (the path is as `admin.proto` spells
  it) with `maxPasswordAttempts` and `maxOtpAttempts`. `GET /admin/v1/policies/lockout` reads it
  back. A fresh instance gets
  `ZITADEL_DEFAULTINSTANCE_LOCKOUTPOLICY_MAXPASSWORDATTEMPTS` and `…_MAXOTPATTEMPTS`.
- **The numbers.** 10 and 5 are proposed (open question 3). The count resets after a correct
  entry. *Decided 2026-10-17 for passwords: 10*, the owner's *"The lockout limit: I proposed 10
  wrong passwords."* It is one number to change if the owner says otherwise:
  `SIGN_IN_LOCKOUT_PASSWORDS` in `setup-zitadel.sh` and
  `ZITADEL_DEFAULTINSTANCE_LOCKOUTPOLICY_MAXPASSWORDATTEMPTS` in `managed.yml`, which the guard
  holds equal. Not a `.env` setting, since no other policy the script writes is one. *Decided
  2026-12-24 for codes: 10 too*, `SIGN_IN_LOCKOUT_CODES` and `…_MAXOTPATTEMPTS`; until then
  `maxOtpAttempts` was copied back as the instance had it (0 on a fresh one, never locked). The unlock step is in `docs/operator-runbook.md`, *A sign-in account locked
  by wrong passwords*. By the proto's description, a locked user *"has to be unlocked by an administrator
  afterward"*. During the alpha that means the owner, in the console.
- **The cost.** Anyone who knows a tester's login name can lock that tester out by guessing
  wrong. That is the price of stopping password guessing on a public page. For at most 20 people
  whom the owner supports, it is acceptable.
- **With it, and proposed (not answered on 2026-10-17, so left as it is).** `ignoreUnknownUsernames` set to true, so that the page no longer
  tells a guesser which login names exist.
- **Who it does not affect.** A person who signs in only with Google, and never set a password
  here, has no password to lock.

**T4c, forcing a second factor (open question 2).**

- **(a)** `forceMfa` together with `forceMfaLocalOnly`. Every account with a password must enrol
  a factor at its first sign-in. A sign-in through Google, Microsoft, GitHub or Apple relies on
  that provider's own factor, if the person has one there. The proto: *"only local authenticated
  users are forced to use MFA."* *Recommended*, because of what a tester's password gives away
  (above) and because the owner supports each tester (D3).
- **(b)** `forceMfa` for everyone, social sign-ins included.
- **(c)** Not forced. Every user is offered it, and may skip it for 30 days at a time (the
  instance's `mfaInitSkipLifetime`, which the script's comment records).

Today the script copies `forceMfa` from the instance, so a change made in the console survives
a bring-up. That is not converging on a described state. The script gets a `.env` setting
(working name `IDP_FORCE_MFA=off|local|all`, default `off`), writes it, and includes it in its
"already right" probe.

*Decided 2026-10-17: (c).* The owner: *"Two-factor sign-in: yes. Offer, but not requireding."*
Built without the `.env` setting, which a single answer does not need: the login block writes
`forceMfa` and `forceMfaLocalOnly` false and counts either one true as a reason to write, and
`offer_second_factor` reads both back on every run and adds TOTP or U2F if the instance's second
factors lack one (`POST /admin/v1/policies/login/second_factors`, read back with
`…/second_factors/_search`). `managed.yml` writes `ZITADEL_DEFAULTINSTANCE_LOGINPOLICY_FORCEMFA`
false for a fresh instance; `ForceMFALocalOnly` is not a key of `cmd/defaults.yaml` at v4.19.4, so
a fresh instance has its zero, and `instance.go` gives it TOTP and U2F.

**Unverified.** The gate's smoke signs its people in through the session API. Whether it still
passes with MFA forced was not checked. The default of `off` leaves the OTA stack as it is; the
setting is per `.env`, so live's can differ.

**The console.** It sits on each instance's public origin. The ingress is the mesh provider's,
and it is not in this repository. Whether it can refuse `/ui/console` to anyone off the mesh, on
both names, is open question 4.

**Guard.** `scripts/a-second-factor-for-the-keys.unit.test.ts`, built 2026-10-17 (the Status
entry of that date has its counts). As first proposed, it checks that:

- `setup-zitadel.sh` writes the lockout policy from `.env`, with both values above zero, and reads
  it back;
- `policy_is_right` compares `forceMfa` and `forceMfaLocalOnly` with `IDP_FORCE_MFA`;
- `managed.yml` passes the lockout values to a fresh instance.

As built, after the owner's answers: the number is the script's one constant, not a `.env` value,
and the login block's probe and write hold `forceMfa` and `forceMfaLocalOnly` to false rather
than to an `IDP_FORCE_MFA`.

### T5 — privacy and terms links on the registration and sign-in pages (→ 0139)

**The setting.** The instance privacy policy: `PUT /admin/v1/policies/privacy` with `tosLink`,
`privacyLink`, `helpLink`, `supportEmail`, `docsLink`, `customLink` and `customLinkText`, and
`GET /admin/v1/policies/privacy` to read it back.

- This plan assumes the update replaces the whole policy, as the login policy's update does. So
  the script sends all seven fields and copies back the ones it does not set.
- A fresh instance gets `ZITADEL_DEFAULTINSTANCE_PRIVACYPOLICY_*`.
- The values come from `.env`. Working names: `IDP_TOS_URL`, `IDP_PRIVACY_URL`, `IDP_HELP_URL`,
  `IDP_SUPPORT_EMAIL`. Live's `.env` carries them first, pointing at the pages 0139 publishes
  for the production names; the OTA instance's `.env` can carry the same.
- Empty means the script leaves the policy as it is, and it says that registration collects
  personal data without a notice.

**What it changes, by upstream's templates.** The footer shows each link that is set. The
registration form shows an acceptance of the terms and the privacy policy when either link is
set.

**One value per link.** Zitadel stores one value per link. Login v1 fills a `{{.Lang}}` in it with
the page's language (`setLinksOnBaseData` in upstream `renderer.go`), and the proto says so
(*"Variable {{.Lang}} can be set to have different links based on the language"*). That does not
fit the site as built: it serves English at the root (`/privacy.html`) and Dutch under `/nl/`,
and the Dutch terms page has its own name (`voorwaarden.html`). So the proposal is the Dutch
pages, because the alpha is Dutch. The site's pages carry a language switcher and `hreflang`
links to the other language.

**What it is not.** The acceptance at the identity provider is not the record 0139 keeps, which
is each tester's acceptance with the version and the time. It is the notice at the moment the
data is collected.

**When.** With 0139's publication. The legal pass comes first (D5). 0139 T4 lists these pages,
and 0139 §4 recommends them before the first invitation; 0131 T5's minimum for 0139 names only
the request page and the grant page (0139 open question 8). The privacy policy's §4.4 and §9 also
have to name what the identity provider holds: name, address, user name, a password hash, links
to social sign-ins, and sessions. That text is 0139's.

**Guard.** `scripts/a-notice-before-a-password.unit.test.ts` fails today. It checks that:

- the script writes the privacy policy with both links taken from `.env`, and reads them back;
- `managed.yml` passes them to a fresh instance.

**As built (2026-10-03, with 0139 T4; not merged).** Three things differ from the proposal above,
each for a reason recorded in 0139's Status block of that date:

- **One key, not four.** The links are made from `VITE_LEGAL_SITE_URL`, the key the web app's
  links and the api's mails already come from (0139 T10: *"0135 T5's `IDP_PRIVACY_URL` and
  `IDP_TOS_URL` are set to the same addresses"*), by the same rule, and the file names are the
  site build's (`LEGAL_FILES.nl`). `IDP_TOS_URL`, `IDP_PRIVACY_URL`, `IDP_HELP_URL` and
  `IDP_SUPPORT_EMAIL` were not added; help and support are copied back as they were.
- **No empty value that leaves the page bare.** Asked how the links behave before the texts are
  published, the owner chose *"Always shown"*: empty is the production site, as for the app,
  and testers arrive only after publication. So the step does not wait for publication either.
- **Read back twice.** Also on the project's organisation, whose own policy would stand in
  front of the instance's; the run stops if it does, and names how to put it back.

The Dutch pages, as proposed above. The guard runs the script's own functions against a
stand-in provider that refuses an update which changes nothing, as v4.19.2 does; nothing has
been run against a real instance yet.

### T6 — Dutch and English, in Ownpace's own words

**The languages (decided, D4).**

- **Allowed languages.** The same `PUT /admin/v1/restrictions` as T1, with
  `allowedLanguages: {list: ["nl","en"]}`, read back from `allowedLanguages`. `managed.yml` can
  set `ZITADEL_DEFAULTINSTANCE_RESTRICTIONS_ALLOWEDLANGUAGES` as well. How a list is written in
  that variable was not checked, so the API call is the one the script relies on.
- **The default language.** `PUT /admin/v1/languages/default/{language}`, from `.env`
  (`ZITADEL_DEFAULT_LANGUAGE`; the working name `IDP_DEFAULT_LANGUAGE` was dropped, because every
  `IDP_` key in `managed.env.example` belongs to a second way in, and the operator guide's section
  on those must name each), set to `nl` on live, where the testers are. The OTA instance
  follows its own `.env`. The script sets the default before
  the allowed list. At the pinned tag Zitadel refuses a list that leaves the default out
  (`Errors.Restrictions.DefaultLanguageMustBeAllowed` in upstream `restrictions.go`), and a
  default that the list does not allow (`prepareSetDefaultLanguage` in `instance.go`). With the
  default `en` and no list today, `nl` first and then `["nl","en"]` passes both checks. Setting
  the default it already has is refused as `Errors.Instance.NotChanged`, which the script
  treats as an answer, not a failure; the read-back decides.
- **Check once on live's instance** that a Dutch browser gets the Dutch page. The review left
  this unverified.

**The mails a tester gets (decided).**

- The verification mail and the password-reset mail, in `nl` and `en`, set with
  `PUT /admin/v1/text/message/verifyemail/{language}` and `…/passwordreset/{language}`.
  *Built 2026-10-16 with a third, `…/init/{language}`:* at v4.19.4 a tester who registers with
  a password gets the init mail, which is the verification a tester gets first; verifyemail
  follows a changed address. The Status entry of that date has the source.
  *And two more, built 2026-10-16:* `…/password_change/{language}` and
  `…/passwordless_registration/{language}`, the other mails a tester can get; the other five
  texts the provider has are left, each with its reason in the script's comment.
- They name Ownpace, say that the account is for signing in to Ownpace, and say who to write to.
- The texts live in the repository, in a file under `deploy/compose/`, not only in the console.
- 0133's T1 table lists these same mails. Their wording is written here.

**The page's texts (proposed).** Only where a login text names Zitadel or reads wrongly for
somebody registering for Ownpace, with `PUT /admin/v1/text/login/{language}`. Which texts need it
was not checked. One pass through the pages on a throwaway stack decides.

**The brand (proposed).**

- **Label policy.** An instance label policy with Ownpace's colours and the watermark off:
  `PUT /admin/v1/policies/label`, then `POST /admin/v1/policies/label/_activate`.
- **Logo.** The logo from `site/brand/`, uploaded through Zitadel's assets API. That API's path
  was not checked against the pinned tag.
- **Organisation name.** Renaming the first organisation from `ZITADEL` to `Ownpace`
  (`PUT /management/v1/orgs/me`), and setting `ZITADEL_FIRSTINSTANCE_ORG_NAME` for a fresh
  instance, needs care. The organisation's generated domain comes from its name, and that domain
  is part of every login name that uses a user name, the owner's included. Whether a rename
  changes existing login names was not checked. Try it on a throwaway stack first (open question
  8). Live's instance is fresh, so it needs no rename: if the tag live is first brought up from
  passes `ZITADEL_FIRSTINSTANCE_ORG_NAME`, its organisation is `Ownpace` from the first start,
  before any login name exists. `setup-zitadel.sh` reads the owner's login name from the
  instance rather than building it from the default name, and a grep of `deploy/` finds the
  default organisation name only in that code's comment and in `managed.env.example`'s note on
  the login name. The rename question is then the OTA instance's only.
  *Decided 2026-10-17 for live (open question 8), and built:* `ZITADEL_ORG_NAME` in `.env`,
  passed as `ZITADEL_FIRSTINSTANCE_ORG_NAME` (upstream's `ZITADEL` when empty); `stand-up-live.sh`
  writes `Ownpace` into live's `.env` when the key is empty; `setup-zitadel.sh` renames an
  organisation that already stands (`PUT /management/v1/orgs/me`) when the name differs, and on
  live an empty key means `Ownpace`. Read in `ChangeOrg` and `changeDefaultDomain` at v4.19.4: the
  id stays, the generated domain follows the name, so a login name made from a user name changes
  (the owner's own on live, if live stands already); testers sign in by address. The OTA stack
  keeps its name until the owner answers the rest of open question 8.

**Guard.** `scripts/a-sign-in-page-in-our-own-words.unit.test.ts` (the languages since #1286,
the mails since 2026-10-16). It checks that:

- the allowed languages are exactly `nl` and `en`;
- the default comes from `.env`;
- the verification and reset texts are written for both `nl` and `en`;
- the texts name Ownpace and do not name Zitadel;
- the texts name the address to write to, and keep the variable each mail needs, `{{.Code}}`.

### T7 — a watch on the pinned identity provider

**Now (owner).** Read the release notes of `v4.18.0`, `v4.19.0` and `v4.19.1`. Record here whether
any security fix touches login v1, the OIDC endpoints or the admin API this stack calls.

**The watch (open question 5).**

- **(a)** The owner subscribes to the `zitadel/zitadel` repository's releases and security
  advisories on GitHub.
- **(b)** A weekly job compares `managed.yml`'s pin with the newest `v4` tag, using
  `git ls-remote` as this plan did, and keeps one issue open while the two differ.
- **(c)** A weekly Trivy scan of the pinned image in `security-scan.yml`.

(a) and (b) are recommended. Letting Dependabot open PRs for the image is not: ADR-0042 keeps
upgrades deliberate, and a merge to `main` reaches the OTA instance at the next nightly gate run,
where the schema then moves one way. Under D7 the gate is not paused. It keeps proving an upgrade
on the OTA instance, and live takes the upgrade only from a tag (0132 T1g, 0146). Live runs the
pin of its tag, which can be older than `main`'s, so the watch compares `main`'s pin and 0146
says which tag live runs.

**The response window.** During the alpha, a release that fixes a security issue in something the
stack uses is applied within N days, in the owner's window, by 0119 §3's route: its own PR,
proven by the gate on the OTA instance, and then on live from a tag. Seven days is proposed, and
it counts until live runs the fix.

**Before an upgrade.** The schema moves one way, and D6 says no backups. So dump the `zitadel`
database before the upgrade, on live above all. That dump is a way back for the owner, not a
promise to testers. 0134 decides whether it becomes a rule. The runbook's recipe
(`docs/operator-runbook.md`, *Backup & restore*) covers that database since #1137, merged
2026-09-24, and says that a dump is of no use without the stack's `.env`, whose
`ZITADEL_MASTERKEY` decrypts the provider's data. Since 2026-09-28 one command takes it, in the
stack's checkout: `./deploy/compose/dump-idp.sh`. It reads the dump back and writes the way back
beside it (Status, 2026-09-28).

**SECURITY.md.** Since #1137, merged 2026-09-24, it names the identity provider among what
Dependabot leaves alone, so `idp-security-md-dependabot-overclaim` is fixed. T7 names the watch
that takes Dependabot's place for the identity provider.

**Guard for (b).** `scripts/a-pin-that-knows-it-is-behind.unit.test.ts`, built 2026-09-28. Given a
stubbed tag list, the comparison reports "behind" for `v4.19.1` against `v4.17.3`, and "current"
when the two are equal. It reads the pin from `managed.yml`, not from a copy. It also holds the
numeric order of tags, that a pre-release or another major is never the newest release, and that
an empty list is an error. A fake `gh` holds the one issue: opened, updated with a comment, left
alone, closed, and never a second. The workflow's trigger, permissions, runner and command are
held too.

### T8 — accounts nobody let in, and erasure that reaches the identity provider (→ 0139)

**The retention rule (open question 6).** An account at the identity provider is removed when it
matches all of these:

- it has no membership;
- it was not removed from an organisation in the last 7 days: no `audit_log` row
  `member.removed` names its subject with a time (`at`) less than 7 days ago (added 2026-09-29;
  the Team page's removal and `operator.sh leave` both write one; the 7 days are the owner's
  answer to open question 13, the same day). For an account whose removal is recorded, the
  7 days since the newest removal take the place of the age condition below, and a creation
  date the script cannot read does not keep it. An organisation's purge deletes the record, so
  the runbook's *Tenant offboarding* notes such subjects before a purge and removes each with
  `--subject` after it;
- it has no operator row;
- no open access request carries its address;
- no open invitation is addressed to its email (a `tenant_member` row with `status = 'invited'`,
  whose `user_id` is still a `pending:` placeholder, so the first condition cannot see it);
- it is older than N days;
- it belongs to our own organisation at the provider (`details.resourceOwner`), and holds no
  membership and no user grant there (added 2026-09-29).

The open-invitation condition was added on 2026-09-28 (0139 Status): a person who registered,
asked, and was granted has an invitation to their address and no open request until they first
sign in to the app, and without it the others would remove their account at day 30.

30 days, which privacy 1.2's §9 uses (draft PR #1317). The owner accepted it on 2026-09-28 (open
question 6). Self-registration stays on (0095 T0), so strangers can still register. They must
verify their address to sign in, and they reach nothing. This rule is what removes them later.

**The procedure.** A script in `deploy/compose/`, with the working name `idp-strays.sh`. It goes
there because provider paths belong there and not in shipped source: `setup-zitadel.sh` says so,
and `no-issuer-lock-in.unit.test.ts` scans only `apps/api/src`, `apps/web/src` and `packages`.
It is run from the checkout of the instance it is for, so it compares an instance's accounts with
the same stack's database; live's matter first, because testers register there. The script:

1. lists the human users with `POST /v2/users`, reading `details.creationDate` and
   `details.resourceOwner`;
2. reads the subjects in `tenant_member.user_id`, in `detail.userId` of `audit_log` rows
   `member.removed`, and in `platform_operator.user_id`, the addresses on open `access_request`
   rows, and the `email` of `tenant_member` rows with `status = 'invited'`, at the machine on the
   owner's connection, since row security shows `app_user` one organisation at a time;
3. prints the accounts that match none of them and are older than N days. The machine user and
   the members of the instance and of the organisation are never listed.

`--remove` deletes the listed accounts with `DELETE /v2/users/{id}`, which the smoke already
uses, after printing them. This plan first said nothing runs it on a timer. The owner chose a
daily run on 2026-09-28 (0139, ops-unadmitted-signin-cleanup (a): *"A daily script, built before
the first tester"*), so T8 has two steps: (a) the script, and (b) `--remove --at-most 20` among
live's daily duties (`box-duties.sh`, 0132 T7). More than 20 at once removes none and fails the
duty, so a day with more strays than a day brings waits for a person to look. `--remove` also
refuses while `platform_operator` has no row (2026-09-29): a database that names nobody would make
every tester a stranger, and at the alpha's scale 20 would not stop it. It cannot see a database
reset or restored with its operator row back and its members not, beside a provider that kept
their accounts; the runbook turns the duties off for such a reset until the members are back.

**Erasure.** The runbook's *Tenant offboarding* gets one more step. After the purge, for each
member subject that belongs to no other organisation and is not an operator, the identity
provider's account is removed, with `idp-strays.sh --subject <sub> --remove` or in the console. 0131 T4
(a) uses the same step when the alpha ends.

**Unverified.** Zitadel stores every change as an event. Whether removing a user also removes the
personal data in that user's earlier events was not checked. 0139 needs the answer before §9
promises erasure.

**Guard.** `scripts/an-account-nobody-let-in.unit.test.ts` runs the script with stubbed `curl`
and `psql`, and fails today because the script does not exist. It checks that:

- the script lists an account that is older than N days and matches nothing;
- it does not list a member, an operator, somebody with an open request, the machine user, the
  first human or an account that is too young;
- without `--remove`, it sends no `DELETE`;
- since 2026-09-29: it keeps an account whose newest recorded removal from an organisation is
  younger than 7 days, and lists it from then on, however young the account and with no
  creation date too (open question 13),
  and keeps one of another organisation or with a role at the provider; `--remove` refuses while the database
  has no operator row; a listing it cannot read to its end refuses, and so does a membership or
  grant answer that counts roles it does not list where the provider lists them.
  `apps/api/src/routes/tenants/a-member-removed-is-recorded.unit.test.ts` holds the Team page's
  record of a removal.

## 4. Explaining the risk: public organisation registration, and the advice (D2)

**The risk in plain words.** Today, anyone who can load the sign-in page can found an
organisation of their own at the identity provider. That person can then create an account whose
address the provider calls verified. Ownpace trusts that claim. The account can therefore take
the place of a tester whose grant or invitation it has not yet answered (§1). On the OTA instance
one thing holds it back: the founder must confirm their own address, and that stack's mail stays
in Mailpit. Live's instance is where the testers are, and it starts with the same defaults (D7).
0133 T3 points live's mail at a relay for good reasons, and from that day nothing holds the chain
back there. Before the relay, the owner passing a stranger's verification code on by hand would
open it too (0133 T1).

**How likely it is during this alpha.** Not very. An attacker has to know a tester's address and
act between the grant and the tester's first sign-in. The owner grants every organisation (D3),
at most 20 people are in the alpha, and no request is public. The owner reports that no second
organisation exists on the OTA instance (D1), and live's starts with one.

**What closing it costs.** Two settings and two read-backs per instance, a few minutes each. On
live, only the read-backs, if the tag it is first brought up from carries T1 and T2. Neither
setting is product code. Neither changes anything for a tester: every tester registers in the
organisation that owns the project. Neither touches ADR-0042.

**The advice.**

1. **Now, on the OTA instance:** apply T1 and T2 by hand (T0, below) and read both back. Then
   sign in to `app.ota.ownpace.eu` as yourself once, to see that your own sign-in still works.
2. **Before live's first bring-up, if that can be arranged:** merge T1 and T2, so that live's
   fresh instance never serves the organisation form, creates its project with the check, and
   keeps both through every later bring-up. Run T3's count on live once it is up.
3. **Before live's first invitation, and before 0133 T3 points live's mail at the relay,
   whichever comes first:** if live came up without T1 and T2, apply them there by hand (T0).
   Either way, read both back on live, run T3's count there, and sign in to `app.ownpace.eu` as
   yourself once. Nobody is invited to live before these read-backs.
4. **In the same week:** enrol a second factor on the first human and every operator account,
   on live first and then on the OTA instance (T4a). After steps 2 and 3, those accounts are the
   only ones that can make an address the API trusts without mail reaching it (open question 10
   asks whether GitHub sign-in is another).
5. **Keep self-registration in the first organisation on** (0095 T0). It is how a granted person
   gets an account without the product creating one. Those registrants must prove their address
   by mail, which is the property the API relies on. T8 deals with the ones nobody lets in.

**T0, the calls.** Run them from the checkout of the instance they are for: `~/ownpace-live` for
live, `~/ownpace-managed` for the OTA instance. Live's `.env` sets
`COMPOSE_PROJECT_NAME=ownpace-live` (0132 T1b), so the same lines read live's token there. Set
`ISSUER` and `PROJECT` to `JWT_ISSUER` and `JWT_AUDIENCE` as they stand in that checkout's
`deploy/compose/.env`. `setup-zitadel.sh` writes `JWT_AUDIENCE` as the project's id. The token
recipe is the one `docs/managed-bring-up.md` already gives.

```bash
PAT="$(docker compose -f deploy/compose/managed.yml run --rm -T zitadel-machinekey cat /machinekey/pat.txt | tr -d '\r\n')"

# 1. Public organisation registration off, and read back (expect: true, then 404).
curl -sS -X PUT "$ISSUER/admin/v1/restrictions" -H "Authorization: Bearer $PAT" \
  -H 'Content-Type: application/json' -d '{"disallowPublicOrgRegistration":true}'
curl -sS "$ISSUER/admin/v1/restrictions" -H "Authorization: Bearer $PAT" \
  | jq '.disallowPublicOrgRegistration // false'
curl -sS -o /dev/null -w '%{http_code}\n' "$ISSUER/ui/login/register/org"

# 2. The project admits its own organisation only, and read back (expect: true).
BODY="$(curl -sS "$ISSUER/management/v1/projects/$PROJECT" -H "Authorization: Bearer $PAT" \
  | jq -c '.project | {name,
      projectRoleAssertion: (.projectRoleAssertion // false),
      projectRoleCheck: (.projectRoleCheck // false),
      privateLabelingSetting: (.privateLabelingSetting // "PRIVATE_LABELING_SETTING_UNSPECIFIED"),
      hasProjectCheck: true}')"
curl -sS -X PUT "$ISSUER/management/v1/projects/$PROJECT" -H "Authorization: Bearer $PAT" \
  -H 'Content-Type: application/json' -d "$BODY"
curl -sS "$ISSUER/management/v1/projects/$PROJECT" -H "Authorization: Bearer $PAT" \
  | jq '.project.hasProjectCheck // false'

# 3. T3: how many organisations (expect: 1).
curl -sS -X POST "$ISSUER/admin/v1/orgs/_search" -H "Authorization: Bearer $PAT" \
  -H 'Content-Type: application/json' -d '{}' | jq -r '.details.totalResult'
```

A step that prints anything other than what its comment expects means that step did not take.
Stop there and write down what it printed.

**If a write is refused.** At the pinned tag, neither write is refused for changing nothing; that
refusal (*"has not been changed"*) belongs to the login policy's update. Any other refusal is
printed by `curl`: write it down and stop. The read-back is what decides.

**Where the result goes.** The date, the instance and the three outcomes go in this plan's Status
block, one line per instance, never the token. After T0 on live, 0131 T5's row for this plan
reads "done by hand; the bring-up follows", or "in place from the first start" if live's first tag
carried T1 and T2.

## 5. Order

1. **T0** on the OTA instance, now.
2. **T1, T2 and T3 in one PR**, before live's first bring-up if that can be arranged, and in any
   case before live's first invitation and before 0133 T3.
3. **T0 on live**, before its first invitation: the read-backs and the count, and the two
   settings by hand if live came up without them.
4. **T4a, the owner's enrolment**, in the same week, live first. T4b and T4c come in the next PR,
   after open questions 2 and 3.
5. **T6's languages and mails** before the first invitation, because they are cheap and the
   testers are Dutch. The brand can follow. Whatever of T4b, T5 and T6 is merged before live's
   first bring-up reaches live's fresh instance at its first start, the organisation's name
   included.
6. **T5** with 0139's publication.
7. **T7:** read the notes now, and set up the watch before the first invitation.
8. **T8** before the alpha has run for 30 days.

## Not in this plan

- The identity provider's mail, its SMTP login and its sender: 0133.
- Standing live's identity provider up at `id.ownpace.eu`, with its own masterkey and database:
  0132 T1d.
- How the public names are reached, and the identity provider's published port: 0132 (T1e, T3).
- What a role may do inside an organisation, and who may invite whom: 0137.
- The legal texts themselves, and each tester's recorded acceptance: 0139.
- The consent screens at Google, Microsoft, Dropbox, Box and Apple: 0140.

## Open questions

1. **The advice (§4).** Apply T1 and T2 by hand on the OTA instance now, merge them before live's
   first bring-up if that can be arranged, and in any case have them in place and read back on
   live before its first invitation?
2. **Forcing a second factor (T4c).** Choose between:
   - (a) every password account, while social sign-ins rely on their own provider. This is
     recommended.
   - (b) everyone.
   - (c) not forced.

   *Answered 2026-10-17: (c), offered to everybody and forced on nobody.* The owner, verbatim:
   *"Two-factor sign-in: yes. Offer, but not requireding."* Built the same day (T4c).
3. **The lockout (T4b).** Are 10 wrong passwords and 5 wrong codes right? And should the page stop
   saying whether a login name exists? *Answered 2026-10-17 for passwords: 10.* The owner:
   *"The lockout limit: I proposed 10 wrong passwords."*, the proposal repeated without change,
   so accepted at 10; it is one number to change if the owner says otherwise (T4b). *Answered
   2026-12-24 for codes: 10 as well* (Status). The unknown login names are still open.
4. **The console on the public origin.** Can the mesh provider's ingress refuse `/ui/console` to
   anyone off the mesh, at `id.ownpace.eu` and at `id.ota.ownpace.eu`? If it can, that is worth
   doing for the alpha. If it cannot, T4 carries the risk alone.
   *Answered 2026-11-08: not at the front the names use today, so nothing is built, and T4
   carries the risk alone.* The owner took the recommendation with alpha.7's list: *"Build the
   recommended for alpha 7."* Read in NetBird's source (`netbirdio/netbird` at `0270bfa8`), its
   documentation (`netbirdio/docs` at `995c9099`) and Zitadel v4.20.1's console:
   - **The front cannot tell the mesh from the internet.** Every name, both sign-in names among
     them, reaches the machine through NetBird's hosted proxy: the probe's runs of 2026-10-29
     found the same two addresses behind all of them. That proxy knows a request comes from a
     peer of the account only when it arrives over WireGuard at a proxy's own listener on the
     mesh (`proxy/internal/auth/middleware.go`, `forwardWithTunnelPeer`: the public listener
     never marks a request so). Only a proxy run inside a NetBird client with the `Private`
     capability has one, and *"NetBird Cloud's shared clusters do not currently advertise the
     `Private` capability"* (`manage/reverse-proxy/bring-your-own-proxy.mdx`). So the owner's
     laptop on the mesh reaches `id.ownpace.eu` over the internet, as a stranger does.
   - **Nor can the machine.** Every request through the front arrives from NetBird's own mesh
     address (0132 T3), and the header NetBird sets names the address the visitor connected
     from: the laptop's public one, not its mesh address.
   - **The front can refuse a path to everybody, and that would be a fake guard.** A target set
     to *Block access* answers 403 without asking the machine (`handleTargetAccess`;
     `manage/reverse-proxy/authentication.mdx`, *Per-target access actions*). The console is
     `/ui/console`, whose `assets/environment.json` names the origin it was opened at as its API
     and its issuer (`internal/api/ui/console/console.go`). It signs in through
     `/oauth/v2/authorize`, `/ui/login/`, `/oauth/v2/token` and `/oidc/v1/userinfo`, and does
     its work by gRPC-web at that origin: `/zitadel.admin.v1.AdminService/`,
     `/zitadel.management.v1.ManagementService/`, `/zitadel.auth.v1.AuthService/` and the v2
     services for users, sessions, features, organisations, actions, web keys, authorisations
     and applications (`console/src/app/services/grpc.service.ts`), with `/assets/v1/` for
     pictures. Refusing `/ui/console` alone hides the screens and leaves those APIs, which an
     operator's password reaches without them. Refusing the APIs as well refuses the machine's
     own calls to them, which go to the public name through the same front: `setup-zitadel.sh`
     in every bring-up, its `--token-only` in live's daily duties, and `idp-strays.sh`. Either
     way the owner and the operators are refused too: the support screen links into the
     console, and a locked tester is unlocked there (T4b).
   - **What would make it possible.** A front that knows the mesh: a NetBird proxy of the
     owner's own, run as a peer with the `Private` capability (NetBird's *Bring Your Own Proxy*,
     in beta). With it, a second name for each instance's sign-in service, served by
     *NetBird-Only Access* to a group of the owner's devices and the machine, which Zitadel
     answers as a domain of the same instance; the scripts above pointed at that name; and on
     the public name, *Block access* for `/ui/console` and the API paths above, keeping
     `/ui/login/`, `/oauth/v2/`, `/oidc/v1/`, `/.well-known/` and `/assets/v1/` for testers. A
     second name, because NetBird-Only Access is a service's and not a path's (*"expose it as
     two services on different subdomains"*). None of it was tried here. On the OTA instance,
     0132 open question 7's answer (2026-11-08: the OTA names on the mesh only) takes the whole
     name off the internet, the console with it, once its owner's step is done; that step needs
     a front of the same kind.
5. **The release watch (T7).** Which of (a), (b) and (c)? And is seven days the right window for a
   security release? *Answered 2026-09-28: "a+b, 7 days".*
6. **Accounts nobody let in (T8).** Is 30 days the retention period? 0139 then writes it into the
   privacy policy. *Answered 2026-09-28, in 0139, in the owner's words: "30 days is ok, but those
   are free no further used accounts?"* Privacy 1.2's §9 carries it (draft PR #1317). The owner's
   question is answered in `site/legal/README.md`: unused, yes; free-tier, no. The owner accepted
   the period, not a removal by hand until T8 is built; whether the owner does that or the row
   waits is the owner's choice (README). T8's rule gained a fifth condition the same day.
7. **Self-registration during the alpha.** Keep it on, which is recommended and follows 0095 T0?
   Or turn it off and create each tester's account by hand in the console? The second avoids
   stray accounts entirely. The cost is more work for the owner, and a creation mail whose
   upstream wording names Zitadel. *Answered 2026-11-08: keep it on*, as recommended, on the
   owner's *"Build the recommended for alpha 7."*: it is how a granted person gets an account
   without the product creating one; they prove their address by mail, and T8 removes accounts
   nobody let in.
8. **The organisation's name (T6).** On live, name it `Ownpace` from its first start, which needs
   no rename? On the OTA instance, rename it now, after a trial on a throwaway stack, or after the
   alpha? *Answered 2026-10-17 for live:* *"The sign-in organisation name on live: "Ownpace":
   yes"*. Built the same day (T6). The OTA instance's half is still open, and its name is
   unchanged.
9. **A check in the API as well (T2).** Should the API also refuse a token from an unexpected
   organisation? That needs a Zitadel-only claim and an amendment to ADR-0042. Not recommended
   while T1 and T2 hold.
10. **GitHub sign-in.** Zitadel `v4.17.3`'s GitHub provider reports every GitHub address as
    verified: `IsEmailVerified` returns true, *"because GitHub validates emails themselves"*. The
    API trusts that claim like any other. Is GitHub sign-in offered on live, whose buttons 0140
    decides, or on the OTA stack? If it is, is that trust acceptable for binding a grant? This
    plan did not look further.
11. **v4.19.1, for GHSA-4hgj-wm6c-q7p2 (2026-09-28).** Take it now, ahead of open question 5's
    answer? Its own PR moves the pin. The gate proves it on the OTA instance, which migrates that
    instance's schema one way. Live starts on it, because live has not been brought up yet.
    *Recommended: yes*, with a dump of the OTA instance's `zitadel` database taken by hand before
    the gate's run: the gate drills Trigger.dev's database, not the identity provider's. Before
    that, whether anybody used the hole there: every rename the instance holds, with its time and
    the id of whoever made it. A row nobody here made is one. *Answered 2026-09-28: go. The query
    returned no rows, and the dump was taken first ("dump done").*

    ```bash
    docker compose -f deploy/compose/managed.yml exec -T postgres \
      sh -c 'psql -U "$POSTGRES_USER" -d zitadel' <<'SQL'
    SELECT created_at, aggregate_id, creator FROM eventstore.events2
     WHERE event_type = 'user.username.changed' ORDER BY created_at;
    SQL
    ```

12. **v4.19.2 (tagged 2026-09-28), after v4.19.1.** Take it? Read commit by commit, it holds three
    security fixes, each in something this stack does not switch on:
    - a SAML assertion signed by one SAML provider could complete a sign-in started with another;
      this stack has no SAML provider;
    - an impersonation token could be minted for an administrator without the right to
      impersonate administrators; impersonation is off here, as the instance's security policy
      starts, and nothing here turns it on;
    - login v2's application now signs its session cookie entries; this stack does not run that
      application.

    The rest: the events API and the projections read the event store in a cheaper order, and the
    sessions projection takes up to 1,000 events a batch. No setup step is added, so it moves the
    schema no further than v4.19.1 did. *Recommended: yes, this week, in its own pull request*
    after the language change's gate run, by the same route, a dump by hand first. The seven days
    do not apply, since none of the three fixes is in something this stack uses. Until the pin
    moves, the watch keeps its issue open. *Answered 2026-09-28, in the owner's words: "v4.19.2:
    how do i make the dump? Can you give script i can use more often? since i need it for each
    update". The script is `deploy/compose/dump-idp.sh` (#1289), and the dump comes before the
    gate's run.*
13. **A removed member's sign-in account (T8).** Somebody let in and later removed from an
    organisation, on the Team page or with `operator.sh leave`, keeps their sign-in account at the
    identity provider. The removal is recorded in `audit_log`, and T8 keeps every subject so
    recorded (2026-09-29). Privacy §9 names no period for such an account. Kept until the
    organisation is erased, or removed after N days: the owner decides, and privacy §9 then names
    it. Until then the code keeps it, which comes to the first of the two: an erasure deletes the
    organisation's audit rows, and the next daily run then weighs the account like any other.
    *Answered 2026-09-29, in the owner's words: "Samen number of days", and then, asked the same
    as which rule, "7 days": the erasure window's number, in which a closed organisation, or a tester who does not accept the
    new conditions, is erased 7 days later. The account goes 7 days after the removal. Built in
    T8 the same day, and privacy §9 names it in both languages (Status, 2026-09-29).*
