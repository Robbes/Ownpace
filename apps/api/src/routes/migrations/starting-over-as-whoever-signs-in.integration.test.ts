// Copyright 2026 The Ownpace authors (Apache-2.0)
//
// *Start over* over HTTP, on real Postgres, as whoever signs in (workplan 0190 T6).
//
// The unit test beside it (`start-over-at-its-doors`) stands in for the sign-in. Here it is the real one: a token, whose role is what the membership
// says and not what the token says, on the login that the service has. So what is held here is WHO: the owner, an admin whose token calls them an owner,
// the owner of another organisation, and nobody. And a Stop and a confirmation that are sent at the same moment.
//
// A queue takes what it is asked and runs nothing.
//
// UUID Family: 0190da00-e29b-41d4-a716-44665544xxxx

process.env.JWT_SECRET = 'test-secret-for-integration-tests';
process.env.SECRET_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { Pool } from 'pg';
import supertest from 'supertest';
import jwt from 'jsonwebtoken';
import { START_OVER_COUNTED_KEY } from '@openmig/shared';

const { asked } = vi.hoisted(() => {
  process.env.JOBS_DATABASE_URL ??= 'postgres://ownpace_jobs@jobs.stand-in.invalid:6432/none';
  return { asked: [] as string[] };
});
vi.mock('@openmig/scheduler/pg-boss', async (importOriginal) =>
  (await import('../../__testing__/a-queue-stand-in.ts')).aQueueStandIn(await importOriginal(), (taskId: string) => {
    asked.push(taskId);
    return `run-${asked.length}`;
  }),
);

const PG = process.env.TEST_DATABASE_URL;
if (!PG) throw new Error('TEST_DATABASE_URL is not set. Run: pnpm test:integration');
const asTheService = new URL(PG);
asTheService.username = 'app_user';
asTheService.password = 'app_password';
process.env.APP_DATABASE_URL = asTheService.toString();

import app from '../../index.ts';
import { seedMembership } from '../../__tests__/seed-membership.ts';

const TENANT = '0190da00-e29b-41d4-a716-446655440001';
const ELSEWHERE = '0190da00-e29b-41d4-a716-446655440002';
const CONN = '0190da00-e29b-41d4-a716-446655440010';
const BOX = '0190da00-e29b-41d4-a716-446655440020';
const MAPPING = '0190da00-e29b-41d4-a716-446655440030';
const COUNTED_AT = '2027-01-02T10:05:00.000Z';

/** Each token says that its holder is an owner. What counts is the membership. */
const as = (tenantId: string, sub: string) => ({ Authorization: `Bearer ${jwt.sign({ sub, tenantId, role: 'owner', email: `${sub}@example.test` }, process.env.JWT_SECRET!)}` });
const OWNER = as(TENANT, 'start-over-owner');
const ADMIN = as(TENANT, 'start-over-admin');
const STRANGER = as(ELSEWHERE, 'start-over-stranger');

let pool: Pool;
const request = supertest(app);
const at = (rest = '') => `/api/migrations/${MAPPING}/start-over${rest}`;
const press = (who: Record<string, string>, rest: string, body: object = {}) => request.post(at(rest)).set(who).send(body);
const read = async () => (await request.get(at()).set(OWNER)).body.startOver as { state: string; orderedAt: string; because?: string } | undefined;

/** As a pass leaves it once it counted: one goes. */
async function counted(): Promise<void> {
  const { orderedAt } = (await read())!;
  await pool.query(`INSERT INTO cursor (tenant_id, mapping_id, folder_path, cursor_value) VALUES ($1,$2,$3,$4)`, [
    TENANT, MAPPING, START_OVER_COUNTED_KEY,
    JSON.stringify({ of: orderedAt, kinds: { email: { goes: 1, alreadyGone: 0, stays: {} } }, endedAt: COUNTED_AT }),
  ]);
}

