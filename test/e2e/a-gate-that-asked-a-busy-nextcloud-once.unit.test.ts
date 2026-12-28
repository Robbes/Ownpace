// Copyright 2026 The Ownpace authors (Apache-2.0)
//
// A GATE THAT ASKED A BUSY NEXTCLOUD ONCE.
//
// The end-to-end gates read and write their own Nextcloud while the appliance's
// pass writes to it. That Nextcloud runs on SQLite, a single-writer database,
// and under two writers it answers `500 … database is locked` for a moment.
// The scripts that seed and trash it have retried that answer since 2026-08-14
// (`dav-retry.mjs`). On 2026-12-28 a PUT of the owner-flows gate met it, the
// gate failed for a reason that had nothing to do with the product, and that
// gate's requests went behind the retry. Twenty-eight more requests, in ten
// files, still asked once.
//
// They go through `nextcloudFetch` (`apply-deletion-lib.ts`) now, and the seed
// script through `davFetch` itself. This file holds the rule for the whole
// directory, so that the next gate cannot ask once without failing here:
//
//   - a bare `fetch(` in `test/e2e` is a request to the appliance, which is
//     never retried because its answer is what a gate is for;
//   - or it is one of the read-only requests to Microsoft Graph in
//     `o365-scenario.ts`, which is not a Nextcloud;
//   - or it is the retry's own request.
//
// Anything else is refused by name.

import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { nextcloudFetch } from './apply-deletion-lib.ts';

const HERE = dirname(fileURLToPath(import.meta.url));

/** Every file of the gates, but not their unit tests. */
const FILES = readdirSync(HERE)
  .filter((name) => /\.(ts|mjs)$/.test(name) && !name.endsWith('.unit.test.ts'))
  .sort();

/** What a bare `fetch(` may be given first, and whose address that is. */
const TO_THE_APPLIANCE = [/^`\$\{BASE_URL\}/, /^`\$\{BASE\}/, /^`\$\{APPLIANCE\}/, /^STATUS_URL\b/, /^DELETIONS_URL\b/];
const TO_MICROSOFT_GRAPH = /^`\$\{this\.baseUrl\}/;
const THE_RETRY_ITSELF = /^url, init\)/;

/** Each bare `fetch(` of a source, as its line and the start of what it is given. */
function bareFetches(source: string): Array<{ line: number; given: string }> {
  const found: Array<{ line: number; given: string }> = [];
  // A comment may name `fetch(`; only code asks.
  const code = source
    .split('\n')
    .map((l) => (/^\s*(\/\/|\*|\/\*)/.test(l) ? '' : l))
    .join('\n');
  for (const match of code.matchAll(/(?<![A-Za-z0-9_.$])fetch\(\s*([^\n]{0,60})/g)) {
    found.push({ line: code.slice(0, match.index).split('\n').length, given: match[1]! });
  }
  return found;
}

function allowed(file: string, given: string): boolean {
  if (TO_THE_APPLIANCE.some((address) => address.test(given))) return true;
  if (file === 'o365-scenario.ts' && TO_MICROSOFT_GRAPH.test(given)) return true;
  if (file === 'dav-retry.mjs' && THE_RETRY_ITSELF.test(given)) return true;
  return false;
}

describe('a request to the gates’ own Nextcloud is never made bare', () => {
  it('reads the gates’ files, the libraries and the scripts among them', () => {
    expect(FILES).toContain('apply-deletion-lib.ts');
    expect(FILES).toContain('owner-flows-lib.ts');
    expect(FILES).toContain('seed-address-change-source.mjs');
    expect(FILES).toContain('selfhost-verification.e2e.test.ts');
    expect(FILES.length).toBeGreaterThan(20);
  });

  it('every bare fetch( is to the appliance, to Microsoft Graph, or the retry’s own', () => {
    const refused: string[] = [];
    for (const file of FILES) {
      for (const { line, given } of bareFetches(readFileSync(join(HERE, file), 'utf8'))) {
        if (!allowed(file, given)) refused.push(`${file}:${line}: fetch(${given}`);
      }
    }
    expect(
      refused,
      'a request to the gates’ Nextcloud goes through nextcloudFetch (apply-deletion-lib.ts), or davFetch in a script',
    ).toEqual([]);
  });

  it('finds a bare fetch( where one is, on one line or with its address on the next', () => {
    const found = bareFetches(
      [
        'const a = await fetch(`${NEXTCLOUD_URL}/remote.php/dav/files/x`, { headers });',
        'const b = await fetch(',
        '  `${BASE_URL}/status`,',
        ');',
        '// a comment that says fetch(url) asks nothing',
        'const c = await nextcloudFetch(url, init);',
        'const d = await davFetch(url, init);',
        'const e = await fetch(url, { method: "PUT" });',
      ].join('\n'),
    );
    expect(found.map((f) => f.line)).toEqual([1, 2, 8]);
    expect(allowed('a-gate.e2e.test.ts', found[0]!.given)).toBe(false);
    expect(allowed('a-gate.e2e.test.ts', found[1]!.given)).toBe(true);
    expect(allowed('a-gate.e2e.test.ts', found[2]!.given)).toBe(false);
    // Graph's address is Graph's in the one file that reads Microsoft, and nowhere else.
    expect(allowed('o365-scenario.ts', '`${this.baseUrl}/me`, {')).toBe(true);
    expect(allowed('a-gate.e2e.test.ts', '`${this.baseUrl}/me`, {')).toBe(false);
  });
});

describe('nextcloudFetch, when the Nextcloud is busy for a moment', () => {
  const servers: http.Server[] = [];

  afterEach(() => {
    for (const server of servers.splice(0)) server.close();
  });

  /** A server that answers `statuses` in order, the last one from then on, and counts what it was asked. */
  async function answering(statuses: number[]): Promise<{ url: string; asked: () => number }> {
    let asked = 0;
    const server = http.createServer((_req, res) => {
      const status = statuses[Math.min(asked, statuses.length - 1)]!;
      asked += 1;
      res.writeHead(status, { 'Content-Type': 'application/xml' });
      res.end(status >= 500 ? '<s:message>General error: 5 database is locked</s:message>' : '');
    });
    servers.push(server);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/remote.php/dav/files/x`, asked: () => asked };
  }

  it('asks again after "database is locked", and gives the caller the answer that came then', async () => {
    const nextcloud = await answering([500, 201]);
    const response = await nextcloudFetch(nextcloud.url, { method: 'MKCOL' });
    expect(response.status).toBe(201);
    expect(nextcloud.asked()).toBe(2);
  });

  it('gives a 404 back at once: what a gate proves by an absence is not asked twice', async () => {
    const nextcloud = await answering([404]);
    const response = await nextcloudFetch(nextcloud.url);
    expect(response.status).toBe(404);
    expect(nextcloud.asked()).toBe(1);
  });
});
