// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN ADDRESS THE MAIL LIBRARY REFUSES (workplan 0119; nodemailer 11).
 *
 * Until its release 11 the mail library repaired an address that was no
 * address: text after it, two addresses in one entry, an address inside
 * quotes. A repaired entry could name another mailbox than it looked like,
 * which is what its releases 10.6.8 to 10.6.11 kept mending. Since 11.0.0
 * (2026-12-22) it refuses such an entry instead. A message with a sender that
 * is no address, or with no recipient that is one, fails, and a message with
 * some good recipients goes to those alone.
 *
 * `smtp-transport.ts` is the one place the product hands that library an
 * address: the sender from `NOTIFY_FROM`, the recipients, and for a problem
 * report the reporter as Reply-To. So before the product took release 11,
 * the forms it hands over were tried against it, through the transport
 * itself and a mail server of this test's own that writes down what arrived:
 *
 *  - the two forms the settings file names for the sender, a bare address
 *    and a name in quotes before an address in angle brackets, arrive as the
 *    same envelope sender they did;
 *  - every recipient of a list gets its own RCPT, in order, and a reporter
 *    stands in Reply-To;
 *  - an entry that is no address gets no mail, and nothing is made of it. The
 *    good recipients beside it still get theirs;
 *  - a sender that is no address, or a list with no address in it, fails the
 *    send before anything is said to the server.
 *
 * ONE ENTRY IS ONE ADDRESS (the owner, 2026-12-29). Release 11 still read an
 * entry handed over as text. A comma or a semicolon inside it was a list, and
 * both addresses got the message. A name before an address in angle brackets
 * was that address, and so was an address after a colon. Until that day the
 * transport handed each entry on as it got it, and this file showed what
 * happened, so that nobody had to guess. Now the transport hands an entry
 * over as an address and nothing else, and only when it is one: an entry of
 * any of those forms gets no mail. A bare name with no `@` is held back by the
 * transport itself, because the library, handed an address that way, would
 * offer it to the mail server as a mailbox. A Reply-To is held to the same.
 *
 * A RECIPIENT THAT GOT NO MESSAGE IS SAID. The send resolves when one
 * recipient took the message, and what it reports as left out was read by
 * nobody: by the library, for an entry that is no address, or by the server,
 * for a mailbox it does not know. The transport writes one line in the log,
 * with counts and no address. The last block holds it.
 */

import net from 'node:net';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { log } from '@openmig/shared';
import { smtpTransport } from './smtp-transport.ts';

/** One message as the server took it down. */
interface Arrived {
  readonly from: string;
  readonly to: string[];
  readonly headers: string;
}

const servers: net.Server[] = [];

afterEach(() => {
  for (const server of servers.splice(0)) server.close();
  vi.restoreAllMocks();
});

/**
 * A mail server that writes down the envelope and the headers. It accepts
 * every recipient but the ones `unknown` names, which it refuses as a server
 * refuses a mailbox it does not know. It offers no STARTTLS and asks for no
 * login, as a catcher does.
 */
