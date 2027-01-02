// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A PRESS OFFERED BEFORE THE SWITCH (workplan 0052 T10; the owner, 2027-01-02).
 *
 * A share is made once its own kind of data has switched over, and the door says no before that (ADR-0032 §5). The page *Sharing* did not
 * know it. It let somebody confirm each address of a folder and press twice, and only then the card said that it was too early. They
 * thought that it had shared, and went to look for the mail.
 *
 * Now the list says for which kinds of share the press waits (`beforeCutover`), asked of the door's own gate (`sharesBeforeCutover` in
 * core). Held here, in both languages:
 *  - what waits has no press, for one row, for a folder or for the items in one, and no address to check;
 *  - one line near the top says when it can be done and what can be done now, however many cards there are;
 *  - *Mark done* and *Skip* are there as before;
 *  - where one kind has switched and another has not, only the one that waits is without its press;
 *  - and the door's own refusal stays in the card, for a switch that was undone since the list was read.
 *
 * And a refresh that gets no answer says that it was the refresh, and its line goes at the next press. It said *The request did not
 * complete.* on top of the page until the next refresh, and people read that as the answer to a press whose own reason stood in its card.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import type { ShareGrantRow } from '@openmig/shared';

const service = vi.hoisted(() => {
  class DecisionRefusedError extends Error {
    readonly refusal: { error: string; message: string; messageNl: string };
    constructor(refusal: { error: string; message: string; messageNl: string }) {
      super(refusal.message);
      this.refusal = refusal;
    }
  }
  return { fetchSharing: vi.fn(), rescanSharing: vi.fn(), decideSharing: vi.fn(), applyShareFolder: vi.fn(), DecisionRefusedError };
});
vi.mock('../services/operating-service', () => service);
vi.mock('../services/address-change-service', () => ({ fetchAddressChanges: async () => ({ rows: [], door: 'api', file: null }) }));

import Sharing from './Sharing.tsx';
import { STRINGS } from '../i18n/strings.ts';
import { LocaleProvider } from '../i18n/index.tsx';

type Locale = 'en' | 'nl';
const LOCALES: readonly Locale[] = ['nl', 'en'];
const WORDS = {
  nl: {
    files: 'Ownpace kan bestanden en mappen pas na de overstap voor u delen. Afvinken en overslaan kan nu al.',
    calendars: "Ownpace kan agenda's pas na de overstap voor u delen. Afvinken en overslaan kan nu al.",
    both: "Ownpace kan agenda's, bestanden en mappen pas na de overstap voor u delen. Afvinken en overslaan kan nu al.",
    noAnswer: 'Bij het lezen van het oude account kwam geen antwoord. Probeer het later opnieuw.',
    tooEarly: 'Delen kan pas na de overstap van de bestanden, en die is nog niet geweest.',
  },
  en: {
    files: 'Ownpace can only share files and folders for you after the switch. You can already mark rows done or skip them.',
    calendars: 'Ownpace can only share calendars for you after the switch. You can already mark rows done or skip them.',
    both: 'Ownpace can only share calendars, files and folders for you after the switch. You can already mark rows done or skip them.',
    noAnswer: 'Reading the old account got no answer. Try again later.',
    tooEarly: 'Shares on this migration’s files are applied once the files are cut over, not before.',
  },
} as const satisfies Record<Locale, object>;
/** What every press that shares says, for a row, a folder and the items in one, and what the line near the top begins with. */
const SHARES = / in (the new|het nieuwe) account/;
const WAITS = /^Ownpace (can only share|kan .* pas na de overstap)/;

