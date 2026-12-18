# GoAccess 1.12 for the site's visit count (site-visits.sh), on an Alpine its
# distribution still supports (#1675, workplan 0152), as nobody.
#
# WHY IT IS BUILT HERE. Upstream's image, `allinurl/goaccess:1.12` and `latest`
# alike, is built on Alpine 3.20, past its end of life since 2026-04-01 (Trivy
# v0.76.1's table), and upstream's Dockerfile at `master` still says
# `FROM alpine:3.20` in both stages (read on 2026-10-25). Alpine's own package
# is GoAccess 1.10.2 on 3.24, and 1.12 only on edge. So this is upstream's own
# Dockerfile at the tag v1.12, with seven changes and no other:
#
#   1. Both stages start from a supported Alpine, by exact tag and the digest
#      of its index. The pin taken on 2026-12-07 is 3.25.0: its index, read
#      that day through mirror.gcr.io at the digest Dependabot took from Docker
#      Hub, lists amd64 and arm64, and its arm64 layer's package database
#      carries musl 1.2.6-r7, openssl 3.5.10-r0, zlib 1.4-r0 and busybox
#      1.38.0-r9, each at or past its fix (CVE-2026-107891 in musl 1.2.6-r3,
#      CVE-2026-124709 in openssl 3.5.10-r0, CVE-2026-140044 in busybox
#      1.37.0-r32). BusyBox's CVE-2026-124747, read on 2026-12-18, is fixed
#      in 1.38.0-r12, after this base: change 7.
#      Dependabot moves this pin, tag and digest together, a new Alpine line
#      included, in a pull request of its own (.github/dependabot.yml), and
#      that pull request builds this file (.github/workflows/script-images.yml).
#   2. The source is fetched by its commit, the one the tag v1.12 names
#      (github.com/allinurl/goaccess, ef3c4f3c), the source the script and the
#      privacy text were read at, instead of upstream's `COPY .` of a checkout.
#      git checks every object against that hash.
#   3. The run stage installs the libraries the binary loads and no more:
#      libintl, libmaxminddb-libs and libncursesw, with tzdata as upstream has
#      it (and libssl3 and libcrypto3 until 2026-12-01: change 6). Upstream's
#      `gettext-libs` is the gettext tools' own libraries (GoAccess loads only
#      libintl), its `openssl` is the command, and its `libmaxminddb` brings
#      curl and a weekly GeoIP download job on 3.24 (aports 3.24-stable,
#      main/libmaxminddb): nothing GoAccess runs. The stage ends by running
#      the binary once, so a missing library fails the build, not the daily
#      count.
#   4. The run stage ends as uid and gid 65534, nobody (since 2026-11-19,
#      workplan 0119), the user site-visits.sh runs it as anyway: a read-only
#      check of the repository read a last stage with no USER as one that runs
#      as root, and upstream's names none. The stage's run of the binary comes
#      after that line, so the build proves it starts as nobody.
#   5. `make -j"$(nproc)"`: the job count quoted, as ShellCheck asks
#      (SC2046); the same build.
#   6. No OpenSSL (since 2026-12-01, workplan 0119; the owner, that day: "Yes,
#      goaccess without OpenSSL"). GoAccess links OpenSSL only for a TLS
#      server of its own, the WebSocket server of --real-time-html (with
#      --ssl-cert and --ssl-key), which site-visits.sh never starts: it writes
#      one report, with no network. So the build stage takes no openssl-dev,
#      and configure runs without upstream's --with-openssl and its
#      `LIBS="$(pkg-config --libs openssl)"`. Alpine's base carries libcrypto3
#      and libssl3 all the same, for apk (apk-tools and libapk link them) and
#      for busybox's ssl_client, and the image scan read both at
#      CVE-2026-124709 on 2026-12-01 (Security Scan run 46677513045). So the
#      run stage ends, after its `apk add`s, by removing apk-tools,
#      libcrypto3 and libssl3, and with them what only they needed (libapk,
#      ssl_client, zlib and the CA bundle); the build fails if the package
#      database still lists any of them or is gone, if a file of OpenSSL's
#      libraries is left, or if the binary loads one. Nothing can install a
#      package in the image after that, and nothing needs to: a change is a
#      new build from this file.
#   7. BusyBox 1.38.0-r12 or later (since 2026-12-18, workplan 0119). The
#      base's busybox and busybox-binsh are 1.38.0-r9, which the image scan
#      read at CVE-2026-124747 that day, one high each, fixed in 1.38.0-r12
#      (Security Scan run 50339067599); Alpine's 3.25.1 of 2026-12-16 still
#      carries r9. So the run stage's first RUN takes the fix from Alpine's
#      signed repository, under the three-day floor's exception for a
#      security fix (docs/security-fix-fast-path.md, switch 2). A floor, not
#      an exact version: site-visits.sh builds this file on the machine that
#      counts, and Alpine's mirror keeps only a package's newest build, so an
#      exact version it had replaced would stop the count at its build. It
#      comes before anything that changes from one build to the next, so a
#      machine's build cache keeps it, and reads apk's own database:
#        - before, both must be older than 1.38.0-r12. A base that carries
#          the fix (a newer Alpine, which Dependabot offers) stops the build
#          there, and THE WAY OUT is to delete that RUN and this item;
#        - after, both must be 1.38.0-r12 or later.
#      ssl_client, BusyBox's third package in the base, goes with change 6.
#      Until then a build of this image needs Alpine's mirror
#      (dl-cdn.alpinelinux.org) as well as Docker Hub.
#
# The configure flags, the compiler, the volume, the port, the entrypoint and
# the command are upstream's, so GoAccess behaves as the 1.12 the script was
# written against. site-visits.sh runs the image as 65534:65534 too, with no
# network, read-only, with no capability.
#
# Built by site-visits.sh on the machine that counts (live's), as
# `localhost/goaccess:1.12`, a name no registry serves, and run with
# `--pull never`; by every pull request that changes this directory
# (script-images.yml); and by the weekly image scan (security-scan.yml), which
# builds it on an arm64 runner and scans what it built.

