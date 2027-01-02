// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHO A DROPBOX IS SHARED WITH, READ FOR A MAPPING THAT STATES NO ADDRESS
 * (workplan 0055 T6; the owner, 2027-01-01), on the appliance: the managed
 * edition's rules (`apps/api/src/routes/a-dropbox-read-without-an-address.unit.test.ts`),
 * on the real appliance on PGlite, with a Dropbox and a Nextcloud on this machine.
 *
 * What is the appliance's own: its sign-ins stand in the environment and its
 * settings in the mapping file, so there is no page Accounts to send anybody
 * to. And the refusal it had was wider. A Dropbox, a Box and a Google Drive
 * state no mailbox and were refused, and so was a Microsoft source that reads
 * the one who signed in, although only its calendars and files are asked by
 * address. It is said there now, and the rest is read.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pgliteDriver } from '@openmig/ledger';
import {
  DROPBOX_SHARING_TO_ALLOW_ON_THE_APPLIANCE,
  ANOTHER_FILE_HAS_THIS_NAME,
  NO_COPY_OF_IT_THERE,
  NO_FOLDER_OF_ITS_OWN_THERE,
  SHARING_NEEDS_AN_ADDRESS,
  fileNaturalKeyHash,
  type NotRead,
  type SharingReading,
} from '@openmig/shared';
import {
  FakeDropbox,
  KEY,
  MISSING_SCOPE,
  entry,
  link,
  sharedFile,
  sharedFolder,
  user,
  type DropboxHolds,
} from '../../../packages/connectors/src/__testing__/dropbox-fake.ts';
import { mappingSeed, uuidFromString } from './config-dir.ts';

const h = vi.hoisted(() => ({
  box: undefined as unknown as { fetch: typeof fetch },
  /** What a provider other than Dropbox was asked. */
  asked: [] as string[],
}));
vi.mock('@openmig/shared/tls-floor', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@openmig/shared/tls-floor')>()),
  flooredFetch: async (input: string, init?: RequestInit) => {
    if (new URL(input).host === 'api.dropboxapi.com') return h.box.fetch(input, init);
    h.asked.push(input);
    return new Response('nothing of this is on this machine', { status: 503 });
  },
}));
// A Google Drive: the real source, over one that answers as Google does.
vi.mock('@openmig/orchestration/drive-source-factory', async (importOriginal) => {
  const { GoogleDriveSource } = await import('@openmig/connectors');
  const { DRIVE_FOLDER, FakeDrive, reader } = await import('../../../packages/connectors/src/__testing__/drive-fake.ts');
  const drive = new FakeDrive([
    { id: 'f-work', name: 'Work', mimeType: DRIVE_FOLDER },
    { id: 'd-1', name: 'Budget.pdf', in: 'f-work', permissions: [reader('bram@example.org')] },
  ]);
  return {
    ...(await importOriginal<typeof import('@openmig/orchestration/drive-source-factory')>()),
    buildGoogleDriveSourceFrom: () => new GoogleDriveSource(drive.transport, { baseUrl: 'https://drive.example.test/v3' }),
  };
});

const { start } = await import('./index.ts');

// UUID family 0055f700-…, unused elsewhere in the repo.
const id = (n: number) => `0055f700-e29b-41d4-a716-4466554400${String(n).padStart(2, '0')}`;
const TENANT = id(1);
/** The whole Dropbox; one folder of it; a Google Drive; a Box; and the calendars and files of whoever signed in at Microsoft. */
const [WHOLE, ROOTED, DRIVE, BOX, OF_ME] = [id(31), id(32), id(33), id(34), id(35)] as [string, string, string, string, string];

const tempDirs: string[] = [];
function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

/** The new Nextcloud: nobody has an account there by an address, and every share is made. */
const shared: Array<Record<string, string>> = [];
let site: http.Server;
let origin = '';

/** One of each: a folder with somebody in it, a file shared by itself, and a link that anybody can open. */
const HOLDS: DropboxHolds = {
  folders: [[sharedFolder('/Clients/Ada')]],
  folderMembers: { 'sf:/Clients/Ada': [{ users: [user('bram@example.org', 'editor')], groups: [], invitees: [] }] },
  tree: [[entry('folder', '/Clients'), entry('folder', '/Clients/Ada'), sharedFile('/Clients/Ada/Plan.pdf'), entry('file', '/Songs.pdf')]],
  fileMembers: { 'id:/Clients/Ada/Plan.pdf': [{ users: [user('erik@example.org', 'viewer')], groups: [], invitees: [] }] },
  links: [[link('/Songs.pdf')]],
};
let box: FakeDropbox;
let cfg = '';
let dataDir = '';
let handle: Awaited<ReturnType<typeof start>>;

