# Self-host quickstart (NAS / mini-PC / Raspberry Pi / Windows-WSL2)

The self-host edition is a **single-tenant appliance**: one small bundled
Postgres + one app container that migrates itself on startup, discovers what a
new mapping will move, waits for you to review and confirm it, then runs on an
in-process schedule and serves a local status endpoint. It runs **all five
domains** (mail / calendar / contacts / tasks / files) with the same engines as the
managed edition, and loads **none** of the managed-only machinery (no pg-boss worker,
no billing).

> **Footprint note.** Both editions run on Postgres, and the appliance can run it
> **embedded** (PGlite, Postgres compiled to WASM, in-process): same SQL, same
> migrations, same RLS, no second container, no port. The bundled-Postgres
> compose below is the default; the no-Postgres-server shape is one override
> file away (see "No Postgres server: the PGlite variant" under step 4).

## What you need

- A host with **Docker + Docker Compose v2** on a **local disk** (see the warning
  below). ~1 GB RAM free is comfortable.
  The first start builds one small image, the database's (see "Start it"), so
  where the host has Docker's **buildx plugin**, Compose wants a current one:
  Compose v5.6.1 refuses a buildx older than 0.17.0 (`compose build requires
  buildx 0.17.0 or later`). Docker Desktop and Docker's own packages
  (`docker-ce` with `docker-buildx-plugin`) ship a current one; an older
  distribution package may not (see Troubleshooting).
- Works on:
  - **Linux NAS / mini-PC** (Synology, Unraid, a spare box) — native `amd64`.
  - **Raspberry Pi 4/5 or other arm64 SBC** — the image is multi-arch (`arm64`).
  - **Windows** via **Docker Desktop / WSL2** — or **without Docker at all**:
    the native appliance payload (bundled Node runtime, Task Scheduler
    service) is the better fit for a machine that is not already running
    containers — see [`windows-appliance-runbook.md`](./windows-appliance-runbook.md).
- Source/target credentials (e.g. an app password or OAuth token for the source
  mailbox, a password for the JMAP/DAV target).
  The appliance has no grant links (workplan 0174 D7): to let somebody type their own
  password, use the managed service's grant link; the appliance has none.
- Names are looked up the way your machine looks them up: the compose file names no DNS server,
  so Docker passes every name the stack does not know itself to the resolvers the host uses, and a
  name only your network knows (a NAS, `nextcloud.lan`) works. One lookup goes out on purpose: on
  Finish's step 4 the appliance asks three public resolvers over HTTPS for the MX records of your
  own, public domain, to see what the rest of the world sees.

> ⚠️ **The Postgres data volume must be on a LOCAL filesystem.** Never place it on
> a network share (SMB/NFS) — Postgres can corrupt on network filesystems. On a
> NAS, use a local SSD/HDD volume, not a mounted share.
>
> The compose file keeps the data in a Docker **named volume**, which needs
> nothing from you. If you replace it with a directory of the host (a bind
> mount, `- /some/local/dir:/var/lib/postgresql`), that directory must belong
> to uid 70, PostgreSQL's own user in the container, before the first start.
> The database runs as that user, never as root (see "Start it" below). On
> plain Linux with Docker running as root:
> `sudo chown -R 70:70 /some/local/dir`. Under rootless Docker the
> container's uid 70 is another uid on the host, so let the container make the
> change in its own terms. The database's container keeps no capability
> (`cap_drop: [ALL]`), so this one-off adds back the two a recursive chown
> needs, for itself alone:
>
> ```sh
> docker compose -f deploy/selfhost/compose.yml run --rm --no-deps -u 0 \
>   --cap-add CHOWN --cap-add DAC_READ_SEARCH \
>   --entrypoint chown postgres -R 70:70 /var/lib/postgresql
> ```

## 1. Get the compose files

Clone the repo (or copy the `deploy/selfhost/` directory and the source it
builds from) onto the host:

```sh
git clone https://github.com/robbes/Ownpace.git
cd Ownpace
```

## 2. Configure secrets

```sh
cp deploy/selfhost/selfhost.env.example deploy/selfhost/.env
chmod 600 deploy/selfhost/.env          # keep secrets readable only by you
```

Edit `deploy/selfhost/.env`:

- **`POSTGRES_PASSWORD`** — required; the stack refuses to start without it.
  Generate one: `openssl rand -hex 24`.
- **Credential variables** — your mapping references secrets by **env var name**
  (`tokenFromEnv` / `passwordFromEnv`), never inline. Add those variables here,
  e.g. `SOURCE_OAUTH_TOKEN=…`, `TARGET_JMAP_PASSWORD=…`, and match the names in
  your mapping (step 3). The appliance stores no credential of its own, so it
  needs no `SECRET_ENCRYPTION_KEY` and has no key to rotate. If a later
  release stores one, its key goes in `/data/keys/credentials.key` (`0600`,
  made at the first store), the previous key during a rotation beside it as
  `credentials.previous.key`, and the two variables of the managed edition
  win when set (ADR-0037, amendment of 2026-12-08).
- Optional: `SELFHOST_BIND` (default `127.0.0.1` — localhost only).
  ⚠️ Setting it to `0.0.0.0` exposes **the whole appliance** to the LAN, not
  just `/status`: the UI, and with it the destructive routes — `apply` for
  approved deletions and `finish`. The appliance has no authentication of its
  own (by design; the bind IS the boundary), so only open it on a network
  where everyone who can reach the port is allowed to press those buttons,
  behind your own firewall.
  A website you visit cannot press them through your browser: a request that
  would change something, sent by a page on another site, is refused (browsers
  mark it `Sec-Fetch-Site: cross-site`). The appliance's own screens, and a
  script or `curl`, are not affected.
  Nor can a website make itself the appliance's own site, by pointing a name it
  controls at your machine (DNS rebinding): the appliance answers only to its IP
  addresses and `localhost`, and refuses any other name with `421` before any
  route runs, reads included.
- Optional: `SELFHOST_ALLOWED_HOSTS`, the names you reach the appliance by, if
  not its IP address or `localhost`: a name on your network, or the one your own
  reverse proxy passes on. Comma-separated, ports ignored, for example
  `SELFHOST_ALLOWED_HOSTS=ownpace.lan,nas.local`. `*` answers to any name, which
  gives up the protection above; say so only if a proxy in front of it checks
  the name instead. The appliance prints what it answers to when it starts.
  Also optional: `SELFHOST_PORT` (the compose files default to `8081`),
  `SELFHOST_IMAGE` (pin to a release tag, `X.Y.Z`, or to a verified `sha256`
  digest for production; the procedure is in `deploy/selfhost/README.md`,
  "Image channels").
  (Running the appliance straight from source with `pnpm` and no `PORT` set
  defaults to `8080` — the examples in this guide use the compose port, 8081.)

