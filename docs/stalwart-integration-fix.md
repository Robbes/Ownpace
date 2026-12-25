# Stalwart v1.2.2 Testcontainers Integration — Authoritative Reference

DO NOT deviate from this. DO NOT change the pinned version (v1.2.2) except on
the owner's decision, recorded in ADR-0022, with every copy moved in the same change and the
two-phase run proved on the new tag first — see "Moving the pin" below. DO NOT put
accounts/domains/listeners in config.json. DO NOT skip the shadow-pass tests. Prior sessions
repeatedly re-fabricated the config below; this file is the corrected ground truth.

## Verified Image: stalwartlabs/stalwart:v1.2.2-alpine (official, no custom image needed)

**Finding**: The custom image `stalwart-test-custom:latest` provides NO benefit over the official
image. It was previously thought to contain workarounds for config or listener issues, but those
were solving non-problems. The official image (`stalwartlabs/stalwart:v0.16.10`, then v0.16.27,
then v1.1.1, v1.2.0's Alpine build, and v1.2.2's `v1.2.2-alpine` now, by the digest of its index: what is
proved on each is under "Moving the pin") works correctly when used with the proper two-phase
startup pattern.

**Dockerfile inspection** (from prior session):
```
docker inspect stalwart-test-custom:latest --format '{{json .Config.Entrypoint}}'
# Result: [] (no custom entrypoint)
docker inspect stalwart-test-custom:latest --format '{{json .Config.Cmd}}'
# Result: [] (no custom command)
```
The custom image had no special configuration baked in. Switch to the official image.

## Moving the pin

**Rule (ADR-0022):** the pin moves only on the owner's decision, recorded as a dated
section of ADR-0022, and only within a minor line upstream calls a binary swap (v0.16.x: *"replace
the binary (or run `docker pull`)"*); another line starts from upstream's `UPGRADING/` notes. In
the same change:
- every copy, each by the tag and the digest of the tag's index (since 2026-11-23; the fixture's
  FROM alone named the digest before): `IMAGE` in `deploy/selfhost/setup-stalwart.sh`, both phases
  in `packages/testing/src/testcontainers-setup.ts`, `packages/testing/fixtures/stalwart/Dockerfile`'s
  FROM, `STALWART` in `scripts/a-service-that-phones-home.unit.test.ts`, and this file
  (`scripts/idp-pin-watch.mjs` reads the first four and reports "the copies disagree" otherwise,
  and `scripts/a-fixture-that-named-no-user.unit.test.ts` fails a copy whose tag or digest is
  another);
- then `git grep -n` for the old tag, because nothing guards the other places that name the
  current pin: ADR-0022's operative bullet (then `node scripts/adr-operative.mjs --write`) and its
  row in `docs/adr/README.md`, the comments in `testcontainers-setup.ts` and
  `packages/ledger/src/shadow-pass.integration.test.ts`, `e2e.yml`'s header, `docs/testing.md`,
  "Nothing phones home" in `docs/managed-bring-up.md`, the demo's Stalwart in
  `scripts/a-service-that-phones-home.unit.test.ts`'s header, and the calendar reason in
  `packages/connectors/src/jmap-capabilities.ts`. Dated records (ADR updates, workplan Status
  entries, the dated paragraphs below) keep the tag they name;
- upstream's changelog between the two tags, read for the recovery-mode variables, the CLI and
  the `Domain`/`Account` objects the plan below upserts;
- `crates/common/src/manager/defaults.rs` re-read at the new tag for what it downloads, and
  "Nothing phones home" in `docs/managed-bring-up.md` and `setup-stalwart.sh`'s header said again;
- `scripts/jmap-target-spike.ts` re-run, workplan 0031 T1's trigger;
- the image three days past its push (CONTRIBUTING.md's age), unless a security fix needs it
  sooner.

Before it merges: the CI `integration-tests` job, then E2E (self-hosted) and E2E (managed). A tag
that cannot open the OTA demo's volume needs that volume and the demo's ledger reset once, by hand,
before E2E (managed): the move to v1.1.1 below says how.

**v1.2.0-alpine → v1.2.2-alpine (2026-11-30, ADR-0022's update of that date; workplan 0119).** Why:
Stalwart pushed v1.2.1 on 2026-11-25, which the pin watch named that week, and v1.2.2 on
2026-11-30. Put to the owner for alpha.26 beside two other items, the owner answered: *"All 3 in
the order you prefer. I waive waiting/days."*, and, on reading upstream's changelog and source
first: *"Stalwart 1.2.2: a"*. So the age this list ends with is waived for this move: the tag was
pushed that morning. What was read, through Docker Hub's tag API and registry (each blob read
checked against its digest), upstream's changelog, and the source at the tags (a shallow fetch of
`v1.2.0`, `v1.2.1` and `v1.2.2` from upstream's git), nothing built or run:
- **The tag:** `v1.2.2-alpine`, index `sha256:d3ce3f1b…` (linux/amd64 `03ae720a…`, linux/arm64
  `d2cf0da8…`), pushed on 2026-11-30 at 08:09:18 UTC, the newest `vX.Y.Z-alpine` then. Upstream's
  tag `v1.2.2` is `9944df80…`.
- **The image:** its layer history on Docker Hub, for linux/amd64 and linux/arm64, is
  v1.2.0-alpine's step for step: the same Alpine 3.24.4 base layer (the same blob), the same
  `apk add` and user step, and the same entrypoint, command, user `stalwart`, working directory,
  volumes, ports, environment and healthcheck; only the package layer and the binary are new. Its
  packages, read from that layer's `/lib/apk/db/installed` on both platforms, are v1.2.0-alpine's
  32 but one, `zstd-libs` 1.6.0-r1 for 1.5.7-r2: curl 8.23.0, zlib 1.3.2-r1, musl 1.2.6-r3,
  BusyBox 1.37.0 and OpenSSL 3.5.9 as they were. So `setup-stalwart.sh`'s `sh`, `echo`, `chmod`
  and `curl`, and the Testcontainers wait's `cat`, `awk`, `grep` or `nc`, are there.
- **The store, and the OTA demo's volume:** v1.2.2 keeps schema version 7
  (`DATABASE_SCHEMA_VERSION_BASE`), its `crates/common/src/manager/schema.rs` and `defaults.rs`
  are v1.2.0's byte for byte, and `crates/store` adds keys only for features not used here
  (Exchange devices on shared folders, a mirrored blob store). So a store v1.2.0 wrote, the OTA
  demo's included, opens as it was: nothing migrates at start, nothing is one-way, and no reset is
  needed.
- **Upstream's changelog, 1.2.0 to 1.2.2,** against what this repository uses (most of it is
  Exchange, the MTA, backups, TLS client certificates and the spam filter):
  - 1.2.2's upgrade notes: the spam-filter rules want a `SpamFilterMaintenance` update for the
    new QR-code tags, and SMTP relay routes want their credentials in the new `auth` setting.
    Neither is used here, and a new volume fetches the current rules;
  - recovery mode: `crates/store/src/registry/local.rs` is v1.2.0's, so
    `STALWART_RECOVERY_MODE`, `STALWART_RECOVERY_ADMIN` and `STALWART_HOSTNAME` read as before. A
    normal-mode start with `STALWART_RECOVERY_ADMIN` set now warns; phase 2 sets only
    `STALWART_HOSTNAME`;
  - IMAP: `COMPRESS=DEFLATE` (RFC 4978) is offered by default, and imapflow, which the sources,
    the targets and the tests use, takes it after login unless told not to, so every IMAP session
    to this Stalwart is compressed from now on. `APPEND` and `STORE` refuse `\Recent`, which
    nothing here sends (`KEYWORD_TO_FLAG` writes `\Seen`, `\Flagged`, `\Draft` and `\Answered`, and,
    since workplan 0171 T8, the keywords `$Forwarded`, `$Junk` and `$NotJunk` where a mailbox keeps them).
    STARTTLS is answered only before login, on port 143, which is not bound.
    `SEARCH HEADER Message-ID` with its angle brackets finds messages, and nothing here searches by
    header. Strings with CR or LF are sent as literals;
  - JMAP: `Email/set` refuses a patch deeper than one level, or one that both replaces and
    patches `mailboxIds` or `keywords`; the target patches `mailboxIds/<id>` alone
    (`jmap-target.ts`). `Mailbox/set` refuses two siblings of one name in one request, a `/get`
    lists a repeated id once, and `sentAt` is null for a `Date` that cannot be;
  - the management API now reads a request body only for its login and RSVP endpoints, which
    were the only two that read one; stalwart-cli's calls are not among them.
