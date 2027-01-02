// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT THE SHARING PAGE SAYS AFTER A READING (the owner, 2027-01-01).
 *
 * He opened it for three migrations and it said something untrue each time. A
 * finished migration was told to note it *before you switch over*, in three long
 * paragraphs that said one thing three times, under a sentence in English on a
 * Dutch page. A Dropbox migration was told to contact us, and nothing was
 * broken. And an empty list asked to be read, right after it was.
 *
 * So, in both languages:
 *  - a title, a short line for each thing that was not read, and one closing line;
 *  - in the words of before the switch, or of after it, by what has switched;
 *  - what somebody can still put right stands apart, with the way to the account:
 *    a permission to give, or a sign-in that has ended;
 *  - what somebody else shares with the account is copied and not on the list,
 *    and the page says so;
 *  - a press on a folder says that it shares all of it, and which one it is where the folder is one of the items;
 *  - a folder with nothing in it that we can share says so, and where to look;
 *  - a reading that was refused stands by itself, under no title;
 *  - an empty list says which empty it is;
 *  - and a finished migration says that it is, in the reader's language.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import {
  DROPBOX_SHARING_TO_ALLOW,
  DROPBOX_SHARING_TO_ALLOW_ON_THE_APPLIANCE,
  REPORTING_CLOSED,
  fileRole,
  sharingLinesOf,
  withWhatHelps,
  type NotRead,
  type NotReadLine,
  type ShareGrantRow,
  type SharingReading,
} from '@openmig/shared';

const { fetchSharing, rescanSharing } = vi.hoisted(() => ({ fetchSharing: vi.fn(), rescanSharing: vi.fn() }));
vi.mock('../services/operating-service', () => ({
  fetchSharing,
  rescanSharing,
  decideSharing: vi.fn(),
  applyShareFolder: vi.fn(),
  DecisionRefusedError: class extends Error {},
}));
vi.mock('../services/address-change-service', () => ({
  fetchAddressChanges: vi.fn().mockResolvedValue({ rows: [], door: 'api', file: null }),
}));

import Sharing from './Sharing.tsx';
import { LocaleProvider } from '../i18n/index.tsx';

