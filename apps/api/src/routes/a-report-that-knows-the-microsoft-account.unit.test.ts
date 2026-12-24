// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A REPORT THAT KNOWS THE MICROSOFT ACCOUNT (workplan 0141 T11).
 *
 * A tester who presses *Connect with Microsoft* gets a `microsoft` connection,
 * and the Finish page's permission list is this report. It looked for the
 * tenant's Microsoft source by `kind = 'o365'` alone, found nothing, and its
 * calendar section said *"this tenant has no Microsoft 365 source connection,
 * and only Graph can enumerate a directory"*. The tenant has one. The owner
 * test runbook's stage 8 records that sentence as step 8's failure.
 *
 * What is true instead:
 *
 * - **a Microsoft account**: its grant is delegated, and reads the signed-in
 *   person's own data, none of who they shared it with. That holds whatever
 *   this deployment's environment says, and since 2026-10-16 it is said in
 *   the account's own words (`microsoftAccount…NotRead` in shared), not the
 *   operator's `MICROSOFT_ACCOUNT_IS_DELEGATED`;
 * - **the customer's own registration (`o365`)**: the operator's sentence names
 *   this stack's `OAUTH2_*` settings. A tester reads that this deployment does
 *   not yet read a directory with the organisation's own registration.
 *
 * Run through `tenantInventoryScans`, which the report and the sharing queue's
 * rescan both call. The pool is a fake that FILTERS rows by the kinds each
 * query passes, as `a-share-scan-that-never-ran` does: a lookup narrowed back
 * to `o365` finds nothing here, just as Postgres did. It is the request path's
 * pool (`getDbPool`), answering on a client as `withTenant` uses one (0138 T6).
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { DRIVE_SHARING_NOT_INVENTORIED_FOR_A_TESTER, MICROSOFT_ACCOUNT_IS_DELEGATED } from '@openmig/connectors';
import {
  microsoftAccountCalendarSharingNotRead,
  microsoftAccountFileSharingNotRead,
  microsoftAccountMailboxAccessNotRead,
} from '@openmig/shared';

/** A stored connection row, as the fake pool holds it. */
interface Row {
  readonly kind: string;
  readonly secret_ref: string | null;
  readonly config: unknown;
}

const h = vi.hoisted(() => ({
  connections: [] as Array<{ kind: string; secret_ref: string | null; config: unknown }>,
  queries: [] as Array<{ text: string; values: readonly unknown[] }>,
}));

vi.mock('pg', () => ({
  Pool: class {
    // Listened to for a connection it loses (`resilientPool`); this one loses none.
    on() {}
    async connect() {
      return {
        async query(q: string | { text: string }, values: readonly unknown[] = []) {
          const text = typeof q === 'string' ? q : q.text;
          // `withTenant`'s own statements: the transaction and its tenant.
          if (!text.includes('FROM connection')) return { rows: [] };
          h.queries.push({ text, values });
          const rows = h.connections.filter((c) => {
            if (text.includes('kind = ANY($2::text[])'))
              return (values[1] as readonly string[]).includes(c.kind);
            if (text.includes("kind IN ('nextcloud', 'webdav')"))
              return c.kind === 'nextcloud' || c.kind === 'webdav';
            return false;
          });
          // Every matching row unless the query itself asks for one.
          return { rows: text.includes('LIMIT 1') ? rows.slice(0, 1) : rows };
        },
        release() {},
      };
    }
    async end() {}
  },
}));

// The request path's pool is the fake above.
vi.mock('../middleware/auth.ts', async (importOriginal) => {
  const { Pool } = await import('pg');
  return {
    ...(await importOriginal<typeof import('../middleware/auth.ts')>()),
    getDbPool: () => new Pool(),
  };
});

const { tenantInventoryScans, O365_NOT_READ_WITH_ITS_OWN_REGISTRATION } = await import(
  './permissions.ts'
);

const TENANT = '01410000-e29b-41d4-a716-446655441101';
const MAILBOX = 'someone@example.test';

/** What Connect with Microsoft stores: the kind and the address, no tenant. */
const microsoftAccount = (): Row => ({
  kind: 'microsoft',
  secret_ref: null,
  config: { type: 'microsoft', user: MAILBOX },
});

/** The customer's own registration, as the wizard's Graph path stores it. */
const ownRegistration = (): Row => ({
  kind: 'o365',
  secret_ref: null,
  config: { type: 'graph-mail', tenantId: 'contoso.onmicrosoft.test', mailbox: MAILBOX },
});

/** A Connect-with-Google row. */
const googleAccount = (): Row => ({
  kind: 'google',
  secret_ref: null,
  config: { credentials: { refreshToken: 'rt-not-a-real-token' } },
});

const reasonOf = (listing: { kind: string; reason?: string }): string =>
  listing.kind === 'not_discoverable' ? (listing.reason ?? '') : '';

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
  h.connections.length = 0;
  h.queries.length = 0;
  saved = Object.fromEntries(ENV.map((k) => [k, process.env[k]]));
  for (const k of ENV) delete process.env[k];
});

