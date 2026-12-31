// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT COUNTS AS AN ACCOUNT'S SERVER BEING AWAY (2026-12-30; workplan 0030 T2).
 *
 * The module says why the words do not tell. Each case here is an error as a
 * library or one of our own clients throws it, and what stands beside each
 * group is what it must not be taken for: a server that was there and said no,
 * one that somebody has to act for, and a number in a name.
 */

import { describe, it, expect } from 'vitest';
import { serverWasAway } from './a-server-that-was-away.ts';
import { ANSWER_TOO_LARGE, HOST_INSIDE_OUR_NETWORK, RemoteRefusal } from './remote-refusal.ts';

const coded = (message: string, code: string) => Object.assign(new Error(message), { code });
/** What `fetch` throws for a request that got no answer: its own words, and why under them. */
const fetchFailed = (cause?: unknown) => new TypeError('fetch failed', cause === undefined ? undefined : { cause });

describe('no answer at all', () => {
  it.each([
    'ECONNREFUSED',
    'ECONNRESET',
    'ENOTFOUND',
    'EAI_AGAIN',
    'ETIMEDOUT',
    'EHOSTUNREACH',
    'ENETUNREACH',
    'UND_ERR_CONNECT_TIMEOUT',
    'UND_ERR_HEADERS_TIMEOUT',
    'UND_ERR_SOCKET',
  ])('is one, by the code under fetch’s words: %s', (code) => {
    expect(serverWasAway(fetchFailed(coded('under it', code)))).toBe(true);
  });

  it('is one with nothing under it, or wrapped in a sentence of ours', () => {
    expect(serverWasAway(fetchFailed())).toBe(true);
    expect(serverWasAway(new Error('Google did not renew the sign-in', { cause: fetchFailed(coded('x', 'ENOTFOUND')) }))).toBe(true);
    expect(serverWasAway(new Error('the request took too long', { cause: new DOMException('aborted', 'TimeoutError') }))).toBe(true);
  });

  it.each([
    ['Socket is already closed', 'NoConnection'],
    ['Connection closed', 'EConnectionClosed'],
    ['Unexpected close', 'ClosedAfterConnectTLS'],
    ['Failed to establish connection in required time', 'CONNECT_TIMEOUT'],
    ['Failed to receive greeting from server in required time', 'GREETING_TIMEOUT'],
    ['Socket timeout', 'ETIMEOUT'],
  ])('is one as imapflow says it: %s', (words, code) => {
    expect(serverWasAway(coded(words, code))).toBe(true);
  });

  it.each([
    ['a certificate that ran out, which somebody has to renew', fetchFailed(coded('certificate has expired', 'CERT_HAS_EXPIRED'))],
    ['a host inside our own network, which we refused', fetchFailed(coded('no', HOST_INSIDE_OUR_NETWORK))],
    ['an answer larger than we read', coded('too large', ANSWER_TOO_LARGE)],
    ['a mistake in our own code', new TypeError("Cannot read properties of undefined (reading 'id')")],
    ['something nobody knows', new Error('the frobnicator declined to frobnicate')],
    ['no error at all', undefined],
    ['a word', 'fetch failed'],
  ])('is not one: %s', (_what, thrown) => {
    expect(serverWasAway(thrown)).toBe(false);
  });
});

describe('an answer that says so', () => {
  it.each([
    'MKCALENDAR failed for calendars/anna/work/ with status 503: Sabre\\DAV\\Exception\\ServiceUnavailable — System in maintenance mode.',
    'PROPFIND failed with status 502: Bad Gateway',
    'PUT failed for a.txt with status 504: Gateway Time-out',
    'MKCOL failed for Work with status 521: web server is down',
    'MKCOL failed for Work with status 522: ',
    'MKCOL failed for Work with status 523: ',
    'MKCOL failed for Work with status 524: ',
    'Email/get failed: HTTP 503 - Service Unavailable',
    'The server answered MKCOL with 503: ',
    'Drive API 502 for files.list',
    'Google refused the token request (503): Service Unavailable',
    'Graph mail: counting messages failed: 503 - Service Unavailable',
  ])('is one, wherever our clients put the status: %s', (words) => {
    expect(serverWasAway(new Error(words))).toBe(true);
  });

  it('is one by the status on the error, or under a sentence that has none', () => {
    expect(serverWasAway(new RemoteRefusal('The calendar server did not answer as expected', { protocol: 'dav', status: 503 }))).toBe(true);
    expect(serverWasAway(new Error('could not list it', { cause: Object.assign(new Error('no'), { status: 502 }) }))).toBe(true);
  });

  it('is one as a mail server says that a part of it is down, for a sign-in too', () => {
    const words = 'NO [UNAVAILABLE] Temporary authentication failure.';
    expect(serverWasAway(new RemoteRefusal(`The IMAP server refused: ${words}`, { protocol: 'imap', providerWords: words }))).toBe(true);
    expect(serverWasAway(Object.assign(new Error('Command failed'), { serverResponseCode: 'UNAVAILABLE' }))).toBe(true);
  });

  it.each([
    'PUT failed for a.txt with status 500: Internal Server Error',
    'PUT failed for a.txt with status 507: Insufficient Storage',
    'MKCOL failed for Work with status 403: Forbidden',
    'PROPFIND failed with status 429: Too Many Requests',
    'MKCOL failed for Work with status 520: ',
    'Google refused the token request (400): invalid_grant',
  ])('is not one that answered something else: %s', (words) => {
    expect(serverWasAway(new Error(words))).toBe(false);
  });

  it.each([
    'MKCOL failed for scans/503 with status 403: Forbidden',
    'PUT failed for "scan (503).pdf" with status 415: ',
    'could not read "scan (503).pdf" from the old account',
    'copied 503 files, and one was left',
    'invoice 502 could not be read',
  ])('is not a number in a name, or a count: %s', (words) => {
    expect(serverWasAway(new Error(words))).toBe(false);
  });

  it('is not one where the server answered, and only what came after it got none', () => {
    const lookedFurther = new Error('MKCALENDAR failed with status 404: . Looking for this account’s own calendars failed too', {
      cause: fetchFailed(),
    });
    expect(serverWasAway(lookedFurther)).toBe(false);
  });

  it('is not one as a mail server that refuses the sign-in, or that has a fault of its own', () => {
    for (const words of ['NO [AUTHENTICATIONFAILED] Authentication failed.', 'NO [SERVERBUG] Internal error occurred.']) {
      expect(serverWasAway(new RemoteRefusal(`The IMAP server refused: ${words}`, { protocol: 'imap', providerWords: words }))).toBe(false);
    }
  });
});
