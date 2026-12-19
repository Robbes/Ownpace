# The appliance's PostgreSQL: the official image without gosu, started as the
# image's own postgres user, uid 70 (workplan 0146 T15b, 2026-10-26). It is
# deploy/compose/postgres/Dockerfile on the appliance's own base, and that
# file's comment is the long version of everything below.
#
# WHY. The official image starts as root, makes the data directory uid 70's
# and then runs gosu (/usr/local/bin/gosu) once, to become uid 70 for good.
# gosu 1.19 is built with Go 1.24.6, and Trivy v0.76.1 counts the Go standard
# library in it as this image's one critical (CVE-2025-68121, fixed in Go
# 1.24.13 and 1.25.7) on linux/arm64 (2026-10-26). PostgreSQL 18.7's image
# (2026-11-12) ships the same gosu, so no move of the pin fixes it; removing
# gosu does. docker-entrypoint.sh runs gosu only when it starts as root (`id -u`
# is 0), so started as uid 70 it never does.
#
# WHAT A START AS UID 70 MEANS FOR AN APPLIANCE.
#   - The data stays where it is. compose.yml mounts the named volume
#     `pgdata`, and the root entrypoint chowned every file in PGDATA
#     (/var/lib/postgresql/18/docker) to uid 70 on every start, so an existing
#     appliance's data is uid 70's already. A new volume takes the image's
#     /var/lib/postgresql, uid 70's and mode 1777, and initialises as uid 70.
#   - A bind mount of a host directory in place of the volume takes the host's
#     owner. One the root entrypoint ever started on works, if uid 70 may
#     enter it: PGDATA in it is uid 70's. A new one owned by root does not:
#     `mkdir: can't create directory '/var/lib/postgresql/18/': Permission
#     denied`. `chown -R 70:70` the host directory first, or under rootless
#     Docker from inside the container (docs/selfhost-quickstart.md, "What
#     you need" and Troubleshooting).
#   - `docker compose exec postgres …` runs as uid 70, not root, and the
#     image's pg_hba.conf trusts local connections as before: the backup's
#     pg_dump and the restore's psql answer the same. `-u 0` is root, and
#     since compose.yml drops every capability (2026-11-03) root without
#     root's powers: `exec --privileged -u 0` for a repair, `run --cap-add`
#     for a one-off (docs/selfhost-quickstart.md).
#   - The PGlite appliance (compose.pglite.yml) and the Windows appliance
#     (scripts/package-appliance.mjs, ADR-0027) run no Postgres server, and
#     build nothing here.
#
# THE BASE IS THE APPLIANCE'S OWN PIN, by exact version and index digest.
# Until 2026-10-31 it was the digest compose.yml ran before this file
# (77f58511…), so removing gosu was the only change an appliance's first `up`
# made to its database. Then it was upstream's rebuild of 2026-10-26
# (10a5c69a…), since 2026-11-13 PostgreSQL 18.7 (75dcac3d…), and since
# alpha.20 upstream's rebuild of 18.7 of 2026-11-21 (0115267a…, gosu 1.20), the
# managed stacks' base too each time, so the two Dockerfiles have the same
# instructions and build under one name. A new base is a move of its own,
# which Dependabot offers for this directory (its own `docker` entry, never a
# major). E2E (self-hosted) runs nightly and on dispatch, never on a pull
# request, so it is dispatched on that pull request's branch before it merges.
# The move from 77f58511… took Alpine 3.24.2 to 3.24.3: musl 1.2.6-r2 to
# 1.2.6-r3, OpenSSL 3.5.8 to 3.5.9 and a few libraries more. The move to 18.7
# took 3.24.3 to 3.24.4, with musl at 1.2.6-r3 in both. ICU is 78.1-r0 in all
# three, so the database's collation is untouched.
# From 2026-10-31 to 2026-11-13 a RUN here also took four of Alpine's security
# updates from Alpine's mirror (workplan 0119). 18.7's base carries all four,
# so that RUN went, and an appliance's first `up` needed Docker Hub alone
# again, until the libxml2 RUN below (2026-11-21, workplan 0166 T3), which
# needs Alpine's mirror too, as the OpenSSL RUN after it does (2026-12-01,
# workplan 0119), the BusyBox RUN after that (2026-12-02, workplan 0119) and
# the krb5-libs RUN last (2026-12-18, workplan 0119).
# 18.7's notes asked for no REINDEX of anything the appliance's database
# holds.
#
# THE NAME. compose.yml builds this as `localhost/postgres:<base tag>-<12
# hex>`, the hex being the SHA-256 of this file's instruction lines (comments
# and blank lines do not count), with `pull_policy: never`:
#   grep -Ev '^[[:space:]]*(#|$)' deploy/selfhost/postgres/Dockerfile | sha256sum | cut -c1-12
# `up` builds an image only when the machine has none of that name, so a
# changed instruction is a new name, which an appliance's next `up -d` builds.
# While the two Dockerfiles' FROMs differ, the appliance's name is not the
# managed stacks'; where they meet, the name is the same content. Nothing
# builds the image while the machine has it: E2E (self-hosted) builds `app` by
# name and runs `up` without `--build`, on a runner whose Docker the managed
# stacks share. scripts/a-database-started-as-root.unit.test.ts holds the
# image line to the hash, prints the `sed` that moves it, and holds this file
# to deploy/compose/postgres/Dockerfile's instructions but for the FROM; no
# parser directive, COPY, ADD or --mount, which the hash would not cover, and
# no package but at a floor the instruction line names (since 2026-12-19, the
# owner's "B:minimum"; until then at one exact version). So the name says
# which floors the image was built to, and no longer which builds it holds:
# A FLOOR, NOT AN EXACT VERSION, below.
FROM postgres:18.7-alpine@sha256:0115267ab5a509022df9319c77be365cef335adb71556c75f60f5360ee247e71