- **`LOG_LEVEL`** — `error` | `warn` | `info` (default) | `debug`. Raise it to
  `debug` when a migration is slower than you expect: the appliance then prints
  a per-domain breakdown of where the wall time went (source reads, target
  writes, ledger) and an `overlap` figure showing how much work was genuinely
  in flight at once. An overlap near 1 with a concurrency of 4 means the pass is
  running serially, which is a configuration problem rather than a slow server.

`.env` is git-ignored; never commit a filled-in copy.

### Metrics

The appliance serves Prometheus metrics at **`GET /metrics`** on the same port as
`/status` — items migrated and failed, bytes transferred, pass duration, per-item
latency by phase, and `openmigrate_pass_overlap_ratio` (how much work was in
flight; near 1 means the pass ran serially). Point a scrape at it, or read it
with `curl`:

```bash
curl -s http://127.0.0.1:${SELFHOST_PORT:-8081}/metrics
```

`/status` also carries a `lastPass` block per domain with the same timings, if
you would rather read JSON than set up a scraper.

Metric labels are **tenant, mapping and domain identifiers only** — never
addresses or folder names. Job metadata is personal data, and a metrics store
has different retention and access than the migration ledger.

## 3. Add a mapping

Every `*.json` under `deploy/selfhost/config/` is loaded and scheduled on
startup (files ending in `.example` are ignored). Start from the template:

```sh
cp deploy/selfhost/config/mapping.json.example \
   deploy/selfhost/config/mapping.json
chmod 755 deploy/selfhost/config                # the appliance (uid 10001) must be able to list it
chmod 644 deploy/selfhost/config/mapping.json   # and read the file
```

The compose file mounts this folder into the app, **read-only**, at
`/data/config`, the directory the appliance reads its mappings from. It reads
them when it starts and never writes there, so after you edit a file, restart
the app: `docker compose -f deploy/selfhost/compose.yml restart app`. The app
runs as uid 10001, which is not your user, so the folder and every file in it
must be readable by everyone on the host: `chmod 755` for the folder and
`chmod 644` for each file. A mapping file holds no secret, only the names of
the variables in `.env` (step 2); keep it that way, and keep `.env` where it
is, outside this folder.

Edit `mapping.json` — set the source/target hosts and users, point
`tokenFromEnv` / `passwordFromEnv` at the variable names you defined in `.env`,
and set a `schedule.cron` (default is every 15 min). A pass on the appliance has
no time limit, so a large first copy runs to the end in one pass whatever the
cron says (unless the source's daily download limit stops it, when the next
firing carries on); the cron decides how often it looks again after that, and
a firing that comes while a pass still runs is skipped. The mail domain uses the
top-level `source`/`target`; to also sync calendar/contacts/tasks/files, add a
`domains` block (see `packages/shared/src/config.ts` for the schema — the keys
are `mail`, `calendar`, `contacts`, `files`, `tasks`, and a key that is none of
those is refused at startup rather than ignored). Invalid or
duplicate-`mappingId` files fail fast on startup with the offending path.

**Name it, so the emails can say which migration they are about.** Ownpace's
mails open with a `Migration: ...` line. Without a `"name"`, that line prints
the `mappingId` — and because the template makes that a UUID, the one line
whose job is to say which migration needs you says nothing you recognise. Add
a `"name"` (`"Office 365 to Soverin"`) and the mails use it. Do NOT rename the
`mappingId` instead: it is the seed the mapping's database row id is hashed
from and the value that claims a row created before 2026-09-05, so changing it
re-keys the mapping and leaves its ledger behind. `name` is read only when a
mail is rendered and changes nothing else.

**Several sources into one target?** Two mappings sharing the target's
credentials MERGE by default — one inbox, one tree, the new platform as the
single place, which is this product's philosophy. If you would rather keep a
subfolder per source, give each mapping a `"targetFolderPrefix"` (`"Gmail"`,
`"O365"`): everything that mapping writes — mail folders and file directories —
lands under it, and the destructive `apply` path knows to look there too.
Calendars and contacts merge regardless: their items are UID-keyed and their
collections are not trees. Set it when the mapping is created; changing it
later strands nothing, but new items land under the new prefix while old
copies stay where they were placed.

### Google Drive as the file source

The file domain can read from Google Drive instead of WebDAV. Google withdrew
WebDAV years ago, so this is its own source type rather than a URL:

```json
"domains": {
  "files": {
    "enabled": true,
    "source": { "type": "google-drive" },
    "target": { "type": "webdav", "url": "…", "user": "…",
                "auth": { "kind": "login", "passwordFromEnv": "TARGET_PASSWORD" } }
  }
}
```

Credentials are **not** in the mapping — they go in `.env`, like every other
OAuth source:

```sh
GOOGLE_CLIENT_ID=…apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=…
GOOGLE_REFRESH_TOKEN=…
```

The refresh token is a *delegated* one: the appliance reads the Drive of the
person who consented, and the token it mints is **read-only**
(`drive.readonly`) — this product never writes to a Drive. If any of the three
is missing the mapping refuses at startup naming the variable, rather than
failing with a `401` half-way through a pass.

Where those three come from — the Google Cloud project, the consent screen, the
OAuth client and the refresh token — is
[`docs/google-workspace-setup.md`](./google-workspace-setup.md), which ends with
one read-only command that proves them before you migrate anything.

Three optional settings on the source:

- `"rootFolderId"` — the folder the migration is rooted at. Unset means all of
  My Drive; a **shared drive** is named here by its own id.
- `"nativeFilePolicy"` — what to do with Google Docs, Sheets, Slides and
  Drawings. Defaults to `"refuse"`.
- `"nativeFilePolicies"` — a format per kind, laid over `"nativeFilePolicy"`.
  The kinds are `"document"`, `"spreadsheet"`, `"presentation"` and
  `"drawing"`, and a kind left out follows `"nativeFilePolicy"`. No single
  editable format carries all four, so this is how to keep every kind
  editable:

  ```json
  "nativeFilePolicy": "export-office",
  "nativeFilePolicies": { "presentation": "export-odf" }
  ```

  Docs, Sheets and Drawings go out as Office (`.docx`, `.xlsx`, `.svg`) and
  Slides decks as `.odp`. An unknown kind or format stops the appliance at
  startup, naming it. Changing either setting later is allowed. What is
  already copied keeps its format, and the documents of each kind whose format
  changed are copied again under their new names.

**What is not there yet, stated plainly:**

- **Google Docs, Sheets, Slides and Drawings are left behind by default, one
  by one, with the reason** — they are not files and have no bytes.
  `"export-pdf"`, `"export-office"` and `"export-odf"` ask Drive to render one
  instead, for all four with `nativeFilePolicy` or per kind with
  `nativeFilePolicies`, and every format carries every kind. A document is
  exported again only when Drive's modified time for it moves, so an export
  that differs byte for byte (Slides as `.pptx` and Docs as `.odt` do) is not
  re-copied.