- **stalwart-cli 1.0.14 still provisions it, as read.** The schema it loads
  (`resources/schema/schema.json.gz` and `schema_oss.json.gz`) has v1.2.0's value types and string
  formats, and `x:Domain`, `x:Account` and `x:Account/User`, which the plan upserts, are v1.2.0's
  exactly. It adds one object (`x:DataRetention/DataBackup`) and new values in ten enumerations,
  data the CLI reads as JSON. So the CLI pin stays.
- **What it downloads:** `defaults.rs` and the `Application` and `Security` defaults are
  v1.2.0's. `SpamSettings` adds QR-code scanning, on by default, which decodes images in a
  message and fetches no remote one (`qrCodeFetchRemote` defaults to false). Its WebUI still
  comes from the release `v2`, whose tag named v2.1.2's commit (`51f47f0f…`) on 2026-11-30, read
  from `stalwartlabs/webui`'s tags on the owner's word. So `setup-stalwart.sh`'s header and
  "Nothing phones home" say it again.
- **JSCalendar** still names one `recurrenceRule` (`crates/calcard`), so the calendar reason in
  `jmap-capabilities.ts` stands.
- **Not done:** `scripts/jmap-target-spike.ts`'s re-run, which needs a Docker daemon (workplan
  0031 T1's trigger), as for v1.2.0.

**v1.1.1 → v1.2.0-alpine (2026-11-23, ADR-0022's update of that date; workplan 0166 T9).** Why:
an outside, read-only check of 2026-11-23, and that day's image scan, read Debian 13.7's krb5
libraries (`libgssapi-krb5-2`, `libk5crypto3`, `libkrb5-3`, `libkrb5support0` at
1.21.3-5+deb13u1, fixed in +deb13u2) and `zlib1g` (CVE-2026-85091, fixed in -1+deb13u1) in
v1.1.1's Debian build, which no release or rebuild had carried by then. Asked whether to wait for
the next release or take the Alpine build, the owner answered: *"Stalwart: in alpha 19"*. Stalwart
pushed v1.2.0 and its Alpine build that day at 18:25 UTC, and after alpha.18's tag the owner chose
it: *"Pick stalwart v1.2.0, since it's part of our test/dev setup. Not part of our own pace
solution."*, and, on its three days: *"v1.2.0 now (waive)"*. So the age this list ends with is
waived for this move. What was read, through Docker Hub's registry (each blob checked against its
digest), upstream's changelog, and the source at both tags (a blobless fetch of `v1.1.1` and
`v1.2.0` from upstream's git), nothing built or run:
- **The tag:** `v1.2.0-alpine`, index `sha256:2b7dfee6…` (linux/amd64 `0d7d5ef0…`, linux/arm64
  `9d952dcd…`), pushed on 2026-11-23 at 18:25:41 UTC, the newest `vX.Y.Z-alpine` then. Its
  `org.opencontainers.image.revision`, `b2d3df9a…`, is upstream's tag `v1.2.0`.
- **The image:** its config is v1.1.1's, Debian build and Alpine build alike, for linux/amd64 and
  linux/arm64: the same entrypoint (`/usr/local/bin/stalwart`), command (`--config
  /etc/stalwart/config.json`), working directory, user `stalwart`, volumes (`/etc/stalwart`,
  `/var/lib/stalwart`), ports, environment and healthcheck (`curl` on `/healthz/live`), and its
  build steps are v1.1.1-alpine's. `stalwart` is uid and gid 2000 in its `/etc/passwd`, and
  `/etc/stalwart` and `/var/lib/stalwart` are 2000:2000.
- **The base:** Alpine 3.24.4, v1.1.1-alpine's own base layer, 32 packages: no krb5, zlib 1.3.2-r1
  (the build Alpine fixed CVE-2026-85091 in), curl 8.23.0 and musl 1.2.6. musl is another C
  library than the Debian build's glibc, which the CI `integration-tests` job, E2E (self-hosted)
  and E2E (managed) prove before it merges.
- **What the container is asked to run, besides Stalwart:** `setup-stalwart.sh` runs `/bin/sh -c`
  with `echo` and `chmod`, as root, to seed the config volume, and `curl`, its readiness probe;
  Testcontainers' `Wait.forListeningPorts()` runs `/bin/sh -c` with `cat`, `awk` and `grep`, or
  `nc`. The image has each, for linux/amd64 and linux/arm64: curl, and the rest from BusyBox
  1.37.0. It has no `bash`, the wait's third probe; the wait runs its three together, and one that
  succeeds is enough.
- **The store, and the OTA demo's volume:** v1.2.0 keeps schema version 7
  (`DATABASE_SCHEMA_VERSION_BASE` in `crates/common/src/lib.rs`), its
  `crates/common/src/manager/schema.rs` and `defaults.rs` are v1.1.1's byte for byte, and
  `crates/store` names the same subspaces and system keys. So a store v1.1.1 wrote, the OTA demo's
  included, opens as it was: nothing migrates at start, nothing in it is one-way, and no reset is
  needed. Both phases run as root on this repository's own volume at `/opt/stalwart/data` (the
  `config.json` above), so the image's uid does not reach it.
- **Upstream's changelog, 1.1.1 to 1.2.0,** against what this repository uses (most of the release
  is Exchange, mail rules, calendar availability, resource accounts and FoundationDB, none used
  here):
  - its one upgrade note: default roles an earlier version made lack the new permissions for mail
    rules, junk-mail lists, calendar settings and Exchange. `STALWART_UPDATE_ROLE_PERMISSIONS=true`
    adds them on a normal-mode start (recovery mode returns before the roles, `defaults.rs`).
    Nothing here uses those objects, so the OTA demo's roles keep v1.1.1's, and a new volume has
    them all. Its WebUI moves to 2.1.1: the `v2` tag named v2.1.1's commit on 2026-11-23;
  - recovery mode: `STALWART_RECOVERY_MODE`, `STALWART_RECOVERY_ADMIN` and `STALWART_HOSTNAME`
    read as before (`crates/store/src/registry/local.rs`), and the new `STALWART_RECOVERY_MODE_BIND`
    defaults to `[::]`, where v1.1.1 bound, on 8080;
  - IMAP: new limits per command (128 FETCH items, 4,096 sequence-set items, 256 SEARCH criteria,
    128 flags, 256 header fields). The source asks `1:*`, `N:*` or one UID, with five FETCH items
    at most;
  - JMAP: a capability `using` names that the server does not know is now refused. Every one the
    connectors send (`core`, `mail`, `contacts`, `contacts:parse`, `calendars`, `filenode`) is in
    v1.2.0's list. `crates/jmap-proto/src/object/file_node.rs` is v1.1.1's, the FileNode capability
    still carries `supportedNodeTypes` (the session adds only `urn:ietf:params:jmap:mdn`), and
    JSCalendar still names one `recurrenceRule`;
  - JMAP for Contacts: `ContactCard/parse` maps each blob id to the list of cards the blob holds,
    where v1.1.1 mapped it to the one card. The contact writer spread that list into its
    `ContactCard/set` create, which v1.2.0 refused as `invalidProperties` naming the property `0`;
    CI's integration tests found it on 2026-11-23, and since then `parsedCardOf`
    (`packages/connectors/src/jmap-contact-target.ts`) reads either shape. It is the one change of
    the release that needed code here;
  - mail stored locally gets a `Return-Path` from its envelope sender. The message key leaves that
    header out (`packages/shared/src/generated-message-id.ts`), and the SMTPS test asserts by
    `toContain`;
  - `APPEND` trains the spam classifier only on Junk, as `Email/import` does; a login that trips the
    per-login counter bans its source address alone; and Security's `authBanRate` default is still
    100 a day, with no ban period.
- **stalwart-cli 1.0.14 still provisions it, as read.** The schema it loads from `/api/schema`
  (`resources/schema/schema.json.gz`) tags its values with the same `type`s as v1.1.1's (25 in the
  open-source schema, 29 in the full one), no tag lost a key it always carried, and `x:UserAccount`
  and `x:Domain`, which the plan upserts, are unchanged; `x:Account` adds a `Resource` variant. Its
  new enumerated values sit in data the CLI reads as JSON, except the string format `localTime`,
  which 1.0.14's `StringFormat` takes by its `#[serde(other)]` (`src/schema/types.rs`). So the CLI
  pin stays; its v2.0.0 (2026-11-16) is another major, which the pin watch does not compare with.
