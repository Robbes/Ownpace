# Running the self-host appliance on Windows — a runbook for the owner

**Status:** Phases 1 to 3 have been run on Windows 11, and CI runs Phases 1 and 2 and an upgrade in place from the previous release; the installer (Phase 4) has not started.
**Owns:** workplan [0015](./workplans/0015-native-windows-installer.md) T3.
**Read first:** [ADR-0027](./adr/0027-windows-packaging-shell.md) — and its
**second update**, which replaces the Windows Service with a scheduled task, [ADR-0019](./adr/0019-packaging-runtime-targets.md).

---

## Why this document exists

It takes the appliance onto a Windows machine phase by phase, ordered by what
was unknown, cheapest and most load-bearing first.

**What has actually been run, on real Windows 11 Home:**

| | |
|---|---|
| Phases 1 & 2 — payload runs, data directory outside the payload | ✅ 2026-08-06 |
| Phase 3 — Task Scheduler, boot survival, hard kill mid-sync, resume | ✅ 2026-08-09 — a 510-message migration, `itemsFailed: 0`, verified at the target |
| Runs with **no Node installed** | ✅ 2026-08-09 — Node uninstalled, rebooted, task started itself and copied ten new messages |
| Upgrade in place over a running install | ✅ 2026-08-13 — including a schema migration applied to a live database holding 1149 synced items |
| Phase 4 — the MSI | ❌ not started |

So the remaining unknown is the installer itself, plus whatever a clean VM says
about a machine that has never had a developer toolchain on it. Everything
above it has an evidence file behind it, not a prediction.

