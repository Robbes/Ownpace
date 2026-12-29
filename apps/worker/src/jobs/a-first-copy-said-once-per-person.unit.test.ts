// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE FIRST-COPY EMAIL, ONCE PER PERSON (workplan 0154 T7; the owner,
 * 2026-09-28: "One per person"), against a real database.
 *
 * Anna has two migrations, mail and calendars, and the calendars' migration
 * also carries contacts its owner stopped; Bram has one, still copying, whose
 * files wait for an export to start; one more migration belongs to nobody.
 * Neither the stopped contacts nor the waiting files hold the mail back. Asked as a pass that just finished a
 * first copy asks (`announceFirstCopy`):
 *
 *  - nothing for Anna while one of theirs has not arrived, and the claim
 *    stays open;
 *  - one mail once both have, to the organisation's active owners and admins
 *    and nobody else, in its language, naming Anna and each data type;
 *  - never a second, asked again or asked twice at once;
 *  - nothing for Bram, still copying, nor for the migration nobody has;
 *  - claimed with no channel too, so a channel switched on later does not
 *    tell anyone then about today.
 *
 * And since 2026-12-23, when the mail went out as *everything has arrived*
 * for a migration of only the last 90 days, and over items that could not be
 * copied:
 *
 *  - Dora's migration copies only the last 90 days, and they are in: nothing,
 *    and the claim stays open, so the one mail is not spent on three months;
 *  - broadened (*Copy everything*), its older items are still coming: nothing;
 *  - the pass that finishes them: the one mail, with everything of theirs
 *    counted;
 *  - told before, of a migration that was whole then: broadening one of theirs
 *    takes the claim back, and the mail comes again when the rest is in.
 *
 * And of Emma's two migrations, one can no longer sign in, which the digest
 * said the same morning: the mail says what arrived, and neither that they are
 * kept in step nor that nothing needs attention. A data type stopped in one of
 * them is not counted from there because the other copies it.
 *
 * PGlite as `app_user`, under row security, with the managed tables.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { PgMigrationStatusStore, pgliteDriver, runMigrations, withTenant, type LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import {
  asMappingId,
  asTenantId,
  WINDOWED_DOMAINS,
  type NotificationLocale,
  type NotificationMessage,
} from '@openmig/shared';
import { announceFirstCopy } from './the-first-copy-email.ts';

// UUID family 0154e700-…, unused elsewhere in the repo.
const U = (n: string) => `0154e700-e29b-41d4-a716-4466554407${n}`;
const TENANT = U('01');
const CONN = U('11');
const BOX = U('21');
const ANNA_MAIL = U('31');
const ANNA_CAL = U('32');
const BRAM_MAIL = U('33');
const LOOSE = U('34');
const CARL_MAIL = U('35');
const DORA_MAIL = U('36');
const EMMA_MAIL = U('37');
const EMMA_WORK = U('38');
const ANNA = U('41');
const BRAM = U('42');
const CARL = U('43');
const DORA = U('44');
const EMMA = U('45');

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
const channel = {
  send: async (to: readonly string[], locale: NotificationLocale, message: NotificationMessage) => {
    sent.push({ to, locale, message });
  },
};

const arrived = (mappingId: string, domain: string) =>
  q(
    `INSERT INTO migration_status (tenant_id, mapping_id, domain, state, completed_at)
     VALUES ($1,$2,$3,'completed', now())
     ON CONFLICT (tenant_id, mapping_id, domain) DO UPDATE SET completed_at = now(), state = 'completed'`,
    [TENANT, mappingId, domain],
  );

/** `count` items of one data type in one state, as a pass leaves them. */
const items = (mappingId: string, domain: string, status: string, count: number) =>
  q(
    `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status)
     SELECT $1, $2, $3, 'c', $4 || n, $6 || $3 || $4 || n, $4 FROM generate_series(1, $5::int) n`,
    [TENANT, mappingId, domain, status, count, `${mappingId}:`],
  );

const claimedAt = async (personId: string) =>
  (await q('SELECT first_copy_announced_at FROM person WHERE id = $1', [personId]))[0]?.first_copy_announced_at;

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });

  await q(`INSERT INTO tenant (id, name, settings) VALUES ($1,$2,$3::jsonb)`, [
    TENANT,
    'Familie Jansen',
    JSON.stringify({ notifications: { digest: 'daily', locale: 'nl' } }),
  ]);
  await q(
    `INSERT INTO tenant_member (tenant_id, user_id, email, role, status) VALUES
       ($1,'u-owner','owner@example.invalid','owner','active'),
       ($1,'u-admin','admin@example.invalid','admin','active'),
       ($1,'u-gone','gone@example.invalid','owner','removed')`,
    [TENANT],
  );
  await q(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
     VALUES ($1,$2,'source','gmail','family','{}'::jsonb,'connected')`,
    [CONN, TENANT],
  );
  await q(
    `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address)
     VALUES ($1,$2,$3,'user','family@example.invalid')`,
    [BOX, TENANT, CONN],
  );
  for (const [id, domain] of [
    [ANNA_MAIL, 'email'],
    [ANNA_CAL, 'calendar'],
    [BRAM_MAIL, 'email'],
    [LOOSE, 'email'],
    [CARL_MAIL, 'email'],
    [DORA_MAIL, 'email'],
    [EMMA_MAIL, 'email'],
    [EMMA_WORK, 'email'],
  ] as const) {
    await q(
      `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status, name) VALUES ($1,$2,$3,'active',$4)`,
      [id, TENANT, BOX, `migration ${id.slice(-2)}`],
    );
    await q(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1,$2,$3,true)`, [
      TENANT,
      id,
      domain,
    ]);
  }
  // A data type its owner stopped, and one waiting to start: neither counts.
  for (const [mapping, domain, state, stopped] of [
    [ANNA_CAL, 'contact', 'active', true],
    [BRAM_MAIL, 'file', 'ready', false],
  ] as const) {
    await q(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1,$2,$3,true)`, [
      TENANT,
      mapping,
      domain,
    ]);
    await q(
      `INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state, stopped_at) VALUES ($1,$2,$3,$4,$5)`,
      [TENANT, mapping, domain, state, stopped ? new Date().toISOString() : null],
    );
  }
  await q(
    `INSERT INTO person (id, tenant_id, display_name)
     VALUES ($1,$2,'Anna Jansen'), ($3,$2,'Bram de Vries'), ($4,$2,'Carl Smit'), ($5,$2,'Dora Visser'),
            ($6,$2,'Emma Bakker')`,
    [ANNA, TENANT, BRAM, CARL, DORA, EMMA],
  );
  // Dora tries a destination with their fresh data (workplan 0170), contacts too.
  await q(
    `UPDATE mailbox_mapping
        SET source_config_override = '{"userId":"42","recentOnly":{"days":90,"anchor":"2026-11-24T10:00:00.000Z"}}'::jsonb
      WHERE id = $1`,
    [DORA_MAIL],
  );
  await q(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1,$2,'contact',true)`, [
    TENANT,
    DORA_MAIL,
  ]);
  for (const [mapping, who] of [
    [ANNA_MAIL, ANNA],
    [ANNA_CAL, ANNA],
    [BRAM_MAIL, BRAM],
    [CARL_MAIL, CARL],
    [DORA_MAIL, DORA],
    [EMMA_MAIL, EMMA],
    [EMMA_WORK, EMMA],
  ] as const) {
    await q('INSERT INTO person_migration (mapping_id, person_id, tenant_id) VALUES ($1,$2,$3)', [mapping, who, TENANT]);
  }
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