- **No incremental delta.** Every pass lists every folder. The ledger still
  makes the second pass copy nothing; it costs a listing, not a re-copy.
- **Drive's `removed` flag is never trusted** — Google sets it for losing
  access and for sharing changes, which are not deletions. What IS read is the
  owner's **bin**: a file found trashed is a deletion the owner performed,
  reported at once with positive evidence — the same as Nextcloud's trashbin —
  and the Deletions queue may offer removing the target's copy on it. A bin
  the owner has emptied falls back to absence-counting, which still works and
  claims less.
- **Two files with the same name in the same folder come along under two
  names.** The natural key is the path, so the oldest keeps the name and the
  next get a number before the ending: `scan.pdf`, `scan (2).pdf`. Two folders
  of one name are copied as one, and a slash in a folder's name becomes a dash.

## 4. Start it

```sh
docker compose -f deploy/selfhost/compose.yml up -d
```

The first start builds the database's image, which takes a few seconds:
compose pulls the official `postgres:18.7-alpine3.24` image by the digest
`deploy/selfhost/postgres/Dockerfile` pins, removes gosu from it (a critical
finding a scanner reports in that image, which needs gosu only to drop from
root), takes busybox, busybox-binsh and ssl_client 1.37.0-r35 or later from
Alpine's mirror (`dl-cdn.alpinelinux.org`; with Alpine's fixes for
CVE-2026-140044, CVE-2026-38754 and CVE-2026-124747, which the image does not
carry yet; until 0.2.0-alpha.34 it also took libxml2 and OpenSSL's two from
that mirror), and starts
it as PostgreSQL's own user, uid 70. So the first start needs Docker Hub and
Alpine's mirror, and nothing else. No registry serves the built image's name,
so nothing ever pulls it, and no login is needed. Then Postgres comes up and
passes its healthcheck → the app applies the ledger migrations under an
advisory lock → the app becomes healthy. Check it:

```sh
curl -s http://127.0.0.1:8081/healthz          # {"status":"ok"}
docker compose -f deploy/selfhost/compose.yml logs -f app
```

A new mapping loads **paused** — it is not scheduled yet. In the background the
appliance runs a read-only, body-free **discovery** pass against your source
(counting mailboxes/messages, calendars/events, address books/contacts,
drives/files — never fetching content) and stores the counts.

### No Postgres server: the PGlite variant

The appliance can run with **no Postgres container at all** — PGlite is
Postgres compiled to WASM running in-process, so the database becomes a
directory inside the app's own state volume. Same SQL, same migrations, same
RLS; the *server* goes away, not Postgres. Start it with the override file:

```sh
docker compose -f deploy/selfhost/compose.yml \
               -f deploy/selfhost/compose.pglite.yml up -d
```

The override sets `SELFHOST_PERSISTENCE=pglite` and
`SELFHOST_PGLITE_DIR=/data/state/pglite`; `DATABASE_URL` and
`POSTGRES_PASSWORD` are simply not used on this path. Everything else in this
guide — ports, config directory, every URL — is identical. Two differences
that matter:

- **One container instead of two**, and nothing listening on the Postgres
  port. This is the shape the future native Windows installer ships.
- **Backups work differently** — there is no `pg_dump`; see the Backup
  section below.

The local-disk warning above applies unchanged: the PGlite directory is still
a Postgres data directory and must not live on a network share. The variant
builds no database image either, since it has no database container.

## 5. Review & confirm

**One question worth answering before you start: should your Deleted Items and
Junk come along?**

By default they do **not**: almost nobody wants a fresh mailbox pre-loaded with
mail they threw away.

The confirm screen shows what will be left behind and how many items are in it,
so it is a choice rather than a surprise. If you keep Deleted Items as an
archive, say so in the mapping:

```yaml
# Migrate everything, trash and junk included:
excludeSpecialUse: []

# Or just drop the spam, keep deleted mail:
excludeSpecialUse: ['junk']
```

Accepted roles are the RFC 6154 ones: `inbox`, `sent`, `drafts`, `archive`,
`junk`, `trash`, `normal`. A name that is not one of those is rejected at
startup rather than silently ignored — a typo here would migrate exactly the
thing you asked to leave behind.

There is a second reason to leave the trash out, which matters later. Something
sitting in Deleted Items is *proof* the owner deleted it. That is much better
evidence than "it stopped appearing", which is all the deletions queue
(§8 below) otherwise has to work from. Keeping the trash out of scope as content
is what makes it usable as a signal.

Mail only for now: calendars and address books have no trash in their listing,
and the Nextcloud file trashbin lives at an endpoint the tool does not read.

**And a calendar that somebody else shares with the account?** The example
mapping leaves it to its owner's own migration, and the confirm screen lists it
with its path. To copy one anyway, as a separate copy, name it:

```yaml
# Leave every calendar somebody else shares to its owner:
calendars: { copyNotOwned: [] }

# Copy this one anyway:
calendars: { copyNotOwned: ['/remote.php/dav/calendars/anna/choir_shared_by_bea/'] }
```

Without `calendars` every calendar the account lists is copied, so a mapping you
already have goes on as it did. A calendar whose server does not say whose it is
is copied either way.

Open `http://127.0.0.1:8081/` in a browser (or over the LAN if you set
`SELFHOST_BIND=0.0.0.0`) — the root redirects to the confirm screen at
`/ui/confirm`, part of the shared operating UI. For each configured mapping
you'll see the discovery counts as they land, next to the scope manifest —
what migrates, what's partial, and what's explicitly **not** migrated (SAD
§11.2, "no silent omissions"). Nothing has been copied yet. Once you're
satisfied, click **Start migration** — this flips the mapping `paused`→`active` and the
in-process scheduler picks it up on its normal cron from then on.

Once every configured mapping has started, the root opens **Migrations**
instead (`/ui/people/implicit`): every migration on the box with its data
types, their stages and last passes, and the steps before you switch, each
summed across them. A mapping paused since it started keeps this page as the
root, and shows as paused on it. **Review** in the menu still leads to the
confirm screen, and a mapping added later brings the root back there until it
is started.

The same information is available as JSON, if you'd rather script it:

```sh
curl -s http://127.0.0.1:8081/scope-manifest | jq   # what migrates / partial / does not
curl -s http://127.0.0.1:8081/discovery | jq         # per-mapping discovery counts
curl -si -X POST http://127.0.0.1:8081/mappings/<mappingId>/start   # green light
```

`POST /mappings/:id/start` is idempotent (a second click on an already-active
mapping is a no-op) and refuses with `409` once the mapping has moved on to
`cutover`/`done`.

The first scheduled pass after confirming is a **shadow pass**: it reads the
source and writes to the target idempotently. Re-runs converge — nothing is
duplicated.