**Phases 1 and 2 run in CI, and an upgrade in place; the rest still need a
Windows machine.** The check
of each new zip is `smoke`, a job of `.github/workflows/windows-payload.yml`
that runs on a GitHub-hosted `windows-2025` runner (Windows Server 2025, x64)
after `build`, against the very upload `build` made, for win-x64. On a release
tag the zip is attached by a `release` job that needs `smoke`, so a zip that
failed it is never attached. What it runs is under each phase below (*In CI*);
after Phase 2 it upgrades the previous release's published payload to this
one in place (Phase 2's *In CI: the upgrade in place*, workplan 0181 T5).
Before a release, Release's preflight refuses the commit unless a dispatched
run on that commit had `smoke` green (`docs/release.md` §1).

**What a run on `windows-2025` stands in for.** It is Windows Server 2025,
build 26100, the build Windows 11 24H2 shares (the runner image reports OS
10.0.26100). A green `smoke` shows that this payload's `node.exe`, PGlite,
migrations and UI run on that Windows build, under an administrator account,
and that it opens, as an upgrade in place, a database the previous release's
payload wrote. It does not show a Windows 11 client edition, a standard user,
a zip downloaded in a browser and extracted in Explorer (Mark of the Web,
which is what brings SmartScreen up), or an upgrade over a real ledger, as on
2026-08-13 in the table above: the runner has no sources, so the database
holds the previous release's own rows for a mapping that never runs and the
items the job writes beside them. And it runs
the payload as `build` uploaded it, not the zip a tag attaches: `release`
makes that zip afterwards on Linux, checks it against `SHA256SUMS.txt` there,
and nothing extracts or starts the zip itself on Windows.

What it does not run, and stays with a person on a Windows machine: Phase 2's
refusal under `C:\Program Files\` (the runner's account is an administrator, so
the write succeeds and, as Phase 2 says, the test then says nothing); a clean
`Ctrl+C` (the job stops the appliance with `Kill()`, a hard stop); every script
in `scripts/windows/` (`run-appliance`, `install-task` and the rest are not
started by the job, so a change to them is still verified only by somebody
running it); Phases 3 and 4; SmartScreen; Windows 11 itself; and win-arm64,
which `build` stages on a dispatch and the job skips (GitHub does host Windows
on arm64, `windows-11-arm`, so it could be added).

---

## What to send back

Whatever happens, the useful artefact is the same. `scripts/windows/collect-evidence.cmd`
writes one file with the versions, the listening ports, the data directory
layout, the last 60 lines of the appliance log (read as UTF-8, so no mojibake),
a `GET /status` snapshot, and the ACL — never the contents — of `secrets.cmd`.
Run it after whichever phase you reach and send `windows-evidence.txt`. That is
enough to act on without a back-and-forth.

If a phase fails, **stop there and send it** — the later phases assume the
earlier ones worked, and diagnosing phase 3 on a broken phase 1 wastes your time
rather than mine.

---

## Phase 0 — prerequisites: none

**Nothing to install on the Windows machine.** Not Node, not pnpm, not Git: the
product's premise is that end users never touch bash, a Linux filesystem or
Docker, so testing it needs no *developer* toolchain either.

| Need | Why |
|---|---|
| PowerShell 5.1 or 7 | already on the machine |

That is the list.

**Use PowerShell, not `cmd`.** Every command here is PowerShell — `cmd.exe` has
no `Copy-Item`.

**Windows blocks unsigned scripts by default**, so **use the `.cmd` wrappers**:

```powershell
.\collect-evidence.cmd -PayloadPath "C:\Program Files\OpenMigrateTest"
.\run-appliance.cmd    -PayloadPath "C:\Program Files\OpenMigrateTest"
```

Calling the `.ps1` files directly fails under the stock `Restricted` policy with
*"running scripts is disabled on this system"*. The wrappers pass
`-ExecutionPolicy Bypass` for that one process only — they do **not** change the
machine's stored policy, and you should not either: telling an owner to run
`Set-ExecutionPolicy RemoteSigned` weakens their machine permanently in order to
read a diagnostic file.

**An MSI that shipped PowerShell scripts would hit the same wall on a customer's
machine**, which is an argument for the installer doing its work natively — and
a second, concrete reason for T4 code signing beyond SmartScreen.

**The payload ships its own Node runtime.**
`pnpm package:appliance --with-node win-x64` stages `node.exe` beside
`start.mjs`, and everything here runs it as `.\node.exe`. The alternative —
requiring Node and having the installer detect, prompt for or side-install it —
is a terminal-shaped problem wearing a dialog box, which is the thing 0015
exists to avoid.

What it costs, stated plainly: the payload goes from **28.8 MB to 117.3 MB**
(`node.exe` win-x64 is 88.5 MB). Node 26's `node.exe` is 100,097,864 bytes
(95.5 MiB) at 26.13.0 against 93,915,464 at 24.22.1, so the payload grows by
about 6 MB. It compresses well in an MSI, and it means a runtime we are now
responsible for patching — so the version is pinned to the self-host image's
Node: `scripts/package-appliance.mjs` reads the
`FROM node:<x.y.z>-slim` line of `apps/selfhost/Dockerfile` and refuses one
without an exact version. Dependabot's image PR moves both, so a bump is still
a visible edit somebody reviews, not a silent float. Node 26 keeps Windows x64
at Tier 1 (its `BUILDING.md`), and `smoke`, above, starts its `node.exe` on
Windows Server 2025.

The download is **checked against a SHA-256 committed in this repository**, and
a mismatch stops the build. We would be shipping somebody else's binary to
customers; an unverified download is a supply-chain hole with a progress bar.
A sum fetched from the same `nodejs.org` directory as `node.exe` would not do:
whatever could change the one could change the other. So
`scripts/package-appliance.mjs` holds the sum of each platform's `node.exe` for
the one version the Dockerfile names (`NODE_RUNTIME_SHA256`), and reads it
before it fetches anything. Beside
it, `scripts/node-release/` holds that release's own `SHASUMS256.txt` and its
signature `SHASUMS256.txt.sig`, and the Node.js release keyring, byte for byte
`gpg-only-active-keys/pubring.kbx` of
[nodejs/release-keys](https://github.com/nodejs/release-keys) at the commit the
script names. Before the download, `gpgv` must find a good signature on the list
with that keyring alone, and the list must give the committed sum; the host is
then asked for `node.exe` and nothing else. So staging a payload with
`--with-node`, and `pnpm test`, need `gpgv` on the machine (GnuPG; Debian and
Ubuntu install it with apt, and the hosted CI runner has it).
`a-runtime-only-its-own-host-vouched-for` checks the same on every pull
request, and the release's `verify` job holds the published zip's `node.exe`
to the sum the tagged commit pins.

A releaser's key that has expired since it signed does not break the check:
four of the eight keys in the pinned keyring carry an expiry date, and once it
passes `gpgv` reports their signatures as `EXPKEYSIG`, not `GOODSIG`. A list
signed before the expiry is taken; one signed after it, or by a revoked key, is
refused with a message that says which.

**Moving Node, and the sum with it.** Dependabot's image pull request for
`apps/selfhost/Dockerfile` moves the version and cannot move the sums, so that
guard fails it until somebody does, in the same pull request, from the
repository root:

```bash
v=v26.15.0   # the version the Dockerfile's FROM line now names
curl -fsSLo scripts/node-release/SHASUMS256.txt "https://nodejs.org/dist/$v/SHASUMS256.txt"
curl -fsSLo scripts/node-release/SHASUMS256.txt.sig "https://nodejs.org/dist/$v/SHASUMS256.txt.sig"
gpgv --status-fd 1 --keyring "$PWD/scripts/node-release/release-keys.kbx" \
  scripts/node-release/SHASUMS256.txt.sig scripts/node-release/SHASUMS256.txt
grep -E ' win-(x64|arm64)/node\.exe$' scripts/node-release/SHASUMS256.txt
```

`gpgv`'s status lines must hold `[GNUPG:] GOODSIG`. Its `Good signature` text is
not enough on its own: it prints that for a revoked key and an expired one too,
and the guard reads the status lines. Then replace the `NODE_RUNTIME_SHA256`
entry with `$v` and those two sums, and push. If `gpgv` says it has no public
key for the signer, a new releaser signed the release: take `pubring.kbx` from a
newer commit of nodejs/release-keys, and move the commit and the blob id in
`NODE_RELEASE_KEYS` with it (the guard compares the blob id).

Read the sums from a second place too, the release's announcement in
[nodejs/nodejs.org](https://github.com/nodejs/nodejs.org)
(`apps/site/pages/en/blog/release/<version>.md`, which carries the same list
clear-signed), and say in the pull request that they agree.

**Moving the keyring.** Upstream also retires keys, revokes them and moves
their expiry dates in that file. The weekly pin watch (`idp-pin-watch.yml`)
compares it at nodejs/release-keys' newest commit with the blob id recorded,
and its summary issue, *Pins Dependabot cannot see are behind*, names that
commit when the two differ. Then read what the commit changed, take its
`gpg-only-active-keys/pubring.kbx` into `scripts/node-release/release-keys.kbx`,
move `NODE_RELEASE_KEYS`' commit and blob id, and push: the guard checks the
committed list with the new keyring on that pull request.

**No Docker, no WSL, no Postgres, no Visual Studio, no build toolchain.** If any
phase turns out to need one, that is a finding worth reporting.

---

## Phase 1 — does the payload run on Windows at all?

**The one that matters.** Everything else is downstream of this answer.

### Get a payload: download it from Actions

The payload is **platform-independent to build**: `package-appliance.mjs` only
copies files, PGlite is WASM, the bundle is plain JavaScript, and `node.exe` is
just a download. Its own header says so, and CI has only ever built it on Linux.
So there is no reason to build it by hand at all.

1. GitHub → **Actions** → **Windows payload** → **Run workflow**.
2. Leave the platform as `win-x64` (pick `win-arm64` only for an ARM laptop).
3. When it finishes, download the artefact from the run's summary page and
   extract it on the laptop.

The download **expands straight to the payload** — `start.mjs`, `forget-me.mjs`,
`node.exe`, `ui`, `migrations`. Before you do anything with it, check you have
what you think you have:

```powershell
Select-String -Path .\start.mjs -Pattern 'const BUILD ='
```

That must match the build stamp in the run summary. **Run this again after every
copy**: a copy that silently moved nothing looks exactly like a copy that
worked, and this line is the only thing that tells them apart.

`SHA256SUMS.txt` inside the payload covers every file. Windows has no
`sha256sum`; from the payload directory:

```powershell
$bad = 0
Get-Content .\SHA256SUMS.txt | ForEach-Object {
  $hash, $path = $_ -split '  ', 2
  if ((Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash -ne $hash) { "MISMATCH: $path"; $bad++ }
}
if ($bad -eq 0) { 'SHA256SUMS.txt: all files verified' }
```

Then, **from a writable folder**:

```powershell
cd ownpace-appliance-win-x64
.\node.exe start.mjs
```

Under `C:\Program Files\` this REFUSES instead — see Phase 2. Use
`run-appliance.cmd` there.

Expected: a first line reading `[appliance] build <version> (<commit>)` — which
should match the commit in the run summary — then `[pglite] ready`, the
migration lines (below), and `[appliance] listening on http://127.0.0.1:8080`.
(`Run it with:  .\node.exe start.mjs   (nothing to install)` is the last line of
the *packager's* output when it stages the payload, not something `start.mjs`
prints.)

**This is the right test, not merely the convenient one.** An MSI hands a
Windows machine a directory built somewhere else, so building on a Linux runner
and running on the laptop exercises the *relocatable* property the way the
product actually uses it — and running `.\node.exe` exercises the *shipped*
configuration rather than a developer's environment. Building on Windows and
running in place tests neither.

**The build is not signed.** SmartScreen will warn the first time, and you will
have to choose *More info → Run anyway*. Signing is workplan 0025 T6 / 0015 T4
and needs a certificate; that decision has not been taken. Fine for Phases 1–3,
not what you would hand a customer.

<details>
<summary>Building it by hand instead (on the machine)</summary>

Still works, and is what the workflow runs:

```bash
pnpm package:appliance --with-node win-x64
tar -czf appliance.tgz -C dist appliance
```

Then copy `appliance.tgz` to the laptop over NetBird (`scp`, or any file share)
and expand it. The only reason to do this is if you are changing the packaging
script itself and want the loop to be seconds rather than a CI round trip.

</details>

### If you also want to know whether the build works on Windows

Optional, and nothing on the path to an MSI depends on it — a failure here would
not block one. It needs Git and pnpm, which is exactly why it is not the main
path:

```powershell
git clone https://github.com/Robbes/Ownpace.git
cd Ownpace
pnpm install --frozen-lockfile
pnpm package:appliance --with-node win-x64
cd dist\appliance
.\node.exe start.mjs
```

### What to expect either way

It migrates itself on first start — `[migrate] applying <file>` for each
migration the payload ships, then `[migrate] applied <n> migration(s); now at
<last file>` — and prints `[appliance] listening on http://127.0.0.1:8080`. Open
<http://127.0.0.1:8080/ui> and you should get the operating UI. Press `Ctrl+C` to
stop; run it again and it should come back **without** re-migrating
(`[migrate] schema up to date at <last file>`, no `applying` line) — that second
start is the one that proves the database was written and closed properly, so do
not skip it.

### In CI (since 2026-11-02)

`windows-payload.yml`'s `smoke` job runs this phase on `windows-2025`, against
the artefact `build` uploaded, downloaded by name into a folder of its own with
nothing checked out beside it. Its step summary has a row for each check, and
each check fails the job:

- **As downloaded:** `start.mjs`, `appliance.mjs`, `node.exe`, `forget-me.mjs`,
  `package.json` and `SHA256SUMS.txt` at the top (a double-zipped artefact
  would fail here), no `data\` yet; the `const BUILD =` stamp naming the run's
  commit (its first twelve characters, as `start.mjs` prints it) and the root
  `package.json`'s version; `.\node.exe --version`, called by its path because
  the runner has a Node of its own on `PATH`, equal to the version the build
  read from `apps/selfhost/Dockerfile`; and `SHA256SUMS.txt` holding for every
  file it lists with `Get-FileHash`, with no file outside it.
- **First start**, `.\node.exe start.mjs` from the payload directory with a
  `PORT` the job sets: the first line is `[appliance] build <version>
  (<commit>)`; one `[migrate] applying` line per `.sql` file in `migrations\`
  and `[migrate] applied <n> migration(s); now at <last file>`;
  `data\pglite\PG_VERSION` and `data\config` made inside the payload;
  `[appliance] listening on http://127.0.0.1:<port>`; `GET /ui` (the 302 to
  `/ui/` followed) answering with the UI's HTML, the `/ui/assets/*.js` bundle it
  names answering, `GET /status` answering `"status":"ok"`, and `GET /version`
  naming the same version and commit.
- **Second start**, after the job stopped the first: the same first line,
  `[migrate] schema up to date at <last file>`, no `applying` line, listening
  again on another port, the same four answers.
- **Ending the service**, `.\node.exe forget-me.mjs` once the job has stopped the
  second start: it opens `data\pglite`, past the lock the stopped process left,
  says `The database holds no organisation` (no mapping was ever given), lists
  what only the owner can remove, and ends `WITHOUT THE DATA`, exit 2, with the
  database still there. No Google token is set, so Google is not asked. What it
  does over a database that holds an organisation is run on Linux, on this same
  payload (`scripts/package-appliance.unit.test.ts`).

**The stop is a hard one.** The job stops the process it started, by its own
handle, with `Kill()`, which is `TerminateProcess`: `start.mjs`'s
`SIGINT`/`SIGTERM` handler does not run. So the second start proves the database
survives a hard stop (as `Stop-Process -Force` showed in Phase 3), not that
`Ctrl+C` closed it cleanly. Each wait is bounded (180 s for a first
start, 120 s for the second, 15 s for each request; a first start took 5 s on
Linux), the step that starts it is bounded at 16 minutes and the job at 40,
and when a check fails or a step runs out of time, the job keeps every start's
output as an `appliance-logs-…` artefact.

### Where I expect this to break, and what each break means

These are predictions from reading the code, not observed failures. Listed
because a named suspicion is faster to check than a blank error.

1. **PGlite's WASM assets.** The payload deliberately ships
   `node_modules\@electric-sql\pglite` unbundled, because PGlite locates
   `pglite.wasm` and `pglite.data` (~26 MB) with `new URL(..., import.meta.url)`.
   If those lookups fail on Windows the error will name a missing file, and it
   will happen at startup, before anything is listening. **This is the single
   most likely Windows-specific failure** and the one that would most change the
   plan — if PGlite can't boot from a relocated directory on Windows, the whole
   no-Postgres premise (ADR-0023 → 0016) needs revisiting for this platform.

2. **Path separators.** `start.mjs` builds every path with `node:path.join`, which
   is correct on Windows, but the migration runner walks up from its own
   `import.meta.url` to find `migrations/`. A `file:///C:/...` URL round-trip is a
   classic place for this to go wrong. Symptom: it can't find the migration SQL,
   or it finds nothing and reports zero migrations rather than failing.

3. **Windows Defender / SmartScreen** may quarantine an unsigned `.exe`, though at
   this phase there is no `.exe` — only `node.exe` running a script. If Defender
   interferes here, say so; it changes T4's urgency.

4. **Long paths.** `node_modules\@electric-sql\pglite\dist\...` under a deep clone
   path can exceed 260 characters if long-path support is off. Symptom: `ENAMETOOLONG`
   or a confusing `ENOENT` during `pnpm install`.

---

## What needs to be running, and where

Short version: **Phases 1 and 2 need nothing but the laptop.** Phase 3's most
valuable test needs a real source and target, and that is what the machine is for.

| Phase | Needs a source/target server? |
|---|---|
| 1 — does the payload run | **No.** `.\node.exe start.mjs` boots PGlite, migrates itself and serves `/ui` with no mapping configured. That is the whole test. |
| 2 — data directory | **No.** Same, from a different directory. |
| 3 — Task Scheduler | Registration, boot survival and a clean stop: **no**. The *mid-sync shutdown* test: **yes** — you cannot interrupt a sync that is not running. |
| 4 — installer | Not for the build. Yes for an end-to-end smoke after installing. |

So do not stand anything up before Phase 1. If the payload does not boot, a
Stalwart you provisioned first was wasted effort.

### For the Phase 3 shutdown test, over NetBird

Keep Stalwart (and Nextcloud, if you want the DAV domains) **on the machine**,
started with `deploy/selfhost/setup-stalwart.sh` (idempotent), and run the
appliance on the laptop, pointing its mapping at the machine's NetBird address.

**Publish it on that address, because the default is loopback.**
`setup-stalwart.sh` publishes both ports on `STALWART_BIND`,
which is `127.0.0.1` unless set: its accounts and passwords are in this
repository.
Run it on the machine with the NetBird address, and the script asks that same
address when it provisions:

```bash
STALWART_BIND=<machine-netbird-ip> ./deploy/selfhost/setup-stalwart.sh
```

- JMAP: `http://<machine-netbird-ip>:18080/.well-known/jmap`
- IMAPS: `<machine-netbird-ip>:1993` (TLS, self-signed)
- Accounts: `source@dev.local` / `source_password`, `target@dev.local` / `target_password`

**Direction of traffic matters here and it is the reassuring part.** The
appliance is a *client* of Stalwart — it makes outbound connections. Nothing has
to reach the laptop, so there is no inbound firewall rule and no port to publish
on Windows. The appliance's own `HOST` stays `127.0.0.1`: you browse its UI from
the same machine it runs on, and it should stay off the network (it holds live
mail credentials).

Two things not to confuse:

- `SELFHOST_BIND` in `deploy/selfhost/compose.yml` binds the *appliance's* port
  to loopback in the Docker deployment. Irrelevant here — the Windows appliance
  is not in Docker, and its equivalent is the `HOST` variable.
- The self-signed certificate is expected, and the mapping must SAY so: put
  `"tlsVerify": false` on the source (and on an `imap-dav` target, if you use
  one). Certificate verification defaults ON, so a TLS rejection against the
  dev Stalwart means the mapping is missing `"tlsVerify": false`; the error
  names the field. A TLS rejection against a REAL mail server is a finding —
  do not work around it.

### What "mid-sync shutdown" actually means

Seed the source, start a mapping, and while it is copying, stop the task
(`Stop-ScheduledTask -TaskName OpenMigrateAppliance`, as in Phase 3). Then
start it again. The appliance must come back, the ledger must be intact, and a
re-run must not duplicate what was already copied — that is hard rule 1, and it
is the property `selfhost-restart-resume.e2e.test.ts` proves on Linux and
nothing has ever proved on Windows.

**This is the test I care most about**, because it is where the Windows-specific
risk was thought to live. Windows services receive no POSIX signals, so a
clean PGlite close looked like it needed a wrapper — until the crash test in
Phase 3 showed an abrupt kill is survived anyway.

---

## Phase 2 — the data directory problem, which is real and already known

**Do not skip this. It is a design defect I can see from here, and Phase 1 will
not surface it because it runs from a writable directory.**

`start.mjs` defaults its writable state to *inside the payload*:

```js
pgliteDataDir: process.env.SELFHOST_PGLITE_DIR ?? join(here, 'data', 'pglite'),
configDir:     process.env.CONFIG_DIR          ?? join(here, 'data', 'config'),
```

That is fine when you run it out of `dist\appliance`. It is **wrong once an
installer puts the payload in `C:\Program Files\`**, which is not writable by a
normal user or by a service account. The database would fail to create on first
start, as a permissions error, on an end user's machine — exactly the class of
failure this project's hard rule 9 is about.

So the installer must set both explicitly, to somewhere a service can write:

```
SELFHOST_PGLITE_DIR = C:\ProgramData\OpenMigrate\pglite
CONFIG_DIR          = C:\ProgramData\OpenMigrate\config
```

**To prove the problem exists** — this needs TWO shells, and that is the point:
an installer runs elevated, the service does not.

First, **an ADMINISTRATOR PowerShell**, only to place the files where an
installer would:

```powershell
Stop-ScheduledTask -TaskName 'OpenMigrateAppliance' -ErrorAction SilentlyContinue
Get-Process node -ErrorAction SilentlyContinue |
  Where-Object { $_.Path -eq 'C:\Program Files\OpenMigrateTest\node.exe' } |
  ForEach-Object { $_.Kill(); $_.WaitForExit(15000) | Out-Null }
robocopy "<payload>" "C:\Program Files\OpenMigrateTest" /MIR /XD data /XF service-launch.cmd /NFL /NDL /NJH /NP
Select-String -Path "C:\Program Files\OpenMigrateTest\start.mjs" -Pattern 'const BUILD ='
```

**Then re-run the installer. This is part of the upgrade, not a recovery step:**

```powershell
cd "C:\Program Files\OpenMigrateTest\scripts"
.\install-task.cmd -PayloadPath "C:\Program Files\OpenMigrateTest"
```

**`/XF service-launch.cmd` and the re-run are both load-bearing.**
`install-task.ps1` *generates* `service-launch.cmd` into the payload directory
at install time — it carries
`SELFHOST_PGLITE_DIR`, `CONFIG_DIR`, `HOST`, `PORT`, the call to `secrets.cmd`
and the log redirect, because **a Task Scheduler action carries no environment
of its own**. So it is a file that exists in every INSTALL and in no PAYLOAD,
and `/MIR` deletes precisely those. The task's `Execute` target *is* that file:

```
Execute : C:\Program Files\OpenMigrateTest\service-launch.cmd
```

An upgrade run without `/XF` deletes it and leaves the task pointing at nothing:
`Test-Path` on it returns `False` and the appliance cannot start. Robocopy
announces the deletion in one line among its summary:

```
*EXTRA File                715        C:\Program Files\OpenMigrateTest\service-launch.cmd
```

**Read the `*EXTRA` list on the `/L` dry run before the real one.** With `/MIR`
it is not a curiosity, it is the delete list — and the extras beside it are
usually stale hashed bundles (`ui\assets\index-*.js` and `.css`) that *should*
go, which is what makes the launcher easy to skim past.

`/XF` keeps the file; re-running `install-task.cmd` regenerates it against the
new payload and re-registers the task. Both, not either — the launcher hard-codes
absolute paths into the payload directory, so one preserved across an upgrade is
only correct while those paths are.

**The two steps before `robocopy` are not optional on an upgrade.** A running
appliance holds `node.exe` open, and robocopy answers that with

```
ERROR 32 (0x00000020) Copying File ...\node.exe
Het proces heeft geen toegang tot het bestand omdat het door een ander proces
wordt gebruikt.
Waiting 30 seconds... Retrying...
```

`Stop-ScheduledTask` on its own is **not enough** — it asks the task to stop and
returns before the process is gone. `Stop-Process -Force` is closer but still
returns before Windows has released the file handle, so robocopy can still
stall for 30 seconds. `WaitForExit` is the part that actually waits.

**The `Where-Object` path filter matters too.** A bare `Get-Process node` returns
every node process on the machine, including ones this upgrade has no business
touching. Filtering on the payload's own `node.exe` kills what the upgrade is
actually replacing and leaves the rest of the machine alone.

Robocopy exit codes **0–7 are success**; 8 or above is a real failure. The
`Select-String` must print a stamp matching the build you meant to install,
after every copy.

**Why `robocopy /MIR` and not `Copy-Item -Recurse`.** Two reasons, and the
first is the one that bites quietly:

- `Copy-Item` only ever ADDS. A file that a later build stopped shipping stays
  in the install directory forever, so an upgraded payload runs beside the
  leftovers of the one before it. `/MIR` mirrors: gone from the source means
  gone from the destination.
- `Copy-Item -Path <dir>\* -Destination <dir> -Recurse` is unreliable when the
  destination subdirectories already EXIST — it can copy into them rather than
  merging, leaving `ui\ui` or `node_modules\node_modules`. If you have used it,
  check before trusting the result:

  ```powershell
  Get-ChildItem "C:\Program Files\OpenMigrateTest" -Directory -Recurse -Depth 1 |
    Where-Object { $_.Name -eq $_.Parent.Name } | Select-Object FullName
  ```

**Note the `/XD data`.** If you have already run the payload in place it has a
`data\` directory beside `start.mjs` holding a real PGlite database, and a plain
recursive copy takes it with you, into Program Files. With `/MIR` the exclusion
matters twice over: without it, mirroring would also DELETE that database when
the source has no `data\`. A real installer copies a freshly built payload and
never sees either problem, but it is worth knowing that the two directories are
only separate *by convention* until the environment variables are set.

Then close it and open a **NORMAL PowerShell**, because running as an
unprivileged account is the whole test:

```powershell
cd "C:\Program Files\OpenMigrateTest"
.\node.exe start.mjs
```

Expected: it **refuses to start**, naming the directory and the variable to set:

```
The appliance cannot write its database directory:
  C:\Program Files\OpenMigrateTest\data\pglite

Reason: EPERM: operation not permitted, mkdir '...'

This usually means the payload was installed somewhere read-only and
SELFHOST_PGLITE_DIR was not set. Point it at a writable location the service
account owns — on Windows C:\ProgramData\OpenMigrate\ — and keep it OUT of
the install directory so an upgrade or uninstall cannot take the migration
ledger with it.
```

If it instead **succeeds**, that is worth knowing too — it would mean your
account has non-default write access to Program Files, and the test says nothing.

**Then prove the fix works:**

```powershell
..\..\scripts\windows\run-appliance.cmd -PayloadPath "C:\Program Files\OpenMigrateTest"
```

That script sets both variables to `C:\ProgramData\OpenMigrate\...`, creates the
directories, and starts the appliance. If Phase 1 passed and this passes, the
installer's requirements are settled and I can write that part with confidence.

### In CI (since 2026-11-02)

The same `smoke` job runs the half of this phase an administrator can run, and
leaves the Program Files half here:

- **A directory it cannot make:** `SELFHOST_PGLITE_DIR` beneath a regular file.
  It must exit non-zero within 60 s without listening, its error reading `The
  appliance cannot write its database directory:` with the directory on the next
  line and `SELFHOST_PGLITE_DIR was not set`: the message above, reached for a
  reason any account has (a file where a directory would have to be), not for a
  permission.
- **The data directory outside the payload:** `SELFHOST_PGLITE_DIR` and
  `CONFIG_DIR` set to two directories under the runner's temporary directory
  that do not exist yet. `start.mjs` must make them, print `[selfhost]
  persistence: pglite (<that directory>)` and `[selfhost] loaded 0 mapping(s)
  from <that directory>`, migrate a database of its own there (every migration
  again, so not the payload's), and serve `/ui`, `/status` and `/version`.

It sets the two variables itself, the way `run-appliance.ps1` does; it does not
run `run-appliance.cmd`, and it cannot show the refusal under `C:\Program
Files\`: the runner's account is an administrator, so that write succeeds, and
as said above, a pass there says nothing.

### In CI: the upgrade in place (workplan 0181 T5)

After the two phases above, the same `smoke` job upgrades the previous
release's payload to this one, on one data root, in two steps of its own. The
owner decided on 2026-12-01 that this is the Windows gate (0181 D6 (a)). The
by-hand run on a Windows appliance with real data (D6 (b)) is not owed: *"no
one runs it yet"* (the owner, 2026-12-02).

- **The release it starts from:** the newest that the releases API lists to
  the job's read-only token, on any page of the list. It must be published, not above this build's
  version (the root `package.json`'s), and not this build itself, so on a
  release tag, and on the tagged commit, it is the one before. A release with
  no `ownpace-appliance-win-x64-<tag>.zip` attached is passed over, and the
  summary names it.
- **Checked before anything from the zip runs, in this order:**
  - The token is taken out of the step's environment, so nothing the step
    starts inherits it.
  - The zip's SHA-256 is held to the digest GitHub lists for the release's
    asset, before the zip is unpacked. That digest is GitHub's hash of what
    the release carries now, so it shows this is the zip the release carries,
    not where that zip came from.
  - The payload is held to its own `SHA256SUMS.txt` with `Get-FileHash`, as in
    Phase 1.
  - Its build stamp is held to the release's version and its tag's commit.
  - Only then does its `node.exe --version` run.
- **Rows its own engine wrote:** the release starts on `upgrade-data` under the
  runner's temporary directory, laid out as `install-task.ps1` lays out
  `C:\ProgramData\OpenMigrate` (`pglite`, `config`). `config` holds one mapping
  file whose mapping is never started: a paused mapping copies nothing, so it
  needs no source. The start applies the release's own migrations and makes its
  own rows for the mapping. With the release stopped, a short script run by its
  own `node.exe` from its own directory, so with its own PGlite, writes 1,000
  items in five data types and six states beside those rows, and reads them
  back. The release is started on them once more, and stopped as the job stops
  it, by its own handle (`TerminateProcess`, as a scheduled task is stopped).
- **This build, on the same data root:** its first line, its migrations on top
  (`schema up to date` when the two carry the same ones), `/status` listing the
  mapping and `/version` naming this build. On `/status`, this build's own
  ledger code reports per data type what the previous release's reported.
  Then this build's own `node.exe` and PGlite read the same items, per data
  type and state, and every migration the release had. They are also compared
  by a digest of every item: its id and every column it is written with,
  among them a `bigint` and a `jsonb`. Each engine that reads the database is
  held to the major version in the `PG_VERSION` of the directory it read.
- **Which path ran,** in the step summary, read from `pglite\PG_VERSION` before
  and after this build's start. The same version is the plain upgrade, and then
  nothing named `pglite.postgresql-*` may be beside the database. A newer one
  is the carry-over to PostgreSQL 19 that 0.2.0-alpha.28 makes at its first
  start (0181 §3). Then exactly one `pglite.postgresql-<old>-<date and time>`
  must be beside it, holding the old version, and this build's output must name
  it. Then the way back, as the move's own section of this runbook says: the
  new `pglite` renamed `pglite.postgresql-<new>-aside`, the kept directory
  renamed `pglite`, the previous release started on it, and its engine reading
  the same items and only its own migrations.

It does not show an upgrade over a real ledger, the `robocopy` over an
installed payload and the scheduled task's re-registration above (those stay
by hand), or a clean stop. Once 0.2.0-alpha.28 is published, the release
before is on PostgreSQL 19 too, so the carry-over and the way back are no
longer tried here. A second leg from the last release on PostgreSQL 18 is a
follow-up, with the Linux upgrade gate's own (0181 §7.1), for as long as the
carry-over ships (D4). Its two steps are bounded at 4 and 13 minutes, the job
at 40 and `build` at 6. With `release`, that stays inside the hour Release
waits for the run. A run of the whole job takes about a minute.

---

## Phase 3 — start it on boot, with Task Scheduler

Only once Phases 1 and 2 pass.

**A scheduled task, not a Windows Service.** The
reasoning is in [ADR-0027](./adr/0027-windows-packaging-shell.md)'s second
update; the short version is that Node cannot be a Service on its own, every
wrapper that fixes that is a dormant third-party binary we would vendor and
sign, and the one thing such a wrapper buys — a clean stop — **turned out not to
be load-bearing**: the crash test below already passed.

### The crash test, which is why the rest of this is simple

Worth doing first, and worth doing again on any machine you care about:

```powershell
# Start it, then in a SECOND window kill it as hard as Windows can:
Stop-Process -Name node -Force
# Then start it again.
```

It should come back with `schema up to date` and serve the UI. **It did on
2026-08-07.** PGlite is Postgres, and surviving abrupt termination is what
Postgres does for a living — WAL recovery is its normal operating mode. That is
what makes a wrapper unnecessary rather than merely inconvenient.

### Install

The scripts ship **inside the payload**, under `scripts\`. As in Phases 1 and 2,
you need no checkout, git, or anything else on the Windows machine.

From an **elevated** prompt (both scripts declare `#Requires -RunAsAdministrator`):

```powershell
cd "C:\Program Files\OpenMigrateTest\scripts"
.\install-task.cmd -PayloadPath "C:\Program Files\OpenMigrateTest"
```

Each `.cmd` is a wrapper that runs its `.ps1` sibling with
`-ExecutionPolicy Bypass`, because stock Windows policy is `Restricted` and
refuses a `.ps1` outright. They must stay in the same directory; the payload
ships them that way and a test asserts it.

It creates `C:\ProgramData\OpenMigrate\{pglite,config,logs}`, grants the run-as
account Modify on them, writes a readable `service-launch.cmd` into the payload
(Task Scheduler actions carry no environment, and a generated launcher beats a
quoting puzzle inside a task definition), registers an **At-Startup** task, and
starts it.

Runs as `NT AUTHORITY\LocalService` — the least-privileged account that can do
this job. The appliance only makes *outbound* connections and authenticates to
mail servers with its own configured credentials, so it needs no machine
identity on the network. `SYSTEM` would also work and is over-privileged for
something that talks to the internet all day.

### Give it something to do

A freshly installed task logs `loaded 0 mapping(s)` and syncs nothing, because
`CONFIG_DIR` points at `C:\ProgramData\OpenMigrate\config` and that starts
empty. Put a mapping there — `deploy/selfhost/config/mapping.json.example` is
the template; any name ending `.json` is picked up, `.example` is not. Pointing
it at the dev Stalwart? Its certificate is self-signed, so the source needs
`"tlsVerify": false` (see the note in the example) — without it the pass
refuses the certificate, naming the field.

**Credentials do not go in the mapping, and they do not go in the launcher.**
A mapping names its secrets by environment variable (`passwordFromEnv`,
`tokenFromEnv`). `service-launch.cmd` would be the obvious place to set those —
and it is the wrong one, because it lives in `C:\Program Files`, which every
local user can read. `install-task.ps1` therefore creates
`C:\ProgramData\OpenMigrate\config\secrets.cmd`, ACL'd to Administrators,
SYSTEM and the run-as account only, and the launcher `call`s it. Put them
there:

```bat
set SOURCE_IMAP_PASSWORD=...
set TARGET_JMAP_PASSWORD=...
```

Then restart the task and confirm the log says `loaded 1 mapping(s)`.

The appliance stores no credential of its own: what `secrets.cmd` holds is the
only copy, and there is no credentials key to keep or rotate. If a later
release stores one, its key goes in the data root's `keys\credentials.key`,
ACL'd as `secrets.cmd` is (`icacls /inheritance:r`, the run-as account and
Administrators), with the previous key during a rotation beside it as
`credentials.previous.key`; `SECRET_ENCRYPTION_KEY` and
`SECRET_ENCRYPTION_KEY_PREVIOUS`, when set, win over both (ADR-0037, amendment
of 2026-12-08).

