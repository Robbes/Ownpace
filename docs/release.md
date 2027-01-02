# Cutting a release

A release is cut by the **Release workflow** (`.github/workflows/release.yml`),
dispatched from `main` in the Actions tab. It reads the record, waits for the
owner's approval, scans the exact commit, cuts the annotated tag itself, and
then publishes in an order that holds: Security Scan on the tag first (the
release, its body and `bom.json`), and the images and the Windows zip only once
that scan is green. A tag pushed by hand still works: it is the break-glass
path (§2), with its gap.

The **root `package.json` is the version source** (workspace packages
stay `0.0.0`: they are never published individually). The
`/version` endpoints and the Windows build stamp both read it.
`apps/api/docs/openapi.yaml`'s `info.version` is a copy, held to it by
`scripts/a-release-that-names-itself.unit.test.ts`, so the bump below names
both.

**Pre-release ended with `v0.2.0-alpha.1`**: a migration a release shipped is
never edited, renamed, squashed or deleted, and `scripts/squash-migrations.sh`
refuses. `scripts/release-line.json` names that tag and lists every release;
the fold adds the new one (below).

## 1. Before the tag

**Release checks these** (its `preflight` job, `scripts/release-preflight.mjs`;
one line per check, `pass` or `refuse`, every reason at once):

- The inputs, and that it was dispatched from `main`.
- The commit C is on `main`'s first-parent line. Left empty, C is the commit
  the counted nights ran (below). Under a waiver of the nights it is given,
  never empty (§2, *When the owner waives the nights*).
- The tag is free, or is an annotated tag Release itself made at C (a re-run);
  no branch is named like it.
- The names agree: the candidate's own `scripts/release-names-agree.mjs`, and
  `openapi.yaml`'s `info.version`.
- **The changelog is folded:** `[Unreleased]` holds no entries, and the
  version's section is dated no more than seven days before the run and no
  later than the day after.
- **`main` is green for C:** C's own push run of CI on `main` ran and passed
  `lint`, the unit tests, `ui-tests`, the integration tests on arm64 and
  `ci-complete`, none skipped (a merge of workplans alone skips the suites and
  still reports success), and C's push run of Security Scan is green. While
  CI's push jobs run on GitHub's runner during the alpha, each of the two
  suites is split over several runners, and every leg must have run and
  passed: `unit-tests (1)` to `(8)`, and `integration-tests (ubuntu-24.04-arm,
  1)` to `(3)`. A leg that is missing, failed, was cancelled or was skipped
  refuses the commit by its own name. Once the repository variable
  `CI_PUSH_ON_SELF_HOSTED` turns the push jobs back to the self-hosted runner,
  each suite is one leg, `unit-tests (all)` and `integration-tests
  (self-hosted)` (`ci.yml`'s header). Until 2026-12-26 a push ran one leg of
  each on GitHub's runner too; a commit whose run is of that shape is not
  taken any more. A release is cut on a fold, and every fold since has a run
  in shards.
- **Nothing a release would refuse in C's images** (`image-scan-clear`; the owner's *"Scan 2: a"*
  of 2026-12-02, workplan 0119): the newest Security Scan run on `main` at exactly C whose image
  jobs ran (a dispatch with `image_scans` left on, or the daily schedule) passed its `Image scan
  report`, began after C's own Images push run published `:edge`, and keeps the artifact
  `image-gate`. Read against C's own `scripts/image-scan-accepted.json` on the day of the
  preflight, it may hold no critical or high finding with a fixed version in an image of a
  production tier or the shipped tier (`scripts/image-scan.mjs`, `IMAGE_TIERS`) that the list does
  not accept, and no such image may lack its report. Not a test-only image's, and not the newest
  release's own images (`ownpace-<image>-release`): this release replaces them. A finding with no
  fixed version blocks nothing and stays in the scan's report. **The accept list** holds one entry per finding: the image as the scan names it, the CVE or
  advisory id and the package, with the owner's reason, the day it was decided, `the owner`, and
  its last day, at most 30 days after the decision. It holds through that day (UTC); the day
  after, its finding blocks again and the entry is a refusal of its own until a pull request
  removes it or extends it in the owner's new words. Only a reviewed pull request adds one,
  quoting the owner, and the preflight reads the list at C, so it merges before the fold.
  The file's other list, `unfixed`, is no decision and the preflight never reads it: findings no
  version fixes, read and found out of reach, which code scanning is not sent for at most 30 days
  (docs/testing.md).
  The scan's own runs stay report only: a CVE published overnight never turns `main` red, and
  the scan's summary leads with what a release from its commit would refuse, image by image.
  Between releases a run on `main` that reads a refusal also keeps one issue open,
  *A release from main would be refused by the image scan*: what refuses, one by one, and the two
  ways out, with a comment when something new refuses, and closed by the first run that reads
  nothing a release would refuse (since 2026-12-18, workplan 0119). Its being open is the sign to
  act before the fold, not on the morning of the tag. The `Image scan report` job fails for an
  image whose report is missing or cannot be read, never for an issue: one it could not keep,
  after three tries of a call, is a warning in the run and a line in its summary, and the next
  run on `main` keeps it.
- **C's payload ran on Windows:** the newest dispatched run of
  `windows-payload.yml` on C is green and its `smoke` job passed, which starts
  the win-x64 payload on a hosted `windows-2025` runner (Phases 1 and 2 of the
  [Windows runbook](./windows-appliance-runbook.md)) and upgrades the payload
  of the release before it to it in place (workplan 0181 T5). A win-arm64 run is
  green with `smoke` skipped, and is refused. Release runs the workflow again
  on the tag, but only after Security Scan has made the release page and
  beside the images, so this is the run that shows a Windows failure while
  nothing is published yet (`windows-smoke-green`).
