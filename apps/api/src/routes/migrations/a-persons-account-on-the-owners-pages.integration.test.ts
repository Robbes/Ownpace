// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A PERSON'S OWN ACCOUNT, ON THE ORGANISATION'S PAGES (ADR-0035 decision 5).
 *
 * Whoever is migrated can give us the way into their account through a link of
 * their own. The organisation then sees how much there is and what went wrong,
 * and not whose folder or file it was. `what-the-owners-pages-do-not-name.unit.test.ts`
 * walks every read of a migration for that, on the in-process database, with
 * the sign-in replaced and every row written out by hand. This asks the served
 * API on PostgreSQL, and writes nothing out that the product writes itself:
 *
 *  - the person's password is stored by the ending of their link, and the
 *    permission is taken back by the progress page's own function, so what the
 *    pages go by is the mark those two leave;
 *  - the count, the run, the failed item and the state of the data types are
 *    written by the stores a pass writes them with, and the report is the
 *    check's own, over what that pass recorded;
 *  - all of it, and every page, as `app_user`, under row security, the pages
 *    for a real sign-in and its membership.
 *
 * Three migrations get the same rows and differ in whose account they read:
 * the person's, the person's with the permission taken back, and one of the
 * organisation's own. That last one shows every name, which is the control.
 *
 * UUID family: 0035c700-e29b-41d4-a716-44665544xxxx.
 */

process.env.JWT_SECRET = 'test-secret-for-integration-tests';
process.env.SECRET_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Pool } from 'pg';
import supertest from 'supertest';
import jwt from 'jsonwebtoken';
import {
  PgDiscoveryStore,
  PgLedger,
  PgMigrationStatusStore,
  RunStore,
  createLedgerVerificationReader,
  expiryFromDays,
  tenantScopedDb,
  verificationRun,
  withTenant,
} from '@openmig/ledger';
import { createRealVerificationDeps, runVerification } from '@openmig/core';
import { SecretStore } from '@openmig/core/secret-store';
import { issuePersonLink } from '@openmig/managed';
import {
  PROVIDER_WORDS_WITHHELD,
  asMappingId,
  asTenantId,
  naturalKeyHash,
  type ConfirmedListQueue,
  type TargetEntry,
  type TargetReindexer,
} from '@openmig/shared';

const PG = process.env.TEST_DATABASE_URL;
if (!PG) throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');

const appUserUrl = (u: string): string => {
  const url = new URL(u);
  url.username = 'app_user';
  url.password = 'app_password';
  return url.toString();
};
process.env.APP_DATABASE_URL = appUserUrl(PG);

import app from '../../index.ts';
import { seedMembership } from '../../__tests__/seed-membership.ts';
import { storePersonPassword } from './person-grant-ending.ts';
import { readPersonGrantSubject } from './person-grant-subject.ts';
import { withdrawGrant } from '../withdraw-grant.ts';

const P = '0035c700-e29b-41d4-a716-4466554400';
const TENANT = asTenantId(`${P}01` as never);
const OWNER = 'user-0035c700';
const PERSON = `${P}41`;
/** The saved accounts: the person's, the organisation's own, and the new system. */
const THEIR_ACCOUNT = `${P}11`;
const OUR_ACCOUNT = `${P}12`;
const NEW_SYSTEM = `${P}13`;
const NEW_BOX = `${P}23`;

const MIGRATIONS = {
  theirs: asMappingId(`${P}31` as never),
  takenBack: asMappingId(`${P}32` as never),
  ours: asMappingId(`${P}33` as never),
} as const;

/** What stands in every place a pass, a count or a check can leave a name: a folder, and an item in it. */
const FOLDER = 'Divorce-lawyer-0035c700';
const ITEM = 'Letter to the court 0035c700';
/** One somebody decided to leave behind: on no queue any more, and named in the report (2026-12-30). */
const LEFT = 'Notice of appeal 0035c700';

/** The pages of one migration that show an account's names, where the account is the organisation's own. */
const PAGES = [
  '',
  '/completion-report',
  '/confirmed-list',
  '/confirmed-list/export',
  '/discovery',
  '/failures',
  '/runs',
  '/verify/report',
] as const;

