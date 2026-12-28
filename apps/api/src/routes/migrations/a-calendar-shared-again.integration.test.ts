// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHO A CALENDAR WAS SHARED WITH, ON A REAL POSTGRESQL (workplan 0171 T7),
 * through the API as it is served, signed in as the organisation's owner, with
 * its queries as `app_user` under row security.
 *
 * `a-calendar-shared-again.unit.test.ts` holds every case on the in-process
 * database, which has one connection. This holds what only a real one shows:
 *
 *  1. Two presses of one row at the same moment, each on a connection of its
 *     own: the calendar is shared, one of the two is told so, the other that
 *     the row was settled, and the record has one line.
 *  2. A row that was a person's to do, from before Ownpace could share a
 *     calendar, is taken over when the list is read again. One that somebody
 *     settled keeps what it was settled under.
 *  3. Where a calendar went is read off this organisation's own copies. What
 *     another organisation copied to the same address is not seen.
 *
 * The old system and the new one are stand-ins on this machine that are as
 * strict as a Nextcloud (`nextcloud-calendars-fake.ts`). A real one is
 * `a-calendar-shared-again-at-nextcloud.integration.test.ts`'s.
 *
 * UUID family: `0171a900-e29b-41d4-a716-4466554400XX`, built from a prefix.
 */

process.env.JWT_SECRET = 'test-secret-for-integration-tests';
process.env.SECRET_ENCRYPTION_KEY ??= '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Pool } from 'pg';
import supertest from 'supertest';
import jwt from 'jsonwebtoken';
import { shareGrantHash } from '@openmig/core';
import { SecretStore } from '@openmig/core/secret-store';
import {
  FakeNextcloudCalendars,
  calendarOf,
  onLoopback,
  type FakeCalendar,
} from '../../../../../packages/connectors/src/__testing__/nextcloud-calendars-fake.ts';
import { asAppUser } from '../../../../../packages/testing/src/managed-job.ts';
import { seedMigration } from '../../../../../packages/testing/src/seeded-migration.ts';
import { seedMembership } from '../../__tests__/seed-membership.ts';

const PG_CONNECTION_STRING = process.env.TEST_DATABASE_URL;
if (!PG_CONNECTION_STRING) {
  throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');
}
process.env.APP_DATABASE_URL = asAppUser(PG_CONNECTION_STRING);

const { default: app } = await import('../../index.ts');

const P = '0171a900-e29b-41d4-a716-4466554400';
const [TENANT, MAPPING] = [`${P}01`, `${P}02`];
/** Another organisation, whose migration put its calendar at the same address. */
const OTHER = '0171a900-e29b-41d4-a716-4466554401';
const DAV = '/remote.php/dav';
const FAMILY = `${DAV}/calendars/bea/family/`;

/** Bea's old calendar, shared with two people. */
const old = new FakeNextcloudCalendars(
  [{ name: 'bea' }, { name: 'anna' }, { name: 'carl' }],
  [calendarOf('bea', 'family', { 'users/anna': 'read-write', 'users/carl': 'read' }, 'Family')],
);
/** The calendar its events are in now, and the server it is at. */
let there: FakeCalendar;
let cloud: FakeNextcloudCalendars;
/** What a request to the new system waits for, before that answers it. */
let first: (method: string) => Promise<void>;

/** Holds the first question of each of two presses until both have asked theirs. */
function bothAtOnce(): typeof first {
  const waiting: Array<() => void> = [];
  return (method) =>
    waiting.length === 2 || method !== 'PROPFIND'
      ? Promise.resolve()
      : new Promise((go) => {
          waiting.push(go);
          if (waiting.length === 2) waiting.forEach((held) => held());
        });
}

