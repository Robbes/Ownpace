// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A REPORT THAT READS ITS OWN MIGRATION (the owner, 2026-10-03).
 *
 * One organisation, two migrations: MS-2-NC, a Microsoft account into
 * Nextcloud, and Goog2NC, a Google account into Nextcloud. The Finish page of
 * the Microsoft migration offered *Get the permission list*, and the list it
 * fetched carried the Google account's Drive shares.
 *
 * The page asked for its own migration and the rows are stored per migration
 * (`share_grant`, ADR-0032), but the scans were resolved by
 * `tenantInventoryScans`: every Microsoft source in the organisation, its first
 * Google Drive source and its first DAV source, with Drive asked first. So a
 * Microsoft migration got Google's Drive, and a Google migration got
 * Microsoft's wording for its mailbox. `migrationInventoryScans` resolves the
 * migration's own source, migration → source mailbox → connection, as the pass
 * does (`loadDomainConnections`).
 *
 * The pool is a fake that answers the migration's join from its own tables and
 * FILTERS the organisation-wide lookups by the kinds each query passes, as
 * `a-share-scan-that-never-ran` does, so the control below shows the defect on
 * the very rows the fix is held to.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { MICROSOFT_ACCOUNT_IS_DELEGATED } from '@openmig/connectors';
import {
  CALENDAR_SHARING_OF_NO_CALENDARS,
  DISCOVERY_DOMAINS,
  FILE_SHARING_OF_NO_FILES,
  MAILBOX_ACCESS_OF_NO_MAIL,
  SHARING_NEEDS_AN_ADDRESS,
  microsoftAccountCalendarSharingNotRead,
  microsoftAccountFileSharingNotRead,
  microsoftAccountMailboxAccessNotRead,
  type DiscoveryDomain,
  type PermissionListing,
} from '@openmig/shared';

/** A stored connection row. */
interface Connection {
  readonly id: string;
  readonly kind: string;
  readonly secret_ref: string | null;
  readonly config: unknown;
}

/** A migration, by the connection its source mailbox names (or none). */
interface Mapping {
  readonly id: string;
  readonly source: string | null;
  readonly override?: unknown;
  readonly grantWithdrawnAt?: Date;
  /** What it copies, read with its row: only of that is the sharing read. All of it unless said. */
  readonly copies?: readonly DiscoveryDomain[];
}

const h = vi.hoisted(() => ({
  connections: [] as Connection[],
  mappings: [] as Mapping[],
  /** Each statement that reached the fake, with the organisation it was scoped to. */
  queries: [] as Array<{ text: string; values: readonly unknown[]; tenant: unknown }>,
  /** The credentials each Drive build was handed. */
  built: [] as Array<Record<string, string | undefined>>,
  listing: { kind: 'listed', grants: [] } as PermissionListing,
}));

vi.mock('pg', () => ({
  Pool: class {
    // Listened to for a connection it loses (`resilientPool`); this one loses none.
    on() {}
    async connect() {
      let tenant: unknown;
      return {
        async query(q: string | { text: string }, values: readonly unknown[] = []) {
          const text = typeof q === 'string' ? q : q.text;
          if (text.includes("set_config('app.current_tenant'")) tenant = values[0];
          if (!text.includes('connection')) return { rows: [] };
          h.queries.push({ text, values, tenant });
          if (text.includes('mm.source_config_override')) {
            // The migration's own row, joined LEFT to its source: its
            // mailbox's connection, nulls for a mailbox that names none, and
            // no row for a migration that is gone.
            const mapping = h.mappings.find((m) => m.id === values[1]);
            if (!mapping) return { rows: [] };
            const conn = h.connections.find((c) => c.id === mapping.source);
            return {
              rows: [
                {
                  name: null,
                  test_marker: null,
                  connection_id: conn?.id ?? null,
                  kind: conn?.kind ?? null,
                  config: conn?.config ?? null,
                  secret_ref: conn?.secret_ref ?? null,
                  override: mapping.override ?? null,
                  mapping_secret_ref: null,
                  grant_withdrawn_at: mapping.grantWithdrawnAt ?? null,
                  copies: mapping.copies ?? DISCOVERY_DOMAINS,
                },
              ],
            };
          }
          const rows = h.connections.filter((c) => {
            if (text.includes('kind = ANY($2::text[])'))
              return (values[1] as readonly string[]).includes(c.kind);
            if (text.includes("kind IN ('nextcloud', 'webdav')"))
              return c.kind === 'nextcloud' || c.kind === 'webdav';
            return false;
          });
          return { rows: text.includes('LIMIT 1') ? rows.slice(0, 1) : rows };
        },
        release() {},
      };
    }
    async end() {}
  },
}));