- **What it downloads:** `defaults.rs`, `application.rs` and the `Application` and `SpamSettings`
  defaults are v1.1.1's, so `setup-stalwart.sh`'s header and "Nothing phones home" say it again.
- **The pin, by digest:** every copy names the tag and the digest of its index, and
  `scripts/a-fixture-that-named-no-user.unit.test.ts` fails a copy whose tag or digest is another.
- **Not done here:** `scripts/jmap-target-spike.ts`'s re-run, which needs a Docker daemon (workplan
  0031 T1's trigger). v1.1.1-alpine, read the same day for the owner's first answer (the same base
  and packages, on v1.1.1's revision), was never merged: the second answer took v1.2.0 instead.

**v0.16.27 → v1.1.1 (2026-11-20, ADR-0022's update of that date; workplan 0119).** Why: the scan
of v0.16.27 reads brotli 1.1.0-2 (CVE-2026-111497, on CISA's list of exploited vulnerabilities) and
apt 3.0.3, both with a fix in Debian, and no v0.16 release follows it. v1.1.1's image (Debian 13.7)
carries brotli 1.1.0-2+deb13u1 and apt 3.0.4, and zlib 1:1.3.dfsg+really1.3.1-1+b1, still unfixed.
The image scan on the branch (Security Scan run 44681205602, 2026-11-20) reads v1.1.1 at 0 critical
and 107 high, 1 of them with a fix (zlib1g's CVE-2026-85091), where `main`'s last (run 44637576014)
read v0.16.27 at 1, 109 and 4; the 106 with no fix, in 23 packages, are the same in both.
Pushed to Docker Hub on 2026-11-16 at 11:47:29 UTC (index `sha256:5ebdf474…`), so its three-day
floor ended on 2026-11-19 at 11:47 UTC; still the newest tag on 2026-11-20 at 04:35 UTC. v1 is
another line, and `UPGRADING/` at v1.1.1 is v0.16.27's byte for byte, with no note for it. So this
was read from upstream's changelog, 1.0.0 to 1.1.1, and the source at both tags (`git show`, nothing
run). What touches this repository:
- **A new database layout.** 1.0.0: *"existing v0.16.x deployments cannot be upgraded in place"*;
  data moves with upstream's migration tool. v1.1.1 aborts its start on a store an earlier line
  made (`crates/common/src/manager/schema.rs`: *"created by a Stalwart version prior to 1.0 …
  cannot be opened by this version"*), and only after it has opened that store and written its
  default objects into it (`BootManager::init` runs `insert_safe_defaults` before `main.rs` checks
  the schema; read, not run). Testcontainers makes a new volume every run, and E2E (self-hosted)
  removes its own before and after. The OTA demo's (`ownpace-stalwart-data`, made at v0.16.10) is
  long-lived, so it is refused, and the way back the v0.16.27 move proved does not hold: what a
  v0.16.27 start makes of a volume v1.1.1 has written to is unread. So the demo switches once, by
  a reset (next item).
- **The OTA demo's switch: a one-time reset, by hand** (the owner's choice of 2026-11-20, quoted in
  ADR-0022's update of that date). A new volume alone is not enough, because the stack's database
  outlives it. Demo organisation A's mail migration holds the seeded messages
  (`<seed-N@dev.local>`) as copied; mail carries no source version, so a pass skips them
  (`classifyKnownItem`) and nothing reaches the empty v1 target. The managed smoke would then fail
  at its verify floor and at its cutover gate, which needs 0.99 of the ledger's rows on the
  target. `deploy/compose/reset-demo-mail.sh` removes the demo's Stalwart container and its data
  volume, and clears that one migration's rows in sixteen tables (its header names each, with
  why), so that its next pass is a first pass. It keeps the config volume, which holds
  `config.json` alone, written again by every setup. It refuses live, any migration but the
  demo's, and a pass still running; without `--yes` it shows what it would do, with counts, and
  changes nothing. Nothing in the gate or the bring-up calls it. The order:
  1. once a nightly E2E (managed) of `main` has finished, the owner runs it from the OTA stack's
     checkout, first without `--yes`, then with it;
  2. E2E (managed) is dispatched on the branch: its bring-up makes the volume again with v1.1.1,
     seeds the source mailbox, and the smoke's first pass copies it;
  3. the merge follows before the next nightly. A nightly in between runs `main`'s v0.16.27,
     which makes the volume again and copies the demo into it: then the reset runs again before
     step 2.

  The volume keeps its name, `ownpace-stalwart-data`: the reset leaves nothing behind under it,
  and a second name would not let the two lines take turns, since one ledger, one container and
  one network alias `stalwart` serve both.
- **Within v1, upstream upgrades in place**, and each release's entry names what an upgraded server
  needs: `STALWART_UPDATE_ROLE_PERMISSIONS=true`, set once, adds the permissions v1.0.3 and v1.1.0
  brought to the default roles, and v1.0.2 sets to `Disabled` the encryption at rest of every
  account that had it on. A new volume needs neither; the next move within v1 reads those entries.
- **Recovery mode, `config.json` and the plan, unchanged.** `STALWART_RECOVERY_MODE`,
  `STALWART_RECOVERY_ADMIN` and `STALWART_HOSTNAME` read as they did
  (`crates/store/src/registry/local.rs`), recovery listens on 8080, and
  `{"@type":"RocksDb","path":…}` is still the `DataStore`. Every field the plan upserts is there
  (`crates/registry/src/schema/structs.rs`): `Domain`'s `name`, and an `Account` of `@type` `User`
  with `name`, `domainId`, `credentials` (`Password`, `secret`), `roles` `User`, `permissions`
  `Inherit` and `encryptionAtRest` `Disabled`. `EncryptionAtRest`'s four ciphers became one
  `Enabled` (v1.0.2), and `Domain`'s `isEnabled` is `enable`, default true; the plan sets neither.
- **stalwart-cli 1.0.14 still provisions it, as read.** It loads the schema the server serves at
  `/api/schema` and speaks `urn:stalwart:jmap` and its `x:` methods, which v1.1.1 still serves.
  v1.1.1's schema carries every key and tag 1.0.14's types require (`src/schema/types.rs`), checked
  over its 162 objects and 2,423 fields; its one new value, the string format `sieve`, 1.0.14
  already knows. So the CLI pin stays. Its v2.0.0 (2026-11-16) is another major, which the pin
  watch's stalwart-cli row does not compare with (it reads the pin's own major), so it is named
  here and in workplan 0119.
- **JMAP.** The session adds `urn:ietf:params:jmap:metadata`, which nothing here reads; every URN
  `jmap-capabilities.ts` asks for is still there. `/.well-known/jmap` still answers 307 to
  `/jmap/session`, which answers an anonymous session without credentials, and `/healthz/live` and
  `/healthz/ready` are there. Three changes reach this repository:
  - FileNode follows a newer draft: a node's kind is `@type` (`"File"`, `"Directory"`), required on
    create, and its media type `mediaType`; `nodeType` and `type` are gone, dropped when asked for
    and refused when sent. `JmapFileTarget` speaks both drafts, chosen by the account's filenode
    capability (`supportedNodeTypes`, which only the newer draft carries), and sends a v0.16 server
    exactly what it sent before. v1.1.1 refuses a `mediaType` with parameters, so the newer wire
    sends the type's essence, or none when that is not a media type either.
  - JSCalendar names one `recurrenceRule` (draft-ietf-calext-jscalendarbis-22) where the spike
    asks with `recurrenceRules`, so its re-run asks by the new name before it says anything about
    0031 T1.
  - v1.0.1: `Mailbox/set`, `AddressBook/set`, `ContactCard/set` and `Identity/set` return only the
    id of what they created; the writers here read only `id`.
- **The image** is shaped as v0.16.27's: user `stalwart`, uid and gid 2000 (its config's `User`,
  its `/etc/passwd`), the binary as its entrypoint, and `curl` and `/bin/sh`, which
  `setup-stalwart.sh` uses inside it. Its healthcheck drops v0.16.27's `X-Forwarded-For` header.
- **What it downloads**: `setup-stalwart.sh`'s header and "Nothing phones home" say it again. Its
  WebUI comes from the release `v2`, a tag upstream moves within 2.x, again 90 days on and in
  recovery mode too; its spam rules as before; its ASN lists from GitHub only.

The two-phase run is proved on the new tag: CI's `integration-tests` job on `26ff78ae` (run
44677802203, 2026-11-20), on amd64 and on arm64, passed 98 test files and 829 tests each. The
eleven that use Stalwart are among them: the shadow pass, the reindex, the capability probe, the
JMAP file target and file sync on the newer FileNode names, JMAP contacts (target and sync) and
mailboxes, the shared mailbox, IMAP to DAV, and SMTPS. E2E (self-hosted) is green on `5c97d6d8`
(run 44684133193, 2026-11-20): `setup-stalwart.sh`'s two-phase start on v1.1.1 with stalwart-cli
1.0.14, the source seeded over IMAPS, and the gates after them, whose mail goes from Stalwart's
IMAPS to its JMAP. Owed before it merges: the one-time reset above, then E2E (managed) on the
branch, after alpha.12's tag; and the spike's re-run, which needs a Docker daemon.

