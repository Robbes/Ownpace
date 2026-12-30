// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A CONNECTION'S TEST DOES NOT WALK THE TREE (2026-12-30).
 *
 * `WebdavFileSource.listFolders` goes through every folder of an account, a
 * request for each, because a pass copies what it names. A Test has a person
 * waiting, and the browser gives up after 30 seconds: the owner's whole Dropbox
 * showed that in September, when its Test asked for the whole tree too. So each
 * place that asks whether an account of files lets us in asks for its top alone,
 * and counts what stands there, as it did before the walk.
 *
 * Over a server that has a folder in every folder, so a walk shows at once.
 */

import * as http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { qualifyAccount } from './account-qualification.ts';
import { probeSourceConnection, probeTargetConnection } from './probe-connection.ts';

const DEEP = 'folder/'.repeat(6);
let asked: string[] = [];
let server: http.Server;
let base = '';

beforeAll(async () => {
  server = http.createServer((req, res) => {
    const path = (req.url ?? '/').replace(/\/?$/, '/');
    req.resume();
    const at = path.indexOf('/files/');
    if (at < 0 || req.method !== 'PROPFIND') {
      res.writeHead(404).end();
      return;
    }
    asked.push(path.slice(at));
    const row = (href: string) =>
      `<d:response><d:href>${href}</d:href><d:propstat><d:prop><d:resourcetype><d:collection/></d:resourcetype></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>`;
    const more = path.endsWith(DEEP) ? '' : row(`${path}folder/`);
    res.writeHead(207, { 'content-type': 'application/xml; charset=utf-8' });
    res.end(`<?xml version="1.0"?><d:multistatus xmlns:d="DAV:">${row(path)}${more}</d:multistatus>`);
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/remote.php/dav`;
});
afterAll(async () => {
  await new Promise<void>((done) => server.close(() => done()));
});
afterEach(() => {
  asked = [];
});

const LOGIN = { username: 'anna', password: 'fixture-not-a-password' };
const FILES = '/files/anna/';

describe('an account of files, asked whether it lets us in', () => {
  it('is asked for its top alone as an old account', async () => {
    const result = await probeSourceConnection('webdav', { host: '', url: `${base}${FILES}` }, LOGIN);
    expect(result).toMatchObject({ ok: true, outcome: { code: 'connected', count: 2, unit: 'folder' } });
    expect(asked).toEqual([FILES]);
  });

  it.each([
    ['webdav', `${FILES}`],
    ['nextcloud', ''],
  ] as const)('and as a new one: %s', async (kind, typed) => {
    const result = await probeTargetConnection(kind, { url: `${base}${typed || '/files/anna/'}` }, LOGIN);
    expect(result).toMatchObject({ ok: true });
    expect(asked).toEqual([FILES]);
  });

  it('and when what a login reaches is measured, face by face', async () => {
    const reach = await qualifyAccount('nextcloud', { url: base }, LOGIN);
    expect(reach?.domains.file).toMatchObject({ answer: 'yes', count: 2, unit: 'folder' });
    expect(asked).toEqual([FILES]);
  });
});