# A plain rm: a base without gosu fails here, and this file has nothing left to do.
RUN rm /usr/local/bin/gosu

# A FLOOR, NOT AN EXACT VERSION, IN EACH RUN BELOW (workplan 0119,
# 2026-12-19; the owner's answer that day: "B:minimum"). Each asks apk for its
# packages at a version or later, `'name>=version'`, as the web image's and
# GoAccess's builds do, and no longer at one exact version. Alpine's mirror
# keeps only a package's newest build, and three times an exact version
# stopped building when the mirror moved on: libxml2's 2.13.9-r3 on
# 2026-11-26 and BusyBox's 1.37.0-r32 on 2026-12-18, both on `main`, so a
# machine without the image could no longer build it; and OpenSSL's 3.5.9-r2
# on 2026-12-01, on its branch before it merged. A floor takes whatever build
# the mirror serves at or past it.
# WHAT A FLOOR GIVES UP. The image's name no longer says which build it holds:
# the name hashes the instruction lines, and a floor is the same line
# whichever build it took. Two machines can hold different builds under one
# name, each the one its first build found. A machine that has the name does
# not take a newer one unless something builds that name again (`up --build`,
# or a `build` that names no service, from an empty build cache). Each RUN
# prints the versions it took. The image scan builds this file afresh, so it
# reads the newest build the mirror serves, which can be newer than the one a
# machine built under the same name: a finding that a newer build fixes
# leaves the scan's report while that machine keeps the older build. To move
# every machine to it, raise the floor: the instruction changes, so the name
# moves, and every machine builds it again.
# WHAT CAN STILL STOP A BUILD. A machine that cannot reach Alpine's mirror
# (dl-cdn.alpinelinux.org), and a mirror that does not serve a floor yet for
# the machine's platform: Alpine builds each platform on its own, and on the
# evening of 2026-12-18 its aarch64 index did not yet serve the BusyBox build
# its x86_64 index did.

# LIBXML2 2.13.9-r5 OR LATER, WITH ALPINE'S FIX FOR CVE-2026-86144 (workplan
# 0166 T3, the owner's D3 of 2026-11-21: "pin"). The base's Alpine 3.24.4
# carries libxml2 2.13.9-r2, which the image scan reads at one high (Security
# Scan run 44878860013), and PostgreSQL links it for its xml type. -r3 is
# Alpine's fix. This RUN takes it from Alpine's signed repository, as a RUN
# here took four of Alpine's updates from 2026-10-31 to 2026-11-13: -r3 until
# 2026-11-26, when the mirror served -r5 instead, -r5 exactly until
# 2026-12-18, and since 2026-12-19 -r5 or any later build (A FLOOR, above).
# So the build needs Alpine's mirror again, as well as Docker Hub.
# It reads the installed version from apk's own database, before and after:
#   - before, the base's libxml2 must be older than -r5. A base that carries
#     -r5 or later (a rebuild of the tag, or the next PostgreSQL release,
#     which Dependabot offers) stops the build here, and THE WAY OUT is to
#     delete this RUN and its comment in both Postgres Dockerfiles, move the
#     names the guard prints, and say again in the four documents the guard
#     names that the build needs Docker Hub alone;
#   - after, it must be -r5 or later, and the RUN prints which.
RUN set -eu; \
    installed() { awk -v want="$1" '$0 == "P:" want { found = 1; next } found && /^V:/ { print substr($0, 3); exit }' /lib/apk/db/installed; }; \
    was="$(installed libxml2)"; \
    if [ -z "$was" ] || [ "$(apk version -t "$was" 2.13.9-r5)" != '<' ]; then echo "libxml2 is '$was' in the base, not older than 2.13.9-r5: the base carries the fix, so this RUN goes (THE WAY OUT, above)" >&2; exit 1; fi; \
    apk add --no-cache 'libxml2>=2.13.9-r5'; \
    now="$(installed libxml2)"; \
    if [ -z "$now" ] || [ "$(apk version -t "$now" 2.13.9-r5)" = '<' ]; then echo "libxml2 is '$now' after the add, older than 2.13.9-r5" >&2; exit 1; fi; \
    echo "libxml2 $was -> $now"