afterEach(() => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

describe('the lookup finds a Microsoft source by every Microsoft kind', () => {
  it('asks for the account kind and the registration kind together', async () => {
    await tenantInventoryScans(TENANT, MAILBOX);
    const lookup = h.queries.find(
      (q) =>
        q.text.includes('kind = ANY($2::text[])') &&
        (q.values[1] as readonly string[]).includes('o365'),
    );
    expect(lookup, 'the Microsoft source is still looked up by one kind').toBeDefined();
    expect(lookup!.values[1]).toEqual(expect.arrayContaining(['microsoft', 'o365']));
  });
});

describe('a tenant whose Microsoft source is a Microsoft account', () => {
  it('is told the grant is delegated, not that it has no Microsoft 365 source', async () => {
    h.connections.push(microsoftAccount());
    const { scanCalendars } = await tenantInventoryScans(TENANT, MAILBOX);
    const reason = reasonOf(await scanCalendars());
    expect(reason, 'the calendar section still says the tenant has no Microsoft source').not.toContain(
      'no Microsoft 365 source connection',
    );
    expect(reason).toBe(microsoftAccountCalendarSharingNotRead().en);
    // Said as a blind spot, like every other section that could not look.
    expect(reason).toContain('was not read');
    expect(reason).toContain('nothing was looked at');
    // The operator's sentence stays the appliance's and the log's.
    expect(reason).not.toContain(MICROSOFT_ACCOUNT_IS_DELEGATED);
  });

  it('is told the same with an application registration in this environment', async () => {
    // The stack's registration does not change what one person's grant reads,
    // and without a tenant on the row there is nothing to point it at.
    process.env.OAUTH2_CLIENT_ID = 'app-id';
    process.env.OAUTH2_CLIENT_SECRET = 'not-a-real-secret';
    h.connections.push(microsoftAccount());
    const { scanCalendars } = await tenantInventoryScans(TENANT, MAILBOX);
    expect(reasonOf(await scanCalendars())).toBe(microsoftAccountCalendarSharingNotRead().en);
  });

  it('gets the same reason for files, once the file scope is consented', async () => {
    process.env.GRAPH_FILES_READ_CONSENTED = 'true';
    h.connections.push(microsoftAccount());
    const { scanDrive } = await tenantInventoryScans(TENANT, MAILBOX);
    expect(reasonOf(await scanDrive())).toBe(microsoftAccountFileSharingNotRead().en);
  });

  it('keeps the Microsoft answers beside a Google account', async () => {
    // "No Microsoft source" was read from a missing tenant id, which a
    // Microsoft account never stores, so this tenant got Google's sentences.
    h.connections.push(googleAccount(), microsoftAccount());
    const { scanCalendars, delegationReason } = await tenantInventoryScans(TENANT, MAILBOX);
    const reason = reasonOf(await scanCalendars());
    expect(reason).toBe(microsoftAccountCalendarSharingNotRead().en);
    expect(reason).not.toContain('Google Calendar');
    // The account's own sentence, not the administrator's (the owner, 2026-10-16).
    expect(delegationReason).toBe(microsoftAccountMailboxAccessNotRead().en);
  });
});

describe("a tenant with the customer's own registration", () => {
  it("reads the tester's sentence, not this stack's settings", async () => {
    h.connections.push(ownRegistration());
    const { scanCalendars } = await tenantInventoryScans(TENANT, MAILBOX);
    const reason = reasonOf(await scanCalendars());
    expect(reason).toContain(O365_NOT_READ_WITH_ITS_OWN_REGISTRATION);
    expect(reason, "an operator's variable reached the Finish page").not.toContain('OAUTH2_');
  });

  it('is the source asked when the tenant also has a Microsoft account', async () => {
    // The registration is the one kind that can hold application permissions.
    h.connections.push(microsoftAccount(), ownRegistration());
    const { scanCalendars } = await tenantInventoryScans(TENANT, MAILBOX);
    const reason = reasonOf(await scanCalendars());
    expect(reason).toContain(O365_NOT_READ_WITH_ITS_OWN_REGISTRATION);
    expect(reason).not.toContain(MICROSOFT_ACCOUNT_IS_DELEGATED);
    expect(reason).not.toBe(microsoftAccountCalendarSharingNotRead().en);
  });

  it('says it for files too, once the file scope is consented', async () => {
    process.env.GRAPH_FILES_READ_CONSENTED = 'true';
    h.connections.push(ownRegistration());
    const { scanDrive } = await tenantInventoryScans(TENANT, MAILBOX);
    expect(reasonOf(await scanDrive())).toContain(O365_NOT_READ_WITH_ITS_OWN_REGISTRATION);
  });
});

describe('the files section, with the file scope declined (the default)', () => {
  /**
   * On managed the scope is declined on purpose, and the reader is a tester.
   * The operator's sentence ended in `GRAPH_FILES_READ_CONSENTED=true` and an
   * operator document, neither of which a tester can reach (the owner,
   * 2026-10-14). The blind spot is still said as one.
   */
  it.each([
    // A Microsoft account is told its own (see the end of this file): it has
    // no organisation for "every file in your organisation" to be about.
    ["the customer's own registration", ownRegistration],
  ])('%s: the tester is told what was not looked at, in words they can act on', async (_name, row) => {
    h.connections.push(row());
    const { scanDrive } = await tenantInventoryScans(TENANT, MAILBOX);
    const reason = reasonOf(await scanDrive());
    expect(reason).toBe(DRIVE_SHARING_NOT_INVENTORIED_FOR_A_TESTER);
    expect(reason, "an operator's setting reached the Finish page").not.toMatch(/[A-Z]{2,}_[A-Z_]+/);
    expect(reason, 'an operator document reached the Finish page').not.toMatch(/docs\/|\.md\b/);
  });
});

describe('a tenant with no Microsoft source', () => {
  it('is told about its own kind of source, not about Microsoft 365 (the owner, 2026-10-14)', async () => {
    // It used to read "this tenant has no Microsoft 365 source connection, and
    // only Graph can enumerate a directory": true, and a wrong errand.
    h.connections.push({ kind: 'imap', secret_ref: null, config: {} });
    const { scanCalendars, scanDrive, delegationReason } = await tenantInventoryScans(TENANT, MAILBOX);
    const calendars = reasonOf(await scanCalendars());
    // Whose calendars, and which of them are copied, is one migration's to say
    // (workplan 0171 T7), and an address asked for directly names none.
    expect(calendars).toContain('calendar sharing is read for one migration');
    expect(calendars).not.toMatch(/Microsoft 365|Graph|tenant/);
    expect(reasonOf(await scanDrive())).not.toMatch(/OneDrive|SharePoint/);
    expect(delegationReason).not.toMatch(/PowerShell|Get-MailboxPermission/);
  });
});

/**
 * A MICROSOFT ACCOUNT CONNECTED WITH ONE PERSON'S OWN SIGN-IN gets sentences
 * of its own (the owner, 2026-10-16). An Outlook.com tester was told to run
 * `Get-MailboxPermission` in Exchange Online PowerShell, which an Outlook.com
 * account has no way to run, and that the directory needed an administrator's
 * app registration. The `microsoft` kind is one person's delegated grant, and
 * nothing stored on it says whether that person's account is personal or a
 * work or school one, so each sentence is true of both and names no tool an
 * Outlook.com user cannot reach. The customer's own registration (`o365`)
 * keeps the administrator's sentence.
 */
describe('a Microsoft account connected with its own sign-in (the owner, 2026-10-16)', () => {
  const ADMIN_WORDS = /PowerShell|Get-MailboxPermission|Get-RecipientPermission|Exchange|tenant|SharePoint|directory|registration|application permission|inventoried|cutover/i;

  it('is not sent to Exchange Online PowerShell, in either language', async () => {
    h.connections.push(microsoftAccount());
    const scans = await tenantInventoryScans(TENANT, MAILBOX);
    expect(scans.delegationReason).not.toMatch(ADMIN_WORDS);
    expect(scans.delegationReason).toContain('not read by Ownpace');
    expect(scans.delegationReason).toContain('Outlook');
    expect(scans.delegationReasonNl).toBeDefined();
    expect(scans.delegationReasonNl).not.toMatch(ADMIN_WORDS);
    expect(scans.delegationReasonNl).toContain('Ownpace');
    // Still a blind spot (hard rule 9).
    expect(scans.delegationReason).toContain('nothing was looked at');
  });

  it('is told about its calendars and files in its own words, with the file scope declined or consented', async () => {
    for (const consented of [false, true]) {
      if (consented) process.env.GRAPH_FILES_READ_CONSENTED = 'true';
      h.connections.length = 0;
      h.connections.push(microsoftAccount());
      const { scanCalendars, scanDrive } = await tenantInventoryScans(TENANT, MAILBOX);
      for (const listing of [await scanCalendars(), await scanDrive()]) {
        expect(listing.kind).toBe('not_discoverable');
        if (listing.kind !== 'not_discoverable') continue;
        expect(listing.reason).not.toMatch(ADMIN_WORDS);
        expect(listing.reason).not.toMatch(/organisation/i);
        expect(listing.reason).toContain('nothing was looked at');
        expect(listing.reasonNl).toBeDefined();
        expect(listing.reasonNl).not.toMatch(ADMIN_WORDS);
      }
    }
  });

  it("the customer's own registration keeps the administrator's sentence", async () => {
    h.connections.push(ownRegistration());
    const { delegationReason } = await tenantInventoryScans(TENANT, MAILBOX);
    expect(delegationReason).toContain('Get-MailboxPermission');
    expect(delegationReason).toContain('Exchange Online PowerShell');
  });
});