**If you installed before 2026-08-09, that file is read-only even to you**:
`install-task.ps1` then granted Administrators `R`, so editing it fails with an
access-denied error even from an elevated shell. It grants `M` now, but an
existing file keeps the ACL it was given. Repair it once, elevated:

```powershell
icacls 'C:\ProgramData\OpenMigrate\config\secrets.cmd' /grant '*S-1-5-32-544:(M)'
```

If that is itself refused, you are not the file's owner — `takeown /f` the file
first.

### What to check

```powershell
Get-ScheduledTask -TaskName OpenMigrateAppliance | Get-ScheduledTaskInfo
Get-Content C:\ProgramData\OpenMigrate\logs\appliance.log -Tail 20
```

Two things about that output surprise people:

- **`Get-ScheduledTask` needs an ELEVATED shell.** From a normal one it reports
  *"No MSFT_ScheduledTask objects found"* — the task exists, you just cannot see
  it. `Invoke-WebRequest http://127.0.0.1:8080/ui` is the check that works
  unprivileged, and is the better one anyway: a task in the Running state and an
  appliance that actually serves are not the same claim.
- **`LastTaskResult : 267009`** is `0x41301`, `SCHED_S_TASK_RUNNING`. It means
  *currently running*, not *failed with an error code*.

And when stopping and starting it, **pause before reading the log** — PGlite
takes a few seconds to come up, so a `Get-Content` pasted immediately after
`Start-ScheduledTask` shows the PREVIOUS run and looks like nothing happened:

```powershell
Stop-ScheduledTask -TaskName OpenMigrateAppliance
Start-Sleep 3
Start-ScheduledTask -TaskName OpenMigrateAppliance
Start-Sleep 15
Get-Content C:\ProgramData\OpenMigrate\logs\appliance.log -Tail 12
```

The log's first line names the build (`[appliance] build <version> (<commit>)`),
which is how you tell an installed copy from a test copy without guessing.

Then the things only a real machine can answer:

1. **Does it survive a reboot?** Restart, wait, and load
   <http://127.0.0.1:8080/ui/confirm> without logging in to anything first.
2. **Does it stop and start cleanly?** `Stop-ScheduledTask` then
   `Start-ScheduledTask`, and check the log picks up rather than re-migrating.
3. **The mid-sync test.** Start Stalwart on the machine, point a mapping at it over
   NetBird, and stop the task while a sync is copying. Start it again. The ledger
   must be intact and a re-run must not duplicate — hard rule 1. The crash test
   makes this very likely to pass, but *likely* is not *tested*, and this is the
   one that involves real data.

### Two things worth knowing before they surprise you

- **There is no Services panel entry.** That is the trade, stated in the ADR. An
  administrator looking for one will not find it; the task lives in Task
  Scheduler, under `OpenMigrateAppliance`.
