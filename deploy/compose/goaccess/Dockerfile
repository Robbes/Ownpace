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
#      of its index. The pin taken on 2026-12-07 was 3.25.0: its index, read
#      that day through mirror.gcr.io at the digest Dependabot took from Docker
#      Hub, lists amd64 and arm64, and its arm64 layer's package database
#      carries musl 1.2.6-r7, openssl 3.5.10-r0, zlib 1.4-r0 and busybox
#      1.38.0-r9, each at or past its fix (CVE-2026-107891 in musl 1.2.6-r3,
#      CVE-2026-124709 in openssl 3.5.10-r0, CVE-2026-140044 in busybox
#      1.37.0-r32).
#      The pin is 3.25.1 since 2026-12-21 (Dependabot's #2419; Docker Hub
#      pushed its index, deacde40…, on 2026-12-16, amd64 and arm64 among its
#      platforms). The arm64 build of Dependabot's pull request, scanned on
#      2026-12-19 (Security Scan run 50486288181), removed libcrypto3 and
#      libssl3 3.5.10-r0, zlib 1.4-r0 and ssl_client 1.38.0-r9 from its run
#      stage (change 6), and the scan read no finding with a fix in what was
#      left but busybox and busybox-binsh 1.38.0-r9, one high each. That is
#      short of 1.38.0-r12, Alpine's fix for CVE-2026-124747: both were
#      accepted to 2027-01-02 (scripts/image-scan-accepted.json) until the
#      run stage took the fix on 2026-12-21 (change 7). No file in this
#      repository runs wget in this image, and site-visits.sh runs it with
#      no network.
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
#   7. busybox and busybox-binsh at 1.38.0-r12 or later, a floor (since
#      2026-12-21, workplan 0119). That is Alpine 3.25's build with its fix
#      for CVE-2026-124747, which the base's 1.38.0-r9 lacks. No file in this
#      repository runs wget in this image (change 1), and the two findings go
#      all the same, as the site's nginx's did: a finding nobody can reach
#      still hides the next one that somebody can. The run stage's first RUN,
#      as root while apk is still in the image, takes both from Alpine's
#      signed repository, the base's /etc/apk/repositories, at the floor or
#      any later build, as deploy/compose/nginx/Dockerfile takes BusyBox's
#      three (A FLOOR FOR BUSYBOX'S THREE there): site-visits.sh builds this
#      file at every run, and Alpine's mirror keeps only a package's newest
#      build. Not ssl_client, which change 6 removes; apk may move it with
#      busybox before then, so the RUN leaves it out of what it reads. The RUN
#      fails loudly
#        - before it installs, when the base's busybox or busybox-binsh is no
#          older than 1.38.0-r12. The base carries the fix then (a new Alpine
#          pin, which Dependabot offers), and THE WAY OUT is to delete the
#          RUN, its comment and this item, counting six changes again, and
#          goaccess's entry in BUILT in
#          scripts/a-fixable-high-nobody-handled.unit.test.ts;
#        - when apk cannot install the two at the floor, with a message of
#          its own after apk's that names the fix. Either the machine cannot
#          reach Alpine's mirror (dl-cdn.alpinelinux.org), and the same build
#          goes through once it can, or the mirror serves no build at the
#          floor for its platform: the build stops, and site-visits.sh with
#          it before it reads a log, until a pull request moves the floor or
#          the pin;
#        - after it installs, unless exactly those two changed, each to the
#          floor or later, and nothing else was installed, upgraded or
#          removed. It prints what it took.
#      Whether Alpine 3.25's aarch64 index serves 1.38.0-r12 is not assumed:
#      the pull request that made this change shows it, by its arm64 build
#      (script-images.yml) and its image scan of this image.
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
FROM alpine:3.25.1@sha256:deacde40308b959536d03736c06b3d40e090189155a25fe244ec5c606cf9dc2e AS builds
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
FROM alpine:3.25.1@sha256:deacde40308b959536d03736c06b3d40e090189155a25fe244ec5c606cf9dc2e
# Not upstream's: busybox and busybox-binsh 1.38.0-r12 or later, from Alpine's
# signed repository, and nothing else (the header's change 7). First in the
# stage and as root, while apk is still in the image; ssl_client is not read.
RUN set -eu; \
    installed() { awk '/^P:/ { name = substr($0, 3) } /^V:/ && name != "ssl_client" { print name "=" substr($0, 3) }' /lib/apk/db/installed > /tmp/apk-listed; sort /tmp/apk-listed > "$1"; rm /tmp/apk-listed; }; \
    installed /tmp/apk-before; \
    for pin in busybox=1.38.0-r12 busybox-binsh=1.38.0-r12; do \
      name="${pin%%=*}"; fixed="${pin#*=}"; \
      have="$(awk -F= -v name="$name" '$1 == name { print $2 }' /tmp/apk-before)"; \
      if [ -z "$have" ] || [ "$(apk version -t "$have" "$fixed")" != '<' ]; then \
        echo "The base's ${name} is '${have}', not older than ${fixed}: Alpine's image carries that fix. Take this RUN out (this file's header, change 7, THE WAY OUT)." >&2; \
        exit 1; \
      fi; \
    done; \
    apk add --no-cache 'busybox>=1.38.0-r12' 'busybox-binsh>=1.38.0-r12' || { \
      echo "Alpine's busybox and busybox-binsh 1.38.0-r12 or later could not be installed (the error above). If this machine cannot reach Alpine's mirror, dl-cdn.alpinelinux.org, let it and run the same command again. If it can, the mirror serves no build at that floor for this platform, and this checkout's GoAccess image cannot be built: a pull request moves the floor deploy/compose/goaccess/Dockerfile names, or its Alpine pin to a build that carries the fix (its header, change 7)." >&2; \
      exit 1; \
    }; \
    installed /tmp/apk-after; \
    added="$(awk 'NR == FNR { was[$0] = 1; next } !($0 in was) { printf "%s%s", sep, $0; sep = " " }' /tmp/apk-before /tmp/apk-after)"; \
    gone="$(awk 'NR == FNR { now[$0] = 1; next } !($0 in now) { sub(/=.*/, ""); printf "%s%s", sep, $0; sep = " " }' /tmp/apk-after /tmp/apk-before)"; \
    busybox="$(awk -F= '$1 == "busybox" { print $2 }' /tmp/apk-after)"; \
    busybox_binsh="$(awk -F= '$1 == "busybox-binsh" { print $2 }' /tmp/apk-after)"; \
    rm /tmp/apk-before /tmp/apk-after; \
    below=''; \
    for took in "busybox=${busybox}" "busybox-binsh=${busybox_binsh}"; do \
      now="${took#*=}"; \
      if [ -z "$now" ] || [ "$(apk version -t "$now" 1.38.0-r12)" = '<' ]; then below="${below} ${took}"; fi; \
    done; \
    if [ "$added" != "busybox-binsh=${busybox_binsh} busybox=${busybox}" ] || [ "$gone" != 'busybox-binsh busybox' ] || [ -n "$below" ]; then \
      echo "The install changed more than busybox and busybox-binsh, or left one of them below 1.38.0-r12. Installed: ${added}. Replaced or removed: ${gone}. Below 1.38.0-r12:${below:- none}." >&2; \
      exit 1; \
    fi; \
    echo "Taken from Alpine's mirror: ${added}"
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
