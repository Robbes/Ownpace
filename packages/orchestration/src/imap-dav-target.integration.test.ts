// Copyright 2026 The Ownpace authors (Apache-2.0)
//
// THE TARGET NOTHING HAD EVER WRITTEN TO, against a real IMAP server.
//
// `imap-dav` is a first-class target type: `apps/api/src/routes/migrations`
// constructs it, `config.ts` parses it, `build-deps.ts` dispatches it and
// `mail-target-factory.ts` builds an `ImapFlowDavMailTarget` beneath it. Until
// this file, NOTHING that runs had ever selected it — mail written to an IMAP
// target rather than a JMAP one was covered by unit tests and by nothing else.
// Found by deriving the connector list from `config.ts` and grepping all three
// gates (`scripts/connector-coverage.unit.test.ts`).
//
// ## Why here and not in an e2e
//
// The first attempt was `test/e2e/selfhost-imap-dav-target.e2e.test.ts`, and
// `test/e2e/no-workspace-imports.unit.test.ts` refused it: `test/e2e` is not
// inside a workspace package, so pnpm links no `@openmig/*` into scope there
// and the import would have died on the runner with ERR_MODULE_NOT_FOUND —
// while `tsc` and `tsx` both resolved it locally through tsconfig paths. It
// compiled, it passed here, and it would have failed on the machine. The rule's
// second half is the deeper one: an e2e talks to a RUNNING appliance over the
// wire, and pulling library code into one makes it partly a test of this
// checkout.
//
// Driving `buildDeps` is exactly that library-level question, so it belongs in
// an integration test — where the workspace is linked, Testcontainers provides
// a real Stalwart, and it runs on EVERY pull request on both architectures
// rather than nightly.
//
// ## What it proves
//
//   1. `parseMappingConfigJson` accepts a mail target of type `imap-dav`.
//   2. `buildDeps` DISPATCHES it — the `case 'imap-dav'` arm and the password
//      resolution from the environment beneath it.
//   3. `ensureMailbox` + `upsertEmail` land a real message on a real server,
//      verified with an INDEPENDENT IMAP client rather than the writer's own
//      report.
//   4. A second `upsertEmail` adopts rather than duplicating — the property a
//      target is most dangerous without, and one a `created` return would
//      hide. Checked BY COUNT on the server, because a writer can report
//      `adopted` and have appended anyway.
//   5. The server keeps the time the message arrived at the source as its
//      INTERNALDATE, not the moment of copying, read with the same independent
//      client. Until 2026-11-20 the APPEND named no date, so every copied
//      message showed the moment it was copied (workplan 0002).
//   6. A message unread at the source, with no other flag, lands UNREAD
//      (workplan 0171 §5.3): the writer appended `\Seen` whenever the flags
//      were empty. And its flags are then patched by UID, `+FLAGS` and
//      `-FLAGS`, each read back with the same independent client.

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { ImapFlow } from 'imapflow';
import { createPgDb } from '@openmig/ledger';
import { parseMappingConfigJson } from '@openmig/shared';
import type { MailFolder, RawMessage } from '@openmig/shared';
import { buildDeps } from './build-deps.ts';

const STALWART_IMAP_HOST = process.env.STALWART_IMAP_HOST;
const STALWART_IMAP_PORT = parseInt(process.env.STALWART_IMAP_PORT || '993', 10);
// The account the testcontainers setup provisions as the migration TARGET.
const TARGET_USER = process.env.STALWART_JMAP_USERNAME || 'target@dev.local';
const TARGET_PASSWORD = process.env.STALWART_JMAP_PASSWORD || 'target_password';

const PASSWORD_ENV = 'IMAP_DAV_TARGET_PASSWORD_FOR_TEST';
const MAILBOX = 'ImapDavTargetGate';

