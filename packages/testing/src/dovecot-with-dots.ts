// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A REAL MAIL SERVER THAT SEPARATES ITS FOLDERS WITH A DOT, and keeps every one of
 * them under `INBOX.` (0092 T7, 2026-12-31).
 *
 * Stalwart, which every other test meets, separates with a slash and has no prefix.
 * Courier had the dots and the prefix, and Dovecot is set up so where the mail
 * programs of then should go on working. So this is Dovecot, from its own image, with
 * that namespace and its mail in Maildir++, whose folders have dots on the disk too.
 * It calls the sent mail *Verzonden*, and marks it as such (RFC 6154).
 *
 * Any user name is let in with the password of the run, so a test takes as many new
 * accounts as it needs. Without TLS: the port is on the machine's own loopback.
 *
 * Started by the test that needs it, not by the run's set-up: one file does.
 */

import { randomBytes } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { GenericContainer, Wait, getContainerRuntimeClient } from 'testcontainers';
import type { StartedTestContainer } from 'testcontainers';
import { withImapTestClient } from './imap-test-client.ts';
import type { ImapTestClientConfig } from './imap-test-client.ts';
import { fetchPatiently } from './patient-pulls.ts';

/** Dovecot's own image, amd64 and arm64: pushed 2026-12-21, its digest as Docker Hub gave it on 2026-12-30. */
export const DOVECOT_IMAGE =
  'dovecot/dovecot:2.4.5@sha256:9d18926dae1304cc7daff288c62bb85dbb438375bfa52ee025c47d6eed1863bd';

const PORT = 31143;

/** Read after the image's own settings (`/etc/dovecot/conf.d`), so each goes before what those say. */
const settings = (password: string): string => `ssl = no
auth_allow_cleartext = yes
mail_driver = maildir
mail_path = ~/Maildir
namespace inbox {
  inbox = yes
  separator = .
  prefix = INBOX.
  mailbox Verzonden {
    auto = subscribe
    special_use = \\Sent
  }
}
passdb static {
  password = ${password}
}
service imap-login {
  inet_listener imap {
    port = ${PORT}
  }
}
`;

export interface DovecotWithDots {
  /** A new account's sign-in: any name will do. */
  readonly account: (user: string) => ImapTestClientConfig;
  /** Runs what a test prepares there, and adds the server's settings and the end of its log to an error. */
  readonly prepare: <T>(run: () => Promise<T>) => Promise<T>;
  readonly stop: () => Promise<void>;
}

export async function startDovecotWithDots(): Promise<DovecotWithDots> {
  // Its own client for containers: a test file runs in a process of its own.
  fetchPatiently((await getContainerRuntimeClient()).image);
  const password = randomBytes(12).toString('hex');
  const container = await new GenericContainer(DOVECOT_IMAGE)
    .withExposedPorts(PORT)
    .withCopyContentToContainer([{ content: settings(password), target: '/etc/dovecot/conf.d/ownpace.conf' }])
    .withWaitStrategy(Wait.forLogMessage(/./))
    .withStartupTimeout(120_000)
    .start();
  const account = (user: string): ImapTestClientConfig => ({
    host: container.getHost(),
    port: container.getMappedPort(PORT),
    user,
    password,
    tls: false,
  });

  let refusal: unknown;
  for (let tries = 0; tries < 30; tries += 1) {
    try {
      await withImapTestClient(account('ready@dots.test'), async (client) => client.noop());
      return {
        account,
        prepare: (run) =>
          run().catch(async (err: unknown) => {
            throw new Error(`${err instanceof Error ? err.message : String(err)}\n${await whatItSays(container, password)}`, { cause: err });
          }),
        stop: async () => void (await container.stop()),
      };
    } catch (err) {
      refusal = err;
      await sleep(2000);
    }
  }
  const why = await whatItSays(container, password);
  await container.stop();
  throw new Error(`Dovecot let nobody in for a minute (${refusal instanceof Error ? refusal.message : String(refusal)}).\n${why}`);
}

/** Its settings and the end of its log, for a run in which it does not come up. */
async function whatItSays(container: StartedTestContainer, password: string): Promise<string> {
  const said = await container
    .exec(['sh', '-c', 'doveconf -n 2>&1 || /dovecot/bin/doveconf -n 2>&1; ls -l /etc/dovecot /etc/dovecot/conf.d 2>&1'])
    .then((r) => r.output)
    .catch((err: unknown) => String(err));
  const log = await new Promise<string>((resolve) => {
    let held = '';
    container
      .logs({ tail: 60 })
      .then((stream) => {
        stream.on('data', (line: Buffer | string) => (held += String(line)));
        stream.on('end', () => resolve(held));
        setTimeout(() => resolve(held), 3000).unref();
      })
      .catch((err: unknown) => resolve(String(err)));
  });
  return `${said}\n${log}`.replaceAll(password, '(password)');
}