- **The nights**, as [workplan 0141](./workplans/0141-proof-before-strangers.md)
  T14 defines them (`scripts/release-nights.mjs`): the newest two completed
  scheduled runs of E2E (managed) both ran C and are green on every attempt, no
  night is missing, and the four scheduled E2E (self-hosted) runs of those
  nights ran C and are green on every attempt. Unless the owner waives them
  (§2, *When the owner waives the nights*): their refusals are then notes.
- **One green run of each E2E gate on C, whatever is waived**
  (`e2e-managed-green` and `e2e-selfhost-green`, since 2026-12-23:
  `v0.2.0-alpha.41` was tagged on a commit neither gate had run). Nights that
  hold are that proof. Without them, a run counts when its commit is C and its
  schedule or a dispatch started it, on whatever branch. A re-run counts as its
  last attempt ended. A cancelled run is no answer: it is passed over and
  named, since GitHub also cancels one that ran past its time limit. A red one
  refuses until that run itself is re-run and passes, though a newer one is
  green: one run of E2E (self-hosted) drives one database, and the record does
  not say which.
- **It waits for C's own runs** (since 2026-12-23, the owner's yes): while CI, Security Scan, the
  image scan, the Windows run or a run of either E2E gate on C has not ended, and nothing else
  refuses, the check step reads that run again every minute until it ends, for 75 minutes at most,
  and its log says what it waits for. So Release can be dispatched as soon as the Windows run, the
  image scan and the E2E runs of C have been started, while CI still runs. It never waits for what a
  wait cannot change: a changelog not folded, a run that is red or was never started, a CI job that
  has already failed, a scan that began before C's images were published and nights that do not hold
  are refused at once. A run that ends red ends the wait. After 75 minutes the run is refused as
  still running, unless a green run of the same gate stands beside it. A note, `waited`, says how
  long it waited and for what, or why it did not.
- **Upgrade gates against the PREVIOUS release**, read rather than eyeballed
  (`scripts/release-upgrade-gates.mjs`): each chain's upgrade test runs with
  `UPGRADE_FROM_REF` set to the release before (without it each starts from
  its own default, which is not the previous release), and every case must
  have run and passed; a skip is a hole, not a pass. A chain whose test does
  not exist at C is "not exercised", and the preflight refuses. The line for
  each chain gives its migration count at the release before and at C.
  `two-chains.unit.test.ts` is not an upgrade proof and is not counted: it
  adopts a database that predates the managed chain. On a pull request, with
  no `UPGRADE_FROM_REF`, each gate starts from two releases: its chain's
  oldest supported one and the newest one in `scripts/release-line.json`,
  and the managed chain's proof runs on Postgres 18 as well, in the
  integration suite
  (`packages/managed/src/migrate-upgrade.integration.test.ts`). By hand, after
  `git fetch origin tag <previous-tag>`:
  - **the shared chain's gate:**
    `UPGRADE_FROM_REF=<previous-tag> pnpm vitest run --project unit packages/ledger/src/migrate-upgrade.unit.test.ts`,
    and confirm the six `skipIf(!HAVE_REF)` tests **executed**, including the
    downgrade refusal;
  - **the managed chain's upgrade proof:** the same with
    `packages/managed/src/migrate-upgrade.unit.test.ts`, and confirm the seven
    `skipIf(!HAVE_REF)` tests **executed**. It applies both chains as the
    previous release did, with that release's own migrators, then this
    build's, and compares the result with a fresh install. A release before
    the managed chain (rc.1) is refused by name.
- The workflows Release dispatches, as C has them, take the inputs it passes.
- And it says, without refusing: whether the `release` environment asks a
  reviewer, the open critical and high code-scanning alerts on `main` (the
  pull request's `Trivy` check blocks new ones, and the advisory gate and the
  image gate above are what refuse), the commits on `main` after C, what the
  release before is missing, and what it does not check. The alerts are read
  whole, every page, and printed as a total and then one `note code-scanning`
  line per tool and category: the repository's filesystem scan, and each
  image of the daily image scan (`trivy-image-<name>`, which names the image), with the
  category's counts and its five most alerted rule ids, critical first. That
  is where to start a triage before the fold.

**You do these:**

- [ ] **The fold**: rename `[Unreleased]` to the version and the date (the day
      the pull request merges, in your own time zone), and start a fresh empty
      `[Unreleased]` above it. In the same pull request, add the version's tag
      (`v<X.Y.Z>`) as the last of `releases` in `scripts/release-line.json`:
      until Release tags it, it is the release being prepared, and from the
      tag on it is every upgrade gate's newest starting point.
      `every-release-is-a-starting-point.unit.test.ts` fails every pull request
      once a `v*` tag exists that the list leaves out. The release body links to this section: it is
      the release's prose. It is a pull request like any other, and it merges
      **last**: it is C, its own push run is the CI that counts, and **the
      freeze** starts with it (0141 T14 says what the freeze is). Merge it
      before 23:30 UTC, so the appliance nightly's runs that night are on C.
- [ ] The version bump, if it is not done yet: `version` in the root
      `package.json` and `info.version` in `apps/api/docs/openapi.yaml`.