## 6. Read `/status`

```sh
curl -s http://127.0.0.1:8081/status | jq
```

You get per-mapping, per-domain state derived from the ledger: `state`
(pending/in_progress/completed/failed/skipped/stopped), `itemsSynced`, `itemsFailed`,
`bytesTransferred`, `lastSyncedAt`, and `lastError` **verbatim** when a domain
failed (nothing is masked). Each domain also carries `itemsRetrying` and
`itemsNeedingDecision` — see the next section. Once discovery has counted a
domain, it carries `itemsFound` too, and `bytesFound` when the source has cheap
sizes: discovery's latest count, which the pages set the copies against
(*"18,234 of ~19,000"*). They are absent, never 0, for a domain discovery
could not count. `/status` only ever surfaces those fields — it never echoes
your config or credentials.

`skipped` and `stopped` are both a data type your mapping file does not run.
`skipped` has nothing on the target. `stopped` was switched off
(`domains.<kind>.enabled: false`) after it copied something: its `itemsSynced`
copies stay on the target as they were, and no longer follow the source.
Nothing is removed. Switch it back on and restart, and the next pass continues
where it stopped: new items are copied, edits are picked up, and deletions at
the source are reported. The appliance says so at startup too, one line per
stopped data type:

```text
[selfhost] acme-mail: domains.calendar is switched off. Its 412 copies stay on the target and no longer follow the source; switching it back on continues where it stopped.
```

## 7. Items that would not migrate

A single item can fail for reasons that have nothing to do with the rest of the
migration: a corrupt file, a message the source will not hand over, a calendar
object the target rejects. **One such item does not stop its domain.** The pass
records it, steps over it, and carries on; everything else keeps moving.

Each failed item is retried automatically on the next few passes. Most failures
are transient and resolve themselves. After **5 attempts** an item stops being
retried and waits for you.

```sh
curl -s http://127.0.0.1:8081/failures | jq
```

You get two lists per mapping:

- **`retrying`** — still being attempted on every pass. **No action needed.**
- **`needsDecision`** — out of automatic attempts. These will **not** be on the
  target when you cut over unless you act.

Each entry carries `attempts`, `lastAttemptAt`, the server's error **verbatim**
in `lastError`, and a `naturalKeyHash` that identifies the item. (The hash, not
the file path or address — that identifier is enough to act on and keeps
personal data out of a response you might paste into a ticket.)

### What to do about one

Read `lastError` first; it is the whole reason the queue exists. Then choose:

**Retry** — you have fixed the cause (freed disk space, restored a permission,
raised a quota):

```sh
curl -X POST http://127.0.0.1:8081/mappings/<mappingId>/failures/<naturalKeyHash>/retry
```

Attempts reset to zero and the item is tried again on the next scheduled pass.
This also clears the mapping's sync cursors, so the next pass re-lists in full
and the item is certain to be seen again. That costs one slower pass and
nothing else — re-listing is idempotent, never a re-copy.

**Accept (leave behind)** — the item cannot be migrated and you want to proceed
without it:

```sh
curl -X POST http://127.0.0.1:8081/mappings/<mappingId>/failures/<naturalKeyHash>/accept
```

Permanent. The item stops being retried, and stops counting as missing at the
verification gate — so it no longer blocks cutover. The ledger keeps the row and
the error as the record of what you decided and why. Nothing is deleted from
the source.

**Do nothing** — fine for anything under `retrying`, and fine for
`needsDecision` too if you are not ready. The items simply stay in the queue,
and the verification report (`POST /verify/start`, then `GET /verify/report`)
keeps counting them as missing on the target, which is accurate.

> **A whole domain can still stop.** If 25 items fail in a row, the pass stops
> with a clear error instead of failing every remaining item the same way. That
> pattern means the problem is the connection, not the items — an expired
> credential, a target that is down, a full disk. Fix that and the next pass
> picks up where it left off.

## 8. Keep working while it runs — what is safe, and what is not

The whole point of shadow sync is that nobody has to down tools. The two sides
are not symmetrical, though, and it is worth telling whoever uses these accounts.

**In the OLD system, do anything.** New mail, edited events, deleted files,
reorganised folders — all handled.

Nothing you delete in the old system is deleted in the new one **by default**.
Instead it is reported at `GET /deletions`, and you say what you want:

```sh
curl -s http://127.0.0.1:8081/deletions | jq
curl -X POST http://127.0.0.1:8081/mappings/<mappingId>/deletions/<naturalKeyHash>/keep
```

How quickly it shows up depends on how we found out, which each entry states as
`evidence`:

- **`reported`** — for calendar events and contacts, the old server tells us
  outright which objects it removed, so the entry appears on the next pass.
- **`trashed`** — for mail, we find the message sitting in Deleted Items; for
  Nextcloud files, we find it in the account's trashbin, which records where each
  file came from. Also on the next pass: the old system's own filing is the
  evidence, and there is nothing to wait for.
- **`inferred`** — for a plain WebDAV server there is neither, so we go by the item
  having vanished from **two consecutive** complete scans. One absence is not
  evidence: a throttled listing or a connector having a bad ten minutes looks
  exactly the same. If it reappears the count starts again from zero.

Migrating from OneDrive gets `reported` for files too: the Graph delta
query names what was deleted, the same way CalDAV does.

Two things about the mail one. It works *because* Deleted Items is left behind
(§5) — if you set `excludeSpecialUse: []` so the bin is migrated too, it stops
being read as a signal. And Junk is never treated as a deletion: a message in there
was probably put there by a spam filter, not by a person.

Two about the file one. Nextcloud puts a deleted **folder** in the bin as a single
entry, so the files that were inside it are not named individually. They are still
caught, two passes later, as `inferred` — they have vanished from a complete
listing. And many programs save a file by throwing the old one away and making a new
one. The old one then lies in the bin under the name that the new one has. That says
nothing of the new one, so it is not counted once two passes have seen them side by side.

"Keep" — the new system holds on to its copy — is the usual and expected answer.
A migration target that is a slightly fuller archive than the shrinking source is
working as designed. If you genuinely want something gone, delete it in the new
system yourself — or, for `reported`/`trashed` evidence, ask this tool to do it:

```sh
curl -X POST http://127.0.0.1:8081/mappings/<mappingId>/deletions/<naturalKeyHash>/apply
```

This is the ONE call in the whole appliance that deletes anything. Since
alpha.21 nothing has to be turned on for it, and nothing turns it off: the
mapping's `allowApplyDeletions` is ignored (a file that says `false` is told so
once, at start). The API asks no confirmation, so one call is one removal; the
web page asks for two presses. Read the full write-up — the gates it checks, what "removed" means per
target, and why a reappearing tombstoned item is never quietly re-copied — in
the operator runbook before using it.

Items you *move* are noticed and reported the same way (`GET /moves`), never
acted on.

