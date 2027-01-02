// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A CALENDAR SHARED AGAIN ON THE NEW SYSTEM (workplan 0171 T7), as the queue
 * does it. A calendar's row went through the files' share API until
 * 2026-12-23, with the calendar's name for a path, and was a person's to do by
 * hand from then. What these hold, by what it would cost if wrong:
 *
 *  1. A calendar's row reaches the calendar's own share and never the files'.
 *  2. Nobody is given more than they had, whichever button is pressed.
 *  3. The gates are the files' own: a person's press, their data type's switch,
 *     the same record of who and when, and a refusal leaves the row open.
 *  4. A row is only promised where Ownpace can do it: at a Nextcloud.
 *  5. An address that changes is the new one on every press, a file's too.
 */

import { describe, expect, it } from 'vitest';
import {
  addressKey,
  type ConfirmedAddressChange,
  type MappingId,
  type PermissionGrant,
  type ShareGrantRow,
  type TenantId,
} from '@openmig/shared';
import { MemoryLedger } from './__testing__/memory.ts';
import {
  applyAllOpenShareGrants,
  applyShareGrant,
  asJudgedNow,
  notCutOverReason,
  notCutOverReasonNl,
  refreshShareGrants,
  summariseShareGrants,
  verdictTargetFor,
  type ApplyShareDeps,
} from './share-queue.ts';

const TENANT = 'tenant-1' as TenantId;
const MAPPING = 'mapping-1' as MappingId;
const FAMILY = '/caldav/v2/family%40example.org/events/';

const calendar = (over: Partial<PermissionGrant> = {}): PermissionGrant => ({
  subject: 'calendar',
  on: 'Family',
  grantee: 'anna@example.org',
  role: 'writer',
  raw: '{}',
  itemKey: FAMILY,
  ...over,
});
const FILE: PermissionGrant = { subject: 'drive_item', on: 'Plans/q4.docx', grantee: 'anna@example.org', role: 'reader', raw: '{}' };

/** The list as a rescan of a migration to a Nextcloud leaves it. */
async function found(grants: ReadonlyArray<PermissionGrant>, calendars: 'nextcloud' | 'other' = 'nextcloud') {
  const ledger = new MemoryLedger();
  const rescan = (of: ReadonlyArray<PermissionGrant>, to: 'nextcloud' | 'other' = calendars) =>
    refreshShareGrants({
      tenantId: TENANT,
      mappingId: MAPPING,
      ledger,
      readBy: 'somebody',
      delegationReason: 'not read',
      calendars: to,
      scans: [async () => ({ kind: 'listed' as const, grants: of })],
    });
  await rescan(grants);
  const rows = () => ledger.listShareGrants(TENANT, MAPPING);
  /** A press whose two shares only write down what they are asked. */
  const asked: string[] = [];
  const press = (over: Partial<ApplyShareDeps> = {}): ApplyShareDeps => ({
    tenantId: TENANT,
    mappingId: MAPPING,
    ledger,
    decidedBy: 'bea@example.org',
    isCutOver: () => true,
    createShare: async (row, to) => {
      asked.push(`file ${row.onLabel} -> ${to ?? row.grantee}`);
      return { ok: true };
    },
    createCalendarShare: async (row, to) => {
      asked.push(`calendar ${row.itemKey} -> ${to ?? row.grantee}`);
      return { ok: true };
    },
    ...over,
  });
  return { ledger, rescan, rows, press, asked };
}

const idOf = async (rows: () => Promise<ReadonlyArray<ShareGrantRow>>, on: string) => (await rows()).find((r) => r.onLabel === on)!.id;