const boot = async () => {
  handle = await start({ persistence: 'pglite', pgliteDataDir: dataDir, configDir: cfg, port: 0, host: '127.0.0.1' });
};
const at = (path: string) => `http://127.0.0.1:${handle.port}${path}`;
const ask = async (path: string, body?: object) => {
  const res = await fetch(at(path), {
    method: body ? 'POST' : 'GET',
    ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  });
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
};
const rescan = async (mapping: string) => {
  const { status, body } = await ask(`/mappings/${mapping}/sharing/rescan`, {});
  expect(status, JSON.stringify(body)).toBe(200);
  return body as unknown as { open: number; blindSpots: string[]; blindSpotsNl: string[]; notRead: NotRead[] };
};
const reportOf = async (mapping: string, lang: 'en' | 'nl' = 'en') => {
  const res = await fetch(at(`/permissions/report?mappingId=${mapping}&lang=${lang}`));
  expect(res.status).toBe(200);
  return res.text();
};
interface Row {
  readonly id: string;
  readonly onLabel: string;
  readonly grantee?: string;
  readonly role: string;
}
const rowsOf = async (mapping: string) => (await ask(`/mappings/${mapping}/sharing`)).body['grants'] as Row[];

beforeAll(async () => {
  for (const [name, value] of Object.entries({
    OWNPACE_TEST_NEW_CLOUD: 'not-a-real-password',
    DROPBOX_APP_KEY: 'the-app-key',
    DROPBOX_APP_SECRET: 'the-app-secret',
    DROPBOX_REFRESH_TOKEN: 'the-sign-in',
    GOOGLE_CLIENT_ID: 'a-google-client',
    GOOGLE_CLIENT_SECRET: 'a-google-secret',
    GOOGLE_REFRESH_TOKEN: 'a-drive-sign-in',
    OAUTH2_CLIENT_ID: 'a-microsoft-client',
    OAUTH2_CLIENT_SECRET: 'a-microsoft-secret',
    GRAPH_FILES_READ_CONSENTED: 'true',
  })) {
    vi.stubEnv(name, value);
  }
  site = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk: Buffer) => (body += chunk.toString()));
    req.on('end', () => {
      const sharing = req.url?.includes('/apps/files_sharing/api/v1/shares') && req.method === 'POST';
      if (sharing) shared.push(Object.fromEntries(new URLSearchParams(body)));
      res.writeHead(sharing ? 200 : 404, { 'Content-Type': 'application/json' });
      res.end(sharing ? JSON.stringify({ ocs: { meta: { status: 'ok', statuscode: 200 }, data: {} } }) : '');
    });
  });
  await new Promise<void>((resolve) => site.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(site.address() as AddressInfo).port}`;

  cfg = tempDir('ownpace-dropbox-sharing-cfg-');
  const target = {
    type: 'webdav',
    url: `${origin}/remote.php/dav/files/ada/`,
    user: 'ada',
    auth: { kind: 'login', passwordFromEnv: 'OWNPACE_TEST_NEW_CLOUD' },
  };
  const write = (mappingId: string, source: object, over: object = {}) =>
    writeFileSync(
      join(cfg, `${mappingId}.json`),
      JSON.stringify({
        tenantId: TENANT,
        mappingId,
        schedule: { cron: '0 5 31 2 *' }, // 31 February: valid, never fires.
        source,
        target,
        domains: { files: { enabled: true, source, target } },
        ...over,
      }),
    );
  write(WHOLE, { type: 'dropbox' }, { name: 'The old Dropbox' });
  write(ROOTED, { type: 'dropbox', rootPath: '/Clients/Ada' });
  write(DRIVE, { type: 'google-drive' });
  write(BOX, { type: 'box', userId: '12345' });
  const graph = (type: string) => ({ type, tenantId: 'contoso.example.test' });
  const calendars = { type: 'caldav', url: `${origin}/remote.php/dav`, user: 'ada', auth: target.auth };
  write(OF_ME, graph('graph-calendar'), {
    target: calendars,
    domains: {
      calendar: { enabled: true, source: graph('graph-calendar'), target: calendars },
      files: { enabled: true, source: graph('graph-drive'), target },
    },
  });
  dataDir = tempDir('ownpace-dropbox-sharing-db-');
  h.box = new FakeDropbox() as unknown as { fetch: typeof fetch };
  await boot();
}, 120_000);

afterAll(async () => {
  await handle?.stop();
  vi.unstubAllEnvs();
  await new Promise<void>((resolve) => site.close(() => resolve()));
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

let logged: string[] = [];
beforeEach(() => {
  box = new FakeDropbox(HOLDS);
  h.box = box as unknown as { fetch: typeof fetch };
  h.asked.length = 0;
  shared.length = 0;
  logged = [];
  for (const level of ['log', 'warn', 'error', 'info'] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => void logged.push(args.map(String).join(' ')));
  }
});
afterEach(() => vi.restoreAllMocks());

describe('the sharing of a mapping that states no address', () => {
  it('a Dropbox’s is read, with the variables a pass reads, and is on the list', async () => {
    const answer = await rescan(WHOLE);
    expect(box.signIns[0]).toEqual({
      grant_type: 'refresh_token',
      refresh_token: 'the-sign-in',
      client_id: 'the-app-key',
      client_secret: 'the-app-secret',
    });
    expect((await rowsOf(WHOLE)).map((r) => [r.onLabel, r.grantee, r.role]).sort()).toEqual([
      ['Clients/Ada', 'bram@example.org', 'editor'],
      ['Clients/Ada/Plan.pdf', 'erik@example.org', 'viewer'],
      ['Songs.pdf', undefined, 'viewer'],
    ]);
    // It copies files alone, so the page is told of nothing else.
    expect(answer).toMatchObject({ open: 3, notRead: [] });
    for (const kept of [JSON.stringify([answer, await rowsOf(WHOLE)]), logged.join('\n')]) {
      expect(kept).not.toContain(KEY);
      expect(kept).not.toMatch(/dropbox\.com/);
    }
  });

  it('and is in the report, headed by what the file calls it, and true in each of its parts', async () => {
    const report = await reportOf(WHOLE);
    expect(report).toContain('**Migration:** The old Dropbox');
    expect(report).toContain('| Clients/Ada | bram@example.org | editor |');
    expect(report.slice(report.indexOf('## Not part of this migration'))).toContain(
      '- This migration does not copy mail, so who else could open a mailbox was not read.',
    );
    expect(report).not.toContain('stops working without warning');
    expect(report).not.toMatch(/PowerShell|OneDrive|Graph/);
    // One without a name is called by its id.
    expect(await reportOf(ROOTED)).toContain(`**Migration:** ${ROOTED}`);
    // And in Dutch nothing of it is in English any more.
    expect(await reportOf(WHOLE, 'nl')).not.toContain('staat nog in het Engels');
  });

  it('a Google Drive’s is read', async () => {
    expect((await rescan(DRIVE)).notRead).toEqual([]);
    expect((await rowsOf(DRIVE)).map((r) => [r.onLabel, r.grantee, r.role])).toEqual([['Work/Budget.pdf', 'bram@example.org', 'reader']]);
  });

  it('a Box’s is said not to be read in one line of its own, and not as a OneDrive’s', async () => {
    const { notRead, blindSpots } = await rescan(BOX);
    expect(notRead).toEqual([
      {
        about: 'drive_item',
        en: 'Who you shared files and folders with in Box.',
        nl: 'Met wie u bestanden en mappen deelde in Box.',
        switched: false,
      },
    ]);
    expect(blindSpots.join(' ')).toContain('file and folder sharing is not read by Ownpace for this kind of account');
    expect(blindSpots.join(' ')).not.toMatch(/OneDrive|PowerShell|Microsoft|Graph|OAUTH2/);
  });

  it('Microsoft’s calendars and files are asked by address, so that is said of each, and nobody is asked', async () => {
    const { notRead, blindSpots } = await rescan(OF_ME);
    expect(notRead.map(({ about, nl }) => [about, nl])).toEqual([
      ['calendar', 'Met wie u elke agenda deelde. Dat staat in de instellingen van Outlook.'],
      ['drive_item', 'Met wie u bestanden en mappen deelde in OneDrive.'],
    ]);
    expect(blindSpots.filter((said) => said.includes(SHARING_NEEDS_AN_ADDRESS.en))).toHaveLength(2);
    expect(h.asked).toEqual([]);
  });
});

describe('a later visit to the page, on the appliance (workplan 0052 T8)', () => {
  const lastRead = async (mapping: string) => (await ask(`/mappings/${mapping}/sharing`)).body['lastRead'] as SharingReading | undefined;
  const stillAskedFor = async (mapping: string) =>
    ((await ask('/attention?all=true')).body['mappings'] as Array<{ mappingId: string; sharingNotRead?: true }>).find(({ mappingId }) => mappingId === mapping)!.sharingNotRead === true;

  it('says what the last reading said, and asks for no list that was read', async () => {
    // A Box is not read by Ownpace: that is to be noted by hand, and there is nothing to ask for.
    const { notRead } = await rescan(BOX);
    expect(notRead).toHaveLength(1);
    expect(await lastRead(BOX)).toMatchObject({ at: expect.stringMatching(/^\d{4}-/), kindsRead: 0, notRead });
    expect(await stillAskedFor(BOX)).toBe(false);
  });

  it('asks for it still where another reading would bring more', async () => {
    expect(await stillAskedFor(ROOTED)).toBe(true);
    box.holds = { ...HOLDS, refuses: { 'sharing/list_folders': MISSING_SCOPE } };
    await rescan(ROOTED);
    expect([await lastRead(ROOTED), await stillAskedFor(ROOTED)]).toEqual([undefined, true]);
    box.holds = {};
    await rescan(ROOTED);
    expect([await lastRead(ROOTED), await stillAskedFor(ROOTED)]).toMatchObject([{ kindsRead: 1, notRead: [] }, false]);
  });
});

describe('a Dropbox that may not be read yet, on the appliance', () => {
  it('says what to do with its own app, and names no page that this edition does not have', async () => {
    box.holds = { ...HOLDS, refuses: { 'sharing/list_folders': MISSING_SCOPE } };
    expect((await rescan(WHOLE)).notRead).toEqual([
      {
        about: 'drive_item',
        en: DROPBOX_SHARING_TO_ALLOW_ON_THE_APPLIANCE.en,
        nl: DROPBOX_SHARING_TO_ALLOW_ON_THE_APPLIANCE.nl,
        switched: false,
        needs: 'permission',
      },
    ]);
  });

  it('a variable that is not set is named in the long reason, and is nothing that trying again would change', async () => {
    vi.stubEnv('DROPBOX_REFRESH_TOKEN', '');
    try {
      const { notRead, blindSpots } = await rescan(WHOLE);
      expect(blindSpots.join(' ')).toContain('DROPBOX_REFRESH_TOKEN');
      expect(notRead).toMatchObject([{ en: 'Who you shared files and folders with in Dropbox.' }]);
      expect(box.calls).toEqual([]);
    } finally {
      vi.stubEnv('DROPBOX_REFRESH_TOKEN', 'the-sign-in');
    }
  });
});

describe('a sign-in that was taken back, on the appliance', () => {
  it('is one to get a new token for, and nothing to try again later', async () => {
    vi.spyOn(box, 'fetch').mockImplementation(async () => Response.json({ error: 'invalid_grant' }, { status: 400 }));
    expect((await rescan(WHOLE)).notRead).toEqual([
      {
        about: 'drive_item',
        en: 'The old account no longer accepts this sign-in, so who you share with was not read. Get a new token or password for it, and read it again here afterwards.',
        nl: 'Het oude account accepteert deze aanmelding niet meer, dus met wie u deelt is niet gelezen. Haal een nieuw token of wachtwoord op, en lees het hier daarna opnieuw in.',
        switched: false,
        needs: 'signIn',
      },
    ]);
  });
});

describe('a share made again from a Dropbox row, on the appliance', () => {
  it('is of the copy that the books know, without the folder the mapping began at, and of nothing else', async () => {
    box.holds = {
      ...HOLDS,
      tree: [
        [
          entry('folder', '/Clients'),
          entry('folder', '/Clients/Ada'),
          ...['Plan', 'CV', 'Will'].map((name) => sharedFile(`/Clients/Ada/${name}.pdf`, { id: name === 'Plan' ? 'id:erik' : `id:${name.toLowerCase()}` })),
        ],
      ],
      fileMembers: Object.fromEntries(['id:erik', 'id:cv', 'id:will'].map((id) => [id, [{ users: [user('erik@example.org', 'viewer')], groups: [], invitees: [] }]])),
      links: [[]],
    };
    box.holds = { ...box.holds, folderMembers: { ...HOLDS.folderMembers, 'sf:/Clients/Ada': [{ users: [user('bram@example.org', 'editor'), user('gerda@example.org', 'viewer')], groups: [], invitees: [] }] } };
    await rescan(ROOTED);
    // Before the switch, whose access was taken back in the old account is off the list with the next reading.
    box.holds = { ...box.holds, folderMembers: HOLDS.folderMembers! };
    await rescan(ROOTED);
    expect((await rowsOf(ROOTED)).map((r) => r.grantee)).not.toContain('gerda@example.org');
    /** What the list says waits, so that the page offers no such press (workplan 0052 T10). */
    const waiting = async () => (await ask(`/mappings/${ROOTED}/sharing`)).body['beforeCutover'];
    // And a press before it is refused in both languages, whichever press it is.
    expect(await waiting()).toEqual(['drive_item']);
    const [early] = await rowsOf(ROOTED);
    for (const [door, body, code] of [
      [`${early!.id}/decision`, { action: 'apply' }, 'not_cut_over'],
      ['apply-all', {}, 'not_cut_over'],
      ['apply-folder', { parentKey: '/gone' }, 'no_such_folder'],
      ['gone/decision', { action: 'apply' }, 'share_not_found'],
    ] as const) {
      const refused = (await ask(`/mappings/${ROOTED}/sharing/${door}`, body)).body as { error: string; message: string; messageNl?: string };
      expect([refused.error, typeof refused.messageNl]).toEqual([code, 'string']);
      expect(refused.messageNl).not.toBe(refused.message);
    }

    await handle.stop();
    const driver = pgliteDriver({ dataDir });
    const conn = await driver.acquire();
    const row = uuidFromString(mappingSeed(TENANT, ROOTED));
    try {
      await conn.query(`UPDATE mailbox_mapping SET status = 'cutover' WHERE id = $1`, [row]);
      // One file was copied. Of the other the name was taken, by a file that is somebody's own there.
      // And a third has its name from another file, by the number that the old account gives each.
      for (const [name, how, ref, number] of [
        ['Plan.pdf', 'copied', {}, 'id:erik'],
        ['CV.pdf', 'adopted', { taken: '"6a4f"' }, 'id:cv'],
        ['Will.pdf', 'copied', {}, 'id:another'],
      ] as const) {
        await conn.query(
          `INSERT INTO item (tenant_id, mapping_id, domain, collection, natural_key, natural_key_hash, status, target_ref, source_ref_href)
           VALUES ($1, $2, 'file', '', $3, $4, $5, $6::jsonb, $7)`,
          [TENANT, row, name, fileNaturalKeyHash(name), how, JSON.stringify({ id: name, ...ref }), number],
        );
      }
    } finally {
      conn.release();
      await driver.end();
    }
    await boot();

    expect(await waiting()).toEqual([]);
    const rows = await rowsOf(ROOTED);
    expect(rows.map((r) => r.onLabel).sort()).toEqual(['Clients/Ada', 'Clients/Ada/CV.pdf', 'Clients/Ada/Plan.pdf', 'Clients/Ada/Will.pdf']);
    const press = (on: string) => ask(`/mappings/${ROOTED}/sharing/${rows.find((r) => r.onLabel === on)!.id}/decision`, { action: 'apply' });
    expect((await press('Clients/Ada/Plan.pdf')).status).toBe(200);
    expect(shared).toMatchObject([{ path: '/Plan.pdf', shareWith: 'erik@example.org' }]);

    const refused = await press('Clients/Ada');
    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({ message: NO_FOLDER_OF_ITS_OWN_THERE.en, messageNl: NO_FOLDER_OF_ITS_OWN_THERE.nl });
    const taken = await press('Clients/Ada/CV.pdf');
    expect([taken.status, taken.body]).toEqual([409, expect.objectContaining({ message: NO_COPY_OF_IT_THERE.en, messageNl: NO_COPY_OF_IT_THERE.nl })]);
    const another = await press('Clients/Ada/Will.pdf');
    expect([another.status, another.body]).toEqual([409, expect.objectContaining({ message: ANOTHER_FILE_HAS_THIS_NAME.en, messageNl: ANOTHER_FILE_HAS_THIS_NAME.nl })]);
    expect(shared, 'somebody’s own file was shared').toHaveLength(1);

    // After the switch the old account is cleared out. Then a reading takes nobody off the list.
    box.holds = {};
    await rescan(ROOTED);
    expect((await rowsOf(ROOTED)).map((r) => r.onLabel).sort()).toEqual(rows.map((r) => r.onLabel).sort());

    // And what is not read any more in time is said in that tense.
    box.holds = { ...HOLDS, refuses: { 'sharing/list_folders': MISSING_SCOPE } };
    expect((await rescan(ROOTED)).notRead).toMatchObject([{ needs: 'permission', switched: true }]);
  }, 120_000);
});