describe('who a calendar was shared with, on a real PostgreSQL', () => {
  let pool: Pool;
  let oldSite: Awaited<ReturnType<typeof onLoopback>>;
  let newSite: Awaited<ReturnType<typeof onLoopback>>;
  const owner = {
    Authorization: `Bearer ${jwt.sign({ sub: 'owner-0171a900', tenantId: TENANT, role: 'owner', email: 'owner@example.test' }, process.env.JWT_SECRET!)}`,
  };
  const request = supertest(app);
  const sharing = `/api/migrations/${MAPPING}/sharing`;

  interface Row {
    readonly id: string;
    readonly grantee: string;
    readonly verdict: string;
    readonly verdictTarget: string;
    readonly state: string;
  }
  const readAgain = () => request.post(`${sharing}/rescan`).set(owner).send({}).expect(200);
  const list = async () =>
    Object.fromEntries(((await request.get(sharing).set(owner).expect(200)).body.grants as Row[]).map((row) => [row.grantee, row]));
  const press = (row: Row) => request.post(`${sharing}/${row.id}/decision`).set(owner).send({ action: 'apply' });

  /** One event, copied into the calendar at `/calendars/bea/gezin/` on whatever server its migration goes to. */
  const copied = (prefix: string) =>
    pool.query(
      `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status, target_ref)
       VALUES ($1, $2, 'calendar', $3, 'uid-1', 'uid-1', 'copied', '{"id": "/calendars/bea/gezin/uid-1.ics"}'::jsonb)`,
      [`${prefix}01`, `${prefix}02`, FAMILY],
    );

  beforeAll(async () => {
    oldSite = await onLoopback(old);
    newSite = await onLoopback({
      request: async (asked) => {
        await first(asked.method ?? 'GET');
        return cloud.request(asked);
      },
    });
    pool = new Pool({ connectionString: PG_CONNECTION_STRING });
    const secretRef = JSON.stringify(SecretStore.encryptCredentials({ username: 'bea', password: old.password }).encrypted);
    for (const prefix of [P, OTHER]) {
      await seedMigration(pool, prefix, {
        source: { kind: 'nextcloud', config: { url: `${oldSite.origin}${DAV}` }, secretRef },
        target: { kind: 'nextcloud', config: { url: `${newSite.origin}${DAV}` }, secretRef },
      });
      await copied(prefix);
    }
    await seedMembership(pool, TENANT, 'owner-0171a900');
    await pool.query(`UPDATE mailbox SET primary_address = 'bea@example.test' WHERE tenant_id = $1`, [TENANT]);
    await pool.query(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, 'calendar', true)`, [TENANT, MAPPING]);
    // Its calendars switched, and with them the migration.
    await pool.query(
      `INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state, first_activated_at) VALUES ($1, $2, 'calendar', 'cutover', now())`,
      [TENANT, MAPPING],
    );
    await pool.query(`UPDATE mailbox_mapping SET status = 'cutover' WHERE id = $1`, [MAPPING]);
  }, 120_000);

  afterAll(async () => {
    await pool.query('DELETE FROM tenant WHERE id = ANY($1)', [[TENANT, `${OTHER}01`]]);
    await pool.end();
    await oldSite.close();
    await newSite.close();
  });

  beforeEach(async () => {
    first = () => Promise.resolve();
    there = calendarOf('bea', 'gezin', {}, 'Gezin');
    cloud = new FakeNextcloudCalendars([{ name: 'bea' }, { name: 'anna' }, { name: 'carl' }], [there]);
    for (const table of ['share_grant', 'audit_log']) await pool.query(`DELETE FROM ${table} WHERE tenant_id = $1`, [TENANT]);
  });

  it('pressed twice at the same moment: shared, settled once, and recorded once', async () => {
    await readAgain();
    const { anna } = await list();
    expect(anna).toMatchObject({ verdict: 'clean', state: 'open' });

    first = bothAtOnce();
    const answers = await Promise.all([press(anna!), press(anna!)]);

    expect(answers.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(answers.find(({ status }) => status === 409)!.body.error).toBe('already_settled');
    expect([...there.shares]).toEqual([['users/anna', 'read-write']]);
    expect((await list()).anna).toMatchObject({ state: 'applied' });
    const { rows } = await pool.query(`SELECT detail ->> 'grantee' AS grantee FROM audit_log WHERE tenant_id = $1 AND action = 'share.applied'`, [TENANT]);
    expect(rows).toEqual([{ grantee: 'anna' }]);
  });

  it('a row from before a calendar could be shared is taken over once the list is read again, and a settled one is left', async () => {
    const before = { verdict: 'manual', verdictTarget: 'share this calendar yourself in the new account' };
    for (const [grantee, role, state] of [['anna', 'read-write', 'open'], ['carl', 'read', 'done_manual']] as const) {
      const grant = { subject: 'calendar', on: 'Family', grantee, role, raw: '{}' } as const;
      await pool.query(
        `INSERT INTO share_grant (tenant_id, mapping_id, grant_hash, subject, on_label, grantee, role, raw, verdict, verdict_target, state, decided_by, decided_at)
         VALUES ($1, $2, $3, 'calendar', 'Family', $4, $5, '{}', $6, $7, $8, $9, $10)`,
        [TENANT, MAPPING, shareGrantHash(grant), grantee, role, before.verdict, before.verdictTarget, state, ...(state === 'open' ? [null, null] : ['bea', new Date()])],
      );
    }
    const found = await list();
    expect(found.anna).toMatchObject({ verdict: 'manual', verdictTarget: expect.stringContaining('refresh this list from the old account first') });

    await readAgain();

    const now = await list();
    expect(now.anna).toMatchObject({ id: found.anna!.id, state: 'open', verdict: 'clean' });
    expect(now.carl).toMatchObject({ id: found.carl!.id, state: 'done_manual', verdict: 'manual' });
    const { rows } = await pool.query(`SELECT verdict, verdict_target AS "verdictTarget" FROM share_grant WHERE id = $1`, [found.carl!.id]);
    expect(rows).toEqual([before]);
  });

  it('another organisation’s copy at the same address is not seen, and one of this organisation’s own stops the press', async () => {
    await readAgain();
    const { anna, carl } = await list();
    expect((await press(anna!)).status).toBe(200);

    // A second calendar of this migration, copied into the same one there.
    await pool.query(
      `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status, target_ref)
       VALUES ($1, $2, 'calendar', $3, 'uid-2', 'uid-2', 'copied', '{"id": "/calendars/bea/gezin/uid-2.ics"}'::jsonb)`,
      [TENANT, MAPPING, `${DAV}/calendars/bea/work/`],
    );
    const refused = await press(carl!);
    await pool.query(`DELETE FROM item WHERE tenant_id = $1 AND natural_key = 'uid-2'`, [TENANT]);
    expect([refused.status, refused.body.error]).toEqual([409, 'target_refused']);
    expect([...there.shares.keys()]).toEqual(['users/anna']);
  });
});