**v0.16.10 → v0.16.27 (2026-10-25, workplan 0146 T11 (b)).** Why: the image scan read v0.16.10 at
3 critical and 114 high, v0.16.27 (Debian 13.7) at 0 and 47, none of the 47 with a fix. Pushed to
Docker Hub on 2026-10-18 (index `sha256:c429b311…`). Upstream's changelog v0.16.11 to v0.16.27
renames no setting, recovery-mode variable or plan object this file uses. What touches this
repository:
- v0.16.26: the x86_64 images, all but `-alpine`, refuse to start on a CPU without x86-64-v2
  (a VM with a generic CPU model). The self-hosted runner is arm64; GitHub's hosted runners have it.
- v0.16.16 and v0.16.27: the WebUI is downloaded in recovery mode too, and from the release
  `v1.0.11` rather than `releases/latest` (a stored `latest` address is served as `v1.0.11`).
- v0.16.18: a new database fetches its ASN and country lists from
  `github.com/sapics/ip-location-db`; one made earlier keeps its `cdn.jsdelivr.net` addresses.
- v0.16.22: IMAP `AUTHENTICATE` is refused on clear text, and a shared mailbox needs the `r`
  right to `SELECT`. Nothing here speaks clear-text IMAP, and the shared-mailbox test passes.
- The JMAP session adds `urn:ietf:params:jmap:emailpush` and `:webpush-vapid` to the fifteen
  capabilities v0.16.10 lists; nothing here reads either.

Proved in the session that made the change, on x86_64 with a local Docker daemon:
`setup-stalwart.sh` at v0.16.27 with `stalwart-cli` 1.0.13 (CI runs 1.0.14, named by release
and SHA-256: "Provisioning" below): five upserts, then IMAPS and a JMAP session as the plan's
accounts; the eleven integration files that use Stalwart and not Nextcloud
(`SKIP_NEXTCLOUD=true`), 44 tests passed; the spike, which still reads `recurrenceRules` refused
on all three rungs (0031 T1 stays parked); and one data volume made at v0.16.10, then taken to
v0.16.27, back to v0.16.10 and to v0.16.27 again by `setup-stalwart.sh`, with a message and a
contact card written under each version and every earlier one read back under the next.
Upstream does not promise the way back; that run is the evidence that a branch's E2E (managed)
on the OTA demo's volume leaves it usable for main's next night.

## config.json — the ENTIRE file, both phases, nothing else
{"@type": "RocksDb", "path": "/opt/stalwart/data"}

The root IS the DataStore object. There is NO dataStore wrapper key. There are NO http / imap /
directory / accessControl / domains / accounts sections. Accounts, domains, and listeners live in
the database and are provisioned via stalwart-cli — never in config.json. Mail listeners
(IMAP/JMAP) start AUTOMATICALLY in normal mode; you do not configure or "create" listener objects.

## Delivery
- config.json: via withCopyContentToContainer (content = the JSON string above, target
  /etc/stalwart/config.json). NEVER a bind mount (bind-mounting a file creates a directory →
  "Is a directory (os error 21)").
- Data dir: a named Docker volume mounted at /var/lib/stalwart (or /opt/stalwart) — a DIFFERENT
  path from the config file. Prefer a named volume over a host bind mount (UID/userns permission
  wall).

## Two-phase startup (required — provisioning and serving cannot share one process)
Phase 1 (provisioning): image stalwartlabs/stalwart:v1.2.2-alpine (by its index digest), config.json mounted, data volume,
  STALWART_RECOVERY_MODE=1 + STALWART_RECOVERY_ADMIN=admin:<pw>. Recovery mode exposes only the
  management API (mail listeners suspended). Provision via stalwart-cli, then STOP the container.
Phase 2 (serving): new container, SAME config.json, SAME data volume, NO recovery env vars →
  normal mode → IMAP/JMAP listeners start automatically with the provisioned accounts present.

## Provisioning (stalwart-cli as a HOST binary, not a container)
Install the release CI runs: v1.0.14, `STALWART_CLI_VERSION` in the "Install
stalwart-cli" step of `ci.yml` (integration-tests), `e2e.yml` and `e2e-managed.yml`, one step word
for word, which fetches `stalwart-cli-<arch>-unknown-linux-gnu.tar.xz` from that release and
refuses it unless its SHA-256 is the one pinned beside the version. By hand, that release's own
installer, which checks the archive against the sum it carries:
  curl --proto '=https' --tlsv1.2 -LsSf \
    https://github.com/stalwartlabs/cli/releases/download/v1.0.14/stalwart-cli-installer.sh | sh
