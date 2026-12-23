// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A LOGIN THE SERVER REFUSED, TOLD FROM EVERY OTHER FAILURE (workplan 0174
 * §5.4, the owner's D4 of 2026-11-25, T3).
 *
 * A person's grant link counts a try only when the server refused the
 * credentials; a down server, a certificate, a 404 at the owner's DAV
 * address or a timeout must never count, or the person is locked out for
 * somebody else's fault. The probe marks the one case (`refusedLogin`), read
 * from the error itself, never from a message's words.
 *
 * A MEMBER'S OWN TEST READS THE SAME MARK (2026-12-23). It carried the mark
 * and no screen of a member's read it: a password the server turned down read
 * as *"The server answered 401: …"* or *"The mail server answered: NO
 * [AUTHENTICATIONFAILED] …"*, while the link's page said it plainly. So a data
 * type refused for its sign-in carries the mark as the headline does, and a
 * JMAP server's 401 says our sentence before the status.
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import { loginWasRefused, REFUSED_LOGIN, RemoteRefusal } from '@openmig/shared';
import { qualifyAccount } from './account-qualification.ts';
import { probeTargetConnection } from './probe-connection.ts';

/** imapflow's LOGIN refusal, as `commands/login.js` sets it, wrapped as the IMAP source wraps it. */
function imapLoginRefused(): Error {
  const raw = Object.assign(new Error('Command failed'), {
    responseStatus: 'NO',
    responseText: 'Invalid credentials',
    serverResponseCode: 'AUTHENTICATIONFAILED',
    authenticationFailed: true,
  });
  return new RemoteRefusal('The IMAP server refused: NO Invalid credentials', { protocol: 'imap' }, { cause: raw });
}

describe('loginWasRefused', () => {
  it('is yes for an IMAP NO to LOGIN, and for a 401 from a DAV or JMAP server', () => {
    expect(loginWasRefused(imapLoginRefused())).toBe(true);
    expect(loginWasRefused(new RemoteRefusal('PROPFIND failed with status 401', { protocol: 'dav', status: 401 }))).toBe(true);
    expect(loginWasRefused(new RemoteRefusal('session 401', { protocol: 'jmap', status: 401 }))).toBe(true);
    // The response code alone, as an older imapflow sets it.
    expect(loginWasRefused(Object.assign(new Error('Command failed'), { serverResponseCode: 'AUTHENTICATIONFAILED' }))).toBe(true);
  });

  it('is no for everything that is not the server judging the credentials', () => {
    expect(loginWasRefused(Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' }))).toBe(false);
    expect(loginWasRefused(Object.assign(new Error('self-signed certificate'), { code: 'DEPTH_ZERO_SELF_SIGNED_CERT' }))).toBe(false);
    expect(loginWasRefused(new RemoteRefusal('PROPFIND failed with status 404', { protocol: 'dav', status: 404 }))).toBe(false);
    expect(loginWasRefused(new RemoteRefusal('PROPFIND failed with status 403', { protocol: 'dav', status: 403 }))).toBe(false);
    // A server that says the words, without the code: not judged from words.
    expect(loginWasRefused(new Error('authentication failed somewhere in a page'))).toBe(false);
    // A NO to some other command than LOGIN carries no such mark.
    const select = Object.assign(new Error('Command failed'), { responseStatus: 'NO', responseText: '[NONEXISTENT] Unknown Mailbox' });
    expect(loginWasRefused(new RemoteRefusal('The IMAP server refused', { protocol: 'imap' }, { cause: select }))).toBe(false);
    expect(loginWasRefused(undefined)).toBe(false);
    expect(loginWasRefused('401')).toBe(false);
  });
});

describe('a member’s own Test carries the mark too', () => {
  afterEach(() => vi.unstubAllGlobals());

  const CREDS = { username: 'anna@example.org', password: 'mistyped' };
  const DAV = { baseUrl: 'https://dav.example.org/remote.php/dav' };

  it('on every data type a typed DAV address refused with 401, and on none it answered 500', async () => {
    for (const [status, refused] of [[401, true], [500, undefined]] as const) {
      vi.stubGlobal('fetch', async () => new Response('', { status }));
      const q = await qualifyAccount('caldav', DAV, CREDS);
      for (const face of [q?.domains.calendar, q?.domains.task, q?.domains.contact, q?.domains.file]) {
        expect(face?.said).toEqual({ kind: 'answered', protocol: 'dav', status });
        expect(face?.refusedLogin, `after a ${status}`).toBe(refused);
      }
    }
  });

  it('on mail alone, where the mailbox has a login of its own and only that one is wrong', async () => {
    vi.stubGlobal('fetch', async () => new Response('', { status: 500 }));
    const mailRefusing = (failure: Error) => ({
      imapListable: () => ({
        listFolders: async () => {
          throw failure;
        },
      }),
    });
    const typed = { ...DAV, mailHost: 'imap.example.org' };
    const wrong = await qualifyAccount('soverin', typed, CREDS, mailRefusing(imapLoginRefused()));
    expect(wrong?.domains.mail.refusedLogin).toBe(true);
    expect(wrong?.domains.calendar.refusedLogin).toBeUndefined();

    const down = await qualifyAccount(
      'soverin',
      typed,
      CREDS,
      mailRefusing(Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' })),
    );
    expect(down?.domains.mail.refusedLogin, 'a server that is down judged no password').toBeUndefined();
  });

  it('a JMAP server’s 401 says ours first, then the status; any other status does not say it', async () => {
    const answered = async (status: number) => {
      vi.stubGlobal('fetch', async () => new Response('', { status }));
      const result = await probeTargetConnection('jmap', { baseUrl: 'https://mail.example.org' }, CREDS);
      if (result.ok) throw new Error('a refusal answered as a pass');
      return result;
    };
    const refused = await answered(401);
    expect(refused.refusedLogin).toBe(true);
    expect(refused.reason).toBe(
      `${REFUSED_LOGIN.en} The JMAP session document at https://mail.example.org/.well-known/jmap answered 401.`,
    );
    const missing = await answered(404);
    expect(missing.refusedLogin).toBeUndefined();
    expect(missing.reason).toBe(
      'The JMAP session document at https://mail.example.org/.well-known/jmap answered 404. Check the target host and port.',
    );
  });
});
