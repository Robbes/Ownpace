// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MIGRATION THAT STOPPED UNTIL SOMEBODY ACTS IS TOLD, ONCE (2026-12-23),
 * against a real database.
 *
 * On managed nobody was told. A Google connection that ended after seven days
 * failed every pass from then on, the back-off slowed the tries to one a day,
 * and the first anybody heard of it was the app, whenever they next opened it.
 * The mail about a migration that keeps failing was the appliance's only.
 *
 * Asked as a pass that failed asks it, once its run row is closed
 * (`sayItNeedsYou`), over rows of the shape `run-delta-sync.ts` writes:
 *
 *  - at once for a sign-in that ended, at the third pass for the other causes
 *    only a person can end, never for one that clears by itself, and of a
 *    server that is away once it has been so for a day (2026-12-30);
 *  - once for each time it starts failing: not again by the next pass, by the
 *    runner's quick second try, or by another data type of the same dead
 *    connection, and again when it ends a second time;
 *  - a data type that has been failing for weeks does not silence it;
 *  - a mail that did not go is sent by the next pass that fails, and so is the
 *    one of a pass whose worker stopped before it asked, because every row says
 *    that nobody was told until somebody is (2026-12-24);
 *  - to the organisation's active owners and admins, in its language, naming
 *    the migration, whose it is and which provider, with the page where it is
 *    put right, and never the provider's own words;
 *  - nothing for a migration that was paused, for one whose person took their
 *    permission back, or in an organisation that was closed.
 *
 * PGlite as `app_user`, under row security, with the managed tables. People
 * and names are invented.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { SecretStore } from '@openmig/core/secret-store';
