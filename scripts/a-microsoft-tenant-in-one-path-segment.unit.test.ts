// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MICROSOFT TENANT IS ONE PART OF MICROSOFT'S SIGN-IN ADDRESS, NEVER MORE
 * (workplan 0178, after the code scan).
 *
 * The address a token is asked at is built from a tenant id that comes from
 * outside the code: the Microsoft 365 connection an organisation saved, an
 * appliance's mapping file, the worker's command line. Ten places wrote it into
 * `https://login.microsoftonline.com/${tenant}/…` as it was, so a tenant with a
 * `/`, `?` or `#` in it reached further than its own part of the path. The host
 * could not move, since it is written before the first `/`, but the path and
 * the query could, and the request carries this stack's client credentials. A
 * dot segment (`.` or `..`) was worse, since a URL parser climbs it.
 *
 * Now every one of them asks `@openmig/shared` (`microsoftTokenEndpoint`,
 * `microsoftAuthority`), which writes the tenant URL-encoded, as one segment,
 * and refuses an empty tenant or a dot segment. A GUID, a domain name or
 * `common` is written exactly as before, so nothing that worked changes.
 *
 * This holds both halves: the helpers keep any tenant in one segment on
 * Microsoft's host, and no source file but theirs builds a Microsoft sign-in
 * address from a value, except the one place that compares a token's issuer
 * with a tenant it has already held to a GUID.
 */

import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  microsoftAuthEndpoint,
  microsoftAuthority,
  microsoftTokenEndpoint,
} from '../packages/shared/src/microsoft-scopes.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const HOST = 'login.microsoftonline.com';

/** A Microsoft sign-in address written with a value in it: a template literal that interpolates after the host. */
const BUILT_FROM_A_VALUE = /login\.microsoftonline\.com\/\$\{/;

/**
 * The places that may, each with why. A comparison asks nothing of anybody:
 * this one holds `c.tid` to a GUID on the line before it.
 */
const ALLOWED: Readonly<Record<string, string>> = {
  'apps/api/src/routes/migrations/microsoft-signed-in-account.ts':
    "compares a token's issuer with its own `tid`, which the line above holds to a GUID; nothing is asked at that address",
};

/** The shipped TypeScript sources, without their tests. */
function sources(): string[] {
  // `:(glob)`, so that `**/` matches no directory too: without it, a file
  // directly under `src/` (the appliance's `index.ts`) is not listed.
  const out = execFileSync('git', ['ls-files', '-z', '--', ':(glob)apps/*/src/**/*.ts', ':(glob)apps/*/src/**/*.tsx', ':(glob)packages/*/src/**/*.ts'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  return out
    .split('\0')
    .filter((f) => f !== '' && !/\.test\.tsx?$/.test(f) && !f.includes('/test/'));
}

describe('a Microsoft tenant, written into the address a token is asked at', () => {
  it.each([
    ['a GUID', '72f988bf-86f1-41af-91ab-2d7cd011db47'],
    ['a domain name', 'contoso.onmicrosoft.com'],
    ['common', 'common'],
  ])('is written as it was for %s', (_what, tenant) => {
    expect(microsoftTokenEndpoint(tenant)).toBe(`https://${HOST}/${tenant}/oauth2/v2.0/token`);
    expect(microsoftAuthEndpoint(tenant)).toBe(`https://${HOST}/${tenant}/oauth2/v2.0/authorize`);
    expect(microsoftAuthority(tenant)).toBe(`https://${HOST}/${tenant}`);
  });

  it.each([
    ['a path of its own', 'evil.example/oauth2/v2.0/token'],
    ['a query', 'contoso.onmicrosoft.com?x=1'],
    ['a fragment', 'contoso.onmicrosoft.com#x'],
    ['a climb written out', '../../common'],
    ['an at sign', 'user@evil.example'],
    ['a backslash', 'a\\b'],
    ['an encoded dot segment', '%2e%2e'],
  ])('stays one segment of the path, on Microsoft’s host, with %s', (_what, tenant) => {
    for (const address of [microsoftTokenEndpoint(tenant), microsoftAuthEndpoint(tenant), `${microsoftAuthority(tenant)}/v2.0`]) {
      const url = new URL(address);
      expect(url.host).toBe(HOST);
      expect(url.search).toBe('');
      expect(url.hash).toBe('');
      const segments = url.pathname.split('/');
      expect(decodeURIComponent(segments[1]!)).toBe(tenant);
    }
    expect(new URL(microsoftTokenEndpoint(tenant)).pathname.split('/').slice(2)).toEqual(['oauth2', 'v2.0', 'token']);
  });

  it.each([
    ['empty', ''],
    ['a dot segment', '.'],
    ['a climb', '..'],
  ])('is refused when it is %s, which no URL keeps as a segment', (_what, tenant) => {
    expect(() => microsoftTokenEndpoint(tenant)).toThrow(/Microsoft tenant/);
    expect(() => microsoftAuthEndpoint(tenant)).toThrow(/Microsoft tenant/);
    expect(() => microsoftAuthority(tenant)).toThrow(/Microsoft tenant/);
  });
});

describe('no shipped source builds a Microsoft sign-in address from a value but the helpers', () => {
  it('finds every such line in the places that say why', () => {
    const found: string[] = [];
    for (const file of sources()) {
      const lines = readFileSync(join(ROOT, file), 'utf8').split('\n');
      lines.forEach((line, i) => {
        if (BUILT_FROM_A_VALUE.test(line) && !(file in ALLOWED)) found.push(`${file}:${i + 1}`);
      });
    }
    expect(found, 'build it with microsoftTokenEndpoint or microsoftAuthority from @openmig/shared').toEqual([]);
  });

  it('keeps each allowed place, so the list is not a hiding place', () => {
    for (const [file, why] of Object.entries(ALLOWED)) {
      expect(why.length, file).toBeGreaterThan(40);
      expect(readFileSync(join(ROOT, file), 'utf8'), file).toMatch(BUILT_FROM_A_VALUE);
    }
  });
});
