# PostgreSQL as the official image builds it, without gosu, started as the
# image's own postgres user, uid 70 (workplan 0146 T15, 2026-10-26).
#
# WHY. The official image starts as root. Its entrypoint makes the data
# directory uid 70's and then runs gosu (/usr/local/bin/gosu) once, to become
# uid 70 for good. gosu 1.19 is built with Go 1.24.6, and Trivy v0.76.1 counts
# the Go standard library in it as the image's one critical (CVE-2025-68121)
# and 25 of its 26 highs, on arm64 and amd64 alike (2026-10-26). The
# entrypoint runs gosu only when it starts as root (`id -u` is 0), so started
# as uid 70 it never does, and gosu can go.
#
# WHAT A START AS UID 70 LEAVES OUT, read in docker-entrypoint.sh at the
# digest this file took until 2026-12-21: as root, it chowns every file in
# PGDATA (/var/lib/postgresql/18/docker) and /var/run/postgresql that uid 70
# does not own, and then runs gosu. The 3.24 build below was not read for it:
# on the pull request that made the move, images.yml's `build (postgres, …)`
# starts both databases from it as uid 70 on both platforms, a volume first
# initialised as root included, and that is the check.
#   - A volume the root entrypoint ever started on is uid 70's already: that
#     chown ran on every start, and since then only the server (uid 70) writes
#     there, unless a root `exec` did, which nothing in this repository does.
#     Only the directory above PGDATA (/var/lib/postgresql/18) stays root's,
#     and nothing writes there.
#   - A new volume takes the image's /var/lib/postgresql, uid 70's and mode
#     1777, so uid 70 makes PGDATA itself, and initdb runs as uid 70 as before.
#   - A bind mount of a host directory takes the host's owner instead, and uid
#     70 cannot make PGDATA in one root owns: `mkdir: can't create directory
#     '/var/lib/postgresql/18/': Permission denied`. The stacks here use named
#     volumes only.
# The server, initdb and every client run as uid 70 exactly as they did after
# gosu. What changes is `docker compose exec postgres …`: it runs as uid 70,
# not root. `-u 0` is root, and since managed.yml drops every capability
# (2026-11-03) root without root's powers: `exec --privileged -u 0` is a repair
# that needs them. The database's
# local connections are trusted as before (the image's pg_hba.conf), so
# `psql -U <role>`, pg_dump and pg_restore answer the same.
#
# THE BASE IS THE OFFICIAL IMAGE, by exact version and index digest, on Alpine.
# The same Alpine and musl: a Debian base collates text differently, and the
# indexes of a database made under one are not to be trusted under the other.
# Its pin moves by a pull request: Dependabot opens it (.github/dependabot.yml,
# this directory's own entry, never a major), the pin watch
# (scripts/idp-pin-watch.mjs) says when a newer tag is listed, and the image
# scan (scripts/image-scan.mjs) builds this file and scans what it built. That
# pull request moves the name below too. A new minor's release notes can ask
# for a REINDEX of some kinds of index: read them against the indexes these
# databases hold before the move merges.
# The move to PostgreSQL 18.7 (2026-11-13, workplan 0119) took Alpine 3.24.3
# to 3.24.4, with musl at 1.2.6-r3 and ICU at 78.1-r0 in both, so the
# collation is untouched. docker-entrypoint.sh and docker-ensure-initdb.sh are
# the same files as 18.6's, and 18.7's notes asked for no REINDEX here.
#
# ON ALPINE 3.24, BY NAME (2026-12-21, for alpha.35; the owner's option A).
# The tag `18.7-alpine` follows Alpine's newest line: its build of 2026-12-16
# is on Alpine 3.25.1 (Docker Hub's tag API, read 2026-12-21), so a digest
# update of it would move both databases to 3.25. The FROM is
# `18.7-alpine3.24`, the official image's 3.24 build, by index digest: its
# build of 2026-12-16 (35e90594…), the same PostgreSQL 18.7 on the same
# Alpine 3.24.4 root filesystem as the build it replaces (0115267a…: the
# same layer, by digest, on both platforms, as Docker Hub's tag API and
# mirror.gcr.io's manifests list them). Dependabot is expected to propose
# 3.24 builds of this tag only, as it proposes only tags that end as the
# pinned one does (deploy/compose/pgbouncer/Dockerfile, THE WAY OUT), and
# the guard holds the line to 3.24: moving it is a decision of its own.
# The libxml2 RUN and the OpenSSL RUN went with the move, as their WAY OUT
# said for a base that carries what they took (libxml2 2.13.9-r5, OpenSSL's
# libcrypto3 and libssl3 3.5.10-r0): the builds of the pull request that
# made the move, on both platforms, and its image scan of this image
# (linux/arm64) are the check that this base does, which nothing read
# before them shows. Its ICU, which the official image installs from
# Alpine's index at its build, was not read either: if it is not the
# 78.1-r0 above, the collation moved with it, and the REINDEX note above
# applies. No RUN in this file takes krb5-libs (CVE-2026-137717, accepted to
# 2027-01-02): the same image scan reads what linux/arm64's image carries.
#
# THE NAME. managed.yml and dev.yml build this as
# `localhost/postgres:<base tag>-<12 hex>`, a name no registry serves, so the
# services say `pull_policy: never`. `up` builds an image only when the machine
# has none of that name, so the twelve hex digits are the SHA-256 of this
# file's instruction lines (comments and blank lines do not count), and a
# changed instruction is a name no stack on the machine has yet: live, on its
# tag's Dockerfile, keeps its own name while the OTA stack builds main's under
# another, on the same daemon.
#   grep -Ev '^[[:space:]]*(#|$)' deploy/compose/postgres/Dockerfile | sha256sum | cut -c1-12
# scripts/a-database-started-as-root.unit.test.ts holds the three image lines
# to it, and when an instruction changes its failure prints the `sed` that
# moves them. Nothing but those lines may change what is built: this file has
# no parser directive (`# syntax=`, `# escape=`: a comment to the hash, an
# instruction to the builder) and no COPY, ADD or --mount (they read files the
# hash does not cover), and `build:` names this directory and nothing more.
# What the build reads from outside them is the base, by its digest, and
# nothing else. From 2026-10-31 to 2026-11-13 a RUN here also took four of
# Alpine's security updates from Alpine's mirror (workplan 0119). PostgreSQL
# 18.7's base carries all four, so that RUN went, and a build needed Docker Hub
# alone until 2026-11-21, when a libxml2 RUN came (workplan 0166 T3), an
# OpenSSL RUN on 2026-12-01 and the BusyBox RUN below on 2026-12-02 (workplan
# 0119). The first two went on 2026-12-21 (ON ALPINE 3.24, BY NAME, above), so
# a build needs Alpine's mirror for BusyBox's three alone. The guard still
# refuses an `apk add` that does not name each package at its exact version,
# but for BusyBox's three, which the BusyBox RUN takes at a floor since
# 2026-12-20.
#
# THE APPLIANCE'S COPY. deploy/selfhost/postgres/Dockerfile is this file on
# the appliance's own base (workplan 0146 T15b): compose builds
# `localhost/<name>` from `<name>/Dockerfile` beside the compose file, and each
# pin moves on its own. The same guard holds the two to the same instructions
# but for the FROM, so an instruction changed here is changed there too, and
# moves the appliance's name as well.
#
# NOTHING BUILDS IT AGAIN WHILE THE MACHINE HAS IT. `up --build` builds every
# service in its scope that has a `build:`, dependencies included (api and web
# depend on both databases), and so does a `build` that names no service. From
# a pruned build cache that is a new image ID under the same name, and the next
# `up` that reaches a database recreates it; live and the OTA stack share one
# daemon, so one stack's rebuild restarts the other's databases. The bring-up
# builds `api web` by name and runs `up` without `--build`, and the same guard
# refuses any script or document that says otherwise.
FROM postgres:18.7-alpine3.24@sha256:35e905948140421ac0f2eb620a4c387d3d9de12d20e6654f14917dbd2851e0df