beforeEach(() => {
  sent = [];
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('the first-copy email, once per person (0154 T7)', () => {
  it('says nothing while one of the person’s migrations has not arrived, and leaves the claim open', async () => {
    await arrived(ANNA_MAIL, 'email');
    expect(await announceFirstCopy(driver, TENANT, ANNA_MAIL, channel)).toBe('not_yet');
    expect(sent).toEqual([]);
    expect(await claimedAt(ANNA)).toBeNull();
  });

  it('sends one mail once all of theirs is in: to the owners and admins, in the organisation’s language, counted', async () => {
    await items(ANNA_MAIL, 'email', 'copied', 1200);
    await items(ANNA_MAIL, 'email', 'updated', 30);
    await items(ANNA_MAIL, 'email', 'failed', 2);
    await items(ANNA_MAIL, 'email', 'left_behind', 1);
    await items(ANNA_CAL, 'calendar', 'copied', 7);
    await items(ANNA_CAL, 'calendar', 'adopted', 4);
    // Another person's, which this mail must not count.
    await items(BRAM_MAIL, 'email', 'copied', 9);
    await arrived(ANNA_CAL, 'calendar');
    expect(await announceFirstCopy(driver, TENANT, ANNA_CAL, channel)).toBe('sent');
    expect(sent).toHaveLength(1);
    const [mail] = sent;
    expect([...mail!.to].sort()).toEqual(['admin@example.invalid', 'owner@example.invalid']);
    expect(mail!.locale).toBe('nl');
    // The subject says whose first copy it is (workplan 0189 T22, F34).
    expect(mail!.message.subject).toBe('Ownpace — de eerste kopie van Anna Jansen is klaar');
    expect(mail!.message.body).toContain('Persoon: Anna Jansen');
    // Failed and left behind by a decision are both *not copied*.
    expect(mail!.message.body).toContain(
      'Dit is aangekomen:\n  - e-mail: 1.230 (3 niet gekopieerd)\n  - agenda: 7 (4 ongemoeid gelaten)\n',
    );
    expect(mail!.message.body).toContain('Wat niet is gekopieerd, en waarom, staat in het rapport');
    // On Free, outside the alpha, what keeping in step means (0157 T5).
    expect(mail!.message.body).toContain('Op Gratis is dat één ronde per dag.');
    expect(mail!.message.body).toContain('Het wordt bijgehouden tot u overstapt.');
    expect(await claimedAt(ANNA)).not.toBeNull();
  });

  /**
   * A LINK WHERE ONE IS WANTED (workplan 0189 T22, F34). The mail's last
   * sentence says to open the migration in the app. It names the person's
   * page under it, where the jobs know the app's address (`WEB_URL`).
   */
  it('ends with the person’s page where the jobs know the app’s address, and with its sentence where they do not', async () => {
    // The mail above was sent with no address set.
    await q(`UPDATE person SET first_copy_announced_at = NULL WHERE id = $1`, [ANNA]);
    vi.stubEnv('WEB_URL', 'https://app.example.test/');
    expect(await announceFirstCopy(driver, TENANT, ANNA_CAL, channel)).toBe('sent');
    const lines = sent[0]!.message.body.split('\n');
    expect(lines.at(-1)).toBe(`https://app.example.test/people/${ANNA}`);
    expect(lines.at(-2)).toMatch(/open de migratie in de app/);

    sent.length = 0;
    await q(`UPDATE person SET first_copy_announced_at = NULL WHERE id = $1`, [ANNA]);
    vi.unstubAllEnvs();
    expect(await announceFirstCopy(driver, TENANT, ANNA_CAL, channel)).toBe('sent');
    expect(sent[0]!.message.body).not.toContain('http');
  });

  it('never sends a second, asked again by either migration or by two at once', async () => {
    expect(await announceFirstCopy(driver, TENANT, ANNA_MAIL, channel)).toBe('already');
    const both = await Promise.all([
      announceFirstCopy(driver, TENANT, ANNA_MAIL, channel),
      announceFirstCopy(driver, TENANT, ANNA_CAL, channel),
    ]);
    expect(both).toEqual(['already', 'already']);
    expect(sent).toEqual([]);
  });

  it('says nothing for a migration nobody has, nor for a person still copying', async () => {
    await arrived(LOOSE, 'email');
    expect(await announceFirstCopy(driver, TENANT, LOOSE, channel)).toBe('nobody');
    expect(await announceFirstCopy(driver, TENANT, BRAM_MAIL, channel)).toBe('not_yet');
    expect(sent).toEqual([]);
  });

  it('claims it with no channel too, so a channel switched on later says nothing about today', async () => {
    await arrived(BRAM_MAIL, 'email');
    expect(await announceFirstCopy(driver, TENANT, BRAM_MAIL, {})).toBe('no_channel');
    expect(await claimedAt(BRAM)).not.toBeNull();
    expect(await announceFirstCopy(driver, TENANT, BRAM_MAIL, channel)).toBe('already');
    expect(sent).toEqual([]);
  });
});

describe("the first-copy email at Free's pace (0157 T5)", () => {
  it('says nothing of a pace during the alpha, when every tier runs at a paid tier’s pace', async () => {
    vi.stubEnv('OWNPACE_STAGE', 'alpha');
    await arrived(CARL_MAIL, 'email');
    expect(await announceFirstCopy(driver, TENANT, CARL_MAIL, channel)).toBe('sent');
    expect(sent[0]!.message.body).toContain('Dit is aangekomen:\n  - e-mail: 0\n');
    expect(sent[0]!.message.body).not.toContain('één ronde per dag');
    // Everything is in, and nothing of theirs waits for anybody.
    expect(sent[0]!.message.body).toContain(
      'Het wordt bijgehouden tot u overstapt. Er is niets dat dringend uw aandacht vraagt.',
    );
  });
});

describe('a migration of only the last 90 days, and what a person hears when the rest is copied (2026-12-23)', () => {
  const statuses = <T>(work: (store: PgMigrationStatusStore) => Promise<T>) =>
    withTenant(driver, TENANT, (db) => work(new PgMigrationStatusStore(db)));
  /** What the managed pass marks a window with (`run-delta-sync.ts`). */
  const windowIsIn = () => statuses((s) => s.markWindowCompleted(asTenantId(TENANT), asMappingId(DORA_MAIL), 'email'));
  const rows = () =>
    q(`SELECT domain, state, completed_at IS NULL AS open FROM migration_status WHERE mapping_id = $1 ORDER BY domain`, [
      DORA_MAIL,
    ]);

  it('says nothing while it holds only the last 90 days, and keeps the one mail for later', async () => {
    await statuses((s) => s.initDomainStatus(asTenantId(TENANT), asMappingId(DORA_MAIL), 'email'));
    expect(await windowIsIn()).toBe(true);
    await arrived(DORA_MAIL, 'contact');
    expect(await rows()).toEqual([
      { domain: 'contact', state: 'completed', open: false },
      { domain: 'email', state: 'completed', open: false },
    ]);
    expect(await announceFirstCopy(driver, TENANT, DORA_MAIL, channel)).toBe('not_yet');
    expect(sent).toEqual([]);
    expect(await claimedAt(DORA)).toBeNull();
  });

  it('says nothing once it is broadened either: the older items are still coming', async () => {
    // What *Copy everything* writes: the setting off the row, and the first
    // copy of what a window applied to open again. Contacts were copied whole.
    await q(`UPDATE mailbox_mapping SET source_config_override = '{"userId":"42"}'::jsonb WHERE id = $1`, [DORA_MAIL]);
    await statuses((s) => s.reopenFirstCopy(asTenantId(TENANT), asMappingId(DORA_MAIL), WINDOWED_DOMAINS));
    const broadened = [
      { domain: 'contact', state: 'completed', open: false },
      { domain: 'email', state: 'in_progress', open: true },
    ];
    expect(await rows()).toEqual(broadened);
    // A pass still copying the window as it was pressed ends after it, and
    // does not call the first copy done.
    expect(await windowIsIn()).toBe(false);
    expect(await rows()).toEqual(broadened);
    expect(await announceFirstCopy(driver, TENANT, DORA_MAIL, channel)).toBe('not_yet');
    expect(sent).toEqual([]);
    expect(await claimedAt(DORA)).toBeNull();
  });

  it('says it once, when the pass that copies the rest is done', async () => {
    await items(DORA_MAIL, 'email', 'copied', 5000);
    await arrived(DORA_MAIL, 'email');
    expect(await announceFirstCopy(driver, TENANT, DORA_MAIL, channel)).toBe('sent');
    expect(sent).toHaveLength(1);
    expect(sent[0]!.message.body).toContain('Persoon: Dora Visser');
    expect(sent[0]!.message.body).toContain('  - e-mail: 5.000\n  - contacten: 0\n');
    expect(await announceFirstCopy(driver, TENANT, DORA_MAIL, channel)).toBe('already');
  });

  it('says it again to a person told before, once *Copy everything* took the claim back and the rest is in', async () => {
    // Both as the press writes them (`copy-everything.ts`, the API).
    await q('UPDATE person SET first_copy_announced_at = NULL WHERE id = $1', [DORA]);
    await statuses((s) => s.reopenFirstCopy(asTenantId(TENANT), asMappingId(DORA_MAIL), WINDOWED_DOMAINS));
    expect(await announceFirstCopy(driver, TENANT, DORA_MAIL, channel)).toBe('not_yet');
    expect(sent).toEqual([]);
    await arrived(DORA_MAIL, 'email');
    expect(await announceFirstCopy(driver, TENANT, DORA_MAIL, channel)).toBe('sent');
    expect(sent).toHaveLength(1);
  });
});

describe('a migration of theirs that waits for somebody (2026-12-23)', () => {
  it('says what arrived, and neither that they are kept in step nor that nothing needs attention', async () => {
    // Emma's calendars are copied by the first migration and stopped in the
    // second, which copied 40 of them before that.
    for (const [mapping, stopped] of [
      [EMMA_MAIL, null],
      [EMMA_WORK, new Date().toISOString()],
    ] as const) {
      await q(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1,$2,'calendar',true)`, [
        TENANT,
        mapping,
      ]);
      await q(
        `INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state, stopped_at) VALUES ($1,$2,'calendar','active',$3)`,
        [TENANT, mapping, stopped],
      );
    }
    await items(EMMA_MAIL, 'email', 'copied', 600);
    await items(EMMA_MAIL, 'calendar', 'copied', 12);
    await items(EMMA_WORK, 'email', 'copied', 80);
    await items(EMMA_WORK, 'calendar', 'copied', 40);
    await arrived(EMMA_WORK, 'email');
    await arrived(EMMA_MAIL, 'email');
    await arrived(EMMA_MAIL, 'calendar');
    // Its mail is in, and its last pass could not sign in.
    await q(
      `UPDATE migration_status SET state = 'failed', last_error_category = 'auth_expired' WHERE mapping_id = $1 AND domain = 'email'`,
      [EMMA_WORK],
    );

    expect(await announceFirstCopy(driver, TENANT, EMMA_MAIL, channel)).toBe('sent');
    const { body } = sent[0]!.message;
    expect(body).toContain('Dit is aangekomen:\n  - e-mail: 680\n  - agenda: 12\n');
    expect(body).not.toContain('bijgehouden');
    expect(body).not.toContain('dringend uw aandacht');
    expect(body).not.toContain('één ronde per dag');
    // What to do next stands: the check says what it could not read.
    expect(body).toContain('kies Verificatie');
  });
});