**In the NEW system, before cutover:**

| Safe | Why |
|---|---|
| Browsing and reading anything | Nothing here writes to the source. |
| Creating brand-new items | The migration never touches them. Verification lists them as `extraOnTarget`, a warning that does not block cutover. |

| Avoid | What happens if you do |
|---|---|
| Editing an item the migration copied | The migration will not overwrite your edit — it checks the target's ETag first and backs off. But that item then stops receiving further updates from the old system, so the two versions diverge from that point. |
| Deleting an item the migration copied | It does **not** come back, and it counts as missing at the verification gate — which will block cutover until you decide about it. |

The edit protection is real but it has an edge: items copied by an older build,
and items on a server that returns no ETag, carry no recorded version and are
still overwritten by a later source change. The protection starts the first time
an item is written after upgrading.

```sh
# Items whose target copy was edited, so a source change was NOT applied:
docker compose -f compose.yml logs app | grep 'changed on the source, but'
```

## The log page

**Log**, in the menu (`/ui/log`), shows what went wrong and what was done, newest
first: the appliance's own errors and warnings, and the audit log, in one list. A
row has its time, level, organisation, migration, event and kind of error. An
error has the reference number its failure showed on screen, and an audit row
has who acted. The list shows metadata only, never the contents of a mail or a
file.

Filter by level, migration, event, kind of error, reference or time. A filtered
view is a link you can keep. It is the same page the managed service's operator
gets under Support. Here it is yours, so nothing records that you read it.

When a screen says *The server answered in a form this page does not know* with
a reference, the page and the appliance disagree about an answer, most likely
because the page was open while the appliance was updated: reload it. A page
open across an update also offers the reload itself, above the screen, once it
sees the appliance serve a newer build. The reference finds a
`web.answer_unreadable` row here, and the appliance's own output has the detail
on the line with the same `[ref …]`, including both builds.

## How long the logs are kept

Two kinds, kept two ways:

- **The appliance's own errors and warnings**, a line of metadata each (time,
  kind of error, a reference number), are kept in its database for **30 days**.
  They go in the nightly housekeeping at 03:17, with the old run logs.
- **What the containers print**, which `docker compose logs` shows, is capped by
  `compose.yml` at five files of 20 MB per container. Docker keeps this by size,
  never by age, so how many days that is depends on how much your appliance
  logs.

To keep exactly 30 days of container output instead, hand it to the host's
journal. Create `deploy/selfhost/compose.journal.yml`:

```yaml
services:
  postgres:
    logging: !override
      driver: journald
  app:
    logging: !override
      driver: journald
```

In `/etc/systemd/journald.conf`, set `MaxRetentionSec=1month` (it applies to the
whole journal), then `sudo systemctl restart systemd-journald`. From then on,
start the appliance with both files, and read its output with `journalctl`:

```sh
docker compose -f deploy/selfhost/compose.yml -f deploy/selfhost/compose.journal.yml up -d
journalctl CONTAINER_NAME=ownpace-selfhost-app --since today
```

## The audit log in your own log store

Every audit event, who did what, is also printed by the `app` container as one
JSON line in OpenTelemetry's log format. A collector that reads container
output (Vector, Fluent Bit, the OpenTelemetry Collector, Grafana Alloy) can
forward these lines to your log store as they are, without a parser of its own.
The appliance sends nothing anywhere itself. You point a collector at it, or
you don't.

One line, spread out here so it is easier to read:

```json
{
  "Timestamp": "1790241302481337000",
  "SeverityText": "INFO",
  "SeverityNumber": 9,
  "Body": "share.apply_folder",
  "Attributes": {
    "event.name": "share.apply_folder",
    "ownpace.audit.id": "5b1e0c2a-7d4f-4e8b-9a61-2f3c4d5e6f70",
    "ownpace.tenant.id": "00000000-0000-4000-8000-000000000001",
    "ownpace.audit.actor": "pseudo:1d1779e1f542d5e2",
    "ownpace.audit.entity": "share_grant",
    "ownpace.audit.detail": {
      "mappingId": "8f14e45f-ceea-4e7a-9c2b-0d1e2f3a4b5c",
      "parentKey": "pseudo:047c8e8f6ee49a3f",
      "folder": "pseudo:e55756bafdc3e460",
      "attempted": 3,
      "applied": 2,
      "refused": 1,
      "grantees": 2,
      "leftForChecklist": { "links": 1, "manual": 0 }
    }
  },
  "Resource": { "service.name": "ownpace-appliance" }
}
```

`Body` is what happened, `ownpace.audit.actor` is who did it, and `Timestamp`
is when, in nanoseconds since 1970. `ownpace.audit.id` is the event's row in the
appliance's audit log, so your log store can drop a line it already has.

**Nobody is named in it.** Email addresses and file and folder names are
replaced by pseudonyms: `pseudo:` and sixteen characters. The same address is
always the same pseudonym on this appliance, so your log store can still tell
who did what without the lines naming anyone. A web address keeps only its
scheme and host. A detail the appliance has not been told is safe to send is
left out of the line.

The pseudonyms are made with a key that is kept in the appliance's database and
never printed. It survives restarts and upgrades, and your backup carries it. A
fresh database makes a new key, and from then on the same people get new
pseudonyms. Anyone holding the key could test whether a given address is behind
a pseudonym, so keep your backups as private as the database itself.

To see the lines on the host:

```sh
docker compose -f deploy/selfhost/compose.yml logs app --no-log-prefix | grep '"ownpace.audit.id"'
```

A line your collector missed, because it was down or the output was rotated
away first, is not lost: the event is still in the appliance's audit log, and
the appliance serves it again. `GET /audit-export` returns the same lines,
oldest first, a thousand at a time. The `Ownpace-Next-After` header is where
the next page starts, and `Ownpace-Caught-Up: true` says there is nothing
more. The cursor is the last line's own `Timestamp` and `ownpace.audit.id`,
joined by a hyphen, so you can also resume from the newest line your store
already holds. To fetch everything from the start:

```sh
after=""
while :; do
  curl -sS -D headers.txt "http://127.0.0.1:8081/audit-export?after=$after" >> audit.ndjson
  after=$(grep -i '^ownpace-next-after:' headers.txt | cut -d' ' -f2 | tr -d '\r')
  grep -qi '^ownpace-caught-up: true' headers.txt && break
done
```

An event is served once it is five minutes old; the newest ones are the
stream's. A line you already hold comes again only if you ask from before it,
and it carries the same `ownpace.audit.id`, so your store can drop the copy.

## Backup (do this before every upgrade)

**On PGlite, before the upgrade to 0.2.0-alpha.28 above all:** that release moves
the appliance's database from PostgreSQL 18 to 19 at its first start (*Upgrades*,
below). It keeps the old directory beside the new one, but a backup is the way
back that does not depend on the appliance.

