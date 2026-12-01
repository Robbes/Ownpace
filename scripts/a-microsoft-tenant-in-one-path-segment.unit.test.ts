// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MICROSOFT TENANT IS ONE PART OF MICROSOFT'S SIGN-IN ADDRESS, NEVER MORE
 * (workplan 0178, after the code scan), AND ONLY IN ONE OF ITS THREE FORMS
 * (alpha.27, the owner's "1 yes" of 2026-12-01).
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
 * `microsoftAuthority`), which writes the tenant URL-encoded, as one segment.
 * Since alpha.27 it also takes a tenant only in a form Microsoft itself takes,
 * ignoring case: a GUID, a domain name, or `common`, `organizations` or
 * `consumers`. Anything else is refused with one sentence that names the three
 * forms (`MICROSOFT_TENANT_FORMS`), the sentence every door that keeps a tenant
 * refuses with too (`a-microsoft-tenant-at-every-door`). A GUID, a domain name
 * or `common` is written exactly as before, so nothing that worked changes.
 *
 * This holds both halves: the helpers keep any tenant they accept in one
 * segment on Microsoft's host and refuse the rest, and no source file but
 * theirs builds a Microsoft sign-in address from a value, except the one place
 * that compares a token's issuer with a tenant it has already held to a GUID.
 */

import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  MICROSOFT_TENANT_FORMS,
  isMicrosoftTenant,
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

/** What Microsoft takes as a tenant, each written into the address as it is. */
const ACCEPTED: ReadonlyArray<readonly [string, string]> = [
  ['a GUID', '72f988bf-86f1-41af-91ab-2d7cd011db47'],
  ['a GUID in capitals', '72F988BF-86F1-41AF-91AB-2D7CD011DB47'],
  ['a domain name', 'contoso.onmicrosoft.com'],
  ['a domain name of two labels', 'contoso.nl'],
  ['a domain name with a hyphen and a digit', 'my-org2.example.com'],
  ['a domain name in capitals', 'Contoso.OnMicrosoft.com'],
  ['a domain name in its ASCII form', 'xn--bcher-kva.example'],
  ['a domain name with a numeric label before the last', '123.example'],
  ['a label of 63 characters', `${'a'.repeat(63)}.example`],
  ['a name of 253 characters', `${'a'.repeat(63)}.${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(61)}`],
  ['common', 'common'],
  ['organizations', 'organizations'],
  ['consumers', 'consumers'],
  ['common in capitals', 'Common'],
  ['organizations in capitals', 'ORGANIZATIONS'],
];

/** What is none of the three forms, and is refused before any address is built. */
const REFUSED: ReadonlyArray<readonly [string, string]> = [
  ['empty', ''],
  ['a dot segment', '.'],
  ['a climb', '..'],
  ['a path of its own', 'evil.example/oauth2/v2.0/token'],
  ['a query', 'contoso.onmicrosoft.com?x=1'],
  ['a fragment', 'contoso.onmicrosoft.com#x'],
  ['a climb written out', '../../common'],
  ['an at sign', 'user@evil.example'],
  ['a backslash', 'a\\b'],
  ['an encoded dot segment', '%2e%2e'],
  ['an encoded slash', 'contoso%2Fevil.example'],
  ['one label alone', 'contoso'],
  ['a name with a hyphen in it but one label', 'contoso-tenant'],
  ['an empty label', 'contoso..example'],
  ['a dot at the end', 'contoso.example.'],
  ['a dot at the start', '.contoso.example'],
  ['a label that starts with a hyphen', '-contoso.example'],
  ['a label that ends with a hyphen', 'contoso-.example'],
  ['a label of 64 characters', `${'a'.repeat(64)}.example`],
  ['a name of 254 characters', `${'a'.repeat(63)}.${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(62)}`],
  ['an underscore', 'con_toso.example'],
  ['a space before it', ' contoso.onmicrosoft.com'],
  ['a space after it', 'contoso.onmicrosoft.com '],
  ['a line break after it', 'contoso.onmicrosoft.com\n'],
  ['letters outside ASCII', 'bücher.example'],
  ['a long s that Unicode folds to an s', 'con\u017Fumers'],
  ['a Kelvin sign that Unicode folds to a k', 'wor\u212A.example'],
  ['a GUID with braces', '{72f988bf-86f1-41af-91ab-2d7cd011db47}'],
  ['a GUID one character short', '72f988bf-86f1-41af-91ab-2d7cd011db4'],
  ['a GUID with a letter past f', '72f988bf-86f1-41af-91ab-2d7cd011db4g'],
  ['common with more after it', 'common/oauth2'],
  ['a word Microsoft does not take', 'everyone'],
  ['an IPv4 address', '10.0.0.1'],
  ['a name whose last label is all digits', 'contoso.123'],
];

describe('a Microsoft tenant, written into the address a token is asked at', () => {
  it.each(ACCEPTED)('is written as it was for %s', (_what, tenant) => {
    expect(isMicrosoftTenant(tenant)).toBe(true);
    expect(microsoftTokenEndpoint(tenant)).toBe(`https://${HOST}/${tenant}/oauth2/v2.0/token`);
    expect(microsoftAuthEndpoint(tenant)).toBe(`https://${HOST}/${tenant}/oauth2/v2.0/authorize`);
    expect(microsoftAuthority(tenant)).toBe(`https://${HOST}/${tenant}`);
  });

  it.each(ACCEPTED)('stays one segment of the path, on Microsoft’s host, for %s', (_what, tenant) => {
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

  it.each(REFUSED)('is refused when it is %s, with the sentence that names the three forms', (_what, tenant) => {
    expect(isMicrosoftTenant(tenant)).toBe(false);
    for (const build of [microsoftTokenEndpoint, microsoftAuthEndpoint, microsoftAuthority]) {
      expect(() => build(tenant)).toThrow(MICROSOFT_TENANT_FORMS);
    }
  });

  it('names the three forms in one sentence, and never the value it refused', () => {
    expect(MICROSOFT_TENANT_FORMS).toMatch(/GUID/);
    expect(MICROSOFT_TENANT_FORMS).toMatch(/domain name/);
    expect(MICROSOFT_TENANT_FORMS).toMatch(/"common", "organizations" or "consumers"/);
    expect(MICROSOFT_TENANT_FORMS.match(/[.!?](\s|$)/g)).toHaveLength(1);
    try {
      microsoftTokenEndpoint('a-secret-looking-value/x');
      expect.unreachable('a malformed tenant was accepted');
    } catch (err) {
      expect((err as Error).message).not.toContain('a-secret-looking-value');
    }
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