type Locale = 'en' | 'nl';
/** The words, as they were decided that day (workplan 0055 T6). */
const WORDS = {
  nl: {
    refresh: /opnieuw inlezen/i,
    before: ['Niet gelezen. Noteer dit zelf voordat u overstapt:', 'Wie daar toegang had, heeft die na het overstappen niet meer.'],
    after: ['Niet gelezen. Kijk dit zelf na in uw oude account:', 'Wie daar toegang had, heeft die in het nieuwe account niet vanzelf.'],
    lines: [
      'Wie uw postvak nog meer kon openen of eruit kon verzenden. Dat staat in de instellingen van Outlook.',
      'Met wie u elke agenda deelde. Dat staat in de instellingen van Outlook.',
      'Met wie u bestanden en mappen deelde in OneDrive.',
    ],
    closed:
      'Deze migratie is afgerond, dus hier wordt niets meer bijgehouden. Wat er staat, was nog open toen ze eindigde, en blijft ter informatie staan.',
    notYet: 'Hier staat nog niets. Lees opnieuw in uit het oude account om te zien met wie u iets deelde.',
    nothing: 'Het oude account is gelezen. U deelt niets van wat deze migratie kopieert.',
    rest: 'Wat wel is gelezen, deelt u met niemand.',
    none: 'Van wat deze migratie kopieert, leest Ownpace niet met wie u het deelde.',
    reading: 'Het oude account wordt gelezen. Dat kan een paar minuten duren.',
    lastRead: /^Laatst ingelezen: /,
    others: 'Wat iemand anders met u deelt, staat niet in deze lijst. Wie er nog meer bij kan, gaat niet mee naar het nieuwe account.',
    apart: 'In een map van iemand anders is een bestand apart gedeeld, misschien door u. Dat staat niet in deze lijst, dus kijk het na in het oude account.',
    wholeFolder: 'Dit deelt de hele map in het nieuwe account, met alles wat daar in staat.',
    wholeItem: 'Een item dat zelf een map is, wordt in het nieuwe account gedeeld met alles wat daar in staat.',
    byHand: 'Ownpace kan deze niet voor u delen. Open de map om te zien wat u kunt doen.',
    byHandOne: 'Ownpace kan dit niet voor u delen. Open de map om te zien wat u kunt doen.',
    share: 'Delen in het nieuwe account',
    shareFolder: 'Deze map delen in het nieuwe account',
    shareItems: 'Deze items delen in het nieuwe account',
    shareItem: 'Dit item delen in het nieuwe account',
    invites: 'Bevestigen',
    again: 'Druk nogmaals: dit deelt de hele map en stuurt een uitnodiging',
    accounts: 'Naar Accounts',
  },
  en: {
    refresh: /refresh from the old account/i,
    before: ['Not read. Note this yourself before you switch over:', 'Whoever had access there no longer has it once you have switched.'],
    after: ['Not read. Look this up yourself in your old account:', 'Whoever had access there does not have it in the new account by itself.'],
    lines: [
      "Who else could open your mailbox or send from it. Outlook's settings say so.",
      "Who you shared each calendar with. Outlook's settings say so.",
      'Who you shared files and folders with in OneDrive.',
    ],
    closed: REPORTING_CLOSED,
    notYet: 'Nothing is listed here yet. Refresh from the old account to see who you shared things with.',
    nothing: 'The old account has been read. You share nothing of what this migration copies.',
    rest: 'What was read, you share with nobody.',
    none: 'Ownpace does not read who you shared with for what this migration copies.',
    reading: 'The old account is being read. This can take a few minutes.',
    lastRead: /^Last read: /,
    others: 'What somebody else shares with you is not on this list. The others who can open it do not come along to the new account.',
    apart: 'In a folder of somebody else, a file is shared separately, perhaps by you. That is not on this list, so look it up in the old account.',
    wholeFolder: 'This shares the whole folder in the new account, with everything that is in it there.',
    wholeItem: 'An item that is itself a folder is shared in the new account with everything that is in it there.',
    byHand: 'Ownpace cannot share these for you. Open the folder to see what you can do.',
    byHandOne: 'Ownpace cannot share this for you. Open the folder to see what you can do.',
    share: 'Share in the new account',
    shareFolder: 'Share this folder in the new account',
    shareItems: 'Share these items in the new account',
    shareItem: 'Share this item in the new account',
    invites: 'Confirm',
    again: 'Press again: this shares the whole folder and sends an invitation',
    accounts: 'Open Accounts',
  },
} as const satisfies Record<Locale, object>;
const LOCALES: readonly Locale[] = ['nl', 'en'];

/** Of a migration that still runs. Its files have switched, so that what is said of the presses is said of ones that are there. */
const list = (grants: ReadonlyArray<Partial<ShareGrantRow>> = [], over: object = {}) => ({
  migrationStatus: 'active',
  beforeCutover: [],
  summary: { total: grants.length, open: grants.length, applied: 0, doneManual: 0, skipped: 0, openManual: 0 },
  grants: grants.map((g, i) => ({
    id: `g-${i}`,
    grantHash: `h-${i}`,
    subject: 'drive_item',
    onLabel: 'Plan.pdf',
    grantee: 'bram@example.org',
    role: 'editor',
    viaLink: false,
    raw: '{}',
    verdict: 'clean',
    verdictTarget: 'a share on the target',
    state: 'open',
    scannedAt: '2027-01-01T10:00:00Z',
    ...g,
  })),
  ...over,
});
const line = (said: NotReadLine, over: Partial<NotRead> = {}): NotRead => ({ ...said, switched: false, ...over });
const ofMicrosoft = (over: Partial<NotRead> = {}): NotRead[] => {
  const { mailbox, calendars, files } = sharingLinesOf('microsoftAccount');
  return [mailbox, calendars, files].map((said) => line(said, over));
};
const answer = (notRead: NotRead[], over: object = {}) => ({
  open: 0,
  kindsRead: 0,
  notRead,
  blindSpots: ['a long paragraph'],
  blindSpotsNl: ['een lange alinea'],
  ...over,
});

