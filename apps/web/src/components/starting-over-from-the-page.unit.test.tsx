// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * *BEGIN OPNIEUW* / *START OVER* ON A MIGRATION'S PAGE (workplan 0190 T7).
 *
 * Over the real operating service, with only axios's transport replaced: by a server that holds one answer, and keeps what it is asked. So this holds
 * what a person's press sends, and what they read before it:
 *
 *  1. the kinds, all ticked, with what goes and what stays, and nothing sent before the press;
 *  2. the count, with a sentence for each reason in both languages, the names folded, and what goes to a bin or for good;
 *  3. one confirmation with the number, whose *Cancel* has the focus, and the end of a double click that is no answer;
 *  4. how far it is, *Stop*, what came of it, and why it ended;
 *  5. the empty folders it asks about, none of them ticked, one tick for all, and how many more there are;
 *  6. who may press, and what stands in the place of *Start* on the other pages.
 *
 * AND THAT WHAT IT SAYS IS SO (0190 T10). It said that everything was gone already while five hundred files stood there, with a press that gave them
 * up without a question. It said *what went by then* of an order that was stopped while it counted. It said *Close this* where the button is called
 * *Stop*, and where there is none. And it said *It starts in a moment* before half an hour of reading. Of two accounts that are one it said that what
 * went is copied again, so nobody had to look in the bin. And how many empty folders are left it told only whom it asked about them.
 *
 * Every name here is invented.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { AxiosRequestConfig } from 'axios';
import { START_OVER_COUNT_CHANGED, START_OVER_PLACES_CHANGED, WHY_IT_STAYS, type MigrationProgressReport, type StartOver, type StartOverResponse, type WhyItEnded } from '@openmig/shared';
import { STRINGS, type StringKey } from '../i18n/strings.ts';
import { LocaleProvider } from '../i18n/index.tsx';

type Locale = 'en' | 'nl';
const server = vi.hoisted(() => ({
  says: {} as unknown,
  /** Every press, as its path and what it sent. */
  pressed: [] as unknown[],
  read: 0,
  /** A read is answered with a fault. */
  fails: false,
  /** What each press is answered with, in turn: the next state, or a refusal. */
  next: [] as Array<{ status: number; data: unknown }>,
}));
const editionFlag = vi.hoisted(() => ({ ed: 'managed' as 'managed' | 'selfhost' }));

vi.mock('axios', async (importOriginal) => {
  const actual = await importOriginal<typeof import('axios')>();
  const real = actual.default;
  const adapter = async (config: { method?: string; url?: string; data?: string }) => {
    let said: { status: number; data: unknown };
    if ((config.method ?? 'get') === 'get') {
      server.read += 1;
      said = server.fails ? { status: 503, data: {} } : { status: 200, data: server.says };
    } else {
      server.pressed.push([config.url, config.data === undefined ? undefined : JSON.parse(config.data)]);
      said = server.next.shift() ?? { status: 500, data: {} };
      if (said.status < 300) server.says = said.data;
    }
    const response = { data: said.data, status: said.status, statusText: '', headers: {}, config };
    if (said.status < 300) return response;
    throw Object.assign(new Error(`Request failed with status code ${said.status}`), { isAxiosError: true, response, config });
  };
  const create = (config?: AxiosRequestConfig) => real.create({ ...config, adapter: adapter as unknown as AxiosRequestConfig['adapter'] });
  return { ...actual, default: Object.assign(Object.create(real) as typeof real, real, { create }) };
});
vi.mock('../services/edition', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/edition.ts')>();
  return {
    ...actual,
    edition: () => editionFlag.ed,
    isSelfHost: () => editionFlag.ed === 'selfhost',
    mappingPath: (mappingId: string) => actual.mappingPathFor(editionFlag.ed, mappingId),
  };
});

import { useAuthStore } from '../stores/auth-store.ts';
import { StartOverPanel } from './StartOverPanel.tsx';
import { MigrationLines } from './MigrationLines.tsx';
import { confirmGuard, CONFIRM_GUARD_MS } from './queues/confirm-guard.ts';
import { lineChip, leastAdvancedChip } from '../services/stage-line.ts';

const ID = 'm-1';
const AT = '2027-01-02T10:00:00.000Z';
const OFFERED = { ok: true, kinds: ['email', 'file'] } as const;
const order = (more: Partial<StartOver>): StartOver => ({ state: 'counting', orderedAt: AT, kinds: ['email', 'file'], ...more });
const COUNTED: StartOver = order({
  state: 'counted',
  counted: {
    at: '2027-01-02T10:05:00.000Z',
    goes: 1204,
    kinds: [
      { domain: 'email', goes: 1200, forGood: 3, alreadyGone: 3, stays: [{ why: 'only_copy', count: 102, names: ['Offerte dak', 'Verslag maart'] }] },
      { domain: 'file', goes: 4, forGood: 4, alreadyGone: 0, stays: [] },
    ],
  },
  shared: { things: 2, people: 5 },
});
const ended = (more: Partial<StartOver> = {}): StartOver => ({
  ...COUNTED,
  state: 'ended',
  endedAt: '2027-01-02T11:00:00.000Z',
  removed: { goes: 1203, places: 2, kinds: [{ domain: 'email', goes: 1199, alreadyGone: 3, stays: [{ why: 'only_copy', count: 102 }] }, { domain: 'file', goes: 4, alreadyGone: 0, stays: [] }] },
  ...more,
});