vi.mock('../middleware/auth.ts', async (importOriginal) => {
  const { Pool } = await import('pg');
  return {
    ...(await importOriginal<typeof import('../middleware/auth.ts')>()),
    getDbPool: () => new Pool(),
  };
});

// Only the network is taken away; the real builder's checks stay.
vi.mock('@openmig/orchestration/drive-source-factory', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@openmig/orchestration/drive-source-factory')>();
  return {
    ...actual,
    buildGoogleDriveSourceFrom: (
      endpoint: Parameters<typeof actual.buildGoogleDriveSourceFrom>[0],
      creds: Parameters<typeof actual.buildGoogleDriveSourceFrom>[1],
      naming: Parameters<typeof actual.buildGoogleDriveSourceFrom>[2],
    ) => {
      const source = actual.buildGoogleDriveSourceFrom(endpoint, creds, naming);
      h.built.push({ ...(creds as Record<string, string | undefined>) });
      return Object.assign(source, { listOwnedShareGrants: async () => h.listing });
    },
  };
});

const { SourceNotFound, migrationInventoryScans, tenantInventoryScans } = await import('./permissions.ts');

const TENANT = '0156a000-e29b-41d4-a716-446655440001';
const MAILBOX = 'rob@example.test';
const MS_2_NC = '0156a000-e29b-41d4-a716-446655440011';
const GOOG_2_NC = '0156a000-e29b-41d4-a716-446655440012';

/** Connect with Microsoft: one person's delegated grant. */
const MICROSOFT: Connection = {
  id: 'conn-microsoft',
  kind: 'microsoft',
  secret_ref: null,
  config: { type: 'microsoft', user: MAILBOX },
};

/** Connect with Google: a refresh token, and no client pair (ADR-0041 B). */
const GOOGLE: Connection = {
  id: 'conn-google',
  kind: 'google',
  secret_ref: null,
  config: { credentials: { refreshToken: 'rt-of-the-google-account' } },
};

const reasonOf = (listing: PermissionListing): string =>
  listing.kind === 'not_discoverable' ? listing.reason : '';

const ENV = [
  'OAUTH2_CLIENT_ID',
  'OAUTH2_CLIENT_SECRET',
  'OAUTH2_REFRESH_TOKEN',
  'GRAPH_FILES_READ_CONSENTED',
  'GOOGLE_OAUTH_CLIENT_ID',
  'GOOGLE_OAUTH_CLIENT_SECRET',
] as const;
let saved: Record<string, string | undefined>;

beforeEach(() => {
  h.queries.length = 0;
  h.built.length = 0;
  // The owner's organisation: both accounts connected, a migration on each.
  h.connections.splice(0, h.connections.length, MICROSOFT, GOOGLE);
  h.mappings.splice(
    0,
    h.mappings.length,
    { id: MS_2_NC, source: MICROSOFT.id },
    { id: GOOG_2_NC, source: GOOGLE.id },
  );
  saved = Object.fromEntries(ENV.map((k) => [k, process.env[k]]));
  for (const k of ENV) delete process.env[k];
  // The deployment carries the Google client, so a Drive scan can run at all.
  process.env.GOOGLE_OAUTH_CLIENT_ID = 'deployment-client-id.apps.googleusercontent.test';
  process.env.GOOGLE_OAUTH_CLIENT_SECRET = 'deployment-client-secret';
});

