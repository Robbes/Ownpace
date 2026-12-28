# syntax=docker/dockerfile:1
#
# Runs the managed API. The workspace packages (@openmig/*) ship TypeScript
# source (their package.json "main"/"exports" point at src/*.ts, there is no JS
# build), so the app runs the .ts entrypoint directly. Node does that itself
# since 22.18 — it ERASES the types and runs the result, no transpiler in the
# image. tsx used to do this job and no longer needs to.
#
# Two source-level invariants make that possible, both enforced by
# tsconfig.base.json rather than by hope: `erasableSyntaxOnly` (nothing that
# needs emitting, e.g. parameter properties) and `verbatimModuleSyntax` (every
# type-only import marked, because an eraser cannot infer it). Every relative
# import also carries its file extension, because Node's resolver does not
# guess. Break any of the three and this CMD fails at startup.
#
# Copying the whole /app between stages preserves pnpm's node_modules symlink
# layout.

# The same node tag and digest the selfhost and web images pin
# (apps/selfhost/Dockerfile, apps/web/Dockerfile). Here it is the BUILD's base
# only: the install runs on it, and the runtime stage below is distroless
# without a Node of its own. Its Node is this tag's /usr/local/bin/node, copied
# in by the node-runtime stage, and the managed smoke still asks it its version
# on every run (deploy/compose/smoke-managed.sh, the preflights).
#
# DEBIAN 13 ("trixie"), NAMED IN THE TAG. The bare `-slim` tag is Debian 12
# ("bookworm"): on 2026-10-25 Trivy 0.76.1 read 1 critical and 61 high findings
# in `node:24.22.1-slim` and 0 and 48 in `node:24.22.1-trixie-slim`, then this
# line, on amd64 and arm64 alike,
# and none of the 43 Debian ones left has a fix. Node is the same file in both,
# byte for byte, and the managed tasks' prebuilt base is built on this image
# (apps/worker/task-image/Dockerfile, 0119 §3 item 13). Dependabot keeps the suffix when it moves the
# tag. scripts/a-base-image-that-carried-what-nothing-runs.unit.test.ts holds
# the three FROM lines to one string and the tag to a named Debian release.
#
# NODE 26 since 2026-10-31 (workplan 0119 §2.4): LTS ("Lithium") since
# 2026-10-28, Debian 13.7 again. This tag, 26.15.1, is the patch release of
# 2026-12-17, which names no security fix (mends in url, util and zlib);
# Dependabot's image pull request (#2581) proposed it for all four FROM lines.
# Its predecessor here, 26.15.0, was nodejs.org's security release of
# 2026-12-09 (17 CVEs, four of them high: http2, TLS and crypto). The Windows
# payload's node.exe moves with it: scripts/package-appliance.mjs pins its
# sums, from the release's signed list (workplan 0119).
# A major moves by hand, with `engines` and CI's setup-node, in one pull request
# (scripts/a-gate-on-a-version-nothing-ships.unit.test.ts).
#
# COREPACK FROM NPM. The Node image ships no corepack since Node 25, so
# `corepack enable` alone stops the build at "corepack: command not found".
# The stage installs corepack 0.36.0 (npm's latest, 2026-08-28) first, then
# enables it, which runs the pnpm package.json's `packageManager` names, as
# before. `--omit=dev`: an npm install in a stage the runtime takes files from
# is held to production dependencies
# (scripts/an-image-that-shipped-what-it-never-runs.unit.test.ts); corepack has
# none. The same line in all three Dockerfiles, and nothing moves its version
# but a person (scripts/a-base-image-that-carried-what-nothing-runs.unit.test.ts).
FROM node:26.15.1-trixie-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN npm install -g --omit=dev corepack@0.36.0 && corepack enable
WORKDIR /app

