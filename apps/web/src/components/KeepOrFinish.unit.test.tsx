// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * KEEP IT, OR FINISH IT?, ON THE SCREENS (terms §8, *you answer in one click*;
 * workplan 0189 T21). On which migrations the question stands is the server's
 * (`keep-or-finish.unit.test.ts` in the managed package). Held here:
 *
 *  - why it is asked, since when, and what it costs, in both languages, and the
 *    same words as the mail that asks it;
 *  - what each answer does stands beside its button and is read with it, before
 *    the press;
 *  - *Keep* is one click. The answer is said where the button was, takes the
 *    keyboard with it, and stays while the list around it moves on;
 *  - *Finish* is the way to the Finish page, never an ending by itself.
 */

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { renderEvent, type KeepOrFinishQuestion, type MappingAttention, type NothingLeft } from '@openmig/shared';
import { LocaleProvider } from '../i18n/index.tsx';
import { en, nl } from '../i18n/strings/finish.ts';
import { nl as migrationWords } from '../i18n/strings/migrations.ts';
import { mappingApi } from '../services/mapping-service.ts';
import { AttentionSummary } from './AttentionSummary.tsx';
import { KeepOrFinish, KeepOrFinishLink } from './KeepOrFinish.tsx';

const ID = '0189c4e3-e29b-41d4-a716-446655440031';
const SINCE = '2026-11-28T12:00:00.000Z';
const ASKED: KeepOrFinishQuestion = { why: 'copied', since: SINCE };

let client: QueryClient;
let keep: MockInstance<typeof mappingApi.keep>;

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  keep = vi.spyOn(mappingApi, 'keep').mockResolvedValue({ kept: true, askedAgainFrom: '2027-03-30T12:00:00.000Z' });
});
afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

const show = (ui: React.ReactElement, locale: 'en' | 'nl' = 'nl') => {
  localStorage.setItem('ownpace.locale', locale);
  return render(
    <QueryClientProvider client={client}>
      <LocaleProvider>
        <MemoryRouter>{ui}</MemoryRouter>
      </LocaleProvider>
    </QueryClientProvider>,
  );
};
const card = (question: KeepOrFinishQuestion = ASKED) => (
  <KeepOrFinish mappingId={ID} name="Gmail naar Soverin" question={question} />
);

describe('the question', () => {
  it('says why and since when, that it costs nothing, and what each answer does', () => {
    show(card());
    const group = screen.getByRole('group', { name: 'Gmail naar Soverin: houden of afronden?' });
    expect(group).toHaveTextContent('Houden of afronden?');
    expect(group).toHaveTextContent('Alles is gekopieerd sinds 28 november 2026. Dit kost u niets.');
    expect(within(group).getByRole('button', { name: 'Houden' })).toHaveAccessibleDescription(
      'Er verandert niets. We vragen het over drie maanden opnieuw.',
    );
    const finish = within(group).getByRole('link', { name: 'Afronden' });
    expect(finish).toHaveAccessibleDescription(
      'Het kopiëren stopt. Wat gekopieerd is, blijft staan. De app helpt u er stap voor stap bij.',
    );
    expect(finish).toHaveAttribute('href', `/mappings/${ID}/finish`);
  });

  it('names the plan it counts for, and says before the press that Keep confirms it', () => {
    show(card({ ...ASKED, plan: 'small' }));
    expect(screen.getByRole('group')).toHaveTextContent('telt ze mee voor uw pakket, deze maand Klein.');
    expect(screen.getByRole('group')).not.toHaveTextContent('Dit kost u niets.');
    expect(screen.getByRole('button', { name: 'Houden' })).toHaveAccessibleDescription(
      'Er verandert niets, en u bevestigt dat de migratie meetelt voor uw pakket. We vragen het over drie maanden opnieuw.',
    );
  });

  // The Finish page refuses both until then (0170 D8, and `PHASES_A_DATA_TYPE_ENDS_FROM`).
  it.each([
    ['paused', 'Kies daarvoor eerst Controleer en start.', 'mappings.action.reviewAndStart'],
    ['recent_copied', 'Kies daarvoor eerst Alles kopiëren.', 'hub.window.copyEverything'],
  ] as const)('%s: says what comes before Finish, by the name of its button', (why, first, button) => {
    show(card({ ...ASKED, why }));
    expect(first).toContain(migrationWords[button]);
    expect(screen.getByRole('link', { name: 'Afronden' })).toHaveAccessibleDescription(
      `${first} Daarna helpt de app u er stap voor stap bij.`,
    );
  });

  it('is there in English', () => {
    show(card({ ...ASKED, why: 'paused', plan: 'medium' }), 'en');
    const group = screen.getByRole('group', { name: 'Gmail naar Soverin: keep it, or finish it?' });
    expect(group).toHaveTextContent('Paused since November 28, 2026. Nothing is copied, and the migration keeps its place.');
    expect(group).toHaveTextContent('Until you finish it, it counts for your plan, Medium this month.');
  });

  it('is not drawn where none stands', () => {
    const { container } = show(<KeepOrFinish mappingId={ID} name="Gmail naar Soverin" question={undefined} />);
    expect(container.textContent).toBe('');
  });

  it('gives its reasons in the words of the mail that asks it', () => {
    for (const [locale, words] of [
      ['en', en],
      ['nl', nl],
    ] as const) {
      for (const why of ['copied', 'recent_copied', 'kept_copying', 'paused'] satisfies NothingLeft[]) {
        const { body } = renderEvent(
          { kind: 'keep_or_finish', migrations: [{ mapping: { id: ID }, why, since: 'DAY' }] },
          locale,
        );
        expect(body).toContain(words[`keepOrFinish.why.${why}`].replace('{since}', 'DAY'));
        expect(body).toContain(words['keepOrFinish.free']);
        // The button beside it says *Finish*; the mail begins its sentence with the word.
        const [, ...rest] = words['keepOrFinish.finish.does'].split('. ');
        expect(body).toContain(rest.join('. '));
        // Both say what comes first, by the same button, where something does.
        for (const button of [words === nl ? 'Controleer en start' : 'Review and start', words === nl ? 'Alles kopiëren' : 'Copy everything']) {
          const does = why === 'paused' || why === 'recent_copied' ? words[`keepOrFinish.finish.does.${why}`] : '';
          expect(new RegExp(`(first|eerst) ${button}|${button} first`).test(body), `${locale} ${why}: ${button}`).toBe(does.includes(button));
        }
      }
    }
  });
});