The CLI is not the server pin above: it moves by hand when the pin watch's summary issue lists a
newer release (`scripts/idp-pin-watch.mjs`, its stalwart-cli row), the version and both sums in
all three workflows together, and the release in this install line, in `setup-stalwart.sh`'s
header and in the error `packages/testing/src/testcontainers-setup.ts` throws when it finds no
stalwart-cli (`STALWART_CLI_HINTS`: `a-pin-that-knows-it-is-behind` fails while one names
another release).
Run via child_process.execFile against the container's HOST-MAPPED 8080 port, with an explicit
timeout. stalwart-cli speaks only JMAP; there is no /auth/login or /api/v1/* REST API.

apply plan (NDJSON, one object per line, piped to `stalwart-cli apply` via stdin):
{"@type":"upsert","object":"Domain","matchOn":["name"],"value":{"dom-a":{"name":"dev.local"}}}
{"@type":"upsert","object":"Account","matchOn":["name"],"value":{"src":{"@type":"User","name":"source","domainId":"#dom-a","credentials":{"0":{"@type":"Password","secret":"source_password"}},"roles":{"@type":"User"},"permissions":{"@type":"Inherit"},"encryptionAtRest":{"@type":"Disabled"}}}}
{"@type":"upsert","object":"Account","matchOn":["name"],"value":{"tgt":{"@type":"User","name":"target","domainId":"#dom-a","credentials":{"0":{"@type":"Password","secret":"target_password"}},"roles":{"@type":"User"},"permissions":{"@type":"Inherit"},"encryptionAtRest":{"@type":"Disabled"}}}}

Rules: credentials is a MAP keyed by client id, NEVER an array. Credential @type is "Password",
never "AccountPassword". roles/permissions/encryptionAtRest are required. matchOn is ["name"],
never ["emailAddress"]. Cross-refs use "#id" strings. Use upsert (idempotent), never create.

## Postgres
Run the schema migration EXACTLY ONCE in vitest.global-setup.ts (per-file parallel migration causes
23505 catalog unique-violation races).

## CRITICAL: RocksDB Lock Collision Prevention
Stalwart uses RocksDB which permits EXACTLY ONE process per data directory. The following MUST be
observed to prevent "LOCK: Resource temporarily unavailable" errors:

1. **Unique volume per test run**: Use a dynamically-generated volume name
   (e.g., `stalwart-test-<timestamp>-<random>`) instead of a fixed name. Reusing a fixed volume
   name across runs can leave stale LOCK files from previous processes.

2. **Strict Phase 1 → Phase 2 sequencing**: After `containerA.stop()` in Phase 1, WAIT until the
   container is FULLY REMOVED before starting Phase 2. The `stop()` method may return before the
   RocksDB lock file is released. Poll `docker ps -q --filter id=<containerId>` until it returns
   empty, then wait an additional 1-2 seconds before starting Phase 2.

3. **Volume cleanup on teardown**: Remove the Stalwart data volume in the test teardown to prevent
   stale locks for subsequent runs.

4. **Single instance per run**: Stalwart must be started exactly ONCE in vitest.global-setup.ts
   and shared by all integration tests. Never start multiple Stalwart containers on the same volume
   (even across parallel test files).

## Verified Findings from Integration Testing

**Image**: The official `stalwartlabs/stalwart` image works correctly (v0.16.10 and
v0.16.27, v1.1.1, and v1.2.0's and v1.2.2's Alpine builds, as "Moving the pin" records). No custom image is needed. The custom image
`stalwart-test-custom:latest` provided no benefit.

**TLS Ports**: Stalwart in Normal Mode auto-binds TLS listeners:
- IMAPS on port 993 (implicit TLS)
- POP3S on port 995 (implicit TLS)
- HTTPS on port 443
- SMTPS on port 465
- Management HTTP on port 8080 (unencrypted, for JMAP/management)

**Plaintext ports NOT bound by default**: IMAP (143), POP3 (110) and submission (587) are NOT
auto-bound. This is a hardening change from earlier versions. Tests MUST use TLS ports (993 for
IMAPS). Read from `/proc/net/tcp` inside the normal-mode container on 2026-10-25, v0.16.10 and
v0.16.27 listen on the same seven ports: 25, 443, 465, 993, 995, 4190 and 8080. So plain SMTP on
25 and ManageSieve on 4190 ARE bound (this section said 25 was not until then); nothing here
publishes either — `setup-stalwart.sh` publishes 8080 and 993, Testcontainers 8080, 993 and 465.
v1.1.1's `crates/common/src/manager/defaults.rs` inserts the same seven listeners on a new
database (read at the tag on 2026-11-20, not yet read from a running container), and v1.2.0's is
v1.1.1's byte for byte (read on 2026-11-23), as is v1.2.2's (read on 2026-11-30).

**JMAP, contacts and files**, as v1.2.2 answered CI's integration tests on 2026-12-24:
- `/get` with `ids: null` is refused, `requestTooLarge`, once the account holds more objects of that kind
  than `maxObjectsInGet`. `/query` lists both kinds page by page (`jmap-list-all.ts`).
- A second contact with a UID that is there is refused as `invalidProperties` naming `uid`, *Contact with
  UID … already exists with id …*; a second file node with a name that is there, as `alreadyExists`.
- `ContactCard/get` gives the properties it is asked for and no others. `vCard`, asked for by name, stays
  as it was when somebody changes the name on the card.
- `null` in an update takes a contact's property off, `vCard` too. A card with a photo reads the same twice.

## IMAP Authentication Fix (Resolved)

**Problem**: IMAP authentication was failing with error "localhost.local" during the login phase.

**Root Cause**: The test was using a bare username (`source`) instead of the full email address
(`source@dev.local`). Stalwart v0.16.x requires full email addresses for IMAP authentication.
When a bare username is provided, Stalwart appends its default domain (which appears to be
`localhost.local` when not explicitly configured), resulting in a lookup for
`source@localhost.local` which doesn't exist.

**Fix**: Changed the IMAP username from `source` to `source@dev.local` in the test configuration.
This aligns with standard mail server behavior where the IMAP username should be the full email
address.

**Evidence**: After the fix, the test output shows "IMAP server is ready" instead of failing
with the "localhost.local" error.

## Known Issues

**Empty Folder List (RESOLVED — this note is historical).** An early session saw the shadow pass
scan 0 folders. This is **no longer true**: `apps/worker/src/jmap-reindex.integration.test.ts` now
seeds real messages into Stalwart's INBOX (`seedReindex`), runs `runShadowPass`, and asserts they
sync (`entries.length >= 3`) — and it passes in the CI `integration-tests` job. So real IMAP→JMAP
message sync from a real Stalwart INBOX works and is covered. **Do not treat an `itemsSynced == 0`
in the self-host T5 e2e as "expected folder-list breakage"** — it's a real failure to diagnose from
the appliance logs (either `state: failed` with a `lastError`, or `completed` with `scanned=0`
pointing at a config/reachability difference specific to that run), not a standing connector
limitation.

## Critical Lessons from Integration Testing

### Wrong AccountId Root Cause (FIXED)

**Problem**: The JMAP target connector was importing emails into the WRONG account (source instead of target).

**Root Cause**: The `jmap-target.ts` connector used `session.primaryAccounts?.['urn:ietf:params:jmap:mail']` which returns the FIRST account in the session, not the authenticated user's account. The test authenticated as `source@dev.local` but the connector resolved accountId to `b` (source) instead of `c` (target).

**Evidence from CI logs**:
```
[DEBUG JMAP] Session primaryAccounts: {"urn:ietf:params:jmap:mail":"b",...}
[DEBUG JMAP] Email import response: {"accountId":"b",...}
```
Every email import showed `accountId: "b"` (source), causing source INBOX to grow 3→6→7 across runs.

**Fix**: 
1. Authenticate JMAP client with TARGET credentials (`target@dev.local`, not `source@dev.local`)
2. Resolve accountId by matching the configured target email against `session.accounts` map
3. Add hard fail at connector init if resolved account's email doesn't match configured target

**Rule**: JMAP connectors MUST resolve accountId by matching the configured target email against the session's account list (or `primaryAccounts` for `urn:ietf:params:jmap:mail`). NEVER take the first session account. Hard-fail on mismatch — a wrong-account mirror must be impossible to reach silently.

### IMAP Cursor Filtering (FIXED)

**Problem**: Cursor-based delta scans were not working correctly - second run was scanning 1 message instead of 0.

**Root Cause**: node-imap library doesn't support the `'UID 4:*'` range search syntax correctly. The search was finding UID 3 even when searching for UID >= 4.

**Fix**: Fetch ALL messages and filter by UID >= cursor.uidNext in JavaScript. This is more reliable than relying on IMAP range search syntax.

**Rule**: When using cursor-based delta scans with node-imap, always fetch all messages and filter client-side by UID >= cursor value. Do not rely on IMAP range search syntax.

### Cursor Isolation (FIXED)

**Problem**: Tests were reading leftover cursors from other tests, causing "Invalid cursor format" errors and unexpected full scans.

**Root Cause**: Both `ledger.integration.test.ts` and `shadow-pass.integration.test.ts` use the same `TEST_TENANT_ID` and `TEST_MAPPING_ID`. Cursors from one test could leak into another.

**Fix**: Add cursor cleanup at the START of each test's `beforeAll` hook:
```typescript
await db.execute(sql`DELETE FROM cursor WHERE tenant_id = ${TEST_TENANT_ID}`);
```

**Rule**: Ledger cursors MUST be isolated between tests. Either truncate cursors at the start of each test, or namespace cursors per test. Never allow one test to read another test's cursor.

### Log Consumer Retry Trap (FIXED)

**Problem**: Phase 2 logs (`stalwart-phase2.log`) were empty (header/footer only) across runs.

**Root Cause**: The log consumer was attached to the wrong container builder instance during the retry loop. The consumer was attached to `containerBBuilder` but the actual container started was a new instance created inside the retry loop.

**Fix**: Ensure the log consumer is attached AFTER the container successfully starts, or attach it to the correct builder instance that's actually used.

**Rule**: When using `withLogConsumer()` in testcontainers, verify the consumer is attached to the actual container instance being started, not a builder that gets discarded during retry logic.

### Source INBOX Regression Guards (ADDED)

**Purpose**: Prevent cross-account pollution from going undetected.

**Implementation**: After each mirror run, assert via IMAP that source@dev.local INBOX still contains exactly the seeded count (3 initially, 4 after delta append).

**Rule**: Always verify source INBOX count after mirror operations to catch cross-account pollution immediately.

## Running from inside a sandboxed agent container (Docker-outside-of-Docker)

**Symptom**: an agent (e.g. an OpenHands sandbox) that itself runs inside a container — with
`sudo` + a mounted `docker.sock` giving it access to the *host's* Docker daemon — reports Docker
and "port not available"/connection-refused failures on work that is proven green in this repo's
own CI. This is a real, distinct environment shape: neither `integration-tests` (GitHub-hosted
`ubuntu-latest`, a plain VM with a local daemon) nor `e2e.yml` (the self-hosted runner,
running directly on the host, no extra container layer) ever exercises it, so nothing here
accounts for it by default.

**Root cause**: when the agent process is itself inside a container and only reaches Docker via a
mounted socket, every container it starts (directly, or indirectly via Testcontainers /
`docker compose`) is a **sibling on the host's daemon**, not a child nested inside the agent's own
container. `localhost`/`127.0.0.1` inside the agent's container is its **own** loopback — a
different network namespace from the host's, where the sibling container actually publishes its
mapped port. The `docker` CLI call to start the container succeeds (which is why this looks like a
Docker problem), then the connection to `getHost()`/`getMappedPort()` times out, because it's
looking in the wrong namespace. `packages/testing/src/testcontainers-setup.ts` calls
`container.getHost()` for Postgres, both Stalwart phases, and Nextcloud — all of these are affected,
not just Stalwart.

**Fixes** (apply in the agent's own container/environment, not in this repo's CI), in order of
what actually resolves the problem vs. what merely works around it:

0. **Best fix: put the agent's own container on the same Docker network as the target container,
   and address it by Docker DNS name instead of a published host port at all.** Confirmed working
   on the box this repo's e2e work happens on:
   `deploy/compose/dev.yml` declares a **fixed-name** network, `ownpace_dev-network`
   (`networks: dev-network: name: ownpace_dev-network`), and `deploy/selfhost/setup-stalwart.sh`
   joins it under the alias `stalwart` (creating the network first if `dev.yml` hasn't been brought
   up yet). Once Stalwart is up (`./deploy/selfhost/setup-stalwart.sh`), run
   `docker network connect ownpace_dev-network <agent-container-name>` once from the host (or
   wherever has access to the host daemon) — after that the agent can reach Stalwart at
   `stalwart:8080` / `stalwart:993` directly, no `host.docker.internal`, no published port, no
   collision with whatever else is squatting on a host port. This sidesteps the whole
   localhost-namespace problem in item "Root cause" above rather than working around it.
   **Caveat**: this only stays this simple because `dev.yml`'s network has a *fixed* name. The
   Testcontainers-managed path (`packages/testing/src/testcontainers-setup.ts`) creates a **new,
   randomly-named** `Network` every run for Postgres (and Stalwart's phase 1/2 containers aren't on
   any shared network at all — see below) — reusing this trick there needs extra automation to
   discover and (re)join the fresh network name each run, or an explicit `withNetwork(sharedNetwork)`
   call added to those container builders. **This manual `docker network connect` is not persisted
   anywhere** (not in a compose file, not in the agent's own env/config) — it has to be redone for
   every fresh agent container/session until something automates it.
1. If joining a shared network isn't practical, set `TESTCONTAINERS_HOST_OVERRIDE`
   (Testcontainers-node's official escape hatch for exactly this case) to `host.docker.internal` or
   the host's real address, so `getHost()` returns something the agent's container can actually
   reach instead of `localhost`. (Not yet verified working on this repo's setup — item 0 was
   confirmed instead; try this only if item 0 doesn't apply.)
2. Make sure the agent's own container was started with `--add-host=host.docker.internal:host-gateway`
   — Linux does not wire this up automatically the way Docker Desktop does, so without it
   `host.docker.internal` won't resolve inside the agent at all. (Already correctly wired on the
   box's agent container — confirmed via `/etc/hosts` showing `172.17.0.1 host.docker.internal`
   — so if this is your symptom, look at item 0/1 instead of this one.)
3. If the agent's sessions get killed abruptly (common for time-boxed sandboxes), Testcontainers'
   Ryuk reaper — which also talks over the same mounted socket — can leak containers instead of
   cleaning them up, and those leftovers block ports/volume names on retry. Either let Ryuk do its
   job by exiting cleanly, or set `TESTCONTAINERS_RYUK_DISABLED=true` and take on cleanup explicitly
   (`docker compose down -v --remove-orphans`, stale `stalwart-test-*` volumes) at the **start** of
   each attempt, not just the end. **Observed on the box**: ~250 orphaned `stalwart-test-*`
   volumes accumulated over 13 days (roughly 19 failed/abandoned runs a day) — `docker volume prune`
   periodically, and don't assume a standing container that merely passes its healthcheck is actually
   functional (see the bootstrap-mode trap below).
4. Don't assume fixed host ports are free — and not just from other agent sessions. **Observed on
   the box**: a usual port is always taken by another service on the machine, nothing to do
   with this repo or Docker-in-Docker at all. `deploy/compose/dev.yml`'s Postgres port,
   `deploy/selfhost/setup-stalwart.sh`'s JMAP/IMAPS ports (`STALWART_JMAP_PORT`/
   `STALWART_IMAPS_PORT` env overrides), and `e2e.yml`'s selfhost-appliance port (`SELFHOST_PORT`)
   are all overridable precisely so a shared box doesn't collide on 5433/18080/1993/8081.
   `e2e.yml`'s "Pick free host ports" step is the reference implementation: it runs
   `scripts/free-ports.mjs`, which picks from below the range the kernel hands out by itself and
   tries each number first (until 2026-12-25 it bound port 0 and read back the kernel's choice,
   a number one of the appliance's own connections could be handed too). Do the same in the agent rather than
   hardcoding a port — or, better, use item 0 and skip host ports for this purpose entirely.
   **Rule (workplan 0132 T3):** `setup-stalwart.sh` publishes both ports on
   `STALWART_BIND`, `127.0.0.1` unless set, because its accounts and passwords are in this
   repository. So the published ports answer on the host's loopback only, and
   `host.docker.internal` from a container does not reach them: use item 0's network alias.
5. If the agent drives the Testcontainers integration suite directly (not just `e2e.yml`'s compose
   flow), it also needs `stalwart-cli` on its own `PATH` (or `STALWART_CLI_PATH` set) — a real
   host-level binary dependency in `testcontainers-setup.ts`'s provisioning phase, separate from the
   networking issue above.

**Rule**: Before assuming a Docker/port failure inside a nested-container agent is a bug in this
repo's test setup, check whether it reproduces in a plain (non-nested) Docker environment first —
if it only fails when Docker is reached via a mounted socket, it's almost certainly one of the
items above, not a regression here.

### Update (2026-07-23): the bind-mount trap is now FIXED in `setup-stalwart.sh`, not just documented

An agent hit exactly the predicted "Is a directory" failure (see "Note on bind-mount vs copy for
config delivery" below) while trying to provision Stalwart from inside a DooD sandbox for the
managed-edition T7 demo backend, and worked out a fix independently: deliver `config.json` via a
named Docker volume, seeded by a throwaway `--rm` container that writes the file with shell
redirection (`echo ... > /etc/stalwart/config.json`), instead of a bind-mounted host path. This is
exactly the "named-volume stage" this doc already prescribed as the fix — it's now applied directly
in `setup-stalwart.sh` (both phases mount `$CONFIG_VOLUME:/etc/stalwart:ro`), so it works
identically on a bare runner and inside a sandbox. The old advice below ("switch config delivery ...
if it ever needs to run inside a DooD sandbox") is done, not still-open — don't re-derive it.

### RESOLVED (2026-07-25): the loopback trap, confirmed and fixed in setup-stalwart.sh itself

Reproduced from inside `oh-agent-server` (a DooD sandbox) after the fixes above: `setup-stalwart.sh`
reported "Recovery listener never came up after 60s" exactly as described below. Following this
section's own checklist item 2, ran `docker exec ownpace-stalwart curl -sf -o /dev/null -w
"HTTP %{http_code}" http://127.0.0.1:8080/.well-known/jmap` — returned `HTTP 307` immediately.
**Confirmed**: Stalwart was genuinely up and responding the whole time; `wait_for_jmap`'s check
(`curl http://127.0.0.1:${JMAP_PORT}` from the *caller's* shell) was hitting the DooD loopback trap
in item 0 above, not a real Stalwart problem. Fixed directly in `setup-stalwart.sh`:
`wait_for_jmap` now runs its check via `docker exec "$CONTAINER" curl ...` (inside the target
container's own namespace) instead of the caller's own `127.0.0.1`, which is correct in both a
bare-host and a sandboxed context. `stalwart-cli`'s own provisioning call **can't** go through
`docker exec` (it's a host binary, not present in the target image), so it keeps using
`127.0.0.1:$JMAP_PORT` by default but now honors a `STALWART_CLI_URL` override — join the sandbox's
own container to `$NETWORK` and set `STALWART_CLI_URL=http://stalwart:8080` if the default doesn't
reach it.

**If you still see "never came up" after this fix**, it's either genuinely new (see item 4 below) or
you're on a checkout from before this fix — `git pull` and retry before investigating further.

### RESOLVED (2026-07-25): the same loopback trap, confirmed in setup-nextcloud-users.sh too

Not Stalwart-specific after all: reproduced the identical DooD symptom in
`deploy/selfhost/setup-nextcloud-users.sh`'s "external DAV readiness" PROPFIND check, called from
`setup-managed-demo.sh` while running inside `oh-agent-server`. `docker exec "$CONTAINER" occ
status` confirmed Nextcloud was fully installed and healthy, yet the PROPFIND against
`http://127.0.0.1:$NEXTCLOUD_HOST_PORT/remote.php/dav/` failed with curl status `000` (no
connection at all) — exactly the loopback-namespace trap described above, just hitting a
different script. Every subsequent curl in that script (user creation, home-set touches) uses the
same base URL, so it wasn't only the readiness check that would have failed.

**Fixed** the same way as `STALWART_CLI_URL`: `setup-nextcloud-users.sh` now takes a
`NEXTCLOUD_URL` override (default unchanged, `http://127.0.0.1:$NEXTCLOUD_HOST_PORT`), and
`setup-managed-demo.sh` forwards it. Join the sandbox's own container to `$MANAGED_NETWORK` and set
`NEXTCLOUD_URL=http://nextcloud/` — that hostname is already registered as a trusted domain (see
`NEXTCLOUD_TRUSTED_DOMAINS` in `managed.yml`) — if the default doesn't work.

**Lesson for next time**: any script in this repo that curls a container's *published* host port
from the caller's own shell (rather than via `docker exec` into the target, or via a compose
network alias) is a candidate for this exact trap in a DooD sandbox. Check new scripts against
this before assuming a "never came up" failure is a real backend bug.

### RESOLVED (2026-07-25): a second, different race — stalwart-cli hits the published port before it's wired up, even on a bare host

Reproduced on the box's own bare shell (not a DooD sandbox — `DOCKER_HOST` unset, default
context, confirmed via `docker context show`): `setup-stalwart.sh` passed `wait_for_jmap` ("Recovery
listener" check via `docker exec`, hitting the container's own internal `localhost:8080`), then the
very next line — the `stalwart-cli apply` call, which targets `$CLI_URL` (the *published* port,
`127.0.0.1:18081` by default) — failed immediately with `error sending request for url
(http://127.0.0.1:18081/api/schema)`. Manual diagnostics moments later showed the port was
completely fine: `docker port`, `docker inspect .NetworkSettings.Ports`, `ss -tlnp`, and a plain
`curl -v http://127.0.0.1:18081/.well-known/jmap` all confirmed it was bound and returning `HTTP
307` correctly.

**Root cause**: `wait_for_jmap`'s `docker exec`-based check only proves the container's *own*
loopback is serving. It says nothing about whether Docker's port-publish path (the userland-proxy
or NAT rule that makes `127.0.0.1:18081` on the host reach the container's `8080`) has finished
wiring up yet — that's a separate mechanism from the app process binding its socket, and it can lag
by a moment even with no DooD sandbox involved at all. `stalwart-cli` is a host binary that has no
choice but to go through that published-port path (it can't use `docker exec`, see the note in
`setup-stalwart.sh` itself), so it can race a wiring gap that the internal-check-based
`wait_for_jmap` is blind to.

**Fixed** in `setup-stalwart.sh`: added `wait_for_cli_url()`, which polls `$CLI_URL` directly (the
same path `stalwart-cli` itself will use) via a plain `curl` from the script's own shell, called
right after `wait_for_jmap` and right before the `stalwart-cli apply` line. This closes the gap
regardless of whether `$CLI_URL` is the default published-port form or a `STALWART_CLI_URL`
override for a DooD sandbox — either way, the thing that's about to call `stalwart-cli` now waits
for exactly the path `stalwart-cli` will use, not a different one.

### Historical: recovery-mode listener sometimes doesn't appear to bind (superseded by the fix above)

While debugging the above, the same agent — after fixing config delivery so `config.json` was
confirmed present and non-empty in the volume — still saw phase 1 (recovery mode) fail: the
container logged `Network listener started ... localPort = 8080` and reported `healthy`, but
`curl http://127.0.0.1:<published-port>/.well-known/jmap` timed out/refused, AND (this is the part
that rules out simple host/sandbox-loopback confusion) `docker exec <container> cat /proc/net/tcp`
showed no `LISTEN` (state `0A`) entry for port 8080 (`0x1F90`) at all, only unrelated
`CLOSE_WAIT` sockets. This was investigated for a long time (IPv6 checks, `/proc/net/tcp`
forensics, browsing stalwartlabs' docs site and GitHub — several of those URLs 404'd) without
reaching a confirmed root cause. **This is a real open question, not resolved by this doc update.**

Before repeating that investigation, rule these out first, cheaply:
1. **Confirm you're actually re-testing after the config-delivery fix above**, not against a
   container started before it (`docker rm -f` the container and volume, don't just re-run against
   stale state — see the "Docker debris"/stale-volume items elsewhere in this doc and in the 0011
   workplan's T7 status for how often stale state has produced misleading failures here).
2. **Separate "can't reach it from my sandbox's own loopback" from "genuinely not listening."** The
   agent's `curl 127.0.0.1:<port>` test is exactly the DooD localhost-confusion trap in item 0 above
   — if the agent's own container isn't on the same network as the target and isn't using
   `docker exec`, a refused/timed-out curl from its own `127.0.0.1` proves nothing either way. The
   `docker exec ... /proc/net/tcp` check is the one piece of evidence in that session that isn't
   explained by the loopback trap (it inspects the target container's own namespace directly) — if
   you reproduce this, lead with that check specifically, and try `docker exec <container> curl
   127.0.0.1:8080/.well-known/jmap` (from inside the container itself) as a second, even more direct
   confirmation before concluding anything about the published port or the sandbox's network.
3. **Try a bare (non-nested) Docker host if you have one available.** Per the "Rule" above this
   section: if a failure only reproduces inside a DooD sandbox, it's more likely something about that
   environment than a Stalwart/script bug — `setup-stalwart.sh` (pre-this-fix, bind-mount and all)
   is proven working on the bare self-hosted runner per "Round 4" below.
4. If it reproduces even via `docker exec` on a bare host, that's a genuine, novel finding worth its
   own investigation (image bug, `STALWART_RECOVERY_MODE` regression in the pinned version, resource limits
   inside the sandbox preventing the listener thread from starting, etc.) — but confirm 1–3 first
   before spending hours on it again.

## Bugs found via forensics on the box, and how they were actually fixed

Three **independent, already-committed bugs** surfaced while diagnosing a stranded agent session,
across two rounds of investigation. All three are now fixed — this section is the historical record
+ the reasoning, not an open item.

- **`deploy/selfhost/stalwart-compose.yml` never delivered a config.json to the container.** No
  `command: --config ...`, no mounted/copied file. Without one, Stalwart ignored
  `STALWART_RECOVERY_MODE=1` and fell back to **bootstrap mode** (first-run setup wizard — only
  port 8080's *initial-setup* UI up, no mail listeners, no accounts). Evidence: container logs read
  `WARN Server started in bootstrap mode ... "No configuration file was found."` after 9 hours
  "healthy" (the healthcheck just curls `/.well-known/jmap`, which responds in bootstrap mode too —
  a passing healthcheck there does **not** mean Stalwart is usable).
- **`deploy/compose/stalwart-config.json`** (baked into `dev.yml`'s custom-built image via
  `Dockerfile.stalwart-config`) was in the legacy multi-section format — but a more careful look
  (prompted by a *second* agent's investigation of an `e2e.yml` failure) found it wasn't just
  "legacy," it was **structurally invalid**: `credentials` as an array instead of the required map,
  missing `@type`/`name`/`roles`/`permissions`/`encryptionAtRest` on the account objects. A clean
  rebuild surfaced Stalwart's real parse error: `missing field @type at line 63`. **This file had
  probably never once successfully started Stalwart in this repo's history** — the earlier framing
  in this doc ("load-bearing, treat as an open decision") assumed the file worked and was worth
  protecting; it didn't, so there was nothing to protect. It also confirmed there was never a
  legitimate exception to the header rule ("DO NOT put accounts/domains/listeners in config.json")
  hiding here — just an invalid file nobody had cleanly rebuilt against until then.
- **`apps/worker/src/build-deps.ts` hardcoded `tls: true`** for the IMAP *source* connector
  regardless of the configured port, while the IMAP/DAV *target* connector correctly derived it
  (`tls: targetConfig.port === 993`). Found while tracing why seeding would still fail even after
  Stalwart itself was fixed: the self-host appliance's real sync path would keep attempting a TLS
  handshake against whatever port was configured, independent of whether that port actually spoke
  TLS. Fixed to match the target side's own pattern.

**The actual fix, not a per-file patch:** all three collapse into one change — stop trying to make
a second, parallel Stalwart configuration (accounts in a static file, plaintext 143) coexist with
the proven two-phase pattern. `deploy/compose/Dockerfile.stalwart-config` and
`deploy/compose/stalwart-config.json` are deleted; `dev.yml` no longer has a `stalwart` service at
all (compose can't express a two-phase startup for one service anyway). `deploy/selfhost/
stalwart-compose.yml` is deleted too — superseded, not fixed in place. In their place,
**`deploy/selfhost/setup-stalwart.sh`** is the one canonical way to stand up Stalwart for local dev
and `e2e.yml`: the exact two-phase dance from this doc (minimal config.json, recovery-mode
`stalwart-cli apply`, then a normal-mode restart), official image only, run via plain `docker run`
so it isn't fighting `docker compose`'s single-service model. It also joins `dev.yml`'s
`ownpace_dev-network` under the alias `stalwart` — preserving the confirmed DooD fix above without
needing a `stalwart` compose service to hang it off of. `e2e.yml`'s fixture and seed step moved to
IMAPS 993, matching the Testcontainers path's already-proven doctrine instead of a second one.

### Two survivors of that sweep, deleted 2026-08-13

The sweep above deleted the files it knew about. A structural audit found two more that had
outlived it, both tracked, both referenced by nothing (`git grep` returned zero hits for either):

- **`test-stalwart-data/config.json`** — tracked and **not gitignored**, carrying plaintext
  `devadmin123` / `source_password` / `target_password`, and binding plaintext IMAP on
  `0.0.0.0:143` — a listener `docs/testing.md` states does not exist. It had `credentials` as an
  array and a `dataStore` wrapper: the **identical structural defect** that made
  `stalwart-config.json` invalid above, in a file the same sweep did not look for. `.gitignore`
  now carries `*-data/` so a container state directory cannot arrive the same way again.
- **`deploy/compose/setup-stalwart.py`** — drove Stalwart's first-run **setup wizard** over HTTP
  with a hardcoded password, i.e. it automated bootstrap mode, which is the exact failure state
  this whole document exists to diagnose. It was also the only tracked `.py` file in the repo, so
  an agent grepping "stalwart setup" met it before the sanctioned
  `deploy/selfhost/setup-stalwart.sh`.

Worth recording as a gap rather than only a cleanup: `no-committed-artifacts.yml` inspects the
files a pull request **adds**, so it is structurally blind to anything already committed. Neither
file could ever have been caught by it, no matter how long they sat there.

## Round 3: getting a real e2e.yml run past Stalwart, into the appliance itself

Fixing Stalwart (above) surfaced two more issues on the next attempt — both real, both now fixed,
neither Stalwart's fault:

- **`deploy/selfhost/compose.yml` alone can't reach a dev Stalwart.** Two independent gaps: (1)
  `host.docker.internal` doesn't resolve inside a Linux container without an explicit `extra_hosts`
  entry — Docker Desktop adds this automatically, native Linux does not, and `compose.yml` didn't
  declare one; (2) `deploy/selfhost/compose.yml` creates its own compose-project network, entirely
  separate from `setup-stalwart.sh`'s `ownpace_dev-network`, so addressing Stalwart by name
  (`stalwart`) never resolved either. **Fix**: `deploy/selfhost/compose.dev.yml` — a new,
  **dev/e2e-only** override (real self-host operators never reference it; `compose.yml` alone stays
  the product) that adds the `extra_hosts` entry and attaches `app` to `ownpace_dev-network` too:
  `docker compose -f deploy/selfhost/compose.yml -f deploy/selfhost/compose.dev.yml up -d`.
  `e2e.yml` uses it instead of generating a throwaway per-run override file, and the T5 fixture now
  addresses Stalwart as `stalwart:8080`/`stalwart:993` (the shared network, fixed internal ports) —
  a manual `docker network connect` for the *appliance* container is no longer needed at all. (A
  sandboxed **agent's own** `docker network connect ownpace_dev-network <agent-container>`, to poll
  `/status` itself, is still a separate, still-necessary step — see the DooD section above.)
- **`apps/worker/src/build-deps.ts`'s `buildImapSource()` hardcoded `authType: 'XOAUTH2'`**
  regardless of the configured `auth.kind`, and never read a password for `auth.kind: 'login'` at
  all — so any login-kind IMAP source (including the T5 fixture itself) always sent an empty
  XOAUTH2 attempt, and IMAP servers correctly rejected it with `"No supported authentication
  method(s) available"`. This one had **zero test coverage** before now — nothing exercised
  `buildDeps`/`buildImapSource` with `auth.kind: 'login'`. Fixed to derive `authType` from
  `auth.kind` and extract the password from `passwordFromEnv` when it's `'login'`, matching what
  `ImapSource`'s connector (`packages/connectors/src/imap-source.ts`) already supported — the bug
  was purely in the wiring, not the connector. Regression-tested in
  `apps/worker/src/build-deps.unit.test.ts` (asserts both `login` and `xoauth2` wire through
  correctly, by inspecting the built connector's internal config).

**Pattern across all of round 2 and round 3**: every one of these five bugs (bootstrap mode,
invalid config.json, hardcoded source TLS, missing compose networking, hardcoded source auth type)
was **real and pre-existing**, not a Docker-in-Docker artifact — a sandboxed agent kept running into
them because it's the first thing to actually attempt a full, real T5 run end-to-end, not because
nested Docker caused any of them. Don't reflexively blame DooD for a new failure here; check
whether it reproduces for any agent, nested or not, first.

## Round 4: the first actual `e2e.yml` dispatch on the bare self-hosted runner

The first real `e2e.yml` dispatch on the self-hosted runner (not a nested agent sandbox) failed at
`setup-stalwart.sh` phase 1 with:

```
Failed to read data store settings at /etc/stalwart/config.json: Permission denied (os error 13)
```

Note this is **"Permission denied", not "Is a directory"** — i.e. the config bind mount worked
*structurally* (the runner is a bare host, so the `mktemp`'d file is a real local path that mounts
as a file, unlike the DooD "creates a directory" trap). The failure is pure Unix permissions:
`mktemp` makes the file mode **600 owned by the runner's uid**, it's bind-mounted read-only, and
Stalwart inside the container runs as a **different uid**, so it can't read a `0600` file owned by
someone else. **Fix**: `setup-stalwart.sh` now `chmod 644`s the config file after writing it. Safe
because the file carries no secret — just `{"@type":"RocksDb","path":"/opt/stalwart/data"}`; all
accounts/domains/credentials are provisioned via `stalwart-cli` into the datastore, never in this
file (per the header rules above).

The **next** dispatch got one layer deeper — config now readable, but the data volume wasn't
writable:

```
Failed to open database: Error { message: "IO error: While open a file for appending: /opt/stalwart/data/LOG: Permission denied" }
```

Named Docker volumes are created **root-owned**, and the Stalwart image runs as a **non-root user**,
so it can't write to `/opt/stalwart/data`. **Fix**: run both phases with `--user root`, mirroring
`packages/testing/src/testcontainers-setup.ts`, which uses `.withUser('root')` on both its Stalwart
containers for exactly this reason (its comment: "sidesteps any UID/permission issues"). With
`--user root` the process owns the write path; this also makes the earlier `chmod 644` redundant for
the container's own reads, but that stays as defense-in-depth and to keep the config readable to any
tooling.

**Note on bind-mount vs copy for config delivery.** This repo's Testcontainers path uses
`withCopyContentToContainer` and this doc's header says "NEVER a bind mount". `setup-stalwart.sh`
deliberately uses a bind mount instead, which is fine **on a bare host** (the file exists locally
and mounts as a file, and `chmod 644` makes it readable) but would fail **structurally** in a
Docker-outside-of-Docker sandbox (the host daemon can't see the agent-container-local path → "Is a
directory"). So `setup-stalwart.sh` is written for the bare runner, which is where `e2e.yml` runs.
If it ever needs to run by hand inside a DooD sandbox, switch config delivery to a copy-based
approach (`docker create` → `docker cp` → `docker start`, or a named-volume stage) — do **not**
pipe via `docker run -d ... < file` (a detached container doesn't attach stdin, so the config lands
empty → bootstrap mode, i.e. round 2's bug again).
