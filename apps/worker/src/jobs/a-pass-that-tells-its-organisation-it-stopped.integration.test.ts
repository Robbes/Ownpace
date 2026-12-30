// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A PASS THAT TELLS ITS ORGANISATION IT STOPPED (workplan 0030 T2).
 *
 * A migration that only a person can start again, because the sign-in of an
 * account has ended, says so by mail, once.
 * `a-connection-that-ended-is-told-once.unit.test.ts` holds what is told and
 * when, over run rows it writes out itself, on the in-process database, and
 * catches the message before it is sent. This runs the whole pass on a real
 * PostgreSQL: the worker's own run for `run-delta-sync`, on the pools its task
 * opens (`openTaskPools`: `app_user`, under row security), with the rows it
 * leaves, and its mail goes over SMTP to a mail server in this process. So it
 * is the mail server that says who was written to.
 *
 * Only the two accounts are stood in for: a data type's copy gets through, or
 * meets a sign-in that has ended, in Google's own words.
 *
 *  - one mail when it stops, to the active owners and admins of that
 *    organisation and to nobody else: no member, nobody who left, nobody who
 *    has not joined, and nobody of the organisation beside it, whose own
 *    migration stopped the same way;
 *  - none from the passes after it, until the data type got through again and
 *    stops anew;
 *  - a mail the server would not take is owed: the next pass that fails sends it;
 *  - so is the mail of a worker that stopped before the server had it, which was
 *    lost until 2026-12-24: the queue's next try of the pass sends it. One that
 *    stopped once the server had it sends a second copy, and then no more;
 *  - and the digest, by its own run over the same rows, names the migration and
 *    the data type every morning until that data type got through;
 *  - and nobody at all, by mail or digest, when the provider refused this
 *    service's own application: no account ended, and only we can mend it
 *    (2026-12-30, `token-refusal.ts`).
 *
 * Handed its database (`an-integration-test-is-handed-its-database`): it reads
 * `TEST_DATABASE_URL`, derives both roles' URLs from it, sets them before the
 * task is imported, and puts them back after. The database is shared, so every
 * mail counted is about this file's own two organisations.
 *
 * UUID family: 0030b2e0-e29b-41d4-a716-44665544xxxx.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { createServer, type Server, type Socket } from 'node:net';
import { Pool } from 'pg';
import type { JobRunnerPort, RunContext } from './run-context.ts';

/** The old account of whichever migration is copied: its sign-in works, or has ended, or our own application is refused. */
type Account = 'works' | 'signed out' | 'our application refused';
const oldAccount = vi.hoisted(() => ({ is: 'works' as string }));
/** What Entra answers once the client secret of an application has ended, in its own words. */
const ENTRA_SAID = "invalid_client: AADSTS7000222: The provided client secret keys for app 'ours' are expired.";

vi.mock('@openmig/core', async (importOriginal) => {
  const core = await importOriginal<typeof import('@openmig/core')>();
  const { OurApplicationRefused, withFailureCategory } = await import('@openmig/shared');
  return {
    ...core,
    runShadowPass: async () => {
      if (oldAccount.is === 'signed out') {
        throw core.withFailureSide('source', new Error('invalid_grant: Token has been expired or revoked.'));
      }
      if (oldAccount.is === 'our application refused') {
        // As the connector throws it on managed (`ourApplicationRefused`, whose own test reads each provider's answer).
        throw core.withFailureSide('source', withFailureCategory('fault_on_our_side', new OurApplicationRefused(ENTRA_SAID)));
      }
      return { collectionsListed: 1, scanned: 2, created: 0, updated: 0, adopted: 0, skipped: 2 };
    },
  };
});
vi.mock('@openmig/orchestration/build-deps-from-mapping', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/orchestration/build-deps-from-mapping')>()),
  buildDepsFromMapping: () => Promise.resolve({ close: () => Promise.resolve() }),
}));

const PG = process.env.TEST_DATABASE_URL;
if (!PG) throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');

const urlWith = (change: (url: URL) => void): string => {
  const url = new URL(PG);
  change(url);
  return url.toString();
};

