// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A FULL MAILBOX THAT SAID ONLY *COMMAND FAILED* (2026-12-23).
 *
 * imapflow throws `Command failed` for every NO there is, and keeps what the
 * server said beside it. The reading side unpacks it (`imapRefusalDetail`);
 * the writing side passed the bare words on. So a destination with no room
 * left, `NO [OVERQUOTA] Quota exceeded (mailbox for user is full)`, reached the
 * failures as *Command failed*, filed `unknown`, whose remedy is to send it to
 * us.
 *
 * A sign-in refused during a pass was lost the same way, on both sides: the
 * reading side unpacked the server's text and left out its response code, which
 * imapflow keeps apart and which is the one word that says what it is. So an
 * account whose password was changed read `unknown` and not `auth_expired`.
 *
 * The errors here are imapflow's own, from an IMAP server in this process that
 * refuses every APPEND and CREATE, or the sign-in, with a line of the test's
 * choosing, and are read as the ledger reads a failure.
 */

import { createServer, type Server, type Socket } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  classifyFailure,
  isAboutOneFolder,
  loggableWords,
  RemoteRefusal,
  statedFailureCategoryOf,
  type MailFolder,
  type RawMessage,
} from '@openmig/shared';
import { ImapFlowDavMailTarget } from './imapflow-dav-target.ts';
import { ImapFlowSource } from './imapflow-source.ts';

/** RFC 5530 §3's code, with Dovecot's default words for it. */
const FULL = 'NO [OVERQUOTA] Quota exceeded (mailbox for user is full)';
/** Not an answer: the server closes the connection instead of giving one. */
const HANGS_UP = '';

let answer = FULL;
let signIn = 'OK in';

/** Enough of IMAP to sign in, open an empty mailbox, and refuse a write with `answer`. */
function serve(socket: Socket): void {
  const say = (line: string): void => void socket.write(`${line}\r\n`);
  socket.setEncoding('latin1');
  socket.on('error', () => {});
  say('* OK [CAPABILITY IMAP4rev1 AUTH=PLAIN SASL-IR UIDPLUS] ready');
  let pending = '';
  socket.on('data', (chunk: string) => {
    pending += chunk;
    for (let end = pending.indexOf('\r\n'); end !== -1; end = pending.indexOf('\r\n')) {
      const [tag, verb = ''] = pending.slice(0, end).split(' ');
      pending = pending.slice(end + 2);
      switch (verb.toUpperCase()) {
        case 'AUTHENTICATE':
          say(`${tag} ${signIn}`);
          continue;
        case 'LIST':
          say('* LIST (\\HasNoChildren) "/" INBOX');
          break;
        case 'SELECT':
          say('* FLAGS (\\Seen)');
          say('* 0 EXISTS');
          say('* OK [UIDVALIDITY 7] ok');
          say('* OK [UIDNEXT 1] ok');
          break;
        case 'APPEND':
        case 'CREATE':
          if (answer === HANGS_UP) socket.destroy();
          else say(`${tag} ${answer}`);
          continue;
        case 'LOGOUT':
          say('* BYE');
          break;
      }
      say(`${tag} OK done`);
    }
  });
}

let server: Server;
let port: number;
let target: ImapFlowDavMailTarget;

beforeAll(async () => {
  server = createServer(serve);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  ({ port } = server.address() as { port: number });
  target = new ImapFlowDavMailTarget({ host: '127.0.0.1', port, tls: false, username: 'ana', password: 'app-password' });
});

