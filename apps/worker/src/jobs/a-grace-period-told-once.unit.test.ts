// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A GRACE PERIOD THAT ENDS, TOLD ONCE AND IN TIME (workplan 0189 T22, finding
 * F34; the owner, 2026-12-29: *"ok, in that order"*).
 *
 * The morning job asks each organisation which of its migrations stop copying
 * by themselves before tomorrow is over, and mails each once. Which data types
 * those are is the ledger's (`a-copying-that-stops-soon.unit.test.ts`), and
 * what the mail says word for word is `a-grace-period-that-ends-soon.unit.test.ts`
 * in `@openmig/shared`. Here it is what the job adds: whose, to whom, and that
 * it is said once for each period, with the next morning as a second chance.
 *
 * PGlite as `app_user`, both migration chains, the job's own function with the
 * channel replaced by a list of what it was handed.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import type { Pool } from 'pg';
import { pgliteDriver, runMigrations, type LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import { log, type NotificationLocale, type NotificationMessage } from '@openmig/shared';
import { graceOfOrganisation, theMorning } from './managed-cadence-email.ts';
import { GRACE_END_SAID } from './the-grace-that-ends-email.ts';

// UUID family 0189f2b0-…, unused elsewhere in the repo.
const P = '0189f2b0-e29b-41d4-a716-4466554400';
const TENANT = `${P}01`;
const OTHER = `${P}02`;
const CONN = `${P}11`;
const BOX = `${P}21`;
const OTHER_CONN = `${P}12`;
const OTHER_BOX = `${P}22`;
const MAIL = `${P}31`;
const FILES = `${P}32`;
const OTHERS = `${P}33`;
const ANNA = `${P}41`;

/** The morning before it ends: a Wednesday, 07:30 UTC. */
const WEDNESDAY = new Date('2026-12-30T07:30:00Z');
const THURSDAY = new Date('2026-12-31T07:30:00Z');

let driver: LedgerDriver;

async function q(sql: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(sql, params)).rows as Array<Record<string, unknown>>;
  } finally {
    await conn.release();
  }
}

/** Every message the channel was handed, with whom and in which language. */
let sent: Array<{ to: readonly string[]; locale: NotificationLocale; message: NotificationMessage }> = [];
const send = async (to: readonly string[], locale: NotificationLocale, message: NotificationMessage) => {
  sent.push({ to, locale, message });
};

/** One morning, with the channel the job has, or with none (`null`). */
const morning = (now = WEDNESDAY, channel: typeof send | null = send) =>
  graceOfOrganisation(driver as unknown as Pool, TENANT, now, channel ?? undefined);

const said = async () =>
  (await q(`SELECT actor, entity, detail FROM audit_log WHERE action = $1 ORDER BY at, detail ->> 'domain'`, [GRACE_END_SAID])).map(
    (r) => ({ actor: r.actor, entity: r.entity, ...(r.detail as object) }),
  );

/** This migration's data types, in their cutover since `began`, for 72 hours. */
async function switchedOver(mapping: string, domains: readonly string[], began: string, tenant = TENANT): Promise<void> {
  await q(`UPDATE mailbox_mapping SET status = 'cutover' WHERE id = $1`, [mapping]);
  await q(`DELETE FROM path_lifecycle WHERE mapping_id = $1`, [mapping]);
  await q(`DELETE FROM cutover_state WHERE mapping_id = $1`, [mapping]);
  for (const domain of domains) {
    await q(
      `INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state, first_activated_at) VALUES ($1, $2, $3, 'cutover', now())`,
      [tenant, mapping, domain],
    );
  }
  await q(
    `INSERT INTO cutover_state (tenant_id, mapping_id, state, grace_period_hours, copies_through_grace, grace_period_started_at)
     VALUES ($1, $2, 'GRACE_PERIOD', 72, true, $3)`,
    [tenant, mapping, began],
  );
}

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  for (const [id, conn, box] of [
    [TENANT, CONN, BOX],
    [OTHER, OTHER_CONN, OTHER_BOX],
  ]) {
    await q(`INSERT INTO tenant (id, name, settings) VALUES ($1, 'Familie Jansen', '{"notifications":{"locale":"nl"}}'::jsonb)`, [id]);
    await q(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
       VALUES ($1, $2, 'source', 'imap', 'i', '{}'::jsonb, 'connected')`,
      [conn, id],
    );
    await q(`INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1, $2, $3, 'user', 'm@example.invalid')`, [
      box,
      id,
      conn,
    ]);
  }
  for (const [id, tenant, box, name, domains] of [
    [MAIL, TENANT, BOX, 'Gmail to Soverin', ['email', 'calendar']],
    [FILES, TENANT, BOX, 'Drive to Nextcloud', ['file']],
    [OTHERS, OTHER, OTHER_BOX, 'Somebody else’s', ['email']],
  ] as const) {
    await q(
      `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status, name, target_folder_prefix) VALUES ($1, $2, $3, 'active', $4, $4)`,
      [id, tenant, box, name],
    );
    for (const domain of domains) {
      await q(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, $3, true)`, [tenant, id, domain]);
    }
  }
  await q(`INSERT INTO person (id, tenant_id, display_name) VALUES ($1, $2, 'Anna')`, [ANNA, TENANT]);
  await q(`INSERT INTO person_migration (mapping_id, tenant_id, person_id) VALUES ($1, $2, $3)`, [MAIL, TENANT, ANNA]);
  await q(
    `INSERT INTO tenant_member (tenant_id, user_id, email, role, status) VALUES
       ($1, 'u-owner', 'owner@example.invalid', 'owner', 'active'),
       ($1, 'u-admin', 'admin@example.invalid', 'admin', 'active'),
       ($1, 'u-gone', 'gone@example.invalid', 'owner', 'removed'),
       ($2, 'u-other', 'other@example.invalid', 'owner', 'active')`,
    [TENANT, OTHER],
  );
  // Both migration chains in an in-memory Postgres, as its neighbours have it.
}, 120_000);

