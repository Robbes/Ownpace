# PgBouncer as edoburu/pgbouncer builds it, with ten of Alpine's packages at
# the versions that carry their fixes or later, until upstream's image carries
# them (workplan 0119, 2026-11-13, for alpha.8; OpenSSL's two since
# 2026-12-01, BusyBox's three since 2026-12-02; floors, not exact versions,
# since 2026-12-19: A FLOOR, NOT AN EXACT VERSION, below).
#
# WHY. managed.yml's pgbouncer ran `edoburu/pgbouncer:v1.26.1-p0` as pulled.
# The image scan of main on 2026-11-13 (Security Scan run 43492635512, Trivy,
# linux/arm64) read it at 0 critical and 79 high, every one with a fix, in
# five packages of its base, Alpine 3.24.2:
#   - libpq 18.6-r0, 38 findings, and postgresql18-client 18.6-r0, the same
#     38 (CVE-2026-6460, CVE-2026-6467, CVE-2026-14661, CVE-2026-18447 and 34
#     more): PostgreSQL 18.7, the security release of 2026-11-12, as Alpine
#     packages it, 18.7-r0;
#   - musl and musl-utils 1.2.6-r2, CVE-2026-107891 (an integer overflow in
#     regcomp), fixed in 1.2.6-r3;
#   - zlib 1.3.2-r0, CVE-2026-85091, fixed in 1.3.2-r1.
# No move of the pin clears them. v1.26.1-p0 is upstream's newest tag, pushed
# 2026-10-19 (Docker Hub's tag list, read 2026-11-13: nothing newer among its
# 32 tags), and its package layer is older than the tag: the image's history
# dates its `apk add --no-cache libevent postgresql-client` 2026-09-30, a
# layer the build of 2026-10-19 reused. Upstream pushes its images by hand
# (managed.yml's comment), so nothing says when the next one comes.
# On 2026-12-01 the image scan (Security Scan run 46677513045) read two more
# in the same base: libcrypto3 and libssl3 3.5.8-r0, one high each,
# CVE-2026-124709 (a memory leak in OpenSSL's QUIC stream handling), fixed in
# Alpine's 3.5.9-r2, which its mirror replaced with 3.5.10-r0, OpenSSL's next
# 3.5 release, that evening. This file takes 3.5.10-r0, under the three-day
# floor's exception for a security fix (docs/security-fix-fast-path.md,
# switch 2).
# On 2026-12-02 the image scan (Security Scan run 46872284145) read three
# more: busybox, busybox-binsh and ssl_client 1.37.0-r31, one high each,
# CVE-2026-140044, fixed in 1.37.0-r32, which this file takes under the same
# exception.
# On 2026-12-18 the image scan (Security Scan run 50335273183) read two more
# highs in r32, CVE-2026-38754, fixed in 1.37.0-r33, and CVE-2026-124747,
# fixed in 1.37.0-r35, in each of the three, and Alpine's mirror no longer
# served r32 for amd64 that afternoon. This file takes 1.37.0-r35, under the
# same exception.
#
# WHAT LOADS THEM, read on 2026-11-13 from the layers of both platform images
# (linux/arm64 3e89f389…, linux/amd64 a26a00a5…, each blob checked against its
# digest, nothing run) and from this repository:
#   - pgbouncer links libevent, libssl, libcrypto and musl (readelf -d
#     /usr/bin/pgbouncer): not libpq, and not zlib.
#   - libpq and the client are psql's. managed.yml's healthcheck runs psql
#     every 15 seconds, and db-roles.sh, rehearse-capacity.sh and E2E
#     (managed) run it by `exec`, each time against the container's own
#     pooler, on its loopback, port 6432. Nothing else runs in this container.
#   - musl is every process's libc. The fix is in regcomp(), which takes a
#     pattern: pgbouncer compiles its own, for the admin console's commands,
#     and the entrypoint's grep and sed theirs. No client hands either one.
#   - zlib: apk, and pg_dump and six more of the client's programs, which
#     nothing here runs. Not psql.
#   - libssl and libcrypto (added 2026-12-01): pgbouncer's own TLS, psql's
#     through libpq, and apk's. Every one of them runs over TCP, and nothing
#     here speaks QUIC, where CVE-2026-124709 is.
# So these are almost certainly out of anybody's reach here, as the Postgres
# image's were (#1880). They go all the same: a finding nobody can reach
# still hides the next one that somebody can, and the scan counts 79.
# busybox, busybox-binsh and ssl_client (added 2026-12-02) are the image's
# shell and its tools, and busybox wget's helper for TLS. The image scan names
# CVE-2026-140044 in them and the version that fixes it, and nothing more, so
# this file claims no reach for it either way: they go because the scan
# reads it.
#
# WHAT IT IS. Upstream's image as it is, and two RUNs. The first, as root,
# takes the ten from Alpine's own repository, the base's
# /etc/apk/repositories, which apk checks against the index Alpine signs with
# the keys in the base, each at the version it names or later: a floor (A
# FLOOR, NOT AN EXACT VERSION, below). zlib's floor is 1.4-r0, not the
# 1.3.2-r1 the scan names as the first fix: Alpine's 3.24 moved to 1.4 on
# 2026-11-06 (aports 3.24-stable, bdf501c8), and keeps only the newest build
# of a package in a stable branch. The RUN fails loudly
#   - before it installs, when the base's copy of any of the ten is no older
#     than its floor. Upstream's image carries that fix then: THE WAY OUT,
#     below;
#   - when apk cannot install them at their floors or later, with a message
#     of its own after apk's. Either the machine cannot reach Alpine's mirror
#     (dl-cdn.alpinelinux.org), and the same command goes through once it
#     can, or the mirror does not serve a floor yet for the machine's
#     platform: THE RISK, below;
#   - after it installs, unless exactly those ten packages changed, each to
#     its floor or later, and nothing else was installed, upgraded or
#     removed. It prints the versions it took.
# Then the user is upstream's again, `postgres` (uid 70), as the image's
# config names it, and the second RUN proves as that user that the pooler
# still starts and is the release the FROM names, and that psql starts and
# is 18.7 or a later PostgreSQL 18, the client's floor. The entrypoint
# (/entrypoint.sh), the command (/usr/bin/pgbouncer
# /etc/pgbouncer/pgbouncer.ini), the working directory, the port and the
# environment are upstream's: this file sets none of them, and images.yml's
# `build (pgbouncer, …)` holds each to the base's.
# Both RUNs run under `SHELL ["/bin/ash", "-o", "pipefail", "-c"]`, the
# base's own busybox ash (since 2026-11-19, workplan 0119; hadolint's
# DL4006): each pipes, and with pipefail a pipeline whose first command
# fails fails the RUN, where /bin/sh gives it its last command's status.
# The SHELL is the image's too: Docker runs managed.yml's healthcheck, a
# CMD-SHELL with no pipe (`psql … || exit 1`), under it. The two USER lines
# stay names, upstream's config's, where hadolint asks for numbers
# (DL3066): images.yml's build holds the image's User to upstream's
# `postgres`, and the second RUN proves that is uid 70.
#
# WHAT WAS READ FOR THE VERSIONS. This session could not read Alpine's index
# (dl-cdn.alpinelinux.org and Alpine's other hosts were refused to it). Read
# instead, on 2026-11-13: aports' 3.24-stable at fb7df047 (postgresql18
# 18.7-r0 since 2026-11-12 22:44 UTC, musl 1.2.6-r3 since 2026-10-21, zlib
# 1.4-r0 since 2026-11-06 18:22 UTC; postgresql-common, readline, lz4 and
# zstd, which the client needs, at the base's versions); `alpine:3.24.4`,
# which carries musl and musl-utils 1.2.6-r3 on both platforms; and the
# package list of `postgres:18.7-alpine@75dcac3d…`, built 2026-11-12, which
# carries zlib 1.4-r0 on both. No image read carries Alpine's libpq 18.7-r0
# yet: that the mirror serves it for arm64 and amd64 is first proven by this
# file's build on both, in images.yml. On 2026-12-01, libcrypto3 and libssl3:
# the image scan names 3.5.9-r2 as the fix (Trivy's, from Alpine's security
# database); x86_64's index served it at 16:39 UTC and 3.5.10-r0 in its place
# by 18:41 UTC, and aarch64's served neither of the two at 16:40, 17:40 or
# 18:41 UTC. This file takes 3.5.10-r0, as the Postgres builds do, and the
# builds in images.yml prove the mirror serves it for both platforms. On
# 2026-12-02, busybox, busybox-binsh and ssl_client: the image scan names
# 1.37.0-r32 as the fix (Trivy's, from Alpine's security database). Alpine's
# index was not read; the builds in images.yml, on both platforms, prove
# what its mirror serves. On 2026-12-18 the scan names 1.37.0-r33 and
# 1.37.0-r35 as the fixes of two more. images.yml's builds that afternoon
# (run 50335273482) found that x86_64's index no longer served r32, while
# aarch64's still did; this file takes 1.37.0-r35, and the same builds prove
# the mirror serves it for both platforms.
#
# A FLOOR, NOT AN EXACT VERSION (workplan 0119, 2026-12-19; the owner's
# answer that day: "B:minimum"). Until 2026-12-18 the RUN took each of the
# ten at one exact version, so that a later day could not build anything else
# under the same name. Alpine keeps only its newest build of a package, and
# three times an exact version in the images this repository builds stopped
# building when Alpine's mirror moved on: libxml2's 2.13.9-r3 on 2026-11-26
# and BusyBox's 1.37.0-r32 on 2026-12-18, both on `main`, so a machine
# without the image could no longer build it (on 2026-12-18 images.yml's
# amd64 build of this file could no longer take busybox 1.37.0-r32, run
# 50335273482); and OpenSSL's 3.5.9-r2 on 2026-12-01, on its branch before
# it merged. A floor takes whatever build the mirror serves at or past it, as
# the web image's has since 2026-12-01.
# WHAT A FLOOR GIVES UP. The name no longer says which build the image holds:
# it hashes the instruction lines, and a floor is the same line whichever
# build it took. Two machines can hold different builds under one name, each
# the one its first build found. A machine that has the name does not take a
# newer one unless something builds that name again (`up --build`, or a
# `build` that names no service, from an empty build cache). The RUN prints
# the versions it took, and images.yml's build reads them back from the
# running image. The image scan builds this file afresh, so it reads the
# newest build the mirror serves, which can be newer than the one a machine
# built under the same name: a finding that a newer build fixes leaves the
# scan's report while that machine keeps the older build. To move every
# machine to it, raise the floor: the name moves, and every machine builds it
# again. The after-check still refuses an install that moved anything but
# the ten, so a newer build that brings a package of its own stops the build,
# with the RUN's message.
#
# THE RISK, taken as #1880 took it for the databases. A build reaches Alpine's
# mirror as well as Docker Hub, once per machine and name (THE NAME, below).
# It stops at the build, with the RUN's message, when the machine cannot
# reach the mirror, when the mirror does not serve one of the ten at its
# floor yet for the machine's platform (Alpine builds each platform on its
# own, and on the evening of 2026-12-18 its aarch64 index did not yet serve
# the BusyBox build its x86_64 index did), or when the newest build moves a
# package besides the ten. A machine that has the name is not touched, so
# neither stack shows it. It shows first where the image is built afresh: the
# weekly image scan's pgbouncer leg (security-scan.yml, Mondays at 06:00 UTC,
# on main), which then has no image to scan, writes no report and fails its
# run; and images.yml's `build (pgbouncer, …)` on a pull request that touches
# deploy/. A floor not served yet needs no change here: the same build goes
# through once the mirror serves it. Anything else is a pull request that
# moves the RUN, which moves the name, or THE WAY OUT.
#
# THE WAY OUT is upstream's next image, and it comes one of two ways.
#   - A newer PgBouncer, `v1.26.2-p0`, is Dependabot's pull request: it reads
#     this directory (.github/dependabot.yml, its own entry). So is this tag
#     pushed again under a new digest, by Dependabot's source, which can also
#     hold a digest-only update back behind a switch whose state on GitHub
#     was not read; the pin watch compares tags and sees no re-push.
#   - A rebuild of the same PgBouncer is a new tag, `v1.26.1-p1`, as
#     v1.24.1-p1 and v1.23.1-p1 to -p3 were (Docker Hub's tag list, read
#     2026-11-13). Dependabot opens no pull request for it: it proposes only
#     tags that end as the pinned one does, `-p0` (read on 2026-11-13 in
#     dependabot-core at 6f880ece, docker/lib/dependabot/docker/tag.rb,
#     `comparable_to?`; not run), and where a newer PgBouncer has a `-p1`
#     too, it proposes the `-p0`. Only the pin watch's summary issue lists
#     such a tag, and says it is moved by hand: a pull request of its own
#     that moves this FROM's tag and digest, and then managed.yml's image
#     line, by the `sed` the guard's failure prints.
# Either pull request fails here until this file is read again: when the new
# base carries a package at its floor or later, the first RUN says so by
# name. Take that package out of the RUN, its three lists and the two
# messages that name the ten, and out of the guard in the same change:
# scripts/a-rebuild-upstream-has-not-made.unit.test.ts holds the RUN to its
# own list, FLOORS, and until that loses the package too its failures ask for
# the package back; then they name its cases that still mention it. Once the
# lists are empty, upstream's image carries all ten, and the whole build
# goes: managed.yml's pgbouncer runs `edoburu/pgbouncer:<tag>@<digest>`
# again, without `build:` and `pull_policy:`, and this file, its job in
# images.yml, its Dependabot entry and its guard are deleted.
#
# THE NAME. managed.yml builds this as `localhost/pgbouncer:<base tag>-<12
# hex>`, a name no registry serves, with `pull_policy: never`, as
# deploy/compose/postgres/Dockerfile's header says for the databases. The
# twelve hex digits are the SHA-256 of this file's instruction lines, comments
# and blank lines left out,
#   grep -Ev '^[[:space:]]*(#|$)' deploy/compose/pgbouncer/Dockerfile | sha256sum | cut -c1-12
# so a changed instruction is a name the machine does not have yet, and `up`
# builds it. Nothing builds it while the machine has the name (managed.yml's
# header). scripts/a-rebuild-upstream-has-not-made.unit.test.ts holds the
# image line to it, and when an instruction changes, its failure prints the
# `sed` that moves the line. No parser directive, no COPY, no ADD and no
# --mount, so the name is the content: the build reads nothing from this
# directory, which also holds the pooler's pgbouncer.ini and setup-auth.sql
# and, on a machine, may hold its userlist.
FROM edoburu/pgbouncer:v1.26.1-p0@sha256:488422e38cff912895d0d65d8963fcd306e6ac589a724398b6eb8e294e94d624