beforeAll(async () => {
  pool = new Pool({ connectionString: PG });
  for (const id of [TENANT, ELSEWHERE]) await pool.query(`INSERT INTO tenant (id, name, status, settings) VALUES ($1,'Starts over','active','{}') ON CONFLICT DO NOTHING`, [id]);
  await seedMembership(pool, TENANT, 'start-over-owner');
  await seedMembership(pool, TENANT, 'start-over-admin', 'admin');
  await seedMembership(pool, ELSEWHERE, 'start-over-stranger');
  await pool.query(`INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status) VALUES ($1,$2,'source','imap','src','{}','connected') ON CONFLICT DO NOTHING`, [CONN, TENANT]);
  await pool.query(`INSERT INTO mailbox (id, tenant_id, connection_id, kind, status) VALUES ($1,$2,$3,'user','active') ON CONFLICT DO NOTHING`, [BOX, TENANT, CONN]);
  await pool.query(`INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, mode, status) VALUES ($1,$2,$3,'mirror','active') ON CONFLICT DO NOTHING`, [MAPPING, TENANT, BOX]);
  await pool.query(
    `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status) VALUES ($1,$2,'email','INBOX','<1@example.test>',$3,'copied') ON CONFLICT DO NOTHING`,
    [TENANT, MAPPING, '190'.padStart(64, '0')],
  );
});
afterAll(async () => {
  await pool.query('DELETE FROM tenant WHERE id = ANY($1)', [[TENANT, ELSEWHERE]]);
  await pool.end();
});
beforeEach(async () => {
  await pool.query('DELETE FROM cursor WHERE mapping_id = $1', [MAPPING]);
  await pool.query(`UPDATE mailbox_mapping SET status = 'active' WHERE id = $1`, [MAPPING]);
  asked.length = 0;
});

describe('starting over, as whoever signs in', () => {
  it('an owner goes through its steps, and a pass is asked for at each that needs one', async () => {
    expect((await press(OWNER, '', { kinds: ['email'] })).status).toBe(202);
    expect((await pool.query('SELECT status FROM mailbox_mapping WHERE id = $1', [MAPPING])).rows[0].status).toBe('paused');
    expect((await request.post(`/api/migrations/${MAPPING}/start`).set(OWNER)).body.error).toBe('starting_over');
    await counted();
    expect((await press(OWNER, '/confirm', { countedAt: COUNTED_AT, goes: 1 })).body.startOver.state).toBe('removing');
    expect(asked).toEqual(['run-delta-sync', 'run-delta-sync']);
    expect((await press(OWNER, '/stop')).body.startOver.state).toBe('ended');
  });

  it('an admin has nothing removed, whatever their token says, and reads how far it is, and may stop it', async () => {
    await press(OWNER, '', { kinds: ['email'] });
    await counted();
    for (const [rest, body] of [['', { kinds: ['email'] }], ['/confirm', { countedAt: COUNTED_AT, goes: 1 }], ['/places', { which: [] }]] as const) {
      const res = await press(ADMIN, rest, body);
      expect([rest, res.status, res.body.error]).toEqual([rest, 403, 'not_permitted']);
    }
    expect((await request.get(at()).set(ADMIN)).body.startOver.state).toBe('counted');
    // Until somebody answers it stands under Needs you, for an admin as well. And a Stop only makes that less goes.
    const needsYou = async () => ((await request.get('/api/attention').set(ADMIN)).body.mappings as Array<{ mappingId: string; startOverWaits?: true }>).map(({ mappingId, startOverWaits }) => [mappingId, startOverWaits]);
    expect(await needsYou()).toEqual([[MAPPING, true]]);
    const stopped = await press(ADMIN, '/stop');
    expect([stopped.status, stopped.body.startOver.state]).toEqual([200, 'ended']);
    expect(await needsYou()).toEqual([]);
  });

  it('the owner of another organisation finds nothing, and nobody is let in', async () => {
    await press(OWNER, '', { kinds: ['email'] });
    await counted();
    expect((await request.get(at()).set(STRANGER)).status).toBe(404);
    expect((await press(STRANGER, '/confirm', { countedAt: COUNTED_AT, goes: 1 })).status).toBe(404);
    expect((await press(STRANGER, '/stop')).status).toBe(404);
    expect((await request.post(at('/stop')).send({})).status).toBe(401);
    expect((await read())?.state).toBe('counted');
  });

  it('a Stop and a confirmation sent at the same moment end in a Stop, whichever came first', async () => {
    for (let time = 0; time < 6; time += 1) {
      await pool.query('DELETE FROM cursor WHERE mapping_id = $1', [MAPPING]);
      await press(OWNER, '', { kinds: ['email'] });
      await counted();
      const [stopped, confirmed] = await Promise.all([press(OWNER, '/stop'), press(OWNER, '/confirm', { countedAt: COUNTED_AT, goes: 1 })]);
      expect(stopped.status).toBe(200);
      expect([202, 409]).toContain(confirmed.status);
      expect(await read()).toMatchObject({ state: 'ended', because: 'stopped_by_hand' });
    }
  });
});