# Build stage
FROM alpine:3.25.0@sha256:69447917796609cfd4bc55d0e4989e311549510ca3c5ee4eb768e25dce5f78bc AS builds
RUN apk add --no-cache \
    autoconf \
    automake \
    build-base \
    clang \
    gettext-dev \
    git \
    libmaxminddb-dev \
    linux-headers \
    ncurses-dev \
    pkgconf \
    tzdata

# GoAccess v1.12
# The commit is named UPSTREAM_COMMIT, not after GoAccess: gitleaks'
# generic-api-key rule takes the `access` in that name for a key's, and the
# commit id for its value, so a bump of this line would fail its pull request
# (workplan 0163 D8).
ARG UPSTREAM_COMMIT=ef3c4f3c3e42b378e705fb3a1a5ef1c2e72e6348
WORKDIR /goaccess
RUN git init -q . \
    && git fetch -q --depth 1 https://github.com/allinurl/goaccess.git "$UPSTREAM_COMMIT" \
    && git checkout -q FETCH_HEAD \
    && test "$(git rev-parse HEAD)" = "$UPSTREAM_COMMIT" \
    && rm -rf .git
RUN autoreconf -fiv && rm -rf autom4te.cache
# Without OpenSSL (the header's change 6): no --with-openssl, and no LIBS for it.
RUN CC="clang" CFLAGS="-O3" ./configure --prefix=/usr --enable-utf8 --enable-geoip=mmdb
RUN make -j"$(nproc)" && make DESTDIR=/dist install
# Check dynamic dependencies
RUN ldd /dist/usr/bin/goaccess && echo "Dependencies checked"

# Runtime stage
FROM alpine:3.25.0@sha256:69447917796609cfd4bc55d0e4989e311549510ca3c5ee4eb768e25dce5f78bc
# Not upstream's: BusyBox 1.38.0-r12 or later (the header's change 7), first,
# so a machine's build cache keeps it. It runs as root, before the USER line
# below, and before change 6 takes apk away.
RUN set -eu; \
    installed() { awk -v want="$1" '$0 == "P:" want { found = 1; next } found && /^V:/ { print substr($0, 3); exit }' /lib/apk/db/installed; }; \
    for pkg in busybox busybox-binsh; do \
      was="$(installed "$pkg")"; \
      if [ -z "$was" ] || [ "$(apk version -t "$was" 1.38.0-r12)" != '<' ]; then echo "$pkg is '$was' in the base, not older than 1.38.0-r12: the base carries the fix, so this RUN goes (THE WAY OUT, the header's change 7)" >&2; exit 1; fi; \
    done; \
    apk add --no-cache 'busybox>=1.38.0-r12' 'busybox-binsh>=1.38.0-r12'; \
    for pkg in busybox busybox-binsh; do \
      now="$(installed "$pkg")"; \
      if [ -z "$now" ] || [ "$(apk version -t "$now" 1.38.0-r12)" = '<' ]; then echo "$pkg is '$now' after the add, older than 1.38.0-r12" >&2; exit 1; fi; \
      echo "$pkg $now"; \
    done
# The libraries the binary loads, and tzdata (the header's change 3).
RUN apk add --no-cache \
    libintl \
    libmaxminddb-libs \
    libncursesw \
    tzdata
# Copy GoAccess binary and assets
COPY --from=builds /dist/usr/bin/goaccess /usr/bin/goaccess
COPY --from=builds /dist/usr/share /usr/share
COPY --from=builds /usr/share/zoneinfo /usr/share/zoneinfo
# Not upstream's: no OpenSSL (the header's change 6). apk goes, and Alpine's
# libcrypto3 and libssl3 with it, with what only they needed; then the package
# database, the files and what the binary loads are read, so a leftover fails
# the build here. It runs as root, before the USER line below.
RUN set -eu; \
    apk del apk-tools libcrypto3 libssl3; \
    db=/lib/apk/db/installed; \
    [ -s "$db" ] || { echo "$db is gone or empty after the removal, and the image scan reads it for what the image carries" >&2; exit 1; }; \
    for pkg in apk-tools libapk libcrypto3 libssl3 ssl_client; do \
      if grep -qx "P:$pkg" "$db"; then echo "$pkg is still installed after the removal (this file's header, change 6)" >&2; exit 1; fi; \
    done; \
    if grep -q -e '^D:.*libcrypto' -e '^D:.*libssl' "$db"; then echo "a package still installed needs OpenSSL (this file's header, change 6)" >&2; exit 1; fi; \
    left="$(find / -xdev \( -name 'libcrypto.so*' -o -name 'libssl.so*' \) -print)"; \
    if [ -n "$left" ]; then echo "OpenSSL's libraries are still in the image: $left" >&2; exit 1; fi; \
    loads="$(ldd /usr/bin/goaccess)"; \
    case "$loads" in *libssl*|*libcrypto*) echo "GoAccess still loads OpenSSL: $loads" >&2; exit 1 ;; esac; \
    echo "No OpenSSL in the image. GoAccess loads:"; \
    echo "$loads"
# Not upstream's: nobody, from here on (the header's change 4).
USER 65534:65534
# Every library it needs is here: the loader refuses to start it otherwise.
RUN /usr/bin/goaccess --version
# Set up volume and port
VOLUME /var/www/goaccess
EXPOSE 7890
ENTRYPOINT ["/usr/bin/goaccess"]
CMD ["--help"]