The Postgres volume is the appliance's state (the ledger + cursors). Back it up
with a portable dump:

```sh
docker compose -f deploy/selfhost/compose.yml exec -T postgres \
  pg_dump -U openmigrate -d openmigrate > openmigrate-$(date +%F).sql
```

Keep the dump off the host. `exec` runs as PostgreSQL's own user in the
container, not root, and the database trusts its own local connections, so
`pg_dump` and `psql` answer as written here. The container keeps no
capability, so `-u 0` alone is root without root's powers (it cannot chown
or read another user's files): for a repair that needs them, use
`exec --privileged -u 0`, for that one command.

**Restoring into a fresh volume takes three steps, in this order** (the CI
drill executes exactly these — `test/e2e/selfhost-backup-restore.e2e.test.ts`):

```sh
# 1. Postgres ALONE. The app must not be running: it would migrate the empty
#    database out from under the restore and collide with it.
docker compose -f deploy/selfhost/compose.yml up -d postgres

# 2. Recreate the app_user role. Roles are cluster-global, so `pg_dump` leaves
#    them out by design — while every GRANT and every RLS policy in the dump
#    names this one. Without this, the restore dies on the first GRANT. (Same
#    definition the baseline migration uses.)
docker compose -f deploy/selfhost/compose.yml exec -T postgres \
  psql -U openmigrate -d openmigrate -v ON_ERROR_STOP=1 \
  -c "DO \$\$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='app_user')
       THEN CREATE ROLE app_user LOGIN PASSWORD 'app_password'; END IF; END \$\$;"

# 3. The dump itself. ON_ERROR_STOP so a half-applied restore fails loudly
#    instead of leaving you with a database that looks restored.
docker compose -f deploy/selfhost/compose.yml exec -T postgres \
  psql -U openmigrate -d openmigrate -v ON_ERROR_STOP=1 < openmigrate-YYYY-MM-DD.sql

# 4. Now start the app. Its startup migration run finds the schema current and
#    applies nothing, and it clears app_user's password, which step 2 set:
#    the appliance never signs in as app_user, it only switches to it.
docker compose -f deploy/selfhost/compose.yml up -d app
```

**On the PGlite variant there is no `pg_dump`** — no server to connect to.
The database is the `pglite` directory inside the app's state volume; back it
up by copying that directory **while the appliance is stopped** (a copy taken
mid-write is not a consistent snapshot):

```sh
COMPOSE="-f deploy/selfhost/compose.yml -f deploy/selfhost/compose.pglite.yml"
docker compose $COMPOSE stop app
# The state volume is `<project>_appdata` — `ownpace-selfhost_appdata`
# unless you renamed the project (`docker volume ls | grep appdata`).
# It mounts AT /data/state in the app, so the volume's own root already IS
# `state`: the directory inside it is `pglite`, not `state/pglite`.
docker run --rm -v ownpace-selfhost_appdata:/data -v "$PWD":/backup alpine \
  tar czf /backup/openmigrate-pglite-$(date +%F).tar.gz -C /data pglite
docker compose $COMPOSE start app
```

Restore the same way with the app stopped — replacing the directory rather
than untarring over it, so a leftover file from the dead copy cannot survive
into the restored one:

```sh
docker compose $COMPOSE stop app
docker run --rm -v ownpace-selfhost_appdata:/data -v "$PWD":/backup alpine \
  sh -c 'rm -rf /data/pglite && tar xzf /backup/openmigrate-pglite-YYYY-MM-DD.tar.gz -C /data'
docker compose $COMPOSE start app
```

**Did a migration start over since that backup?** (*Start over*, low on its
page.) Then the restored books say again that everything was copied, while its
copies are gone from the new account, and no pass puts them back. Press *Start
over* there once more. The count says that the copies were gone already, and the
next press puts the migration back at its beginning. Then it copies everything
again. If you changed its mapping file after it started over, put the old values
back before you start the appliance, which refuses a file that says something
else than its books. Change them once more when the migration is back at its
beginning.

Was it starting over at the moment of that backup? Then it goes on by itself as
soon as the appliance starts, also where you pressed *Stop* after the backup.
Press *Stop* there again if no more copies are to go.

0.2.0-alpha.62 and older have no such button. If that is the release you went back
to, upgrade again first. Until then, do not switch over to the new account, and
keep the old one. Where the new account speaks JMAP, such a release counts the
emails that lie in its bin as emails that are there, in the check before the
switch as well.

> **Recovery: ledger loss ≠ data loss.** The ledger records what was
> migrated; the migrated data lives on the **target**. If you lose the ledger,
> a reindex rebuilds it from the target and the next pass resumes correctly —
> you don't re-copy everything. Still, backing up the volume saves that rework.

## Upgrades

The appliance is safe to upgrade in place:

```sh
# 1. BACK UP the volume first (above).
# 2. Update the checkout: the compose files and the database's Dockerfile come
#    from it, not from the app's image. On `edge`, which follows main:
git pull --ff-only
#    On a release (SELFHOST_IMAGE=…:X.Y.Z), the same release's tag instead:
#    git fetch --tags && git checkout vX.Y.Z
# 3. Pin/pull the new image (edit SELFHOST_IMAGE in .env, or pull the tag).
docker compose -f deploy/selfhost/compose.yml pull app
# 4. Recreate — migrations auto-apply under the advisory lock on startup.
docker compose -f deploy/selfhost/compose.yml up -d
```

`.env` and `config/*.json` are yours and not in the repository, so step 2
leaves them alone. If you copied `deploy/selfhost/` rather than cloning, copy
the new one over it, `postgres/` included, and keep your `.env` and
`config/`.

**From a `compose.yml` without the config mount.** Every release before
2026-12-19 came with a compose file that mounted no `config/` folder: the app
read the copy of it inside its image, which in the published image holds only
the template, so a `mapping.json` you put on the host never reached it. If
`/status` showed no mapping, this is why. The current `compose.yml` mounts
`config/` read-only at `/data/config`, and needs an image whose start only
reads that folder: an image built before that change stops at start with
`The appliance cannot write its config directory`. Steps 2 and 3 together, as
for any upgrade, bring the two in line. Before `up -d`, make the folder and its
files readable as step 3 says.

The database's image follows the checkout, not the app's image: it is built
here, never pulled, `pull app` leaves it alone, and its name ends in a hash of
`deploy/selfhost/postgres/Dockerfile`. An upgrade whose checkout changed that
file (a newer PostgreSQL 18 image, say) therefore names an image the machine
does not have yet, and step 4's `up -d` builds it and restarts the database on
the same volume. There is nothing else to do for it. An upgrade that skips
step 2 keeps the database it had. Do not add `--build` to `up`, and build the
app by name if you build it from source (`… build app`): a bare `build`
rebuilds the database's image as well, and restarts the database for nothing.

