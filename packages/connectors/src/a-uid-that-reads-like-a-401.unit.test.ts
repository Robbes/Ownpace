// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A UID THAT READS LIKE A 401 (workplan 0006 §AD, an outside, read-only check
 * read on 2026-12-20).
 *
 * `isAuthError` decides whether the IMAP source refreshes its token and tries
 * once more. It read the refusal as `imapRefusalDetail` writes it, and that
 * sentence ends with the command imapflow sent: `(in answer to: UID FETCH
 * 14012 …)`. It matched `401` anywhere. So a NO to any command whose UIDs, or
 * whose mailbox name, held those three digits counted as a refused login, and
 * cost a token refresh and a second connection for an answer that would not
 * change. Nothing else followed from it: the answer never became a category
 * anyone was shown, and a refused login throws from `connect()`, before the
 * operation this retry guards, so reading less loses no refresh.
 *
 * It now reads what the server said, its NO or BAD line, and never the command
 * we sent; and it takes 401 only as a status (`status 401`, `HTTP/1.1 401`,
 * `"status":"401"`), never as digits inside a number.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { MailItem } from '@openmig/shared';

/** The error the fake's next `fetchOne` throws, then forgets. */
let failNextFetch: Error | null;
let connects: number;

vi.mock('imapflow', () => {
  class FakeImapFlow {
    mailbox: unknown = false;
    on(): void {}
    async connect(): Promise<void> {
      connects++;
    }
    async logout(): Promise<void> {}
    close(): void {}
    async getMailboxLock(path: string) {
      this.mailbox = { path, uidValidity: 7n, uidNext: 14013, exists: 1 };
      return { path, release: () => undefined };
    }
    async fetchOne(uid: string) {
      if (failNextFetch) {
        const failure = failNextFetch;
        failNextFetch = null;
        throw failure;
      }
      return { uid: Number(uid), source: Buffer.from('Message-ID: <m@dev.local>\r\n\r\nx') };
    }
  }
  return { ImapFlow: FakeImapFlow };
});

const { ImapFlowSource, isAuthError } = await import('./imapflow-source.ts');

/** A tagged NO or BAD the way imapflow throws one: a constant message, the facts on the object. */
function refusal(status: 'NO' | 'BAD', text: string, command?: string, code?: string): Error {
  const err = new Error('Command failed') as Error & Record<string, string>;
  err.responseStatus = status;
  err.responseText = text;
  if (command !== undefined) err.executedCommand = command;
  if (code !== undefined) err.serverResponseCode = code;
  return err;
}

beforeEach(() => {
  failNextFetch = null;
  connects = 0;
});

describe('what counts as a refused login', () => {
  it('not a NO to a UID FETCH whose UID holds 401 — the finding', () => {
    const answer = refusal(
      'NO',
      '[SERVERBUG] Internal error occurred. Refer to server log for more information.',
      'UID FETCH 14012 (UID BODY.PEEK[])',
    );
    expect(isAuthError(answer)).toBe(false);
  });

  it('not a NO to a command naming a mailbox that holds 401', () => {
    expect(isAuthError(refusal('NO', '[UNAVAILABLE] Mailbox is busy', 'SELECT "Archief/2401"'))).toBe(false);
  });

  it('not a count in the server’s own words', () => {
    expect(isAuthError(refusal('NO', '[OVERQUOTA] Mailbox is full: 4012 messages', 'APPEND "INBOX"'))).toBe(false);
  });

  it('not a number in a message of our own', () => {
    expect(isAuthError(new Error('Message not found: INBOX:14012'))).toBe(false);
  });

  it('still the response code the server sends for a token it stopped accepting', () => {
    const answer = refusal('NO', '[AUTHENTICATIONFAILED] Invalid credentials (Failure)', 'UID FETCH 14012 (UID BODY.PEEK[])');
    expect(isAuthError(answer)).toBe(true);
  });

  it('still a 401 written as a status', () => {
    expect(isAuthError(new Error('the token endpoint answered with status 401'))).toBe(true);
    expect(isAuthError(new Error('HTTP/1.1 401'))).toBe(true);
    expect(isAuthError(refusal('NO', '{"status":"401","schemes":"Bearer","scope":"https://mail.google.com/"}'))).toBe(true);
  });

  it('still every word it matched before', () => {
    for (const words of ['Authentication failed', 'Unauthorized', 'XOAUTH2 refused', 'Invalid token', 'Token expired']) {
      expect(isAuthError(refusal('NO', words)), words).toBe(true);
    }
  });
});

describe('the source refreshes its token only for a refused login', () => {
  function source(refreshes: { count: number }) {
    return new ImapFlowSource({
      host: 'imap.test',
      port: 993,
      tls: true,
      authType: 'XOAUTH2',
      auth: { user: 'source@dev.local' },
      tokenProvider: {
        getToken: async () => ({ accessToken: 'tok', expiresAt: new Date().toISOString() }),
        refresh: async () => {
          refreshes.count++;
          return { accessToken: 'tok2', expiresAt: new Date().toISOString() };
        },
      },
    } as unknown as ConstructorParameters<typeof ImapFlowSource>[0]);
  }

  const item = { folder: { path: 'INBOX', name: 'INBOX' }, sourceRef: 'INBOX:14012' } as unknown as MailItem;

  it('passes a NO to UID FETCH 14012 on as it is, with no refresh and no second connection', async () => {
    const refreshes = { count: 0 };
    failNextFetch = refusal('NO', '[SERVERBUG] Internal error occurred.', 'UID FETCH 14012 (UID BODY.PEEK[])');

    await expect(source(refreshes).fetch(item)).rejects.toThrow(/The IMAP server refused: NO \[SERVERBUG\]/);
    expect(refreshes.count).toBe(0);
    expect(connects).toBe(1);
  });

  it('refreshes once, and reads the message, when the NO says the token was refused', async () => {
    const refreshes = { count: 0 };
    failNextFetch = refusal('NO', '[AUTHENTICATIONFAILED] Invalid credentials (Failure)', 'UID FETCH 14012 (UID BODY.PEEK[])');

    const raw = await source(refreshes).fetch(item);

    expect(raw.rfc822.byteLength).toBeGreaterThan(0);
    expect(refreshes.count).toBe(1);
    expect(connects).toBe(2);
  });
});
