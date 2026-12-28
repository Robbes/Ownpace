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
  microsoftAccountCalendarSharingNotRead,
  microsoftAccountFileSharingNotRead,
  microsoftAccountMailboxAccessNotRead,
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
  /** Whether calendars are among what it copies: read with its row (workplan 0171 T7). */
  readonly copiesCalendars?: boolean;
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
                  test_marker: null,
                  kind: conn?.kind ?? null,
                  config: conn?.config ?? null,
                  secret_ref: conn?.secret_ref ?? null,
                  override: mapping.override ?? null,
                  mapping_secret_ref: null,
                  grant_withdrawn_at: mapping.grantWithdrawnAt ?? null,
                  copies_calendars: mapping.copiesCalendars ?? false,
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

const { migrationInventoryScans, tenantInventoryScans } = await import('./permissions.ts');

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
    { id: MS_2_NC, source: MICROSOFT.id, copiesCalendars: true },
    { id: GOOG_2_NC, source: GOOGLE.id, copiesCalendars: true },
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
 */
describe('a source that is neither a Microsoft account nor a Google account with a Drive', () => {
  const OTHERS: ReadonlyArray<{ name: string; kind: string; family: 'google' | 'other' }> = [
    { name: 'a Gmail mailbox', kind: 'gmail', family: 'google' },
    { name: 'an IMAP mailbox', kind: 'imap', family: 'other' },
    { name: 'a Dropbox', kind: 'dropbox', family: 'other' },
    { name: 'a Soverin account', kind: 'soverin', family: 'other' },
  ];
  const MICROSOFT_WORDS = /PowerShell|Get-MailboxPermission|Get-RecipientPermission|FullAccess|SendAs|Exchange|Microsoft 365|Graph|OneDrive|SharePoint|tenant/;

  it.each(OTHERS)("$name: the report says nothing of Microsoft's", async ({ kind, family }) => {
    const id = `conn-${kind}`;
    const migration = '0156a000-e29b-41d4-a716-446655440099';
    h.connections.push({ id, kind, secret_ref: null, config: {} });
    h.mappings.push({ id: migration, source: id });

    const { delegationReason, scanCalendars, scanDrive } = await migrationInventoryScans(
      TENANT,
      migration,
      MAILBOX,
    );
    const calendars = reasonOf(await scanCalendars());
    const files = reasonOf(await scanDrive());

    for (const said of [delegationReason, calendars, files]) {
      expect(said, `a ${kind} source was handed Microsoft's words`).not.toMatch(MICROSOFT_WORDS);
      // A blind spot, said as one: nothing was looked at, which is never
      // "there is nothing to find".
      expect(said).toContain('was not read');
      expect(said).toContain('nothing was looked at');
    }
    expect(delegationReason).toContain(
      family === 'google'
        ? 'Gmail delegation'
        : 'who else could open this account or send mail from it is not read by Ownpace',
    );
    // None of these migrations copies calendars, which is why (workplan 0171 T7).
    expect(calendars).toContain('this migration does not copy calendars, so who they are shared with was not read');
    expect(files).toContain('file and folder sharing is not read by Ownpace for this kind of account');
    // And no Drive was read for it.
    expect(h.built).toEqual([]);
  });

  it('says the same with the file scope consented, which is a Microsoft setting', async () => {
    process.env.GRAPH_FILES_READ_CONSENTED = 'true';
    const migration = '0156a000-e29b-41d4-a716-446655440098';
    h.connections.push({ id: 'conn-imap', kind: 'imap', secret_ref: null, config: {} });
    h.mappings.push({ id: migration, source: 'conn-imap' });
    const { scanDrive } = await migrationInventoryScans(TENANT, migration, MAILBOX);
    expect(reasonOf(await scanDrive())).not.toMatch(MICROSOFT_WORDS);
  });
});
