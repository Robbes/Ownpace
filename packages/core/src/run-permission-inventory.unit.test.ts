// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Running the permission inventory (workplan 0029 T1/T3).
 *
 * The load-bearing test is the first one: the mailbox-delegation section is
 * present whatever the caller passed. FullAccess and SendAs cannot be read
 * through Graph at all, so a report is only honest if it says so — and the
 * way that sentence would get lost is the way sections always get lost, a
 * caller that forgot to add one.
 */

import { describe, it, expect, vi } from 'vitest';
import {
  CALENDAR_SHARING_OF_NO_CALENDARS,
  FILE_SHARING_OF_NO_FILES,
  MAILBOX_ACCESS_OF_NO_MAIL,
  notReadListing,
  type DiscoveryDomain,
  type PermissionListing,
} from '@openmig/shared';
import { runPermissionInventory } from './run-permission-inventory.ts';

const REASON = 'Graph does not expose them — use Get-MailboxPermission';

describe('the section that is never optional', () => {
  it('appears even when the caller passes no scans at all', async () => {
    const md = await runPermissionInventory({ delegationReason: REASON });

    expect(md).toContain('Who else had access to the mailbox');
    expect(md).toContain('Get-MailboxPermission');
  });

  it('appears above what was found', async () => {
    const md = await runPermissionInventory({
      delegationReason: REASON,
      scanCalendars: async () => ({
        kind: 'listed',
        grants: [
          { subject: 'calendar', on: 'Pat — Calendar', grantee: 'anna@acme.nl', role: 'read', raw: '{}' },
        ],
      }),
    });

    // Buried under the findings it gets skipped, and it is the dangerous half.
    expect(md.indexOf('Who else had access to the mailbox')).toBeLessThan(md.indexOf('Pat — Calendar'));
  });
});

describe('a category with no reader', () => {
  it('is stated as uninventoried, not omitted', async () => {
    const md = await runPermissionInventory({ delegationReason: REASON });

    // A category that vanished from the report would be indistinguishable
    // from one that came back empty.
    expect(md).toContain('File and folder sharing');
    expect(md).toContain('Nothing was looked at either way');
  });
});

/**
 * WHAT THE MIGRATION DOES NOT COPY STANDS APART (workplan 0052 T7; 2027-01-01).
 * A Dropbox's report opened with a mailbox and calendars that it does not have,
 * under a sentence saying that whatever was granted there stops working at the
 * switch. Nothing of those switches with this migration.
 */
