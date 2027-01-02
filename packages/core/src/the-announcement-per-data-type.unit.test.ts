// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE ANNOUNCEMENT OF THE SHARES CARRIED BY HAND, ONE WAVE PER DATA TYPE
 * (workplan 0104 T3; 0128 T5, slice 6, the owner's D8).
 *
 * What these hold, in the order it would cost a grantee if wrong:
 *
 *  1. A data type's shares are announced at its own cutover: the calendars'
 *     while the files still run, the files' at theirs, and each person hears
 *     only of their own items, in the wave of their data type.
 *  2. Each data type is announced once. A press after both waves is refused,
 *     and mails the same people again only when asked to on purpose; a press
 *     made for the whole migration, before the waves, announced them all.
 *  3. A press with nothing cut over is refused, naming what waits; without a
 *     mail channel it is refused before anything is read as sent.
 *  4. On managed (2026-12-23) a press that does not fit in the organisation's
 *     mails of the day sends none of them, and the same people are mailed
 *     again at most once a day. The appliance has neither limit.
 */

import { afterEach, describe, it, expect, vi } from 'vitest';
import type { MappingId, NotificationMessage, PermissionGrant, TenantId } from '@openmig/shared';
import { MemoryLedger } from './__testing__/memory.ts';
import { markShareGrant, refreshShareGrants } from './share-queue.ts';
import {
  type AnnouncementLimits,
  NOTIFICATIONS_OFF_REASON,
  alreadyAnnouncedReason,
  announceByHandShares,
  announcementLimitReason,
  notCutOverToAnnounceReason,
} from './share-announce.ts';

const TENANT = 'tenant-1' as TenantId;
const MAPPING = 'mapping-1' as MappingId;

const grant = (subject: PermissionGrant['subject'], on: string, grantee?: string): PermissionGrant => ({
  subject,
  on,
  role: 'reader',
  raw: '{}',
  ...(grantee ? { grantee } : { viaLink: true }),
});

/**
 * A migration with shares carried by hand on its calendars and its files: one
 * person holds one of each, another a file only, and a file is shared by link.
 */
async function carriedByHand(): Promise<MemoryLedger> {
  const ledger = new MemoryLedger();
  await refreshShareGrants({
    tenantId: TENANT,
    mappingId: MAPPING,
    ledger,
    readBy: 'somebody',
    delegationReason: 'not read',
    scans: [
      async () => ({
        kind: 'listed' as const,
        grants: [
          grant('calendar', 'Team planning', 'cas@example.invalid'),
          grant('drive_item', 'Projects/budget.xlsx', 'cas@example.invalid'),
          grant('drive_item', 'Projects/plan.odt', 'anna@example.invalid'),
          grant('drive_item', 'Photos'),
        ],
      }),
    ],
  });
  const deps = { tenantId: TENANT, mappingId: MAPPING, ledger, decidedBy: 'owner' };
  for (const row of await ledger.listShareGrants(TENANT, MAPPING)) {
    expect((await markShareGrant(deps, row.id, 'done_manual')).ok).toBe(true);
  }
  return ledger;
}

/** Who was told what, as the mail channel saw it. */
function mailbox() {
  const mails: Array<{ to: string; message: NotificationMessage }> = [];
  return {
    mails,
    tell: async (to: string, message: NotificationMessage) => {
      mails.push({ to, message });
      return true;
    },
  };
}

const cutOver =
  (...subjects: string[]) =>
  (subject: string) =>
    subjects.includes(subject);

function press(
  ledger: MemoryLedger,
  isCutOver: (s: string) => boolean,
  tell = mailbox().tell,
  confirmResend = false,
  privacyPolicy: string | null = null,
  limits: AnnouncementLimits | null = null,
) {
  return announceByHandShares(
    { tenantId: TENANT, mappingId: MAPPING, ledger, pressedBy: 'owner', isCutOver, channelIsOn: true, tell, privacyPolicy, limits },
    { note: 'It all lives on the new server now.', locale: 'en', confirmResend },
  );
}

const presses = (ledger: MemoryLedger) => ledger.auditEvents.filter((e) => e.action === 'share.announce');

describe('each data type’s shares carried by hand, announced at its own cutover', () => {
  it('the calendars’ while the files run, the files’ at theirs; each person hears of their own items in their data type’s wave', async () => {
    const ledger = await carriedByHand();

    const calendars = mailbox();
    const first = await press(ledger, cutOver('calendar'), calendars.tell);
    expect(first).toMatchObject({
      ok: true,
      sent: ['cas@example.invalid'],
      failed: [],
      withoutAddress: 0,
      resend: false,
      waitingForCutover: 3,
      alreadyAnnounced: 0,
    });
    expect(calendars.mails).toHaveLength(1);
    expect(calendars.mails[0]!.message.body).toContain('Team planning');
    expect(calendars.mails[0]!.message.body).not.toContain('budget');

    const files = mailbox();
    const second = await press(ledger, cutOver('calendar', 'drive_item'), files.tell);
    expect(second).toMatchObject({
      ok: true,
      sent: ['anna@example.invalid', 'cas@example.invalid'],
      withoutAddress: 1,
      resend: false,
      waitingForCutover: 0,
      alreadyAnnounced: 1,
    });
    const toCas = files.mails.find((m) => m.to === 'cas@example.invalid')!.message.body;
    expect(toCas).toContain('Projects/budget.xlsx');
    expect(toCas).not.toContain('Team planning');

    expect(presses(ledger).map((e) => e.detail)).toEqual([
      expect.objectContaining({ mappingId: MAPPING, subjects: ['calendar'], sent: 1, waitingForCutover: 3 }),
      expect.objectContaining({ mappingId: MAPPING, subjects: ['drive_item'], sent: 2, alreadyAnnounced: 1 }),
    ]);
  });
});

describe('the privacy line (workplan 0139 T4, privacy-share-mail-notice (a))', () => {
  it('every mail of a press closes with the policy address the edition hands it, and none without one', async () => {
    // The managed service hands the address of its privacy policy, in the
    // press's language (privacy §4.6); the appliance hands none, because its
    // owner sends this from their own box and our policy is not theirs.
    const POLICY = 'https://legal.example.test/privacy.html';
    const ledger = await carriedByHand();
    const managed = mailbox();
    await press(ledger, cutOver('calendar', 'drive_item'), managed.tell, false, POLICY);
    expect(managed.mails.map((m) => m.to)).toEqual(['anna@example.invalid', 'cas@example.invalid']);
    for (const { message } of managed.mails) {
      const last = message.body.split('\n\n').at(-1) ?? '';
      expect(last).toContain('privacy policy');
      expect(last.endsWith(`: ${POLICY}`), last).toBe(true);
    }

    const appliance = mailbox();
    await press(ledger, cutOver('calendar', 'drive_item'), appliance.tell, true, null);
    expect(appliance.mails).toHaveLength(2);
    for (const { message } of appliance.mails) expect(message.body).not.toMatch(/privacy|https?:\/\//i);
  });
});

describe('each data type is announced once', () => {
  it('a press after both waves is refused, and mails them all again only when asked to on purpose', async () => {
    const ledger = await carriedByHand();
    await press(ledger, cutOver('calendar'));
    await press(ledger, cutOver('calendar', 'drive_item'));

    const again = mailbox();
    const refused = await press(ledger, cutOver('calendar', 'drive_item'), again.tell);
    expect(refused).toMatchObject({ ok: false, code: 'already_announced' });
    expect((refused as { reason: string }).reason).toMatch(
      /^The shares carried by hand on this migration's calendars and files were already announced, the last time on /,
    );
    expect(again.mails).toEqual([]);
    expect(presses(ledger)).toHaveLength(2);

    const resent = await press(ledger, cutOver('calendar', 'drive_item'), again.tell, true);
    expect(resent).toMatchObject({ ok: true, resend: true, alreadyAnnounced: 0 });
    expect(again.mails.map((m) => m.to)).toEqual(['anna@example.invalid', 'cas@example.invalid']);
    const resend = presses(ledger)[2]!.detail as { subjects: string[]; resend: boolean };
    expect([[...resend.subjects].sort(), resend.resend]).toEqual([['calendar', 'drive_item'], true]);
  });

  it('a press made for the whole migration, before the waves, announced every data type', async () => {
    const ledger = await carriedByHand();
    await ledger.recordAuditEvent(TENANT, {
      actor: 'owner',
      action: 'share.announce',
      entity: 'share_grant',
      detail: { mappingId: MAPPING, grantees: 2, sent: 2, failed: 0 },
    });
    const mail = mailbox();
    const refused = await press(ledger, cutOver('calendar', 'drive_item'), mail.tell);
    expect(refused).toMatchObject({ ok: false, code: 'already_announced' });
    expect(mail.mails).toEqual([]);
  });

  it('a data type announced before is left out of the next wave, counted, and not mailed', async () => {
    const ledger = await carriedByHand();
    await press(ledger, cutOver('calendar'));
    const mail = mailbox();
    const next = await press(ledger, cutOver('calendar', 'drive_item'), mail.tell);
    expect(next).toMatchObject({ ok: true, alreadyAnnounced: 1, resend: false });
    for (const { message } of mail.mails) expect(message.body).not.toContain('Team planning');
  });
});

describe('what one organisation may send (managed, 2026-12-23)', () => {
  afterEach(() => vi.useRealTimers());

  /** So many a day, and what was asked of them. */
  function day(perDay: number): AnnouncementLimits & { readonly asked: number[] } {
    let left = perDay;
    const asked: number[] = [];
    return {
      perDay,
      asked,
      take: (mails) => {
        asked.push(mails);
        if (mails > left) return false;
        left -= mails;
        return true;
      },
    };
  }

  it('a press takes the mails it sends, one for each person', async () => {
    const limits = day(2);
    const mail = mailbox();
    const both = await press(await carriedByHand(), cutOver('calendar', 'drive_item'), mail.tell, false, null, limits);
    expect(both).toMatchObject({ ok: true, sent: ['anna@example.invalid', 'cas@example.invalid'] });
    expect(limits.asked, 'two people, three shares').toEqual([2]);
  });

  it('one that does not fit sends nothing at all, is not recorded, and says what is left to do', async () => {
    const ledger = await carriedByHand();
    const mail = mailbox();
    const outcome = await press(ledger, cutOver('calendar', 'drive_item'), mail.tell, false, null, day(1));
    expect(outcome).toEqual({
      ok: false,
      code: 'announcement_limit',
      reason:
        'This press would mail 2 people, and we send at most 1 of these mails a day for one ' +
        'organisation. Nothing was sent. Tell them yourself.',
    });
    expect(mail.mails).toEqual([]);
    expect(presses(ledger), 'so the data types are not taken for announced').toEqual([]);
    expect(announcementLimitReason(2, 50)).toBe(
      'We send at most 50 of these mails a day for one organisation, and this press would mail 2 more. ' +
        'Nothing was sent. Press again tomorrow, or tell them yourself.',
    );
  });

  it('the same people are mailed again once, to correct a note, and then not until a day later', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-01T09:00:00Z') });
    const ledger = await carriedByHand();
    const limits = day(100);
    const mail = mailbox();
    const again = (confirmResend: boolean) =>
      press(ledger, cutOver('calendar'), mail.tell, confirmResend, null, limits);
    expect(await again(false)).toMatchObject({ ok: true, resend: false });
    vi.setSystemTime(new Date('2026-12-01T09:05:00Z'));
    expect(await again(true), 'the correction').toMatchObject({ ok: true, resend: true });

    vi.setSystemTime(new Date('2026-12-02T09:04:59Z'));
    expect(await again(true)).toEqual({
      ok: false,
      code: 'announced_again_today',
      reason:
        "The people of the shares carried by hand on this migration's calendars were mailed again on " +
        '2026-12-01T09:05:00.000Z, and are mailed again at most once a day. Nothing was sent. ' +
        'Press again after 2026-12-02T09:05:00.000Z, or tell them yourself.',
    });
    expect(mail.mails).toHaveLength(2);
    expect(limits.asked, 'a refused press takes nothing of the day').toEqual([1, 1]);

    vi.setSystemTime(new Date('2026-12-02T09:05:00Z'));
    expect(await again(true)).toMatchObject({ ok: true, resend: true });
  });

  it('one data type mailed again does not keep another from its own', async () => {
    const ledger = await carriedByHand();
    const limits = day(100);
    const now = (subjects: string[], confirmResend = false) =>
      press(ledger, cutOver(...subjects), mailbox().tell, confirmResend, null, limits);
    await now(['calendar']);
    await now(['calendar'], true);
    expect(await now(['calendar', 'drive_item'])).toMatchObject({ ok: true, alreadyAnnounced: 1 });
  });

  it('the appliance has neither: its owner mails from their own server', async () => {
    const ledger = await carriedByHand();
    await press(ledger, cutOver('calendar'));
    for (let i = 0; i < 3; i++) {
      expect(await press(ledger, cutOver('calendar'), mailbox().tell, true)).toMatchObject({ ok: true, resend: true });
    }
  });
});

describe('a press that may not announce', () => {
  it('with none of its data types cut over it is refused, naming the ones that wait, and nothing is sent or recorded', async () => {
    const ledger = await carriedByHand();
    const mail = mailbox();
    expect(await press(ledger, cutOver(), mail.tell)).toEqual({
      ok: false,
      code: 'not_cut_over',
      reason: notCutOverToAnnounceReason(['calendar', 'drive_item']),
    });
    expect(mail.mails).toEqual([]);
    expect(presses(ledger)).toEqual([]);
  });

  it('without a mail channel it is refused after the gate, with nothing sent or recorded', async () => {
    const ledger = await carriedByHand();
    const mail = mailbox();
    const outcome = await announceByHandShares(
      {
        tenantId: TENANT,
        mappingId: MAPPING,
        ledger,
        pressedBy: 'owner',
        isCutOver: cutOver('calendar'),
        channelIsOn: false,
        tell: mail.tell,
        privacyPolicy: null,
        limits: null,
      },
      { note: 'Here.', locale: 'en', confirmResend: false },
    );
    expect(outcome).toEqual({ ok: false, code: 'notifications_off', reason: NOTIFICATIONS_OFF_REASON });
    expect(mail.mails).toEqual([]);
    expect(presses(ledger)).toEqual([]);
  });

  it('with nothing carried by hand it announces nothing, and the press is recorded with no data type', async () => {
    const ledger = new MemoryLedger();
    expect(await press(ledger, cutOver())).toMatchObject({ ok: true, sent: [], waitingForCutover: 0 });
    expect(presses(ledger).map((e) => e.detail)).toEqual([expect.objectContaining({ subjects: [] })]);
  });

  it('a mail that did not go is counted as failed, and the data type is still announced', async () => {
    const ledger = await carriedByHand();
    const outcome = await press(ledger, cutOver('calendar'), async () => false);
    expect(outcome).toMatchObject({ ok: true, sent: [], failed: ['cas@example.invalid'] });
    expect(presses(ledger)[0]!.detail).toMatchObject({ subjects: ['calendar'], failed: 1 });
  });
});

describe('the refusals’ words', () => {
  it('name the data types that wait, or the whole migration for a share it cannot place', () => {
    expect(notCutOverToAnnounceReason(['drive_item'])).toBe(
      "The shares carried by hand on this migration's files are announced once the files are cut over, " +
        'not before: the announcement says the new account is live, and the files are not cut over yet. ' +
        'Press again once they are (ADR-0032).',
    );
    expect(notCutOverToAnnounceReason(['mailbox'])).toContain('once the mail is cut over');
    expect(notCutOverToAnnounceReason(['drive_item', 'calendar'])).toContain(
      "on this migration's calendars and files are announced once each is cut over",
    );
    expect(notCutOverToAnnounceReason(['something_new'])).toContain('this migration is not cut over yet');
  });

  it('name the data types announced before, and when', () => {
    expect(alreadyAnnouncedReason(new Map([['calendar', '2026-09-26T10:00:00.000Z']]))).toBe(
      "The shares carried by hand on this migration's calendars were already announced on " +
        '2026-09-26T10:00:00.000Z. Sending again mails the same people again: pass confirmResend: true ' +
        'to do that on purpose.',
    );
    expect(
      alreadyAnnouncedReason(
        new Map([
          ['drive_item', '2026-09-27T10:00:00.000Z'],
          ['calendar', '2026-09-26T10:00:00.000Z'],
        ]),
      ),
    ).toContain("calendars and files were already announced, the last time on 2026-09-27T10:00:00.000Z.");
    expect(alreadyAnnouncedReason(new Map([['something_new', '2026-09-26T10:00:00.000Z']]))).toContain(
      "This migration's shares carried by hand were already announced",
    );
  });
});
