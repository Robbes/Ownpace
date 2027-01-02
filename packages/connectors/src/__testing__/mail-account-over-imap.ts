// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MAIL ACCOUNT OVER IMAP, FOR TESTS (workplan 0190). It speaks enough of the protocol for the real imapflow to work in it, so a test sees what that
 * library sends, and not what a double of it would. What such a server can do beside IMAP4rev1 is the test's to say: with nothing said it has no
 * MOVE and no UIDPLUS, and its EXPUNGE takes out every letter of the open mailbox that is marked as deleted (RFC 3501 §6.4.3).
 */

import { createServer, type Socket } from 'node:net';

export interface LetterOverImap {
  uid: number;
  readonly messageId: string;
  /** Of its `Date:` line, as the envelope has it. */
  readonly date: string;
  readonly flags: Set<string>;
}
interface Mailbox {
  readonly attributes: readonly string[];
  validity: number;
  letters: LetterOverImap[];
}

export interface MailAccountOverImap {
  readonly port: number;
  /** A mailbox with what the server says of it, as `\\Trash`. */
  readonly mailbox: (path: string, ...attributes: string[]) => void;
  /** A letter in a mailbox, with its flags. Gives its number. */
  readonly put: (path: string, messageId: string, ...flags: string[]) => number;
  /** The Message-IDs in a mailbox, each with its flags. */
  readonly holds: (path: string) => string[];
  readonly validityOf: (path: string) => string;
  /** Somebody throws a mailbox away, and makes another one of that name. */
  readonly makesAnew: (path: string) => void;
  /** Every command that it was sent, without the sign-in. */
  readonly asked: readonly string[];
  readonly close: () => Promise<void>;
}

const DATE = 'Wed, 02 Dec 2026 10:00:00 +0000';
/** The moment of that, as the ledger keeps it. */
export const SENT_AT = Date.parse(DATE) / 1000;
const unquoted = (word: string): string => word.replace(/^"|"$/g, '');