afterAll(async () => {
  await target.disconnect();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

const MESSAGE = {
  item: {
    messageId: '<a@example.org>',
    folder: { path: 'INBOX', name: 'INBOX', specialUse: 'inbox' },
    keywords: ['$seen'],
    receivedAt: '2026-12-01T09:00:00Z',
    sourceRef: '1',
  },
  rfc822: new TextEncoder().encode('Message-ID: <a@example.org>\r\nSubject: s\r\n\r\nHello.\r\n'),
} as RawMessage;
const WORK = { path: 'Work', name: 'Work', specialUse: 'normal' } as MailFolder;

async function refusalOf(write: () => Promise<unknown>): Promise<Error> {
  const failure: unknown = await write().then(
    () => undefined,
    (err: unknown) => err,
  );
  expect(failure, 'the write went through').toBeInstanceOf(Error);
  return failure as Error;
}

const filedAs = (failure: Error, side: 'source' | 'target' = 'target') =>
  classifyFailure(failure.message, side, statedFailureCategoryOf(failure));

describe('a write the mail server refused', () => {
  it.each([
    ['a message', () => target.upsertEmail('INBOX', MESSAGE, ['$seen'])],
    ['a new folder', () => target.ensureMailbox(WORK)],
  ])('%s, for want of room: says so, and is filed as a destination that is full', async (_what, write) => {
    answer = FULL;

    const failure = await refusalOf(write);

    expect(failure.message).toBe(`The IMAP server refused: ${FULL}`);
    expect(filedAs(failure)).toBe('target_full');
  });

  it.each([
    ['NO [CANNOT] Invalid mailbox name: Work', 'target_refused'],
    ['NO [LIMIT] Maximum number of mailboxes reached', 'target_refused'],
    [FULL, 'target_full'],
  ])('a new folder, with %s: an answer about that folder, which the pass leaves out', async (said, category) => {
    answer = said;

    const failure = await refusalOf(() => target.ensureMailbox(WORK));

    expect(isAboutOneFolder(failure)).toBe(true);
    expect(filedAs(failure)).toBe(category);
    expect(loggableWords(failure)).not.toContain('Work');
  });

  it.each(['NO [UNAVAILABLE] Backend is down', 'NO [SERVERBUG] Internal error occurred'])(
    'a new folder, with %s: the server’s own trouble, which three in a row end the pass for',
    async (said) => {
      answer = said;

      expect(isAboutOneFolder(await refusalOf(() => target.ensureMailbox(WORK)))).toBe(false);
    },
  );

  it('a new folder, on a connection that was lost: no answer at all, so not one about that folder', async () => {
    answer = HANGS_UP;
    const cutOff = new ImapFlowDavMailTarget({ host: '127.0.0.1', port, tls: false, username: 'ana', password: 'app-password' });

    const failure = await refusalOf(() => cutOff.ensureMailbox(WORK));
    await cutOff.disconnect();

    expect(failure).not.toBeInstanceOf(RemoteRefusal);
    expect(isAboutOneFolder(failure)).toBe(false);
  });

  it('for a limit on traffic, in the same code: a limit that comes back by itself', async () => {
    answer = 'NO [OVERQUOTA] Account exceeded command or bandwidth limits. (Failure)';

    expect(filedAs(await refusalOf(() => target.upsertEmail('INBOX', MESSAGE, ['$seen'])))).toBe('quota_exceeded');
  });

  it('for anything else keeps the server’s words, which the screen shows under *unknown*', async () => {
    answer = 'NO [CANNOT] The message has no From line';

    const failure = await refusalOf(() => target.upsertEmail('INBOX', MESSAGE, ['$seen']));

    expect(failure.message).toBe('The IMAP server refused: NO [CANNOT] The message has no From line');
    expect(filedAs(failure)).toBe('unknown');
  });
});

describe('a sign-in the mail server refused, during a pass', () => {
  const account = () => ({ host: '127.0.0.1', port, tls: false });

  it.each([
    [
      'at the destination',
      'target' as const,
      () => new ImapFlowDavMailTarget({ ...account(), username: 'ana', password: 'changed since' }).ensureMailbox(WORK),
    ],
    [
      'at the old account',
      'source' as const,
      () =>
        new ImapFlowSource({
          ...account(),
          authType: 'LOGIN',
          auth: { user: 'ana', password: 'changed since' },
        }).listFolders(),
    ],
  ])('%s is a connection to renew', async (_what, side, open) => {
    signIn = 'NO [AUTHENTICATIONFAILED] Invalid credentials (Failure)';
    try {
      const failure = await refusalOf(open);

      expect(failure.message).toContain('The IMAP server refused: NO [AUTHENTICATIONFAILED] Invalid credentials (Failure)');
      expect(filedAs(failure, side)).toBe('auth_expired');
    } finally {
      signIn = 'OK in';
    }
  });
});