**The checkout and the app's image go together.** The image is distroless
(from 0.2.0-alpha.5): Node at `/nodejs/bin/node`, off its PATH, and no shell.
`compose.yml`'s healthcheck for `app` runs that Node by its path, where older
ones ran `CMD-SHELL`, which needs `/bin/sh`. So a `compose.yml` from before
alpha.5 on a newer image, or this `compose.yml` on an older image, shows `app`
as *unhealthy* while `/healthz` answers. Steps 2 and 3 together are the cure:
pull the image and update the checkout in the same upgrade, and `up -d`
recreates `app` with the new healthcheck. Your `appdata` volume needs nothing:
the image runs as uid 10001. There is no shell to open in it: `docker compose
-f deploy/selfhost/compose.yml exec app /nodejs/bin/node -e '…'` runs a line of
JavaScript there, and the state is in the volume (*Backup*, above).

Upgrading from a release whose database ran the official image as root needs
nothing but step 2 either: that image made the data uid 70's on every start,
so the database finds it as it left it. Going back to an older checkout runs
the official image as root again, which starts on the same data.

### On PGlite: the move to PostgreSQL 19 (0.2.0-alpha.28)

PGlite 0.6 is PostgreSQL 19, and it cannot open the PostgreSQL 18 directory
every release up to 0.2.0-alpha.27 wrote. So at its first start, before it opens
the database, 0.2.0-alpha.28 carries the directory over by itself (workplan
0181). The appliance on the bundled PostgreSQL server is not affected.

1. It copies the `pglite` directory and reads the copy with the old engine; the
   original is not touched until step 3.
2. It writes a new PostgreSQL 19 database beside it and checks the two agree:
   every row of every table, and the roles, rights, policies, constraints,
   indexes and migrations beside them.
3. Only then does it swap: the 18 directory is renamed
   `pglite.postgresql-18-<date and time>`, in the same place, and the new one
   becomes `pglite`. Then the start goes on as after any upgrade.

It takes about a minute per million items, and the check about half as long
again (measured: 73 s and 1 GB of memory at most for a million items, the check
24 s). Meanwhile the app answers no requests, so its health check fails for that
long; `… logs app` says what it is doing. It needs free room beside the
directory of twice its size plus 256 MB, and refuses before it writes anything
without it.

**If it cannot,** the appliance does not start, and its log says what failed
and that nothing in the directory was changed. Start it again (each start begins
the carry-over anew), or go back to the release you came from, which opens the
directory as before.

**The way back after the swap:** stop the appliance, move the new `pglite`
directory aside, rename the kept one back to `pglite`, and start the release you
came from. In the helper container *Backup* uses, where the state volume is
`/data`, one command at a time: the first lists the kept directory's name, to
put in place of `YYYYMMDDTHHMMSSZ` in the last, which you can run again if a
name was mistyped. The listing's `*` is in quotes, so the container's shell
expands it, not yours.

```sh
docker compose $COMPOSE stop app
docker run --rm -v ownpace-selfhost_appdata:/data alpine \
  sh -c 'ls -d /data/pglite.postgresql-18-*'
docker run --rm -v ownpace-selfhost_appdata:/data alpine \
  mv /data/pglite /data/pglite.postgresql-19-aside
docker run --rm -v ownpace-selfhost_appdata:/data alpine \
  mv /data/pglite.postgresql-18-YYYYMMDDTHHMMSSZ /data/pglite
# Then set SELFHOST_IMAGE back to the release you came from, check out its
# tag, and start it:
docker compose $COMPOSE up -d app
```

What the ledger recorded after the carry-over is lost, and that
release's next pass may copy those items again, so going forward (a fix in a
newer release) is better unless the new database is unusable. The backup
(above) is the second way back: a backup of an 18 directory restores into
0.2.0-alpha.28, which carries it over at its next start; a backup of a 19
directory does not restore into an older release.