const P = '0030b2e0-e29b-41d4-a716-4466554400';
/** Two organisations with the same people's roles, each with one migration of mail. */
const JANSEN = { tenant: `${P}01`, old: `${P}11`, fresh: `${P}12`, from: `${P}21`, to: `${P}22`, mapping: `${P}31`, name: 'Oude mail 0030b2e0' };
const BESIDE = { tenant: `${P}02`, old: `${P}13`, fresh: `${P}14`, from: `${P}23`, to: `${P}24`, mapping: `${P}32`, name: 'Old mail 0030b2e0' };
const ORGANISATIONS = [JANSEN, BESIDE] as const;

interface Mail {
  readonly to: readonly string[];
  readonly text: string;
}

/**
 * A mail server that takes every mail, or none for now. Or that answers no more
 * from a moment on, `before` it has the mail or `after`: a pass then waits for
 * it for ever, and what it has written by then is what a worker leaves that was
 * stopped there.
 */
const mailServer = {
  taking: true,
  silent: undefined as 'before' | 'after' | undefined,
  /** Called when it goes silent. */
  wentSilent: () => {},
  taken: [] as Mail[],
  sockets: new Set<Socket>(),
  server: undefined as Server | undefined,
};

function listen(): Promise<number> {
  const server = createServer((socket) => {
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
  });
  mailServer.server = server;
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve((server.address() as { port: number }).port)));
}

/** A pass asks nothing of the runner it runs on. */
const NOTHING_ASKED: JobRunnerPort = {
  name: 'pg-boss',
  enqueue: () => Promise.reject(new Error('a pass enqueues nothing')),
  enqueueAndWait: () => Promise.reject(new Error('a pass waits for nothing')),
  verdict: () => Promise.reject(new Error('a pass asks after no run')),
  cancel: () => Promise.reject(new Error('a pass cancels no run')),
};

let owner: Pool;
type Job = (payload: unknown, context: RunContext) => Promise<unknown>;
let runPass: Job;
let runDigest: Job;
let passes = 0;

/** One pass of an organisation's migration, as the runner starts it, and the mails it sent. Its first try, or a later one. */
async function aPass(of: (typeof ORGANISATIONS)[number], account: Account, attempt = 1): Promise<Mail[]> {
  oldAccount.is = account;
  const before = mailServer.taken.length;
  if (attempt === 1) passes += 1;
  const ran = runPass(
    { tenantId: of.tenant, mappingId: of.mapping },
    { runId: `0030b2e0-pass-${passes}`, attempt, runner: NOTHING_ASKED },
  );
  // What a pass fails with is its data type's failure, whatever became of the mail.
  if (account === 'signed out') await expect(ran).rejects.toThrow(/^email sync failed \(auth_expired\)/);
  else if (account === 'our application refused') await expect(ran).rejects.toThrow(/^email sync failed \(fault_on_our_side\)/);
  else await ran;
  return mailServer.taken.slice(before);
}

/** Passes that wait for a silent mail server, ended once their case is done with. */
const stopped: Array<Promise<unknown>> = [];

/**
 * A pass whose worker stops while its mail is on its way: `before` the mail
 * server has it, or `after`. Nothing it would have done from there on is done
 * before the case has ended.
 */
async function aPassCutOff(of: (typeof ORGANISATIONS)[number], when: 'before' | 'after'): Promise<void> {
  oldAccount.is = 'signed out';
  passes += 1;
  const silent = new Promise<void>((resolve) => Object.assign(mailServer, { silent: when, wentSilent: resolve }));
  stopped.push(
    runPass({ tenantId: of.tenant, mappingId: of.mapping }, { runId: `0030b2e0-pass-${passes}`, attempt: 1, runner: NOTHING_ASKED }).catch(
      () => undefined,
    ),
  );
  await silent;
  mailServer.silent = undefined;
}

/** What this morning's digest sent JANSEN. It goes over every organisation there is. */
async function theDigest(): Promise<Mail[]> {
  const before = mailServer.taken.length;
  await runDigest({}, { runId: '0030b2e0-digest', runner: NOTHING_ASKED });
  return mailServer.taken.slice(before).filter((mail) => mail.to.includes('owner@jansen.example.test'));
}

const forgetTheRows = () => owner.query('DELETE FROM tenant WHERE id = ANY($1::uuid[])', [ORGANISATIONS.map((o) => o.tenant)]);

