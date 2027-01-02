// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHO A DROPBOX IS SHARED WITH, READ FOR A MIGRATION THAT HAS NO ADDRESS
 * (workplan 0055 T6; the owner, 2027-01-01), on the managed edition.
 *
 * The Sharing page of a Dropbox migration said that it *does not record which
 * mailbox it reads* and asked the reader to contact us. A Dropbox has no
 * mailbox, and nothing was broken. The create route stores an empty address for
 * it, both doors refused where there was none, and behind that refusal nothing
 * was read at Dropbox at all. So:
 *
 *  - the rescan and the report read it, signed in as a pass signs in, and so
 *    they do a Nextcloud's or a Google Drive's files stored without an address;
 *  - the page is told of what this migration copies and of nothing else, each in
 *    one line, in the tense of its own switch;
 *  - a Dropbox that may not be read yet is said as that, with the account whose
 *    *Reconnect* can change it, and so is a sign-in that has ended. To try again
 *    later is said only of what passes by itself;
 *  - a press shares the COPY of that very thing, or nothing, and says why in the
 *    reader's language. A list that was read again has nobody on it who was taken
 *    off in the old account, and after the switch a reading takes nobody off it;
 *  - a withdrawn grant still reads nothing, and a test migration still keeps
 *    only what its marker selects;
 *  - and no link's address is in an answer, a row or the log.
 *
 * Through the real routes, over a real in-process ledger, with a Dropbox and two
 * Nextclouds on this machine.
 */

process.env.SECRET_ENCRYPTION_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
// The deployment's own Dropbox app: a connection made by its button stores none (ADR-0041).
process.env.DROPBOX_OAUTH_CLIENT_ID = 'the-app-key';
process.env.DROPBOX_OAUTH_CLIENT_SECRET = 'the-app-secret';

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import { pgliteDriver, runMigrations, type LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from '@openmig/managed';
import { SecretStore } from '@openmig/core/secret-store';
import {
  ANOTHER_FILE_HAS_THIS_NAME,
  A_NAME_IS_NO_ADDRESS,
  DISCOVERY_DOMAINS,
  DROPBOX_SHARING_TO_ALLOW,
  NO_COPY_OF_IT_THERE,
  NO_FOLDER_OF_ITS_OWN_THERE,
  READ_THIS_LIST_AGAIN,
  THIS_FOLDER_HOLDS_OTHER_FILES,
  fileNaturalKeyHash,
  log,
  type NotRead,
  type SharingReading,
} from '@openmig/shared';
import { DRIVE_FOLDER, FakeDrive, reader } from '../../../../packages/connectors/src/__testing__/drive-fake.ts';
import {
  FakeDropbox,
  KEY,
  MISSING_SCOPE,
  entry,
  invitee,
  link,
  sharedFile,
  sharedFolder,
  user,
  type DropboxHolds,
} from '../../../../packages/connectors/src/__testing__/dropbox-fake.ts';

// UUID family 0055f600-…, unused elsewhere in the repo.
const id = (n: number) => `0055f600-e29b-41d4-a716-4466554400${String(n).padStart(2, '0')}`;
const TENANT = id(1);
const [DROPBOX, LINKED_DROPBOX, NEXTCLOUD, DRIVE, TARGET] = [id(11), id(12), id(13), id(14), id(15)];
const MICROSOFT = id(17);
/** A new account that somebody gave by the address of a folder in it. */
const TARGET_IN_A_FOLDER = id(18);
const TARGET_IN_A_FOLDER_BOX = id(26);
const TARGET_BOX = id(25);
/** Each migration, by what it is for. */
const WHOLE = id(31);
const ROOTED = id(32);
const INTO = id(33);
const LINKED = id(34);
const TEST = id(35);
const WITHDRAWN = id(36);
const CLOUD_FILES = id(37);
const DRIVE_FILES = id(38);
const UNNAMED = id(39);
/** One of this organisation's whose source mailbox is another organisation's. No door writes such a row. */
const ANOTHERS = id(40);
/** A Microsoft account that signed in itself: mail, calendars and files, and Ownpace reads no sharing there. */
const OUTLOOK = id(41);
/** Three more: into that account, with a format for Paper documents, and of mail alone. */
const INTO_BACKUP = id(42);
const PAPER = id(43);
const MAIL_ALONE = id(44);
const OTHER_TENANT = id(2);
const OTHER_DROPBOX = id(16);
const OTHER_ADDRESS = 'somebody@another.example.org';
/** Its source mailbox, which has the same number and thirty more. */
const sourceBoxOf = (mapping: string) => id(Number(mapping.slice(-2)) + 30);

const h = vi.hoisted(() => ({
  box: undefined as unknown as { fetch: typeof fetch },
  drive: undefined as unknown as { transport: unknown },
  /** What the two Nextclouds were asked, and what was shared on the new one. */
  asked: [] as string[],
  shared: [] as Array<Record<string, string>>,
}));

let driver: LedgerDriver;
let box: FakeDropbox;

vi.mock('../middleware/auth.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../middleware/auth.ts')>();
  return {
    ...actual,
    authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
      Object.assign(req, { tenantId: TENANT, userId: 'ada', userRole: 'owner' });
      next();
    },
    getDbPool: () => driver,
  };
});
// A provider's network: the token and the questions, as a pass asks them.
vi.mock('@openmig/shared/tls-floor', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/shared/tls-floor')>()),
  flooredFetch: (input: string, init?: RequestInit) => h.box.fetch(input, init),
}));
// An organisation's own servers: the old Nextcloud's shares, and the new one's door to make one.
vi.mock('@openmig/shared/reachable-host', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  tenantFetch: async (url: string, init: { method?: string; body?: string } = {}) => {
    h.asked.push(`${init.method ?? 'GET'} ${url}`);
    const ocs = (data: unknown) => Response.json({ ocs: { meta: { status: 'ok', statuscode: 200 }, data } });
    if (!url.includes('/ocs/v2.php/apps/files_sharing/api/v1/shares')) return new Response('', { status: 404 });
    if (init.method === 'POST') {
      h.shared.push(Object.fromEntries(new URLSearchParams(init.body)));
      return ocs({ id: h.shared.length });
    }
    if (url.includes('shared_with_me=true')) return ocs([]);
    return ocs([{ share_type: 0, share_with: 'bram', permissions: 1, item_type: 'folder', path: '/Choir' }]);
  },
}));
// A Google Drive: the real source, over one that answers as Google does.
vi.mock('@openmig/orchestration/drive-source-factory', async (importOriginal) => {
  const { GoogleDriveSource } = await import('@openmig/connectors');
  return {
    ...(await importOriginal<typeof import('@openmig/orchestration/drive-source-factory')>()),
    buildGoogleDriveSourceFrom: (endpoint: object) =>
      new GoogleDriveSource(h.drive.transport as never, { ...endpoint, baseUrl: 'https://drive.example.test/v3' }),
  };
});

const { default: migrationRoutes } = await import('./migrations/index.ts');
const { default: permissionRoutes, tenantInventoryScans } = await import('./permissions.ts');
const { default: attentionRoutes } = await import('./attention.ts');

