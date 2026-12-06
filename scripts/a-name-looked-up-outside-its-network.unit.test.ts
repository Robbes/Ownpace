// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A NAME LOOKED UP OUTSIDE ITS NETWORK (workplan 0006 §AA; an outside
 * question of 2026-12-06, and the owner's yes for alpha.31 the same day).
 *
 * From 2026-07-20 until alpha.31, the self-host appliance's `compose.yml`
 * gave its `app` container a list of DNS servers: Docker's own address, then
 * Google's and Cloudflare's public resolvers. No comment and no decision
 * went with it. On a network of its own, a container asks Docker's embedded
 * resolver, which answers the stack's own names (`postgres`, `app`) and
 * passes every other name on, by default to the resolvers the machine itself
 * uses. A list in the compose file replaces those. So every other name the
 * appliance looked up, the migrations' own servers included, went to two
 * public resolvers outside the network the appliance runs on; a name only
 * that network knows (a NAS, `nextcloud.lan`) did not resolve; and on a
 * network that lets no DNS out but its own resolver's, nothing did.
 *
 * So this file holds:
 *
 * 1. No compose file in the repository names a DNS server, a search domain or
 *    a resolver option for any service (`dns`, `dns_search`, `dns_opt`). A
 *    container looks names up the way its machine does.
 * 2. Nothing under `deploy/` passes Docker a DNS server by flag either
 *    (`--dns`, `--dns-search`, `--dns-opt`, `--dns-option`).
 * 3. The control: the block that was there is found by the same rule, so the
 *    scan can fail.
 *
 * Not covered, and on purpose: on Finish's step 4 the appliance asks three
 * public resolvers over HTTPS for the MX records of the person's own, public
 * domain, to see what the rest of the world sees
 * (`packages/core/src/dns-verify-only.ts`, `packages/shared/src/finish-mx.ts`).
 * That asks about one public name, when the person asks for it.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');

/** A service-level key that sets name resolution: indented, then the key. */
const RESOLVER_KEY = /^[ \t]+(dns|dns_search|dns_opt)[ \t]*:/m;

/** Docker's flags for the same thing, on a command line. */
const RESOLVER_FLAG = /--dns(-search|-opt|-option)?(?=[\s=])/;

/** The block `deploy/selfhost/compose.yml` carried from 2026-07-20 until alpha.31. */
const THE_BLOCK_THAT_WAS = [
  '  app:',
  '    networks:',
  '      - selfhost',
  '    dns:',
  '      - 127.0.0.11',
  '      - 8.8.8.8',
  '      - 1.1.1.1',
].join('\n');

function tracked(...pathspecs: string[]): string[] {
  return execFileSync('git', ['ls-files', '--', ...pathspecs], { cwd: REPO, encoding: 'utf8' })
    .split('\n')
    .filter((file) => file !== '');
}

/** Every tracked YAML file outside the workflows that declares `services:` at its top level. */
function composeFiles(): string[] {
  return tracked('*.yml', '*.yaml')
    .filter((file) => !file.startsWith('.github/'))
    .filter((file) => /^services:[ \t]*$/m.test(readFileSync(join(REPO, file), 'utf8')));
}

describe('a name looked up outside its network (workplan 0006 §AA)', () => {
  it('finds the compose files, the appliance\'s among them', () => {
    const files = composeFiles();
    expect(files).toContain('deploy/selfhost/compose.yml');
    expect(files).toContain('deploy/compose/managed.yml');
    expect(files.length, 'fewer compose files than the scan can prove anything about').toBeGreaterThan(5);
  });

  it('names no DNS server, search domain or resolver option in any compose file', () => {
    const naming = composeFiles().filter((file) => RESOLVER_KEY.test(readFileSync(join(REPO, file), 'utf8')));
    expect(
      naming,
      'these compose files set name resolution for a service; names are looked up the way the machine does',
    ).toEqual([]);
  });

  it('passes Docker no DNS server by flag anywhere under deploy/', () => {
    const flagging = tracked('deploy/').filter((file) => RESOLVER_FLAG.test(readFileSync(join(REPO, file), 'utf8')));
    expect(flagging, 'these files hand Docker a DNS server on a command line').toEqual([]);
  });

  it('would have caught the block that was there (the control)', () => {
    expect(RESOLVER_KEY.test(THE_BLOCK_THAT_WAS)).toBe(true);
    expect(RESOLVER_FLAG.test('docker run --dns 8.8.8.8 app')).toBe(true);
    expect(RESOLVER_FLAG.test('docker run --dns=8.8.8.8 app')).toBe(true);
    expect(RESOLVER_KEY.test('services:\n  app:\n    networks:\n      - selfhost\n')).toBe(false);
  });
});