function open(locale: Locale): void {
  window.localStorage.setItem('ownpace.locale', locale);
  render(
    <LocaleProvider>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={['/mappings/m1/sharing']}>
          <Routes>
            <Route path="/mappings/:mappingId/sharing" element={<Sharing />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </LocaleProvider>,
  );
}
const refresh = async (locale: Locale) => fireEvent.click(await screen.findByRole('button', { name: WORDS[locale].refresh }));
/** A box by its title: its lines, and what stands under them. */
const boxOf = (title: string) => {
  const box = screen.getByText(title).parentElement!;
  return {
    lines: within(box).getAllByRole('listitem').map((li) => li.textContent),
    under: [...box.querySelectorAll('p')].slice(1).map((p) => p.textContent),
  };
};

beforeEach(() => {
  vi.clearAllMocks();
  fetchSharing.mockResolvedValue(list());
});
afterEach(() => {
  cleanup();
  window.localStorage.removeItem('ownpace.locale');
});

describe.each(LOCALES)('what was not read, in %s', (locale) => {
  const say = WORDS[locale];

  it('before the switch: a title, one short line for each, and one closing line', async () => {
    rescanSharing.mockResolvedValue(answer(ofMicrosoft()));
    open(locale);
    await refresh(locale);
    await screen.findByText(say.before[0]);
    expect(boxOf(say.before[0])).toEqual({ lines: [...say.lines], under: [say.before[1]] });
    expect(screen.queryByText(say.after[0])).not.toBeInTheDocument();
    // Not the paragraphs, which stay for the report and for who reads them today.
    expect(screen.queryByText(/a long paragraph|een lange alinea/)).not.toBeInTheDocument();
  });

  it('of a finished migration: what to do now, and nothing about a switch that is over', async () => {
    fetchSharing.mockResolvedValue(list([], { migrationStatus: 'done', reportingClosed: REPORTING_CLOSED }));
    // As an older row of phases may still say it: the page goes by the migration.
    rescanSharing.mockResolvedValue(answer(ofMicrosoft({ switched: false })));
    open(locale);
    await refresh(locale);
    await screen.findByText(say.after[0]);
    expect(boxOf(say.after[0])).toEqual({ lines: [...say.lines], under: [say.after[1]] });
    expect(document.body.textContent).not.toMatch(/voordat u overstapt|before you switch over/);
  });

  it('with the mail past its switch and the files not: each in its own tense', async () => {
    const [mailbox, calendars, files] = ofMicrosoft() as [NotRead, NotRead, NotRead];
    rescanSharing.mockResolvedValue(answer([{ ...mailbox, switched: true }, calendars, files]));
    open(locale);
    await refresh(locale);
    await screen.findByText(say.after[0]);
    expect(boxOf(say.after[0])).toEqual({ lines: [say.lines[0]], under: [say.after[1]] });
    expect(boxOf(say.before[0])).toEqual({ lines: [say.lines[1], say.lines[2]], under: [say.before[1]] });
  });

  it('that can still be allowed: what to do, and the way to this account, apart from what to note by hand', async () => {
    rescanSharing.mockResolvedValue(answer([line(DROPBOX_SHARING_TO_ALLOW, { needs: 'permission', connectionId: 'c-7' })]));
    open(locale);
    await refresh(locale);
    const said = await screen.findByText(new RegExp(`^${DROPBOX_SHARING_TO_ALLOW[locale]}`));
    expect(within(said).getByRole('link', { name: say.accounts })).toHaveAttribute('href', '/connections#allow-sharing-c-7');
    for (const title of [say.before[0], say.after[0], say.notYet, say.nothing, say.rest]) expect(screen.queryByText(title)).not.toBeInTheDocument();
  });

  it('for a sign-in that has ended: what to do, once for the whole account, and nothing to note by hand', async () => {
    const ended = (about: 'calendar' | 'drive_item'): NotRead => {
      const said = withWhatHelps({ kind: 'not_discoverable', reason: 'r', needs: 'signIn' }, about, { account: 'c-7' }) as { line: NotReadLine };
      return line(said.line, { needs: 'signIn', connectionId: 'c-7' });
    };
    rescanSharing.mockResolvedValue(answer([ended('calendar'), ended('drive_item')]));
    open(locale);
    await refresh(locale);
    const links = await screen.findAllByRole('link', { name: say.accounts });
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/connections']);
    for (const title of [say.before[0], say.after[0], say.notYet, say.nothing, say.rest]) expect(screen.queryByText(title)).not.toBeInTheDocument();
  });

  it('that the appliance can be allowed: what to do, and no page it does not have', async () => {
    rescanSharing.mockResolvedValue(answer([line(DROPBOX_SHARING_TO_ALLOW_ON_THE_APPLIANCE, { needs: 'permission' })]));
    open(locale);
    await refresh(locale);
    await screen.findByText(DROPBOX_SHARING_TO_ALLOW_ON_THE_APPLIANCE[locale]);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('by a server from before the lines: its own paragraphs, under the title that is true', async () => {
    rescanSharing.mockResolvedValue({ open: 0, blindSpots: ['a long paragraph'], blindSpotsNl: ['een lange alinea'] });
    open(locale);
    await refresh(locale);
    await screen.findByText(say.before[0]);
    expect(boxOf(say.before[0])).toEqual({ lines: [locale === 'nl' ? 'een lange alinea' : 'a long paragraph'], under: [] });
  });
});

/** What to note by hand, and that an empty list was read, stood there until somebody left the page (workplan 0052 T8). */
describe.each(LOCALES)('a later visit to the page, in %s', (locale) => {
  const say = WORDS[locale];
  const lastRead = (over: Partial<SharingReading> = {}): SharingReading => ({ at: '2027-01-02T10:00:00Z', kindsRead: 1, fromOthers: false, apartInTheirs: false, notRead: [], ...over });
  const visit = (reading: SharingReading, grants: ReadonlyArray<Partial<ShareGrantRow>> = [], over: object = {}) => {
    fetchSharing.mockResolvedValue(list(grants, { lastRead: reading, ...over }));
    open(locale);
  };

  it('says when it was read, and that nothing is shared', async () => {
    visit(lastRead());
    expect(await screen.findByText(say.lastRead)).toHaveTextContent('2027');
    expect(screen.getByText(say.nothing)).toBeInTheDocument();
    expect(screen.queryByText(say.notYet)).not.toBeInTheDocument();
    expect(rescanSharing).not.toHaveBeenCalled();
  });

  it('says what to note by hand, above the list, and what somebody else shares', async () => {
    visit(lastRead({ kindsRead: 2, notRead: [line(sharingLinesOf('google').mailbox)], fromOthers: true }), [{}]);
    await screen.findByText(say.before[0]);
    expect(boxOf(say.before[0]).lines).toEqual([sharingLinesOf('google').mailbox[locale]]);
    expect(screen.getByText(say.others)).toBeInTheDocument();
    expect(screen.getByText('Plan.pdf')).toBeInTheDocument();
    for (const title of [say.nothing, say.rest, say.none]) expect(screen.queryByText(title)).not.toBeInTheDocument();
  });

  it('of an account that is not read at all says what to note by hand, and not that it was read', async () => {
    visit(lastRead({ kindsRead: 0, notRead: ofMicrosoft() }));
    await screen.findByText(say.before[0]);
    expect(boxOf(say.before[0]).lines).toEqual([...say.lines]);
    for (const title of [say.lastRead, say.notYet, say.nothing, say.rest]) expect(screen.queryByText(title)).not.toBeInTheDocument();
    // And of a finished migration what to look up now.
    cleanup();
    visit(lastRead({ kindsRead: 0, notRead: ofMicrosoft() }), [], { migrationStatus: 'done', reportingClosed: REPORTING_CLOSED });
    await screen.findByText(say.after[0]);
    expect(screen.queryByText(say.before[0])).not.toBeInTheDocument();
  });

  it('gives way to a new reading, and to what that one says', async () => {
    visit(lastRead({ notRead: ofMicrosoft() }));
    await screen.findByText(say.before[0]);
    let answerIt: (said: object) => void = () => {};
    rescanSharing.mockReturnValue(new Promise((resolve) => (answerIt = resolve)));
    await refresh(locale);
    await screen.findByText(say.reading);
    for (const title of [say.before[0], say.lastRead]) expect(screen.queryByText(title)).not.toBeInTheDocument();
    answerIt(answer([], { kindsRead: 1 }));
    await screen.findByText(say.nothing);
    expect(screen.getAllByText(say.nothing)).toHaveLength(1);
    expect(screen.queryByText(say.before[0])).not.toBeInTheDocument();
  });
});

describe.each(LOCALES)('a list that is empty, in %s', (locale) => {
  const say = WORDS[locale];
  const every = [say.notYet, say.nothing, say.rest, say.none];
  /** The one that is said, and none of the others. */
  const only = async (said: string | undefined) => {
    if (said !== undefined) await screen.findByText(said);
    for (const other of every.filter((s) => s !== said)) expect(screen.queryByText(other)).not.toBeInTheDocument();
  };

  // An older server does not say that it was read, and neither does one whose last reading could have brought more.
  it('was not read yet, in words that are as true after an earlier visit', async () => {
    open(locale);
    await only(say.notYet);
    expect(screen.queryByText(say.lastRead)).not.toBeInTheDocument();
  });

  it('was read, and nothing is shared', async () => {
    rescanSharing.mockResolvedValue(answer([], { kindsRead: 1 }));
    open(locale);
    await refresh(locale);
    await only(say.nothing);
  });

  it('was read in part: what was read is shared with nobody, under the box with the rest', async () => {
    rescanSharing.mockResolvedValue(answer([line(sharingLinesOf('google').mailbox)], { kindsRead: 2 }));
    open(locale);
    await refresh(locale);
    await screen.findByText(say.before[0]);
    await only(say.rest);
  });

  it('was not read at all: the box says it, and nothing beside it says more', async () => {
    rescanSharing.mockResolvedValue(answer(ofMicrosoft()));
    open(locale);
    await refresh(locale);
    await screen.findByText(say.before[0]);
    await only(undefined);
  });

  it('is of a migration that copies nothing with a sharing to read: that, and never that it was read', async () => {
    rescanSharing.mockResolvedValue(answer([], { kindsRead: 0 }));
    open(locale);
    await refresh(locale);
    await only(say.none);
  });

  it('of an account with which somebody else shares things says that those are not on it, beside what it says of one’s own', async () => {
    rescanSharing.mockResolvedValue(answer([], { kindsRead: 1, fromOthers: true }));
    open(locale);
    await refresh(locale);
    await only(say.nothing);
    expect(screen.getByText(say.others)).toBeInTheDocument();
    // And so does a list that has rows.
    cleanup();
    fetchSharing.mockResolvedValue(list([{}]));
    open(locale);
    await refresh(locale);
    await screen.findByText(say.others);
  });

  it('of an account where a file in somebody else’s folder is shared by itself says so, and not that nothing is shared', async () => {
    rescanSharing.mockResolvedValue(answer([], { kindsRead: 1, fromOthers: true, apartInTheirs: true }));
    open(locale);
    await refresh(locale);
    await screen.findByText(say.apart);
    await only(undefined);
    expect(screen.getByText(say.others)).toBeInTheDocument();
  });

  it('says nothing of others where there are none', async () => {
    rescanSharing.mockResolvedValue(answer([], { kindsRead: 1, fromOthers: false }));
    open(locale);
    await refresh(locale);
    await only(say.nothing);
    expect(screen.queryByText(say.others)).not.toBeInTheDocument();
  });

  it('is not said to be shared with nobody in the moment before its rows arrive', async () => {
    fetchSharing.mockResolvedValueOnce(list()).mockReturnValue(new Promise(() => {}));
    rescanSharing.mockResolvedValue(answer([], { kindsRead: 1, open: 3 }));
    open(locale);
    await refresh(locale);
    await waitFor(() => expect(fetchSharing).toHaveBeenCalledTimes(2));
    await only(undefined);
  });

  it('is being read: that takes a while, and is said where a screen reader hears it', async () => {
    rescanSharing.mockReturnValue(new Promise(() => {}));
    open(locale);
    await refresh(locale);
    const said = await screen.findByText(say.reading);
    expect(said.closest('[role=status]')).not.toBeNull();
    await only(undefined);
  });

  it('whose reading was refused says why, by itself, under no title of something to note', async () => {
    const why = { message: 'Your organisation was closed.', messageNl: 'Uw organisatie is gesloten.' };
    rescanSharing.mockRejectedValue(Object.assign(new Error('409'), { response: { status: 409, data: { error: 'closed', ...why } } }));
    open(locale);
    await refresh(locale);
    await screen.findByText(locale === 'nl' ? why.messageNl : why.message);
    for (const title of [say.before[0], say.after[0], say.before[1], say.after[1]]) expect(screen.queryByText(title)).not.toBeInTheDocument();
    await only(undefined);
  });
});

describe.each(LOCALES)('a finished migration, in %s', (locale) => {
  it('says that it is in the reader’s language, whatever language the server said it in', async () => {
    fetchSharing.mockResolvedValue(list([{}], { migrationStatus: 'done', reportingClosed: REPORTING_CLOSED }));
    open(locale);
    expect(await screen.findByText(WORDS[locale].closed)).toBeInTheDocument();
    if (locale === 'nl') expect(screen.queryByText(REPORTING_CLOSED)).not.toBeInTheDocument();
  });

  it('and one that is not, does not', async () => {
    fetchSharing.mockResolvedValue(list([{}]));
    open(locale);
    await screen.findByText('Plan.pdf');
    expect(screen.queryByText(WORDS[locale].closed)).not.toBeInTheDocument();
  });
});

/**
 * A FILE THAT IS SHARED BY ITSELF, IN A FOLDER THAT IS SHARED TOO (workplan 0055
 * T6). Dropbox and Nextcloud list what is on the file alone. The page said of
 * everybody the folder is shared with that they were *missing* on the file, and
 * each of them can open it, through the folder.
 */
describe('a file shared by itself in a shared folder', () => {
  const choir = { onLabel: 'Choir', itemKey: '/choir', parentKey: '/', isContainer: true, grantee: 'bram@example.org', role: 'editor' };
  const songs = { onLabel: 'Choir/Songs.pdf', itemKey: '/choir/songs.pdf', parentKey: '/choir', isContainer: false, grantee: 'erik@example.org', role: 'viewer' };

  it.each([
    ['nl', 'Anders gedeeld dan de map zelf · extra: erik@example.org (viewer) · alleen op de map: bram@example.org (editor)'],
    ['en', 'Shared differently from its folder · extra: erik@example.org (viewer) · only on the folder: bram@example.org (editor)'],
  ] as const)('says who has it beside the folder’s people, and calls none of those missing (%s)', async (locale, said) => {
    fetchSharing.mockResolvedValue(list([choir, songs]));
    open(locale);
    expect(await screen.findByText(said)).toBeInTheDocument();
  });
});

/**
 * A PRESS ON A FOLDER SAYS WHAT IT DOES (2027-01-01). In the new account that
 * folder can hold more than this migration brought: what was there already, or
 * another old account's.
 */
describe.each(LOCALES)('a press that shares a folder, in %s', (locale) => {
  const say = WORDS[locale];
  const choir = { onLabel: 'Choir', itemKey: '/choir', parentKey: '/', isContainer: true };
  const songs = { onLabel: 'Choir/Songs.pdf', itemKey: '/choir/songs.pdf', parentKey: '/choir', isContainer: false };
  const dates = { onLabel: 'Choir/Dates.pdf', itemKey: '/choir/dates.pdf', parentKey: '/choir', isContainer: false };

  it('says beside the button, and on it once it is armed, that it is the whole folder', async () => {
    // One of which the old account did not say where it is stands by itself.
    fetchSharing.mockResolvedValue(list([{ onLabel: 'Choir', isContainer: true }]));
    open(locale);
    const button = await screen.findByRole('button', { name: say.share });
    expect(screen.getByText(new RegExp(say.wholeFolder))).toBeInTheDocument();
    fireEvent.click(button);
    expect(await screen.findByRole('button', { name: say.again })).toBeInTheDocument();
  });

  it('and so does the press for a folder with all that is shared in it, where the folder itself is', async () => {
    fetchSharing.mockResolvedValue(list([choir, songs, dates]));
    open(locale);
    fireEvent.click(await screen.findByRole('button', { name: say.shareFolder }));
    expect(screen.getByText(say.wholeFolder)).toBeInTheDocument();
  });

  it('and not where only files in it are shared, nor for a file', async () => {
    fetchSharing.mockResolvedValue(list([songs, dates]));
    open(locale);
    fireEvent.click(await screen.findByRole('button', { name: say.shareItems }));
    expect(screen.queryByText(new RegExp(say.wholeFolder))).not.toBeInTheDocument();
    cleanup();
    fetchSharing.mockResolvedValue(list([{}]));
    open(locale);
    await screen.findByRole('button', { name: say.share });
    expect(screen.queryByText(new RegExp(say.wholeFolder))).not.toBeInTheDocument();
  });

  // It shares each of the items, and never the folder around them (2027-01-02): the press said that it shared the folder.
  it('says the items, and nowhere the folder, where the folder itself is not shared', async () => {
    fetchSharing.mockResolvedValue(list([songs, dates]));
    open(locale);
    expect(await screen.findByText('2 items')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: say.shareItems }));
    const panel = screen.getByRole('group', { name: say.shareItems });
    fireEvent.click(within(panel).getByRole('button', { name: say.invites }));
    // Without a number: it would be how many people, and be read as how many items.
    expect(within(panel).getByRole('button', { name: say.shareItems })).toBeInTheDocument();
    expect(screen.queryByText(new RegExp(say.shareFolder))).not.toBeInTheDocument();
  });

  it('says one item for one', async () => {
    fetchSharing.mockResolvedValue(list([songs]));
    open(locale);
    expect(await screen.findByText('1 item')).toBeInTheDocument();
    expect(screen.queryByText('1 items')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: say.shareItem })).toBeInTheDocument();
  });

  it('and says the items that are left, once the folder itself is settled', async () => {
    fetchSharing.mockResolvedValue(list([{ ...choir, state: 'skipped' }, songs, dates]));
    open(locale);
    expect(await screen.findByRole('button', { name: say.shareItems })).toBeInTheDocument();
    expect(screen.queryByText(new RegExp(say.shareFolder))).not.toBeInTheDocument();
  });

  // *The whole folder* was read as the one in the title, which the card calls not shared itself (workplan 0052 T10).
  it('says of the items which of them is shared with all that is in it: the one that is a folder itself', async () => {
    const plays = { onLabel: 'Choir/Plays', itemKey: '/choir/plays', parentKey: '/choir', isContainer: true };
    fetchSharing.mockResolvedValue(list([songs, plays]));
    open(locale);
    fireEvent.click(await screen.findByRole('button', { name: say.shareItems }));
    expect(screen.getByText(say.wholeItem)).toBeInTheDocument();
    expect(screen.queryByText(say.wholeFolder)).not.toBeInTheDocument();
    cleanup();
    // Where the folder in the title is shared, all of it is, and that is said of it alone.
    fetchSharing.mockResolvedValue(list([choir, songs, plays]));
    open(locale);
    fireEvent.click(await screen.findByRole('button', { name: say.shareFolder }));
    expect(screen.getByText(say.wholeFolder)).toBeInTheDocument();
    expect(screen.queryByText(say.wholeItem)).not.toBeInTheDocument();
  });

  // It said *Open the folder to share items in the new account*, and in it no row had a press (workplan 0052 T10).
  it('is not promised where there is none: a folder of links, or of what somebody has to share themselves', async () => {
    const link = { viaLink: true, grantee: undefined, verdict: 'manual' } as const;
    for (const beforeCutover of [[], ['drive_item']]) {
      fetchSharing.mockResolvedValue(list([{ ...songs, ...link }, { ...dates, ...link }], { beforeCutover }));
      open(locale);
      await screen.findByText(say.byHand);
      fireEvent.click(screen.getByRole('button', { name: /not itself shared|zelf niet gedeeld/ }));
      expect(screen.getByText('Choir/Songs.pdf')).toBeInTheDocument();
      expect(screen.queryAllByRole('button', { name: say.share })).toEqual([]);
      cleanup();
    }
    // One that is left is one.
    fetchSharing.mockResolvedValue(list([{ ...songs, verdict: 'manual' }, { ...dates, verdict: 'manual', state: 'done_manual' }]));
    open(locale);
    await screen.findByText(say.byHandOne);
    cleanup();
    // And where one of them can be shared, the press for that one is there, and nothing says that it cannot.
    fetchSharing.mockResolvedValue(list([songs, { ...dates, verdict: 'manual' }]));
    open(locale);
    await screen.findByRole('button', { name: say.shareItem });
    for (const line of [say.byHand, say.byHandOne]) expect(screen.queryByText(line)).not.toBeInTheDocument();
  });
});

