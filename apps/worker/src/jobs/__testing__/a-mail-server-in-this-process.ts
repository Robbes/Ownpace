// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MAIL SERVER IN THIS PROCESS, for a test that asks who was written to.
 *
 * A job's mail goes to it over SMTP, through the mail library a deployment
 * sends with, so what it holds is what a mail server would have been handed.
 * It listens on this machine alone, asks no login, and keeps every mail.
 *
 * It takes every mail, or none for now (`taking`). Or it answers no more from a
 * moment on, `before` it has the mail or `after` (`silent`): a sender then
 * waits for it for ever, and what it has written by then is what a worker
 * leaves that was stopped there.
 */

import { createServer, type Server, type Socket } from 'node:net';

/** A mail as the server was handed it: who to, and its headers and text with folded lines whole again. */
export interface Mail {
  readonly to: readonly string[];
  readonly text: string;
}

export interface MailServer {
  taking: boolean;
  silent: 'before' | 'after' | undefined;
  /** Called when it goes silent. */
  wentSilent: () => void;
  readonly taken: Mail[];
  readonly sockets: Set<Socket>;
  /** Listen on a free port of this machine, and answer which. */
  readonly listen: () => Promise<number>;
  readonly close: () => Promise<void>;
}

export function aMailServer(): MailServer {
  let server: Server | undefined;
  const mailServer: MailServer = {
    taking: true,
    silent: undefined,
    wentSilent: () => {},
    taken: [],
    sockets: new Set<Socket>(),
    listen: () => {
      const listening = createServer((socket) => converse(mailServer, socket));
      server = listening;
      return new Promise((resolve) =>
        listening.listen(0, '127.0.0.1', () => resolve((listening.address() as { port: number }).port)),
      );
    },
    close: () => new Promise((resolve) => (server ? server.close(() => resolve()) : resolve())),
  };
  return mailServer;
}

/** One connection, line by line. */
function converse(mailServer: MailServer, socket: Socket): void {
  mailServer.sockets.add(socket);
  socket.on('close', () => mailServer.sockets.delete(socket)).on('error', () => socket.destroy());
  socket.setEncoding('utf8');
  socket.write('220 mail.example.test ESMTP\r\n');
  let pending = '';
  let to: string[] = [];
  let body: string[] | undefined;
  socket.on('data', (chunk: string) => {
    pending += chunk;
    for (let end = pending.indexOf('\r\n'); end !== -1; end = pending.indexOf('\r\n')) {
      const line = pending.slice(0, end);
      pending = pending.slice(end + 2);
      if (body) {
        if (line !== '.') {
          body.push(line);
          continue;
        }
        // The lines a mail program folds are whole again: `=` at the end of one is only that.
        mailServer.taken.push({ to, text: body.join('\n').replace(/=\n/g, '') });
        [to, body] = [[], undefined];
        if (mailServer.silent === 'after') mailServer.wentSilent();
        else socket.write('250 2.0.0 Ok: queued\r\n');
        continue;
      }
      const verb = line.slice(0, 4).toUpperCase();
      if (verb === 'EHLO' || verb === 'HELO' || verb === 'RSET') socket.write('250 mail.example.test\r\n');
      else if (verb === 'MAIL' && mailServer.silent === 'before') mailServer.wentSilent();
      else if (verb === 'MAIL') socket.write(mailServer.taking ? '250 2.1.0 Ok\r\n' : '451 4.3.0 Try again later\r\n');
      else if (verb === 'RCPT') {
        to.push(line.slice(line.indexOf('<') + 1, line.indexOf('>')));
        socket.write('250 2.1.5 Ok\r\n');
      } else if (verb === 'DATA') {
        body = [];
        socket.write('354 End with a dot\r\n');
      } else socket.end('221 2.0.0 Bye\r\n');
    }
  });
}