async function catcher(
  unknown: (address: string) => boolean = () => false,
): Promise<{ port: number; arrived: Arrived[]; said: string[] }> {
  const arrived: Arrived[] = [];
  const said: string[] = [];
  const server = net.createServer((socket) => {
    let buffer = '';
    let inData = false;
    let from = '';
    let to: string[] = [];
    let data = '';
    const answer = (line: string): void => void socket.write(`${line}\r\n`);
    answer('220 catcher.test ESMTP');
    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      for (;;) {
        if (inData) {
          const end = buffer.indexOf('\r\n.\r\n');
          if (end === -1) return;
          data = buffer.slice(0, end);
          buffer = buffer.slice(end + 5);
          inData = false;
          arrived.push({ from, to, headers: data.split('\r\n\r\n')[0] ?? '' });
          from = '';
          to = [];
          answer('250 taken');
          continue;
        }
        const eol = buffer.indexOf('\r\n');
        if (eol === -1) return;
        const line = buffer.slice(0, eol);
        buffer = buffer.slice(eol + 2);
        said.push(line);
        const command = line.toUpperCase();
        if (command.startsWith('EHLO') || command.startsWith('HELO')) answer('250 catcher.test');
        else if (command.startsWith('MAIL FROM:')) {
          from = /<([^>]*)>/.exec(line)?.[1] ?? '';
          answer('250 sender ok');
        } else if (command.startsWith('RCPT TO:')) {
          const address = /<([^>]*)>/.exec(line)?.[1] ?? '';
          if (unknown(address)) answer('550 5.1.1 no such mailbox');
          else {
            to.push(address);
            answer('250 recipient ok');
          }
        } else if (command === 'DATA') {
          inData = true;
          answer('354 go on');
        } else if (command === 'QUIT') {
          answer('221 bye');
          socket.end();
        } else answer('250 ok');
      }
    });
    socket.on('error', () => undefined);
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { port: (server.address() as AddressInfo).port, arrived, said };
}

const MESSAGE = { subject: 'Ownpace — een migratie wacht op u', body: 'Open de app om te zien wat u kunt doen.' } as const;

/** The transport the product builds, to the catcher. */
const transportTo = (port: number) => smtpTransport({ host: '127.0.0.1', port, secure: false });

/** One header of a message, unfolded. */
function header(headers: string, name: string): string | undefined {
  const unfolded = headers.replace(/\r\n[ \t]+/g, ' ');
  return new RegExp(`^${name}: (.*)$`, 'im').exec(unfolded)?.[1];
}

describe('the forms the product hands the mail library, as they arrive', () => {
  it('a bare sender and one recipient: the envelope is those two addresses', async () => {
    const server = await catcher();
    await transportTo(server.port)({ ...MESSAGE, from: 'ownpace@ownpace.example', to: ['owner@example.org'] });
    expect(server.arrived).toHaveLength(1);
    expect(server.arrived[0]).toMatchObject({ from: 'ownpace@ownpace.example', to: ['owner@example.org'] });
    expect(header(server.arrived[0]!.headers, 'To')).toBe('owner@example.org');
  });

  it('the sender form the settings file names, a name in quotes before the address, keeps its envelope sender and its name', async () => {
    const server = await catcher();
    await transportTo(server.port)({
      ...MESSAGE,
      from: '"Ownpace [no-reply]" <no-reply@ownpace.example>',
      to: ['owner@example.org'],
    });
    expect(server.arrived[0]?.from).toBe('no-reply@ownpace.example');
    expect(header(server.arrived[0]!.headers, 'From')).toBe('"Ownpace [no-reply]" <no-reply@ownpace.example>');
  });

  it('every recipient of a list gets a RCPT of its own, in order', async () => {
    const server = await catcher();
    const to = ['owner@example.org', 'admin@example.org', 'second.admin@example.net'];
    await transportTo(server.port)({ ...MESSAGE, from: 'ownpace@ownpace.example', to });
    expect(server.arrived[0]?.to).toEqual(to);
  });

  it('a problem report’s reporter stands in Reply-To, and is no recipient', async () => {
    const server = await catcher();
    await transportTo(server.port)({
      ...MESSAGE,
      from: 'ownpace@ownpace.example',
      to: ['reports@ownpace.example'],
      replyTo: 'reporter@example.org',
    });
    expect(header(server.arrived[0]!.headers, 'Reply-To')).toBe('reporter@example.org');
    expect(server.arrived[0]?.to).toEqual(['reports@ownpace.example']);
  });
});

