// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A PORT TYPED BESIDE A PUBLISHED HOST (workplan 0006 §AD, an outside,
 * read-only check read on 2026-12-20).
 *
 * For a kind that pins its server, a person's password goes only to the server
 * its provider publishes (`pinnedToPublished`, workplan 0174 §5.8, D3 (a)),
 * and a migration's own override is narrowed the same way
 * (`withoutUnpublishedHosts`). Their comments said more than they did:
 *
 * - **Apple.** "Apple publishes two DAV hosts, so its `host` is dropped and
 *   every reader falls back to this table per face." It was dropped only when
 *   it named none of Apple's three hosts: a typed `host: caldav.icloud.com`,
 *   or `mailHost` naming it, stayed with its typed port, and the readers prefer
 *   a stored value, so CardDAV or IMAP went to the wrong Apple host or port.
 *   A failed test, not a leak: every host was Apple's.
 * - **Every pinned kind.** A port was dropped only with its host, so a typed
 *   port stayed beside a published host. And a DAV address was checked by its
 *   host alone, so `http://sync.infomaniak.com/…` stayed, and sent the
 *   password as plain HTTP, though the transport keys beside it are dropped
 *   for exactly that.
 *
 * Now Apple keeps no address typed for it, so each face reads the table; no
 * typed port survives for a pinned kind; and a DAV address stays only on a
 * published host, over https, on port 443.
 */

import { describe, it, expect } from 'vitest';
import { pinnedToPublished, publishedEndpoint, withoutUnpublishedHosts } from './provider-endpoints.ts';

/** Every key a reader takes an address from, before it asks the table. */
const ADDRESS_KEYS = ['host', 'port', 'mailHost', 'mailPort', 'url', 'baseUrl', 'fileBaseUrl'];

describe("an Apple grant goes to Apple's published servers, whatever was typed", () => {
  it('a typed host and port, naming one of its hosts, are dropped — the finding', () => {
    const pinned = pinnedToPublished('apple', { host: 'caldav.icloud.com', port: 8443, user: 'anna' });

    for (const key of ADDRESS_KEYS) expect(pinned, key).not.toHaveProperty(key);
    expect(pinned).toEqual({ user: 'anna' });
  });

  it('a typed mail host naming its calendar host, with a port, is dropped, so mail reads the table', () => {
    const pinned = pinnedToPublished('apple', { mailHost: 'caldav.icloud.com', mailPort: 143 });

    expect(pinned).toEqual({});
    expect(publishedEndpoint('apple', 'email')).toEqual({ host: 'imap.mail.me.com', port: 993 });
  });

  it('a typed DAV address is dropped too: one address cannot serve its two DAV hosts', () => {
    expect(pinnedToPublished('apple', { url: 'https://caldav.icloud.com/' })).toEqual({});
    expect(publishedEndpoint('apple', 'calendar')).toEqual({ host: 'caldav.icloud.com' });
    expect(publishedEndpoint('apple', 'contact')).toEqual({ host: 'contacts.icloud.com' });
  });

  it("a migration's own override is narrowed the same way", () => {
    expect(withoutUnpublishedHosts('apple', { host: 'contacts.icloud.com', port: 8443, recentOnly: true })).toEqual({
      recentOnly: true,
    });
  });
});

describe('no typed port survives beside a published host', () => {
  it("an override's DAV port and mail port go, its published hosts stay", () => {
    const narrowed = withoutUnpublishedHosts('infomaniak', {
      host: 'sync.infomaniak.com',
      port: 8443,
      mailHost: 'mail.infomaniak.com',
      mailPort: 143,
    });

    expect(narrowed).toEqual({ host: 'sync.infomaniak.com', mailHost: 'mail.infomaniak.com' });
  });

  it('a port typed alone goes as well', () => {
    expect(withoutUnpublishedHosts('cirrux', { port: 8443, mailPort: 143 })).toEqual({});
  });

  it("the row a person's password is pinned on gets the published ports", () => {
    expect(pinnedToPublished('infomaniak', { host: 'sync.infomaniak.com', port: 8443 })).toEqual({
      host: 'sync.infomaniak.com',
      port: 443,
      mailHost: 'mail.infomaniak.com',
      mailPort: 993,
    });
  });
});

describe('a DAV address stays only over https, on port 443, on a published host', () => {
  it.each([
    ['plain http', 'http://sync.infomaniak.com/calendars/AB12345/'],
    ['another port', 'https://sync.infomaniak.com:8443/'],
    ['another host', 'https://dav.owner.example/calendars/AB12345/'],
  ])('%s is dropped', (_what, url) => {
    for (const key of ['url', 'baseUrl', 'fileBaseUrl']) {
      expect(withoutUnpublishedHosts('infomaniak', { [key]: url }), key).toEqual({});
      expect(pinnedToPublished('infomaniak', { [key]: url }), key).not.toHaveProperty(key);
    }
  });

  it.each([
    ['with its path', 'https://sync.infomaniak.com/calendars/AB12345/'],
    ['with port 443 written out', 'https://sync.infomaniak.com:443/calendars/AB12345/'],
  ])('a correct one is kept, %s', (_what, url) => {
    expect(withoutUnpublishedHosts('infomaniak', { url })).toEqual({ url });
    expect(pinnedToPublished('infomaniak', { url })).toMatchObject({ url });
  });

  it('a kind that pins no server keeps whatever was typed', () => {
    const typed = { url: 'http://dav.owner.example:8080/', port: 8080 };
    expect(withoutUnpublishedHosts('caldav', typed)).toEqual(typed);
    expect(pinnedToPublished('caldav', typed)).toEqual(typed);
  });
});
