// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * An IMAP provider below TLS 1.3 is refused, and the version is noted
 * (workplan 0185 T2; ADR-0037 decision 5).
 *
 * Exchange Online's IMAP (`outlook.office365.com`) is not held to TLS 1.3:
 * nothing has read it negotiate 1.3 (`tls-floor-hosts.ts` says why), so it
 * takes a TLS 1.2 server here, source and writer, and the list cannot regain
 * it silently.
 *
 * imapflow opens its own socket, so the floor reaches it as TLS options
 * (`tlsFloorFor`) and the version is noted once it is connected
 * (`noteTlsVersion`). A mail server on this machine speaks TLS 1.2 only and
 * answers just enough IMAP to log in. Names reach it through the
 * reachable-host rule's resolver, which hands imapflow the address and keeps
 * the typed name for TLS, as on managed.
 */
import type { AddressInfo } from 'node:net';
import { createServer, type Server, type TLSSocket } from 'node:tls';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TlsOlderThanWeAccept } from '@openmig/shared';
import { refuseInternalAddresses } from '@openmig/shared/reachable-host';
import { tlsVersionsSeenDuring } from '@openmig/shared/tls-versions-seen';
import { aCertificateFor, trustForThisProcess } from '../../shared/src/__testing__/a-certificate-for-a-test.ts';
import { ImapFlowDavMailTarget } from './imapflow-dav-target.ts';
import { ImapFlowSource } from './imapflow-source.ts';

const { cert, key } = aCertificateFor(['imap.gmail.com', 'outlook.office365.com', 'mail.example.org']);

/** Just enough IMAP to log in and out: a greeting, then OK to every command. */
function aMailServer(): Server {
  return createServer({ cert, key, maxVersion: 'TLSv1.2' }, (socket: TLSSocket) => {
    socket.write('* OK [CAPABILITY IMAP4rev1 AUTH=PLAIN] ready\r\n');
    let buffered = '';
    socket.on('data', (chunk: Buffer) => {
      buffered += chunk.toString('utf8');
      let end: number;
      while ((end = buffered.indexOf('\r\n')) >= 0) {
        const line = buffered.slice(0, end);
        buffered = buffered.slice(end + 2);
        const [tag = '*', command = ''] = line.split(' ');
        const upper = command.toUpperCase();
        if (upper === 'CAPABILITY') socket.write('* CAPABILITY IMAP4rev1 AUTH=PLAIN\r\n');
        if (upper === 'LOGOUT') socket.write('* BYE\r\n');
        socket.write(`${tag} OK done\r\n`);
        if (upper === 'LOGOUT') socket.end();
      }
    });
    socket.on('error', () => undefined);
  });
}

let untrust: () => void;
let server: Server;
let port: number;
let off: () => void;

beforeAll(async () => {
  untrust = trustForThisProcess(cert);
  server = aMailServer();
  port = await new Promise<number>((resolve) =>
    server.listen(0, '127.0.0.1', () => resolve((server.address() as AddressInfo).port)),
  );
  off = refuseInternalAddresses({
    allow: ['imap.gmail.com', 'outlook.office365.com', 'mail.example.org'],
    resolve: async () => [{ address: '127.0.0.1', family: 4 }],
  });
});

afterAll(() => {
  off();
  server.close();
  untrust();
});

function source(host: string): ImapFlowSource {
  return new ImapFlowSource({ host, port, tls: true, auth: { user: 'someone', password: 'pw' } });
}

describe('an IMAP provider below TLS 1.3 is refused (workplan 0185 T2)', () => {
  it("refuses Google's IMAP when it offers only TLS 1.2, in our sentence", async () => {
    const refused = await source('imap.gmail.com').connect().then(
      () => undefined,
      (error: unknown) => error,
    );
    expect(refused).toBeInstanceOf(TlsOlderThanWeAccept);
    expect((refused as TlsOlderThanWeAccept).provider).toBe('Google');
  });

  it("refuses Google's IMAP for the writer too", async () => {
    const target = new ImapFlowDavMailTarget({ host: 'imap.gmail.com', port, tls: true, username: 'u', password: 'p' });
    const refused = await target.connect().then(
      () => undefined,
      (error: unknown) => error,
    );
    expect(refused).toBeInstanceOf(TlsOlderThanWeAccept);
  });

  it("takes Exchange Online's IMAP at TLS 1.2, source and writer: it keeps the default floor", async () => {
    const { tls } = await tlsVersionsSeenDuring(async () => {
      const client = await source('outlook.office365.com').connect();
      await client.logout();
      const target = new ImapFlowDavMailTarget({ host: 'outlook.office365.com', port, tls: true, username: 'u', password: 'p' });
      await target.connect();
      await target.disconnect();
    });
    expect(tls).toEqual([{ host: 'outlook.office365.com', version: 'TLSv1.2' }]);
  });

  it("takes a customer's mail server at TLS 1.2, and notes the version for the Test", async () => {
    const { tls } = await tlsVersionsSeenDuring(async () => {
      const client = await source('mail.example.org').connect();
      await client.logout();
    });
    expect(tls).toEqual([{ host: 'mail.example.org', version: 'TLSv1.2' }]);
  });
});