describe('one calendar’s row', () => {
  it('is clean at a Nextcloud, and applied with the calendar’s own share, on the calendar the row names', async () => {
    const { ledger, rows, press, asked } = await found([calendar()]);
    const [row] = await rows();
    expect(row).toMatchObject({ verdict: 'clean', verdictTarget: 'a Nextcloud share of this calendar, with write access', itemKey: FAMILY });

    const outcome = await applyShareGrant(press(), row!.id);
    expect(outcome).toMatchObject({ ok: true, row: { state: 'applied', decidedBy: 'bea@example.org' } });
    expect(asked).toEqual([`calendar ${FAMILY} -> anna@example.org`]);
    expect(ledger.auditEvents.filter((e) => e.action !== 'share.read')).toMatchObject([
      { action: 'share.applied', entity: 'share_grant', detail: { on: 'Family', grantee: 'anna@example.org', role: 'writer' } },
    ]);
  });

  it('is refused before the calendars’ own switch, and never sent for a group, a link or somebody who saw less', async () => {
    const { rows, press, asked } = await found([
      calendar(),
      calendar({ on: 'Club', role: 'reader (group)', grantee: 'club@example.org' }),
      calendar({ on: 'Busy', role: 'freeBusyReader' }),
      calendar({ on: 'Public', role: 'reader', grantee: undefined, viaLink: true }),
    ]);
    const filesOnly = press({ isCutOver: (subject) => subject === 'drive_item' });
    expect(await applyShareGrant(filesOnly, await idOf(rows, 'Family'))).toEqual({
      ok: false,
      code: 'not_cut_over',
      reason: notCutOverReason(['calendar']),
      reasonNl: notCutOverReasonNl(['calendar']),
    });
    for (const [on, code] of [['Club', 'manual_only'], ['Busy', 'manual_only'], ['Public', 'link_share']] as const) {
      expect(await applyShareGrant(press(), await idOf(rows, on)), on).toMatchObject({ ok: false, code });
    }
    expect(asked).toEqual([]);
    expect((await rows()).map((r) => r.state)).toEqual(['open', 'open', 'open', 'open']);
  });

  it('that the new account refuses stays open, with why in both languages', async () => {
    const { rows, press } = await found([calendar()]);
    const refused = press({ createCalendarShare: async () => ({ ok: false, reason: 'No such account.', reasonNl: 'Geen account.' }) });
    expect(await applyShareGrant(refused, await idOf(rows, 'Family'))).toEqual({
      ok: false,
      code: 'target_refused',
      reason: 'No such account.',
      reasonNl: 'Geen account.',
    });
    expect((await rows())[0]!.state).toBe('open');
  });

  it('where calendars cannot be shared, is a person’s to do, and the files’ share never gets it', async () => {
    // Found for a Nextcloud, pressed where the destination has no such share.
    const { rows, press, asked } = await found([calendar()]);
    const outcome = await applyShareGrant(press({ createCalendarShare: undefined }), await idOf(rows, 'Family'));
    expect(outcome).toMatchObject({ ok: false, code: 'manual_only' });
    if (!outcome.ok) expect(outcome.reason).toContain('share this calendar yourself in the new account, with write access');
    expect(asked).toEqual([]);
  });
});

describe('all of them in one go', () => {
  it('sends each to its own share, and counts a calendar that is a person’s as one', async () => {
    const { rows, press, asked } = await found([calendar(), FILE, calendar({ on: 'Busy', role: 'freeBusyReader' })]);
    const outcome = await applyAllOpenShareGrants(press());
    expect(outcome).toMatchObject({ ok: true, refused: [], leftForChecklist: { links: 0, manual: 1 }, waitingForCutover: 0 });
    expect(asked.sort()).toEqual([`calendar ${FAMILY} -> anna@example.org`, 'file Plans/q4.docx -> anna@example.org']);
    expect(summariseShareGrants(await rows(), 'nextcloud')).toMatchObject({ applied: 2, open: 1, openManual: 1 });
  });

  it('only the calendars, while the files wait for their own switch', async () => {
    const { press, asked } = await found([calendar(), FILE]);
    const outcome = await applyAllOpenShareGrants(press({ isCutOver: (subject) => subject === 'calendar' }));
    expect(outcome).toMatchObject({ ok: true, waitingForCutover: 1 });
    expect(asked).toEqual([`calendar ${FAMILY} -> anna@example.org`]);
  });

  it('a calendar refused does not count toward the new account’s limit on file shares', async () => {
    const { press } = await found([calendar(), FILE]);
    const outcome = await applyAllOpenShareGrants(
      press({
        createCalendarShare: async () => ({ ok: false, reason: 'No such account.', reasonNl: 'Geen account.' }),
        createShare: async () => ({ ok: false, reason: 'Wait.', reasonNl: 'Wacht.', limited: {} }),
      }),
    );
    expect(outcome).toMatchObject({ ok: true, limit: { reason: 'Wait.', reasonNl: 'Wacht.' } });
  });
});