afterEach(() => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

describe('the defect, on these rows', () => {
  it("the organisation-wide lookup gives a Microsoft mailbox the Google account's Drive", async () => {
    // The control: what the Finish page of MS-2-NC used to be handed.
    const { scanDrive } = await tenantInventoryScans(TENANT, MAILBOX);
    expect((await scanDrive()).kind).toBe('listed');
    expect(h.built.map((c) => c.refreshToken)).toEqual(['rt-of-the-google-account']);
  });
});

describe('a Microsoft migration beside a Google one', () => {
  it("reads no Google Drive: its file section is its own source's", async () => {
    process.env.GRAPH_FILES_READ_CONSENTED = 'true';
    const { scanDrive } = await migrationInventoryScans(TENANT, MS_2_NC, MAILBOX);
    const listing = await scanDrive();

    expect(h.built, "the Google account's Drive was read for a Microsoft migration").toEqual([]);
    // The Microsoft account's own sentence (the owner, 2026-10-16), where it
    // was the operator's `MICROSOFT_ACCOUNT_IS_DELEGATED`.
    expect(reasonOf(listing)).toBe(microsoftAccountFileSharingNotRead().en);
  });

  it("keeps a Microsoft account's words for its mailbox and its calendars", async () => {
    // Exchange's `Get-MailboxPermission` until 2026-10-16, which an
    // Outlook.com account cannot run (the owner): the account's own now.
    const { scanCalendars, delegationReason } = await migrationInventoryScans(
      TENANT,
      MS_2_NC,
      MAILBOX,
    );
    expect(delegationReason).toBe(microsoftAccountMailboxAccessNotRead().en);
    expect(reasonOf(await scanCalendars())).toBe(microsoftAccountCalendarSharingNotRead().en);
  });
});

describe('a Google migration beside a Microsoft one', () => {
  it("gets Google's sentences, not Exchange's", async () => {
    const { scanCalendars, delegationReason } = await migrationInventoryScans(
      TENANT,
      GOOG_2_NC,
      MAILBOX,
    );
    // With a Microsoft row anywhere in the organisation, the lookup used to
    // give a Gmail account Exchange PowerShell to run.
    expect(delegationReason).toContain('Gmail delegation');
    expect(delegationReason).not.toContain('Get-MailboxPermission');
    // Its calendars are read from Google itself since workplan 0171 T7, and
    // this row says no address to read them for: Google's source says so.
    const calendars = reasonOf(await scanCalendars());
    expect(calendars).toContain('Google Calendar');
    expect(calendars).not.toContain(MICROSOFT_ACCOUNT_IS_DELEGATED);
  });

  it("scans its own account's Drive, with the deployment's client resolved in", async () => {
    const { scanDrive } = await migrationInventoryScans(TENANT, GOOG_2_NC, MAILBOX);
    expect((await scanDrive()).kind).toBe('listed');
    expect(h.built).toHaveLength(1);
    expect(h.built[0]?.refreshToken).toBe('rt-of-the-google-account');
    expect(h.built[0]?.clientId).toBe('deployment-client-id.apps.googleusercontent.test');
  });
});

describe('what else the migration says', () => {
  it('a withdrawn grant reads nothing, and no credential is opened', async () => {
    // A secret that cannot be decrypted: opening it would throw here.
    h.connections.splice(1, 1, { ...GOOGLE, secret_ref: 'not-a-decryptable-secret' });
    h.mappings.splice(1, 1, {
      id: GOOG_2_NC,
      source: GOOGLE.id,
      grantWithdrawnAt: new Date('2026-10-01T09:00:00Z'),
    });

    const { scanDrive, scanCalendars, delegationReason } = await migrationInventoryScans(TENANT, GOOG_2_NC, MAILBOX);
    for (const listing of [await scanDrive(), await scanCalendars()]) {
      expect(reasonOf(listing)).toContain('withdrew their permission on 2026-10-01');
    }
    // Its mailbox is still a Gmail one, and is told so, not Exchange's.
    expect(delegationReason).toContain('Gmail delegation');
    expect(h.built).toEqual([]);
  });

  it("a migration whose mailbox's connection is another organisation's keeps the organisation's answer", async () => {
    // Only a row written by hand reaches that: the statement sees no
    // connection, and the pass falls back the same way.
    h.mappings.splice(0, 1, { id: MS_2_NC, source: null });
    const { scanDrive } = await migrationInventoryScans(TENANT, MS_2_NC, MAILBOX);
    expect((await scanDrive()).kind).toBe('listed');
    expect(h.queries.some((q) => q.text.includes("role = 'source'"))).toBe(true);
  });

  it('asks every question inside the organisation it was asked for (0138 T6)', async () => {
    await migrationInventoryScans(TENANT, GOOG_2_NC, MAILBOX);
    expect(h.queries.length).toBeGreaterThan(0);
    for (const q of h.queries) {
      expect(q.tenant, `asked outside withTenant for ${TENANT}:\n${q.text}`).toBe(TENANT);
    }
  });
});

/**
 * EVERY SOURCE IN ITS OWN WORDS (the owner, 2026-10-14). A Gmail mailbox, an
 * IMAP one or a Dropbox was not a Google Drive, and so was handed Microsoft's
 * sentences: Exchange Online PowerShell for who else had access to the
 * mailbox, *"this tenant has no Microsoft 365 source connection"* for its
 * calendars, and OneDrive and SharePoint for its files. Each now gets a
 * sentence true of it, and each still says it as a blind spot, never as
 * "nothing there" (hard rule 9).
 *
 * And of what the migration does not copy it says just that (2027-01-01), and
 * not that its access ends at the switch. A Dropbox is read since then, which
 * `a-dropbox-read-without-an-address.unit.test.ts` holds.
 */
describe('a source that is neither a Microsoft account nor a Google account with a Drive', () => {
  const OTHERS: ReadonlyArray<{ name: string; kind: string; copies: DiscoveryDomain; said: string; line: string }> = [
    { name: 'a Gmail mailbox', kind: 'gmail', copies: 'email', said: 'Gmail delegation', line: "Gmail's settings say so." },
    {
      name: 'an IMAP mailbox',
      kind: 'imap',
      copies: 'email',
      said: 'who else could open this account or send mail from it is not read by Ownpace',
      line: "Your old provider's settings say so.",
    },
    {
      name: 'a Soverin account',
      kind: 'soverin',
      copies: 'email',
      said: 'who else could open this account or send mail from it is not read by Ownpace',
      line: "Your old provider's settings say so.",
    },
    {
      name: 'a Box',
      kind: 'box',
      copies: 'file',
      said: 'file and folder sharing is not read by Ownpace for this kind of account',
      line: 'Who you shared files and folders with in Box.',
    },
    {
      name: 'an export',
      kind: 'archive',
      copies: 'file',
      said: 'file and folder sharing is not read by Ownpace for this kind of account',
      line: 'Who you shared files and folders with.',
    },
  ];
  const MICROSOFT_WORDS = /PowerShell|Get-MailboxPermission|Get-RecipientPermission|FullAccess|SendAs|Exchange|Microsoft 365|Graph|OneDrive|SharePoint|tenant|Outlook/;

  it.each(OTHERS)("$name: the report says nothing of Microsoft's, and a blind spot of what is copied", async ({ kind, copies, said, line }) => {
    const id = `conn-${kind}`;
    const migration = '0156a000-e29b-41d4-a716-446655440099';
    h.connections.push({ id, kind, secret_ref: null, config: {} });
    h.mappings.push({ id: migration, source: id, copies: [copies] });

    const { delegationReason, delegationLine, scanCalendars, scanDrive } = await migrationInventoryScans(
      TENANT,
      migration,
      MAILBOX,
    );
    const [calendars, files] = [await scanCalendars(), await scanDrive()];
    const sections = { email: delegationReason, calendar: reasonOf(calendars), file: reasonOf(files) };
    for (const [section, text] of Object.entries(sections)) {
      expect(text, `a ${kind} source was handed Microsoft's words`).not.toMatch(MICROSOFT_WORDS);
      // A blind spot, said as one: nothing was looked at, which is never
      // "there is nothing to find".
      expect(text).toContain('was not read');
      if (section === copies) expect(text).toContain('nothing was looked at');
      else expect(text).toMatch(/^This migration does not copy \w+, so who .* was not read\.$/);
    }
    expect(copies === 'email' ? sections.email : sections.file).toContain(said);
    // And in one line, for the page.
    const short = copies === 'email' ? delegationLine : files.kind === 'listed' ? undefined : files.line;
    expect(short?.en).toContain(line);
    expect(`${short?.en} ${short?.nl}`).not.toMatch(MICROSOFT_WORDS);
    // And no Drive was read for it.
    expect(h.built).toEqual([]);
  });

  it('says the same with the file scope consented, which is a Microsoft setting', async () => {
    process.env.GRAPH_FILES_READ_CONSENTED = 'true';
    const migration = '0156a000-e29b-41d4-a716-446655440098';
    h.connections.push({ id: 'conn-box', kind: 'box', secret_ref: null, config: {} });
    h.mappings.push({ id: migration, source: 'conn-box' });
    const { scanDrive } = await migrationInventoryScans(TENANT, migration, MAILBOX);
    expect(reasonOf(await scanDrive())).not.toMatch(MICROSOFT_WORDS);
  });
});

/**
 * ONLY WHAT A MIGRATION COPIES IS READ (workplan 0171 T7 for calendars; the
 * owner, 2027-01-01, for the rest). Somebody who moves the mail of a Google
 * account was listed every share of its Drive, for files that are not in the
 * new account and that no press could share there.
 */
describe('what a migration does not copy', () => {
  it('is not read: a Google migration of mail alone asks nothing of the Drive', async () => {
    h.mappings.splice(1, 1, { id: GOOG_2_NC, source: GOOGLE.id, copies: ['email'] });
    const { scanDrive, scanCalendars, delegationReason, copies } = await migrationInventoryScans(TENANT, GOOG_2_NC, MAILBOX);

    expect(reasonOf(await scanDrive())).toBe(FILE_SHARING_OF_NO_FILES.en);
    expect(reasonOf(await scanCalendars())).toBe(CALENDAR_SHARING_OF_NO_CALENDARS.en);
    expect(h.built, 'the Drive of a migration without files was read').toEqual([]);
    expect(delegationReason).toContain('Gmail delegation');
    expect([...(copies ?? [])]).toEqual(['email']);
  });

  it('and one of files alone says nothing of who could open a mailbox', async () => {
    h.mappings.splice(1, 1, { id: GOOG_2_NC, source: GOOGLE.id, copies: ['file'] });
    const { scanDrive, delegationReason, delegationReasonNl } = await migrationInventoryScans(TENANT, GOOG_2_NC, MAILBOX);

    expect((await scanDrive()).kind).toBe('listed');
    expect([delegationReason, delegationReasonNl]).toEqual([MAILBOX_ACCESS_OF_NO_MAIL.en, MAILBOX_ACCESS_OF_NO_MAIL.nl]);
  });
});

/**
 * WITHOUT AN ADDRESS (the owner, 2027-01-01). A Dropbox migration was refused
 * because it *does not record which mailbox it reads*, and it has none. Only
 * Graph is asked by address.
 */
describe('a migration that has no address', () => {
  it('is read all the same where the reading opens the account that signed in', async () => {
    const { scanDrive } = await migrationInventoryScans(TENANT, GOOG_2_NC, undefined);
    expect((await scanDrive()).kind).toBe('listed');
  });

  it("says so as a line of its own where Graph is asked, and reads nobody else's", async () => {
    process.env.GRAPH_FILES_READ_CONSENTED = 'true';
    process.env.OAUTH2_CLIENT_ID = 'app-id';
    process.env.OAUTH2_CLIENT_SECRET = 'not-a-real-secret';
    const migration = '0156a000-e29b-41d4-a716-446655440097';
    h.connections.push({ id: 'conn-o365', kind: 'o365', secret_ref: null, config: { type: 'graph-mail', tenantId: 'contoso.example.test' } });
    h.mappings.push({ id: migration, source: 'conn-o365' });
    const { scanDrive, scanCalendars } = await migrationInventoryScans(TENANT, migration, undefined);
    for (const listing of [await scanDrive(), await scanCalendars()]) {
      expect(reasonOf(listing)).toContain(SHARING_NEEDS_AN_ADDRESS.en);
      expect(listing).toMatchObject({ reasonNl: expect.stringContaining(SHARING_NEEDS_AN_ADDRESS.nl), line: expect.anything() });
    }
  });

  it('is refused only where its old account is not to be found in this organisation', async () => {
    h.mappings.splice(0, 1, { id: MS_2_NC, source: null });
    await expect(migrationInventoryScans(TENANT, MS_2_NC, undefined)).rejects.toBeInstanceOf(SourceNotFound);
    expect(h.queries.some((q) => q.text.includes("role = 'source'")), "the organisation's other accounts were looked up").toBe(false);
    expect(h.built).toEqual([]);
  });
});
