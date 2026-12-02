# The website's nginx (www.yml's `www`) as upstream builds it, with five of
# Alpine's packages at the versions that carry their fixes, until upstream's
# image carries them (workplan 0119, 2026-12-02, for alpha.28; the owner's
# decision of that day, "Scan 1: a").
#
# WHY. www.yml ran `nginx:1.31.10-alpine-slim`, at the digest the web image's
# runtime stage pins (apps/web/Dockerfile), as it ships. The image scan of
# main on 2026-12-02 (Security Scan run 46872284145, Trivy, linux/arm64) read
# it at 0 critical and 7 high, every one with a fix, in five packages of its
# Alpine 3.24.4:
#   - busybox, busybox-binsh and ssl_client 1.37.0-r31, CVE-2026-140044 in
#     each, fixed in 1.37.0-r32;
#   - libcrypto3 and libssl3 3.5.9-r1, CVE-2026-107494 and CVE-2026-124709 in
#     each, two denial-of-service flaws in OpenSSL's QUIC, both fixed in
#     3.5.10-r0 (the second in 3.5.9-r2 already, which Alpine's mirror
#     replaced with 3.5.10-r0 on 2026-12-01).
# Upstream had not rebuilt the tag: at 14:10 UTC that day Docker Hub still
# served this digest for it, built on 2026-11-23, and listed no newer nginx
# of the variant. The web image takes the same fixes in its own build; the
# site, which ran the image as pulled, could not until this file. Both
# versions are younger than the three-day floor, and are taken under its
# exception for a security fix (docs/security-fix-fast-path.md, switch 2):
# the move clears findings the image scan read on the pin.
#
# WHAT LOADS THEM, read on 2026-12-02 from the layers of both platform images
# (linux/arm64 70006048…, linux/amd64 836c5af5…, each blob checked against its
# digest, nothing run), which carry the same 21 packages, and from this
# repository:
#   - nginx links libssl and libcrypto. www-nginx.conf listens for plain HTTP
#     on port 80 behind the front, which ends TLS: nginx speaks no TLS and no
#     QUIC here, where both OpenSSL flaws are.
#   - busybox is the image's shell and tools: the entrypoint and its scripts
#     run under it, and www.yml's healthcheck is its wget. Nothing here starts
#     BusyBox's web server, where CVE-2026-140044 is. ssl_client is wget's
#     helper for https, which nothing here asks for.
# So none of the seven is within anybody's reach here. They go all the same: a
# finding nobody can reach still hides the next one that somebody can.
#
# WHAT IT IS. Upstream's image as it is, and one RUN. It runs as the image's
# own user, root, and takes the five from Alpine's own repository, the base's
# /etc/apk/repositories, which apk checks against the index Alpine signs with
# the keys in the base, at the exact versions it names: never a floor, so a
# later day cannot build anything else under the same name. It fails loudly
#   - before it installs, when the base's copy of any of the five is no older
#     than the version named here. Upstream's image carries that fix then:
#     THE WAY OUT, below;
#   - when apk cannot install those exact versions, with a message of its own
#     after apk's. Either the machine cannot reach Alpine's mirror
#     (dl-cdn.alpinelinux.org), and the same command goes through once it
#     can, or the mirror no longer serves those versions: THE RISK, below;
#   - after it installs, unless exactly those five packages changed, to
#     exactly those versions, and nothing else was installed, upgraded or
#     removed.
# It pipes nothing, so it needs no SHELL of its own, and the image keeps
# upstream's shell, user, entrypoint (/docker-entrypoint.sh), command
# (nginx -g 'daemon off;'), stop signal (SIGQUIT), working directory, port and
# environment: this file sets none of them, and images.yml's
# `build (nginx, …)` holds each to the base's. So www runs as it ran: nginx's
# master as root, which binds port 80, chowns its temp directories and starts
# its workers as nginx (uid 101), with the four capabilities www.yml keeps for
# that and no other.
#
# WHY EXACT VERSIONS, AND NOT THE WEB IMAGE'S FLOORS. The web image names a
# floor because live builds it at every deploy, and Alpine's mirror keeps
# only a package's newest build. This image is built where its name is
# missing and only then (THE NAME, below), as the pooler's and the databases'
# builds are, so its name must say what is in it, as theirs do.
#
# THE RISK, taken as the pooler's build takes it. A build reaches Alpine's
# mirror as well as Docker Hub, once per machine and name. And Alpine keeps
# only its newest build of a package: the day it moves one of the five again,
# a machine without this name cannot build it, and `up` stops at the build,
# before it touches the running container, with the RUN's message. A machine
# that has the name is not touched. It shows first where the image is built
# afresh: the image scan's `nginx` leg (security-scan.yml), which then has no
# image to scan, writes no report and fails its run; and images.yml's
# `build (nginx, …)` on a pull request that touches deploy/. The remedy is a
# pull request that moves the versions here, which moves the name, or THE WAY
# OUT.
#
# THE WAY OUT is upstream's rebuild: this tag under a new digest, or a newer
# nginx, either one Dependabot's pull request (.github/dependabot.yml, this
# directory's own entry; the web image's base moves in the apps' entry). That
# pull request fails here until this file is read again: the RUN names the
# package the new base carries already. Take it out of the RUN, its list, its
# apk add and the messages that name the five, and out of PINS in
# scripts/an-nginx-upstream-has-not-rebuilt.unit.test.ts, in one change. Once
# the RUN names none, upstream's image carries all five, and the whole build
# goes: www.yml's www runs `nginx:<tag>@<digest>` again, the web image's own,
# without `build:` and `pull_policy:`, and this file, its job in images.yml,
# its Dependabot entry and that guard are deleted.
#
# THE NAME. www.yml builds this as `localhost/nginx:<base tag>-<12 hex>`, a
# name no registry serves, with `pull_policy: never`, as
# deploy/compose/pgbouncer/Dockerfile's header says for the pooler. The twelve
# hex digits are the SHA-256 of this file's instruction lines, comments and
# blank lines left out,
#   grep -Ev '^[[:space:]]*(#|$)' deploy/compose/nginx/Dockerfile | sha256sum | cut -c1-12
# so a changed instruction is a name the machine does not have yet, and `up`
# builds it. Nothing builds it while the machine has the name.
# scripts/an-nginx-upstream-has-not-rebuilt.unit.test.ts holds the image line
# to it, and when an instruction changes, its failure prints the `sed` that
# moves the line. No parser directive, no COPY, no ADD and no --mount, so the
# name is the content: the build reads nothing from this directory. And the
# name keeps `nginx`, so the image scan reads the build under the name the
# pulled image had, and its code scanning category stays the same.
FROM nginx:1.31.10-alpine-slim@sha256:c293b28729906d97fa5302fce3bd79bd27a3ea9a5d9604e21c6ff0ebf14549fc