# OPENSSL 3.5.10-r0 OR LATER, WITH THE FIX FOR CVE-2026-124709 (workplan 0119,
# 2026-12-01). The base's Alpine 3.24.4 carries libcrypto3 and libssl3
# 3.5.9-r0, which the image scan reads at one high each (Security Scan run
# 46677513045), and PostgreSQL links both for its TLS. The flaw is a memory
# leak in OpenSSL's QUIC stream handling, and nothing here speaks QUIC: the
# server's TLS runs over TCP. Alpine's fix is 3.5.9-r2; by the evening of
# 2026-12-01 its mirror served 3.5.10-r0, OpenSSL's next 3.5 release, in its
# place. Taken under the three-day floor's exception for a security fix
# (docs/security-fix-fast-path.md, switch 2). This RUN takes both from
# Alpine's signed repository at 3.5.10-r0 or later (A FLOOR, above), as the
# libxml2 RUN above does, and reads them from apk's own database, before and
# after:
#   - before, both must be older than 3.5.10-r0. A base that carries
#     3.5.10-r0 or later (a rebuild of the tag, or the next PostgreSQL
#     release, which Dependabot offers) stops the build here, and THE WAY OUT
#     is to delete this RUN and its comment in both Postgres Dockerfiles, move
#     the names the guard prints, and take OpenSSL out of what the four
#     documents the guard names say the build takes from Alpine's mirror;
#   - after, both must be 3.5.10-r0 or later, and the RUN prints which.
RUN set -eu; \
    installed() { awk -v want="$1" '$0 == "P:" want { found = 1; next } found && /^V:/ { print substr($0, 3); exit }' /lib/apk/db/installed; }; \
    for pkg in libcrypto3 libssl3; do \
      was="$(installed "$pkg")"; \
      if [ -z "$was" ] || [ "$(apk version -t "$was" 3.5.10-r0)" != '<' ]; then echo "$pkg is '$was' in the base, not older than 3.5.10-r0: the base carries the fix, so this RUN goes (THE WAY OUT, above)" >&2; exit 1; fi; \
    done; \
    apk add --no-cache 'libcrypto3>=3.5.10-r0' 'libssl3>=3.5.10-r0'; \
    for pkg in libcrypto3 libssl3; do \
      now="$(installed "$pkg")"; \
      if [ -z "$now" ] || [ "$(apk version -t "$now" 3.5.10-r0)" = '<' ]; then echo "$pkg is '$now' after the add, older than 3.5.10-r0" >&2; exit 1; fi; \
      echo "$pkg $now"; \
    done

