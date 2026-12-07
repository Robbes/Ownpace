// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The providers held to TLS 1.3 (workplan 0185 T2, ADR-0037 decision 5).
 *
 * The list is the rule, so this test lists it: a host added or dropped is a
 * change somebody reads here first. Every suffix was taken from a host the
 * code reaches; Apple, customers' own servers and everything else keep
 * Node's default floor, TLS 1.2.
 */
import { describe, expect, it } from 'vitest';
import {
  TLS_1_3_HOSTS,
  TlsOlderThanWeAccept,
  mergeTlsSeen,
  namedProviderOf,
  tlsBelowTheFloor,
  tlsFloorFor,
  tlsOlderThanWeAcceptIn,
  tlsVersionLabel,
} from './tls-floor-hosts.ts';

describe('the providers held to TLS 1.3 (workplan 0185 T2)', () => {
  it('are these hosts, as suffix rules, and no others', () => {
    expect(TLS_1_3_HOSTS.map(({ suffix, provider }) => `${provider} ${suffix}`)).toEqual([
      'Microsoft graph.microsoft.com',
      'Microsoft microsoftonline.com',
      'Google googleapis.com',
      'Google googleusercontent.com',
      'Google google.com',
      'Google gmail.com',
      'Google dns.google',
      'Dropbox dropboxapi.com',
      'Dropbox dropbox.com',
    ]);
  });

  it.each([
    ['graph.microsoft.com', 'Microsoft'],
    ['login.microsoftonline.com', 'Microsoft'],
    ['www.googleapis.com', 'Google'],
    ['oauth2.googleapis.com', 'Google'],
    ['apidata.googleusercontent.com', 'Google'],
    ['accounts.google.com', 'Google'],
    ['imap.gmail.com', 'Google'],
    ['dns.google', 'Google'],
    ['api.dropboxapi.com', 'Dropbox'],
    ['content.dropboxapi.com', 'Dropbox'],
    ['www.dropbox.com', 'Dropbox'],
    // A host as a URL or a resolver may spell it.
    ['GRAPH.Microsoft.COM', 'Microsoft'],
    ['imap.gmail.com.', 'Google'],
  ])('holds %s to TLS 1.3, as %s', (host, provider) => {
    expect(namedProviderOf(host)).toBe(provider);
  });

  it.each([
    // Exchange Online's IMAP and SMTP keep the default floor: nothing has read
    // either negotiate TLS 1.3 (tls-floor-hosts.ts says why).
    'outlook.office365.com',
    'smtp.office365.com',
    // Apple keeps the default floor, as the owner's choice named three.
    'imap.mail.me.com',
    'caldav.icloud.com',
    // Customers' own servers, and the sovereign targets.
    'caldav.soverin.net',
    'dav.example.com',
    'mail.example.org',
    // Only a whole label matches: a name that merely ends in the same letters
    // is somebody else's.
    'notgoogleapis.com',
    'mydropbox.com',
    'graph.microsoft.com.example.net',
    'microsoft.com',
    // An address is never a provider's name.
    '142.250.0.1',
    '[2a00:1450::1]',
    '',
  ])('leaves %s at the default floor', (host) => {
    expect(namedProviderOf(host)).toBeUndefined();
  });

  it('refuses in one sentence, in English and in Dutch, that names the provider and says nothing was sent', () => {
    const refusal = new TlsOlderThanWeAccept('Google', 'www.googleapis.com');
    expect(refusal.reason).toBe(
      "Google's connection is older than we accept (below TLS 1.3), so nothing was sent.",
    );
    expect(refusal.reasonNl).toBe(
      'De verbinding van Google is ouder dan wij accepteren (lager dan TLS 1.3), dus er is niets verzonden.',
    );
    expect(refusal.message).toBe(refusal.reason);
    expect(refusal.code).toBe('tls_older_than_we_accept');
    expect(refusal.host).toBe('www.googleapis.com');
  });

  it("is what OpenSSL's refusal of an older version becomes, at a named provider's host only", () => {
    const alert = Object.assign(new Error('tlsv1 alert protocol version'), {
      code: 'ERR_SSL_TLSV1_ALERT_PROTOCOL_VERSION',
    });
    const refusal = tlsBelowTheFloor('imap.gmail.com', alert);
    expect(refusal).toBeInstanceOf(TlsOlderThanWeAccept);
    expect(refusal?.provider).toBe('Google');
    expect(refusal?.cause).toBe(alert);
    expect(tlsBelowTheFloor('imap.gmail.com', Object.assign(new Error(), { code: 'ERR_SSL_UNSUPPORTED_PROTOCOL' })))
      .toBeInstanceOf(TlsOlderThanWeAccept);
    // Any other host keeps the failure as it was, and so does any other failure.
    expect(tlsBelowTheFloor('mail.example.org', alert)).toBeUndefined();
    expect(tlsBelowTheFloor('imap.gmail.com', Object.assign(new Error(), { code: 'CERT_HAS_EXPIRED' }))).toBeUndefined();
  });

  it('adds the floor to the TLS options of a client that opens its own socket, for a named provider only', () => {
    expect(tlsFloorFor('imap.gmail.com')).toEqual({ minVersion: 'TLSv1.3' });
    expect(tlsFloorFor('smtp.gmail.com')).toEqual({ minVersion: 'TLSv1.3' });
    expect(tlsFloorFor('outlook.office365.com')).toEqual({});
    expect(tlsFloorFor('smtp.office365.com')).toEqual({});
    expect(tlsFloorFor('imap.mail.me.com')).toEqual({});
  });

  it('is found under the errors that wrap it', () => {
    const refusal = new TlsOlderThanWeAccept('Dropbox', 'api.dropboxapi.com');
    const wrapped = new TypeError('fetch failed', { cause: new Error('token endpoint', { cause: refusal }) });
    expect(tlsOlderThanWeAcceptIn(wrapped)).toBe(refusal);
    expect(tlsOlderThanWeAcceptIn(new Error('fetch failed'))).toBeUndefined();
  });

  it("puts two parts of one Test's versions together, each host and version once", () => {
    expect(
      mergeTlsSeen(
        [{ host: 'oauth2.googleapis.com', version: 'TLSv1.3' }],
        [
          { host: 'oauth2.googleapis.com', version: 'TLSv1.3' },
          { host: 'apidata.googleusercontent.com', version: 'TLSv1.3' },
        ],
        undefined,
      ),
    ).toEqual([
      { host: 'oauth2.googleapis.com', version: 'TLSv1.3' },
      { host: 'apidata.googleusercontent.com', version: 'TLSv1.3' },
    ]);
  });

  it('says a version as people write it', () => {
    expect(tlsVersionLabel('TLSv1.3')).toBe('TLS 1.3');
    expect(tlsVersionLabel('TLSv1.2')).toBe('TLS 1.2');
    expect(tlsVersionLabel('TLSv1')).toBe('TLS 1.0');
    expect(tlsVersionLabel(null)).toBeNull();
  });
});