const row = (over: Partial<ShareGrantRow> & { id: string }): ShareGrantRow => ({
  grantHash: `hash-${over.id}`,
  subject: 'drive_item',
  onLabel: 'Plan.pdf',
  grantee: 'bram@example.org',
  role: 'editor',
  viaLink: false,
  raw: '{}',
  verdict: 'clean',
  verdictTarget: 'a share on the target',
  state: 'open',
  scannedAt: '2027-01-02T10:00:00Z',
  ...over,
});
/** A folder that is shared, and a file in it. */
const CHOIR = [
  row({ id: 'choir', onLabel: 'Choir', itemKey: '/choir', parentKey: '/', isContainer: true }),
  row({ id: 'songs', onLabel: 'Choir/Songs.pdf', itemKey: '/choir/songs.pdf', parentKey: '/choir', isContainer: false }),
];
/** Two files that are shared, in a folder that is not. */
const GARDEN = ['Seeds', 'Tools'].map((name) =>
  row({ id: name, onLabel: `Garden/${name}.pdf`, itemKey: `/garden/${name}`, parentKey: '/garden', isContainer: false }),
);
/** One that the old account did not place, and a calendar, which sits in no folder. */
const ALONE = row({ id: 'alone', onLabel: 'Budget.xlsx' });
const FAMILY = row({ id: 'family', subject: 'calendar', onLabel: 'Family', grantee: 'anna', role: 'read-write', itemKey: '/calendars/bea/family/' });