- [ ] **The image scan of C:** once the fold has merged and C's Images run on `main` is green
      (it publishes `:edge`, which the scan reads as what C ships), Actions → Security Scan →
      Run workflow on `main`, `image_scans` left on, while `main` is at C. The daily schedule
      counts too, when it ran on C after that Images run. The run's summary opens with what a
      release from C would refuse. A finding that blocks is fixed in a pull request, which makes
      a new C, or the owner accepts it in `scripts/image-scan-accepted.json`, in a pull request of
      its own that merges before the fold. A finding in an image upstream ships (one with no fix
      of ours) is the owner's to accept or not; nobody else adds an entry.
- [ ] **The Windows run of C:** once the fold has merged, Actions →
      Windows payload → Run workflow on `main`, `platform` win-x64, while
      `main` is at C (the freeze keeps it there), and see its `smoke` job
      green. The preflight refuses C without it. Nobody needs a Windows
      machine for it.
- [ ] **The E2E runs of C, when its nights are waived:** once the fold has
      merged, on `main` while `main` is at C: Actions → E2E (managed) → Run
      workflow, and Actions → E2E (self-hosted) → Run workflow twice,
      `persistence` postgres and then pglite. They run one after another on
      the self-hosted runner, some 7, 10 and 12 minutes. The preflight refuses
      C without a green run of each gate, and waits for one that still runs. It
      cannot tell which database a run drove, so that both ran is yours to
      see. Once `main` has moved past C, a branch made at C is as good.
- [ ] **Your own look at C on the OTA stack**, when the release is to go to
      live. C's E2E (managed) run left the app there at C, and the site beside
      it (`www-ota.sh`, its last step). Both name the version and the commit,
      the app under its menu and the site at its foot. Look at what the
      changelog says is new, best on a phone. What the gate cannot judge is
      how it reads and looks. A mistake found now is mended in this release,
      and after the tag in the next one. What only shows after days (a
      question that comes after thirty of them) is looked at in a picture.
- [ ] `scripts/upgrade-drill.sh` on a Docker host (the box): previous
      release image, real volumes, swap to HEAD in place, healthy after a
      further restart. The drill upgrades the appliance, so it applies and
      compares the shared (ledger) chain only; the managed chain's proof is
      its upgrade test above, which the preflight runs. The drill says when
      it is vacuous (tag == HEAD, or the chain has no new migration), and a
      vacuous pass does not count. Release lists it as not checked. From a
      release before 0.2.0-alpha.28 the upgraded appliance carries its
      PostgreSQL 18 directory over to 19 at its first start (workplan 0181),
      and the kept `pglite.postgresql-18-…` directory is beside the new one in
      the drill's volume. The drill reads both from the appliance's log and
      fails without either; a carry-over is an upgrade of its own, so such a
      run is not vacuous though no migration moves.