FROM base AS deps
COPY . .
# PRODUCTION DEPENDENCIES ONLY (`--prod`), and nothing builds: there is no JS
# build, and Node erases the types at start. This stage used to install
# everything, and the runtime copied it, so drizzle-kit's esbuild and TypeScript
# 7's native compiler were in the image, and their Go binaries were 2 of its 3
# critical and 65 of its 125 high findings (the edge image, 2026-10-23). Nothing
# in the container runs them. CMD and the HEALTHCHECK are Node's
# (`/nodejs/bin/node`, below); the smoke gate's probes run Node by its path with
# its own fetch, and read the API's variables from Docker, never with
# `printenv`; the operator scripts and the demo seed run on the HOST, from the
# checkout (deploy/compose/operator.sh, seed-managed.sh); the migrations are the
# API's own start-up code, which reads the SQL in packages/*/migrations.
#
# `--filter-prod @openmig/api...` = this app AND the workspace packages its
# `dependencies` reach (pnpm follows `optionalDependencies` and
# `peerDependencies` too); the workspace root's `dependencies` come too,
# whatever the filter says (apps/web/Dockerfile). Not `--filter`: its `...`
# also follows devDependencies, and @openmig/core and @openmig/ledger list
# workspace packages there, so a workspace package only a test reaches would
# be selected and `--prod` would install ITS production dependencies. Measured
# on 2026-10-25: 9 of the 14 workspace projects and 250 packages, the same
# tree `--filter` gave that day; the full install of the same filter had 622.
#
# Not `pnpm deploy --prod`. It copies each workspace package INTO node_modules,
# and Node refuses to strip types under a node_modules path: the deployed tree
# failed at its first import with ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING.
# A plain install keeps apps/api/node_modules/@openmig/* as symlinks into
# packages/, outside node_modules.
#
# THIS IS A RUNTIME IMAGE, not a build one, so a missing package is a
# resolution failure in production rather than a red build. With `--prod` that
# includes anything a runtime file imports that its own package declares only
# as a devDependency, or not at all: it used to resolve through the root's
# devDependencies, and now nothing installs those. apps/api and
# packages/orchestration imported drizzle-orm (and orchestration pg) that way
# until they declared them. Three things cover it:
# `scripts/an-image-that-shipped-what-it-never-runs.unit.test.ts` asserts every
# package a runtime file of this closure loads is in its own `dependencies`,
# and that no stage the runtime takes files from installs devDependencies;
# `scripts/workspace-deps.unit.test.ts` asserts every `@openmig/*` specifier is
# declared, which is what the filter follows; and the managed gate's first
# preflight is `curl $API/health`, so an image that cannot resolve its own
# modules fails loudly at the top of the run.
#
# Then /app is made READABLE BY EVERYONE AND WRITABLE BY ROOT ALONE, whatever
# modes the checkout gave its files (a umask of 077 writes them 0600, and COPY
# keeps a mode). The runtime stage copies this tree as root's, and the API,
# which runs as 65532, reads its code and cannot rewrite it (workplan 0146
# T13). In the install's own RUN, so node_modules is written once and not copied
# up into a second layer, and last in the stage the runtime copies from, so
# nothing after it writes a file with another mode.
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm install --frozen-lockfile --prod --filter-prod @openmig/api... \
 && chmod -R u=rwX,go=rX /app

# NODE FOR THE RUNTIME, TAKEN FROM THE BUILD'S OWN IMAGE. The runtime stage
# below has no Node of its own: it is distroless's `base-nossl`, which carries
# no OpenSSL either. Node does not need one: nodejs.org's binary links OpenSSL
# statically (`process.versions.openssl` 3.5.9, `node_shared_openssl` false), so
# the system `libssl3t64` the Node distroless image carried was a library
# nothing in the container loaded, and the two OpenSSL findings in the base
# image's system library came with it. What the binary does link, read with
# `readelf -d` on this tag's /usr/local/bin/node on 2026-11-30, the same on
# amd64 and arm64: libc6's libraries (libc, libm, libdl, libpthread, the
# loader), which `base-nossl` has, and three more, libatomic1, libgcc-s1 and
# libstdc++6, which it has not. This stage stages exactly those:
# - Node itself and its LICENSE, at /nodejs, where the distroless Node image
#   kept them, so ENTRYPOINT, the HEALTHCHECK and every probe that asks
#   /nodejs/bin/node by its path are unchanged. It is the FROM node line's
#   binary, so the build and the runtime run one Node, by construction.
# - The shared libraries of the three packages, as Debian installs them, and
#   nothing else of theirs (no gdb or Python helpers).
# - Each package's dpkg record and md5sums, in /var/lib/dpkg/status.d/, the way
#   distroless lists its own: Trivy and the SBOM's scanner read that directory,
#   so the three are scanned as packages, at the versions this image has.
# The RUN asks `ldd` which packages Node's libraries belong to, and stops the
# build when that set is not the three it copies: a Node that links a fourth
# library fails here, not at the container's first start. Under bash's
# `pipefail` (the SHELL line), so a step of a pipeline that fails fails the
# RUN: a package with no library to copy stops it at its `grep`.
# Then /rootfs readable by everyone and writable by root alone, last, as the
# deps stage leaves /app.
FROM base AS node-runtime
SHELL ["/bin/bash", "-o", "pipefail", "-c"]
RUN set -eu; \
    libs='libatomic1 libgcc-s1 libstdc++6'; \
    needed=$(ldd /usr/local/bin/node | awk '$2 == "=>" { print $3 }' | xargs realpath \
      | xargs dpkg-query -S | cut -d: -f1 | sort -u | grep -vx libc6 | tr '\n' ' '); \
    if [ "$needed" != "$libs " ]; then \
      echo "node links the packages '$needed'; this stage copies '$libs'" >&2; exit 1; \
    fi; \
    mkdir -p /rootfs/nodejs/bin /rootfs/var/lib/dpkg/status.d; \
    cp /usr/local/bin/node /rootfs/nodejs/bin/node; \
    cp /usr/local/LICENSE /rootfs/nodejs/LICENSE; \
    for p in $libs; do \
      dpkg-query -L "$p" | grep -E '^/usr/lib/[^/]+/lib[^/]+\.so[.0-9]*$' > /tmp/files; \
      xargs cp -a --parents -t /rootfs < /tmp/files; \
      dpkg-query -s "$p" | grep -v '^Status:' > "/rootfs/var/lib/dpkg/status.d/$p"; \
      grep -E '  usr/lib/[^/]+/lib[^/]+\.so[.0-9]*$' "$(dpkg-query --control-path "$p" md5sums)" \
        > "/rootfs/var/lib/dpkg/status.d/$p.md5sums"; \
    done; \
    chmod -R u=rwX,go=rX /rootfs

