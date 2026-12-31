// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * LETTERS AS PEOPLE HAVE THEM, byte for byte, between two real mail servers
 * (0092 T8, 2026-12-31).
 *
 * *"Messages as verbatim RFC822 bytes"*, the feature matrix says, and the tests
 * copied letters of a tidy subject and a line of text. A mailbox of twenty years
 * holds others: an accent as one byte from before UTF-8, a subject cut in the middle
 * of a letter, a line of five thousand characters, a date that is none, a letter
 * forwarded whole inside another, a zero byte in a scan. Some of these are against
 * the standard, and they are somebody's letters all the same.
 *
 * So each goes from Dovecot to Stalwart, over JMAP and over IMAP, and from Stalwart
 * to Dovecot. What the new account gives back is compared with what the old one gave,
 * read by the test's own client: every byte, the marks (read, starred, answered,
 * draft) and the moment it arrived. Then the next pass has nothing to do, and the
 * check finds each letter and nothing extra.
 *
 * UUID family: `00920003-e29b-41d4-a716-4466554400XX`, built from a prefix.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asMappingId, asTenantId, type TargetReindexer, type TargetWriter } from '@openmig/shared';
import { ImapFlowDavMailTarget } from '../../connectors/src/imapflow-dav-target.ts';
import { ImapFlowSource } from '../../connectors/src/imapflow-source.ts';
import { JmapTargetWriter } from '../../connectors/src/jmap-target.ts';
import { createPgDb } from '../../ledger/src/db.ts';
import { PgCursorStore } from '../../ledger/src/cursor-store.ts';
import { PgLedger } from '../../ledger/src/ledger.ts';
import { createLedgerVerificationReader } from '../../ledger/src/verification-queries.ts';
import { startDovecotWithDots, type DovecotWithDots } from '../../testing/src/dovecot-with-dots.ts';
import { purgeAllMailboxes, withImapTestClient, type ImapTestClientConfig } from '../../testing/src/imap-test-client.ts';
import { seedMigration } from '../../testing/src/seeded-migration.ts';
import { confirmedList } from '../../testing/src/the-confirmed-list.ts';
import { runShadowPass } from './reconcile.ts';
import { createRealVerificationDeps } from './verification-implementations.ts';
import { runVerification } from './verification.ts';

const PG_CONNECTION_STRING = process.env.TEST_DATABASE_URL;
if (!PG_CONNECTION_STRING) {
  throw new Error(
    'TEST_DATABASE_URL is not set. Integration tests require Testcontainers to be running. ' +
      'Run: pnpm test:integration',
  );
}

const IMAP_HOST = process.env.STALWART_IMAP_HOST;
const IMAP_PORT = parseInt(process.env.STALWART_IMAP_PORT || '993', 10);
const JMAP_URL = process.env.STALWART_JMAP_URL;

