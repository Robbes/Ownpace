# Self-host appliance (`deploy/selfhost/`)

A single-tenant bundle for a NAS / mini-PC / Pi: one **app** container that
migrates itself on startup, schedules your mappings with an in-process
scheduler, and serves a local status endpoint + the operating UI — backed by
either a small **bundled Postgres** (default) or **embedded PGlite** (no
database container at all). No pg-boss worker, no billing — hard
rule 5 (see `docs/workplans/0010-selfhost-edition.md`).

## Quick start

```sh
cp deploy/selfhost/selfhost.env.example deploy/selfhost/.env
chmod 600 deploy/selfhost/.env                       # then set POSTGRES_PASSWORD + creds
cp deploy/selfhost/config/mapping.json.example \
   deploy/selfhost/config/mapping.json               # then edit (one file per mapping)
chmod 755 deploy/selfhost/config                     # uid 10001 in the app lists the folder
chmod 644 deploy/selfhost/config/mapping.json        # and reads the file
docker compose -f deploy/selfhost/compose.yml up -d
curl -s http://127.0.0.1:8081/status | jq            # per-domain state

# Or with NO Postgres server (single container, embedded PGlite):
docker compose -f deploy/selfhost/compose.yml \
               -f deploy/selfhost/compose.pglite.yml up -d
```

The full NAS/Pi/WSL2 walkthrough, backup (different on PGlite — no
`pg_dump`), and upgrade guidance live in `docs/selfhost-quickstart.md`.

Ending the service: `docs/selfhost-ending-the-service.md`, **before** `down -v`.
Deleting the data does not end the access to your accounts.

## Files

| Path | What |
|---|---|
| `compose.yml` | The two-service stack (bundled Postgres + app). |
| `postgres/Dockerfile` | The bundled Postgres: the official image without gosu, started as its own user (uid 70, never root). The first `up` builds it, from Docker Hub (the official image's Alpine 3.24 build) and, for BusyBox's busybox, busybox-binsh and ssl_client 1.37.0-r35 or later (workplan 0119), Alpine's mirror; until 0.2.0-alpha.34 it took libxml2 2.13.9-r5 (workplan 0166 T3) and OpenSSL's libcrypto3 and libssl3 3.5.10-r0 there too. Nothing pulls it. |
| `compose.pglite.yml` | Override: drops the Postgres service, `SELFHOST_PERSISTENCE=pglite` — the single-container shape (and what the future native installer ships). |
| `compose.dev.yml` | Dev conveniences (source mounts); not for production. |
| `selfhost.env.example` | Env template — copy to `.env`, `chmod 600`. |
| `config/*.json` | Your mapping configs (each is scheduled). `*.example` is ignored. `compose.yml` mounts this folder read-only at `/data/config`, where the app reads them when it starts; it writes nothing there. The app runs as uid 10001, so the folder and the files must be readable by everyone (755 and 644). No secret goes in it: credentials are in `.env`. From 2026-08-04 at the latest until 2026-12-19 nothing was mounted, and the app read the image's own copy, which in the published image holds only the example (workplan 0010). |
| `setup-stalwart.sh` / `setup-nextcloud-users.sh` | Test/e2e target provisioning (Stalwart's two-phase bring-up can't be one compose service). |
| `../../apps/selfhost/Dockerfile` | The app image — runs the bundled appliance payload (`start.mjs` on Node, no `tsx`), the same directory the Windows appliance ships. It runs as uid 10001, which owns `/data` (the image's own config, and state) and nothing under `/app`: the payload there is root's and read-only to the appliance. Under `compose.yml`, `/data/config` is the host's `config/`, read-only, and the appliance only reads it: an image built before that mount (2026-12-19) wrote a probe file there and cannot start on it. Distroless (from 0.2.0-alpha.5), on the API's base: Node at `/nodejs/bin/node`, off the PATH, and no shell, coreutils or package manager. Its HEALTHCHECK and `compose.yml`'s healthcheck for `app` run that Node by its path, in exec form, so a `compose.yml` from before alpha.5 reports `app` unhealthy on this image while it serves: update the checkout with the image (`docs/selfhost-quickstart.md`, *Upgrades*). There is no shell to open with `docker compose exec`; run `docker compose exec app /nodejs/bin/node -e '…'` to ask the container something, and read its files from the volume. |

## Image channels (§22.1)

What `images.yml` publishes to ghcr:

- **`edge`** — built from `main` on every merge, multi-arch (amd64+arm64),
  cosign-signed. What the example env pins by default; fine for trying the
  appliance, not for unattended production.
- **`sha-<commit>`** — every `edge` publish also lands under its commit, so
  any past build stays addressable.
- **`X.Y.Z`** — one per release, its tag without the `v`. **`latest`** appears
  only with the first tag that is not a pre-release (SemVer's hyphen rule,
  enforced by metadata-action's `latest=auto`), so until then production
  pinning means a version or a digest.

**Pin production to a digest**, so an upgrade is a deliberate act and the ref
is immutable. Verify the signature first — the image is signed by this repo's
workflow identity, keyless, in the public Sigstore log:

```sh
cosign verify \
  --certificate-identity-regexp '^https://github\.com/Robbes/(open-migrate|ownpace|Ownpace)/' \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com \
  ghcr.io/robbes/ownpace-selfhost:edge
# The digest is in the verify output (and in
# `docker buildx imagetools inspect ghcr.io/robbes/ownpace-selfhost:edge`).
# Then, in .env:
SELFHOST_IMAGE=ghcr.io/robbes/ownpace-selfhost@sha256:<digest>
```

Always **back up the `/data` Postgres volume before upgrading**, and never run
two app versions against one database (the startup downgrade guard refuses a
binary older than the DB schema — §22.1). Upgrade = update the checkout (`git
pull`, or the release's tag; the compose files and the database's Dockerfile
come from it) → pull the new tag → `up -d` → migrations auto-apply under the
advisory lock. The quickstart's "Upgrades" has the commands.

> **DB volume must be local.** Never place the Postgres volume on a network
> filesystem (SMB/NFS) — corruption risk. Use a local disk/SSD on the host.
