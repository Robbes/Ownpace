# The website's nginx (www.yml's `www`) as upstream builds it, with three of
# Alpine's packages, BusyBox's, at a floor that carries their fixes, until
# upstream's image carries them (workplan 0119, 2026-12-02, for alpha.28; the
# owner's decision of that day, "Scan 1: a"; five until 2026-12-21, when
# OpenSSL's two left with the move to 1.31.11: UPSTREAM'S 1.31.11, below), and
# run as nginx's own user from its first process (an outside, read-only check
# of 2026-12-05, GEN-21, for alpha.29; workplan 0006 §Z): AS NGINX'S OWN
# USER, below.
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
# UPSTREAM'S 1.31.11 (2026-12-21, for alpha.35; workplan 0119). Dependabot
# moved the base to `nginx:1.31.11-alpine-slim` (#2420; its index 16e1ee26…,
# pushed 2026-12-12), and its build stopped at this file's RUN on both
# platforms (Images run 50486289810, 2026-12-19): the base's libcrypto3 is
# 3.5.10-r0, the version the RUN named, and the check stopped there, after
# it found busybox and busybox-binsh older than 1.37.0-r32. So OpenSSL's two
# left the RUN, libssl3 with libcrypto3, as THE WAY OUT says, and the RUN
# takes BusyBox's three alone. The builds of the pull request that made the
# move, on both platforms, and its image scan of this image (linux/arm64)
# are the check that the base carries libssl3 at or past 3.5.10-r0 too.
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
# WHAT IT IS. Upstream's image as it is, one RUN for the packages, and one RUN
# and a USER for nginx's own user (AS NGINX'S OWN USER, below). The packages'
# RUN runs as the image's own user, root, before the USER line, and takes
# busybox, busybox-binsh and ssl_client from Alpine's own repository, the
# base's /etc/apk/repositories, which apk checks against the index Alpine
# signs with the keys in the base, at the version it names or later (A FLOOR
# FOR BUSYBOX'S THREE, below). Until 2026-12-21 it took libcrypto3 and
# libssl3 too, at their exact version (UPSTREAM'S 1.31.11, above). It fails
# loudly
#   - before it installs, when the base's copy of any of the three is no older
#     than the version named here. Upstream's image carries that fix then:
#     THE WAY OUT, below;
#   - when apk cannot install those versions, with a message of its own
#     after apk's. Either the machine cannot reach Alpine's mirror
#     (dl-cdn.alpinelinux.org), and the same command goes through once it
#     can, or the mirror serves no build at the floor: THE RISK, below;
#   - after it installs, unless exactly those three packages changed, each to
#     its floor or later, and nothing else was installed, upgraded or
#     removed. It prints what it took.
# Neither RUN pipes anything, so they need no SHELL of their own, and the
# image keeps upstream's shell, entrypoint (/docker-entrypoint.sh), command
# (nginx -g 'daemon off;'), stop signal (SIGQUIT), working directory, port and
# environment: this file sets none of them, and images.yml's
# `build (nginx, …)` holds each to the base's. Its user is the one thing of
# upstream's interface it changes, and that job holds it to 101:101.
#
# AS NGINX'S OWN USER, FROM ITS FIRST PROCESS (an outside, read-only check of
# 2026-12-05, GEN-21, which named this file's last user, root; workplan 0006
# §Z). Until then www ran upstream's user model: nginx's master as root, which
# binds port 80, chowns its temp directories to nginx and starts its workers
# as nginx, and www.yml kept CHOWN, NET_BIND_SERVICE, SETGID and SETUID for it.
# The web image runs all of nginx as `nginx` since 2026-11-19
# (apps/web/Dockerfile's runtime stage, the same base), and so does this one
# now, the same way: uid and gid 101 in the image's /etc/passwd, master and
# workers alike, with no capability. It writes in two places, and only those
# become its own:
#   - /var/cache/nginx, where nginx makes its temp directories at start;
#   - its pid file, which the image's nginx.conf puts in /run, root's: it moves
#     to /tmp.
# nginx.conf's `user  nginx;` goes too: a master that is not root ignores it,
# and says so at every start. Each line is read before it is changed, and the
# user is read by its number, so a base whose nginx.conf or /etc/passwd moved
# stops the build here. The rest of nginx.conf is the image's. Nothing else
# is written: www.yml mounts www-nginx.conf over conf.d/default.conf
# read-only, so the entrypoint renders no template (the image has none) and
# says it cannot add IPv6 to a read-only file, as it did as root; the logs
# are the image's links to the container's output, where they were. Port 80
# stays the container's: www.yml sets net.ipv4.ip_unprivileged_port_start=0,
# as Docker does by default and managed.yml does for the web app, so uid 101
# binds it. What changes for the machine: the master reads www-nginx.conf as
# uid 101 now, as the workers always read the site's build, so both must be
# readable by others, which a checkout under the usual umask (022) leaves
# them.
#
# WHY EXACT VERSIONS, AND NOT THE WEB IMAGE'S FLOORS, UNTIL 2026-12-20. The
# web image names a floor because live builds it at every deploy, and
# Alpine's mirror keeps only a package's newest build. This image is built
# where its name is missing and only then (THE NAME, below), as the pooler's
# and the databases' builds are, so its name said what was in it, as theirs
# do. BusyBox's three are taken at a floor since 2026-12-20, below, and since
# 2026-12-21 they are all the RUN takes: the name says which floor the image
# holds, and the RUN and images.yml's job say which build.
#
# A FLOOR FOR BUSYBOX'S THREE (2026-12-20, for alpha.34; workplan 0119). From
# 2026-12-02 the RUN took busybox, busybox-binsh and ssl_client at exactly
# 1.37.0-r32. Alpine builds each platform on its own, and on 2026-12-20 its
# x86_64 index served 1.37.0-r35 of the three and no longer r32, while its
# aarch64 index still served r32: no exact build installed on both, and every
# amd64 build of this file failed at the apk add. So the RUN takes the three
# at 1.37.0-r32 or later, as the web image does, and libcrypto3 and libssl3
# still at their exact version. What a floor gives up: the name no longer
# says which BusyBox build the image holds, and two machines can hold
# different builds under one name, each the one its first build found. The
# RUN prints what it took, and images.yml's job reads it back. To move every
# machine to a later build, raise the floor: the instruction changes, so the
# name moves.
#
# THE FLOOR AT 1.37.0-r35 (2026-12-21, for alpha.35; workplan 0119). Since
# the evening of 2026-12-20 both of Alpine's indexes serve 1.37.0-r35 of the
# three, which also carries Alpine's fixes for CVE-2026-38754 (r33) and
# CVE-2026-124747 (r35), and the image scan of alpha.34's commit (Security
# Scan run 50691309965) read no finding in this image. A floor at r32 took
# r35 only because the mirror served nothing older. So the floor is r35:
# every build carries those fixes, and an index that serves only r32 is
# refused at the add.
#
# THE RISK, taken as the pooler's build takes it. A build reaches Alpine's
# mirror as well as Docker Hub, once per machine and name, and a machine that
# cannot reach the mirror cannot build it: `up` stops at the build, before it
# touches the running container, with the RUN's message. Since 2026-12-21 the
# RUN takes nothing at one exact version, so a later build of BusyBox's
# three, which is all Alpine's mirror keeps once it has one, meets the floor;
# until then the day Alpine moved libcrypto3 or libssl3 past the version
# this file named, no machine without this name could build it. A machine
# that has the name is not touched. A failure shows first where the image is
# built afresh: the image scan's `nginx` leg (security-scan.yml), which then
# has no image to scan, writes no report and fails its run; and images.yml's
# `build (nginx, …)` on a pull request that touches deploy/. The remedy is a
# pull request that moves the versions in this file, which moves the name, or
# THE WAY OUT.
#
# THE WAY OUT is upstream's rebuild: this tag under a new digest, or a newer
# nginx, either one Dependabot's pull request (.github/dependabot.yml, this
# directory's own entry; the web image's base moves in the apps' entry). That
# pull request fails here until this file is read again: the RUN names the
# package the new base carries already. Take it out of the RUN, its list, its
# apk add, its after-check and the messages that name the three, and out of
# PINS in scripts/an-nginx-upstream-has-not-rebuilt.unit.test.ts (and out of
# FLOORED there), in one change, as libcrypto3 and libssl3 went on
# 2026-12-21 (UPSTREAM'S 1.31.11, above). Once the RUN names none,
# upstream's image carries all three, and the packages' RUN goes, with PINS
# and that guard's reading of it, and images.yml's check of the three. The
# build stays, for nginx's own user (AS NGINX'S OWN USER, above), as the web
# image's runtime stage does on the same base.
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
FROM nginx:1.31.11-alpine-slim@sha256:16e1ee2677b0d3bd86f318c5d92e53e77fd84ee60a51313f712b805367059865