# BUSYBOX 1.37.0-r35 OR LATER, WITH THE FIXES FOR CVE-2026-140044,
# CVE-2026-38754 AND CVE-2026-124747 (workplan 0119, 2026-12-02 and
# 2026-12-18). The base's Alpine 3.24.4 carries busybox, busybox-binsh and
# ssl_client 1.37.0-r31, which the image scan read at one high each on
# 2026-12-02 (Security Scan run 46872284145), and this RUN took 1.37.0-r32,
# the fix. On 2026-12-18 the scan read two more highs in r32, CVE-2026-38754
# (fixed in 1.37.0-r33) and CVE-2026-124747 (fixed in 1.37.0-r35), in each of
# the three (Security Scan run 50335273183), and Alpine's mirror no longer
# served r32 for amd64, so the RUN takes 1.37.0-r35. Taken under the
# three-day floor's exception for a security fix
# (docs/security-fix-fast-path.md, switch 2). This RUN takes all three from
# Alpine's signed repository at 1.37.0-r35 or later (A FLOOR, above), as the
# two RUNs above do, and reads them from apk's own database, before and after:
#   - before, all three must be older than 1.37.0-r35. A base that carries
#     1.37.0-r35 or later (a rebuild of the tag, or the next PostgreSQL
#     release, which Dependabot offers) stops the build here, and THE WAY OUT
#     is to delete this RUN and its comment in both Postgres Dockerfiles, move
#     the names the guard prints, and take BusyBox out of what the four
#     documents the guard names say the build takes from Alpine's mirror;
#   - after, all three must be 1.37.0-r35 or later, and the RUN prints which.
RUN set -eu; \
    installed() { awk -v want="$1" '$0 == "P:" want { found = 1; next } found && /^V:/ { print substr($0, 3); exit }' /lib/apk/db/installed; }; \
    for pkg in busybox busybox-binsh ssl_client; do \
      was="$(installed "$pkg")"; \
      if [ -z "$was" ] || [ "$(apk version -t "$was" 1.37.0-r35)" != '<' ]; then echo "$pkg is '$was' in the base, not older than 1.37.0-r35: the base carries the fix, so this RUN goes (THE WAY OUT, above)" >&2; exit 1; fi; \
    done; \
    apk add --no-cache 'busybox>=1.37.0-r35' 'busybox-binsh>=1.37.0-r35' 'ssl_client>=1.37.0-r35'; \
    for pkg in busybox busybox-binsh ssl_client; do \
      now="$(installed "$pkg")"; \
      if [ -z "$now" ] || [ "$(apk version -t "$now" 1.37.0-r35)" = '<' ]; then echo "$pkg is '$now' after the add, older than 1.37.0-r35" >&2; exit 1; fi; \
      echo "$pkg $now"; \
    done

# KRB5-LIBS 1.22.4-r0 OR LATER, WITH THE FIX FOR CVE-2026-137717 (workplan
# 0119, 2026-12-18). The base's Alpine 3.24.4 carries krb5-libs 1.22.3-r0,
# which the image scan of `main` read at one high on the evening of
# 2026-12-18 (Security Scan runs 50381608988 and 50386179601; its run of 16:32
# UTC, 50339067599, had not), and PostgreSQL links krb5 for GSSAPI, so every
# server process loads it (workplan 0119's entry of 2026-11-12). Alpine's fix
# is 1.22.4-r0. Taken under the three-day floor's exception for a security
# fix (docs/security-fix-fast-path.md, switch 2). This RUN takes it from
# Alpine's signed repository at 1.22.4-r0 or later (A FLOOR, above), as the
# three RUNs above do, and reads it from apk's own database, before and after:
#   - before, the base's krb5-libs must be older than 1.22.4-r0. A base that
#     carries 1.22.4-r0 or later (a rebuild of the tag, or the next PostgreSQL
#     release, which Dependabot offers) stops the build here, and THE WAY OUT
#     is to delete this RUN and its comment in both Postgres Dockerfiles, move
#     the names the guard prints, and take krb5-libs out of what the four
#     documents the guard names say the build takes from Alpine's mirror;
#   - after, it must be 1.22.4-r0 or later, and the RUN prints which.
RUN set -eu; \
    installed() { awk -v want="$1" '$0 == "P:" want { found = 1; next } found && /^V:/ { print substr($0, 3); exit }' /lib/apk/db/installed; }; \
    was="$(installed krb5-libs)"; \
    if [ -z "$was" ] || [ "$(apk version -t "$was" 1.22.4-r0)" != '<' ]; then echo "krb5-libs is '$was' in the base, not older than 1.22.4-r0: the base carries the fix, so this RUN goes (THE WAY OUT, above)" >&2; exit 1; fi; \
    apk add --no-cache 'krb5-libs>=1.22.4-r0'; \
    now="$(installed krb5-libs)"; \
    if [ -z "$now" ] || [ "$(apk version -t "$now" 1.22.4-r0)" = '<' ]; then echo "krb5-libs is '$now' after the add, older than 1.22.4-r0" >&2; exit 1; fi; \
    echo "krb5-libs $was -> $now"

# uid 70's home is /var/lib/postgresql, the data volume. An interactive psql or
# shell in the container would leave its history there, kept for as long as the
# data; as root it was kept in /root, and went with the container.
ENV PSQL_HISTORY=/tmp/.psql_history
ENV HISTFILE=/tmp/.ash_history

USER 70:70