describe('a right that no press may make again', () => {
  it.each([
    ['name', 'viewer, geen adres bekend', 'viewer, no address known'],
    ['partly', 'viewer, niet alles erin', 'viewer, not everything in it'],
    ['domain', 'viewer, iedereen in de organisatie', 'viewer, everyone in the organisation'],
  ] as const)('says why in the reader’s language (%s)', async (mark, nl, en) => {
    fetchSharing.mockResolvedValue(list([{ role: fileRole('viewer', mark), verdict: 'manual' }]));
    open('nl');
    expect(await screen.findByText(nl)).toBeInTheDocument();
    cleanup();
    open('en');
    expect(await screen.findByText(en)).toBeInTheDocument();
  });
});

describe('a right that a group has', () => {
  it('is said as a group’s in the reader’s language, behind the old account’s own word', async () => {
    fetchSharing.mockResolvedValue(list([{ grantee: 'Team', role: fileRole('editor', 'group'), verdict: 'manual' }]));
    open('nl');
    expect(await screen.findByText('editor, als groep')).toBeInTheDocument();
    expect(document.body.textContent).not.toContain('(group)');
  });

  it('and so it is for a folder that folds its contents, without brackets in brackets', async () => {
    const shared = { grantee: 'Team', role: fileRole('editor', 'group'), verdict: 'manual' as const };
    fetchSharing.mockResolvedValue(
      list([
        { ...shared, onLabel: 'Choir', itemKey: '/choir', parentKey: '/', isContainer: true },
        { ...shared, onLabel: 'Choir/Songs.pdf', itemKey: '/choir/songs.pdf', parentKey: '/choir', isContainer: false },
        { ...shared, onLabel: 'Choir/Dates.pdf', itemKey: '/choir/dates.pdf', parentKey: '/choir', isContainer: false },
      ]),
    );
    open('nl');
    expect(await screen.findByText(/Team \(editor, als groep\)/)).toBeInTheDocument();
  });
});