/** The list as the server answers it. Without `beforeCutover` it is one from before the field. */
const listed = (grants: readonly ShareGrantRow[], beforeCutover?: readonly string[]) => ({
  migrationStatus: 'active',
  summary: { total: grants.length, open: grants.length, applied: 0, doneManual: 0, skipped: 0, openManual: 0 },
  ...(beforeCutover === undefined ? {} : { beforeCutover }),
  grants,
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
const button = (locale: Locale, key: keyof (typeof STRINGS)['en']) => screen.getAllByRole('button', { name: STRINGS[locale][key] });
const cardOf = (label: string) => screen.getByText(label).closest('li')!;
/** Every lid on the page, lifted. */
const liftTheLids = () => screen.getAllByRole('button', { expanded: false }).forEach((lid) => fireEvent.click(lid));

beforeEach(() => {
  vi.resetAllMocks();
});
afterEach(() => {
  cleanup();
  window.localStorage.removeItem('ownpace.locale');
});

describe.each(LOCALES)('before the switch, in %s', (locale) => {
  const say = WORDS[locale];

  it('nothing that waits has a press that shares, under a lid neither, and one line near the top says when', async () => {
    service.fetchSharing.mockResolvedValue(listed([...CHOIR, ...GARDEN, ALONE], ['drive_item']));
    open(locale);
    const line = await screen.findByText(say.files);
    liftTheLids();
    for (const { onLabel } of [CHOIR[1]!, ...GARDEN, ALONE]) expect(screen.getByText(onLabel)).toBeInTheDocument();
    expect(screen.queryAllByRole('button', { name: SHARES })).toEqual([]);
    expect(screen.queryAllByRole('textbox'), 'an address to check for a press that is not there').toEqual([]);
    expect(screen.getAllByText(WAITS)).toEqual([line]);
    expect(line.compareDocumentPosition(cardOf('Budget.xlsx')) & Node.DOCUMENT_POSITION_FOLLOWING, 'the line stands under the cards').toBeTruthy();
    // What can be done until then, for each row and for each folder.
    expect(button(locale, 'sharing.done')).toHaveLength(5);
    expect(button(locale, 'sharing.skip')).toHaveLength(5);
    for (const key of ['sharing.group.doneAll', 'sharing.group.skipAll'] as const) {
      expect(screen.getAllByRole('button', { name: `${STRINGS[locale][key]} (2)` })).toHaveLength(2);
    }
  });

  it('and once they have switched, every press is there, and no line', async () => {
    service.fetchSharing.mockResolvedValue(listed([...CHOIR, ...GARDEN, ALONE], []));
    open(locale);
    await screen.findByText('Budget.xlsx');
    expect(button(locale, 'sharing.group.applyFolder')).toHaveLength(1);
    expect(button(locale, 'sharing.group.applyItems.many')).toHaveLength(1);
    expect(button(locale, 'sharing.apply')).toHaveLength(1);
    expect(screen.queryByText(WAITS)).toBeNull();
  });

  it('of calendars and files, only the kind that waits is without its press, and the line names that one', async () => {
    for (const [beforeCutover, waits, other, said] of [
      [['drive_item'], 'Budget.xlsx', 'Family', say.files],
      [['calendar'], 'Family', 'Budget.xlsx', say.calendars],
    ] as const) {
      service.fetchSharing.mockResolvedValue(listed([ALONE, FAMILY], beforeCutover));
      open(locale);
      expect(await screen.findAllByText(WAITS)).toEqual([screen.getByText(said)]);
      const share = { name: STRINGS[locale]['sharing.apply'] };
      expect(within(cardOf(waits)).queryByRole('button', share)).toBeNull();
      expect(within(cardOf(waits)).getByRole('button', { name: STRINGS[locale]['sharing.done'] })).toBeInTheDocument();
      expect(within(cardOf(other)).getByRole('button', share)).toBeInTheDocument();
      cleanup();
    }
    service.fetchSharing.mockResolvedValue(listed([ALONE, FAMILY], ['calendar', 'drive_item']));
    open(locale);
    expect(await screen.findAllByText(WAITS)).toEqual([screen.getByText(say.both)]);
    expect(screen.queryAllByRole('button', { name: SHARES })).toEqual([]);
  });

  // For a link, or a step of their own, the switch changes nothing: no press of ours is held back.
  it('says nothing of it where no press is held back', async () => {
    const link = row({ id: 'link', onLabel: 'Poster.pdf', grantee: undefined, viaLink: true, verdict: 'manual' });
    service.fetchSharing.mockResolvedValue(listed([link, { ...ALONE, verdict: 'manual' }, { ...FAMILY, state: 'skipped' }], ['calendar', 'drive_item']));
    open(locale);
    await screen.findByText('Poster.pdf');
    expect(screen.queryByText(WAITS)).toBeNull();
  });
});

describe('before the switch', () => {
  it('a row is marked done, and a folder skipped, as at any other time', async () => {
    service.fetchSharing.mockResolvedValue(listed([...CHOIR, ALONE], ['drive_item']));
    service.decideSharing.mockResolvedValue({ status: 'ok' });
    open('en');
    await screen.findByText(WORDS.en.files);
    fireEvent.click(within(cardOf('Budget.xlsx')).getByRole('button', { name: 'Mark done' }));
    await waitFor(() => expect(service.decideSharing).toHaveBeenCalledWith('m1', 'alone', { action: 'done' }));
    fireEvent.click(screen.getByRole('button', { name: 'Skip all (2)' }));
    await waitFor(() => expect(service.decideSharing).toHaveBeenCalledTimes(3));
    expect(service.decideSharing.mock.calls.slice(1)).toEqual([
      ['m1', 'choir', { action: 'skip' }],
      ['m1', 'songs', { action: 'skip' }],
    ]);
  });

  it('the list read again after the switch has the presses, and no line any more', async () => {
    service.fetchSharing.mockResolvedValueOnce(listed([ALONE], ['drive_item'])).mockResolvedValue(listed([ALONE], []));
    service.rescanSharing.mockResolvedValue({ open: 1, kindsRead: 1, notRead: [], blindSpots: [] });
    open('en');
    await screen.findByText(WORDS.en.files);
    fireEvent.click(screen.getByRole('button', { name: STRINGS.en['sharing.rescan'] }));
    expect(await screen.findByRole('button', { name: 'Share in the new account' })).toBeInTheDocument();
    expect(screen.queryByText(WAITS)).toBeNull();
  });

  it('and where the switch is undone while the addresses of a folder are open, they go with the next reading, and so does the press', async () => {
    service.fetchSharing.mockResolvedValueOnce(listed(CHOIR, [])).mockResolvedValue(listed(CHOIR, ['drive_item']));
    service.rescanSharing.mockResolvedValue({ open: 2, kindsRead: 1, notRead: [], blindSpots: [] });
    open('en');
    fireEvent.click(await screen.findByRole('button', { name: STRINGS.en['sharing.group.applyFolder'] }));
    expect(screen.getByRole('textbox', { name: STRINGS.en['sharing.group.addressLabel'] })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: STRINGS.en['sharing.rescan'] }));
    await screen.findByText(WORDS.en.files);
    expect(screen.queryAllByRole('textbox')).toEqual([]);
    expect(screen.queryAllByRole('button', { name: SHARES })).toEqual([]);
  });

  it('a server from before this says nothing of it: its presses are there, and its door decides', async () => {
    service.fetchSharing.mockResolvedValue(listed([ALONE]));
    open('en');
    expect(await screen.findByRole('button', { name: 'Share in the new account' })).toBeInTheDocument();
    expect(screen.queryByText(WAITS)).toBeNull();
  });
});