When a start refuses over the carry-over (a kept directory with no database
beside it, a checked database whose kept directory is gone, or a new database
made between the swap's two renames), its message names what it found and
gives the command to run, written for this helper container.

**Once the new release runs as it should,** remove the kept directory. Every
start names it in the log, with its size, until you do:

```sh
docker run --rm -v ownpace-selfhost_appdata:/data alpine \
  rm -r /data/pglite.postgresql-18-YYYYMMDDTHHMMSSZ
```

**One process at a time.** The appliance holds a lock on its PGlite database
(`pglite.lock`, beside it) from its start to its clean stop: PGlite itself lets
a second process open a directory another holds open, and both then damage it.
So [`forget-me`](./selfhost-ending-the-service.md) refuses while the appliance
runs on the database; stop it first.
Within one container, the process that took the lock keeps it for as long as it
runs, paused or not. A lock a stopped or crashed appliance left is taken over by
itself: at once when the process that took it has ended; when the machine has
started again since, once it stays untouched for 20 s; and one left in another
container, as a container started again after a hard stop finds it, once it has
been untouched for a minute and stays so for 20 s more. From another container
(`forget-me` through `docker compose run`, say) an appliance paused for longer
than that loses its lock. When nothing else runs on the database, you may also
delete `pglite.lock` yourself.

Rules of the road (§22.1):

- **Never run two app versions against one database.** Bring the old one down
  before the new one up (compose `up -d` recreates in place, which is fine).
- **No downgrades.** If you start an app image **older** than the DB schema, the
  startup runner **refuses to start** (the downgrade guard) rather than risk the
  data — roll forward, or restore the matching backup. Did a migration start over
  since that backup? Read what to do with it first (*Backup*, above).
- **Channels.** `edge` is the rolling build from `main` (good for trying it),
  and every build is also tagged `sha-<commit>`. Each release is tagged
  `X.Y.Z`; `latest` appears only with the first release that is not a
  pre-release. Pin production to an immutable
  `sha256` digest so upgrades are deliberate — verify-then-pin procedure in
  [`deploy/selfhost/README.md`](../deploy/selfhost/README.md).

## Stopping / removing

```sh
docker compose -f deploy/selfhost/compose.yml down          # stop, keep data
docker compose -f deploy/selfhost/compose.yml down -v       # DELETE the data
```

`down -v` deletes the appliance's database, on PostgreSQL and on PGlite alike,
and with it the record of everything it has copied.

**Before `down -v`, withdraw the access.** Deleting the data ends nothing at the
providers: a Google token in `.env` still works at Google, and an app password
still signs in. [Ending the service on the appliance](./selfhost-ending-the-service.md)
has the steps, for both storages: `forget-me`, which comes with the appliance,
withdraws what can be withdrawn and lists what only you can remove.

## Troubleshooting

- **App unhealthy / restarts:** `… logs app`. A bad `mapping.json` prints the
  offending path; a source/target auth failure shows up as a domain `lastError`
  in `/status`.
- **`/status` lists no mapping, or the log says `loaded 0 mapping(s) from
  /data/config`:** the app reads `deploy/selfhost/config/` when it starts. Put
  your file there, ending in `.json` (a file ending in `.example` is skipped),
  and restart the app. If the log says `The appliance cannot read its config
  directory`, or `EACCES` for your file, the app (uid 10001) may not read
  them: `chmod 755` the folder, `chmod 644` the file, and restart.
  On a host with SELinux enforcing, where Docker labels its containers, chmod
  is not enough: Docker also has to label the folder for the container, which
  `z` on the mount asks for. Put that mount in a file of your own,
  `deploy/selfhost/compose.selinux.yml`, so the checkout stays as `git pull`
  left it:

  ```yaml
  services:
    app:
      volumes:
        - ./config:/data/config:ro,z
  ```

  It replaces the mount `compose.yml` names at `/data/config`, as compose
  merges a service's volumes by their target. Start with both files:

  ```sh
  docker compose -f deploy/selfhost/compose.yml \
    -f deploy/selfhost/compose.selinux.yml up -d
  ```
- **The app exits with `The appliance cannot write its config directory`:**
  this `compose.yml` mounts `config/` read-only, and the image is older than
  that change (built before 2026-12-19): its launcher writes a probe file
  there. Bring the two together (*Upgrades*, steps 2 and 3) and `up -d`.
- **On PGlite, the app exits with `The appliance cannot write its database
  directory`, and `EACCES` for `/data/state/pglite`:** its state volume belongs
  to root, and the app runs as uid 10001. Docker makes the volume that way for
  an image that does not create `/data/state` itself. Give the volume to the
  app, which keeps what is in it, and `up -d` again:

  ```sh
  docker run --rm -v ownpace-selfhost_appdata:/data alpine \
    chown -R 10001:10001 /data
  ```

  Do not remove the volume for this: `down -v` deletes the database.
- **`app` unhealthy while `/healthz` answers `{"status":"ok"}`:** the checkout
  and the image are from either side of 0.2.0-alpha.5. `docker container
  inspect ownpace-selfhost-app --format '{{json .State.Health.Log}}'` says `exec:
  "/bin/sh": stat /bin/sh: no such file or directory` (an older `compose.yml`
  on the new, shell-less image) or `exec: "/nodejs/bin/node": stat
  /nodejs/bin/node: no such file or directory` (this `compose.yml` on an older
  image). Bring the two together (*Upgrades*, steps 2 and 3) and `up -d`.
- **`POSTGRES_PASSWORD` error on `up`:** it's unset in `.env`.
- **The database exits with `mkdir: can't create directory
  '/var/lib/postgresql/18/': Permission denied`** (or another *Permission
  denied* under `/var/lib/postgresql`): its data is a directory of the host,
  bound in place of the named volume, that uid 70 may not write. The database
  starts as uid 70, never as root: make that directory uid 70's as the warning
  under "What you need" says (`sudo chown -R 70:70` it, or under rootless
  Docker the `docker compose … run … chown` given there), and `up -d` again.
- **`up` stops with `compose build requires buildx 0.17.0 or later`:** the
  host's Docker buildx plugin is older than Compose needs to build the
  database's image. Upgrade it (`docker-buildx-plugin` from Docker's own
  packages), or run that one `up -d` with `DOCKER_BUILDKIT=0` in front, which
  builds with the engine's classic builder where the engine still has one:
  the Dockerfile needs nothing BuildKit adds.
- **`up` stops while it builds the database's image, at the step that takes
  busybox, busybox-binsh and ssl_client 1.37.0-r35 or later** (apk says it is
  `unable to select packages`, or the step says `busybox is … in the base, not
  older than 1.37.0-r35`; up to 0.2.0-alpha.34 also at the steps that took
  libxml2 2.13.9-r5 and libcrypto3 and libssl3 3.5.10-r0, saying `libxml2 is
  … in the base, not 2.13.9-r2` or `libcrypto3 is … in the base, not
  3.5.9-r0`): this release's database build takes those packages from
  Alpine's mirror, BusyBox's three at that version or later and the others
  at exactly theirs.
  If this machine cannot reach `dl-cdn.alpinelinux.org`, let it, and run
  `up -d` again. If it can, Alpine's
  mirror serves a newer build of one of them by now and no longer this one (it
  keeps only the newest), or the base already carries it: update Ownpace to
  its newest release (*Upgrades*, above), whose build takes the versions it
  names, or none. A machine that already has the image keeps running it.
- **`up` stops while it builds the database's image, saying `Alpine's
  brotli-libs 1.2.1-r0 and libcurl 8.23.0-r0 could not be installed`** (or
  naming four, `brotli-libs 1.2.1-r0, krb5-libs 1.22.3-r0, libcurl 8.23.0-r0
  and libxslt 1.1.43-r4`): that is an older release, 0.2.0-alpha.4 to
  0.2.0-alpha.7, or a checkout from before PostgreSQL 18.7. Its database's
  build takes those packages, at exactly those versions, from Alpine's
  mirror; a newer release's build, on 18.7's image, which carries their
  fixes, takes nothing from it. If this machine
  cannot reach `dl-cdn.alpinelinux.org` (a firewall, a proxy, no network), let
  it, and run `up -d` again. If it can, Alpine's mirror no longer serves those
  versions: it keeps only the newest build of a package, so that release's
  database image can no longer be built on a machine that does not have it
  yet (a new install, an update that moves its name, or after `docker image
  prune -a`). Update Ownpace to its newest release (*Upgrades*, above: back
  up, check out its tag, pull, `up -d`), whose build takes only the packages
  it names, at the versions it names. A machine that already has the image
  keeps running it, and nothing here removes it.
- **The database exits with `exec: gosu: not found`:** something starts the
  database as root (a `user:` on the `postgres` service, or `-u 0` on a `run`
  that starts the server rather than another command). Remove it: the image
  starts as uid 70 by itself.
- **Can't reach `/status` from another machine:** it binds to localhost by
  default — set `SELFHOST_BIND=0.0.0.0` (and firewall it).
- **IMAP authentication keeps failing against O365** (`AUTHENTICATE failed`):
  the tenant may simply have IMAP disabled — a common hardening step. Set the
  mapping's mail source to `type: "graph-mail"` (with `tenantId`) and provide
  `OAUTH2_CLIENT_ID` + `OAUTH2_CLIENT_SECRET` (or `OAUTH2_REFRESH_TOKEN`) in
  `.env` to migrate over Microsoft Graph instead. If those variables (plus
  `OAUTH2_TENANT_ID`) are present alongside an IMAP mapping, the appliance
  detects the refusal at run time and falls back to Graph for that run on its
  own, logging the switch.

See also: `deploy/selfhost/README.md` (file layout + channels) and
`docs/workplans/0010-selfhost-edition.md` (design + acceptance).