# Each RUN's pipes fail it when any of their commands fails (WHAT IT IS, above).
SHELL ["/bin/ash", "-o", "pipefail", "-c"]

# Root for the one RUN that needs it: apk replaces files root owns.
USER root

# busybox 1.37.0-r35, busybox-binsh 1.37.0-r35, libcrypto3 3.5.10-r0, libpq
# 18.7-r0, libssl3 3.5.10-r0, musl 1.2.6-r3, musl-utils 1.2.6-r3,
# postgresql18-client 18.7-r0, ssl_client 1.37.0-r35 and zlib 1.4-r0, or
# later builds, from Alpine's signed repository, and nothing else (WHAT IT
# IS and A FLOOR, NOT AN EXACT VERSION, above). The floors are listed once,
# in `set --`, which the checks before and after the add both read.
RUN set -eu; \
    installed() { awk '/^P:/ { name = substr($0, 3) } /^V:/ { print name "=" substr($0, 3) }' /lib/apk/db/installed | sort; }; \
    set -- busybox=1.37.0-r35 busybox-binsh=1.37.0-r35 libcrypto3=3.5.10-r0 libpq=18.7-r0 libssl3=3.5.10-r0 musl=1.2.6-r3 musl-utils=1.2.6-r3 postgresql18-client=18.7-r0 ssl_client=1.37.0-r35 zlib=1.4-r0; \
    for floor in "$@"; do \
      name="${floor%%=*}"; least="${floor#*=}"; \
      have="$(installed | awk -F= -v name="$name" '$1 == name { print $2 }')"; \
      if [ -z "$have" ] || [ "$(apk version -t "$have" "$least")" != '<' ]; then \
        echo "The base's ${name} is '${have}', not older than ${least}: upstream's image carries that fix. Take ${name} out of this RUN, and the whole build out once it names none (this file's header, THE WAY OUT)." >&2; \
        exit 1; \
      fi; \
    done; \
    installed > /tmp/apk-before; \
    apk add --no-cache 'busybox>=1.37.0-r35' 'busybox-binsh>=1.37.0-r35' 'libcrypto3>=3.5.10-r0' 'libpq>=18.7-r0' 'libssl3>=3.5.10-r0' 'musl>=1.2.6-r3' 'musl-utils>=1.2.6-r3' 'postgresql18-client>=18.7-r0' 'ssl_client>=1.37.0-r35' 'zlib>=1.4-r0' || { \
      echo "Alpine's busybox 1.37.0-r35, busybox-binsh 1.37.0-r35, libcrypto3 3.5.10-r0, libpq 18.7-r0, libssl3 3.5.10-r0, musl 1.2.6-r3, musl-utils 1.2.6-r3, postgresql18-client 18.7-r0, ssl_client 1.37.0-r35 and zlib 1.4-r0, or later builds of them, could not be installed (the error above). If this machine cannot reach Alpine's mirror, dl-cdn.alpinelinux.org, let it and run the same command again. If it can, the mirror does not serve one of them at its floor or later for this machine's platform yet (Alpine builds each platform on its own): run the same command again once it does, and until then a machine that has the image keeps running it (deploy/compose/pgbouncer/Dockerfile's header, THE RISK)." >&2; \
      exit 1; \
    }; \
    installed > /tmp/apk-after; \
    added="$(awk 'NR == FNR { was[$0] = 1; next } !($0 in was)' /tmp/apk-before /tmp/apk-after)"; \
    took="$(awk 'NR == FNR { was[$0] = 1; next } !($0 in was) { sub(/=.*/, ""); print }' /tmp/apk-before /tmp/apk-after)"; \
    gone="$(awk 'NR == FNR { now[$0] = 1; next } !($0 in now) { sub(/=.*/, ""); print }' /tmp/apk-after /tmp/apk-before)"; \
    below=''; \
    for floor in "$@"; do \
      name="${floor%%=*}"; least="${floor#*=}"; \
      now="$(awk -F= -v name="$name" '$1 == name { print $2 }' /tmp/apk-after)"; \
      if [ -z "$now" ] || [ "$(apk version -t "$now" "$least")" = '<' ]; then below="${below} ${name}=${now}"; fi; \
    done; \
    rm /tmp/apk-before /tmp/apk-after; \
    names="$(printf 'busybox-binsh\nbusybox\nlibcrypto3\nlibpq\nlibssl3\nmusl-utils\nmusl\npostgresql18-client\nssl_client\nzlib')"; \
    if [ "$took" != "$names" ] || [ "$gone" != "$names" ] || [ -n "$below" ]; then \
      echo "The install changed more than busybox, busybox-binsh, libcrypto3, libpq, libssl3, musl, musl-utils, postgresql18-client, ssl_client and zlib, or left one of them below its floor. Installed: $(printf '%s' "$added" | tr '\n' ' '). Replaced or removed: $(printf '%s' "$gone" | tr '\n' ' '). Below its floor:${below:- none}." >&2; \
      exit 1; \
    fi; \
    echo "Taken from Alpine's mirror: $(printf '%s' "$added" | tr '\n' ' ')"