describe('a kind of data that the migration does not copy', () => {
  const dropbox = (lang: 'en' | 'nl', scanDrive: () => Promise<PermissionListing>) =>
    runPermissionInventory({
      lang,
      copies: new Set<DiscoveryDomain>(['file']),
      delegationReason: MAILBOX_ACCESS_OF_NO_MAIL.en,
      delegationReasonNl: MAILBOX_ACCESS_OF_NO_MAIL.nl,
      scanCalendars: async () => notReadListing(CALENDAR_SHARING_OF_NO_CALENDARS),
      scanDrive,
    });
  const WORDS = {
    en: { unread: 'what was NOT read', apart: '## Not part of this migration', stops: 'stops working', pointed: ['the section above', 'the first section'] },
    nl: { unread: 'wat NIET is gelezen', apart: '## Hoort niet bij deze migratie', stops: 'werkt zonder waarschuwing niet meer', pointed: ['het deel hierboven', 'het eerste deel'] },
  } as const;

  it.each(['en', 'nl'] as const)('is said at the end, and nothing is called unread where all of it was read (%s)', async (lang) => {
    const md = await dropbox(lang, async () => ({ kind: 'listed', grants: [] }));
    const { unread, apart, stops, pointed } = WORDS[lang];
    const last = md.slice(md.indexOf(apart));
    expect(last).toContain(`- ${MAILBOX_ACCESS_OF_NO_MAIL[lang]}\n- ${CALENDAR_SHARING_OF_NO_CALENDARS[lang]}`);
    for (const untrue of [unread, stops, ...pointed]) expect(md).not.toContain(untrue);
  });

  it.each(['en', 'nl'] as const)('and is not among what was not read, where something was not (%s)', async (lang) => {
    const md = await runPermissionInventory({
      lang,
      copies: new Set<DiscoveryDomain>(['calendar', 'file']),
      delegationReason: MAILBOX_ACCESS_OF_NO_MAIL.en,
      delegationReasonNl: MAILBOX_ACCESS_OF_NO_MAIL.nl,
      scanCalendars: async () => ({ kind: 'listed', grants: [] }),
      scanDrive: async () => ({ kind: 'not_discoverable', reason: 'no answer', reasonNl: 'geen antwoord' }),
    });
    const { unread, apart, stops, pointed } = WORDS[lang];
    const frame = md.slice(md.indexOf(unread), md.indexOf(apart));
    expect(frame).toContain(stops);
    expect(frame).toContain(lang === 'nl' ? 'geen antwoord' : 'no answer');
    expect(frame).not.toContain(MAILBOX_ACCESS_OF_NO_MAIL[lang]);
    for (const there of pointed) expect(frame).toContain(there);
  });

  it.each(['en', 'nl'] as const)('of a migration of which nothing was read is not said to have no rights in it (%s)', async (lang) => {
    const nothing = lang === 'nl' ? 'Er is niets gelezen, dus hier staat niets.' : 'Nothing was read, so there is nothing to list here.';
    const contacts = await runPermissionInventory({
      lang,
      copies: new Set<DiscoveryDomain>(['contact']),
      delegationReason: MAILBOX_ACCESS_OF_NO_MAIL.en,
      delegationReasonNl: MAILBOX_ACCESS_OF_NO_MAIL.nl,
      scanCalendars: async () => notReadListing(CALENDAR_SHARING_OF_NO_CALENDARS),
      scanDrive: async () => notReadListing(FILE_SHARING_OF_NO_FILES),
    });
    for (const md of [contacts, await dropbox(lang, async () => ({ kind: 'not_discoverable', reason: 'no answer' }))]) {
      expect(md).toContain(nothing);
      expect(md).not.toMatch(/No rights were found|geen rechten gevonden|needs a manual decision|vraagt een beslissing/);
    }
  });

  it.each([
    ['en', 'What somebody else shares with you is not listed here.'],
    ['nl', 'Wat iemand anders met u deelt, staat hier niet bij.'],
  ] as const)('and what somebody else shares is said not to be listed, where the migration copies some of it (%s)', async (lang, said) => {
    expect(await dropbox(lang, async () => ({ kind: 'listed', grants: [], fromOthers: true }))).toContain(said);
    expect(await dropbox(lang, async () => ({ kind: 'listed', grants: [] }))).not.toContain(said);
  });

  it.each([
    ['en', 'In a folder of somebody else, a file is shared separately, perhaps by you.', 'No rights were found'],
    ['nl', 'In een map van iemand anders is een bestand apart gedeeld, misschien door u.', 'geen rechten gevonden'],
  ] as const)('and where a file in there is shared by itself too, it says that, and not that nothing was found (%s)', async (lang, said, none) => {
    const md = await dropbox(lang, async () => ({ kind: 'listed', grants: [], fromOthers: true, apartInTheirs: true }));
    expect(md).toContain(said);
    expect(md).not.toContain(none);
    expect(await dropbox(lang, async () => ({ kind: 'listed', grants: [], fromOthers: true }))).toContain(none);
  });

  it('of an address asked for directly, which names no migration, stands where it did', async () => {
    const md = await runPermissionInventory({ delegationReason: REASON });
    expect(md).not.toContain(WORDS.en.apart);
    expect(md.slice(md.indexOf(WORDS.en.unread))).toContain(REASON);
  });
});

describe('a scan that throws', () => {
  it('becomes a stated blind spot rather than a lost report', async () => {
    const error = vi.fn();
    const md = await runPermissionInventory({
      delegationReason: REASON,
      scanDrive: async () => {
        throw new Error('token expired');
      },
      error,
    });

    expect(md).toContain('the scan failed: token expired');
    expect(error).toHaveBeenCalledOnce();
  });

  it('does not stop the other categories', async () => {
    const md = await runPermissionInventory({
      delegationReason: REASON,
      scanDrive: async () => {
        throw new Error('boom');
      },
      scanCalendars: async () => ({
        kind: 'listed',
        grants: [{ subject: 'calendar', on: 'Team', grantee: 'jan@acme.nl', role: 'write', raw: '{}' }],
      }),
    });

    expect(md).toContain('Team');
    expect(md).toContain('boom');
  });
});