if (!IMAP_HOST || !JMAP_URL) {
  console.warn('[letters-as-people-have-them] Skipping: Stalwart not available. Set STALWART_IMAP_HOST and STALWART_JMAP_URL to enable.');
  describe.skip('letters as people have them (Dovecot, Stalwart)', () => {
    it('skipped - Stalwart not configured', () => {
      expect(true).toBe(true);
    });
  });
} else {
  const P = '00920003-e29b-41d4-a716-4466554400';
  const TENANT = asTenantId(`${P}01`);
  const MAPPING = asMappingId(`${P}02`);

  const STALWART: ImapTestClientConfig = { host: IMAP_HOST, port: IMAP_PORT, user: 'source@dev.local', password: 'source_password' };
  const STALWART_NEW: ImapTestClientConfig = { ...STALWART, user: 'target@dev.local', password: 'target_password' };
  const RUN = `${process.pid}-${Math.floor(Math.random() * 1e6)}`;

  interface Letter {
    readonly what: string;
    readonly flags?: readonly string[];
    readonly arrived?: string;
    /** The whole letter, with `X-Letter` for the test to know it by. */
    readonly bytes: Buffer;
  }
  const latin1 = (text: string): Buffer => Buffer.from(text, 'latin1');
  const utf8 = (text: string): Buffer => Buffer.from(text, 'utf8');
  let number = 0;
  /** A letter with headers of its own beside the usual ones. `id: false` leaves the Message-ID to `headers`. */
  function letter(
    what: string,
    headers: readonly string[],
    body: Buffer | string,
    more: { readonly flags?: readonly string[]; readonly arrived?: string; readonly as?: (text: string) => Buffer; readonly id?: string | false } = {},
  ): Letter {
    const n = ++number;
    const as = more.as ?? utf8;
    const head = [
      `X-Letter: ${n}`,
      ...(more.id === false ? [] : [`Message-ID: ${more.id ?? `<${RUN}-${n}@letters.test>`}`]),
      ...(headers.some((h) => /^From:/i.test(h)) ? [] : ['From: Anna <anna@letters.test>']),
      ...headers,
    ];
    return {
      what,
      ...(more.flags ? { flags: more.flags } : {}),
      ...(more.arrived ? { arrived: more.arrived } : {}),
      bytes: Buffer.concat([as(`${head.join('\r\n')}\r\n\r\n`), typeof body === 'string' ? as(body) : body]),
    };
  }

  /** The letter that another one below carries whole, by the same Message-ID. */
  const CARRIED = letter('one that is forwarded whole in the next', ['Subject: the original'], 'Hello.\r\n');
  const LETTERS: ReadonlyArray<Letter> = [
    CARRIED,
    letter('one with another whole inside it', ['Subject: Fwd: the original', 'MIME-Version: 1.0', 'Content-Type: multipart/mixed; boundary=b1'],
      Buffer.concat([utf8('--b1\r\nContent-Type: text/plain\r\n\r\nSee below.\r\n--b1\r\nContent-Type: message/rfc822\r\n\r\n'), CARRIED.bytes, utf8('\r\n--b1--\r\n')])),
    letter('an accent as one byte, in the subject and the text', ['Subject: Café in Zoë\'s straat', 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=iso-8859-1', 'Content-Transfer-Encoding: 8bit'], 'Crème brûlée, één portie.\r\n', { as: latin1 }),
    letter('UTF-8 as it is in the headers', ['From: Zoë Łukasz <zoë@letters.test>', 'Subject: 日本語 en één €'], 'Tekst.\r\n'),
    letter('a subject cut in the middle of a letter', ['Subject: =?UTF-8?Q?Caf=C3?=\r\n =?UTF-8?Q?=A9_open?='], 'Tekst.\r\n'),
    letter('a subject of three thousand characters on one line', [`Subject: ${'lang '.repeat(600).trim()}`], 'Tekst.\r\n'),
    letter('a line of five thousand characters', ['Subject: long'], `${'x'.repeat(5000)}\r\n`),
    letter('spaces and tabs at the ends of its lines', ['Subject: spaces'], 'one  \r\ntwo\t\r\n\t\r\n   \r\nthree'),
    letter('a line of one dot, and one that begins with From', ['Subject: dots'], '.\r\n..\r\nFrom here on\r\n>From there\r\n'),
    letter('an attachment of three megabytes', ['Subject: scan', 'MIME-Version: 1.0', 'Content-Type: application/pdf; name="scan.pdf"', 'Content-Transfer-Encoding: base64'],
      `${Buffer.alloc(2_250_000, 'Ownpace').toString('base64').replace(/.{76}/g, '$&\r\n')}\r\n`),
    letter('a header of forty thousand characters', ['Subject: thread', `References: ${Array.from({ length: 1000 }, (_, i) => `<${i}-${RUN}@references.letters.test>`).join('\r\n ')}`], 'Tekst.\r\n'),
    letter('four hundred recipients', ['Subject: party', `To: ${Array.from({ length: 400 }, (_, i) => `Guest ${i} <guest${i}@letters.test>`).join(',\r\n ')}`], 'Tekst.\r\n'),
    letter('a date that is none', ['Subject: when', 'Date: gisteren om tien uur'], 'Tekst.\r\n', { arrived: '2003-07-01T08:30:00Z' }),
    letter('two dates and two subjects', ['Subject: one', 'Subject: two', 'Date: Tue, 01 Jul 2003 10:30:00 +0200', 'Date: Wed, 02 Jul 2003 10:30:00 +0200'], 'Tekst.\r\n'),
    letter('one from 1996, read and answered', ['Subject: old', 'Date: Mon, 04 Mar 1996 09:15:00 +0100'], 'Tekst.\r\n', { arrived: '1996-03-04T08:15:00Z', flags: ['\\Seen', '\\Answered'] }),
    letter('one starred and not read', ['Subject: star'], 'Tekst.\r\n', { flags: ['\\Flagged'], arrived: '2020-02-29T23:59:59Z' }),
    letter('a draft without a recipient', ['Subject: concept'], 'Beste', { flags: ['\\Draft', '\\Seen'] }),
    letter('no text at all', ['Subject: empty'], ''),
    letter('its Message-ID on the next line', [`Message-ID:\r\n <${RUN}-folded@letters.test>`, 'Subject: folded'], 'Tekst.\r\n', { id: false }),
    letter('its Message-ID without brackets', ['Subject: bare'], 'Tekst.\r\n', { id: `${RUN}-bare@letters.test` }),
    letter('a Message-ID with a space, a bracket and a quote in it', ['Subject: odd'], 'Tekst.\r\n', { id: `<${RUN} [odd] "q" 'a' %s (1)@letters.test>` }),
    letter('a Message-ID of six hundred characters', ['Subject: long id'], 'Tekst.\r\n', { id: `<${RUN}-${'i'.repeat(580)}@letters.test>` }),
    letter('two Message-IDs', [`Message-ID: <${RUN}-first@letters.test>`, `Message-ID: <${RUN}-second@letters.test>`, 'Subject: twice'], 'Tekst.\r\n', { id: false }),
    letter('a zero byte in what it carries', ['Subject: zero', 'MIME-Version: 1.0', 'Content-Type: application/octet-stream', 'Content-Transfer-Encoding: 8bit'], Buffer.from([0x25, 0x50, 0x00, 0x01, 0xff, 0x0d, 0x0a])),
    letter('a line feed and a carriage return, each on its own', ['Subject: ends'], 'one\ntwo\rthree\r\n'),
  ];

  interface Held {
    readonly bytes: Buffer;
    readonly flags: string;
    readonly arrived: string;
  }
  const MARKS = ['\\Answered', '\\Draft', '\\Flagged', '\\Seen'];
  /** What an account's inbox gives back, by the letter's own number. */
  const read = (at: ImapTestClientConfig): Promise<Map<number, Held[]>> =>
    withImapTestClient(at, async (client) => {
      const held = new Map<number, Held[]>();
      const lock = await client.getMailboxLock('INBOX');
      try {
        for (const message of await client.fetchAll('1:*', { uid: true, source: true, flags: true, internalDate: true }, { uid: true })) {
          const bytes = message.source!;
          const n = Number(/^X-Letter: (\d+)/m.exec(bytes.toString('latin1'))?.[1]);
          const one = {
            bytes,
            flags: MARKS.filter((mark) => message.flags?.has(mark)).join(' '),
            arrived: new Date(message.internalDate!).toISOString(),
          };
          held.set(n, [...(held.get(n) ?? []), one]);
        }
      } finally {
        lock.release();
      }
      return held;
    });

  /** The first place where two letters differ, in words. */
  function difference(was: Buffer, is: Buffer): string {
    if (was.equals(is)) return '';
    let at = 0;
    while (at < was.length && was[at] === is[at]) at += 1;
    const around = (b: Buffer) => JSON.stringify(b.subarray(Math.max(0, at - 20), at + 40).toString('latin1'));
    return `${was.length} bytes became ${is.length}; at ${at} ${around(was)} became ${around(is)}`;
  }
  const asItIs = (letter: Buffer): Buffer => letter;
  /**
   * What Dovecot makes of any letter by itself, whoever puts it there: each line end is
   * CRLF, and a zero byte, for which IMAP has no sign in a text, is 0x80.
   */
  const asDovecotKeepsIt = (letter: Buffer): Buffer =>
    latin1(letter.toString('latin1').replace(/\r?\n/g, '\r\n').replaceAll('\0', '\x80'));
  /** What became of each letter, by what it is: `the same`, or what differs. */
  function compared(was: Map<number, Held[]>, is: Map<number, Held[]>, kept: (letter: Buffer) => Buffer): Record<string, string> {
    return Object.fromEntries(
      LETTERS.map((one, i) => {
        const before = was.get(i + 1)?.[0];
        const after = is.get(i + 1) ?? [];
        if (!before) return [one.what, 'not in the old account'];
        if (after.length !== 1) return [one.what, `${after.length} copies`];
        const differs = [
          difference(kept(before.bytes), after[0]!.bytes),
          before.flags === after[0]!.flags ? '' : `marks ${before.flags || 'none'} became ${after[0]!.flags || 'none'}`,
          before.arrived === after[0]!.arrived ? '' : `arrived ${before.arrived} became ${after[0]!.arrived}`,
        ].filter(Boolean);
        return [one.what, differs.join('; ') || 'the same'];
      }),
    );
  }
  const ALL_THE_SAME = Object.fromEntries(LETTERS.map((one) => [one.what, 'the same']));

  describe('letters as people have them (Dovecot, Stalwart)', () => {
    const db = createPgDb(PG_CONNECTION_STRING);
    const ledger = new PgLedger(db);
    const cursors = new PgCursorStore(db);
    let dovecot: DovecotWithDots;
    let dots: ImapTestClientConfig;

    beforeAll(async () => {
      dovecot = await startDovecotWithDots();
      dots = dovecot.account(`letters-${RUN}@dots.test`);
      for (const at of [STALWART, STALWART_NEW]) await withImapTestClient(at, purgeAllMailboxes);
      const refused: string[] = [];
      await dovecot.prepare(async () => {
        for (const [at, server] of [[dots, 'Dovecot'], [STALWART, 'Stalwart']] as const) {
          await withImapTestClient(at, async (client) => {
            for (const one of LETTERS) {
              await client
                .append('INBOX', one.bytes, [...(one.flags ?? [])], new Date(one.arrived ?? '2026-12-30T12:00:00Z'))
                .catch((err: unknown) => refused.push(`${server}: ${one.what}: ${(err as { responseText?: string }).responseText ?? String(err)}`));
            }
          });
        }
        // An old account that takes no such letter has none, and then nothing is asked of its copy.
        expect(refused).toEqual([]);
      });
    }, 300_000);

    beforeEach(async () => {
      await seedMigration(db.$pool, P, { source: { kind: 'imap' }, target: { kind: 'imap' } });
      await withImapTestClient(STALWART_NEW, purgeAllMailboxes);
    }, 120_000);

    afterAll(async () => {
      await db.$pool.query('DELETE FROM tenant WHERE id = $1', [TENANT]);
      await db.close();
      for (const at of [STALWART, STALWART_NEW]) await withImapTestClient(at, purgeAllMailboxes);
      await dovecot?.stop();
    }, 120_000);

    const overImap = (at: ImapTestClientConfig) => {
      const target = new ImapFlowDavMailTarget({
        host: at.host,
        port: at.port,
        tls: at.tls ?? true,
        username: at.user,
        password: at.password,
        rejectUnauthorized: false,
      });
      return { target, close: () => target.disconnect() };
    };
    const overJmap = (at: ImapTestClientConfig) => ({
      target: new JmapTargetWriter({ baseUrl: JMAP_URL, username: at.user, password: at.password }),
      close: async () => {},
    });

    it.each<
      [
        string,
        {
          readonly from: () => ImapTestClientConfig;
          readonly to: () => ImapTestClientConfig;
          readonly end: (at: ImapTestClientConfig) => { readonly target: TargetWriter & TargetReindexer; readonly close: () => Promise<void> };
          readonly kept: (letter: Buffer) => Buffer;
        },
      ]
    >([
      ['from Dovecot to Stalwart, over JMAP', { from: () => dots, to: () => STALWART_NEW, end: overJmap, kept: asItIs }],
      ['from Dovecot to Stalwart, over IMAP', { from: () => dots, to: () => STALWART_NEW, end: overImap, kept: asItIs }],
      [
        'from Stalwart to Dovecot',
        { from: () => STALWART, to: () => dovecot.account(`letters-new-${RUN}@dots.test`), end: overImap, kept: asDovecotKeepsIt },
      ],
    ])('arrive as they were %s', async (_way, { from, to, end, kept }) => {
      const at = to();
      const using = async <T>(run: (target: TargetWriter & TargetReindexer) => Promise<T>): Promise<T> => {
        const { target, close } = end(at);
        try {
          return await run(target);
        } finally {
          await close();
        }
      };
      const pass = () =>
        using((target) =>
          runShadowPass({
            tenantId: TENANT,
            mappingId: MAPPING,
            ledger,
            cursors,
            source: new ImapFlowSource({
              host: from().host,
              port: from().port,
              tls: from().tls ?? true,
              auth: { user: from().user, password: from().password },
              authType: 'LOGIN',
              rejectUnauthorized: false,
            }),
            target,
            sourceIsAuthorityOnExistence: true,
            stillTheAuthority: async () => true,
          }),
        );

      const was = await read(from());
      const first = await pass();
      const failed = await ledger.listFailures(TENANT, MAPPING);
      expect(failed.map((f) => f.lastError)).toEqual([]);
      expect(compared(was, await read(at), kept)).toEqual(ALL_THE_SAME);
      expect(first).toMatchObject({ created: LETTERS.length, adopted: 0 });

      expect(await pass()).toMatchObject({ created: 0, adopted: 0 });

      const { mail } = await using((target) =>
        runVerification(
          createRealVerificationDeps({
            tenantId: TENANT,
            mappingId: MAPPING,
            config: {
              checksumSamplePercentage: 100,
              minSampleSize: LETTERS.length,
              maxSampleSize: 1000,
              requiredMatchPercentage: 1,
              maxDiscrepancyPercentage: 0,
              verifyMail: true,
              verifyCalendar: false,
              verifyContacts: false,
              verifyFiles: false,
              verifyTasks: false,
            },
            verificationReader: createLedgerVerificationReader({ connectionString: PG_CONNECTION_STRING }),
            targetReindexer: target,
          }),
        ),
      );
      // It asks for the bytes that were read. A letter that the new server keeps in its own
      // way is found, and is never called different (0092 T11): not measured where nothing
      // odd is left in it, and the same where its line ends alone were mended.
      expect(mail).toMatchObject({
        status: 'PASS',
        sourceCount: LETTERS.length,
        targetCount: LETTERS.length,
        missingOnTarget: 0,
        extraOnTarget: 0,
        checksumMismatches: 0,
      });
      const rewritten = LETTERS.filter(({ bytes }) => !kept(bytes).equals(bytes)).length;
      expect(mail!.checksumMatches).toBeGreaterThanOrEqual(LETTERS.length - rewritten);
      // And so says the confirmed list: each is there, and none is called different (0117 T2).
      const { verified = 0, present = 0, ...rest } = (await using((email) => confirmedList({ pool: db.$pool, tenantId: TENANT, mappingId: MAPPING, targets: { email } }))).email ?? {};
      expect([verified + present, rest]).toEqual([LETTERS.length, {}]);
      expect(verified).toBeGreaterThanOrEqual(LETTERS.length - rewritten);
    }, 240_000);
  });
}