let locale: Locale = 'nl';
const say = (key: StringKey, vars: Record<string, string> = {}) => Object.entries(vars).reduce((text, [name, value]) => text.split(`{${name}}`).join(value), STRINGS[locale][key]);

async function page(says: StartOverResponse, { role = 'owner', lifecycle = 'paused', targetKind = 'imap-oauth2' }: { role?: string; lifecycle?: string; targetKind?: string } = {}) {
  server.says = says;
  localStorage.setItem('ownpace.locale', locale);
  useAuthStore.setState({ user: { id: 'u', email: 'robin@example.test', role } as never });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const drawn = render(
    <LocaleProvider>
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <StartOverPanel mappingId={ID} lifecycle={lifecycle} targetKind={targetKind} pollMs={20} />
        </MemoryRouter>
      </QueryClientProvider>
    </LocaleProvider>,
  );
  await waitFor(() => expect(server.read).toBeGreaterThan(0));
  await act(async () => {
    await Promise.resolve();
  });
  return drawn;
}
const button = (name: string) => screen.getByRole('button', { name });

beforeEach(() => {
  locale = 'nl';
  editionFlag.ed = 'managed';
  Object.assign(server, { says: {}, pressed: [], read: 0, next: [], fails: false });
  confirmGuard.ms = 0;
});
afterEach(() => {
  cleanup();
  confirmGuard.ms = CONFIRM_GUARD_MS;
  localStorage.clear();
});