/**
 * THE LINE ON TOP IS THE REFRESH'S, AND NEVER A PRESS'S. A reading of the old account takes minutes, and where its answer does not come
 * the server may have finished it all the same. So the list is there, and somebody goes on with it.
 */
describe.each(LOCALES)('a refresh that gets no answer, in %s', (locale) => {
  const say = WORDS[locale];
  const t = (key: keyof (typeof STRINGS)['en']) => STRINGS[locale][key];
  const press = async (name: string) => fireEvent.click(await screen.findByRole('button', { name }));
  const refresh = () => press(t('sharing.rescan'));
  /** Each press that the door refuses, with the card that says why. The switch was undone since the list was read, so each was offered. */
  const REFUSED = {
    'for one row': { card: 'Budget.xlsx', send: async () => (await press(t('sharing.apply')), await press(t('sharing.applyArmed'))) },
    'for the items in a folder': {
      card: t('sharing.group.unnamedFolder'),
      send: async () => {
        await press(t('sharing.group.applyItems.many'));
        await press(t('sharing.group.confirmOne'));
        await press(t('sharing.group.applyItems.many'));
        await press(t('sharing.group.applyFolderArmed'));
      },
    },
    'that skips a folder': { card: t('sharing.group.unnamedFolder'), send: () => press(`${t('sharing.group.skipAll')} (2)`) },
  };
  beforeEach(() => {
    service.fetchSharing.mockResolvedValue(listed([...GARDEN, ALONE], []));
    service.rescanSharing.mockRejectedValue(Object.assign(new Error('502'), { response: { status: 502, data: '<html>502 Bad Gateway</html>' } }));
    const tooEarly = new service.DecisionRefusedError({ error: 'not_cut_over', message: WORDS.en.tooEarly, messageNl: WORDS.nl.tooEarly });
    service.decideSharing.mockRejectedValue(tooEarly);
    service.applyShareFolder.mockRejectedValue(tooEarly);
  });

  it.each(Object.entries(REFUSED))('says that it was the refresh, and goes at a press %s, whose reason stands in its card', async (_which, { card, send }) => {
    open(locale);
    await refresh();
    await screen.findByText(say.noAnswer);
    expect(screen.queryByText(t('common.requestFailed')), 'a line that says neither what nor why').toBeNull();
    await send();
    expect(await within(cardOf(card)).findByRole('alert')).toHaveTextContent(say.tooEarly);
    for (const line of [say.noAnswer, t('common.requestFailed')]) expect(screen.queryByText(line)).toBeNull();
  });

  it('and where it fails after such a press, it says so beside the reason in that card', async () => {
    open(locale);
    await REFUSED['for one row'].send();
    await within(cardOf('Budget.xlsx')).findByRole('alert');
    await refresh();
    await screen.findByText(say.noAnswer);
    expect(within(cardOf('Budget.xlsx')).getByText(say.tooEarly)).toBeInTheDocument();
    expect(screen.queryByText(t('common.requestFailed'))).toBeNull();
  });

  it('a refresh that was refused with a reason keeps its line: that is true until somebody refreshes again', async () => {
    const closed = { message: 'Your organisation was closed.', messageNl: 'Uw organisatie is gesloten.' };
    service.rescanSharing.mockRejectedValue(Object.assign(new Error('409'), { response: { status: 409, data: { error: 'account_closed', ...closed } } }));
    open(locale);
    await refresh();
    const said = await screen.findByText(locale === 'nl' ? closed.messageNl : closed.message);
    await REFUSED['for one row'].send();
    await within(cardOf('Budget.xlsx')).findByRole('alert');
    expect(said).toBeInTheDocument();
  });
});