if (!STALWART_IMAP_HOST) {
  console.warn('[imap-dav-target] Skipping: Stalwart not available. Set STALWART_IMAP_HOST to enable.');
  describe.skip('the imap-dav mail target against a real IMAP server', () => {
    it('skipped — Stalwart not configured', () => {
      expect(true).toBe(true);
    });
  });
} else {
  // `buildDeps` builds the WHOLE bundle — ledger and cursor store included —
  // even though this file only asks about the mail target. Its ledger arm reads
  // `DATABASE_URL`, and the integration run does not set that: the
  // Testcontainers Postgres is published as `TEST_DATABASE_URL`
  // (`vitest.global-setup.ts`). The first version of this file called
  // `buildDeps(config)` with no second argument and died on the runner with
  // "DATABASE_URL environment variable is required" — green here, red in CI,
  // the very failure the header warns about, one layer down.
  //
  // `LedgerOptions.ledgerDb` is the contract that exists for this; the
  // appliance passes its own handle the same way (`apps/selfhost/src/index.ts`).
  // Because the handle is the CALLER's, `deps.close()` deliberately leaves it
  // open — so this file closes it.
  //
  // Not a skip: Stalwart being up means containers started, and containers
  // starting means Postgres did too. A missing URL here is a broken harness,
  // not an unconfigured one.
  const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
  if (!TEST_DATABASE_URL) {
    throw new Error(
      'TEST_DATABASE_URL is not set while STALWART_IMAP_HOST is. Both come from ' +
      'the same Testcontainers global setup, so this is a harness fault rather ' +
      'than a missing option — do not paper over it by skipping.',
    );
  }

  // Unique per run: a leftover from an earlier run must never look like a pass.
  const MESSAGE_ID = `<imap-dav-${Date.now()}-${process.pid}@dev.local>`;

  const FOLDER: MailFolder = { path: MAILBOX, name: MAILBOX, specialUse: 'normal' };
  /** When the message arrived at the source: months before any run of this file. */
  const RECEIVED_AT = '2026-08-24T12:00:00.000Z';

  const MESSAGE: RawMessage = {
    item: {
      messageId: MESSAGE_ID,
      folder: FOLDER,
      keywords: [],
      receivedAt: RECEIVED_AT,
      sourceRef: `${MAILBOX}:1`,
    },
    rfc822: Buffer.from(
      [
        `Message-ID: ${MESSAGE_ID}`,
        'From: source@dev.local',
        `To: ${TARGET_USER}`,
        'Subject: imap-dav target coverage',
        'Date: Mon, 24 Aug 2026 12:00:00 +0000',
        '',
        "Written through the product's own imap-dav target.",
        '',
      ].join('\r\n'),
    ),
  };

  /** `<id@host>` and `id@host` are the same key, and servers return either. */
  function bareId(id: string | undefined | null): string {
    return (id ?? '').trim().replace(/^</, '').replace(/>$/, '');
  }

  /** Every mailbox path the account can see, for a failure that says which half broke. */
  async function mailboxPaths(): Promise<string[]> {
    return withClient(async (client) => (await client.list()).map((box) => box.path));
  }

  /**
   * How many copies of `MESSAGE_ID` the server holds in `MAILBOX`, asked with
   * an INDEPENDENT client. The writer's own return value is what is under
   * test; using it to check itself would prove nothing.
   *
   * COUNTED FROM ENVELOPES OVER A UID RANGE, not from `client.search(...)`.
   * The first version asked the server to search `HEADER MESSAGE-ID`, and got
   * 0 back on the runner for a message the APPEND had demonstrably landed —
   * `upsertEmail` throws when the server refuses, and it did not throw.
   *
   * `imapflow-dav-target.ts` had already learned every part of this, and its
   * `findByNaturalKey` is the shape copied here:
   *
   *   - ENVELOPE rather than a header-string scan, because a folded or
   *     unusually-cased header is missed by the latter and parsed by the
   *     former;
   *   - both sides of the comparison normalised, because the search argument
   *     carried angle brackets the header value need not;
   *   - a UID range with NO `mailbox.exists` short-circuit, because `exists`
   *     is a snapshot from SELECT time — the exact stale read that once made
   *     the product answer "not present" for messages that were right there.
   *
   * Independence is not lost by borrowing the technique: this reads the
   * server's own ENVELOPE data through a separate connection, and the thing
   * under test is whether the message is THERE.
   */
  async function countOnServer(): Promise<number> {
    return withClient(async (client) => {
      // "Does the mailbox exist yet" is answered by ASKING, not by locking it
      // and reading the exception as a no: that returns the same 0 for "not
      // created yet" as for a rejected login, so the BEFORE assertion would
      // pass for exactly the reason that invalidates it.
      const boxes = await client.list();
      if (!boxes.some((box) => box.path === MAILBOX)) return 0;

      const lock = await client.getMailboxLock(MAILBOX);
      try {
        const messages = await client.fetchAll('1:*', { uid: true, envelope: true }, { uid: true });
        return messages.filter((m) => bareId(m.envelope?.messageId) === bareId(MESSAGE_ID)).length;
      } finally {
        lock.release();
      }
    });
  }

  /** One connection, always closed, whatever the body does. */
  async function withClient<T>(body: (client: ImapFlow) => Promise<T>): Promise<T> {
    const client = new ImapFlow({
      host: STALWART_IMAP_HOST!,
      port: STALWART_IMAP_PORT,
      secure: true,
      tls: { rejectUnauthorized: false },
      auth: { user: TARGET_USER, pass: TARGET_PASSWORD },
      logger: false,
    });
    await client.connect();
    try {
      return await body(client);
    } finally {
      // Said, not thrown: a throw from a `finally` REPLACES the error that
      // brought us here, and otherwise the answer is already in hand.
      await client.logout().catch((err: unknown) => {
        console.warn(`[imap-dav-target test] logout failed: ${err instanceof Error ? err.message : String(err)}`);
      });
    }
  }

  /**
   * The INTERNALDATE the server keeps for each copy of `MESSAGE_ID`, read the
   * way `countOnServer` reads, through its own connection. It is the time a
   * mail app sorts "received" by; an APPEND that names no date gets the
   * moment of copying instead.
   */
  async function arrivalTimesOnServer(): Promise<string[]> {
    return withClient(async (client) => {
      const lock = await client.getMailboxLock(MAILBOX);
      try {
        const messages = await client.fetchAll('1:*', { uid: true, envelope: true, internalDate: true }, { uid: true });
        return messages
          .filter((m) => bareId(m.envelope?.messageId) === bareId(MESSAGE_ID))
          .map((m) => (m.internalDate === undefined ? 'no INTERNALDATE' : new Date(m.internalDate).toISOString()));
      } finally {
        lock.release();
      }
    });
  }

  /**
   * The flags Ownpace writes (0171 §5.3), lower-cased. A server keeps others
   * nobody set: `\Recent` is its note about a connection, and Stalwart adds
   * `$hasnoattachment` to a message it stores without an attachment.
   */
  const OWNPACE_FLAGS = new Set(['\\seen', '\\flagged', '\\draft', '\\answered', '$forwarded', '$junk', '$notjunk']);

  /**
   * The flags Ownpace writes that the server keeps on each copy of
   * `MESSAGE_ID`, sorted, read the way `countOnServer` reads, through its own
   * connection.
   */
  async function flagsOnServer(): Promise<string[][]> {
    return withClient(async (client) => {
      const lock = await client.getMailboxLock(MAILBOX);
      try {
        const messages = await client.fetchAll('1:*', { uid: true, envelope: true, flags: true }, { uid: true });
        return messages
          .filter((m) => bareId(m.envelope?.messageId) === bareId(MESSAGE_ID))
          .map((m) => [...(m.flags ?? new Set<string>())].filter((f) => OWNPACE_FLAGS.has(f.toLowerCase())).sort());
      } finally {
        lock.release();
      }
    });
  }

  function mappingJson(): string {
    return JSON.stringify({
      mappingId: '00000000-0000-4000-8000-00000000da01',
      tenantId: '00000000-0000-4000-8000-00000000da02',
      source: {
        type: 'imap-oauth2',
        host: STALWART_IMAP_HOST,
        port: STALWART_IMAP_PORT,
        user: 'source@dev.local',
        auth: { kind: 'login', passwordFromEnv: 'SOURCE_IMAP_PASSWORD_FOR_TEST' },
        tlsVerify: false,
      },
      // THE POINT OF THIS FILE.
      target: {
        type: 'imap-dav',
        host: STALWART_IMAP_HOST,
        port: STALWART_IMAP_PORT,
        user: TARGET_USER,
        auth: { kind: 'login', passwordFromEnv: PASSWORD_ENV },
        tls: true,
        tlsVerify: false,
      },
    });
  }

  describe('the imap-dav mail target against a real IMAP server', () => {
    let deps: Awaited<ReturnType<typeof buildDeps>> | undefined;
    let ledgerDb: ReturnType<typeof createPgDb> | undefined;
    let mailboxId = '';

    beforeAll(() => {
      // The `case 'imap-dav'` arm resolves both from the environment.
      process.env[PASSWORD_ENV] = TARGET_PASSWORD;
      process.env.SOURCE_IMAP_PASSWORD_FOR_TEST = 'source_password';
    });

    afterAll(async () => {
      await deps?.close();
      // Ours, because we opened it. `deps.close()` will not.
      await ledgerDb?.close();
    });

    it('the config parses, and buildDeps dispatches an imap-dav target', async () => {
      const config = parseMappingConfigJson(mappingJson());
      expect(config.target.type).toBe('imap-dav');
      ledgerDb = createPgDb(TEST_DATABASE_URL);
      deps = await buildDeps(config, { ledgerDb });
      expect(deps.target).toBeTruthy();
    });

    it('lands a real message, confirmed by an independent IMAP client', async () => {
      expect(deps, 'the dispatch test must have run first').toBeTruthy();
      // Nothing there BEFORE, or "it arrived" is unfalsifiable.
      expect(await countOnServer()).toBe(0);

      mailboxId = await deps!.target.ensureMailbox(FOLDER);
      expect(mailboxId).toBeTruthy();
      // Asserted separately from the count so a failure says WHICH half broke.
      // "0 messages" reads identically whether the mailbox is missing or the
      // append went somewhere else, and those are different bugs.
      expect(
        await mailboxPaths(),
        'ensureMailbox returned a name the server does not list',
      ).toContain(mailboxId);

      await deps!.target.upsertEmail(mailboxId, MESSAGE, []);

      expect(await countOnServer()).toBe(1);
      expect(
        await arrivalTimesOnServer(),
        'the server keeps the moment of copying, not the time the message arrived',
      ).toEqual([RECEIVED_AT]);
    });

    it('a second write adopts it rather than duplicating it', async () => {
      expect(mailboxId, 'the landing test must have run first').toBeTruthy();
      await deps!.target.upsertEmail(mailboxId, MESSAGE, []);
      expect(await countOnServer(), 'a second upsert duplicated the message').toBe(1);
    });

    it('landed unread: a message with no flags at the source gets none here (0171 §5.3)', async () => {
      expect(mailboxId, 'the landing test must have run first').toBeTruthy();
      expect(await flagsOnServer(), 'an unread message landed read').toEqual([[]]);
    });

    it('patches its flags by UID: what the source set, and what it took off (0171 §5.3)', async () => {
      expect(mailboxId, 'the landing test must have run first').toBeTruthy();
      const updateKeywords = deps!.target.updateKeywords?.bind(deps!.target);
      expect(updateKeywords, 'the imap-dav target cannot change a flag').toBeTruthy();
      // The copy's UID and UIDVALIDITY, as the ledger would hold them.
      const copy = await deps!.target.upsertEmail(mailboxId, MESSAGE, []);
      expect(copy.adopted).toBe(true);
      const written = copy.targetVersion !== undefined ? { expectedTargetVersion: copy.targetVersion } : {};

      await updateKeywords!(mailboxId, copy.targetId, { add: ['$seen', '$flagged'], remove: [] }, written);
      expect(await flagsOnServer()).toEqual([['\\Flagged', '\\Seen']]);

      await updateKeywords!(mailboxId, copy.targetId, { add: [], remove: ['$flagged'] }, written);
      expect(await flagsOnServer()).toEqual([['\\Seen']]);
      expect(await countOnServer(), 'a flag change moved, copied or removed the message').toBe(1);
    });
  });
}