export async function mailAccountOverImap(...capabilities: string[]): Promise<MailAccountOverImap> {
  const boxes = new Map<string, Mailbox>();
  const asked: string[] = [];
  let [uids, numbering] = [0, 7];
  const mailbox = (path: string, ...attributes: string[]): void => void boxes.set(path, { attributes, validity: (numbering += 1), letters: [] });
  mailbox('INBOX');

  const serve = (socket: Socket): void => {
    let open: Mailbox | undefined;
    const say = (line: string): void => void socket.write(`${line}\r\n`);
    socket.setEncoding('latin1');
    socket.on('error', () => undefined);
    say(`* OK [CAPABILITY ${['IMAP4rev1', 'AUTH=PLAIN', 'SASL-IR', ...capabilities].join(' ')}] ready`);

    const takeOut = (goes: (one: LetterOverImap) => boolean): void => {
      for (let at = open!.letters.length - 1; at >= 0; at -= 1) {
        if (!goes(open!.letters[at]!)) continue;
        open!.letters.splice(at, 1);
        say(`* ${at + 1} EXPUNGE`);
      }
    };
    const copyTo = (path: string, uid: number): void => {
      const one = open!.letters.find((letter) => letter.uid === uid);
      if (one) boxes.get(path)!.letters.push({ ...one, flags: new Set(one.flags), uid: (uids += 1) });
    };
    /** What one command does. Gives what is said at its end. */
    const answer = (verb: string, words: string[], line: string): string => {
      switch (verb) {
        case 'LIST': {
          const wanted = unquoted(words[1]!);
          // Asked for nothing it says what it puts between two names, and no name (RFC 3501 §6.3.8).
          if (wanted === '') say('* LIST (\\Noselect) "/" ""');
          for (const [path, { attributes }] of boxes) if (wanted === '*' || wanted === path) say(`* LIST (${['\\HasNoChildren', ...attributes].join(' ')}) "/" "${path}"`);
          return 'OK done';
        }
        case 'SELECT': {
          const its = boxes.get(unquoted(words[0]!));
          if (!its) return 'NO [NONEXISTENT] no such mailbox';
          open = its;
          for (const said of ['FLAGS (\\Seen \\Deleted \\Draft)', `${its.letters.length} EXISTS`, `OK [UIDVALIDITY ${its.validity}] ok`, `OK [UIDNEXT ${uids + 1}] ok`]) say(`* ${said}`);
          return 'OK done';
        }
        case 'STATUS': {
          const its = boxes.get(unquoted(words[0]!));
          if (!its) return 'NO [NONEXISTENT] no such mailbox';
          say(`* STATUS ${words[0]!} (MESSAGES ${its.letters.length} UIDVALIDITY ${its.validity})`);
          return 'OK done';
        }
        case 'CREATE':
          mailbox(unquoted(words[0]!));
          return 'OK done';
        case 'DELETE':
          boxes.delete(unquoted(words[0]!));
          return 'OK done';
        case 'EXPUNGE':
          takeOut(({ flags }) => flags.has('\\Deleted'));
          return 'OK done';
        case 'UID EXPUNGE':
          if (!capabilities.includes('UIDPLUS')) return 'BAD unknown command';
          takeOut(({ uid, flags }) => String(uid) === words[0] && flags.has('\\Deleted'));
          return 'OK done';
        case 'UID MOVE':
          if (!capabilities.includes('MOVE')) return 'BAD unknown command';
          copyTo(unquoted(words[1]!), Number(words[0]));
          takeOut(({ uid }) => String(uid) === words[0]);
          return 'OK done';
        case 'UID COPY':
          copyTo(unquoted(words[1]!), Number(words[0]));
          return 'OK done';
        case 'UID STORE':
          for (const flag of /\(([^)]*)\)/.exec(line)![1]!.split(' ')) open!.letters.find(({ uid }) => String(uid) === words[0])?.flags.add(flag);
          return 'OK done';
        case 'UID SEARCH':
          say(`* SEARCH ${open!.letters.filter(({ uid }) => String(uid) === words.at(-1)).map(({ uid }) => uid).join(' ')}`.trimEnd());
          return 'OK done';
        case 'UID FETCH':
          for (const [at, { uid, flags, messageId, date }] of open!.letters.entries()) {
            if (String(uid) !== words[0]) continue;
            say(`* ${at + 1} FETCH (UID ${uid} FLAGS (${[...flags].join(' ')}) ENVELOPE ("${date}" "s" NIL NIL NIL NIL NIL NIL NIL "${messageId}"))`);
          }
          return 'OK done';
        default:
          return 'OK done';
      }
    };

    let pending = '';
    socket.on('data', (chunk: string) => {
      pending += chunk;
      for (let end = pending.indexOf('\r\n'); end !== -1; end = pending.indexOf('\r\n')) {
        const line = pending.slice(0, end);
        pending = pending.slice(end + 2);
        // A name with a space in it stands in quotes, and is one word.
        const [tag, ...words] = line.match(/"[^"]*"|\S+/g)!;
        const verb = words[0]!.toUpperCase() === 'UID' ? words.splice(0, 2).join(' ').toUpperCase() : words.shift()!.toUpperCase();
        if (verb !== 'AUTHENTICATE') asked.push([verb, ...words].join(' '));
        if (verb === 'LOGOUT') say('* BYE');
        say(`${tag} ${answer(verb, words, line)}`);
      }
    });
  };

  const sockets = new Set<Socket>();
  const server = createServer((socket) => {
    sockets.add(socket);
    serve(socket);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    port: (server.address() as { port: number }).port,
    mailbox,
    put: (path, messageId, ...flags) => {
      boxes.get(path)!.letters.push({ uid: (uids += 1), messageId, date: DATE, flags: new Set(flags) });
      return uids;
    },
    holds: (path) => boxes.get(path)?.letters.map(({ messageId, flags }) => [messageId, ...flags].join(' ')) ?? [],
    validityOf: (path) => String(boxes.get(path)!.validity),
    makesAnew: (path) => mailbox(path, ...boxes.get(path)!.attributes),
    asked,
    close: async () => {
      for (const socket of sockets) socket.destroy();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
