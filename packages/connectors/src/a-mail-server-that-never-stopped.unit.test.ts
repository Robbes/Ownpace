// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MAIL SERVER THAT NEVER STOPPED (workplan 0136, 2026-12-23).
 *
 * A Test signs in to a mail server somebody typed and asks it what folders it
 * has. What that server sends back is its own choice, and imapflow, which
 * opens its own socket, read it all: up to 1 GB in one answer, and any number
 * of short lines.
 *
 * What this holds, against a mail server in this process:
 *
 * - in a process that holds answers to a size, a server that goes on is
 *   refused, however it does it: one line without an end, one literal of
 *   hundreds of megabytes, or short lines for ever;
 * - work that is ended closes the connection it still has open, at whatever
 *   moment: the greeting, the sign-in or the list;
 * - an ordinary mailbox is read as before, and a pass is not counted at all.
 */

import { createServer, type Server, type Socket } from 'node:net';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { whatHappened } from '@openmig/shared';
import { Allowance, holdAnswersToASize, withinAllowance } from '@openmig/shared/what-an-answer-may-take';
import { ImapFlowSource } from './imapflow-source.ts';

const KB = 1024;
const MB = 1024 * KB;

/** How the server answers, by the command; the rest is answered with OK. */
type Answers = Readonly<Record<string, (socket: Socket, tag: string) => void>>;
let answers: Answers = {};
let greets = true;

const open = new Set<Socket>();

/**
 * Send this for as long as the other side reads, or until it is far too much:
 * a limit that went missing then fails a case, and not the machine.
 */
function forever(socket: Socket, piece: string): void {
  let left = Math.ceil((64 * MB) / piece.length);
  const more = (): void => {
    while (!socket.destroyed) {
      if (left-- <= 0) return void socket.end();
      if (!socket.write(piece)) return void socket.once('drain', more);
    }
  };
  more();
}

function serve(socket: Socket): void {
  open.add(socket);
  socket.on('close', () => open.delete(socket));
  socket.on('error', () => {});
  socket.setEncoding('latin1');
  if (greets) socket.write('* OK [CAPABILITY IMAP4rev1 AUTH=PLAIN SASL-IR COMPRESS=DEFLATE] ready\r\n');
  let pending = '';
  socket.on('data', (chunk: string) => {
    pending += chunk;
    for (let end = pending.indexOf('\r\n'); end !== -1; end = pending.indexOf('\r\n')) {
      const [tag = '', verb = ''] = pending.slice(0, end).split(' ');
      pending = pending.slice(end + 2);
      asked.push(verb.toUpperCase());
      const own = answers[verb.toUpperCase()];
      if (own !== undefined) own(socket, tag);
      else {
        if (verb.toUpperCase() === 'LIST') socket.write('* LIST (\\HasNoChildren) "/" INBOX\r\n');
        // Offered, and then not done: this server only says what it is asked.
        socket.write(verb.toUpperCase() === 'COMPRESS' ? `${tag} NO not now\r\n` : `${tag} OK done\r\n`);
      }
    }
  });
}
let asked: string[] = [];

let server: Server;

beforeAll(async () => {
  server = createServer(serve);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
});
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

let stop: (() => void) | undefined;
/** As the managed API starts: every answer held to a size. */
const holding = (): void => void (stop = holdAnswersToASize());
afterEach(() => {
  stop?.();
  stop = undefined;
  answers = {};
  greets = true;
  asked = [];
  for (const socket of open) socket.destroy();
});

/** What a Test asks of a mail server: sign in, and say what folders there are. */
function folders(): Promise<string[]> {
  const { port } = server.address() as { port: number };
  const source = new ImapFlowSource({
    host: '127.0.0.1',
    port,
    tls: false,
    authType: 'LOGIN',
    auth: { user: 'ana', password: 'app-password' },
  });
  return source.listFolders().then((found) => found.map((folder) => folder.path));
}

const failureOf = (work: Promise<unknown>): Promise<Error & { code?: string }> =>
  work.then(
    (read) => expect.unreachable(`it was read: ${JSON.stringify(read)}`),
    (err: unknown) => err as Error & { code?: string },
  );
const allClosed = async (): Promise<void> => {
  await expect.poll(() => open.size, { timeout: 2_000 }).toBe(0);
};

describe('in a process that holds answers to a size, as the managed API does', () => {
  it.each<[string, Answers]>([
    ['a line without an end', { LIST: (socket) => forever(socket, 'a'.repeat(64 * KB)) }],
    [
      'a literal of 900 MB',
      { LIST: (socket) => (socket.write('* LIST (\\HasNoChildren) "/" {943718400}\r\n'), forever(socket, 'a'.repeat(64 * KB))) },
    ],
    [
      'short lines for ever',
      { LIST: (socket) => forever(socket, '* LIST (\\HasNoChildren) "/" INBOX\r\n'.repeat(500)) },
    ],
    ['a sign-in that is answered for ever', { AUTHENTICATE: (socket) => forever(socket, '* OK still\r\n'.repeat(500)) }],
  ])('%s is refused, and the connection is closed', async (_what, how) => {
    holding();
    answers = how;

    const failure = await failureOf(withinAllowance({ bytes: 2 * MB }, folders));

    expect(failure.code, failure.message).toBe('answer_too_large');
    expect(whatHappened(failure)).toEqual({ kind: 'tooLarge' });
    await allClosed();
  });

  it('an ordinary mailbox is read as before, without compression, which would hide what it unpacks to', async () => {
    holding();

    expect(await withinAllowance({ bytes: 8 * MB }, folders)).toEqual(['INBOX']);
    expect(asked).not.toContain('COMPRESS');
  });
});

describe('work that is ended', () => {
  it.each<[string, () => void]>([
    ['before the server says hello', () => void (greets = false)],
    ['at the sign-in', () => void (answers = { AUTHENTICATE: () => undefined })],
    ['at the list', () => void (answers = { LIST: () => undefined })],
  ])('closes the connection it still has open, and says it took too long: %s', async (_when, hangs) => {
    hangs();
    const allowance = new Allowance({ bytes: 8 * MB });
    const reading = failureOf(allowance.run(folders));
    await expect.poll(() => open.size).toBe(1);
    await new Promise((later) => setTimeout(later, 100));

    allowance.end();

    const failure = await reading;
    expect(failure.code, failure.message).toBe('ETIMEDOUT');
    expect(whatHappened(failure)).toEqual({ kind: 'unreachable' });
    await allClosed();
  });
});

it('a pass is not counted: it has no allowance, and imapflow’s own limits', async () => {
  answers = {
    LIST: (socket, tag) => {
      socket.write('* LIST (\\HasNoChildren) "/" INBOX\r\n');
      socket.write(`* OK ${'a'.repeat(3 * MB)}\r\n${tag} OK done\r\n`);
    },
  };

  expect(await folders()).toEqual(['INBOX']);
  expect(asked, 'and compression where the server has it').toContain('COMPRESS');
});
