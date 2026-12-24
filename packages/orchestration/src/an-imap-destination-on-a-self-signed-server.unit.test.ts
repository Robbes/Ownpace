// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN IMAP DESTINATION ON A SELF-SIGNED SERVER, TESTED AS IT IS WRITTEN TO
 * (workplan 0174 T8).
 *
 * An `imap` destination row may say `tlsVerify: false`: a dev or demo server
 * with a self-signed certificate, opted out in writing (`ImapTlsVerifySetting`).
 * The pass's writer honours it (`buildImapDavTargetFrom` hands it on as
 * `rejectUnauthorized`). The probe did not: its IMAP branch built the mail
 * connection from `host`, `port`, `useSsl` and `user` only, so the test of the
 * same row verified the certificate the pass would not, and answered
 * `unreachable`. A grant link's password test is that probe (0174 §5.4), so
 * a person could never connect such a destination, and T8's integration case
 * for an IMAP destination on the Stalwart fixture could not pass.
 *
 * Held here: the probe's connection carries the row's `tlsVerify`, and a row
 * that says nothing keeps verification on (the connector's own `?? true`).
 *
 * AND MEASURED AS IT IS TESTED (2026-12-24). Beside its *Connected*, a Test
 * measures which data types the account has (`qualifyAccount`), over a mail
 * connection of its own, and that one left the row's `tlsVerify` out too. So a
 * development server with a self-signed certificate read *Connected* and, on
 * the next line, that its mail could not be measured. A provider's account
 * whose row names its mail server is measured with verification on whatever its
 * row says: the pass verifies there, and the setting is no part of such a row.
 */

import { describe, it, expect, vi, afterEach } from 'vitest';
import { ImapFlowSource } from '@openmig/connectors';
import { qualifyAccount } from './account-qualification.ts';
import { probeTargetConnection } from './probe-connection.ts';

/** Placeholders, never a real login. */
const CREDS = { username: 'someone@example.invalid', password: 'fixture-not-a-password' };

/** What the IMAP connection `opens` makes was built to do about the certificate. */
async function rejectUnauthorizedWhile(opens: () => Promise<void>): Promise<unknown> {
  let seen: unknown = 'not built';
  vi.spyOn(ImapFlowSource.prototype, 'listFolders').mockImplementation(async function (this: unknown) {
    seen = (this as { config: { rejectUnauthorized?: boolean } }).config.rejectUnauthorized;
    return [];
  });
  await opens();
  return seen;
}

/** The probe's: the *Connected* of a Test. */
const rejectUnauthorizedOf = (config: Record<string, unknown>): Promise<unknown> =>
  rejectUnauthorizedWhile(async () => {
    const result = await probeTargetConnection('imap', config, CREDS);
    expect(result.ok, JSON.stringify(result)).toBe(true);
  });

/** The measure's: what the account has, beside it. */
const measuredWith = (kind: string, config: Record<string, unknown>): Promise<unknown> =>
  rejectUnauthorizedWhile(async () => {
    const measured = await qualifyAccount(kind, config, CREDS);
    expect(measured?.domains.mail.answer, JSON.stringify(measured?.domains.mail)).toBe('yes');
  });

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('the probe of an imap destination reads the row’s tlsVerify', () => {
  it('does not verify a certificate the row opted out of verifying, as the pass does not', async () => {
    const config = { type: 'imap-dav', host: 'imap.example.invalid', port: 993, user: CREDS.username, tlsVerify: false };
    expect(await rejectUnauthorizedOf(config)).toBe(false);
  });

  it('leaves verification to the connector’s default when the row says nothing', async () => {
    const config = { type: 'imap-dav', host: 'imap.example.invalid', port: 993, user: CREDS.username };
    expect(await rejectUnauthorizedOf(config)).toBeUndefined();
  });
});

describe('the measure of an imap account reads the row’s tlsVerify, as the probe beside it does', () => {
  const row = { type: 'imap-oauth2', host: 'imap.example.invalid', port: 993, user: CREDS.username };

  it.each([
    ['opted out', { ...row, tlsVerify: false }, false],
    ['said to verify', { ...row, tlsVerify: true }, true],
    ['said nothing', row, undefined],
    // Not a boolean is not the setting: verification stays on.
    ['said it as a word', { ...row, tlsVerify: 'false' }, undefined],
  ])('%s: both connections do the same about the certificate', async (_said, config, expected) => {
    expect(await rejectUnauthorizedOf(config)).toBe(expected);
    expect(await measuredWith('imap', config)).toBe(expected);
  });

  it('a provider’s account is measured with verification on whatever its row says, as its pass is', async () => {
    // Every DAV address of the row is refused at once, so only its mail is reached.
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })));
    const soverin = { host: 'dav.example.invalid', mailHost: 'imap.example.invalid', tlsVerify: false };
    expect(await measuredWith('soverin', soverin)).toBeUndefined();
  });
});
