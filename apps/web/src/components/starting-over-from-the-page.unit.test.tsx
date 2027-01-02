// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * *BEGIN OPNIEUW* / *START OVER* ON A MIGRATION'S PAGE (workplan 0190 T7).
 *
 * Over the real operating service, with only axios's transport replaced: by a server that holds one answer, and keeps what it is asked. So this holds
 * what a person's press sends, and what they read before it:
 *
 *  1. the kinds, all ticked, with what goes and what stays, and nothing sent before the press;
 *  2. the count, with a sentence for each reason in both languages, and the names folded;
 *  3. one confirmation with the number, whose *Cancel* has the focus, and the end of a double click that is no answer;
 *  4. how far it is, *Stop*, what came of it, and why it ended;
 *  5. the empty folders it asks about, none of them ticked;
 *  6. who may press, and what stands in the place of *Start* on the other pages.
 *
 * Every name here is invented.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { AxiosRequestConfig } from 'axios';
import { START_OVER_COUNT_CHANGED, WHY_IT_STAYS, type MigrationProgressReport, type StartOver, type StartOverResponse, type WhyItEnded } from '@openmig/shared';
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
      { domain: 'email', goes: 1200, alreadyGone: 3, stays: [{ why: 'only_copy', count: 102, names: ['Offerte dak', 'Verslag maart'] }] },
      { domain: 'file', goes: 4, alreadyGone: 0, stays: [] },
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
    for (const key of ['goes', 'stays', 'mail', 'mail.imap', 'bin', 'shared', 'paused', 'nothingYet'] as const) expect(screen.getByText(say(`startOver.choose.${key}`))).toBeTruthy();
    expect(document.activeElement).toHaveTextContent(say('startOver.choose'));
    expect(server.pressed).toEqual([]);

    // Without mail nothing is said of mail, and without any kind there is nothing to count.
    fireEvent.click(boxes[0]!);
    expect(screen.queryByText(say('startOver.choose.mail'))).toBeNull();
    fireEvent.click(boxes[1]!);
    fireEvent.click(button('Tel wat er weg kan'));
    expect(screen.getByText(say('startOver.choose.none'))).toBeTruthy();
    expect(server.pressed).toEqual([]);

    fireEvent.click(boxes[1]!);
    fireEvent.click(button('Tel wat er weg kan'), { detail: 2 });
    expect(server.pressed).toEqual([]);
    fireEvent.click(button('Tel wat er weg kan'));
    await screen.findByText(/^Ownpace leest het oude account en telt/);
    expect(server.pressed).toEqual([[`/migrations/${ID}/start-over`, { kinds: ['file'] }]]);
    expect(document.activeElement).toBe(screen.getByRole('status'));
  });

  it('over JMAP says nothing of an email that stays because it was moved', async () => {
    await page({ offered: OFFERED }, { targetKind: 'jmap' });
    fireEvent.click(await screen.findByRole('button', { name: 'Begin opnieuw' }));
    expect(screen.getByText(say('startOver.choose.mail'))).toBeTruthy();
    expect(screen.queryByText(say('startOver.choose.mail.imap'))).toBeNull();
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

  it('is not there without a copy of ours, and after a switch the reason is', async () => {
    const { container } = await page({ offered: { ok: false, why: 'nothing_copied' } });
    expect(container).toBeEmptyDOMElement();
    cleanup();
    await page({ offered: { ok: false, why: 'after_cutover' } });
    expect(await screen.findByText(say('startOver.afterCutover'))).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('is an owner’s on managed, and everybody reads how far it is', async () => {
    await page({ offered: OFFERED }, { role: 'admin' });
    expect(await screen.findByText(say('startOver.ownerOnly'))).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
    cleanup();
    await page({ startOver: COUNTED, offered: OFFERED }, { role: 'viewer' });
    expect(await screen.findByText(/^Er kunnen 1\.204 items weg/)).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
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
  });

  it('is confirmed once, with its number, and the end of a double click is no answer', async () => {
    server.next = [{ status: 202, data: { startOver: { ...COUNTED, state: 'removing' }, offered: OFFERED } }];
    await page({ startOver: COUNTED, offered: OFFERED });
    fireEvent.click(await screen.findByRole('button', { name: 'Verwijder 1.204 items' }));
    const question = screen.getByRole('alertdialog', { name: '1.204 items verwijderen uit het nieuwe account?' });
    expect(document.activeElement).toBe(within(question).getByRole('button', { name: 'Annuleren' }));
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
    await screen.findByText(/^Ownpace verwijdert de kopieën/);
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

  it('of which everything was gone already can still make it a draft that copies again', async () => {
    const gone: StartOver = { ...COUNTED, counted: { ...COUNTED.counted!, goes: 0, kinds: [{ domain: 'email', goes: 0, alreadyGone: 7, stays: [] }] } };
    server.next = [{ status: 202, data: { startOver: { ...gone, state: 'removing' }, offered: OFFERED } }];
    await page({ startOver: gone, offered: OFFERED });
    fireEvent.click(await screen.findByRole('button', { name: 'Maak er weer een concept van' }));
    await waitFor(() => expect(server.pressed).toEqual([[`/migrations/${ID}/start-over/confirm`, { countedAt: COUNTED.counted!.at, goes: 0 }]]));
  });

  it.each(['en', 'nl'] as const)('has a sentence of its own for each reason (%s)', async (one) => {
    locale = one;
    const all: StartOver = { ...COUNTED, counted: { at: AT, goes: 1, kinds: [{ domain: 'email', goes: 1, alreadyGone: 0, stays: WHY_IT_STAYS.map((why, n) => ({ why, count: n + 1 })) }] } };
    await page({ startOver: all, offered: OFFERED });
    await screen.findByRole('button', { name: say('startOver.remove.one') });
    for (const why of WHY_IT_STAYS) expect(screen.getByText(say(`startOver.why.${why}`))).toBeTruthy();
    expect(new Set(WHY_IT_STAYS.map((why) => say(`startOver.why.${why}`))).size).toBe(WHY_IT_STAYS.length);
    // Without names there is nothing to fold.
    expect(screen.queryByText(say('startOver.names'))).toBeNull();
  });
});

describe('while it is carried out, and after', () => {
  it('says how far it is, asks again by itself, and stops when somebody says so', async () => {
    const removing = (goes: number): StartOver => ({ ...COUNTED, state: 'removing', removed: { goes, places: 0, kinds: [] } });
    await page({ startOver: removing(0), offered: OFFERED });
    expect(await screen.findByText('Het begint zo.')).toBeTruthy();
    server.says = { startOver: removing(310), offered: OFFERED };
    expect(await screen.findByText('310 van 1.204 weg.')).toBeTruthy();
    // The number is beside the line that is read out, or it would be said every few seconds.
    expect(screen.getByRole('status')).not.toHaveTextContent('310');
    server.next = [{ status: 200, data: { startOver: ended({ because: 'stopped_by_hand' }), offered: OFFERED } }];
    button('Stoppen').focus();
    fireEvent.click(button('Stoppen'));
    expect(await screen.findByText(new RegExp(`^Er zijn 1\\.203 items verwijderd .* ${say('startOver.ended.stopped_by_hand').slice(0, 30)}`))).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('status'));
    const read = server.read;
    await new Promise((done) => setTimeout(done, 80));
    expect(server.read).toBe(read);
  });

  it('says that it could not read how far it is, and goes on asking', async () => {
    await page({ startOver: { ...COUNTED, state: 'removing' }, offered: OFFERED });
    await screen.findByText('Het begint zo.');
    server.fails = true;
    expect(await screen.findByText(new RegExp(say('startOver.unread')))).toBeTruthy();
    server.fails = false;
    await waitFor(() => expect(screen.queryByText(new RegExp(say('startOver.unread')))).toBeNull());
  });

  it('says of what could go another time that it can, and at the end for good that it cannot', async () => {
    const kinds = [{ domain: 'email' as const, goes: 1, alreadyGone: 0, stays: [{ why: 'not_read' as const, count: 2 }] }];
    await page({ startOver: { ...COUNTED, counted: { at: AT, goes: 1, kinds } }, offered: { ok: false, why: 'nothing_copied' } });
    expect(await screen.findByText(say('startOver.why.not_read'))).toBeTruthy();
    cleanup();
    const over = ended();
    await page({ startOver: { ...over, removed: { ...over.removed!, kinds } }, offered: { ok: false, why: 'nothing_copied' }, isADraft: true });
    expect(await screen.findByText(say('startOver.why.not_read.forGood'))).toBeTruthy();
    cleanup();
    await page({ startOver: { ...over, because: 'stopped_by_hand', removed: { ...over.removed!, kinds } }, offered: { ok: false, why: 'nothing_copied' } });
    expect(await screen.findByText(say('startOver.why.not_read'))).toBeTruthy();
  });

  it('at its end says what went, what stays, and that it is a draft', async () => {
    await page({ startOver: ended(), offered: { ok: false, why: 'nothing_copied' }, isADraft: true });
    const said = await screen.findByText(/^Er zijn 1\.203 items verwijderd uit het nieuwe account\./);
    expect(said).toHaveTextContent("Ook 2 lege mappen, agenda's of lijsten zijn weg.");
    expect(said).toHaveTextContent(say('startOver.draft'));
    expect(screen.getByText(say('startOver.why.only_copy'))).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Controleer en start' })).toHaveAttribute('href', `/mappings/${ID}/confirm`);
    cleanup();
    // Once it runs again that is no news any more.
    const { container } = await page({ startOver: ended(), offered: { ok: false, why: 'nothing_copied' } }, { lifecycle: 'active' });
    expect(container).toBeEmptyDOMElement();
  });

  const WHY: readonly WhyItEnded[] = ['stopped_by_hand', 'after_cutover', 'old_account_has_less', 'one_account', 'not_written_down', 'no_answer', 'count_lost', 'grant_withdrawn'];
  it.each(['en', 'nl'] as const)('says why it ended before its end, each in a sentence of its own (%s)', async (one) => {
    locale = one;
    for (const because of WHY) {
      await page({ startOver: ended({ because }), offered: OFFERED });
      expect(await screen.findByRole('status')).toHaveTextContent(say(`startOver.ended.${because}`));
      cleanup();
    }
    expect(new Set(WHY.map((because) => say(`startOver.ended.${because}`))).size).toBe(WHY.length);
  });

  it('asks about the empty folders with none of them ticked, and takes both answers', async () => {
    const places = [{ domain: 'file' as const, id: 'a', name: 'Vakantie' }, { domain: 'calendar' as const, id: 'b', name: 'Werk' }];
    const asks: StartOverResponse = { startOver: ended({ places }), offered: { ok: false, why: 'nothing_copied' }, isADraft: true };
    server.next = [{ status: 202, data: { ...asks, startOver: { ...ended(), state: 'removing', placesGoing: 1 } } }];
    await page(asks);
    const boxes = await screen.findAllByRole('checkbox');
    expect(boxes.map((box) => (box as HTMLInputElement).checked)).toEqual([false, false]);
    fireEvent.click(button('Verwijder wat u aanvinkt'));
    expect(server.pressed).toEqual([]);
    fireEvent.click(boxes[1]!);
    fireEvent.click(button('Verwijder deze ene'), { detail: 2 });
    expect(server.pressed).toEqual([]);
    fireEvent.click(button('Verwijder deze ene'));
    expect(await screen.findByText(/^Ownpace verwijdert de lege mappen/)).toBeTruthy();
    expect(server.pressed).toEqual([[`/migrations/${ID}/start-over/places`, { which: [{ domain: 'calendar', id: 'b' }] }]]);
    cleanup();

    server.pressed = [];
    server.next = [{ status: 202, data: { ...asks, startOver: ended() } }];
    await page(asks);
    fireEvent.click(await screen.findByRole('button', { name: 'Laat ze allemaal staan' }));
    await waitFor(() => expect(screen.queryAllByRole('checkbox')).toEqual([]));
    expect(server.pressed).toEqual([[`/migrations/${ID}/start-over/places`, { which: [] }]]);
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