describe('Keep', () => {
  it('is one click: the answer is said where the button was, and the keyboard goes with it', async () => {
    const invalidated = vi.spyOn(client, 'invalidateQueries');
    show(card());
    fireEvent.click(screen.getByRole('button', { name: 'Houden' }));
    const said = await screen.findByRole('status');
    expect(said).toHaveTextContent('U houdt deze migratie. Op 30 maart 2027 vragen we het opnieuw.');
    expect(said).toHaveFocus();
    expect(screen.queryByRole('button')).toBeNull();
    expect(keep).toHaveBeenCalledExactlyOnceWith(ID);
    expect(invalidated).toHaveBeenCalledWith({ queryKey: ['attention'] });
  });

  it('has the keyboard on the answer in the instant that the answer is there, not one later', async () => {
    const onIt: boolean[] = [];
    const watch = new MutationObserver(() => {
      const said = document.querySelector('[data-kept]');
      if (said) onIt.push(document.activeElement === said);
    });
    watch.observe(document.body, { childList: true, subtree: true });
    show(card());
    fireEvent.click(screen.getByRole('button', { name: 'Houden' }));
    await screen.findByRole('status');
    watch.disconnect();
    expect(onIt[0]).toBe(true);
  });

  it('sends one answer for two quick presses, and keeps its focus while it works', async () => {
    let answer!: (a: { kept: boolean; askedAgainFrom: string | null }) => void;
    keep.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    show(card());
    const button = screen.getByRole('button', { name: 'Houden' });
    button.focus();
    fireEvent.click(button);
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).toHaveFocus();
    expect(keep).toHaveBeenCalledTimes(1);
    await act(async () => answer({ kept: false, askedAgainFrom: null }));
    expect(await screen.findByRole('status')).toHaveTextContent('Deze vraag is al beantwoord.');
  });

  it('that did not go through says so, and can be pressed again', async () => {
    keep.mockRejectedValueOnce(new Error('geen verbinding'));
    show(card());
    fireEvent.click(screen.getByRole('button', { name: 'Houden' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Niet gelukt: geen verbinding');
    fireEvent.click(screen.getByRole('button', { name: 'Houden' }));
    expect(await screen.findByRole('status')).toHaveTextContent('U houdt deze migratie.');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('with a day on it, since nobody confirmed it for a year (terms §8, the second commitment)', () => {
  const STOPS = { ...ASKED, plan: 'small', stopsFrom: '2028-03-01' };

  it('says why, on which day it stops, and that it counts no more then', () => {
    show(card(STOPS));
    const group = screen.getByRole('group', { name: 'Gmail naar Soverin: houden of afronden?' });
    expect(group).toHaveTextContent('Alles is gekopieerd sinds 28 november 2026.');
    expect(group).toHaveTextContent(
      'We rekenen niet langer dan twaalf maanden zonder dat u dat bevestigt. Zonder antwoord wordt er vanaf 1 maart 2028 niets meer gekopieerd, en telt de migratie niet meer mee.',
    );
    expect(screen.getByRole('button', { name: 'Houden' })).toHaveAccessibleDescription(
      'Er verandert niets, en u bevestigt dat de migratie meetelt voor uw pakket. We vragen het over drie maanden opnieuw.',
    );
  });

  it('where something is still left to do it says when it was last confirmed, and promises no day it asks again', async () => {
    keep.mockResolvedValue({ kept: true, askedAgainFrom: null });
    show(card({ ...STOPS, why: 'a_year', since: '2027-03-15T10:00:00.000Z' }));
    expect(screen.getByRole('group')).toHaveTextContent('U hebt deze migratie voor het laatst bevestigd op 15 maart 2027.');
    expect(screen.getByRole('button', { name: 'Houden' })).toHaveAccessibleDescription(
      'Er verandert niets, en u bevestigt dat de migratie meetelt voor uw pakket.',
    );
    // It may be paused, or copy only the last 90 days: what is said of Finish holds in each.
    expect(screen.getByRole('link', { name: 'Afronden' })).toHaveAccessibleDescription(
      'Wat gekopieerd is, blijft staan. De app helpt u er stap voor stap bij.',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Houden' }));
    expect(await screen.findByRole('status')).toHaveTextContent(/^U houdt deze migratie\.$/);
  });

  it('is there in English', () => {
    show(card({ ...STOPS, why: 'a_year', since: '2027-03-15T10:00:00.000Z' }), 'en');
    const group = screen.getByRole('group');
    expect(group).toHaveTextContent('You last confirmed this migration on March 15, 2027.');
    expect(group).toHaveTextContent(
      'We do not bill longer than twelve months unless you confirm it. Without an answer nothing is copied from March 1, 2028, and the migration no longer counts.',
    );
  });

  it('on a page that lists everybody the line has the day too', () => {
    show(<KeepOrFinishLink mappingId={ID} name="Gmail naar Soverin" question={STOPS} />);
    expect(screen.getByText(/Stopt op 1 maart 2028, tenzij u kiest\./)).toBeInTheDocument();
  });
});

describe('from one migration to the next', () => {
  it('the answer stays with the migration it was given for, and the next is asked its own question', async () => {
    const page = (mappingId: string, name: string, question: KeepOrFinishQuestion | undefined) => (
      <QueryClientProvider client={client}>
        <LocaleProvider>
          <MemoryRouter>
            <KeepOrFinish mappingId={mappingId} name={name} question={question} />
          </MemoryRouter>
        </LocaleProvider>
      </QueryClientProvider>
    );
    localStorage.setItem('ownpace.locale', 'nl');
    const { rerender } = render(page(ID, 'Gmail naar Soverin', ASKED));
    fireEvent.click(screen.getByRole('button', { name: 'Houden' }));
    await screen.findByRole('status');
    // The migration's page stays mounted when the address names another one.
    rerender(page('another', 'Drive naar Nextcloud', { ...ASKED, why: 'paused' }));
    expect(screen.getByRole('group', { name: 'Drive naar Nextcloud: houden of afronden?' })).toBeInTheDocument();
    expect(screen.queryByRole('status')).toBeNull();
  });
});

describe('under Needs you', () => {
  const row = (over: Partial<MappingAttention>): MappingAttention => ({
    mappingId: ID,
    name: 'Gmail naar Soverin',
    pendingDecisions: 0,
    deletionsWaiting: 0,
    movesWaiting: 0,
    failuresWaiting: 0,
    readyForCutover: false,
    autoApplied: 0,
    sharingOpen: 0,
    ...over,
  });

  it('is asked right there, and its row keeps the answer after the list moved on', async () => {
    const page = (mappings: MappingAttention[]) => (
      <QueryClientProvider client={client}>
        <LocaleProvider>
          <MemoryRouter>
            <AttentionSummary mappings={mappings} />
          </MemoryRouter>
        </LocaleProvider>
      </QueryClientProvider>
    );
    localStorage.setItem('ownpace.locale', 'nl');
    const { rerender } = render(page([row({ keepOrFinish: ASKED })]));
    expect(screen.queryByText('1 loopt vanzelf, er wacht niets.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Houden' }));
    await screen.findByRole('status');
    rerender(page([row({})]));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('U houdt deze migratie.'));
    expect(screen.getByText('Gmail naar Soverin')).toBeInTheDocument();
  });
});

describe('on a page that lists everybody', () => {
  it('is one line, with why and a link that says which migration', () => {
    show(<KeepOrFinishLink mappingId={ID} name="Gmail naar Soverin" question={{ ...ASKED, why: 'kept_copying' }} />);
    expect(screen.getByText(/U hebt op 28 november 2026 gekozen voor Blijven kopiëren\./)).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'Gmail naar Soverin: houden of afronden?' });
    expect(link).toHaveTextContent('Houden of afronden?');
    expect(link).toHaveAttribute('href', `/mappings/${ID}`);
  });
});