afterAll(async () => {
  await driver?.end();
});

beforeEach(async () => {
  sent = [];
  vi.stubEnv('WEB_URL', 'https://app.example.test/');
  await q(`DELETE FROM audit_log`);
  await q(`DELETE FROM cutover_state`);
  await q(`DELETE FROM path_lifecycle`);
  await q(`UPDATE mailbox_mapping SET status = 'active', grant_withdrawn_at = NULL`);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('a grace period that ends, told once and in time (0189 T22)', () => {
  it('the morning before it ends: whose, what stops and when, to the owners and admins, in their language', async () => {
    await switchedOver(MAIL, ['email', 'calendar'], '2026-12-28T10:04:00Z');
    expect(await morning()).toBe('sent');
    expect(sent).toHaveLength(1);
    expect([...sent[0]!.to].sort()).toEqual(['admin@example.invalid', 'owner@example.invalid']);
    expect(sent[0]!.message.subject).toBe('Ownpace — de migratie van Anna stopt morgen met kopiëren');
    expect(sent[0]!.message.body).toContain('Migratie: Gmail to Soverin\nPersoon: Anna\n');
    expect(sent[0]!.message.body).toContain(
      '  - e-mail: 31 december 2026 om 10:04 UTC\n  - agenda: 31 december 2026 om 10:04 UTC\n',
    );
    expect(sent[0]!.message.body.split('\n').at(-1)).toBe(`https://app.example.test/mappings/${MAIL}/finish`);
    // What was said is on the organisation's own record, by the migration's id and its data types.
    expect(await said()).toEqual([
      { actor: 'system:grace', entity: 'mapping', mappingId: MAIL, domain: 'calendar', until: '2026-12-31T10:04:00.000Z' },
      { actor: 'system:grace', entity: 'mapping', mappingId: MAIL, domain: 'email', until: '2026-12-31T10:04:00.000Z' },
    ]);
  });

  it('once for each period: not the next morning, and again when it is switched over a second time', async () => {
    await switchedOver(MAIL, ['email', 'calendar'], '2026-12-28T10:04:00Z');
    expect(await morning()).toBe('sent');
    expect(await morning(THURSDAY)).toBe('none');
    expect(sent).toHaveLength(1);

    // Undone and switched over again, later than it was said: another period.
    await q(`UPDATE audit_log SET at = '2026-12-30T07:30:05Z'`);
    await switchedOver(MAIL, ['email', 'calendar'], '2027-01-05T10:04:00Z');
    expect(await morning(new Date('2027-01-07T07:30:00Z'))).toBe('sent');
    expect(sent).toHaveLength(2);
  });

  it('not before that morning, and not once it has ended', async () => {
    await switchedOver(MAIL, ['email', 'calendar'], '2026-12-28T10:04:00Z');
    expect(await morning(new Date('2026-12-29T07:30:00Z'))).toBe('none');
    expect(await morning(new Date('2026-12-31T10:04:00Z'))).toBe('none');
    expect(sent).toEqual([]);
  });

  it('a mail that did not go is owed: the next morning says it, and that it is today', async () => {
    await switchedOver(MAIL, ['email', 'calendar'], '2026-12-28T10:04:00Z');
    await expect(
      morning(WEDNESDAY, async () => {
        throw new Error('the relay refused');
      }),
    ).rejects.toThrow('the relay refused');
    expect(await said()).toEqual([]);

    expect(await morning(THURSDAY)).toBe('sent');
    expect(sent.map((m) => m.message.subject)).toEqual(['Ownpace — de migratie van Anna stopt vandaag met kopiëren']);
  });

  it('says so where nobody could be told, and keeps it owed', async () => {
    await switchedOver(MAIL, ['email', 'calendar'], '2026-12-28T10:04:00Z');
    expect(await morning(WEDNESDAY, null)).toBe('no_channel');
    await q(`UPDATE tenant_member SET status = 'suspended' WHERE status = 'active' AND tenant_id = $1`, [TENANT]);
    expect(await morning()).toBe('no_recipients');
    await q(`UPDATE tenant_member SET status = 'active' WHERE status = 'suspended' AND tenant_id = $1`, [TENANT]);
    expect(await said()).toEqual([]);
    expect(await morning()).toBe('sent');
  });

  it('nothing while a hold is on, when nothing is copied: the next morning says it, once it is lifted', async () => {
    await switchedOver(MAIL, ['email', 'calendar'], '2026-12-28T10:04:00Z');
    await q(`INSERT INTO organisation_hold (tenant_id, message, started_by) VALUES ($1, 'we are looking at it', 'operator')`, [TENANT]);
    expect(await morning()).toBe('held');
    await q(`UPDATE organisation_hold SET ended_at = now(), ended_by = 'operator' WHERE tenant_id = $1`, [TENANT]);
    expect(sent).toEqual([]);
    expect(await said()).toEqual([]);

    expect(await morning(THURSDAY)).toBe('sent');
    expect(sent.map((m) => m.message.subject)).toEqual(['Ownpace — de migratie van Anna stopt vandaag met kopiëren']);
  });

  it('one mail for each migration, naming nobody where it is nobody’s, and only its own organisation’s', async () => {
    await switchedOver(MAIL, ['email', 'calendar'], '2026-12-28T10:04:00Z');
    await switchedOver(FILES, ['file'], '2026-12-28T11:00:00Z');
    await switchedOver(OTHERS, ['email'], '2026-12-28T10:04:00Z', OTHER);
    expect(await morning()).toBe('sent');
    expect(sent.map((m) => m.message.subject).sort()).toEqual([
      'Ownpace — de migratie van Anna stopt morgen met kopiëren',
      'Ownpace — een migratie stopt morgen met kopiëren',
    ]);
    expect(sent.every((m) => !m.to.includes('other@example.invalid'))).toBe(true);
    expect(sent.map((m) => m.message.body).join('\n')).not.toContain('Somebody else');
  });

  it('the morning asks every organisation, past one that cannot be read, and counts what each came to', async () => {
    const errors = vi.spyOn(log, 'error').mockImplementation(() => {});
    vi.stubEnv('OWNPACE_STAGE', 'alpha');
    await switchedOver(MAIL, ['email', 'calendar'], '2026-12-28T10:04:00Z');
    const unreadable = 'no-organisation-at-all';
    const result = await theMorning(driver as unknown as Pool, [unreadable, OTHER, TENANT], WEDNESDAY, send);
    expect(result).toEqual({
      tenants: 3,
      free_pace: 0,
      none: 2,
      in_the_question: 0,
      sent: 0,
      no_channel: 0,
      no_recipients: 0,
      failed: 1,
      grace: { none: 1, held: 0, sent: 1, no_channel: 0, no_recipients: 0, failed: 1 },
      // The morning's third question (`a-question-asked-every-month.unit.test.ts`): nothing is left to do in nobody's.
      keep: { none: 2, asked_lately: 0, held: 0, sent: 0, no_channel: 0, no_recipients: 0, failed: 1 },
      // Nobody is invoiced during the Alpha, so nothing is said of a year nobody confirmed (`a-year-nobody-confirmed`).
      stops: { none: 0, sent: 0, no_channel: 0, no_recipients: 0, failed: 0 },
      stopped: { none: 0, sent: 0, no_channel: 0, no_recipients: 0, failed: 0 },
    });
    expect(sent).toHaveLength(1);
    // Said by the organisation's id, once for each question that went unanswered.
    expect(errors.mock.calls.map((c) => String(c[0]))).toEqual([
      expect.stringContaining(`organisation ${unreadable}: whether to keep a migration`),
      expect.stringContaining(`organisation ${unreadable}: its slower cadences`),
      expect.stringContaining(`organisation ${unreadable}: the grace periods`),
    ]);
  });

  it('nothing of a migration whose access was taken back: it copies nothing now', async () => {
    await switchedOver(MAIL, ['email', 'calendar'], '2026-12-28T10:04:00Z');
    await q(`UPDATE mailbox_mapping SET grant_withdrawn_at = now() WHERE id = $1`, [MAIL]);
    expect(await morning()).toBe('none');
  });
});