describe('the findings', () => {
  it('carry the mapping table’s verdict into the report', async () => {
    const md = await runPermissionInventory({
      delegationReason: REASON,
      scanDrive: async () => ({
        kind: 'listed',
        grants: [
          { subject: 'drive_item', on: '/Budget.xlsx', role: 'write', viaLink: true, raw: '{}' },
        ],
      }),
    });

    expect(md).toContain('**by hand**');
    expect(md).toContain('anyone with the link');
  });

  it('pass the header through, and invent nothing', async () => {
    const md = await runPermissionInventory({
      delegationReason: REASON,
      mappingLabel: 'Acme BV',
      generatedOn: '2026-08-04',
    });
    expect(md).toContain('Acme BV');
    expect(md).toContain('2026-08-04');

    const bare = await runPermissionInventory({ delegationReason: REASON });
    // Nothing here reads a clock.
    expect(bare).not.toContain('**Generated:**');
    expect(bare).not.toContain('**Test migration:**');
  });

  it("pass a test migration's marker through, which the report's head names (0162)", async () => {
    const md = await runPermissionInventory({ delegationReason: REASON, testMarker: '[Ownpace-test]' });
    expect(md).toContain('**Test migration:** only the rights on items whose own name contains `[Ownpace-test]`');
    const nl = await runPermissionInventory({ delegationReason: REASON, testMarker: '[Ownpace-test]', lang: 'nl' });
    expect(nl).toContain('**Testmigratie:** alleen de rechten op items waarvan de eigen naam `[Ownpace-test]` bevat');
  });
});

describe('what the target will do with what we write (0105 T0)', () => {
  it('renders the measured sentences as their own section, before the blind spots', async () => {
    const md = await runPermissionInventory({
      delegationReason: REASON,
      measureTargetConduct: async () => [
        'This target does not advertise calendar auto-scheduling, so invitation fan-out cannot happen here.',
      ],
    });
    expect(md).toContain('## What the new provider will do with what we write');
    expect(md).toContain('fan-out cannot happen here');
    // Before the blind spots: it answers "will this make noise?" first.
    expect(md.indexOf('## What the new provider will do')).toBeLessThan(
      md.indexOf('## Read this first'),
    );
  });

  it('a measurement that throws becomes a stated unmeasured-is-not-safe line, never a dropped section', async () => {
    const md = await runPermissionInventory({
      delegationReason: REASON,
      measureTargetConduct: async () => {
        throw new Error('the target never answered');
      },
    });
    expect(md).toContain('## What the new provider will do with what we write');
    expect(md).toContain('the target never answered');
    expect(md).toContain('Unmeasured is not safe');
  });

  it('no dep, no section — a mail-only migration gets no vacuous target paragraph', async () => {
    const md = await runPermissionInventory({ delegationReason: REASON });
    expect(md).not.toContain('## What the new provider will do');
  });
});

/**
 * A calendar's right, by where the migration's calendars go (workplan 0171
 * T7): the report names a share only at the destination that has one, as the
 * sharing list beside it does.
 */
describe('a calendar in the report', () => {
  const scanCalendars = async () =>
    ({
      kind: 'listed',
      grants: [
        { subject: 'calendar', on: 'Family', grantee: 'anna@example.org', role: 'reader', raw: '{}', itemKey: '/family/' },
        { subject: 'calendar', on: 'Family', grantee: 'carl@example.org', role: 'freeBusyReader', raw: '{}', itemKey: '/family/' },
      ],
    }) as const;

  it('is a Nextcloud share where they go to one, and a step for a person everywhere else', async () => {
    const at = (calendars?: 'nextcloud' | 'other') =>
      runPermissionInventory({ delegationReason: REASON, scanCalendars, ...(calendars ? { calendars } : {}) });
    const nextcloud = await at('nextcloud');
    expect(nextcloud).toContain('| Family | anna@example.org | reader | a Nextcloud share of this calendar, read-only |');
    expect(nextcloud).toContain('| Family | carl@example.org | freeBusyReader | **by hand** — this access did not show everything');
    for (const md of [await at('other'), await at()]) {
      expect(md).toContain('| Family | anna@example.org | reader | **by hand** — share this calendar yourself in the new account, read-only |');
    }
  });
});
