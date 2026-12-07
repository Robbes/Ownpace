// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A key exchange recorded today stays closed (workplan 0185 T1).
 *
 * Every TLS connection this code starts — to Google, Microsoft, a mail
 * server, a calendar, a token endpoint, the sign-in service's keys — runs on
 * Node's own OpenSSL with its defaults: nothing in the code, an image or a
 * compose file names a key-exchange group. From OpenSSL 3.5 those defaults
 * offer X25519MLKEM768 first, the hybrid of X25519 and ML-KEM-768, and keep
 * X25519 for a server that has not moved. Traffic recorded today on a
 * connection that took the hybrid cannot be opened later by a quantum
 * computer, and a server that does not take it still connects. The hybrid
 * holds while either half holds, which is why it is the hybrid and never
 * ML-KEM alone (workplan 0185 §1, ADR-0037 as amended 2026-12-06).
 *
 * These tests hold that default, on the Node that CI runs: Node 26, as the
 * api's, the worker's and the appliance's images are. They fail when a Node
 * or OpenSSL change stops offering the hybrid, and when code, an image or a
 * compose file starts naming groups itself.
 *
 * The handshakes are TLS 1.3 with a pre-shared key and (EC)DHE on top
 * (psk_dhe_ke), so they need no certificate, and the group is still
 * negotiated: a server that takes one group only shows whether the client
 * offered it, and Node 26 names the group the two ends agreed on, the hybrid
 * included (a Node before 26 named none for the hybrid). The control (a group
 * the defaults do not offer) proves the method can fail.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { connect, createServer } from 'node:tls';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

/** A key both ends share, so the handshake needs no certificate. Not a secret: it guards nothing. */
const SHARED = Buffer.alloc(32, 7);

type Outcome = { connected: true; group: string | undefined } | { connected: false; code: string };

/**
 * The name Node gives the hybrid once it is agreed: `X25519MLKEM768` from Node
 * 26 on, which CI and the images run; a Node before 26 reported no group for
 * it, so there the name is absent and only the other cases tell.
 */
const HYBRID = Number.parseInt(process.versions.node.split('.')[0] ?? '0', 10) >= 26 ? 'X25519MLKEM768' : undefined;

/**
 * A TLS 1.3 handshake between a client with Node's defaults and a server
 * that takes only `serverGroups`, or the defaults when it is left out.
 * `group` is the group Node names for the exchange the two ends agreed on.
 */
function handshake(serverGroups?: string): Promise<Outcome> {
  return new Promise((resolve) => {
    const server = createServer(
      { pskCallback: () => SHARED, minVersion: 'TLSv1.3', ...(serverGroups ? { ecdhCurve: serverGroups } : {}) },
      (socket) => socket.end(),
    );
    server.listen(0, '127.0.0.1', () => {
      const client = connect({
        port: (server.address() as AddressInfo).port,
        host: '127.0.0.1',
        minVersion: 'TLSv1.3',
        checkServerIdentity: () => undefined,
        pskCallback: () => ({ psk: SHARED, identity: 'workplan-0185' }),
      });
      client.once('secureConnect', () => {
        const info = client.getEphemeralKeyInfo();
        const group = info && 'name' in info ? info.name : undefined;
        client.end();
        server.close();
        resolve({ connected: true, group });
      });
      client.once('error', (error: NodeJS.ErrnoException) => {
        server.close();
        resolve({ connected: false, code: error.code ?? error.message });
      });
    });
  });
}

describe('a key exchange recorded today stays closed (workplan 0185 T1)', () => {
  it("runs on an OpenSSL of 3.5 or later, the first whose defaults offer the hybrid", () => {
    const [major = 0, minor = 0] = process.versions.openssl.split('.').map((part) => Number.parseInt(part, 10));
    expect(
      major > 3 || (major === 3 && minor >= 5),
      `Node ${process.version} runs OpenSSL ${process.versions.openssl}; the hybrid post-quantum ` +
        'group X25519MLKEM768 is in OpenSSL\'s defaults from 3.5 on.',
    ).toBe(true);
  });

  it('offers X25519MLKEM768 by default: a server that takes nothing else still connects', async () => {
    expect(await handshake('X25519MLKEM768')).toEqual({ connected: true, group: HYBRID });
  });

  it('takes the hybrid when two ends with the defaults meet', async () => {
    expect(await handshake()).toEqual({ connected: true, group: HYBRID });
  });

  it('still connects, on X25519, to a server that has not moved', async () => {
    expect(await handshake('X25519')).toEqual({ connected: true, group: 'X25519' });
  });

  it('can fail: a server that takes only a group the defaults do not offer refuses the handshake', async () => {
    const outcome = await handshake('SecP384r1MLKEM1024');
    expect(outcome.connected).toBe(false);
  });

  it('is not narrowed by code, an image or a compose file', () => {
    // A group list named anywhere would replace OpenSSL's, hybrid and all.
    // Tests may name groups (above); product code, images and compose files
    // may not. A TLS floor (`minVersion`) names no group and stays allowed.
    const NARROWING = /\b(ecdhCurve|DEFAULT_ECDH_CURVE|OPENSSL_CONF)\b/;
    const files = execFileSync(
      'git',
      ['ls-files', '--', 'apps/*/src/**', 'packages/*/src/**', 'apps/*/Dockerfile', 'deploy/**/Dockerfile', 'deploy/**/*.yml'],
      { cwd: REPO, encoding: 'utf8' },
    )
      .split('\n')
      .filter((file) => file !== '' && !/\.test\.[cm]?[jt]sx?$/.test(file));
    expect(files.length, 'git ls-files listed no product file: the scan would prove nothing').toBeGreaterThan(100);
    const narrowing = files.filter((file) => NARROWING.test(readFileSync(join(REPO, file), 'utf8')));
    expect(narrowing, 'these name TLS groups and would replace OpenSSL\'s defaults, the hybrid with them').toEqual([]);
  });
});