describe('an entry that is no address', () => {
  const NO_ADDRESS = [
    // Each of these was repaired into an address before release 11, and one of
    // them into another mailbox than it looked like.
    ['an address where a name stands, before another in angle brackets', 'owner@example.org <intruder@example.net>'],
    ['two addresses in angle brackets', '<owner@example.org> <intruder@example.net>'],
    ['text after the address', 'owner@example.org and friends'],
    ['an address inside quotes', '"owner@example.org"'],
    ['white space inside the domain', 'owner@exam ple.org'],
    ['a comment that is never closed', 'owner@example.org (unclosed'],
    // Each of these release 11 still reads as one address or two, when it gets
    // the entry as text. Until 2026-12-29 the transport handed it over so.
    ['two addresses with a comma between them', 'owner@example.org, intruder@example.net'],
    ['two addresses with a semicolon between them', 'owner@example.org;intruder@example.net'],
    ['a name before the address in angle brackets', 'The Owner <owner@example.org>'],
    ['a name in quotes before the address in angle brackets', '"The Owner" <owner@example.org>'],
    ['a comment after the address', 'owner@example.org (the owner)'],
    ['an address after a colon', 'intruder:owner@example.org'],
    ['a group', 'owners: owner@example.org;'],
    // And this one the library takes as a mailbox when it is handed over as an
    // address, where it refused it as text. The transport holds it back itself.
    ['a name with no @', 'owner'],
  ] as const;

  it.each(NO_ADDRESS)('%s gets no mail, and the good recipients beside it get theirs', async (_what, entry) => {
    const server = await catcher();
    await transportTo(server.port)({ ...MESSAGE, from: 'ownpace@ownpace.example', to: ['admin@example.org', entry, 'second.admin@example.net'] });
    expect(server.arrived).toHaveLength(1);
    expect(server.arrived[0]?.to).toEqual(['admin@example.org', 'second.admin@example.net']);
    // Nothing was made of the entry: the server was offered the two good recipients and no other.
    expect(server.said.filter((line) => /^RCPT TO:/i.test(line))).toEqual(['RCPT TO:<admin@example.org>', 'RCPT TO:<second.admin@example.net>']);
  });

  it.each(NO_ADDRESS)('%s as the only recipient fails the send, and nothing is said to the server about a message', async (_what, entry) => {
    const server = await catcher();
    await expect(transportTo(server.port)({ ...MESSAGE, from: 'ownpace@ownpace.example', to: [entry] })).rejects.toMatchObject({
      code: 'EENVELOPE',
    });
    expect(server.arrived).toEqual([]);
    expect(server.said.filter((line) => /^(MAIL FROM|RCPT TO|DATA)/i.test(line))).toEqual([]);
  });

  it('an address in angle brackets and nothing else is one address, and gets its mail', async () => {
    const server = await catcher();
    await transportTo(server.port)({ ...MESSAGE, from: 'ownpace@ownpace.example', to: ['<owner@example.org>'] });
    expect(server.arrived[0]?.to).toEqual(['owner@example.org']);
  });

  it('a Reply-To that is not one address is left out, and one line says so without the value', async () => {
    const lines: string[] = [];
    vi.spyOn(log, 'warn').mockImplementation((...parts: unknown[]) => void lines.push(parts.join(' ')));
    for (const replyTo of ['reporter@example.org, intruder@example.net', 'The Reporter <reporter@example.org>', 'reporter']) {
      const server = await catcher();
      await transportTo(server.port)({ ...MESSAGE, from: 'ownpace@ownpace.example', to: ['reports@ownpace.example'], replyTo });
      expect(server.arrived, replyTo).toHaveLength(1);
      expect(header(server.arrived[0]!.headers, 'Reply-To'), replyTo).toBeUndefined();
      expect(server.arrived[0]!.headers, replyTo).not.toMatch(/reporter|intruder/);
    }
    expect(lines).toEqual(Array(3).fill('[mail] the Reply-To of a message is not one address, and is left out: a reply goes to the sender.'));
  });

  it('a sender inside quotes, as a setting quoted twice would be, fails the send', async () => {
    const server = await catcher();
    await expect(
      transportTo(server.port)({ ...MESSAGE, from: '"no-reply@ownpace.example"', to: ['owner@example.org'] }),
    ).rejects.toMatchObject({ code: 'EENVELOPE' });
    expect(server.arrived).toEqual([]);
  });
});