import { pgliteDriver, runMigrations, type LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import {
  DISCOVERY_DOMAINS,
  type FailureCategory,
  type FailureSide,
  type NotificationLocale,
  type NotificationMessage,
} from '@openmig/shared';
import { sayItNeedsYou, whatIsNewlyStopped, type PassRow } from './the-needs-you-email.ts';

// UUID family 0030b2a0-…, unused elsewhere in the repo.
const U = (n: string) => `0030b2a0-e29b-41d4-a716-4466554407${n}`;
const TENANT = U('01');
const GMAIL = U('11');
const IMAP = U('12');
const NEXTCLOUD = U('13');
const CIRRUX = U('14');
const GMAIL_BOX = U('21');
const IMAP_BOX = U('22');
const NEXTCLOUD_BOX = U('23');
const CIRRUX_BOX = U('24');
const ANNA_GMAIL = U('31');
const BRAM_IMAP = U('32');
const ANNA_CIRRUX = U('33');
const ANNA = U('41');
const BRAM = U('42');
const WEB = 'https://app.example.org';

/** A stored record, as the app writes one: encrypted, its values nobody's. */
const kept = (values: Record<string, string>) => JSON.stringify(SecretStore.encryptCredentials(values).encrypted);
const BY_CONSENT = { clientId: 'x', clientSecret: 'x', refreshToken: 'x' };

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

/** What failed in a pass: each data type's cause, and the side the pass placed it on. */
type Failed = Record<string, FailureCategory | [FailureCategory, FailureSide]>;

let minutes = 0;
/**
 * One attempt of a pass, closed `failed` or `succeeded` as `run-delta-sync.ts`
 * closes it, later than every one before it. `job` is the runner's id, the same
 * on each quick retry of one pass.
 */
async function pass(mappingId: string, job: string, gotThrough: readonly string[], failed: Failed = {}): Promise<string> {
  const kept = Object.fromEntries(
    Object.entries(failed).map(([domain, f]) => [
      domain,
      typeof f === 'string' ? { category: f } : { category: f[0], side: f[1] },
    ]),
  );
  const stats = {
    itemsProcessed: 0,
    errors: Object.keys(failed).length,
    domainSeconds: Object.fromEntries(gotThrough.map((d) => [d, 3.5])),
    domainMetrics: {},
    ...(Object.keys(kept).length > 0 ? { failed: kept, notTold: true } : {}),
  };
  minutes += 15;
  const [row] = await q(
    `INSERT INTO run (tenant_id, mapping_id, kind, status, orchestrator_ref, started_at, finished_at, created_at, stats)
     SELECT $1, $2, 'incremental', $3, $4, s, s, s, $5::jsonb
       FROM (SELECT now() - interval '60 days' + ($6::int * interval '1 minute') AS s) t
     RETURNING id`,
    [TENANT, mappingId, Object.keys(failed).length > 0 ? 'failed' : 'succeeded', job, JSON.stringify(stats), minutes],
  );
  return String(row!.id);
}

/** A pass that failed, and then asked whether anybody must hear. */
async function failingPass(mappingId: string, job: string, gotThrough: readonly string[], failed: Failed) {
  return sayItNeedsYou(driver, TENANT, mappingId, await pass(mappingId, job, gotThrough, failed), channel);
}

beforeAll(async () => {
  process.env.SECRET_ENCRYPTION_KEY ??= '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });

  await q(`INSERT INTO tenant (id, name, settings) VALUES ($1,'Familie Jansen','{}'::jsonb)`, [TENANT]);
  await q(
    `INSERT INTO tenant_member (tenant_id, user_id, email, role, status) VALUES
       ($1,'u-owner','owner@example.org','owner','active'),
       ($1,'u-admin','admin@example.org','admin','active'),
       ($1,'u-gone','gone@example.org','owner','removed')`,
    [TENANT],
  );
  for (const [id, role, kind] of [
    [GMAIL, 'source', 'gmail'],
    [IMAP, 'source', 'imap'],
    [NEXTCLOUD, 'target', 'nextcloud'],
    [CIRRUX, 'target', 'cirrux'],
  ] as const) {
    await q(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status)
       VALUES ($1,$2,$3,$4,'fixture','{}'::jsonb,'connected')`,
      [id, TENANT, role, kind],
    );
  }
  for (const [id, conn] of [
    [GMAIL_BOX, GMAIL],
    [IMAP_BOX, IMAP],
    [NEXTCLOUD_BOX, NEXTCLOUD],
    [CIRRUX_BOX, CIRRUX],
  ] as const) {
    await q(
      `INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1,$2,$3,'user','x@example.org')`,
      [id, TENANT, conn],
    );
  }
  for (const [id, source, target, name] of [
    [ANNA_GMAIL, GMAIL_BOX, NEXTCLOUD_BOX, 'Gmail to Nextcloud'],
    [BRAM_IMAP, IMAP_BOX, NEXTCLOUD_BOX, 'Old mail'],
    [ANNA_CIRRUX, GMAIL_BOX, CIRRUX_BOX, 'Files to Cirrux'],
  ] as const) {
    await q(
      `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, status, name)
       VALUES ($1,$2,$3,$4,'active',$5)`,
      [id, TENANT, source, target, name],
    );
    for (const domain of DISCOVERY_DOMAINS) {
      await q(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1,$2,$3,true)`, [
        TENANT,
        id,
        domain,
      ]);
    }
  }
  await q(`INSERT INTO person (id, tenant_id, display_name) VALUES ($1,$2,'Anna Jansen'), ($3,$2,'Bram de Vries')`, [
    ANNA,
    TENANT,
    BRAM,
  ]);
  for (const [mapping, who] of [
    [ANNA_GMAIL, ANNA],
    [BRAM_IMAP, BRAM],
    [ANNA_CIRRUX, ANNA],
  ] as const) {
    await q('INSERT INTO person_migration (mapping_id, person_id, tenant_id) VALUES ($1,$2,$3)', [mapping, who, TENANT]);
  }
}, 120_000);

afterAll(async () => {
  await driver.end?.();
});