# busybox, busybox-binsh and ssl_client 1.37.0-r35 or later (A FLOOR FOR
# BUSYBOX'S THREE, above), from Alpine's signed repository, and nothing else
# (WHAT IT IS, above).
RUN set -eu; \
    installed() { awk '/^P:/ { name = substr($0, 3) } /^V:/ { print name "=" substr($0, 3) }' /lib/apk/db/installed > /tmp/apk-listed; sort /tmp/apk-listed > "$1"; rm /tmp/apk-listed; }; \
    installed /tmp/apk-before; \
    for pin in busybox=1.37.0-r35 busybox-binsh=1.37.0-r35 ssl_client=1.37.0-r35; do \
      name="${pin%%=*}"; fixed="${pin#*=}"; \
      have="$(awk -F= -v name="$name" '$1 == name { print $2 }' /tmp/apk-before)"; \
      if [ -z "$have" ] || [ "$(apk version -t "$have" "$fixed")" != '<' ]; then \
        echo "The base's ${name} is '${have}', not older than ${fixed}: upstream's image carries that fix. Take ${name} out of this RUN, and the RUN itself once it names none (this file's header, THE WAY OUT)." >&2; \
        exit 1; \
      fi; \
    done; \
    apk add --no-cache 'busybox>=1.37.0-r35' 'busybox-binsh>=1.37.0-r35' 'ssl_client>=1.37.0-r35' || { \
      echo "Alpine's busybox, busybox-binsh and ssl_client 1.37.0-r35 or later could not be installed (the error above). If this machine cannot reach Alpine's mirror, dl-cdn.alpinelinux.org, let it and run the same command again. If it can, the mirror no longer serves those versions, and this checkout's site image can no longer be built: a machine that has the image keeps running it, and a pull request moves the versions deploy/compose/nginx/Dockerfile names (its header, THE RISK)." >&2; \
      exit 1; \
    }; \
    installed /tmp/apk-after; \
    added="$(awk 'NR == FNR { was[$0] = 1; next } !($0 in was) { printf "%s%s", sep, $0; sep = " " }' /tmp/apk-before /tmp/apk-after)"; \
    gone="$(awk 'NR == FNR { now[$0] = 1; next } !($0 in now) { sub(/=.*/, ""); printf "%s%s", sep, $0; sep = " " }' /tmp/apk-after /tmp/apk-before)"; \
    busybox="$(awk -F= '$1 == "busybox" { print $2 }' /tmp/apk-after)"; \
    busybox_binsh="$(awk -F= '$1 == "busybox-binsh" { print $2 }' /tmp/apk-after)"; \
    ssl_client="$(awk -F= '$1 == "ssl_client" { print $2 }' /tmp/apk-after)"; \
    rm /tmp/apk-before /tmp/apk-after; \
    below=''; \
    for took in "busybox=${busybox}" "busybox-binsh=${busybox_binsh}" "ssl_client=${ssl_client}"; do \
      now="${took#*=}"; \
      if [ -z "$now" ] || [ "$(apk version -t "$now" 1.37.0-r35)" = '<' ]; then below="${below} ${took}"; fi; \
    done; \
    if [ "$added" != "busybox-binsh=${busybox_binsh} busybox=${busybox} ssl_client=${ssl_client}" ] || [ "$gone" != 'busybox-binsh busybox ssl_client' ] || [ -n "$below" ]; then \
      echo "The install changed more than busybox, busybox-binsh and ssl_client, or left one of them below 1.37.0-r35. Installed: ${added}. Replaced or removed: ${gone}. Below 1.37.0-r35:${below:- none}." >&2; \
      exit 1; \
    fi; \
    echo "Taken from Alpine's mirror: ${added}"

# nginx as its own user, uid and gid 101, from its first process, and nothing
# else changed (this file's header, AS NGINX'S OWN USER).
RUN set -eu; \
    conf=/etc/nginx/nginx.conf; \
    for line in 'user  nginx;' 'pid        /run/nginx.pid;'; do \
      grep -qxF "$line" "$conf" || { echo "$conf has no line '$line': read deploy/compose/nginx/Dockerfile's header (AS NGINX'S OWN USER) again against this nginx" >&2; exit 1; }; \
    done; \
    sed -i -e '/^user  nginx;$/d' -e 's|^pid        /run/nginx\.pid;$|pid        /tmp/nginx.pid;|' "$conf"; \
    if grep -q '^user[[:space:]]' "$conf" || ! grep -qxF 'pid        /tmp/nginx.pid;' "$conf"; then echo "$conf still names a user, or no pid file in /tmp" >&2; exit 1; fi; \
    [ "$(id -u nginx):$(id -g nginx)" = 101:101 ] || { echo "the image's nginx is $(id -u nginx):$(id -g nginx), not 101:101" >&2; exit 1; }; \
    chown 101:101 /var/cache/nginx
USER 101:101