const app = express();
app.use(express.json());
app.use('/api/migrations', migrationRoutes);
app.use('/api/permissions', permissionRoutes);
app.use('/api/attention', attentionRoutes);

async function sql(text: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
  const conn = await driver.acquire();
  try {
    return (await conn.query<Record<string, unknown>>(text, params)).rows;
  } finally {
    await conn.release();
  }
}
const sealed = (creds: Record<string, string>) => JSON.stringify(SecretStore.encryptCredentials(creds).encrypted);

beforeAll(async () => {
  process.env.GOOGLE_OAUTH_CLIENT_ID = 'a-google-client';
  process.env.GOOGLE_OAUTH_CLIENT_SECRET = 'a-google-secret';
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  await sql('INSERT INTO tenant (id, name) VALUES ($1, $2)', [TENANT, 'an organisation']);
  const connection = (cid: string, role: string, kind: string, config: object, secret: string | null) =>
    sql(
      `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status, secret_ref)
       VALUES ($1, $2, $3, $4, $4, $5::jsonb, 'connected', $6)`,
      [cid, TENANT, role, kind, JSON.stringify(config), secret],
    );
  // No address, as the create route stores one for a Dropbox.
  const mailbox = (mid: string, cid: string) =>
    sql(`INSERT INTO mailbox (id, tenant_id, connection_id, kind, primary_address) VALUES ($1, $2, $3, 'user', '')`, [mid, TENANT, cid]);
  await connection(DROPBOX, 'source', 'dropbox', {}, sealed({ refreshToken: 'the-accounts-sign-in' }));
  await connection(LINKED_DROPBOX, 'source', 'dropbox', {}, null);
  await connection(NEXTCLOUD, 'source', 'nextcloud', { url: 'https://old.example.org/remote.php/dav' }, sealed({ username: 'ada', password: 'p' }));
  await connection(DRIVE, 'source', 'google_drive', {}, sealed({ refreshToken: 'a-drive-sign-in' }));
  await connection(TARGET, 'target', 'nextcloud', { url: 'https://new.example.org/remote.php/dav' }, sealed({ username: 'ada', password: 'p' }));
  await connection(
    TARGET_IN_A_FOLDER,
    'target',
    'webdav',
    { url: 'https://new.example.org/remote.php/dav/files/ada/Backup/' },
    sealed({ username: 'ada', password: 'p' }),
  );
  await mailbox(TARGET_BOX, TARGET);
  await mailbox(TARGET_IN_A_FOLDER_BOX, TARGET_IN_A_FOLDER);
  interface Own {
    readonly name?: string | null;
    /** The one folder it copies. */
    readonly root?: string;
    /** The folder of the new account it copies into. */
    readonly into?: string;
    /** The sign-in somebody gave through a link, kept on the migration. */
    readonly signIn?: string;
    readonly marker?: string;
    readonly withdrawnAt?: string;
    /** What it copies: files, unless said. */
    readonly copies?: readonly string[];
    readonly to?: string;
    readonly paper?: string;
  }
  const migration = async (mid: string, source: string, own: Own = {}) => {
    await mailbox(sourceBoxOf(mid), source);
    await sql(
      `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, target_mailbox_id, status, name,
                                    source_config_override, target_folder_prefix, source_secret_ref, test_marker, grant_withdrawn_at)
       VALUES ($1, $2, $3, $4, 'active', $5, $6::jsonb, $7, $8, $9, $10)`,
      [
        mid,
        TENANT,
        sourceBoxOf(mid),
        own.to ?? TARGET_BOX,
        own.name === undefined ? 'The old Dropbox' : own.name,
        own.root === undefined && own.paper === undefined
          ? null
          : JSON.stringify({ rootPath: own.root, ...(own.paper === undefined ? {} : { nativeFilePolicies: { paper: own.paper } }) }),
        own.into ?? null,
        own.signIn === undefined ? null : sealed({ refreshToken: own.signIn }),
        own.marker ?? null,
        own.withdrawnAt ?? null,
      ],
    );
    for (const domain of own.copies ?? ['file']) {
      await sql(`INSERT INTO scope_selection (tenant_id, mapping_id, domain, included) VALUES ($1, $2, $3, true)`, [TENANT, mid, domain]);
      await sql(`INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state, first_activated_at) VALUES ($1, $2, $3, 'active', now())`, [TENANT, mid, domain]);
    }
  };
  await migration(WHOLE, DROPBOX);
  await migration(ROOTED, DROPBOX, { root: '/Clients/Ada' });
  await migration(INTO, DROPBOX, { root: '/Clients/Ada', into: 'From Dropbox' });
  await migration(LINKED, LINKED_DROPBOX, { signIn: 'her-own-sign-in' });
  await migration(TEST, DROPBOX, { marker: '[Ownpace-test]' });
  await migration(WITHDRAWN, DROPBOX, { withdrawnAt: '2026-12-30T10:00:00Z' });
  await migration(CLOUD_FILES, NEXTCLOUD, { name: 'The old Nextcloud' });
  await migration(DRIVE_FILES, DRIVE, { name: 'The old Drive' });
  await migration(UNNAMED, DROPBOX, { name: null });
  await migration(ANOTHERS, DROPBOX);
  await migration(INTO_BACKUP, DROPBOX, { to: TARGET_IN_A_FOLDER_BOX });
  await migration(PAPER, DROPBOX, { paper: 'markdown' });
  await migration(MAIL_ALONE, DRIVE, { copies: ['email'] });
  await connection(MICROSOFT, 'source', 'microsoft', { type: 'microsoft', user: 'ada@example.org' }, sealed({ refreshToken: 'a-microsoft-sign-in' }));
  await migration(OUTLOOK, MICROSOFT, { copies: DISCOVERY_DOMAINS });
  await sql('INSERT INTO tenant (id, name) VALUES ($1, $2)', [OTHER_TENANT, 'another organisation']);
  await sql(
    `INSERT INTO connection (id, tenant_id, role, kind, display_name, config, status, secret_ref)
     VALUES ($1, $2, 'source', 'dropbox', 'theirs', '{}'::jsonb, 'connected', $3)`,
    [OTHER_DROPBOX, OTHER_TENANT, sealed({ refreshToken: 'the-others-sign-in' })],
  );
  await sql(`UPDATE mailbox SET tenant_id = $1, connection_id = $2, primary_address = $3 WHERE id = $4`, [
    OTHER_TENANT,
    OTHER_DROPBOX,
    OTHER_ADDRESS,
    sourceBoxOf(ANOTHERS),
  ]);
}, 120_000);

afterAll(async () => {
  await driver.end?.();
  for (const name of ['GOOGLE_OAUTH_CLIENT_ID', 'GOOGLE_OAUTH_CLIENT_SECRET', 'DROPBOX_OAUTH_CLIENT_ID', 'DROPBOX_OAUTH_CLIENT_SECRET']) delete process.env[name];
});