beforeAll(async () => {
  owner = new Pool({ connectionString: PG });
  await forgetTheRows();
  for (const o of ORGANISATIONS) {
    const reads = o === JANSEN ? { notifications: { digest: 'daily', locale: 'nl' } } : {};
    await owner.query(`INSERT INTO tenant (id, name, status, settings) VALUES ($1, $2, 'active', $3)`, [o.tenant, o.name, reads]);
    const at = o === JANSEN ? 'jansen.example.test' : 'beside.example.test';
    for (const [who, role, status] of [
      ['owner', 'owner', 'active'],
      ['admin', 'admin', 'active'],
      ['left', 'owner', 'removed'],
      ['asked', 'admin', 'invited'],
    ]) {
      await owner.query(`INSERT INTO tenant_member (tenant_id, user_id, email, role, status) VALUES ($1, $2, $3, $4, $5)`, [
        o.tenant,
        `${who}-0030b2e0`,
        `${who}@${at}`,
        role,
        status,
      ]);
    }
    for (const [connection, box, role, kind] of [
      [o.old, o.from, 'source', 'gmail'],
      [o.fresh, o.to, 'target', 'nextcloud'],
    ]) {
      await owner.query(
        `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1, $2, $3, $4, $4, '{}', 'connected')`,
        [connection, o.tenant, role, kind],
      );
      await owner.query(`INSERT INTO mailbox (id, tenant_id, connection_id, kind) VALUES ($1, $2, $3, 'user')`, [box, o.tenant, connection]);
    }
    await owner.query(
      `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, name, status) VALUES ($1, $2, $3, $4, $5, 'active')`,
      [o.mapping, o.tenant, o.from, o.to, o.name],
    );
    await owner.query(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, 'email', true)`, [o.tenant, o.mapping]);
  }

  vi.stubEnv('APP_DATABASE_URL', urlWith((url) => Object.assign(url, { username: 'app_user', password: 'app_password' })));
  vi.stubEnv('SYSTEM_DATABASE_URL', urlWith((url) => url.searchParams.set('options', '-c role=ownpace_system')));
  vi.stubEnv('SMTP_HOST', '127.0.0.1');
  vi.stubEnv('SMTP_PORT', String(await listen()));
  vi.stubEnv('NOTIFY_FROM', 'ownpace@example.test');
  vi.stubEnv('NOTIFY_TO', 'operator@example.test');
  vi.stubEnv('WEB_URL', 'https://app.example.test');
  // The Alpha has no data ceiling a pass would have to read.
  vi.stubEnv('OWNPACE_STAGE', 'alpha');
  ({ runDeltaSyncRun: runPass } = await import('./run-delta-sync.ts'));
  ({ managedDigestRun: runDigest } = await import('./managed-digest.ts'));
}, 120_000);

beforeEach(async () => {
  mailServer.taking = true;
  await owner.query('DELETE FROM run WHERE tenant_id = ANY($1::uuid[])', [ORGANISATIONS.map((o) => o.tenant)]);
});

afterEach(async () => {
  for (const socket of mailServer.sockets) socket.destroy();
  await Promise.all(stopped.splice(0));
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await new Promise<void>((resolve) => (mailServer.server ? mailServer.server.close(() => resolve()) : resolve()));
  await forgetTheRows();
  await owner.end();
});

describe('a pass whose migration stopped until somebody acts', () => {
  it('writes once to the active owners and admins of its own organisation, and again when it stops anew', async () => {
    expect(await aPass(JANSEN, 'works')).toEqual([]);

    const [told, ...more] = await aPass(JANSEN, 'signed out');
    expect(more).toEqual([]);
    expect([...told!.to].sort()).toEqual(['admin@jansen.example.test', 'owner@jansen.example.test']);
    // In the organisation's language, about its migration, with the page where it is put right.
    expect(told!.text).toContain('Migratie: Oude mail 0030b2e0');
    expect(told!.text).toContain('https://app.example.test/connections');

    expect(await aPass(JANSEN, 'signed out'), 'the next pass').toEqual([]);
    expect(await aPass(JANSEN, 'signed out'), 'and the one after it').toEqual([]);

    // The organisation beside it stopped the same way: told of its own, and of nothing else.
    const [beside, ...besideMore] = await aPass(BESIDE, 'signed out');
    expect(besideMore).toEqual([]);
    expect([...beside!.to].sort()).toEqual(['admin@beside.example.test', 'owner@beside.example.test']);
    expect(beside!.text).toContain('Migration: Old mail 0030b2e0');

    expect(await aPass(JANSEN, 'works'), 'somebody signed in again').toEqual([]);
    const again = await aPass(JANSEN, 'signed out');
    expect(again.map((mail) => [...mail.to].sort())).toEqual([['admin@jansen.example.test', 'owner@jansen.example.test']]);
  });

  it('owes a mail the mail server would not take, and the next pass that fails sends it, once', async () => {
    mailServer.taking = false;
    expect(await aPass(JANSEN, 'signed out')).toEqual([]);
    mailServer.taking = true;
    const sent = await aPass(JANSEN, 'signed out');
    expect(sent.map((mail) => [...mail.to].sort())).toEqual([['admin@jansen.example.test', 'owner@jansen.example.test']]);
    expect(await aPass(JANSEN, 'signed out')).toEqual([]);
  });

  it('owes the mail of a worker that stopped before it was sent, and the next try of that pass sends it, once', async () => {
    await aPassCutOff(JANSEN, 'before');
    const sent = await aPass(JANSEN, 'signed out', 2);
    expect(sent.map((mail) => [...mail.to].sort()), 'nobody was told, and nobody is going to be').toEqual([
      ['admin@jansen.example.test', 'owner@jansen.example.test'],
    ]);
    expect(await aPass(JANSEN, 'signed out', 3), 'the last try').toEqual([]);
    expect(await aPass(JANSEN, 'signed out'), 'the next pass').toEqual([]);
  });

  it('sends it a second time when the worker stopped once the mail server had it, and then no more', async () => {
    const before = mailServer.taken.length;
    await aPassCutOff(JANSEN, 'after');
    expect(mailServer.taken.slice(before), 'the mail server has it, and nothing says so').toHaveLength(1);
    expect(await aPass(JANSEN, 'signed out', 2), 'better twice than never').toHaveLength(1);
    expect(await aPass(JANSEN, 'signed out', 3)).toEqual([]);
    expect(await aPass(JANSEN, 'signed out')).toEqual([]);
  });

  it('is in the digest every morning, by its name and its data type, until that got through', async () => {
    await aPass(JANSEN, 'works');
    expect(await theDigest(), 'nothing waits for anybody').toEqual([]);

    await aPass(JANSEN, 'signed out');
    for (const morning of ['the first morning', 'the next one, though the mail was sent once']) {
      const said = await theDigest();
      expect(said.map((mail) => [...mail.to].sort()), morning).toEqual([['admin@jansen.example.test', 'owner@jansen.example.test']]);
      expect(said[0]!.text, morning).toMatch(
        /Migratie: Oude mail 0030b2e0\n {2}- mislukt, en gaat niet verder zonder u \([^)]+\): E-mail\n/,
      );
      expect(await aPass(JANSEN, 'signed out'), morning).toEqual([]);
    }

    await aPass(JANSEN, 'works');
    expect(await theDigest(), 'somebody signed in again').toEqual([]);
  });

  it('writes to nobody when it was our own application that the provider refused, and still does once a sign-in ends', async () => {
    for (const pass of ['the first pass', 'the next one', 'and the third, which tells of any other cause']) {
      expect(await aPass(JANSEN, 'our application refused'), pass).toEqual([]);
    }
    // What the person's pages read is our own sentence, with nothing the provider said.
    const { rows } = await owner.query<{ last_error: string; last_error_category: string }>(
      `SELECT last_error, last_error_category FROM migration_status WHERE mapping_id = $1 AND domain = 'email'`,
      [JANSEN.mapping],
    );
    expect(rows[0]!.last_error_category).toBe('fault_on_our_side');
    expect(rows[0]!.last_error).toMatch(/^Something went wrong copying the /);
    expect(rows[0]!.last_error).not.toMatch(/invalid_client|AADSTS/);
    expect(await theDigest(), 'nothing waits for anybody').toEqual([]);

    expect(await aPass(JANSEN, 'signed out'), 'their sign-in did end, after it').toHaveLength(1);
  });
});