describe('the press', () => {
  it('asks for the kinds, all ticked, and says what goes and what stays before anything is sent', async () => {
    server.next = [{ status: 202, data: { startOver: order({}), offered: OFFERED } }];
    await page({ offered: OFFERED });
    fireEvent.click(await screen.findByRole('button', { name: 'Begin opnieuw' }));
    const boxes = screen.getAllByRole('checkbox');
    expect(boxes.map((box) => (box as HTMLInputElement).checked)).toEqual([true, true]);
    for (const key of ['goes', 'goes.copies', 'goes.mail', 'stays', 'stays.oldAccount', 'stays.before', 'stays.onlyCopy', 'stays.mail', 'shared', 'bin', 'paused', 'nothingYet'] as const) {
      expect(screen.getByText(say(`startOver.choose.${key}`)), key).toBeTruthy();
    }
    // The folders that Ownpace made go along, and mail has the same word for them as files.
    expect(screen.getByText('De mappen die Ownpace daar heeft gemaakt, als ze leeg zijn.')).toBeTruthy();
    expect(document.activeElement).toHaveTextContent(say('startOver.choose'));
    expect(server.pressed).toEqual([]);

    // Without mail nothing is said of mail, and without any kind there is nothing to count.
    fireEvent.click(boxes[0]!);
    expect(screen.queryByText(say('startOver.choose.goes.mail'))).toBeNull();
    fireEvent.click(boxes[1]!);
    fireEvent.click(button('Tel wat er weg kan'));
    expect(screen.getByText(say('startOver.choose.none'))).toBeTruthy();
    expect(server.pressed).toEqual([]);

    fireEvent.click(boxes[1]!);
    fireEvent.click(button('Tel wat er weg kan'), { detail: 2 });
    expect(server.pressed).toEqual([]);
    fireEvent.click(button('Tel wat er weg kan'));
    await screen.findByText(`${say('startOver.counting')} ${say('startOver.canClose')}`);
    expect(server.pressed).toEqual([[`/migrations/${ID}/start-over`, { kinds: ['file'] }]]);
    expect(document.activeElement).toBe(screen.getByRole('status'));
  });

  it('over JMAP an email goes also where somebody moved it, and nowhere else is that said', async () => {
    await page({ offered: OFFERED }, { targetKind: 'jmap' });
    fireEvent.click(await screen.findByRole('button', { name: 'Begin opnieuw' }));
    expect(screen.getByText(say('startOver.choose.goes.mail.moved'))).toBeTruthy();
    for (const key of ['startOver.choose.goes.mail', 'startOver.choose.stays.mail'] as const) expect(screen.queryByText(say(key))).toBeNull();
  });

  it.each([
    [['calendar', 'contact', 'task'], "De agenda's, adresboeken en takenlijsten die Ownpace daar heeft gemaakt, als ze leeg zijn."],
    [['email', 'calendar', 'file'], "De mappen en agenda's die Ownpace daar heeft gemaakt, als ze leeg zijn."],
  ] as const)('says before the press which places go along, of the kinds that are there: %j', async (kinds, said) => {
    await page({ offered: { ok: true, kinds } });
    fireEvent.click(await screen.findByRole('button', { name: 'Begin opnieuw' }));
    expect(screen.getByText(said)).toBeTruthy();
  });

  it('goes away with Escape and with Cancel, and gives the focus back', async () => {
    await page({ offered: OFFERED });
    fireEvent.click(await screen.findByRole('button', { name: 'Begin opnieuw' }));
    fireEvent.keyDown(screen.getByRole('group'), { key: 'Escape' });
    expect(document.activeElement).toBe(button('Begin opnieuw'));
    fireEvent.click(button('Begin opnieuw'));
    fireEvent.click(button('Annuleren'));
    expect(document.activeElement).toBe(button('Begin opnieuw'));
    expect(server.pressed).toEqual([]);
  });

  it('is not there without a copy of ours, and where somebody can do something about it the reason is', async () => {
    const { container } = await page({ offered: { ok: false, why: 'nothing_copied' } });
    expect(container).toBeEmptyDOMElement();
    for (const [why, key] of [['after_cutover', 'afterCutover'], ['switch_under_way', 'switchUnderWay'], ['grant_withdrawn', 'ended.grant_withdrawn']] as const) {
      cleanup();
      await page({ offered: { ok: false, why: why as 'after_cutover' } });
      expect(await screen.findByText(say(`startOver.${key}`)), why).toBeTruthy();
      expect(screen.queryByRole('button')).toBeNull();
    }
  });

  it('names a kind that an appliance’s mapping file has switched off, with what to do, and offers the others', async () => {
    editionFlag.ed = 'selfhost';
    const SAID = 'Uitgeschakeld in het mappingbestand: Agenda en Taken. Daarvan kan niets weg. Wilt u dat wel, schakel het dan eerst weer in en herstart de appliance.';
    await page({ offered: OFFERED, switchedOff: ['calendar', 'task'] });
    fireEvent.click(await screen.findByRole('button', { name: 'Begin opnieuw' }));
    expect(screen.getByText(SAID)).toBeTruthy();
    expect(screen.getAllByRole('checkbox')).toHaveLength(2);
    cleanup();
    // And where nothing else has a copy there is no button, but this.
    await page({ offered: { ok: false, why: 'nothing_copied' }, switchedOff: ['calendar', 'task'] });
    expect(await screen.findByText(SAID)).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('is an owner’s on managed, and everybody reads how far it is, and may stop it', async () => {
    await page({ offered: OFFERED }, { role: 'admin' });
    expect(await screen.findByText(say('startOver.ownerOnly'))).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
    cleanup();
    server.next = [{ status: 200, data: { startOver: order({ state: 'ended', endedAt: AT, because: 'stopped_by_hand' }), offered: OFFERED } }];
    await page({ startOver: COUNTED, offered: OFFERED }, { role: 'admin' });
    expect(await screen.findByText(/^Er kunnen 1\.204 items weg/)).toBeTruthy();
    expect(screen.getByText(say('startOver.ownerConfirms'))).toBeTruthy();
    expect(screen.getAllByRole('button').map((one) => one.textContent)).toEqual(['Stoppen']);
    fireEvent.click(button('Stoppen'));
    await screen.findByText(/Het is gestopt\./);
    expect(server.pressed).toEqual([[`/migrations/${ID}/start-over/stop`, undefined]]);
    cleanup();
    editionFlag.ed = 'selfhost';
    await page({ offered: OFFERED }, { role: '' });
    expect(await screen.findByRole('button', { name: 'Begin opnieuw' })).toBeTruthy();
  });
});

describe('the count', () => {
  it('says per kind how many go and stay, why, and the names folded, with how many more', async () => {
    await page({ startOver: COUNTED, offered: OFFERED });
    await screen.findByText(/^Er kunnen 1\.204 items weg/);
    const rows = screen.getAllByRole('row').map((one) => one.textContent);
    expect(rows[0]).toContain('Gaat wegBlijftWas al weg');
    expect(rows[1]).toMatch(/1\.2001023$/);
    expect(rows[2]).toMatch(/400$/);
    expect(screen.getByText(say('startOver.why.only_copy'))).toBeTruthy();
    const names = screen.getByText('Toon de namen').closest('details')!;
    expect(names.open).toBe(false);
    expect(within(names).getByText('Offerte dak')).toBeTruthy();
    expect(within(names).getByText('en nog 100')).toBeTruthy();
    expect(screen.getByText('Een deel hiervan is gedeeld. 5 mensen kunnen er niet meer bij als het weg is.')).toBeTruthy();
    // Of what somebody shared there by hand it knows nothing, and says so.
    expect(screen.getByText(say('startOver.shared.known'))).toBeTruthy();
  });

  it('says what goes to the bin and what is gone for good, of each kind as the new account said it, and once more in the question', async () => {
    await page({ startOver: COUNTED, offered: OFFERED });
    await screen.findByText(/^Er kunnen 1\.204 items weg/);
    expect(screen.getAllByRole('rowheader').map((one) => one.textContent)).toEqual(['E-mail3 voorgoed weg, de rest naar de prullenbak', 'Bestandenvoorgoed weg']);
    expect(screen.getByText('De mappen die Ownpace daar heeft gemaakt, gaan ook weg als ze dan leeg zijn.')).toBeTruthy();
    fireEvent.click(button('Verwijder 1.204 items'));
    expect(screen.getByRole('alertdialog')).toHaveTextContent(say('startOver.question.partForGood.many', { count: '7' }));
    cleanup();

    const going = (forGood: number | undefined): StartOver => ({
      ...COUNTED,
      counted: { at: AT, goes: 4, kinds: [{ domain: 'email', goes: 0, alreadyGone: 0, stays: [] }, { domain: 'file', goes: 4, ...(forGood === undefined ? {} : { forGood }), alreadyGone: 0, stays: [] }] },
    });
    for (const [forGood, under, asked] of [
      [0, 'naar de prullenbak', 'startOver.question.toTheBin'],
      [4, 'voorgoed weg', 'startOver.question.forGood'],
      [1, '1 voorgoed weg, de rest naar de prullenbak', 'startOver.question.partForGood.one'],
      // Not said is no bin.
      [undefined, 'voorgoed weg', 'startOver.question.forGood'],
    ] as const) {
      await page({ startOver: going(forGood), offered: OFFERED });
      fireEvent.click(await screen.findByRole('button', { name: 'Verwijder 4 items' }));
      expect(screen.getAllByRole('rowheader').map((one) => one.textContent)).toEqual(['E-mail', `Bestanden${under}`]);
      expect(screen.getByRole('alertdialog')).toHaveTextContent(say(asked));
      cleanup();
    }
  });

  it('is confirmed once, with its number, and the end of a double click is no answer', async () => {
    server.next = [{ status: 202, data: { startOver: { ...COUNTED, state: 'removing' }, offered: OFFERED } }];
    await page({ startOver: COUNTED, offered: OFFERED });
    fireEvent.click(await screen.findByRole('button', { name: 'Verwijder 1.204 items' }));
    const question = screen.getByRole('alertdialog', { name: '1.204 items verwijderen uit het nieuwe account?' });
    expect(document.activeElement).toBe(within(question).getByRole('button', { name: 'Annuleren' }));
    // What happens to it, and what not to do meanwhile: whoever leaves a provider may be about to close the only account that has it then.
    expect(question).toHaveTextContent('Daarna staat het alleen nog in het oude account, dus zeg dat nog niet op.');
    const yes = within(question).getByRole('button', { name: 'Verwijder 1.204 items' });
    fireEvent.click(yes, { detail: 2 });
    confirmGuard.ms = 60_000;
    fireEvent.click(yes);
    expect(server.pressed).toEqual([]);
    confirmGuard.ms = 0;
    // Escape is a no, and gives the focus back.
    fireEvent.keyDown(question, { key: 'Escape' });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(document.activeElement).toBe(button('Verwijder 1.204 items'));

    fireEvent.click(button('Verwijder 1.204 items'));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Verwijder 1.204 items' }));
    // With what comes after the last of the copies: there the number stands still.
    await screen.findByText(`${say('startOver.removing', { places: 'mappen' })} ${say('startOver.canClose')}`);
    expect(server.pressed).toEqual([[`/migrations/${ID}/start-over/confirm`, { countedAt: '2027-01-02T10:05:00.000Z', goes: 1204 }]]);
    expect(document.activeElement).toBe(screen.getByRole('status'));
  });

  it('that is another one by now is refused in the reader’s language, and read again', async () => {
    server.next = [{ status: 409, data: { ...START_OVER_COUNT_CHANGED } }];
    await page({ startOver: COUNTED, offered: OFFERED });
    fireEvent.click(await screen.findByRole('button', { name: 'Verwijder 1.204 items' }));
    const before = server.read;
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Verwijder 1.204 items' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(START_OVER_COUNT_CHANGED.messageNl);
    await waitFor(() => expect(server.read).toBeGreaterThan(before));
  });

  it.each([
    ['a confirmation', START_OVER_COUNT_CHANGED, { startOver: COUNTED, offered: OFFERED }, 'Verwijder 1.204 items', { ...COUNTED, state: 'removing', removed: { goes: 310, places: 0, kinds: [] } }, '310 van 1.204 weg.'],
    ['an answer about the folders', START_OVER_PLACES_CHANGED, { startOver: ended({ places: [{ domain: 'file', id: 'a', name: 'Vakantie' }] }), offered: OFFERED, isADraft: true }, 'Laat ze allemaal staan', ended(), /^Er zijn 1\.203 items verwijderd/],
  ] as const)('refused, %s says nothing of what was removed, for the page says beside it how much went by now', async (_what, refusal, before, name, now, said) => {
    server.next = [{ status: 409, data: { ...refusal } }];
    await page(before as StartOverResponse);
    fireEvent.click(await screen.findByRole('button', { name }));
    // Somebody else pressed it meanwhile.
    server.says = { startOver: now, offered: OFFERED };
    const question = screen.queryByRole('alertdialog');
    if (question) fireEvent.click(within(question).getByRole('button', { name }));
    expect(await screen.findByRole('alert')).toHaveTextContent(refusal.messageNl);
    expect(await screen.findByText(said)).toBeTruthy();
    expect(screen.queryByText(/niets verwijderd/)).toBeNull();
  });

  it('with nothing that goes has nothing to confirm, and Close ends it', async () => {
    const none: StartOver = { ...COUNTED, counted: { ...COUNTED.counted!, goes: 0, kinds: [{ domain: 'email', goes: 0, alreadyGone: 0, stays: [{ why: 'theirs', count: 2, names: [] }] }] } };
    server.next = [{ status: 200, data: { startOver: { ...none, state: 'ended', endedAt: AT, because: 'stopped_by_hand' }, offered: OFFERED } }];
    await page({ startOver: none, offered: OFFERED });
    expect(await screen.findByText(/^Er kan niets weg uit het nieuwe account\./)).toBeTruthy();
    expect(screen.getAllByRole('button').map((one) => one.textContent)).toEqual(['Sluiten']);
    // Nobody loses what stays.
    expect(screen.queryByText(/mensen kunnen er niet meer bij/)).toBeNull();
    fireEvent.click(button('Sluiten'));
    await screen.findByText(/^Er is niets verwijderd/);
    expect(server.pressed).toEqual([[`/migrations/${ID}/start-over/stop`, undefined]]);
  });

  it('of which everything was gone already can still have it copied again, with one press', async () => {
    const gone: StartOver = { ...COUNTED, counted: { ...COUNTED.counted!, goes: 0, kinds: [{ domain: 'email', goes: 0, alreadyGone: 7, stays: [] }] } };
    server.next = [{ status: 202, data: { startOver: { ...gone, state: 'removing', removed: { goes: 0, places: 0, kinds: [] } }, offered: OFFERED } }];
    await page({ startOver: gone, offered: OFFERED });
    expect(await screen.findByRole('status')).toHaveTextContent(`${say('startOver.counted.none')} ${say('startOver.counted.allGone')}`);
    fireEvent.click(button('Zet klaar om opnieuw te kopiëren'));
    await waitFor(() => expect(server.pressed).toEqual([[`/migrations/${ID}/start-over/confirm`, { countedAt: COUNTED.counted!.at, goes: 0 }]]));
    // No copy goes one by one then, and there is no number of them.
    expect(screen.getByRole('status')).toHaveTextContent(say('startOver.removing.again'));
    expect(screen.queryByText(/ van 0 weg|nog niets weg/)).toBeNull();
  });

  // One file was thrown away in the new account. Five hundred are in folders that the old account did not open today.
  const MOSTLY_THERE: StartOver = {
    ...COUNTED, shared: undefined as never,
    counted: { at: AT, goes: 0, kinds: [{ domain: 'file', goes: 0, alreadyGone: 1, stays: [{ why: 'not_read', count: 500, names: [] }] }] },
  };

  it('of which one was gone and five hundred stay does not say that all of it was gone, and gives those up only once somebody said so', async () => {
    await page({ startOver: MOSTLY_THERE, offered: OFFERED });
    const said = await screen.findByRole('status');
    expect(said).not.toHaveTextContent('Alles was');
    expect(said).toHaveTextContent('Er kan niets weg uit het nieuwe account. 1 item was daar al weg. Ownpace kan dat klaarzetten om opnieuw te kopiëren.');
    expect(screen.getAllByRole('row')[1]!.textContent).toMatch(/05001$/); // goes 0, stays 500, gone 1
    expect(screen.getByText(`${say('startOver.why.not_read')} ${say('startOver.unsure.now')}`)).toBeTruthy();

    fireEvent.click(button('Zet klaar om opnieuw te kopiëren'));
    const question = screen.getByRole('alertdialog', { name: '500 items laten staan en opnieuw beginnen?' });
    expect(question).toHaveTextContent(say('startOver.again.lead'));
    expect(document.activeElement).toBe(within(question).getByRole('button', { name: 'Annuleren' }));
    expect(server.pressed).toEqual([]);
    fireEvent.keyDown(question, { key: 'Escape' });
    expect(document.activeElement).toBe(button('Zet klaar om opnieuw te kopiëren'));

    server.next = [{ status: 202, data: { startOver: { ...MOSTLY_THERE, state: 'removing' }, offered: OFFERED } }];
    fireEvent.click(button('Zet klaar om opnieuw te kopiëren'));
    fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Zet klaar om opnieuw te kopiëren' }));
    await waitFor(() => expect(server.pressed).toEqual([[`/migrations/${ID}/start-over/confirm`, { countedAt: AT, goes: 0 }]]));
  });

  it('says it of the removal as well: what could not be checked today is not removed later either', async () => {
    const counted = (many: number): StartOver => ({ ...COUNTED, counted: { at: AT, goes: 1, kinds: [{ domain: 'file', goes: 1, alreadyGone: 0, stays: [{ why: 'no_answer', count: many, names: [] }, { why: 'theirs', count: 9, names: [] }] }] } });
    for (const [many, said] of [[1, say('startOver.question.unsure.one')], [20, say('startOver.question.unsure.many', { count: '20' })]] as const) {
      await page({ startOver: counted(many), offered: OFFERED });
      fireEvent.click(await screen.findByRole('button', { name: 'Verwijder 1 item' }));
      expect(screen.getByRole('alertdialog')).toHaveTextContent(said);
      cleanup();
    }
    await page({ startOver: COUNTED, offered: OFFERED });
    fireEvent.click(await screen.findByRole('button', { name: 'Verwijder 1.204 items' }));
    expect(screen.getByRole('alertdialog')).not.toHaveTextContent(/later niet meer weg/);
  });

  it.each(['en', 'nl'] as const)('has a sentence of its own for each reason (%s)', async (one) => {
    locale = one;
    const all: StartOver = { ...COUNTED, counted: { at: AT, goes: 1, kinds: [{ domain: 'email', goes: 1, alreadyGone: 0, stays: WHY_IT_STAYS.map((why, n) => ({ why, count: n + 1 })) }] } };
    await page({ startOver: all, offered: OFFERED });
    await screen.findByRole('button', { name: say('startOver.remove.one') });
    // And what to do about those that could not be checked, where there is a button that stops it.
    const now = ['not_read', 'no_answer'];
    for (const why of WHY_IT_STAYS) expect(screen.getByText(say(`startOver.why.${why}`) + (now.includes(why) ? ` ${say('startOver.unsure.now')}` : ''))).toBeTruthy();
    expect(new Set(WHY_IT_STAYS.map((why) => say(`startOver.why.${why}`))).size).toBe(WHY_IT_STAYS.length);
    // It stands beside 1 as well as beside 500: *1 Files. These were changed* was said of one.
    for (const why of WHY_IT_STAYS) expect(say(`startOver.why.${why}`), why).not.toMatch(/\b(these|they|them|deze|ze)\b/i);
    // Without names there is nothing to fold.
    expect(screen.queryByText(say('startOver.names'))).toBeNull();
  });
});

describe('while it is carried out, and after', () => {
  it('says how far it is, asks again by itself, and stops when somebody says so', async () => {
    const removing = (goes: number): StartOver => ({ ...COUNTED, state: 'removing', removed: { goes, places: 0, kinds: [] } });
    await page({ startOver: removing(0), offered: OFFERED });
    expect(await screen.findByText(say('startOver.removing.notYet'))).toBeTruthy();
    server.says = { startOver: removing(310), offered: OFFERED };
    expect(await screen.findByText('310 van 1.204 weg.')).toBeTruthy();
    // The number is beside the line that is read out, or it would be said every few seconds.
    expect(screen.getByRole('status')).not.toHaveTextContent('310');
    server.next = [{ status: 200, data: { startOver: ended({ because: 'stopped_by_hand' }), offered: OFFERED } }];
    button('Stoppen').focus();
    fireEvent.click(button('Stoppen'));
    expect(await screen.findByText(new RegExp(`^Er zijn 1\\.203 items verwijderd .* ${say('startOver.ended.stopped_by_hand')} ${say('startOver.paused.again')}$`))).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('status'));
    const read = server.read;
    await new Promise((done) => setTimeout(done, 80));
    expect(server.read).toBe(read);
  });

  it('says that it could not read how far it is, and goes on asking', async () => {
    await page({ startOver: { ...COUNTED, state: 'removing' }, offered: OFFERED });
    await screen.findByText(say('startOver.removing.notYet'));
    server.fails = true;
    expect(await screen.findByText(new RegExp(say('startOver.unread')))).toBeTruthy();
    server.fails = false;
    await waitFor(() => expect(screen.queryByText(new RegExp(say('startOver.unread')))).toBeNull());
  });

  it('says of what could not be checked what to do about it, at each step that there is', async () => {
    const kinds = [{ domain: 'email' as const, goes: 1, alreadyGone: 0, stays: [{ why: 'not_read' as const, count: 2 }] }];
    const over = ended();
    const nothing = { ok: false, why: 'nothing_copied' } as const;
    const answers: ReadonlyArray<readonly [StartOverResponse, 'now' | 'later' | 'forGood', string[]]> = [
      // Something goes, and *Stop* is there.
      [{ startOver: { ...COUNTED, counted: { at: AT, goes: 1, kinds } }, offered: nothing }, 'now', ['Verwijder 1 item', 'Stoppen']],
      // Nothing goes, so there is nothing to go on with, and the button is called *Close*.
      [{ startOver: { ...COUNTED, counted: { at: AT, goes: 0, kinds: [{ ...kinds[0]!, goes: 0 }] } }, offered: nothing }, 'later', ['Sluiten']],
      // It ended too early: nothing is there to close or to stop.
      [{ startOver: { ...over, because: 'no_answer', removed: { ...over.removed!, kinds } }, offered: OFFERED }, 'later', ['Begin opnieuw']],
      [{ startOver: { ...over, removed: { ...over.removed!, kinds } }, offered: nothing, isADraft: true }, 'forGood', []],
    ];
    for (const [says, which, buttons] of answers) {
      await page(says);
      expect(await screen.findByText(`${say('startOver.why.not_read')} ${say(`startOver.unsure.${which}`)}`), which).toBeTruthy();
      expect(screen.queryAllByRole('button').map((one) => one.textContent)).toEqual(buttons);
      cleanup();
    }
  });

  it('who stopped it while it was counted does not read of what went by then, and who stopped it halfway does', async () => {
    await page({ startOver: order({ state: 'ended', endedAt: AT, because: 'stopped_by_hand' }), offered: OFFERED });
    expect(await screen.findByRole('status')).toHaveTextContent(/^Er is niets verwijderd uit het nieuwe account\. Het is gestopt\. De migratie is gepauzeerd\.$/);
    cleanup();
    await page({ startOver: ended({ because: 'stopped_by_hand' }), offered: OFFERED });
    expect(await screen.findByRole('status')).toHaveTextContent(say('startOver.paused.again'));
  });

  it('of some of the kinds does not say that the migration is at its beginning, and says that they come again', async () => {
    await page({ startOver: ended(), offered: { ok: true, kinds: ['calendar'] } });
    const said = await screen.findByRole('status');
    expect(said).toHaveTextContent(say('startOver.paused.again'));
    expect(said).not.toHaveTextContent('aan het begin');
  });

  it('at its end says what went, what stays, and that the migration is back at the beginning', async () => {
    await page({ startOver: ended(), offered: { ok: false, why: 'nothing_copied' }, isADraft: true });
    const said = await screen.findByText(/^Er zijn 1\.203 items verwijderd uit het nieuwe account\./);
    expect(said).toHaveTextContent('Ook weg: lege mappen (2).');
    expect(said).toHaveTextContent(say('startOver.draft'));
    expect(screen.getByText(say('startOver.why.only_copy'))).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Controleer en start' })).toHaveAttribute('href', `/mappings/${ID}/confirm`);
    cleanup();
    // Once it runs again that is no news any more.
    const { container } = await page({ startOver: ended(), offered: { ok: false, why: 'nothing_copied' } }, { lifecycle: 'active' });
    expect(container).toBeEmptyDOMElement();
  });

  const WHY: readonly WhyItEnded[] = ['stopped_by_hand', 'after_cutover', 'old_account_has_less', 'one_account', 'not_written_down', 'no_answer', 'count_lost', 'grant_withdrawn', 'switched_off'];
  it.each(['en', 'nl'] as const)('says why it ended before its end, each in a sentence of its own (%s)', async (one) => {
    locale = one;
    for (const because of WHY) {
      await page({ startOver: ended({ because }), offered: OFFERED });
      expect(await screen.findByRole('status')).toHaveTextContent(say(`startOver.ended.${because}`));
      cleanup();
    }
    expect(new Set(WHY.map((because) => say(`startOver.ended.${because}`))).size).toBe(WHY.length);
  });

  it('has no button after it where its press would be refused, and then says why, once', async () => {
    for (const [why, key] of [['switch_under_way', 'switchUnderWay'], ['grant_withdrawn', 'ended.grant_withdrawn']] as const) {
      await page({ startOver: ended({ because: 'stopped_by_hand' }), offered: { ok: false, why: why as 'after_cutover' } });
      expect(await screen.findByText(say(`startOver.${key}`)), why).toBeTruthy();
      expect(screen.queryByRole('button')).toBeNull();
      cleanup();
    }
    await page({ startOver: ended({ because: 'after_cutover' }), offered: { ok: false, why: 'after_cutover' } });
    expect(await screen.findByRole('status')).toHaveTextContent(say('startOver.ended.after_cutover'));
    expect(screen.queryByText(say('startOver.afterCutover'))).toBeNull();
  });

  it('does not say that nothing was removed where one went that could not be written down', async () => {
    const none = { goes: 0, places: 0, kinds: [] };
    await page({ startOver: ended({ because: 'not_written_down', removed: none }), offered: OFFERED });
    const said = await screen.findByRole('status');
    expect(said).toHaveTextContent(say('startOver.ended.not_written_down'));
    expect(said).not.toHaveTextContent('niets verwijderd');
    cleanup();
    await page({ startOver: ended({ because: 'no_answer', removed: none }), offered: OFFERED });
    expect(await screen.findByRole('status')).toHaveTextContent(say('startOver.removed.none'));
  });

  it('does not say that what went is copied again where the old account can have it no more', async () => {
    for (const because of ['one_account', 'old_account_has_less'] as const) {
      await page({ startOver: ended({ because }), offered: OFFERED });
      const said = await screen.findByRole('status');
      expect(said).toHaveTextContent(new RegExp(`${say(`startOver.ended.${because}`)} ${say('startOver.paused')}$`));
      expect(said, because).not.toHaveTextContent(say('startOver.paused.again'));
      cleanup();
    }
  });

  it('says how many empty folders are left where it asks this reader about none', async () => {
    const places = [{ domain: 'file' as const, id: 'a', name: 'Vakantie' }, { domain: 'file' as const, id: 'b', name: 'Werk' }];
    const done = { offered: { ok: false, why: 'nothing_copied' }, isADraft: true } as const;
    const left = (kinds: string, names: string) => say('startOver.places.left', { places: names, kinds });
    // Of an account that a person granted: what its folders are called is theirs.
    await page({ startOver: ended({ morePlaces: { file: 12, calendar: 1 } }), ...done });
    expect(await screen.findByText(left('Agenda (1) en Bestanden (12)', "agenda's en mappen"))).toBeTruthy();
    cleanup();
    // To who may not answer. With those that an owner is asked about, for they are there as well.
    await page({ startOver: ended({ places, morePlaces: { file: 12 } }), ...done }, { role: 'admin' });
    expect(await screen.findByText(left('Bestanden (14)', 'mappen'))).toBeTruthy();
    expect(screen.queryByRole('checkbox')).toBeNull();
    cleanup();
    // Who is asked reads it with the question, and not twice. Where there are none nothing is said.
    for (const startOver of [ended({ places, morePlaces: { file: 12 } }), ended()]) {
      await page({ startOver, ...done });
      await screen.findByText(/^Er zijn 1\.203 items verwijderd/);
      expect(screen.queryByText(/^Er staan nog lege/)).toBeNull();
      cleanup();
    }
  });

  it('who stopped it while the folders went reads that the migration is at its beginning, and of what was not checked that it stays', async () => {
    const kinds = [{ domain: 'email' as const, goes: 1, alreadyGone: 0, stays: [{ why: 'not_read' as const, count: 2 }] }];
    await page({ startOver: ended({ because: 'stopped_by_hand', removed: { goes: 1, places: 1, kinds } }), offered: { ok: false, why: 'nothing_copied' }, isADraft: true });
    expect(await screen.findByRole('status')).toHaveTextContent(new RegExp(`${say('startOver.ended.stopped_by_hand')} ${say('startOver.draft')}$`));
    expect(screen.getByText(`${say('startOver.why.not_read')} ${say('startOver.unsure.forGood')}`)).toBeTruthy();
  });

  it('asks about the empty folders with none of them ticked, and takes both answers', async () => {
    const places = [{ domain: 'file' as const, id: 'a', name: 'Vakantie' }, { domain: 'calendar' as const, id: 'b', name: 'Werk' }];
    const asks: StartOverResponse = { startOver: ended({ places }), offered: { ok: false, why: 'nothing_copied' }, isADraft: true };
    server.next = [{ status: 202, data: { ...asks, startOver: { ...ended(), state: 'removing', placesGoing: 1 } } }];
    await page(asks);
    const [all, ...boxes] = await screen.findAllByRole('checkbox');
    expect(screen.getByRole('group', { name: "Mogen deze lege mappen en agenda's ook weg?" })).toBeTruthy();
    expect([all!, ...boxes].map((box) => (box as HTMLInputElement).checked)).toEqual([false, false, false]);
    fireEvent.click(button('Verwijder wat u aanvinkt'));
    expect(server.pressed).toEqual([]);
    fireEvent.click(boxes[1]!);
    fireEvent.click(button('Verwijder deze ene'), { detail: 2 });
    expect(server.pressed).toEqual([]);
    fireEvent.click(button('Verwijder deze ene'));
    expect(await screen.findByText(/^De lege mappen die zijn aangevinkt, gaan weg\./)).toBeTruthy();
    expect(server.pressed).toEqual([[`/migrations/${ID}/start-over/places`, { which: [{ domain: 'calendar', id: 'b' }] }]]);
    cleanup();

    server.pressed = [];
    server.next = [{ status: 202, data: { ...asks, startOver: ended() } }];
    await page(asks);
    fireEvent.click(await screen.findByRole('button', { name: 'Laat ze allemaal staan' }));
    await waitFor(() => expect(screen.queryAllByRole('checkbox')).toEqual([]));
    expect(server.pressed).toEqual([[`/migrations/${ID}/start-over/places`, { which: [] }]]);
  });

  it('has one tick for all of them, and says how many more there are than it names', async () => {
    const places = ['a', 'b', 'c'].map((id) => ({ domain: 'file' as const, id, name: `Map ${id}` }));
    const asks: StartOverResponse = { startOver: ended({ places, morePlaces: { file: 1200, email: 3, calendar: 0 } }), offered: { ok: false, why: 'nothing_copied' }, isADraft: true };
    server.next = [{ status: 202, data: { ...asks, startOver: { ...ended(), state: 'removing', placesGoing: 3 } } }];
    await page(asks);
    expect(await screen.findByText(say('startOver.places.more', { kinds: 'E-mail (3) en Bestanden (1.200)' }))).toBeTruthy();
    const all = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Deze allemaal aanvinken (3)' });
    const one = screen.getByRole<HTMLInputElement>('checkbox', { name: /^Map b/ });
    fireEvent.click(one);
    expect([all.checked, all.indeterminate]).toEqual([false, true]);
    fireEvent.click(all);
    expect([all.checked, all.indeterminate, screen.getAllByRole<HTMLInputElement>('checkbox').every((box) => box.checked)]).toEqual([true, false, true]);
    fireEvent.click(all);
    expect(screen.getAllByRole<HTMLInputElement>('checkbox').some((box) => box.checked)).toBe(false);
    fireEvent.click(all);
    fireEvent.click(button('Verwijder deze 3'));
    await waitFor(() => expect(server.pressed).toEqual([[`/migrations/${ID}/start-over/places`, { which: places.map(({ domain, id }) => ({ domain, id })) }]]));
    cleanup();
    // One is ticked by itself, and nothing is said of more where nobody counted them.
    await page({ ...asks, startOver: ended({ places: places.slice(0, 1) }) });
    expect(await screen.findAllByRole('checkbox')).toHaveLength(1);
    expect(screen.queryByText(/^Er zijn er nog meer/)).toBeNull();
  });
});

describe('on the other pages', () => {
  const report = (startingOver: MigrationProgressReport['startingOver']): MigrationProgressReport => ({
    mappingId: ID,
    domains: [{ domain: 'email', state: 'completed', phase: 'paused', itemsSynced: 5, bytesTransferred: 1, lastSyncedAt: AT }],
    check: { state: 'not_run' },
    ...(startingOver ? { startingOver } : {}),
  });
  const draw = (startingOver: MigrationProgressReport['startingOver']) =>
    render(
      <LocaleProvider>
        <MemoryRouter>
          <MigrationLines migration={{ sourceType: 'imap', targetType: 'imap', status: 'paused', domains: ['email'] } as never} progress={{ report: report(startingOver), failuresWaiting: 0 } as never} />
        </MemoryRouter>
      </LocaleProvider>,
    );

  it('its line and its chip say that it starts over, where a paused one says that it waits for Start', () => {
    localStorage.setItem('ownpace.locale', 'nl');
    draw('removing');
    expect(screen.getByText('Begint opnieuw')).toBeTruthy();
    expect(screen.getByText(say('startOver.stands'))).toBeTruthy();
    expect(screen.queryByText(say('people.line.paused'))).toBeNull();
    expect(screen.getByRole('link', { name: 'Bekijk hoe ver het is' })).toHaveAttribute('href', `/mappings/${ID}#start-over`);
    cleanup();
    draw('counted');
    expect(screen.getByText(say('startOver.stands.confirm'))).toBeTruthy();
    cleanup();
    draw(undefined);
    expect(screen.getByText(say('people.line.paused'))).toBeTruthy();
  });

  it('a person’s chip says it where nothing of theirs is further behind', () => {
    const facts = { row: report('removing').domains[0], migrationStatus: 'paused', check: { state: 'not_run' as const }, failuresWaiting: 0, startingOver: true };
    expect(lineChip(facts)).toBe('starting_over');
    expect(leastAdvancedChip(['starting_over', 'kept_in_step'])).toBe('starting_over');
    expect(leastAdvancedChip(['starting_over', 'failed'])).toBe('failed');
  });
});