describe("the organisation's pages of an account a person connected", () => {
  let owner: Pool;
  let asTheApp: Pool;
  const request = supertest(app);

  const read = async (mapping: string, page: string) => {
    const token = jwt.sign({ sub: OWNER, tenantId: TENANT, role: 'owner', email: 'owner@0035c700.example.test' }, process.env.JWT_SECRET!);
    const res = await request.get(`/api/migrations/${mapping}${page}`).set('Authorization', `Bearer ${token}`);
    expect(res.status, `${page}: ${res.text}`).toBe(200);
    return res;
  };

  /** What a count, a pass and a check leave behind, by the product's own writers. */
  const aPassAndACheck = async (mapping: ReturnType<typeof asMappingId>) => {
    const refused = `SELECT "${FOLDER}" failed`;
    await withTenant(asTheApp, TENANT, async (db) => {
      const counts = new PgDiscoveryStore(db);
      await counts.upsertDiscovery(TENANT, mapping, 'email', {
        collections: 3,
        items: 20,
        bytes: 900,
        perCollection: [
          { name: FOLDER, items: 20, bytes: 900 },
          { name: 'Deleted Items', items: 10, excluded: 'trash' },
          { name: `Deleted Items/${FOLDER}`, items: 4, excluded: 'trash' },
        ],
      });
      await counts.recordDiscoveryError(TENANT, mapping, 'calendar', `PROPFIND on /calendars/${FOLDER} failed`);

      const ledger = new PgLedger(db);
      const kept = {
        tenantId: TENANT,
        mappingId: mapping,
        collection: FOLDER,
        contentHash: 'c',
        targetId: 't',
        sizeBytes: 10,
        createdAt: new Date().toISOString(),
      };
      await ledger.recordIfAbsent({ ...kept, itemType: 'calendar', naturalKeyHash: naturalKeyHash('meeting'), status: 'copied' });
      await ledger.recordFailure(
        { ...kept, itemType: 'email', naturalKeyHash: naturalKeyHash('letter'), displayName: ITEM, status: 'failed' },
        refused,
        { park: true, side: 'source' },
      );
      await ledger.recordFailure(
        { ...kept, itemType: 'email', naturalKeyHash: naturalKeyHash('notice'), displayName: LEFT, status: 'failed' },
        refused,
        { park: true, side: 'source', category: 'source_refused' },
      );
      expect(await ledger.resolveFailure(TENANT, mapping, naturalKeyHash('notice'), 'accept')).toBe(true);
      const states = new PgMigrationStatusStore(db);
      for (const domain of ['email', 'calendar'] as const) await states.initDomainStatus(TENANT, mapping, domain);
      await states.markFailed(TENANT, mapping, 'email', refused, 'source', '0035c7aa');

      const runs = new RunStore(db);
      const run = await runs.startRun({ tenantId: TENANT, mappingId: mapping, kind: 'incremental' });
      await runs.logEvent(TENANT, run, 'info', 'pass started');
      await runs.logEvent(TENANT, run, 'error', `email sync failed: ${refused}`);
      await runs.finishRun(run, 'failed', {
        itemsProcessed: 7,
        errors: 1,
        unreadCollections: [{ error: `LIST "${FOLDER}" failed`, reference: '0035c7bb' }],
      });
    });

    // The check, over what was recorded, against a new system that cannot list one calendar.
    const listing = (listEntries: () => AsyncIterable<TargetEntry>) => ({ listEntries }) as unknown as TargetReindexer;
    const report = await runVerification(
      createRealVerificationDeps({
        tenantId: TENANT,
        mappingId: mapping,
        config: {
          checksumSamplePercentage: 5,
          minSampleSize: 10,
          maxSampleSize: 1000,
          requiredMatchPercentage: 0.99,
          maxDiscrepancyPercentage: 0.01,
          verifyMail: true,
          verifyCalendar: true,
          verifyContacts: false,
          verifyFiles: false,
          verifyTasks: false,
        },
        verificationReader: createLedgerVerificationReader({ db: tenantScopedDb(asTheApp, TENANT) }),
        targetReindexers: {
          mail: listing(async function* () {}),
          calendar: listing(() => {
            throw new Error(`listing "${FOLDER}" was refused`);
          }),
        },
      }),
    );
    await withTenant(asTheApp, TENANT, (db) =>
      db.insert(verificationRun).values({
        tenantId: TENANT,
        mappingId: mapping,
        state: 'done',
        finishedAt: new Date(),
        report: { [mapping]: report },
      }),
    );
  };

  beforeAll(async () => {
    owner = new Pool({ connectionString: PG });
    asTheApp = new Pool({ connectionString: process.env.APP_DATABASE_URL });
    await owner.query(`DELETE FROM tenant WHERE id = $1`, [TENANT]);
    await owner.query(`INSERT INTO tenant (id, name) VALUES ($1, 'Names 0035c700')`, [TENANT]);
    await seedMembership(owner, TENANT, OWNER);

    // What the owner saved: the person's account by its address alone, their
    // own old mail server with its password, and the new system.
    const password = JSON.stringify(
      SecretStore.encryptCredentials({ username: 'office@old.example', password: 'fixture-not-a-password' }).encrypted,
    );
    for (const [connection, role, kind, config, secret] of [
      [THEIR_ACCOUNT, 'source', 'apple', { user: 'gita@icloud.example' }, null],
      [OUR_ACCOUNT, 'source', 'imap', { host: 'imap.old.example', port: 993 }, password],
      [NEW_SYSTEM, 'target', 'nextcloud', { url: 'https://dav.example.invalid/remote.php/dav' }, password],
    ] as const) {
      await owner.query(
        `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status, secret_ref)
         VALUES ($1, $2, $3, $4, $4, $5::jsonb, 'connected', $6)`,
        [connection, TENANT, role, kind, JSON.stringify(config), secret],
      );
    }
    const mailbox = (id: string, connection: string) =>
      owner.query(`INSERT INTO mailbox (id, tenant_id, connection_id, kind) VALUES ($1, $2, $3, 'user')`, [id, TENANT, connection]);
    await mailbox(NEW_BOX, NEW_SYSTEM);
    await owner.query(`INSERT INTO person (id, tenant_id, display_name) VALUES ($1, $2, 'Gita')`, [PERSON, TENANT]);
    for (const [name, mapping] of Object.entries(MIGRATIONS)) {
      const theirs = name !== 'ours';
      const box = mapping.replace(/3(\d)$/, '5$1');
      await mailbox(box, theirs ? THEIR_ACCOUNT : OUR_ACCOUNT);
      await owner.query(
        `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, status) VALUES ($1, $2, $3, $4, 'active')`,
        [mapping, TENANT, box, NEW_BOX],
      );
      await owner.query(
        `INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, 'email', true), ($1, $2, 'calendar', true)`,
        [TENANT, mapping],
      );
      if (theirs) {
        await owner.query(`INSERT INTO person_migration (mapping_id, person_id, tenant_id) VALUES ($1, $2, $3)`, [mapping, PERSON, TENANT]);
      }
    }

    // The person types their password at their link, and takes one of the two back.
    const link = await withTenant(asTheApp, TENANT, (db) =>
      issuePersonLink(db, { tenantId: TENANT, personId: PERSON, purpose: 'grant', createdBy: OWNER, expiresAt: expiryFromDays(7) }),
    );
    const card = (await withTenant(asTheApp, TENANT, (db) => readPersonGrantSubject(db, TENANT, PERSON)))?.accounts.find(
      (account) => account.role === 'source',
    );
    expect(card?.way).toBe('password');
    const stored = await storePersonPassword(
      asTheApp,
      { linkId: link.id, tenantId: TENANT, personId: PERSON, ref: card!.ref },
      { password: 'fixture-not-their-password' },
    );
    expect(stored).toMatchObject({ ok: true });
    expect(stored.ok && [...stored.granted].sort()).toEqual([MIGRATIONS.theirs, MIGRATIONS.takenBack]);

    for (const mapping of Object.values(MIGRATIONS)) await aPassAndACheck(mapping);

    const taken = await withdrawGrant(
      asTheApp,
      { tenantId: TENANT, mappingId: MIGRATIONS.takenBack, linkId: link.id },
      { revoke: () => Promise.reject(new Error('a password has no token to revoke')) },
    );
    expect(taken).toMatchObject({ ok: true });
  });

  afterAll(async () => {
    await owner.query(`DELETE FROM tenant WHERE id = $1`, [TENANT]);
    await asTheApp.end();
    await owner.end();
  });

  it("name every folder and item of the organisation's own account", async () => {
    // The control: the same rows, so each page had the name to show.
    for (const page of PAGES) expect((await read(MIGRATIONS.ours, page)).text, page).toContain(FOLDER);
    expect((await read(MIGRATIONS.ours, '/failures')).text).toContain(ITEM);
    // What was left behind is on the report by its name, and on the queue no more.
    expect((await read(MIGRATIONS.ours, '/failures')).text).not.toContain(LEFT);
    expect((await read(MIGRATIONS.ours, '/completion-report')).body.report.notCopied).toMatchObject([
      { domain: 'email', category: 'source_refused', count: 1, items: [{ name: LEFT, place: FOLDER }] },
    ]);
  });

  it.each(['theirs', 'takenBack'] as const)('name no folder and no item of the person’s (%s)', async (whose) => {
    const named: string[] = [];
    for (const page of PAGES) {
      const { text } = await read(MIGRATIONS[whose], page);
      if ([FOLDER, ITEM, LEFT].some((name) => text.includes(name))) named.push(page);
    }
    expect(named, 'these pages name what is in the person’s own account').toEqual([]);
  });

  it.each(['theirs', 'takenBack'] as const)('and give every number, and what went wrong (%s)', async (whose) => {
    const { domains } = (await read(MIGRATIONS[whose], '/discovery')).body as { domains: Array<Record<string, unknown>> };
    expect(domains.find((d) => d.domain === 'email')).toMatchObject({
      collections: 3,
      items: 20,
      bytes: 900,
      // How much stays behind, and why; not in which folder.
      perCollection: [{ name: '', items: 14, excluded: 'trash' }],
    });
    expect(domains.find((d) => d.domain === 'calendar')).toMatchObject({ lastErrorWithheld: true });

    // The report says how many were left behind and why, and which ones not.
    expect((await read(MIGRATIONS[whose], '/completion-report')).body.report.notCopied).toMatchObject([
      { domain: 'email', category: 'source_refused', count: 1, items: [], namesWithheld: true },
    ]);

    const { runs } = (await read(MIGRATIONS[whose], '/runs')).body as {
      runs: Array<{ status: string; itemsProcessed: number; errors: number; events: Array<{ message: string }> }>;
    };
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ status: 'failed', itemsProcessed: 7, errors: 1 });
    expect(runs[0]!.events.map((e) => e.message).sort()).toEqual([`email sync failed. ${PROVIDER_WORDS_WITHHELD}`, 'pass started']);

    const { report } = (await read(MIGRATIONS[whose], '/verify/report')).body as {
      report: Record<string, { calendar: { issues: Array<{ message: string }> } }>;
    };
    expect(report[MIGRATIONS[whose]]!.calendar.issues.map((i) => i.message)).toEqual([
      '1 calendar item(s) were copied, but the target could not be read for this domain: ' +
        `${PROVIDER_WORDS_WITHHELD} Cutover is blocked: their completeness is unknown.`,
    ]);
  });

  it.each(['theirs', 'takenBack'] as const)('and count what is confirmed, in the list and in its file (%s)', async (whose) => {
    const list = ((await read(MIGRATIONS[whose], '/confirmed-list')).body as Record<string, ConfirmedListQueue>)[MIGRATIONS[whose]]!;
    expect(list).toMatchObject({ verified: 0, total: 3 });
    expect(list.namesWithheld?.map(({ domain, byState }) => [domain, byState['never-placed'], byState.unchecked])).toEqual([
      ['email', 2, 0],
      ['calendar', 0, 1],
    ]);
    // A row for each, without a name: an empty list reads on a page left open
    // from before as *every item was read back and matched*.
    expect(list.rows.map((r) => [r.domain, r.collection, r.naturalKey, r.displayName, r.state])).toEqual([
      ['email', '', '', undefined, 'never-placed'],
      ['calendar', '', '', undefined, 'unchecked'],
    ]);
    expect((await read(MIGRATIONS[whose], '/confirmed-list/export')).text).toBe(
      '\uFEFFdomain,state,items\r\nemail,never-placed,2\r\ncalendar,unchecked,1\r\n',
    );
  });
});