# busybox, busybox-binsh and ssl_client 1.37.0-r32, and libcrypto3 and
# libssl3 3.5.10-r0, exactly, from Alpine's signed repository, and nothing
# else (WHAT IT IS, above).
RUN set -eu; \
    installed() { awk '/^P:/ { name = substr($0, 3) } /^V:/ { print name "=" substr($0, 3) }' /lib/apk/db/installed > /tmp/apk-listed; sort /tmp/apk-listed > "$1"; rm /tmp/apk-listed; }; \
    installed /tmp/apk-before; \
    for pin in busybox=1.37.0-r32 busybox-binsh=1.37.0-r32 libcrypto3=3.5.10-r0 libssl3=3.5.10-r0 ssl_client=1.37.0-r32; do \
      name="${pin%%=*}"; fixed="${pin#*=}"; \
      have="$(awk -F= -v name="$name" '$1 == name { print $2 }' /tmp/apk-before)"; \
      if [ -z "$have" ] || [ "$(apk version -t "$have" "$fixed")" != '<' ]; then \
        echo "The base's ${name} is '${have}', not older than ${fixed}: upstream's image carries that fix. Take ${name} out of this RUN, and the whole build out once it names none (this file's header, THE WAY OUT)." >&2; \
        exit 1; \
      fi; \
    done; \
    apk add --no-cache busybox=1.37.0-r32 busybox-binsh=1.37.0-r32 libcrypto3=3.5.10-r0 libssl3=3.5.10-r0 ssl_client=1.37.0-r32 || { \
      echo "Alpine's busybox, busybox-binsh and ssl_client 1.37.0-r32 and libcrypto3 and libssl3 3.5.10-r0 could not be installed (the error above). If this machine cannot reach Alpine's mirror, dl-cdn.alpinelinux.org, let it and run the same command again. If it can, the mirror no longer serves those versions, and this checkout's site image can no longer be built: a machine that has the image keeps running it, and a pull request moves the versions deploy/compose/nginx/Dockerfile names (its header, THE RISK)." >&2; \
      exit 1; \
    }; \
    installed /tmp/apk-after; \
    added="$(awk 'NR == FNR { was[$0] = 1; next } !($0 in was) { printf "%s%s", sep, $0; sep = " " }' /tmp/apk-before /tmp/apk-after)"; \
    gone="$(awk 'NR == FNR { now[$0] = 1; next } !($0 in now) { sub(/=.*/, ""); printf "%s%s", sep, $0; sep = " " }' /tmp/apk-after /tmp/apk-before)"; \
    rm /tmp/apk-before /tmp/apk-after; \
    if [ "$added" != 'busybox-binsh=1.37.0-r32 busybox=1.37.0-r32 libcrypto3=3.5.10-r0 libssl3=3.5.10-r0 ssl_client=1.37.0-r32' ] || [ "$gone" != 'busybox-binsh busybox libcrypto3 libssl3 ssl_client' ]; then \
      echo "The install changed more than busybox, busybox-binsh, libcrypto3, libssl3 and ssl_client, or took other versions of them. Installed: ${added}. Replaced or removed: ${gone}." >&2; \
      exit 1; \
    fi; \
    echo "Taken from Alpine's mirror: ${added}"