# THE RUNTIME IS DISTROLESS WITHOUT OPENSSL: Google's
# gcr.io/distroless/base-nossl-debian13 at its `nonroot` tag, by index digest.
# Debian 13 with glibc, CA certificates, tzdata, netbase, media-types and the
# `nonroot` user, and nothing else: no shell, no coreutils, no package manager,
# and no OpenSSL. With the node-runtime stage's files it has ten Debian
# packages and Node, where gcr.io/distroless/nodejs26-debian13 (this stage's
# base from workplan 0146 T13 until 2026-11-30) had fifteen: it also carried
# libssl3t64, gcc-14-base, libgomp1, libzstd1 and zlib1g, none of which Node
# loads. On 2026-11-30 Trivy 0.76.1 read 0 critical and 2 high findings in
# that image (the two OpenSSL findings in the base image's system library, with
# no Debian fix) and 0 and 0 in this stage's result, amd64.
#
# ONE NODE, NOT TWO PINS. Until 2026-11-30 the runtime's Node was the
# distroless image's own, a second pin that Dependabot moved apart from the
# FROM node line, and the managed smoke checked the two agreed. Now it is the
# FROM node line's file, copied above, so the two cannot differ; the smoke's
# check (deploy/compose/smoke-managed.sh, `api_node` and `dockerfile_node`)
# still runs, and passes by construction.
#
# What that takes, wherever the container is reached:
# - No RUN in this stage: there is nothing to run one with. The files come in
#   by COPY as root's, readable by all and writable by root alone (the deps
#   and node-runtime stages' last RUN): the API reads its code and cannot
#   rewrite it.
# - Node is /nodejs/bin/node and is NOT on the PATH. ENTRYPOINT and the
#   HEALTHCHECK name it; `docker exec <api> node ...` finds nothing.
# - Nothing execs a shell, `printenv` or a bare `node` into this container. A
#   variable the API was started with is read from Docker (`docker container
#   inspect`, `.Config.Env`), which answers the same for this image and the
#   Node images before it; a probe from inside the container's network runs
#   Node by its absolute path, and the smoke's `api_node` also finds
#   /usr/local/bin/node on an older image (deploy/compose/smoke-managed.sh).
# - The user is distroless's `nonroot`, uid and gid 65532; it was a system
#   `appuser`, uid 10001, which owned /app. The API writes nothing to disk, and
#   the api service mounts no volume (deploy/compose/managed.yml), so no file
#   outside the image was ever that uid's, and none inside it is now.
#
# The digest is the `nonroot` tag's, and Dependabot moves it when the tag
# moves. The image's name names no Node version: a new Node major is the FROM
# node line's, by hand (scripts/a-gate-on-a-version-nothing-ships.unit.test.ts).
# scripts/an-api-image-with-nothing-to-exec.unit.test.ts holds all of the above.
FROM gcr.io/distroless/base-nossl-debian13:nonroot@sha256:a6d287ece9070d33e24682f426e24c95f3ee30ca5a5ffc0826d6be87aba0441b AS runtime
# Node and the three libraries it links, first: they move with the FROM node
# line, the app below with every commit.
COPY --from=node-runtime /rootfs/ /
ENV NODE_ENV=production
# Surfaced by GET /version (buildIdentity in @openmig/core).
ARG GIT_SHA=unknown
ENV OPENMIG_COMMIT=$GIT_SHA
COPY --from=deps /app /app
WORKDIR /app
USER 65532:65532
EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD ["/nodejs/bin/node", "-e", "fetch('http://127.0.0.1:3001/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
# DATABASE_URL / APP_DATABASE_URL / JWT_SECRET / SECRET_ENCRYPTION_KEY come from compose env.
ENTRYPOINT ["/nodejs/bin/node"]
CMD ["apps/api/src/index.ts"]