# A plain rm: a base without gosu fails here, and this file has nothing left to do.
RUN rm /usr/local/bin/gosu

# BUSYBOX 1.37.0-r35 OR LATER, WITH THE FIXES FOR CVE-2026-140044,
# CVE-2026-38754 AND CVE-2026-124747 (workplan 0119, 2026-12-02; a floor
# since 2026-12-20, of r35 since 2026-12-21). The base's Alpine 3.24.4
# carried busybox, busybox-binsh and ssl_client 1.37.0-r31 on 2026-12-02,
# which the image scan read at one high each (Security Scan run 46872284145), and
# this RUN's first check reads at every build that the base still carries
# them older than its floor. The fix is
# 1.37.0-r32, and r33 and r35 fix the two the image scan read in r32 on
# 2026-12-18 (workplan 0119, 2026-12-19). Taken under the three-day floor's
# exception for a security fix (docs/security-fix-fast-path.md, switch 2).
# This RUN takes all three from Alpine's signed repository at 1.37.0-r35 or
# later, a floor, as the web image's BusyBox RUN does, and reads them from
# apk's own database, before and after:
#   - before, all three must be older than 1.37.0-r35. A base that carries
#     1.37.0-r35 or later (a rebuild of the tag, or the next PostgreSQL
#     release, which Dependabot offers) stops the build at this RUN, and THE
#     WAY OUT is to delete this RUN and its comment in both Postgres
#     Dockerfiles, move the names the guard prints, and say again in the four
#     documents the guard names that the build needs Docker Hub alone;
#   - after, all three must be 1.37.0-r35 or later, and the RUN prints which.
# It took exactly 1.37.0-r32 until 2026-12-20. Alpine's mirror keeps only a
# package's newest build, and Alpine builds each platform on its own: that
# day its x86_64 index served 1.37.0-r35 of the three and no longer r32,
# while its aarch64 index still served r32, so no exact build installed on
# both, and the image scan of `main` left no report for this image. What a
# floor gives up: the name no longer says which BusyBox build the image
# holds, and two machines can hold different builds under one name, each the
# one its first build found. To move every machine to a later build, raise
# the floor: the instruction changes, so the name moves. It moved on
# 2026-12-21: since the evening of 2026-12-20 both of Alpine's indexes serve
# r35, and the floor at r35 makes every build carry it, not only one from a
# mirror that serves nothing older.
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

# uid 70's home is /var/lib/postgresql, the data volume. An interactive psql or
# shell in the container would leave its history there, kept for as long as the
# data; as root it was kept in /root, and went with the container.
ENV PSQL_HISTORY=/tmp/.psql_history
ENV HISTFILE=/tmp/.ash_history

USER 70:70