# Upstream's user again, as its image's config names it: postgres, uid 70.
USER postgres

# As postgres: the pooler starts and is the release the FROM names, and the
# client the healthcheck runs starts and is PostgreSQL 18.7's, or a later
# 18's: the first RUN's floor lets Alpine's mirror serve a newer release of
# the client.
RUN set -eu; \
    me=deploy/compose/pgbouncer/Dockerfile; \
    who="$(id -un):$(id -u)"; \
    [ "$who" = postgres:70 ] || { echo "$me: this RUN runs as $who, not postgres:70: the USER above is not upstream's. Re-read the header's WHAT IT IS against this image." >&2; exit 1; }; \
    pooler="$(pgbouncer --version | sed -n 1p)"; \
    [ "$pooler" = 'PgBouncer 1.26.1' ] || { echo "$me: pgbouncer --version printed '$pooler', not PgBouncer 1.26.1, the FROM's release: re-read the header." >&2; exit 1; }; \
    client="$(psql --version)"; \
    minor="${client#'psql (PostgreSQL) 18.'}"; \
    case "$minor" in ''|*[!0-9]*) minor=-1 ;; esac; \
    [ "$minor" -ge 7 ] || { echo "$me: psql --version printed '$client', not psql (PostgreSQL) 18.7 or a later 18, the client this file installs: re-read the header." >&2; exit 1; }; \
    echo "$me: as $who, $pooler and $client start."
