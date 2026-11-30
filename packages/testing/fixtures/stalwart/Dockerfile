# The official Stalwart image with this directory's config.json baked in: the
# `stalwart-test-custom` image of 2026-07-05. Nothing here builds it any more:
# the integration tests (packages/testing/src/testcontainers-setup.ts) and
# setup-stalwart.sh start `stalwartlabs/stalwart` itself
# (docs/stalwart-integration-fix.md, "Verified Image"). It is one of the copies
# of the pin, which moves only by ADR-0022 ("Moving the pin"): the tag, with the
# digest of its index.
FROM stalwartlabs/stalwart:v1.2.2-alpine@sha256:d3ce3f1b3952efe54d9dd9494075d5e8069dcdb6d5ab20eefe98ba0323186d71
COPY config.json /etc/stalwart/config.json
# The image's own user, stalwart, by number: its config's `User`, uid and gid
# 2000 in its /etc/passwd (read at v1.1.1's digest on 2026-11-20, at
# v1.2.0-alpine's for linux/amd64 and linux/arm64 on 2026-11-23, and at
# v1.2.2-alpine's above, whose layer that makes the user is built by the same
# command, on 2026-11-30).
USER 2000:2000