describe('a grantee’s new address (workplan 0168)', () => {
  const NEW_ADDRESS: ReadonlyArray<ConfirmedAddressChange> = [
    { oldKey: addressKey('anna@example.org'), oldAddress: 'anna@example.org', newAddress: 'anna@new.example' },
  ];

  it('is used for a calendar and for a file, on one press and on all, and the record says where it went', async () => {
    const one = await found([calendar(), FILE]);
    for (const on of ['Family', 'Plans/q4.docx']) {
      await applyShareGrant(one.press({ addressChanges: NEW_ADDRESS }), await idOf(one.rows, on));
    }
    const all = await found([calendar(), FILE]);
    await applyAllOpenShareGrants(all.press({ addressChanges: NEW_ADDRESS }));
    for (const { asked, ledger } of [one, all]) {
      expect(asked.sort()).toEqual([`calendar ${FAMILY} -> anna@new.example`, 'file Plans/q4.docx -> anna@new.example']);
      expect(ledger.auditEvents.filter((e) => e.action === 'share.applied').map((e) => e.detail)).toMatchObject([
        { grantee: 'anna@example.org', sentTo: 'anna@new.example' },
        { grantee: 'anna@example.org', sentTo: 'anna@new.example' },
      ]);
    }
  });

  it('gives way to the one a person typed on the page', async () => {
    const { rows, press, asked, ledger } = await found([calendar()]);
    await applyShareGrant(press({ addressChanges: NEW_ADDRESS }), await idOf(rows, 'Family'), 'anna');
    expect(asked).toEqual([`calendar ${FAMILY} -> anna`]);
    expect(ledger.auditEvents.find((e) => e.action === 'share.applied')).toMatchObject({ detail: { sentTo: 'anna' } });
  });
});

describe('a row found earlier', () => {
  /** As the list stored one before 2026-12-23, and since. Neither knew which calendar it was on. */
  const before = (verdict: 'clean' | 'manual') => ({
    grantHash: 'earlier',
    subject: 'calendar',
    onLabel: 'Family',
    grantee: 'anna@example.org',
    role: 'write',
    viaLink: false,
    raw: '{}',
    verdict,
    verdictTarget:
      verdict === 'clean'
        ? 'a Nextcloud calendar share with write access'
        : 'share this calendar yourself in the new account, with write access — CalDAV calendar sharing is the same idea on both sides; this tool cannot create one yet.',
  });

  it('is a person’s until the list is read again, and says so in both languages, whatever it was stored as', async () => {
    for (const verdict of ['clean', 'manual'] as const) {
      const { ledger, rows, press, asked } = await found([]);
      await ledger.upsertShareGrants(TENANT, MAPPING, [before(verdict)]);
      const [row] = await rows();
      const now = asJudgedNow(row!, 'nextcloud');
      expect(now.verdict, verdict).toBe('manual');
      expect(now.verdictTarget, verdict).toMatch(/^refresh this list from the old account first/);
      expect(verdictTargetFor(row!, 'nl', 'nextcloud'), verdict).toMatch(/^lees deze lijst eerst opnieuw in uit het oude account/);
      expect(await applyShareGrant(press(), row!.id), verdict).toMatchObject({ ok: false, code: 'manual_only' });
      expect(asked, verdict).toEqual([]);

      // Anywhere else it is theirs, as it was, and no longer says *yet*.
      const elsewhere = asJudgedNow(row!, 'other');
      expect([elsewhere.verdict, elsewhere.verdictTarget], verdict).toEqual([
        'manual',
        'share this calendar yourself in the new account, with write access',
      ]);
    }
  });

  it('is Ownpace’s to apply once the list was read again, unless a person settled it', async () => {
    const grant = calendar({ role: 'write' });
    const stored = await found([grant], 'other');
    expect((await stored.rows())[0]).toMatchObject({ verdict: 'manual' });
    await stored.rescan([grant], 'nextcloud');
    expect((await stored.rows())[0]).toMatchObject({
      verdict: 'clean',
      verdictTarget: 'a Nextcloud share of this calendar, with write access',
      state: 'open',
    });

    const settled = await found([grant], 'other');
    const [row] = await settled.rows();
    await settled.ledger.decideShareGrant(TENANT, MAPPING, row!.id, { state: 'done_manual', decidedBy: 'bea@example.org' });
    await settled.rescan([grant], 'nextcloud');
    expect((await settled.rows())[0]).toMatchObject({ verdict: 'manual', state: 'done_manual' });
  });
});