beforeEach(async () => {
  sent = [];
  vi.stubEnv('WEB_URL', `${WEB}/`);
  vi.stubEnv('OWNPACE_STAGE', '');
  await q('DELETE FROM run WHERE tenant_id = $1', [TENANT]);
  await q(`UPDATE mailbox_mapping SET status = 'active', grant_withdrawn_at = NULL, source_secret_ref = NULL`);
  await q(`UPDATE tenant SET settings = '{}'::jsonb, status = 'active' WHERE id = $1`, [TENANT]);
  await q('DELETE FROM person_granted_connection');
  await q('UPDATE connection SET secret_ref = $2 WHERE id = $1', [GMAIL, kept(BY_CONSENT)]);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

/** Every data type of the migration failing on the ended Google sign-in. */
const SIGNED_OUT: Failed = {
  contact: ['auth_expired', 'source'],
  calendar: ['auth_expired', 'source'],
  email: ['auth_expired', 'source'],
  file: ['auth_expired', 'source'],
};

describe('a sign-in that ended', () => {
  it('is told by the first pass it stops, to the owners and admins, and by no pass after it', async () => {
    await pass(ANNA_GMAIL, 'job-0', ['contact', 'calendar', 'email', 'file']);
    expect(await failingPass(ANNA_GMAIL, 'job-1', [], SIGNED_OUT)).toBe('sent');
    expect(sent).toHaveLength(1);
    expect([...sent[0]!.to].sort()).toEqual(['admin@example.org', 'owner@example.org']);
    expect(sent[0]!.locale).toBe('en');
    // Whose connection to which account (workplan 0189 T22, F34).
    expect(sent[0]!.message.subject).toBe("Ownpace — Anna Jansen's connection to Gmail has expired");
    expect(sent[0]!.message.body).toBe(
      [
        'Migration: Gmail to Nextcloud',
        'Person: Anna Jansen',
        '',
        'The connection to this account has expired: Gmail.',
        'Stopped because of it: email, calendar, contacts and files.',
        '',
        'Nothing is lost. Nothing in either account was changed because of this.',
        '',
        'On the Accounts page in the app, press Reconnect on this account. The migration then carries on from where it stopped.',
        `${WEB}/connections`,
      ].join('\n'),
    );
    for (const n of [2, 3, 4, 5]) {
      expect(await failingPass(ANNA_GMAIL, `job-${n}`, [], SIGNED_OUT)).toBe('nothing_new');
    }
    expect(sent).toHaveLength(1);
  });

  it('says in the Alpha that Google ends a connection after about seven days, and only of Google', async () => {
    vi.stubEnv('OWNPACE_STAGE', 'alpha');
    await failingPass(ANNA_GMAIL, 'job-1', [], SIGNED_OUT);
    expect(sent[0]!.message.body).toContain(
      'During the Alpha, Google ends a connection after about seven days. That is normal, and nothing is broken.',
    );
    await failingPass(BRAM_IMAP, 'job-2', [], { email: ['auth_expired', 'source'] });
    expect(sent).toHaveLength(2);
    expect(sent[1]!.message.body).not.toContain('Google');
    // A password account has no Reconnect: its row's button is the other one.
    expect(sent[1]!.message.body).toContain('press Replace credentials on this account');
    expect(sent[1]!.message.body).toContain('Person: Bram de Vries');
  });

  it('says nothing of seven days for a Google account that signs in by an app password, which Google does not end', async () => {
    vi.stubEnv('OWNPACE_STAGE', 'alpha');
    await q('UPDATE connection SET secret_ref = $2 WHERE id = $1', [GMAIL, kept({ appPassword: 'x' })]);
    await failingPass(ANNA_GMAIL, 'job-1', [], SIGNED_OUT);
    expect(sent[0]!.message.body).toContain('The connection to this account has expired: Gmail.');
    expect(sent[0]!.message.body).not.toContain('seven days');
  });

  it('is told in Dutch to an organisation that reads Dutch', async () => {
    vi.stubEnv('OWNPACE_STAGE', 'alpha');
    await q(`UPDATE tenant SET settings = '{"notifications":{"digest":"weekly","locale":"nl"}}'::jsonb WHERE id = $1`, [TENANT]);
    await failingPass(ANNA_GMAIL, 'job-1', [], SIGNED_OUT);
    expect(sent[0]!.locale).toBe('nl');
    expect(sent[0]!.message.subject).toBe('Ownpace — de verbinding van Anna Jansen met Gmail is verlopen');
    expect(sent[0]!.message.body).toBe(
      [
        'Migratie: Gmail to Nextcloud',
        'Persoon: Anna Jansen',
        '',
        'De verbinding met dit account is verlopen: Gmail.',
        'Daardoor staat nu stil: e-mail, agenda, contacten en bestanden.',
        'Tijdens de Alpha stopt Google een verbinding na ongeveer zeven dagen. Dat is normaal. Er is niets stuk.',
        '',
        'Er gaat niets verloren. In geen van beide accounts is hierdoor iets veranderd.',
        '',
        "Ga in de app naar Accounts en kies bij dit account 'Opnieuw verbinden'. De migratie gaat dan verder waar die was gebleven.",
        `${WEB}/connections`,
      ].join('\n'),
    );
  });

  it('is told again when it was put right and ended a second time', async () => {
    await failingPass(ANNA_GMAIL, 'job-1', [], SIGNED_OUT);
    await pass(ANNA_GMAIL, 'job-2', ['contact', 'calendar', 'email', 'file']);
    expect(await failingPass(ANNA_GMAIL, 'job-3', [], SIGNED_OUT)).toBe('sent');
    expect(sent).toHaveLength(2);
  });

  it('is one mail when the connection dies halfway through a pass, and the next pass fails on the rest', async () => {
    // Contacts and calendar were done before it ended; the next pass meets it with them first.
    await failingPass(ANNA_GMAIL, 'job-1', ['contact', 'calendar'], {
      email: ['auth_expired', 'source'],
      file: ['auth_expired', 'source'],
    });
    expect(await failingPass(ANNA_GMAIL, 'job-2', [], SIGNED_OUT)).toBe('nothing_new');
    expect(sent).toHaveLength(1);
    expect(sent[0]!.message.body).toContain('Stopped because of it: email and files.');
  });

  it('is told although another data type has been failing for weeks for a cause of its own', async () => {
    const calendar: Failed = { calendar: ['target_refused', 'target'] };
    for (const n of [1, 2, 3, 4, 5, 6]) await failingPass(ANNA_GMAIL, `job-${n}`, ['contact', 'email', 'file'], calendar);
    expect(sent, 'the calendar, said once').toHaveLength(1);
    expect(await failingPass(ANNA_GMAIL, 'job-7', [], SIGNED_OUT)).toBe('sent');
    expect(sent).toHaveLength(2);
    expect(sent[1]!.message.body).toContain('The connection to this account has expired: Gmail.');
  });

  it('names both accounts when the pass could not tell which one it was', async () => {
    await failingPass(ANNA_GMAIL, 'job-1', [], { email: 'auth_expired' });
    expect(sent[0]!.message.body).toContain('The connection to one of these accounts has expired: Gmail or Nextcloud.');
    expect(sent[0]!.message.body).toContain('press Reconnect or Replace credentials, whichever its row shows');
  });
});

describe('what brings each account back', () => {
  it('is Connect Cirrux Drive for the files of a Cirrux account, by its own name', async () => {
    await failingPass(ANNA_CIRRUX, 'job-1', ['email'], { file: ['auth_expired', 'target'] });
    expect(sent[0]!.message.body).toContain('The connection to this account has expired: Cirrux.');
    expect(sent[0]!.message.body).toContain('press Connect Cirrux Drive on this account');
  });

  it('is their own link where the person gave the access themselves, and links their page', async () => {
    // Their sign-in is the migration's own; a Reconnect on Accounts would not renew it.
    vi.stubEnv('OWNPACE_STAGE', 'alpha');
    await q('UPDATE connection SET secret_ref = NULL WHERE id = $1', [GMAIL]);
    await q('UPDATE mailbox_mapping SET source_secret_ref = $2 WHERE id = $1', [ANNA_GMAIL, kept({ refreshToken: 'x' })]);
    await failingPass(ANNA_GMAIL, 'job-1', [], SIGNED_OUT);
    expect(sent[0]!.message.body).toContain('Google ends a connection after about seven days');
    expect(sent[0]!.message.body).toContain(
      'Anna Jansen connected this account themselves. Tell Anna Jansen to open their own link and connect it again there. If that does not work, make them a new link on their page in the app.',
    );
    expect(sent[0]!.message.body).toContain(`${WEB}/people/${ANNA}`);
    expect(sent[0]!.message.body).not.toContain('press Reconnect');
  });

  it('is their own link too for a destination the person connected themselves', async () => {
    await q(
      `INSERT INTO person_granted_connection (connection_id, tenant_id, person_id) VALUES ($1,$2,$3)`,
      [CIRRUX, TENANT, ANNA],
    );
    await failingPass(ANNA_CIRRUX, 'job-1', ['email'], { file: ['auth_expired', 'target'] });
    expect(sent[0]!.message.body).toContain('Anna Jansen connected this account themselves.');
    expect(sent[0]!.message.body).toContain(`${WEB}/people/${ANNA}`);
  });

  it('carries no link rather than a wrong one where the worker was given no address', async () => {
    vi.stubEnv('WEB_URL', '');
    await failingPass(ANNA_GMAIL, 'job-1', [], SIGNED_OUT);
    expect(sent[0]!.message.body).toContain('press Reconnect on this account');
    expect(sent[0]!.message.body).not.toMatch(/https?:|localhost/);
  });
});

describe('the other causes only a person can end', () => {
  const REFUSED: Failed = { calendar: ['target_refused', 'target'] };

  it('are told by the third pass, however often the runner tried each one again', async () => {
    // Three attempts of one job are one pass: nine rows, and the third job says it.
    for (const attempt of [1, 2, 3]) {
      expect(await failingPass(ANNA_GMAIL, 'job-1', ['email'], REFUSED), `attempt ${attempt} of the first`).toBe('nothing_new');
    }
    for (const attempt of [1, 2, 3]) {
      expect(await failingPass(ANNA_GMAIL, 'job-2', ['email'], REFUSED), `attempt ${attempt} of the second`).toBe('nothing_new');
    }
    expect(await failingPass(ANNA_GMAIL, 'job-3', ['email'], REFUSED)).toBe('sent');
    for (const attempt of [2, 3]) {
      expect(await failingPass(ANNA_GMAIL, 'job-3', ['email'], REFUSED), `attempt ${attempt} of the third`).toBe('nothing_new');
    }
    expect(await failingPass(ANNA_GMAIL, 'job-4', ['email'], REFUSED)).toBe('nothing_new');
    expect(sent).toHaveLength(1);
    expect(sent[0]!.message.body).toBe(
      [
        'Migration: Gmail to Nextcloud',
        'Person: Anna Jansen',
        '',
        'This migration keeps failing on: calendar.',
        'It goes wrong at the new account: Nextcloud.',
        '',
        'Nothing is lost. Nothing in either account was changed because of this.',
        '',
        'Open the migration in the app. Its page says what went wrong and what you can do.',
        `${WEB}/mappings/${ANNA_GMAIL}`,
      ].join('\n'),
    );
  });

  it('start again at one after a pass in which the data type got through', async () => {
    await failingPass(ANNA_GMAIL, 'job-1', ['email'], REFUSED);
    await failingPass(ANNA_GMAIL, 'job-2', ['email'], REFUSED);
    await pass(ANNA_GMAIL, 'job-3', ['email', 'calendar']);
    expect(await failingPass(ANNA_GMAIL, 'job-4', ['email'], REFUSED)).toBe('nothing_new');
    expect(sent).toEqual([]);
  });

  it('is never one that clears by itself, however long it lasts', async () => {
    for (const cause of ['rate_limited', 'quota_exceeded', 'fault_on_our_side'] as const) {
      for (const n of [1, 2, 3, 4]) {
        minutes += 24 * 60;
        expect(await failingPass(ANNA_GMAIL, `${cause}-${n}`, [], { email: [cause, 'source'] })).toBe('nothing_new');
      }
    }
    expect(sent).toEqual([]);
  });
});

describe('an account’s server that is away', () => {
  const AWAY: Failed = { calendar: ['network', 'target'] };

  it('is told once it has been away for a day, in the words of a migration that keeps failing, and by no pass after it', async () => {
    await pass(ANNA_GMAIL, 'job-0', ['email', 'calendar']);
    // A pass every fifteen minutes: the ninety-seventh is a day after the first.
    for (let n = 1; n <= 96; n += 1) expect(await failingPass(ANNA_GMAIL, `job-${n}`, ['email'], AWAY), `pass ${n}`).toBe('nothing_new');
    expect(await failingPass(ANNA_GMAIL, 'job-97', ['email'], AWAY)).toBe('sent');
    expect(sent).toHaveLength(1);
    expect(sent[0]!.message.subject).toBe("Ownpace — Anna Jansen's migration keeps failing");
    expect(sent[0]!.message.body).toContain('This migration keeps failing on: calendar.\nIt goes wrong at the new account: Nextcloud.');
    expect(sent[0]!.message.body).toContain(`${WEB}/mappings/${ANNA_GMAIL}`);
    for (const n of [98, 99, 300]) expect(await failingPass(ANNA_GMAIL, `job-${n}`, ['email'], AWAY)).toBe('nothing_new');
    expect(sent).toHaveLength(1);
  });

  it('is not told of a migration that looks once a day before the third pass meets it, however often each was tried', async () => {
    const daily = async (n: number) => {
      minutes += 24 * 60;
      const said = [];
      for (let attempt = 1; attempt <= 3; attempt += 1) said.push(await failingPass(ANNA_GMAIL, `job-${n}`, ['email'], AWAY));
      return said;
    };
    expect([await daily(1), await daily(2)].flat()).toEqual(Array(6).fill('nothing_new'));
    expect(await daily(3)).toEqual(['sent', 'nothing_new', 'nothing_new']);
  });

  it('starts again at nothing once the data type got through: two nights of work on it are no day', async () => {
    for (const night of ['one', 'two']) {
      for (let n = 1; n <= 50; n += 1) expect(await failingPass(ANNA_GMAIL, `${night}-${n}`, ['email'], AWAY)).toBe('nothing_new');
      await pass(ANNA_GMAIL, `morning-${night}`, ['email', 'calendar']);
    }
    expect(sent).toEqual([]);
  });

  it('and when it refuses something once it is back, the third pass that meets that says so', async () => {
    for (const n of [1, 2, 3, 4]) await failingPass(ANNA_GMAIL, `away-${n}`, ['email'], AWAY);
    const refused: Failed = { calendar: ['target_refused', 'target'] };
    expect(await failingPass(ANNA_GMAIL, 'back-1', ['email'], refused)).toBe('nothing_new');
    expect(await failingPass(ANNA_GMAIL, 'back-2', ['email'], refused)).toBe('nothing_new');
    expect(await failingPass(ANNA_GMAIL, 'back-3', ['email'], refused)).toBe('sent');
  });
});

describe('a mail that did not go', () => {
  /** Whether a pass's row says that nobody was told of it. */
  const owed = async (row: string) => (await q(`SELECT stats -> 'notTold' AS owed FROM run WHERE id = $1`, [row]))[0]!.owed;

  it('is sent by the next try of a pass whose worker stopped before it asked, and by no try after it', async () => {
    await pass(ANNA_GMAIL, 'job-0', ['contact', 'calendar', 'email', 'file']);
    // Closed, and then nothing: what a worker leaves that is stopped there.
    await pass(ANNA_GMAIL, 'job-1', [], SIGNED_OUT);
    expect(await failingPass(ANNA_GMAIL, 'job-1', [], SIGNED_OUT)).toBe('sent');
    expect(await failingPass(ANNA_GMAIL, 'job-1', [], SIGNED_OUT)).toBe('nothing_new');
    expect(await failingPass(ANNA_GMAIL, 'job-2', [], SIGNED_OUT)).toBe('nothing_new');
    expect(sent).toHaveLength(1);
  });

  it('is sent by the pass after it, too, when the worker stopped at the third pass that failed on another cause', async () => {
    const refused: Failed = { calendar: ['target_refused', 'target'] };
    await failingPass(ANNA_GMAIL, 'job-1', ['email'], refused);
    await failingPass(ANNA_GMAIL, 'job-2', ['email'], refused);
    await pass(ANNA_GMAIL, 'job-3', ['email'], refused);
    expect(await failingPass(ANNA_GMAIL, 'job-4', ['email'], refused)).toBe('sent');
    expect(await failingPass(ANNA_GMAIL, 'job-5', ['email'], refused)).toBe('nothing_new');
    expect(sent).toHaveLength(1);
  });

  it('is owed by its row until it went, and by no row that had nothing new to say', async () => {
    const first = await pass(ANNA_GMAIL, 'job-1', [], SIGNED_OUT);
    expect(await owed(first), 'as its pass closed it').toBe(true);
    // A send that fails is the caller's to log: it is told which.
    await expect(sayItNeedsYou(driver, TENANT, ANNA_GMAIL, first, { send: () => Promise.reject(new Error('hung up')) })).rejects.toThrow('hung up');
    expect(await owed(first), 'the mail server refused it').toBe(true);
    await sayItNeedsYou(driver, TENANT, ANNA_GMAIL, first, {});
    expect(await owed(first), 'there was no channel').toBe(true);
    expect(await sayItNeedsYou(driver, TENANT, ANNA_GMAIL, first, channel)).toBe('sent');
    expect(await owed(first), 'it went').toBeNull();
    const second = await pass(ANNA_GMAIL, 'job-2', [], SIGNED_OUT);
    expect(await sayItNeedsYou(driver, TENANT, ANNA_GMAIL, second, channel)).toBe('nothing_new');
    expect(await owed(second), 'it had nothing new to say').toBeNull();
  });

  it('is not one more when a data type that was told with another goes on alone', async () => {
    // Email failed when contacts had been told of the same account, so its row says nothing new.
    // Contacts then get through, and email is still what was told.
    await failingPass(ANNA_GMAIL, 'job-1', ['email'], { contact: ['auth_expired', 'source'] });
    const both: Failed = { contact: ['auth_expired', 'source'], email: ['auth_expired', 'source'] };
    expect(await failingPass(ANNA_GMAIL, 'job-2', [], both)).toBe('nothing_new');
    expect(await failingPass(ANNA_GMAIL, 'job-3', ['contact'], { email: ['auth_expired', 'source'] })).toBe('nothing_new');
    expect(sent).toHaveLength(1);
  });

  it('is sent once more when it went and the database could not keep that it did, which is said', async () => {
    let gone = false;
    const thenGone = Object.create(driver, {
      acquire: { value: () => (gone ? Promise.reject(new Error('the connection is gone')) : driver.acquire()) },
    }) as LedgerDriver;
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const first = await pass(ANNA_GMAIL, 'job-1', [], SIGNED_OUT);
      const takesIt = {
        send: async (...mail: Parameters<typeof channel.send>) => {
          await channel.send(...mail);
          gone = true;
        },
      };
      expect(await sayItNeedsYou(thenGone, TENANT, ANNA_GMAIL, first, takesIt), 'it did go').toBe('sent');
      expect(said.mock.calls.flat().join(' ')).toMatch(/the mail went.*sends it again.*the connection is gone/s);
      expect(await owed(first)).toBe(true);
    } finally {
      said.mockRestore();
    }
    expect(await failingPass(ANNA_GMAIL, 'job-2', [], SIGNED_OUT)).toBe('sent');
    expect(await failingPass(ANNA_GMAIL, 'job-3', [], SIGNED_OUT)).toBe('nothing_new');
    expect(sent).toHaveLength(2);
  });

  it('is sent by the next pass that fails, when the mail server refused the first', async () => {
    const refused = {
      send: () => Promise.reject(new Error('the mail server hung up')),
    };
    const first = await pass(ANNA_GMAIL, 'job-1', [], SIGNED_OUT);
    await expect(sayItNeedsYou(driver, TENANT, ANNA_GMAIL, first, refused)).rejects.toThrow('hung up');
    expect(await failingPass(ANNA_GMAIL, 'job-2', [], SIGNED_OUT)).toBe('sent');
    expect(await failingPass(ANNA_GMAIL, 'job-3', [], SIGNED_OUT)).toBe('nothing_new');
    expect(sent).toHaveLength(1);
  });

  it('is sent once a channel is configured, for as long as the migration is still stopped', async () => {
    const first = await pass(ANNA_GMAIL, 'job-1', [], SIGNED_OUT);
    expect(await sayItNeedsYou(driver, TENANT, ANNA_GMAIL, first, {})).toBe('no_channel');
    expect(await failingPass(ANNA_GMAIL, 'job-2', [], SIGNED_OUT)).toBe('sent');
    expect(sent).toHaveLength(1);
  });
});

describe('a migration nobody has to act on', () => {
  it.each([
    ['paused while the pass ran', `UPDATE mailbox_mapping SET status = 'paused' WHERE id = '${ANNA_GMAIL}'`],
    ['whose person took their permission back', `UPDATE mailbox_mapping SET grant_withdrawn_at = now() WHERE id = '${ANNA_GMAIL}'`],
    ['in an organisation that was closed', `UPDATE tenant SET status = 'closed' WHERE id = '${TENANT}'`],
  ])('is not told: %s', async (_what, sql) => {
    const row = await pass(ANNA_GMAIL, 'job-1', [], SIGNED_OUT);
    await q(sql);
    expect(await sayItNeedsYou(driver, TENANT, ANNA_GMAIL, row, channel)).toBe('not_running');
    expect(sent).toEqual([]);
  });

  it('and says nothing of the provider’s own words, which can name a person’s folders', async () => {
    const row = await pass(ANNA_GMAIL, 'job-1', [], SIGNED_OUT);
    await q(
      `INSERT INTO migration_status (tenant_id, mapping_id, domain, state, last_error, last_error_category)
       VALUES ($1,$2,'email','failed','invalid_grant reading Archief/Belastingen','auth_expired')`,
      [TENANT, ANNA_GMAIL],
    );
    await sayItNeedsYou(driver, TENANT, ANNA_GMAIL, row, channel);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.message.body).not.toMatch(/invalid_grant|Belastingen/);
  });
});