- [ ] **Before the first non-demo tenant beyond the alpha** (not per release,
      but check it here because this list is what gets read): CI and the live
      managed stack are not on the same machine — see the operator runbook,
      "This box also runs CI". The alpha is the one exception: `ownpace-live`
      runs on the reference machine beside the OTA stack and CI, under
      [workplan 0132](./workplans/0132-the-alpha-and-the-nightly-gate-on-one-box.md)'s
      conditions (names per project on one Docker daemon; the gate refuses
      live's `.env`; live moves only by hand, from a tag). Demo data and a
      hand-picked alpha make it tolerable; a customer's mailbox credentials do
      not.
- [ ] Managed stack smoke if the release touches it:
      `deploy/compose/smoke-managed.sh` (includes the web `/api` proxy
      assertion); the nightly runs it every night.

## 2. The tag: dispatch Release

1. **Any day:** Actions → Release → Run workflow, `version` set
   (`v<X.Y.Z>`), `mode=preflight`. It writes nothing. Its summary lists
   every refusal.
2. **After the fold and two green nights on it:** the same, `mode=release`,
   `commit` empty. The preflight runs again, waiting for a run of C that has
   not ended (§1), and the run then waits at the
   **approve** job until you approve it in the `release` environment. That
   click is the say-so, recorded with your name and the time. It is a record
   and a guard against accidents, not a boundary: anyone with write access
   can still push a tag by hand.
3. After the approval it runs, in this order:
   - **gate scan:** a branch `release-gate/<tag>` at exactly C, Security Scan
     dispatched on it (`image_scans: false`) and waited for, the branch
     deleted. Advisories are read live, so this scan, minutes before the tag,
     is the one that counts. The branch is made only when C is on `main`
     (a dispatch on it runs C's own workflow file, with a write token), and
     the gate passes only when every image job of that run was skipped.
   - **tag:** peels the tag first: when it is already Release's at C (a
     re-run), it carries on and reads nothing else. Otherwise it reads the
     nights again (the approval may have waited days), checks C is still on
     `main`, peels the tag again, and makes the annotated tag with the
     workflow's own token (`POST git/tags`, `POST git/refs`). Its message names
     the Release run and every run that proved it: cite it in the deploy log.
     A tag counts as Release's only when that run is a release-mode dispatch
     of `release.yml` on `main` and its `tag` job ran: a message can be typed
     by hand. A tag is never moved.
   - **publish:** Security Scan on the tag, then `images.yml` and
     `windows-payload.yml` (`platform=win-x64`) on the tag, each dispatched
     and waited for. Before each, the tag must still be Release's at C and no
     branch may share its name: a dispatch names the tag by its short name,
     which a branch of that name would answer to.
   - **verify** (§3).

A tag made with the workflow's own token starts no `push` workflow, which is
why Release dispatches each publisher on the tag itself: each sees
`github.ref` = `refs/tags/<tag>` and `github.sha` = C, exactly as on a pushed
tag, so their tag conditions and the names check hold as they are.

**When something fails.** Re-run the run's failed jobs, or dispatch
`mode=release` again: the tag is reused when it is Release's at C; a
publisher run that already passed on the tag is reused, one still running is
waited for, and a failed one has its failed jobs re-run, once, never a fresh
dispatch (that would rebuild and re-push every image). A dispatch is never
sent twice: after an error it looks for the run, and when it finds none it
stops and says so. A run it has just dispatched can answer 404 for a moment,
before every reader of GitHub's API serves it: until the run has answered
once, Release reads it again every five seconds, for five minutes, and only
then stops. Re-running the failed jobs is the way back when the tag
job failed after it made the tag: the tag job then finds its own tag and
carries on without reading the nights, while a fresh dispatch refuses that
tag (its run's tag job did not succeed). A fresh dispatch days later is
refused at the preflight if newer nights ran another commit; use
`mode=verify` then, and dispatch a single publisher on the tag by hand from
the Actions tab if one is missing; Security Scan with `image_scans` off, which
the Actions tab leaves on: a dispatch on a tag that asks for the image scans is
refused (§4). A run you cancel stops: only the gate
branch and the rehearsal tag are cleaned up after it.

**When `verify` finds a published image without a signature**, that release is
no start for an upgrade: an operator's check refuses the image, and so does the
upgrade gate of E2E (self-hosted), on every commit after the tag. Name the
version in `PUBLISHED_UNSIGNED` in `scripts/previous-release.mjs`, with the
reason. The gate then starts from the release before it, and the next version
can be proven. Happened once, with `v0.2.0-alpha.41`.

**The other modes:** `rehearse` is the preflight plus the gate scan, and no
tag; while the nights pick no commit it needs `commit` set to a commit on
`main`'s first-parent line (`main`'s head, for instance). A commit that is not
on that line ends the run red at the preflight, before any gate branch is
made: the record's refusals are carried to the end of the run, the ones that
say which commit it is are not. It ends red with the preflight's count when
the real run would have stopped there, and its gate scan shows every job but
the repository scan skipped: the image scan's three and, since 2026-12-02, the
three that scan a pull request's changed image. `rehearse-tag` makes a throwaway annotated tag
`rehearsal-<run number>` at `main`'s head, dispatches Security Scan on it,
expects the names check to refuse it ("not a release name") before anything
installs and with no release made, and deletes it. `verify` checks what an
existing tag published (§3).

**The names check, by hand.** `git fetch origin --tags`, then
`node scripts/release-names-agree.mjs v<X.Y.Z>`: it refuses a tag that is not
`v` plus the root version, a version with no `## [<X.Y.Z>] - <YYYY-MM-DD>`
section in `CHANGELOG.md`, and a tag SemVer orders at or below a release
already tagged. `images.yml`, `security-scan.yml` and `windows-payload.yml` run
the same check as their first step after the checkout (in `windows-payload.yml`,
in `build` and again in `release`, the job that attaches), so a tag whose names
disagree publishes nothing. Run it with the commit you are about to tag
checked out: it reads `package.json` and `CHANGELOG.md` from the working tree.
Once a newer release is tagged, a re-run or a dispatch of an older tag's
workflows is refused by the same rule, because that tag now sorts below one
that exists. Cut a new tag instead of re-running an old one.

### When the owner waives the nights

A security fix that must go out today waits on these nights and on three
other waits; [security-fix-fast-path.md](./security-fix-fast-path.md) puts
every switch and the order on one page.

The owner has waived them for each alpha since `v0.2.0-alpha.3`, and testers
run these releases since the launch on 2026-12-22. A waiver covers the wait for
scheduled nights and never the proof: C still needs one green run of E2E
(managed) and one of E2E (self-hosted) (§1). It replaces the tag pushed by
hand, so the order above holds.

**Which versions.** Only those in `WAIVER_VERSIONS` in
`scripts/release-nights.mjs`, each there with the owner's words and the day:
today `v0.2.0-alpha.3`, `v0.2.0-alpha.4`, `v0.2.0-alpha.5`, `v0.2.0-alpha.6`, `v0.2.0-alpha.7`, `v0.2.0-alpha.8`, `v0.2.0-alpha.9`, `v0.2.0-alpha.10`, `v0.2.0-alpha.11`, `v0.2.0-alpha.12`, `v0.2.0-alpha.13`, `v0.2.0-alpha.14`, `v0.2.0-alpha.15`, `v0.2.0-alpha.16`, `v0.2.0-alpha.17`, `v0.2.0-alpha.18`, `v0.2.0-alpha.19`, `v0.2.0-alpha.20`, `v0.2.0-alpha.21`, `v0.2.0-alpha.22`, `v0.2.0-alpha.23`, `v0.2.0-alpha.24`, `v0.2.0-alpha.25`, `v0.2.0-alpha.26`, `v0.2.0-alpha.27`, `v0.2.0-alpha.28`, `v0.2.0-alpha.29`, `v0.2.0-alpha.30`, `v0.2.0-alpha.31`, `v0.2.0-alpha.32`, `v0.2.0-alpha.33`, `v0.2.0-alpha.34`, `v0.2.0-alpha.35`, `v0.2.0-alpha.36` and `v0.2.0-alpha.37`, `v0.2.0-alpha.38`, `v0.2.0-alpha.39`, `v0.2.0-alpha.40`, `v0.2.0-alpha.41`, `v0.2.0-alpha.42`, `v0.2.0-alpha.43`, `v0.2.0-alpha.44`, `v0.2.0-alpha.45`, `v0.2.0-alpha.46`, `v0.2.0-alpha.47`, `v0.2.0-alpha.48`, `v0.2.0-alpha.49`, `v0.2.0-alpha.50`, `v0.2.0-alpha.51`, `v0.2.0-alpha.52`, `v0.2.0-alpha.53`, `v0.2.0-alpha.54`, `v0.2.0-alpha.55`, `v0.2.0-alpha.56`, `v0.2.0-alpha.57`, `v0.2.0-alpha.58`, `v0.2.0-alpha.59`, `v0.2.0-alpha.60`, `v0.2.0-alpha.61`, `v0.2.0-alpha.62`. A waiver for any other version is refused. The
next one is a pull request that adds its version there, quoting the owner,
merged before the dispatch; the guard holds that each is a pre-release.

Dispatch Release **from your own account** with `waive_nights` set to the
reason, in your own words, and `commit` set to the full commit to tag: the
fold's squash on `main`. Whoever dispatches is the one the tag names, so a run
whose actor is an app's bot (`…[bot]`) is refused, and an agent does not
dispatch a waiver in your name. There are no nights to pick a commit, so a
waiver with `commit` empty is refused. Run `mode=preflight` first, then
`mode=release`.

**What it does.** In `preflight`, `rehearse` and `release` mode the nights are
read as always. If they do not hold, their refusals become notes, the first of
them quoting your words and naming the run's actor; the preflight's summary
says so under its title, the tag job's summary lists it, and the tag's message
has a line of its own after *Proved by*, your words as a JSON string (a `"` in
them comes out as `\"`):

```text
Nights waived by <actor>, in their words: "<the reason>"
```

If the nights hold, the waiver is not used: the preflight's summary says so,
and the tag's message names the nights as it always does. **The tag job is
bound by what the preflight did** (its output `waived`): when the nights held
there, the tag job reads them again as in a run without a waiver, and if they
stopped holding between the preflight and the tag, it refuses and writes
nothing. Dispatch again; that preflight then uses the waiver, and says so. A run
that refused before it read the nights (a waiver with `commit` empty, for one)
says the nights were not read, never that they were waived.

**What it does not waive.** Everything else refuses as it does without it: C
on `main`'s first-parent line, the tag free, the names and `openapi.yaml`'s
version, the changelog folded and dated, C's own push run of CI with the whole
suite run and Security Scan's push run green, one green run of each E2E gate on
C, the image scan and the Windows run of C, the callees, the upgrade gates,
the gate scan minutes before the tag, and the approval in the `release`
environment.

**The text.** It is written into a public tag and two job summaries, so it is
one line of at most 300 characters, with a letter or a digit, and no backtick,
`<`, `$(`, `${`, `@`, control character or character that shows nothing (a
private-use or unassigned one, a lone surrogate, a Hangul filler, the braille
blank). The preflight refuses anything else, says why, and does not repeat it.
It reaches the scripts only as an environment variable, like every input.
`verify` and `rehearse-tag` read no nights and refuse a waiver.

**A record, not a boundary.** Like the approval: anyone who can dispatch can
type it, and in release mode the run still waits for your click. Nor is the
preflight a boundary against C's own code: C's names check and install run in
the preflight job before its check and its verdict, and can rewrite their
environment, the lines file and the summary. What counts is the tag job's own
read of the input, in a job of its own, with the version and actor checks
above. The release page's body is Security Scan's and does not carry the
waiver: when you write the release's prose (§4), say it there too.

### Break-glass: a tag pushed by hand

When Release cannot run (GitHub refuses the workflow's token, for instance;
fewer nights is the waiver above, not this), the tag is pushed by hand, from
the commit the names check passed on:

```bash
git tag -a v<X.Y.Z> -m "Ownpace v<X.Y.Z>"
git push origin v<X.Y.Z>
```

Its gap: the four workflows run side by side, nothing waits for the scan, a
red scan leaves the release without its body and `bom.json` while the images
and the zip ship, and CI runs beside them without holding anything back. Write
the acceptance in the deploy log, and run Release with `mode=verify` on the tag
afterwards.

A hyphenated version (`v0.2.0-rc.1`) is a SemVer pre-release: the GitHub
release is marked prerelease and **`latest` image tags are withheld**
(metadata-action `latest=auto`). The first non-hyphenated tag is the first
time the `latest` channel exists — check it appeared.

## 3. What a tag publishes (verify checks each)

| Workflow | Produces | What `verify` checks |
|---|---|---|
| `security-scan.yml` | the GitHub release, first under Release, with its generated body (pull lines, verify one-liner, changelog link) and `bom.json` (CycloneDX SBOM) | published, the pre-release flag right, exactly one generated block, the changelog link, `bom.json` attached, CycloneDX, naming the version |
| `images.yml` | `ownpace-{api,web,selfhost,worker}:<X.Y.Z>` multi-arch on GHCR, cosign-signed by digest | linux/amd64 and linux/arm64, the revision label C, `sha-<C>` the same index, `latest` withheld from a pre-release, and `cosign verify` by digest with the exact identity `https://github.com/Robbes/Ownpace/.github/workflows/images.yml@refs/tags/<tag>` and then the documented one: `cosign verify ghcr.io/robbes/ownpace-selfhost:<X.Y.Z> --certificate-identity-regexp '^https://github\.com/Robbes/(open-migrate|ownpace|Ownpace)/' --certificate-oidc-issuer https://token.actions.githubusercontent.com` |
| `images.yml` (its `image-sboms` job, from `0.2.0-alpha.20` on) | one SPDX file per published image and platform, `ownpace-<image>-<X.Y.Z>.linux-amd64.spdx.json` and `….linux-arm64.spdx.json`, eight in all: the SBOM attestation each index carries, read back from GHCR by digest | each attached and not empty, SPDX 2, listing operating-system packages, and named after the index `<X.Y.Z>` resolves to now (`ghcr.io/robbes/ownpace-<image>@sha256:… linux/<arch>`); a tag before alpha.20 gets a note |
| `windows-payload.yml` | `ownpace-appliance-win-x64-v<X.Y.Z>.zip` attached to the release by its `release` job, only after its `smoke` job ran that payload on a hosted `windows-2025` runner (Phases 1 and 2 of the Windows runbook, and the upgrade in place from the release before) (unsigned — SmartScreen prompt documented in the runbook) | attached, its `SHA256SUMS.txt` holds for every file, and its `node.exe` hashes to the sum the tagged commit pins (`NODE_RUNTIME_SHA256` in `scripts/package-appliance.mjs`, read at the commit; a tag from before 2026-11-01 gets a note) |

And `GET /version` on the selfhost image, started on PGlite: the version and C.

**What each SBOM covers, and what it cannot see** (SBOM-1, 2026-11-24). A release carries two
kinds of list, and neither replaces the other:

- **`bom.json`** (CycloneDX, Security Scan) is made from the lockfile. It lists the npm packages
  the workspace resolves, including what ends up inside a bundle: the web build's assets and the
  appliance's esbuild bundle. It sees nothing of the images: not the Debian packages of the
  distroless runtime under api, worker and selfhost, nor the Alpine packages of nginx under web.
- **`ownpace-<image>-<X.Y.Z>.<os>-<arch>.spdx.json`** (SPDX 2.3, `images.yml`) is the SBOM each
  published index carries as an attestation beside its provenance. BuildKit makes it while
  building, with the generator `images.yml` pins on both build steps
  (`docker/buildkit-syft-scanner:1.13.0`, by digest; the pin watch's row says when its `stable-1`
  channel moves), scanning the image's final filesystem: the OS packages of the base and the npm
  packages installed under `node_modules` in the image. It cannot see inside a bundled
  JavaScript file, because that is one file and not an installed package: for that, read
  `bom.json`. Each build leg reads it back from GHCR by the digest it pushed and splits it per
  platform (`scripts/image-sbom.mjs`), naming the document after the image by digest and
  platform and adding a one-line `comment` that says the same; nothing else in it is changed.
  On a push to `main` the files are kept with the run
  (`image-sbom-<image>-<commit>`), so every merge proves them before a tag needs them; on a tag
  the `image-sboms` job checks that all eight are there and attaches them, `--clobber`, since a
  re-run of `images.yml` on the tag pushes a new index and the files must describe the one the
  tag names. One image whose SBOM cannot be read fails its leg and attaches nothing.
- The same SBOM can be read from the image itself, without the release:
  `docker buildx imagetools inspect ghcr.io/robbes/ownpace-selfhost:<X.Y.Z> --format '{{ json .SBOM }}'`.
- Not covered by either: the database, pooler and GoAccess images (`deploy/compose/postgres`,
  `deploy/selfhost/postgres`, `deploy/compose/pgbouncer`, `deploy/compose/goaccess`). This
  repository builds them on the machine that runs them and publishes none, so there is no
  published image to carry an SBOM; the daily image scan in Security Scan reads them.

`ownpace-worker`, the managed edition's job worker (ADR-0054), is published from
`0.2.0-alpha.16` on (`FIRST_RELEASE` in `scripts/release-verify.mjs`): `verify` on an older tag
notes it rather than refusing, and the daily image scan reads its release from that tag on.

**The owner's step once, before alpha.16 (workplan 0167 T7).** The first `main` run of `images.yml`
after the worker's image merges creates `ghcr.io/robbes/ownpace-worker`, and GHCR may create a new
package private (it did so for `ownpace-task-base`, workplan 0119). The image scan and
`verify` pull anonymously, so a private package fails the scan's worker leg and alpha.16's
`verify`. After that run, in the package's settings on GitHub, set its visibility to public, as
the other images are, and check a pull with no login:

```bash
docker logout ghcr.io
docker pull ghcr.io/robbes/ownpace-worker:edge
```

Do it before the next weekly scan and before the alpha.16 tag.

Until alpha.18 the managed tasks also ran on a prebuilt base, `ownpace-task-base`, which
`images.yml` built from `main` only and a release carried as the digest
`apps/worker/trigger.config.ts` named; `verify` checked it. alpha.18 removed Trigger.dev, the
base and that check with it (workplan 0167 T9): the jobs run in `ownpace-worker`, verified
above as the other images are.

**CI.** A tag the Release workflow makes runs no CI: its token's events start
no push run, and Release dispatches only the three publishers. C's own push
run on `main` stands in for it, and the preflight refused C unless that run
ran the suite. A tag pushed by hand runs `ci.yml` beside the publishers; it
holds nothing back.

**Who creates the release.** Under Release, Security Scan on the tag, before
anything else ships. Under a hand-pushed tag, whichever of Security Scan,
`windows-payload.yml` and `images.yml`'s `image-sboms` job attaches first.

**The half-published state.** Security Scan attaches the body and `bom.json`
before its last step, which fails the run when Trivy or the SARIF upload
failed. So a scan on the tag can end red with the release page already made,
listing pull lines for images that are not published yet: Release stops there
and publishes nothing else. Read why the scan failed. When it was an outage,
re-run Release: it re-runs the scan's failed jobs, and the attach adds only
what is missing. A `bom.json` already on the release is left, never replaced,
and a body that already holds the generated block (its `cosign verify` line)
is not appended again; the log says which (since 2026-11-22). A release whose
body holds two blocks from before then is refused by verify until you delete
one by hand. When it was an advisory, the way out
is a new version: the tag's lockfile will fail the same way every time.

**A payload that fails on Windows on the tag.** `windows-payload.yml`'s
`smoke` runs after Security Scan made the release page, beside `images.yml`.
When it ends red, `release` is skipped, so the images are pushed and signed
and the page lists them, with no zip: verify refuses the missing zip. Release
re-runs the run's failed jobs once (§2, *When something fails*), and a runner
that was only slow or broken passes then and the zip is attached. A payload
that really fails on Windows fails the same way every time: read the
`appliance-logs-…` artefact, fix it, and cut a new version. The preflight's
`windows-smoke-green` makes this rare, since C's payload passed the same job
before the tag; the tag's run builds the payload again from the same
commit, so what is left to fail there is mostly the runner, and since the
upgrade in place (0181 T5), the download of the release before's zip.

**`mode=verify` on an existing tag.** `v0.2.0-alpha.1` refuses only its
missing `bom.json`: its tag's scan failed before the SBOM step, and nothing
regenerates one (a re-run fails the same way on the tag's lockfile). The owner
pasted a note saying so into its body by hand, since a session does not edit
releases. `v0.1.0-rc.1` refuses: no generated body and no Windows zip.

## 4. After

- [ ] Edit prose into the release body if the generated pointers need
      context (the workflow appends to an existing body once, never
      overwrites it, and keeps the `cosign verify` line it uses to tell it is
      there).
- [ ] **The image scan after the tag:** dispatch Security Scan **on `main`
      at the release commit**, with `image_scans` left on: on `main` while
      its head is still C, which a dispatch names by branch, never on the
      tag. A run on a tag ref is a release run, whose release steps run
      (they add only what the release is missing), and an image report
      keeps issues on `main` only. Since 2026-11-22 a dispatch on a tag that
      asks for the image scans is refused at its first step with that
      sentence, and its image jobs skip (alpha.15's ran on the tag, replaced
      the `bom.json` verify had read and appended its body a second time).
      It is report only, as the daily schedule is: a finding published since
      the tag shows in its summary's first section as what the next release
      would refuse, and fails nothing.
- [ ] Announce; the changelog section is the text.

`GET /version` on a pulled image is checked by Release's verify job.

## 5. Deploying a release to ownpace-live

`ownpace-live`, the stack testers use, runs release tags and nothing else. Its
script is
`deploy/compose/deploy-live.sh <tag>`, run from `~/ownpace-live` with the hold
on and the drain done. The steps, and what the script refuses and checks, are
in [managed-bring-up.md](./managed-bring-up.md#updating-a-running-deployment),
*`ownpace-live`: a release tag, with `deploy-live.sh`*, and step by step in its
*A deploy, step by step*.

Most of this list is read by `./deploy/compose/deploy-check.sh` (workplan
0187): `before <tag>` right before the deploy (the shell's Node and pnpm, the
tag and the Release run its message names, the hold and the drain, the copy,
the dry run), `after <tag>` right after it (what runs, what the site serves,
the migrations, the jobs, the credentials and the visits), and `afternoon
<tag>` after the first daily duties. Each prints one line per check and ends
`ALL OK (<n> checks)`, or `STOP: <k> of <n> checks failed` and exits 1. `after`
writes the citation this list asks for: one `#` line in `deploys.log` with the
Release run, what proved the tag and the waiver, from the tag's message, once.

- [ ] **The shell you deploy from runs Node 26.** In that shell,
      as yourself, in `~/ownpace-live`: `command -v node` names the node the
      deploy runs on and `node -v` says `v26.x`; `pnpm -v` says the version
      `package.json`'s `packageManager` names (any pnpm that runs it there is
      enough; Node 26 ships no corepack);
      `dpkg-query -W -f='${Status} ${Version}\n' libatomic1` says
      `install ok installed`. A system Node another service on the host runs on stays as
      it is: a Node 26 of your own (nvm, fnm, or the tarball in a directory
      you own) goes first on your `PATH`, and pnpm installs into it without
      `sudo`. Run the deploy in that shell, as yourself, not under `sudo`,
      whose `secure_path` finds the system's node. The script runs `pnpm
      install` and the site build on that node (until alpha.18 the task
      deploy too), and pnpm
      only warns (`Unsupported engine`) below `engines` and goes straight on
      to the rebuild; the script itself refuses a node below the tag's
      `engines`, before anything moves, naming the node's path and version.
      A deploy started from a checkout of `v0.2.0-alpha.3` or earlier runs
      that release's script, which reads no Node: there the reading is the
      check. The readings and the steps are in
      [managed-bring-up.md](./managed-bring-up.md#the-node-in-the-shell-you-deploy-from).
- [ ] The tag is the one §2 made: annotated, on origin, and the root
      `package.json` at its commit says the tag without its `v`. The script
      refuses anything else: *"live runs releases: name a release tag"*.
- [ ] Its commit is one the nightly gate ran green (§1, *The nights*).
      Release refused to tag otherwise, and the tag's message names the
      Release run and the runs that proved it: cite that in the deploy log.
      A tag cut under a waiver says so in its message
      (*Nights waived by …*): cite that line as the acceptance. A tag pushed
      by hand carries no such proof, and the owner accepts fewer in writing in
      the deploy log.
- [ ] Its commit has `deploy/compose/exposure-check.sh`, and live's `.env`
      has `EXPOSURE_ALLOW` naming every address, other than loopback, that a
      container on the machine is published on on purpose, and, when
      containers that are not Ownpace's publish beyond loopback,
      `EXPOSURE_NOT_OURS` naming them. A tag without the script cannot pass
      the exposure check, and neither can a machine with such an address or
      container the lists leave out, nor a tag whose script predates
      `EXPOSURE_NOT_OURS` on a machine that needs it: the deploy does not take.
- [ ] With the hold on and the drain done, `deploy-live.sh --dry-run <tag>`
      said one-way or reversible, and moved nothing. If one-way, the way back
      that is not forward is the copy `deploy-live.sh` takes itself, right
      before its checkout. No dump by hand: one left in the checkout makes the
      deploy refuse, and one anywhere else is deleted by nothing, while the
      privacy policy (§9) says a copy goes within 7 days.
- [ ] The script said the deploy took: `/api/version` on live names the tag's
      commit and version, `/api/ready` answers 200, `/api/auth/mode` answers
      `managed`, and the exposure check passed.
      **The deploy from `v0.2.0-alpha.2` (or earlier) to `v0.2.0-alpha.3` (or
      later) runs twice.** The first run is alpha.2's script, the copy the
      checkout had before it moved, and it asks the api container with
      `printenv`, which the distroless API has not got. Live moves to the tag,
      and that run prints this, then that the copy before this update is kept
      and that the deploy is logged as `did-not-take`, and exits 3:

      ```text
      [deploy-live] the deploy did not take: v0.2.0-alpha.3 is checked out, and
          NODE_ENV: the api container could not be asked (docker compose exec -T api printenv NODE_ENV).
      [deploy-live] The hold stays on. Nothing was lifted. Fix the cause and run this again with v0.2.0-alpha.3, or name another tag; the next deploy is compared with v0.2.0-alpha.3 too.
      ```

      When that `NODE_ENV` line is the only one under it, run it again, the
      hold still on, naming the tag the first run named; the tag's own script
      reads `NODE_ENV` from Docker and says the deploy took
      ([managed-bring-up.md](./managed-bring-up.md#the-deploy-from-alpha2-to-alpha3-runs-twice)):

      ```bash
      git checkout -- apps/worker/package.json    # the task deploy strips its last newline; the second run refuses a tree that is not clean
      ./deploy/compose/deploy-live.sh <tag>       # the same tag the first run named: v0.2.0-alpha.3 for the alpha.2 to alpha.3 deploy
      ```

      For the alpha.2 to alpha.3 deploy, keep the copy before the update once
      the second run says it took, before a pass can prove the update: it is
      live's only quick way back from the Trigger.dev images built here.

      ```bash
      ./deploy/compose/env-upsert.sh deploy/compose/.env COPY_DELETE_WHEN_PROVEN=false
      ```

      Delete it by hand with `./deploy/compose/copy-before-update.sh delete`
      once the task runner has run real work for a few days, and set the key
      back before the next deploy
      ([managed-bring-up.md](./managed-bring-up.md#the-deploy-from-alpha2-to-alpha3-runs-twice)).
- [ ] The *Exposure probe*, run once on `main` after the deploy and before the
      hold is lifted, is green: what answers from the internet, which nothing
      on the machine can say (step 10 of *A deploy, step by step*).
- [ ] Read whether it called the deploy one-way or reversible before lifting
      the hold, which you do yourself. During the alpha a bad deploy is fixed
      forward, with a fix and a new `alpha.N` tag; a reversible one can also be
      undone by deploying the previous tag with the same script.
- [ ] After you lifted the hold, `./deploy/compose/live-pass-check.sh` said
      `verdict: succeeded` (or a pass of your own completed), and about an
      hour after the lift the box checks mailed *Update proven* (or you ran
      `./deploy/compose/copy-before-update.sh delete`).

The OTA stack is not deployed this way: the nightly gate brings `main` up on it
every night, its site included. Nothing in the Release workflow touches live: it runs on
GitHub-hosted runners only.

## Settings the owner makes once

- **The `release` environment** (Settings → Environments), before the first
  `mode=release` run: you as required reviewer; "Prevent self-reviews" off
  (you dispatch and approve); deployment branches and tags: selected, `main`
  only; no wait timer. Until it exists, the approve job creates it unprotected
  and passes without a click; the preflight says which it is.

That is the only one. Two notes beside it:

- **Optional, and not now: a tag ruleset.** Release does not need one. It
  would be a ruleset on `refs/tags/v*` with *Restrict updates* and *Restrict
  deletions*, you as the
  bypass actor, so that a published tag, which `deploy-live.sh` trusts,
  cannot be moved or deleted. Without it, anyone with write access can move
  or delete a tag (Release never does), and `deploy-live.sh` still refuses a
  tag that is not annotated, not on origin, or not the version its
  `package.json` names (§5). If it is ever added: not
  *Restrict creations*, because the workflow's token cannot be a bypass
  actor, and it would refuse Release's own tag.
- **Immutable releases stay off.** Security Scan, `windows-payload.yml` and
  `images.yml` (the images' SBOMs, from alpha.20 on) attach to the release
  separately, after it is published; with immutability on, the second attach
  would fail.

## Known deferred (tracked in workplans)

- Code signing for the Windows payload — 0025 T6 / 0015 T4.
- MSI packaging — 0015 T3.
- SLSA build provenance — named gap, SAD §22.1.