/** One of each: a folder with somebody in it and somebody invited, a file shared by itself, and a link that anybody can open. */
const HOLDS: DropboxHolds = {
  folders: [[sharedFolder('/Clients/Ada'), sharedFolder('/Choir')]],
  folderMembers: {
    'sf:/Clients/Ada': [{ users: [user('bram@example.org', 'editor')], groups: [], invitees: [] }],
    'sf:/Choir': [{ users: [user('carla@example.org', 'viewer')], groups: [], invitees: [invitee('dirk@example.org', 'editor')] }],
  },
  tree: [
    [
      entry('folder', '/Clients'),
      entry('folder', '/Clients/Ada'),
      sharedFile('/Clients/Ada/Plan.pdf'),
      entry('folder', '/Choir'),
      entry('file', '/Choir/[Ownpace-test] Songs.pdf'),
    ],
  ],
  fileMembers: { 'id:/Clients/Ada/Plan.pdf': [{ users: [user('erik@example.org', 'viewer')], groups: [], invitees: [] }] },
  links: [[link('/Choir/[Ownpace-test] Songs.pdf')]],
};

let logged: string[] = [];
beforeEach(async () => {
  box = new FakeDropbox(HOLDS);
  h.box = box as unknown as { fetch: typeof fetch };
  h.drive = new FakeDrive([
    { id: 'f-work', name: 'Work', mimeType: DRIVE_FOLDER },
    { id: 'd-1', name: 'Budget.pdf', in: 'f-work', permissions: [reader('bram@example.org')] },
  ]);
  h.asked.length = 0;
  h.shared.length = 0;
  logged = [];
  for (const level of ['warn', 'error', 'info'] as const) {
    vi.spyOn(log, level).mockImplementation((...args: unknown[]) => void logged.push(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ')));
  }
  await sql('DELETE FROM share_grant');
  await sql(`DELETE FROM audit_log WHERE action = 'share.read'`);
  await sql(`UPDATE path_lifecycle SET state = 'active'`);
  await sql(`UPDATE mailbox_mapping SET status = 'active'`);
});
afterEach(() => vi.restoreAllMocks());

interface Answer {
  readonly open: number;
  readonly blindSpots: string[];
  readonly blindSpotsNl: string[];
  readonly notRead: NotRead[];
}
const rescan = async (mapping: string) =>
  (await request(app).post(`/api/migrations/${mapping}/sharing/rescan`).send({}).expect(200)).body as Answer;
const reportOf = async (mapping: string, lang: 'en' | 'nl' = 'en') =>
  (await request(app).get(`/api/permissions/report?mappingId=${mapping}&lang=${lang}`).expect(200)).text;
const savedFor = async (mapping: string) =>
  (await sql(`SELECT on_label, grantee, role, via_link FROM share_grant WHERE mapping_id = $1`, [mapping]))
    .map((r) => [r['on_label'], r['via_link'] ? 'a link' : r['grantee'], r['role']])
    .sort((a, b) => String(a).localeCompare(String(b)));
const switched = async (mapping: string) => {
  await sql(`UPDATE path_lifecycle SET state = 'cutover' WHERE mapping_id = $1`, [mapping]);
  await sql(`UPDATE mailbox_mapping SET status = 'cutover' WHERE id = $1`, [mapping]);
};

describe('the sharing of a Dropbox migration', () => {
  it('is read, with the sign-in a pass uses, and every kind of share is on the list', async () => {
    const answer = await rescan(WHOLE);

    expect(box.signIns[0]).toEqual({
      grant_type: 'refresh_token',
      refresh_token: 'the-accounts-sign-in',
      client_id: 'the-app-key',
      client_secret: 'the-app-secret',
    });
    expect(await savedFor(WHOLE)).toEqual([
      ['Choir', 'carla@example.org', 'viewer'],
      ['Choir', 'dirk@example.org', 'editor'],
      ['Choir/[Ownpace-test] Songs.pdf', 'a link', 'viewer'],
      ['Clients/Ada', 'bram@example.org', 'editor'],
      ['Clients/Ada/Plan.pdf', 'erik@example.org', 'viewer'],
    ]);
    expect(answer.open).toBe(5);
  });

  it('says nothing of a mailbox or of calendars: this migration copies neither', async () => {
    expect((await rescan(WHOLE)).notRead).toEqual([]);
  });

  it('keeps no link’s address, in an answer, a row or the log', async () => {
    const answer = await rescan(WHOLE);
    const rows = await sql('SELECT * FROM share_grant');
    const list = (await request(app).get(`/api/migrations/${WHOLE}/sharing`).expect(200)).body as { grants: unknown[] };
    const report = await reportOf(WHOLE);
    expect(list.grants).toHaveLength(5);
    for (const kept of [JSON.stringify([answer, rows, list]), report, logged.join('\n')]) {
      expect(kept).not.toContain(KEY);
      expect(kept).not.toMatch(/dropbox\.com/);
    }
  });

  it('is in the report, which is headed by what the migration is called, and true in each of its parts', async () => {
    const report = await reportOf(WHOLE);
    expect(report).toContain('**Migration:** The old Dropbox');
    expect(report).toContain('| Choir | carla@example.org | viewer |');
    // What it does not copy stands apart, and not under what ends at the switch.
    expect(report.slice(report.indexOf('## Not part of this migration'))).toContain(
      '- This migration does not copy mail, so who else could open a mailbox was not read.\n' +
        '- This migration does not copy calendars, so who they are shared with was not read.',
    );
    expect(report).not.toMatch(/what was NOT read|stops working without warning/);
    expect(await reportOf(WHOLE, 'nl')).toContain("Deze migratie kopieert geen agenda's, dus met wie ze gedeeld zijn, is niet gelezen.");
    // One that nobody named is still told from another.
    expect(await reportOf(UNNAMED)).toContain(`**Migration:** ${UNNAMED.slice(0, 8)}`);
  });

  it('is read for an address that somebody asks for directly too, in their organisation alone', async () => {
    const { scanDrive, delegationReason } = await tenantInventoryScans(OTHER_TENANT, OTHER_ADDRESS);
    expect(await scanDrive()).toMatchObject({ kind: 'listed', grants: expect.arrayContaining([expect.objectContaining({ on: 'Choir' })]) as unknown });
    expect(box.signIns.map((s) => s['refresh_token'])).toEqual(['the-others-sign-in']);
    // That names no migration, so the mailbox is spoken of, and not in Microsoft's words.
    expect(delegationReason).toContain('who else could open this account or send mail from it is not read by Ownpace');
  });

  it('is of the one folder that the migration copies, where it copies one', async () => {
    await rescan(ROOTED);
    expect((await savedFor(ROOTED)).map(([on]) => on)).toEqual(['Clients/Ada', 'Clients/Ada/Plan.pdf']);
  });
});

/**
 * WHAT A READING SAID IS THERE ON THE NEXT VISIT (workplan 0052 T8). Somebody who shares nothing had read the list, and the steps
 * before the switch went on asking for it. And what is to be noted by hand stood on the page until they left it.
 */
describe('a later visit to the page', () => {
  const pageOf = async (mapping: string) => (await request(app).get(`/api/migrations/${mapping}/sharing`).expect(200)).body as { lastRead?: SharingReading; grants: unknown[] };
  /** Whether the steps before the switch still ask for the list. */
  const stillAskedFor = async (mapping: string) => {
    const { mappings } = (await request(app).get('/api/attention?all=true').expect(200)).body as { mappings: Array<{ mappingId: string; sharingNotRead?: true }> };
    return mappings.find(({ mappingId }) => mappingId === mapping)!.sharingNotRead === true;
  };

  it('of a Dropbox that shares nothing: it was read, and nobody is asked for the list again', async () => {
    box.holds = {};
    expect([await stillAskedFor(WHOLE), (await pageOf(WHOLE)).lastRead]).toEqual([true, undefined]);
    expect(await rescan(WHOLE)).toMatchObject({ open: 0, notRead: [] });
    expect(await pageOf(WHOLE)).toMatchObject({ grants: [], lastRead: { at: expect.stringMatching(/^\d{4}-/), kindsRead: 1, fromOthers: false, apartInTheirs: false, notRead: [] } });
    expect(await stillAskedFor(WHOLE)).toBe(false);
    // Each migration by itself.
    expect([await stillAskedFor(ROOTED), (await pageOf(ROOTED)).lastRead]).toEqual([true, undefined]);
    // Who asked, and what was read, without a name of anybody or anything.
    expect(await sql(`SELECT actor, detail FROM audit_log WHERE action = 'share.read'`)).toEqual([
      { actor: 'ada', detail: { mappingId: WHOLE, kindsRead: 1, found: 0, fromOthers: false, apartInTheirs: false, notRead: [] } },
    ]);
  });

  it('of an account that is not read at all: what to note by hand, in the tense of each switch', async () => {
    const { notRead } = await rescan(OUTLOOK);
    expect((await pageOf(OUTLOOK)).lastRead).toMatchObject({ kindsRead: 0, notRead });
    expect(await stillAskedFor(OUTLOOK)).toBe(false);
    await sql(`UPDATE path_lifecycle SET state = 'cutover' WHERE mapping_id = $1 AND domain = 'email'`, [OUTLOOK]);
    expect((await pageOf(OUTLOOK)).lastRead!.notRead.map(({ about, switched }) => [about, switched])).toEqual([
      ['mailbox', true],
      ['calendar', false],
      ['drive_item', false],
    ]);
  });

  it.each([
    ['may not be read yet', () => void (box.holds = { ...HOLDS, refuses: { 'sharing/list_folders': MISSING_SCOPE } })],
    ['is busy', () => void vi.spyOn(box, 'fetch').mockImplementation(async () => new Response('', { status: 503 }))],
  ])('of one that %s: the list is still one to ask for', async (_what, is) => {
    is();
    expect((await rescan(WHOLE)).notRead).toHaveLength(1);
    expect([await stillAskedFor(WHOLE), (await pageOf(WHOLE)).lastRead]).toEqual([true, undefined]);
  });
});

describe('a Dropbox that may not be read yet', () => {
  beforeEach(() => {
    box.holds = { ...HOLDS, refuses: { 'sharing/list_folders': MISSING_SCOPE } };
  });

  it('is said as that, in one line, with the account whose Reconnect can change it', async () => {
    const { notRead, open } = await rescan(WHOLE);
    expect(notRead).toEqual([
      { about: 'drive_item', en: DROPBOX_SHARING_TO_ALLOW.en, nl: DROPBOX_SHARING_TO_ALLOW.nl, switched: false, needs: 'permission', connectionId: DROPBOX },
    ]);
    expect(open).toBe(0);
    // And the report says why, in a whole sentence of its own.
    expect(await reportOf(WHOLE)).toMatch(/Dropbox/);
    expect(logged.join('\n')).not.toMatch(/example\.org/);
  });

  it('sends nobody to Accounts for a sign-in that somebody gave through a link: it has no Reconnect there', async () => {
    const { notRead } = await rescan(LINKED);
    expect(box.signIns[0]).toMatchObject({ refresh_token: 'her-own-sign-in' });
    expect(notRead).toEqual([
      {
        about: 'drive_item',
        en: 'Who you shared files and folders with in Dropbox.',
        nl: 'Met wie u bestanden en mappen deelde in Dropbox.',
        switched: false,
      },
    ]);
  });

  it('is in the past tense once the files have switched', async () => {
    await switched(WHOLE);
    expect((await rescan(WHOLE)).notRead).toMatchObject([{ needs: 'permission', switched: true }]);
  });
});

describe('a Dropbox that answers something else', () => {
  it('is one to try again, with its own words in the report and not on the page', async () => {
    box.holds = { ...HOLDS, refuses: { 'sharing/list_shared_links': { status: 500, body: 'the server had a bad day' } } };
    const { notRead, open } = await rescan(WHOLE);
    expect(notRead).toEqual([
      {
        about: 'drive_item',
        en: 'Who you shared files and folders with in Dropbox. It could not be read just now. Try again later.',
        nl: 'Met wie u bestanden en mappen deelde in Dropbox. Het lezen lukte nu niet. Probeer het later opnieuw.',
        switched: false,
      },
    ]);
    // The folders were read before it answered so. A part of the list is no list (hard rule 9).
    expect(open).toBe(0);
    expect(await savedFor(WHOLE)).toEqual([]);
    expect(await reportOf(WHOLE)).toContain('the server had a bad day');
  });

  it('is one to connect again where its sign-in was taken back, and nothing to try later', async () => {
    vi.spyOn(box, 'fetch').mockImplementation(async () => Response.json({ error: 'invalid_grant' }, { status: 400 }));
    const ended = 'The connection to this account has expired, so who you share with was not read.';
    expect((await rescan(WHOLE)).notRead).toEqual([
      {
        about: 'drive_item',
        en: `${ended} On the Accounts page, press Reconnect or Replace credentials, whichever its row shows. Then read it again here.`,
        nl:
          'De verbinding met dit account is verlopen, dus met wie u deelt is niet gelezen. Ga naar de pagina Accounts en druk daar op ' +
          'Opnieuw verbinden of Inloggegevens vervangen, welke van de twee er bij dit account staat. Lees het hier daarna opnieuw in.',
        switched: false,
        needs: 'signIn',
        connectionId: DROPBOX,
      },
    ]);
    // Somebody else signed in there, through a link: the page Accounts has no button for it.
    const [linked] = (await rescan(LINKED)).notRead;
    expect(linked).toMatchObject({ needs: 'signIn', en: `${ended} Whoever signed in there has to do that once more.` });
    expect(linked).not.toHaveProperty('connectionId');
    expect(await reportOf(WHOLE)).toContain('invalid_grant');
  });

  it('is one whose folder is gone, where the one that it copied has another name since', async () => {
    const gone = { error_summary: 'path/not_found/', error: { '.tag': 'path', path: { '.tag': 'not_found' } } };
    box.holds = { ...HOLDS, refuses: { 'files/list_folder': { status: 409, body: JSON.stringify(gone) } } };
    expect((await rescan(ROOTED)).notRead).toMatchObject([
      {
        en: 'Who you shared files and folders with in Dropbox. The folder that this migration copies is no longer there.',
        nl: 'Met wie u bestanden en mappen deelde in Dropbox. De map die deze migratie kopieert, staat daar niet meer.',
      },
    ]);
  });

  it('is said in Dropbox’s own words for anything else, on the page too', async () => {
    box.holds = { ...HOLDS, refuses: { 'sharing/list_folders': { status: 403, body: 'this team does not allow it' } } };
    const [line] = (await rescan(WHOLE)).notRead;
    expect(line!.en).toMatch(/^Who you shared files and folders with in Dropbox\. The answer was: .*this team does not allow it/);
    expect(line!.nl).toMatch(/^Met wie u bestanden en mappen deelde in Dropbox\. Het antwoord was: .*this team does not allow it/);
    expect(`${line!.en} ${line!.nl}`).not.toMatch(/later/);
  });
});

describe('what was stored without an address, from another provider', () => {
  it('a Nextcloud’s files are read', async () => {
    expect((await rescan(CLOUD_FILES)).notRead).toEqual([]);
    expect(await savedFor(CLOUD_FILES)).toEqual([['Choir', 'bram', 'reader']]);
    expect(await reportOf(CLOUD_FILES)).toContain('**Migration:** The old Nextcloud');
  });

  it('a Google Drive’s files are read', async () => {
    expect((await rescan(DRIVE_FILES)).notRead).toEqual([]);
    expect(await savedFor(DRIVE_FILES)).toEqual([['Work/Budget.pdf', 'bram@example.org', 'reader']]);
    expect(await reportOf(DRIVE_FILES)).toContain('**Migration:** The old Drive');
  });
});

describe('an account that Ownpace reads no sharing of', () => {
  it('is told in one line for each thing that is copied, and each in the tense of its own switch', async () => {
    await sql(`UPDATE path_lifecycle SET state = 'cutover' WHERE mapping_id = $1 AND domain = 'email'`, [OUTLOOK]);
    expect((await rescan(OUTLOOK)).notRead).toEqual([
      {
        about: 'mailbox',
        en: "Who else could open your mailbox or send from it. Outlook's settings say so.",
        nl: 'Wie uw postvak nog meer kon openen of eruit kon verzenden. Dat staat in de instellingen van Outlook.',
        switched: true,
      },
      {
        about: 'calendar',
        en: "Who you shared each calendar with. Outlook's settings say so.",
        nl: 'Met wie u elke agenda deelde. Dat staat in de instellingen van Outlook.',
        switched: false,
      },
      {
        about: 'drive_item',
        en: 'Who you shared files and folders with in OneDrive.',
        nl: 'Met wie u bestanden en mappen deelde in OneDrive.',
        switched: false,
      },
    ]);
  });

  it('and whoever still reads the long sentences finds them where they were', async () => {
    const { blindSpots, blindSpotsNl } = await rescan(OUTLOOK);
    expect([blindSpots.length, blindSpotsNl.length]).toEqual([3, 3]);
  });
});

describe('what was so before, and stays so', () => {
  it('a migration whose permission was withdrawn reads nothing, and says that', async () => {
    const { notRead } = await rescan(WITHDRAWN);
    expect(box.signIns).toEqual([]);
    expect(box.calls).toEqual([]);
    expect(await savedFor(WITHDRAWN)).toEqual([]);
    expect(notRead).toEqual([
      {
        about: 'drive_item',
        en: 'Who you shared files and folders with in Dropbox. The permission to read it was withdrawn.',
        nl: 'Met wie u bestanden en mappen deelde in Dropbox. De toestemming om dat te lezen is ingetrokken.',
        switched: false,
      },
    ]);
    const report = await reportOf(WITHDRAWN);
    expect(report).toContain('withdrew their permission on 2026-12-30');
    // Said once, of the files: it copies no calendars, and nobody withdrew those.
    expect(report.split('withdrew their permission')).toHaveLength(2);
    expect(report).toContain('- This migration does not copy calendars, so who they are shared with was not read.');
  });

  it('a test migration keeps what its marker selects, and not one name from beside it', async () => {
    await rescan(TEST);
    expect(await savedFor(TEST)).toEqual([['Choir/[Ownpace-test] Songs.pdf', 'a link', 'viewer']]);
    const report = await reportOf(TEST);
    for (const name of ['carla', 'dirk', 'bram', 'erik', 'Plan.pdf']) expect(report).not.toContain(name);
  });

  it('one whose old account is another organisation’s is refused at both doors, and nothing is read', async () => {
    const answers = [
      await request(app).post(`/api/migrations/${ANOTHERS}/sharing/rescan`).send({}),
      await request(app).get(`/api/permissions/report?mappingId=${ANOTHERS}`),
    ];
    for (const { status, body, text } of answers) {
      expect([status, body.error]).toEqual([409, 'address_unstated']);
      expect(body.message).toContain('does not record which mailbox it reads');
      expect(text).not.toContain(OTHER_ADDRESS);
    }
    expect(box.signIns, 'another organisation’s Dropbox was signed in to').toEqual([]);
    expect(h.asked).toEqual([]);
    expect(await savedFor(ANOTHERS)).toEqual([]);
  });

  it('a migration that is not there is not found, at both doors', async () => {
    const nowhere = id(99);
    await request(app).post(`/api/migrations/${nowhere}/sharing/rescan`).send({}).expect(404);
    const report = await request(app).get(`/api/permissions/report?mappingId=${nowhere}`).expect(404);
    expect(report.body).toMatchObject({ error: 'migration_not_found' });
    expect(box.calls).toEqual([]);
  });
});

/**
 * A PRESS SHARES THE COPY OF THAT VERY THING, OR NOTHING (workplan 0055 T6). The
 * row says where a thing stands in the old account. In the new one it may stand
 * elsewhere, and something else may well have its name there. So our books say
 * whether its copy is there, and where.
 */
describe('a share made again', () => {
  interface Row {
    readonly id: string;
    readonly onLabel: string;
    readonly grantee?: string;
    readonly role: string;
    readonly state: string;
  }
  const rowsOf = async (mapping: string) =>
    ((await request(app).get(`/api/migrations/${mapping}/sharing`).expect(200)).body as { grants: Row[] }).grants;
  const press = async (mapping: string, on: string, person: string) => {
    const row = (await rowsOf(mapping)).find((g) => g.onLabel === on && g.grantee === person);
    return request(app).post(`/api/migrations/${mapping}/sharing/${row?.id ?? 'no such row'}/decision`).send({ action: 'apply' });
  };
  const read = async (mapping: string) => {
    await switched(mapping);
    return rescan(mapping);
  };
  /** A file in our books: its name in what the migration copies, and how it fared. */
  const copied = async (mapping: string, name: string, over: { status?: string; at?: string; taken?: string; number?: string } = {}) => {
    await sql(
      `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status, target_ref, source_ref_href)
       VALUES ($1, $2, 'file', '', $3, $4, $5, $6::jsonb, $7)`,
      [
        TENANT,
        mapping,
        name,
        fileNaturalKeyHash(name),
        over.status ?? 'copied',
        JSON.stringify({ id: over.at ?? name, ...(over.taken === undefined ? {} : { taken: over.taken }) }),
        over.number ?? null,
      ],
    );
  };
  const paths = () => h.shared.map(({ path }) => path);
  const saysNoCopy = { message: NO_COPY_OF_IT_THERE.en, messageNl: NO_COPY_OF_IT_THERE.nl };
  beforeEach(async () => {
    await sql('DELETE FROM item');
  });

  it('is on the same path where the whole Dropbox was copied, for a file and for a folder', async () => {
    await read(WHOLE);
    await copied(WHOLE, 'Clients/Ada/Plan.pdf');
    expect((await press(WHOLE, 'Clients/Ada/Plan.pdf', 'erik@example.org')).status).toBe(200);
    expect((await press(WHOLE, 'Clients/Ada', 'bram@example.org')).status).toBe(200);
    expect(h.shared).toMatchObject([
      { path: '/Clients/Ada/Plan.pdf', shareWith: 'erik@example.org', permissions: '1' },
      { path: '/Clients/Ada', shareWith: 'bram@example.org', permissions: '15' },
    ]);
  });

  it('is without the folder that the migration began at, and in the one it copied into', async () => {
    for (const mapping of [ROOTED, INTO]) {
      await read(mapping);
      await copied(mapping, 'Plan.pdf');
      expect((await press(mapping, 'Clients/Ada/Plan.pdf', 'erik@example.org')).status).toBe(200);
    }
    expect(paths()).toEqual(['/Plan.pdf', '/From Dropbox/Plan.pdf']);
  });

  it('is refused for the folder that the migration began at, in both languages, also where it copied into a folder', async () => {
    for (const mapping of [ROOTED, INTO]) {
      await read(mapping);
      await copied(mapping, 'Plan.pdf');
      const refused = await press(mapping, 'Clients/Ada', 'bram@example.org');
      expect(refused.status).toBe(409);
      expect(refused.body).toMatchObject({ message: NO_FOLDER_OF_ITS_OWN_THERE.en, messageNl: NO_FOLDER_OF_ITS_OWN_THERE.nl });
    }
    expect(paths(), 'a folder that can hold more than this was shared').toEqual([]);
  });

  it.each([
    ['another file had its name there', { status: 'adopted', taken: '"6a4f"' }],
    ['it could not be copied', { status: 'failed' }],
    ['it was left behind', { status: 'left_behind' }],
    ['its copy was removed', { status: 'tombstoned' }],
  ])('is refused, in both languages, where %s', async (_why, how) => {
    await read(WHOLE);
    await copied(WHOLE, 'Clients/Ada/Plan.pdf', how);
    for (const [on, person] of [['Clients/Ada/Plan.pdf', 'erik@example.org'], ['Clients/Ada', 'bram@example.org']] as const) {
      const refused = await press(WHOLE, on, person);
      expect([refused.status, refused.body]).toEqual([409, expect.objectContaining(saysNoCopy)]);
    }
    expect(paths(), 'something that was never theirs was shared').toEqual([]);
  });

  it('is where the copy stands, which keeps its old name when the old account renames it after the switch', async () => {
    await read(WHOLE);
    await copied(WHOLE, 'Clients/Ada/Plan.pdf', { at: 'Clients/Ada/Plan of 2026.pdf' });
    await press(WHOLE, 'Clients/Ada/Plan.pdf', 'erik@example.org');
    expect(paths()).toEqual(['/Clients/Ada/Plan of 2026.pdf']);
  });

  it('is in the folder that the new account’s own address ends in', async () => {
    await read(INTO_BACKUP);
    await copied(INTO_BACKUP, 'Choir/Songs.pdf');
    await press(INTO_BACKUP, 'Choir', 'carla@example.org');
    expect(paths()).toEqual(['/Backup/Choir']);
  });

  it('is of a Google Drive’s file in its folder, and not of what has its bare name at the top', async () => {
    await read(DRIVE_FILES);
    await copied(DRIVE_FILES, 'Work/Budget.pdf');
    await copied(DRIVE_FILES, 'Budget.pdf');
    await press(DRIVE_FILES, 'Work/Budget.pdf', 'bram@example.org');
    expect(paths()).toEqual(['/Work/Budget.pdf']);
  });

  it('is not of a Google Drive’s row from an earlier version, whose bare name can be another file’s: it is read again first', async () => {
    await switched(DRIVE_FILES);
    await copied(DRIVE_FILES, 'Budget.pdf');
    await copied(DRIVE_FILES, 'Work/Budget.pdf');
    await sql(
      `INSERT INTO share_grant (tenant_id, mapping_id, grant_hash, subject, on_label, grantee, role, via_link, raw, verdict, verdict_target, state, item_key, parent_key, is_container)
       VALUES ($1, $2, 'of-alpha-60', 'drive_item', 'Budget.pdf', 'bram@example.org', 'reader', false, '{"fileId":"d-1","type":"user","role":"reader"}', 'clean', 'a Nextcloud share, read-only', 'open', 'd-1', 'f-work', false)`,
      [TENANT, DRIVE_FILES],
    );
    const refused = await press(DRIVE_FILES, 'Budget.pdf', 'bram@example.org');
    expect([refused.status, refused.body]).toEqual([409, expect.objectContaining({ message: READ_THIS_LIST_AGAIN.en, messageNl: READ_THIS_LIST_AGAIN.nl })]);
    expect(paths(), 'another file of that name was shared').toEqual([]);
    await rescan(DRIVE_FILES);
    expect((await rowsOf(DRIVE_FILES)).map((r) => r.onLabel)).toEqual(['Work/Budget.pdf']);
    expect((await press(DRIVE_FILES, 'Work/Budget.pdf', 'bram@example.org')).status).toBe(200);
    expect(paths()).toEqual(['/Work/Budget.pdf']);
  });

  it('is of a Paper document under the name that its copy has', async () => {
    box.holds = {
      tree: [[entry('folder', '/Choir'), sharedFile('/Choir/Notes.paper', { is_downloadable: false, export_info: { export_as: 'html', export_options: ['html', 'markdown'] } })]],
      fileMembers: { 'id:/Choir/Notes.paper': [{ users: [user('carla@example.org', 'editor')], groups: [], invitees: [] }] },
    };
    await read(PAPER);
    await copied(PAPER, 'Choir/Notes.paper.md');
    await press(PAPER, 'Choir/Notes.paper.md', 'carla@example.org');
    expect(paths()).toEqual(['/Choir/Notes.paper.md']);
  });

  it('by one press for all is held to the same: what has no copy waits, and says why', async () => {
    await read(WHOLE);
    await copied(WHOLE, 'Choir/Songs.pdf');
    const { body } = await request(app).post(`/api/migrations/${WHOLE}/sharing/apply-all`).send({}).expect(200);
    expect(paths()).toEqual(['/Choir', '/Choir']);
    expect(body.refused.map((r: { on: string; reasonNl?: string }) => [r.on, r.reasonNl]).sort()).toEqual([
      ['Clients/Ada', NO_COPY_OF_IT_THERE.nl],
      ['Clients/Ada/Plan.pdf', NO_COPY_OF_IT_THERE.nl],
    ]);
  });

  it('is not with an account name that nobody looked at: in the new account somebody else can have it', async () => {
    await read(CLOUD_FILES);
    await copied(CLOUD_FILES, 'Choir/Songs.pdf');
    const { body } = await request(app).post(`/api/migrations/${CLOUD_FILES}/sharing/apply-all`).send({}).expect(200);
    expect(h.shared).toEqual([]);
    expect(body.refused).toMatchObject([{ on: 'Choir', reason: A_NAME_IS_NO_ADDRESS.en, reasonNl: A_NAME_IS_NO_ADDRESS.nl }]);
    // On its own row a person sees the name, and confirms it or types another.
    const [row] = await rowsOf(CLOUD_FILES);
    await request(app).post(`/api/migrations/${CLOUD_FILES}/sharing/${row!.id}/decision`).send({ action: 'apply', grantee: 'bram' }).expect(200);
    expect(h.shared).toMatchObject([{ path: '/Choir', shareWith: 'bram' }]);
  });

  /** The old account gives every file a number, the list and our books keep it, and a name can go to another file. */
  it('is of that very file, and not of another one that has its name since', async () => {
    box.holds = {
      ...HOLDS,
      tree: [[entry('folder', '/Clients'), entry('folder', '/Clients/Ada'), sharedFile('/Clients/Ada/Plan.pdf', { id: 'id:eriks' }), entry('folder', '/Choir')]],
      fileMembers: { 'id:eriks': [{ users: [user('erik@example.org', 'viewer')], groups: [], invitees: [] }] },
    };
    for (const [mapping, on, person, number] of [
      [WHOLE, 'Clients/Ada/Plan.pdf', 'erik@example.org', 'id:eriks'],
      [DRIVE_FILES, 'Work/Budget.pdf', 'bram@example.org', 'd-1'],
    ] as const) {
      await read(mapping);
      await copied(mapping, on, { number: 'another-number' });
      const refused = await press(mapping, on, person);
      expect([refused.status, refused.body]).toEqual([409, expect.objectContaining({ message: ANOTHER_FILE_HAS_THIS_NAME.en, messageNl: ANOTHER_FILE_HAS_THIS_NAME.nl })]);
      expect(paths(), 'a file that was never theirs was shared').toEqual([]);
      await sql('UPDATE item SET source_ref_href = $1 WHERE mapping_id = $2', [number, mapping]);
      expect((await press(mapping, on, person)).status).toBe(200);
      expect(paths()).toEqual([`/${on}`]);
      h.shared.length = 0;
    }
  });

  it('is not of a folder that was renamed after the switch, nor of one that got its old name: its copies stand there together', async () => {
    await read(WHOLE);
    await copied(WHOLE, 'Choir/Songs.pdf', { at: 'The old choir/Songs.pdf' });
    await copied(WHOLE, 'Clients/Board only.pdf', { at: 'Clients/Ada/Board only.pdf' });
    await copied(WHOLE, 'Clients/Ada/Plan.pdf');
    for (const [on, person, said] of [
      ['Choir', 'carla@example.org', NO_COPY_OF_IT_THERE],
      ['Clients/Ada', 'bram@example.org', THIS_FOLDER_HOLDS_OTHER_FILES],
    ] as const) {
      const refused = await press(WHOLE, on, person);
      expect([refused.status, refused.body], on).toEqual([409, expect.objectContaining({ message: said.en, messageNl: said.nl })]);
    }
    expect(paths()).toEqual([]);
  });

  /** What a person reads who pressed. Most of it came in English alone. */
  it('is refused in both languages, whichever press it was and whatever refused it', async () => {
    const said = async (door: string, body: object) => {
      const { status, body: answer } = await request(app).post(`/api/migrations/${WHOLE}/sharing/${door}`).send(body);
      expect([answer.message, answer.messageNl], answer.error).toEqual([expect.stringMatching(/\w/), expect.stringMatching(/\w/)]);
      expect(answer.messageNl).not.toBe(answer.message);
      return [status, answer.error];
    };
    /** And the list says beforehand what waits, so that the page offers no such press (workplan 0052 T10). */
    const waiting = async () => (await request(app).get(`/api/migrations/${WHOLE}/sharing`).expect(200)).body.beforeCutover;
    await rescan(WHOLE);
    const { id: choir } = (await rowsOf(WHOLE)).find((r) => r.onLabel === 'Choir')!;
    const toShare = { action: 'apply' };
    expect(await waiting()).toEqual(['drive_item']);
    expect(await said(`${choir}/decision`, toShare)).toEqual([409, 'not_cut_over']);
    expect(await said('apply-all', {})).toEqual([409, 'not_cut_over']);
    expect(await said('apply-folder', { parentKey: '/gone', confirmed: {} })).toEqual([404, 'no_such_folder']);
    // A row that a reading took away while the page was open.
    expect(await said(`${id(98)}/decision`, toShare)).toEqual([404, 'share_not_found']);
    await switched(WHOLE);
    expect(await waiting()).toEqual([]);
    await sql(`UPDATE connection SET kind = 'webdav', config = '{"url":"https://dav.example.org/files/"}'::jsonb WHERE id = $1`, [TARGET]);
    try {
      expect(await said(`${choir}/decision`, toShare)).toEqual([409, 'no_share_api']);
    } finally {
      await sql(`UPDATE connection SET kind = 'nextcloud', config = '{"url":"https://new.example.org/remote.php/dav"}'::jsonb WHERE id = $1`, [TARGET]);
    }
    await sql(`UPDATE share_grant SET state = 'skipped', decided_by = 'ada', decided_at = now() WHERE id = $1`, [choir]);
    expect(await said(`${choir}/decision`, toShare)).toEqual([409, 'already_settled']);
  });

  it('is not offered for somebody whose access was taken back, once the old account was read again before the switch', async () => {
    await rescan(WHOLE);
    await sql(`UPDATE share_grant SET state = 'skipped', decided_by = 'ada', decided_at = now() WHERE on_label = 'Choir' AND grantee = 'carla@example.org'`);
    box.holds = {
      ...HOLDS,
      folderMembers: { 'sf:/Clients/Ada': [{ users: [], groups: [], invitees: [] }], 'sf:/Choir': [{ users: [], groups: [], invitees: [invitee('dirk@example.org', 'editor')] }] },
    };
    expect((await rescan(WHOLE)).open).toBe(3);
    const left = (await rowsOf(WHOLE)).map(({ onLabel, grantee = 'a link', state }) => [onLabel, grantee, state]);
    expect(left).not.toContainEqual(['Clients/Ada', 'bram@example.org', 'open']);
    // What somebody answered stays answered, whatever the old account says now.
    expect(left).toContainEqual(['Choir', 'carla@example.org', 'skipped']);
    // And a reading that failed takes nothing away.
    box.holds = { ...HOLDS, refuses: { 'sharing/list_shared_links': { status: 500, body: '' } } };
    await rescan(WHOLE);
    expect(await rowsOf(WHOLE)).toHaveLength(left.length);
  });

  /** That is when people clear it out, and nobody would know any more who had what. */
  it('stays on offer after the switch, whatever is gone in the old account, and the list only gets longer', async () => {
    await rescan(WHOLE);
    const before = (await rowsOf(WHOLE)).map(({ onLabel, grantee }) => `${onLabel}: ${grantee ?? 'a link'}`);
    expect(before).toHaveLength(5);
    // The switch comes while the old account is being read, so it is asked when the list is written.
    const asked = box.fetch.bind(box);
    const answers = vi.spyOn(box, 'fetch').mockImplementationOnce(async (...args: Parameters<typeof box.fetch>) => {
      await switched(WHOLE);
      return asked(...args);
    });
    box.holds = {
      folders: [[sharedFolder('/Family')]],
      folderMembers: { 'sf:/Family': [{ users: [user('gerda@example.org', 'viewer')], groups: [], invitees: [] }] },
      tree: [[entry('folder', '/Family')]],
    };
    await rescan(WHOLE);
    expect(answers).toHaveBeenCalled();
    expect((await rowsOf(WHOLE)).map(({ onLabel, grantee }) => `${onLabel}: ${grantee ?? 'a link'}`).sort()).toEqual([...before, 'Family: gerda@example.org'].sort());
  });

  /** People clear out the old account after the switch, and then it no longer describes what was copied. */
  describe('after the switch, with the old account half cleared out', () => {
    const notInherited = { access_inheritance: { '.tag': 'no_inherit' } };
    const practice = (...folders: ReturnType<typeof sharedFolder>[]): DropboxHolds => ({
      folders: [[sharedFolder('/Practice'), ...folders]],
      folderMembers: { 'sf:/Practice': [{ users: [user('bram@example.org', 'editor')], groups: [], invitees: [] }] },
      tree: [[entry('folder', '/Practice'), entry('file', '/Practice/Rota.xlsx')]],
    });
    const pressAll = async (mapping: string) => {
      for (const { onLabel, grantee } of await rowsOf(mapping)) await press(mapping, onLabel, grantee!);
      return h.shared.map(({ path, shareWith }) => [path, shareWith]);
    };
    const said = async (mapping: string) => (await rowsOf(mapping)).map(({ onLabel, role, state }) => `${onLabel}, ${role}: ${state}`);

    it.each(['open', 'done_manual'])('a folder that somebody had a part of stays marked as that, though the other part is gone there (its row: %s)', async (state) => {
      box.holds = practice(sharedFolder('/Practice/Salaries', notInherited));
      for (const name of ['Practice/Rota.xlsx', 'Practice/Salaries/2026.xlsx']) await copied(WHOLE, name);
      await rescan(WHOLE);
      await switched(WHOLE);
      if (state !== 'open') await sql(`UPDATE share_grant SET state = $1, decided_by = 'ada', decided_at = now() WHERE mapping_id = $2`, [state, WHOLE]);
      box.holds = practice();
      await rescan(WHOLE);
      await rescan(WHOLE);
      expect(await said(WHOLE)).toEqual([`Practice, editor (not all of it): ${state}`]);
      // The copy of Salaries is in the new account still.
      expect(await pressAll(WHOLE)).toEqual([]);
    });

    it('one of two Drive folders of one name stays marked as that, though the other one is gone there', async () => {
      const photos = (...more: ConstructorParameters<typeof FakeDrive>[0]) =>
        new FakeDrive([{ id: 'f-1', name: 'Photos', mimeType: DRIVE_FOLDER, permissions: [reader('bram@example.org')] }, ...more]);
      h.drive = photos({ id: 'f-2', name: 'Photos', mimeType: DRIVE_FOLDER });
      for (const name of ['Photos/Choir.jpg', 'Photos/Passport.jpg']) await copied(DRIVE_FILES, name);
      await rescan(DRIVE_FILES);
      await switched(DRIVE_FILES);
      h.drive = photos();
      await rescan(DRIVE_FILES);
      expect(await said(DRIVE_FILES)).toEqual(['Photos, reader (two of this name): open']);
      expect(await pressAll(DRIVE_FILES)).toEqual([]);
    });

    it('a Drive folder that was put away in another one keeps the name that its copy has, and can be shared', async () => {
      const choir = (at?: string) =>
        new FakeDrive([
          { id: 'f-old', name: 'To delete', mimeType: DRIVE_FOLDER },
          { id: 'f-1', name: 'Choir', mimeType: DRIVE_FOLDER, ...(at === undefined ? {} : { in: at }), permissions: [reader('bram@example.org')] },
        ]);
      h.drive = choir();
      await copied(DRIVE_FILES, 'Choir/Songs.pdf');
      await rescan(DRIVE_FILES);
      // Before the switch the row goes along with the folder.
      h.drive = choir('f-old');
      await rescan(DRIVE_FILES);
      expect(await said(DRIVE_FILES)).toEqual(['To delete/Choir, reader: open']);
      h.drive = choir();
      await rescan(DRIVE_FILES);
      await switched(DRIVE_FILES);
      h.drive = choir('f-old');
      await rescan(DRIVE_FILES);
      expect(await said(DRIVE_FILES)).toEqual(['Choir, reader: open']);
      expect(await pressAll(DRIVE_FILES)).toEqual([['/Choir', 'bram@example.org']]);
    });

    it('and a bare name of an earlier release gets its path all the same, for without that nothing can be pressed', async () => {
      await sql(
        `INSERT INTO share_grant (tenant_id, mapping_id, grant_hash, subject, on_label, grantee, role, via_link, raw, verdict, verdict_target, state, item_key, is_container)
         VALUES ($1, $2, 'of-alpha-60', 'drive_item', 'Budget.pdf', 'bram@example.org', 'reader', false, '{"fileId":"d-1"}', 'clean', 'a Nextcloud share to read', 'open', 'd-1', false)`,
        [TENANT, DRIVE_FILES],
      );
      await switched(DRIVE_FILES);
      await rescan(DRIVE_FILES);
      expect(await said(DRIVE_FILES)).toEqual(['Work/Budget.pdf, reader: open']);
    });
  });

  it('is not offered for a kind that the migration does not copy, which an earlier release listed', async () => {
    await sql(
      `INSERT INTO share_grant (tenant_id, mapping_id, grant_hash, subject, on_label, grantee, role, via_link, raw, verdict, verdict_target, state)
       VALUES ($1, $2, 'of-alpha-60', 'drive_item', 'Budget', 'bram@example.org', 'writer', false, '{}', 'clean', 'a Nextcloud share with edit permission', 'open')`,
      [TENANT, MAIL_ALONE],
    );
    await rescan(MAIL_ALONE);
    expect(await rowsOf(MAIL_ALONE)).toEqual([]);
  });
});