describe('the streaks, read from the rows alone', () => {
  const row = (over: Partial<PassRow>): PassRow => ({ pass: 'job', at: new Date('2026-12-30T00:00:00Z'), gotThrough: [], failed: {}, notTold: false, ...over });

  it('is nothing for a pass in which nothing failed, and for no pass at all', () => {
    expect(whatIsNewlyStopped([])).toEqual([]);
    expect(whatIsNewlyStopped([row({ gotThrough: ['email'] })])).toEqual([]);
  });

  it('puts what failed at one account together, the side the pass could not tell with the one it could', () => {
    expect(
      whatIsNewlyStopped([
        row({
          failed: {
            email: { category: 'auth_expired' },
            calendar: { category: 'auth_expired', side: 'source' },
          },
        }),
      ]),
    ).toEqual([{ why: 'expired', side: 'source', domains: ['email', 'calendar'] }]);
  });

  it('keeps two dead accounts apart', () => {
    expect(
      whatIsNewlyStopped([
        row({
          failed: {
            email: { category: 'auth_expired', side: 'source' },
            file: { category: 'auth_expired', side: 'target' },
          },
        }),
      ]),
    ).toEqual([
      { why: 'expired', side: 'source', domains: ['email'] },
      { why: 'expired', side: 'target', domains: ['file'] },
    ]);
  });

  it('hears of a sign-in that ends while the same data type was already failing for another cause', () => {
    // Told at the third pass that the destination refuses it; then the old
    // account's sign-in ends as well, which is a different thing to do.
    const refused = (n: number) => row({ pass: `job-${n}`, failed: { calendar: { category: 'target_refused', side: 'target' } } });
    expect(
      whatIsNewlyStopped([
        refused(1),
        refused(2),
        refused(3),
        row({ pass: 'job-4', failed: { calendar: { category: 'auth_expired', side: 'source' } } }),
      ]),
    ).toEqual([{ why: 'expired', side: 'source', domains: ['calendar'] }]);
  });

  it('hears of a sign-in that ends at the very account that was refusing something', () => {
    const refused = (n: number) => row({ pass: `job-${n}`, failed: { file: { category: 'source_refused', side: 'source' } } });
    const ended = row({
      pass: 'job-4',
      failed: { file: { category: 'auth_expired', side: 'source' }, email: { category: 'auth_expired', side: 'source' } },
    });
    expect(whatIsNewlyStopped([refused(1), refused(2), refused(3), ended])).toEqual([
      { why: 'expired', side: 'source', domains: ['email', 'file'] },
    ]);
  });

  it('does not count a data type that is no longer tried as having been told', () => {
    // Contacts were told of the ended sign-in and then taken out of the
    // migration; the connection was renewed, worked, and ended again.
    const later = [
      row({ pass: 'job-1', failed: { contact: { category: 'auth_expired', side: 'source' }, email: { category: 'auth_expired', side: 'source' } } }),
      row({ pass: 'job-2', gotThrough: ['email'] }),
      row({ pass: 'job-3', failed: { email: { category: 'auth_expired', side: 'source' } } }),
    ];
    expect(whatIsNewlyStopped(later)).toEqual([{ why: 'expired', side: 'source', domains: ['email'] }]);
  });
});