- **Task Scheduler's default `ExecutionTimeLimit` is three days**, after which it
  would stop a perfectly healthy appliance. `install-task.ps1` sets it to zero
  explicitly. If you ever create the task by hand, that is the setting that will
  bite you three days later.

### Uninstall

```powershell
.\uninstall-task.cmd -PayloadPath "C:\Program Files\OpenMigrateTest"
```

Stops and removes the task and its generated launcher, and **leaves
`C:\ProgramData\OpenMigrate` alone** — that is the migration ledger, the record
of what has already been copied, and deleting it is how a re-run duplicates a
customer's mailbox (hard rule 2). `-IncludeData` exists for someone who means
it, and prompts: PowerShell asks *Are you sure you want to perform this
action?* before anything is deleted, and Enter is its *Yes*, so read the
question. It deletes only the folder `-DataRoot` names, by its literal path,
and only when that folder holds the appliance's own `pglite` and `config`
folders, which `install-task.ps1` makes; an empty `-DataRoot`, or a folder
without them, is refused before the task is touched, so nothing has changed and
the command can be run again with the right one.

`-IncludeData` deletes `config\secrets.cmd` with the rest: the only copy on the
machine of the Google refresh tokens in it, each of which still works at Google
afterwards. Withdraw them first, with `forget-me.mjs`, which lies beside
`start.mjs` from 0.2.0-alpha.43 on:
[Ending the service on the appliance](./selfhost-ending-the-service.md#on-the-windows-appliance)
says how.

## Phase 4 — the installer

Only once Phase 3 is stable. ADR-0027 says WiX or Inno Setup, *"whichever proves
less painful at 0015 T3"*. That judgement is yours to make on the machine; I have
no basis for it and will not pretend otherwise.

What it must do, all of which Phases 1–3 will have established:

- Copy the payload verbatim to `C:\Program Files\OpenMigrate\`.
- Create `C:\ProgramData\OpenMigrate\{pglite,config}` and grant the service
  account write access.
- Run `install-task.ps1`, or do what it does: create the data directories,
  grant the run-as account Modify, write the launcher, register the At-Startup
  task with `ExecutionTimeLimit` zero.
- Create a Start-menu shortcut to the operating UI, on **8080**:
  `install-task.ps1` defaults `-Port 8080`, `apps/selfhost/src/index.ts` and the
  payload's `start.mjs` default to 8080, and the Start-menu shortcut and the
  task's description both follow that (they interpolate `$Port`, so passing
  `-Port` gives a shortcut that matches). The **8081** in
  `deploy/selfhost/compose.yml` is the DOCKER deployment's convention and stays
  as it is — the two do not collide, because nobody runs both on one machine.
  ADR-0027's `localhost:8081` example was written against the compose
  convention, not the installer's.
- Uninstall: run `uninstall-task.ps1`, delete Program Files content, and
  **leave `C:\ProgramData\OpenMigrate` alone** — that is the customer's
  migration ledger, and hard rule 2 says we do not delete data the owner did not
  ask us to delete. Offer it as an explicit checkbox, defaulted off.

The payload ships its own Node runtime, so the MSI installs a directory that
runs on a machine with nothing on it (Phase 0 says what it costs and how it is
verified). Nothing in the installer needs to detect, prompt for or bundle Node.

---

## A note on what I have and have not done

I wrote every command here by reading the code, before any of it had been run;
the table at the top says what has been run since, and on what date. The
`.ps1` files were written the same way, with no Windows in my environment. They
are short and readable on purpose, so you can see what they do before running
them. CI's Windows runner for Phases 1 and 2 and the upgrade in place
(*In CI*, under each) starts `.\node.exe start.mjs`, once `.\node.exe
forget-me.mjs`, and for the upgrade a short script with each payload's own
`node.exe`, and none of the `.ps1` files. What the table does not list is still
a prediction.

## Upgrading to 0.2.0-alpha.28: the database moves to PostgreSQL 19

0.2.0-alpha.28's PGlite is PostgreSQL 19; every earlier release wrote a
PostgreSQL 18 directory, at `C:\ProgramData\OpenMigrate\pglite` when installed
with `install-task.ps1`. At the first start of the new release, before it opens
the database, the appliance carries the directory over by itself, checks the two
agree row for row, and only then swaps them: the old one is kept beside the new
one as `pglite.postgresql-18-<date and time>` (workplan 0181; the quickstart's
*Upgrades* says the steps and the way back).

- **Back up first:** stop the task and copy the `pglite` directory, as for any
  upgrade.
- **Room:** it needs free space beside the directory of twice its size plus
  256 MB, and refuses before writing anything without it.
- **Time:** about a minute per million items, and the check half as long again.
  The task's lines in the data root's `logs` folder say what it is doing.
- **If it cannot,** the task stops; its lines say what failed and that nothing
  was changed. Start it again, or go back to the release before.
- **The way back after the swap:** stop the task as for an upgrade (above,
  waiting for the process to end), move the new `pglite` aside, rename the kept
  directory to `pglite`, and install the payload of the release before:

  ```powershell
  Get-ChildItem 'C:\ProgramData\OpenMigrate' -Filter 'pglite.postgresql-18-*'
  Rename-Item 'C:\ProgramData\OpenMigrate\pglite' 'pglite.postgresql-19-aside'
  Rename-Item 'C:\ProgramData\OpenMigrate\pglite.postgresql-18-YYYYMMDDTHHMMSSZ' 'pglite'
  ```

  The first line lists the kept directory's name, for the last.

  Do not start the release before while a start of this one has refused
  between the swap's two renames (it says so): it would find no database and
  make a new, empty one. Start this release again instead, which finishes the
  move. A rename a virus scanner or a backup holds up is tried again for some
  seconds before the start refuses.
- **The lock:** from this release the task holds `pglite.lock` beside the
  directory while it runs. One left by `Stop-Process -Force` or a reboot is
  taken over by itself: at once when the process it names has ended; when
  another process has that id since, once the lock has been untouched since
  Windows started, or for a minute, and stays so for 20 s more. When nothing
  else runs on the database you may delete it yourself.
- **Once the new release runs as it should,** remove the kept directory:

  ```powershell
  Remove-Item -Recurse -Force 'C:\ProgramData\OpenMigrate\pglite.postgresql-18-YYYYMMDDTHHMMSSZ'
  ```