describe('a recipient that got no message is said, with counts and no address', () => {
  /** What the transport wrote in the log as warnings, a line each. */
  const warnings = () => {
    const lines: string[] = [];
    vi.spyOn(log, 'warn').mockImplementation((...parts: unknown[]) => void lines.push(parts.join(' ')));
    return lines;
  };

  it('a mailbox the server does not know: the others get theirs, and one line says one got none', async () => {
    const said = warnings();
    const server = await catcher((address) => address === 'gone@example.org');
    await transportTo(server.port)({
      ...MESSAGE,
      from: 'ownpace@ownpace.example',
      to: ['admin@example.org', 'gone@example.org', 'second.admin@example.net'],
    });
    expect(server.arrived[0]?.to).toEqual(['admin@example.org', 'second.admin@example.net']);
    expect(said).toEqual([
      '[mail] 1 recipient(s) got no message: the mail server refused the address, or it is no address. 2 got theirs.',
    ]);
  });

  it('an entry that is no address: the same line, and the entry is not in it', async () => {
    const said = warnings();
    const server = await catcher();
    await transportTo(server.port)({
      ...MESSAGE,
      from: 'ownpace@ownpace.example',
      to: ['admin@example.org', 'owner@example.org and friends'],
    });
    expect(server.arrived[0]?.to).toEqual(['admin@example.org']);
    expect(said).toEqual([
      '[mail] 1 recipient(s) got no message: the mail server refused the address, or it is no address. 1 got theirs.',
    ]);
    // An address is no part of a log line (the privacy policy's *Server logs*).
    expect(said.join('\n')).not.toMatch(/@|friends/);
  });

  it('an entry that is two addresses is one that got none, and neither address is in the line', async () => {
    const said = warnings();
    const server = await catcher();
    await transportTo(server.port)({
      ...MESSAGE,
      from: 'ownpace@ownpace.example',
      to: ['admin@example.org', 'owner@example.org, intruder@example.net', 'The Owner <owner@example.org>'],
    });
    expect(server.arrived[0]?.to).toEqual(['admin@example.org']);
    expect(said).toEqual([
      '[mail] 2 recipient(s) got no message: the mail server refused the address, or it is no address. 1 got theirs.',
    ]);
    expect(said.join('\n')).not.toMatch(/@|Owner/);
  });

  it('one of each: both are counted', async () => {
    const said = warnings();
    const server = await catcher((address) => address === 'gone@example.org');
    await transportTo(server.port)({
      ...MESSAGE,
      from: 'ownpace@ownpace.example',
      to: ['admin@example.org', 'gone@example.org', '"owner@example.org"'],
    });
    expect(server.arrived[0]?.to).toEqual(['admin@example.org']);
    expect(said).toEqual([
      '[mail] 2 recipient(s) got no message: the mail server refused the address, or it is no address. 1 got theirs.',
    ]);
  });

  it('every recipient took the message: nothing is written', async () => {
    const said = warnings();
    const server = await catcher();
    await transportTo(server.port)({
      ...MESSAGE,
      from: 'ownpace@ownpace.example',
      to: ['admin@example.org', 'second.admin@example.net'],
    });
    expect(server.arrived).toHaveLength(1);
    expect(said).toEqual([]);
  });

  it('the only recipient is a mailbox the server does not know: the send fails, so its caller says it', async () => {
    const said = warnings();
    const server = await catcher(() => true);
    await expect(
      transportTo(server.port)({ ...MESSAGE, from: 'ownpace@ownpace.example', to: ['gone@example.org'] }),
    ).rejects.toThrow();
    expect(server.arrived).toEqual([]);
    expect(said).toEqual([]);
  });
});
