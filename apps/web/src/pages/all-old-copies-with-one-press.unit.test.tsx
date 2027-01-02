// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * ALL OLD COPIES OF FILES THAT MOVED, WITH ONE PRESS (workplan 0058 T31).
 *
 * A folder with thousands of files got another name, or an earlier version of ours had copied it under a name with other
 * capitals. Each file has two copies then, and the press for one is refused. *Remove all old copies* is an order: the
 * migration's passes carry it out, and the page says how far it is.
 *
 * Over the real operating service, with only axios's transport replaced: by a server that holds a list and an order, and
 * counts what it is asked. So this holds what a person's press does to the server, and what is on the page:
 *
 *  1. it is offered for the files of which nothing is in doubt, and for no others;
 *  2. one confirmation, whose *Cancel* has the focus, and nothing is sent before it;
 *  3. while it goes no row has a button, and the page asks a small door how far it is, and never the whole list;
 *  4. what came of it is said, with why some were left, and why it ended early where it did;
 *  5. *Stop*, a refusal, and a question without an answer, each in the reader's language;
 *  6. a file whose two places differ in capitals alone says both, and that nobody need have moved it.
 *
 * Every file and folder here is invented.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { AxiosRequestConfig } from 'axios';
import { MOVES_MEANING, MOVE_GUIDANCE, OLD_COPIES_CHANGED, type ItemMove, type MovesQueue, type OldCopiesOrder } from '@openmig/shared';
import { STRINGS, type StringKey } from '../i18n/strings.ts';
import { LocaleProvider } from '../i18n/index.tsx';

type Locale = 'en' | 'nl';
type Answer = { readonly status: number; readonly data?: unknown };

/** The fake server: its list, its order, and what it was asked. */
const server = vi.hoisted(() => ({
  queue: {} as Record<string, unknown>,
  order: undefined as unknown,
  /** Every request, as method and path, in turn. */
  asked: [] as string[],
  /** What each press named. */
  pressed: [] as unknown[],
  /** What the pass still does right after a *Stop*. */
  afterStop: undefined as (() => void) | undefined,
  /** What a request is answered with instead, by its method and path. */
  insteadOf: new Map<string, { status: number; data?: unknown }>(),
  answer: undefined as unknown as (path: string, body: unknown) => Promise<{ status: number; data?: unknown }>,
}));
const editionFlag = vi.hoisted(() => ({ ed: 'managed' as 'managed' | 'selfhost' }));

vi.mock('axios', async (importOriginal) => {
  const actual = await importOriginal<typeof import('axios')>();
  const real = actual.default;
  const adapter = async (config: { method?: string; url?: string; data?: string }) => {
    const said = await server.answer(
      `${(config.method ?? 'get').toUpperCase()} ${config.url ?? ''}`,
      config.data === undefined ? undefined : JSON.parse(config.data),
    );
    if (said.status === 0) throw Object.assign(new Error('Network Error'), { isAxiosError: true, code: 'ERR_NETWORK', config });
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
    queuePath: (queue: Parameters<typeof actual.queuePathFor>[1], mappingId?: string) => actual.queuePathFor(editionFlag.ed, queue, mappingId),
    mappingPath: (mappingId: string) => actual.mappingPathFor(editionFlag.ed, mappingId),
  };
});

import Moves from './Moves.tsx';
import { theLatest } from '../components/queues/OldCopiesPanel.tsx';
import { CONFIRM_GUARD_MS, confirmGuard } from '../components/queues/confirm-guard.ts';

const MAPPING = 'm-files';
const key = (n: number): string => n.toString(16).padStart(64, '0');
const AT = '2027-01-02T10:00:00.000Z';

const moved = (n: number, more: Partial<ItemMove> = {}): ItemMove => ({
  domain: 'file',
  naturalKeyHash: key(n),
  displayName: `${n}.jpg`,
  toDisplayName: `${n}.jpg`,
  from: 'Foto',
  to: 'Fotos 2026',
  toNaturalKeyHash: key(100_000 + n),
  recordedAt: new Date(Date.parse('2027-01-01T08:00:00Z') + n * 1000).toISOString(),
  sameFile: true,
  ...more,
});
/** One whose own number does not say it: changed as it moved, or from an account that gives none. */
const inDoubt = (n: number): ItemMove => {
  const { sameFile: _said, ...rest } = moved(n);
  return rest;
};
const order = (more: Partial<OldCopiesOrder> = {}): OldCopiesOrder => ({ orderedAt: AT, count: 3, removed: 0, stayed: [], state: 'going', ...more });

function holds(open: readonly ItemMove[], more: Partial<MovesQueue> = {}): void {
  server.queue = { migrationStatus: 'active', afterCutover: [], open, acknowledged: [], whatThisMeans: MOVES_MEANING, howToResolve: MOVE_GUIDANCE, ...more };
}

const BASE = { managed: '/migrations/m-files', selfhost: '/mappings/m-files' };
const LIST = { managed: 'GET /migrations/m-files/moves', selfhost: 'GET /moves' };
const door = (method: string, rest = '') => `${method} ${BASE[editionFlag.ed]}/moves/old-copies${rest}`;
const timesAsked = (what: string) => server.asked.filter((one) => one === what).length;

server.answer = async (path, body): Promise<Answer> => {
  server.asked.push(path);
  const instead = server.insteadOf.get(path);
  if (instead) return instead;
  if (path === LIST[editionFlag.ed]) return { status: 200, data: { [MAPPING]: { ...server.queue, ...(server.order === undefined ? {} : { oldCopies: server.order }) } } };
  if (path === door('GET')) return { status: 200, data: server.order === undefined ? {} : { oldCopies: server.order } };
  if (path === door('POST')) {
    server.pressed.push(body);
    server.order = order({ count: (body as { count: number }).count });
    return { status: 202, data: { oldCopies: server.order } };
  }
  if (path === door('POST', '/stop')) {
    server.order = { ...(server.order as OldCopiesOrder), state: 'stopped', stoppedBecause: 'stopped_by_hand', endedAt: '2027-01-02T10:05:00.000Z' };
    const said = { oldCopies: server.order };
    server.afterStop?.();
    return { status: 200, data: said };
  }
  return { status: 404, data: { error: 'no_such_route', message: path } };
};

function show(locale: Locale, pollMs = 15): void {
  window.localStorage.setItem('ownpace.locale', locale);
  const at = editionFlag.ed === 'managed' ? { path: '/mappings/:mappingId/moves', url: `/mappings/${MAPPING}/moves` } : { path: '/moves', url: '/moves' };
  render(
    <LocaleProvider>
      <MemoryRouter initialEntries={[at.url]}>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <Routes>
            <Route path={at.path} element={<Moves receiptPollMs={10} oldCopiesPollMs={pollMs} />} />
          </Routes>
        </QueryClientProvider>
      </MemoryRouter>
    </LocaleProvider>,
  );
}

const say = (locale: Locale, k: StringKey, values: Record<string, string | number> = {}): string =>
  Object.entries(values).reduce((text, [name, value]) => text.split(`{${name}}`).join(String(value)), STRINGS[locale][k] as string);
const pressOf = (locale: Locale, count: number) => screen.queryByRole('button', { name: say(locale, 'moves.removeAll', { count }) });
const findPress = (locale: Locale, count: number) => screen.findByRole('button', { name: say(locale, 'moves.removeAll', { count }) });
/** The line above the list, for all of them. */
const line = () => document.querySelector<HTMLElement>('[data-old-copies] [role="status"]')!;
const rowsWithButtons = () => document.querySelectorAll('[data-row-buttons]').length;
/** Opens the question and answers it. */
const pressAndConfirm = async (locale: Locale, count: number) => {
  fireEvent.click(await findPress(locale, count));
  fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: say(locale, 'moves.removeAll.yes', { count }) }));
};

beforeEach(() => {
  server.order = undefined;
  server.asked.length = 0;
  server.pressed.length = 0;
  server.insteadOf.clear();
  server.afterStop = undefined;
  editionFlag.ed = 'managed';
  holds([moved(1), moved(2), moved(3)]);
});
afterEach(() => {
  confirmGuard.ms = 0;
  window.localStorage.removeItem('ownpace.locale');
});

describe('it is offered', () => {
  it.each(['en', 'nl'] as const)('for the files of which nothing is in doubt, beside the press that leaves them all, in %s', async (locale) => {
    holds([moved(1), inDoubt(2), moved(3), moved(4), { ...moved(5), domain: 'email' }]);
    show(locale);
    const press = await findPress(locale, 3);
    const leave = screen.getByRole('button', { name: say(locale, 'moves.keepAll', { count: 5 }) });
    expect(Boolean(leave.compareDocumentPosition(press) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
    expect(Boolean(press.compareDocumentPosition(screen.getAllByRole('listitem')[0]!) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);
  });

  it.each([
    ['one row, whose own button says it', () => holds([moved(1), inDoubt(2)])],
    ['files past their switch', () => holds([moved(1), moved(2)], { afterCutover: ['file'] })],
    ['a migration that is finished', () => holds([moved(1), moved(2)], { migrationStatus: 'done', reportingClosed: 'It ended.' })],
  ])('not for %s', async (_what, set) => {
    set();
    show('en');
    await screen.findAllByRole('listitem');
    expect(screen.queryByText(/Remove all old copies \(/)).toBeNull();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});

describe('one confirmation', () => {
  it.each(['en', 'nl'] as const)('names how many, and says what goes and what stays. *Cancel* has the focus, and nothing is sent, in %s', async (locale) => {
    show(locale);
    const press = await findPress(locale, 3);
    fireEvent.click(press);
    const asks = screen.getByRole('alertdialog', { name: say(locale, 'moves.removeAll.question', { count: 3 }) });
    for (const part of ['both', 'only', 'stays', 'bin'] as const) expect(asks).toHaveTextContent(say(locale, `moves.removeAll.lead.${part}`));
    const cancel = within(asks).getByRole('button', { name: say(locale, 'moves.removeAll.no') });
    expect(cancel).toHaveFocus();
    fireEvent.click(cancel);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(await findPress(locale, 3)).toHaveFocus();
    expect(server.asked.filter((one) => one.includes('/moves'))).toEqual([LIST.managed]);
  });

  it('closes at Escape, and keeps Tab and the focus inside', async () => {
    show('en');
    fireEvent.click(await findPress('en', 3));
    const asks = screen.getByRole('alertdialog');
    const [cancel, remove] = within(asks).getAllByRole('button');
    fireEvent.keyDown(cancel!, { key: 'Tab', shiftKey: true });
    expect(remove).toHaveFocus();
    fireEvent.keyDown(remove!, { key: 'Tab' });
    expect(cancel).toHaveFocus();
    screen.getByRole('button', { name: say('en', 'moves.keepAll', { count: 3 }) }).focus();
    expect(cancel).toHaveFocus();
    fireEvent.keyDown(asks, { key: 'Escape' });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(await findPress('en', 3)).toHaveFocus();
    expect(server.pressed).toEqual([]);
  });

  it('takes no second click of a double click, and none that comes too soon', async () => {
    show('en');
    fireEvent.click(await findPress('en', 3));
    const remove = screen.getByRole('button', { name: 'Remove 3' });
    fireEvent.click(remove, { detail: 2 });
    confirmGuard.ms = CONFIRM_GUARD_MS;
    fireEvent.click(remove, { detail: 1 });
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(server.pressed).toEqual([]);
  });

  it.each(['managed', 'selfhost'] as const)('and then says how many, and up to when they were told, once (%s)', async (edition) => {
    editionFlag.ed = edition;
    holds([moved(3), moved(1), inDoubt(9), moved(2)]);
    show('en');
    await pressAndConfirm('en', 3);
    await waitFor(() => expect(server.pressed).toEqual([{ count: 3, upTo: moved(3).recordedAt }]));
    expect(timesAsked(door('POST'))).toBe(1);
  });
});

describe('while it goes', () => {
  it.each(['en', 'nl'] as const)('no row has a button, and the page says how far it is and asks a small door, in %s', async (locale) => {
    show(locale);
    await pressAndConfirm(locale, 3);
    await waitFor(() => expect(line()).toHaveTextContent(say(locale, 'moves.removeAll.going')));
    expect(line()).toHaveTextContent(say(locale, 'moves.removeAll.going.byItself'));
    // The focus was on the button that went, and is where the person reads on.
    expect(line()).toHaveFocus();
    expect(screen.getByText(say(locale, 'moves.removeAll.notYet'))).toBeInTheDocument();
    expect(rowsWithButtons()).toBe(0);
    expect(pressOf(locale, 3)).toBeNull();
    expect(screen.queryByRole('button', { name: say(locale, 'moves.keepAll', { count: 3 }) })).toBeNull();
    expect(screen.getAllByRole('listitem').length).toBeGreaterThanOrEqual(3);

    server.order = order({ removed: 2 });
    expect(await screen.findByText(say(locale, 'moves.removeAll.soFar', { removed: 2, count: 3 }))).toBeInTheDocument();
    // Beside the line that is said, or a screen reader would say the count again every few seconds.
    expect(line()).not.toHaveTextContent('2');
    expect(timesAsked(door('GET'))).toBeGreaterThan(0);
    expect(timesAsked(LIST.managed)).toBe(1);
  });

  it('it says so to who opens the page then, and that it waits where the migration is paused', async () => {
    server.order = order({ removed: 1 });
    holds([moved(1), moved(2)], { migrationStatus: 'paused' });
    show('nl');
    await waitFor(() => expect(line()).toHaveTextContent(say('nl', 'moves.removeAll.going.waits')));
    expect(line()).not.toHaveTextContent(say('nl', 'moves.removeAll.going.byItself'));
    expect(screen.getByText('Tot nu toe 1 van de 3.')).toBeInTheDocument();
    expect(rowsWithButtons()).toBe(0);
    // Nobody pressed anything here, so nothing took the focus.
    expect(document.body).toHaveFocus();
  });

  it('and where the migration runs and copies no files at the moment', async () => {
    server.order = order({ removed: 1, waits: true });
    holds([moved(1), moved(2)]);
    show('en');
    await waitFor(() => expect(line()).toHaveTextContent(say('en', 'moves.removeAll.going.waits')));
    expect(line()).not.toHaveTextContent(say('en', 'moves.removeAll.going.byItself'));
  });

  it.each(['en', 'nl'] as const)('one that a finished migration left halfway says that, in %s', async (locale) => {
    server.order = order({ removed: 2, state: 'stopped', stoppedBecause: 'not_running' });
    holds([moved(1)]);
    show(locale);
    await waitFor(() => expect(line()).toHaveTextContent(say(locale, 'moves.removeAll.stopped.finished')));
    expect(line()).not.toHaveTextContent('not_running');
  });

  it('says that it cannot be read from the second time in a row, and no more once it can', async () => {
    server.order = order({ removed: 1 });
    server.insteadOf.set(door('GET'), { status: 503, data: {} });
    show('en');
    const said = await screen.findByText(/How far it is could not be read, \d+ times in a row\. Still asking\./);
    expect(said).not.toHaveTextContent(', 1 times');
    expect(line()).toHaveTextContent(say('en', 'moves.removeAll.going'));
    server.insteadOf.clear();
    await waitFor(() => expect(screen.queryByText(/could not be read/)).toBeNull());
  });
});

describe('what came of it', () => {
  it.each(['en', 'nl'] as const)('is said once it is over: how many went, and why the others are still there, in %s', async (locale) => {
    show(locale);
    await pressAndConfirm(locale, 3);
    await waitFor(() => expect(line()).toHaveTextContent(say(locale, 'moves.removeAll.going')));
    holds([moved(2), moved(3)]);
    server.order = order({
      count: 9, removed: 7, state: 'done', endedAt: '2027-01-02T10:20:00.000Z',
      stayed: [{ code: 'edited_on_target', count: 1 }, { code: 'no_answer', count: 1 }],
    });
    await waitFor(() => expect(line()).toHaveTextContent(say(locale, 'moves.removeAll.removed.many', { count: 7 })));
    expect(document.querySelector('[data-old-copies] time')).toHaveAttribute('datetime', '2027-01-02T10:20:00.000Z');
    const left = screen.getByText(say(locale, 'moves.removeAll.left.many', { count: 2 })).parentElement!;
    expect([...left.querySelectorAll('li')].map((one) => one.textContent)).toEqual([
      `1: ${say(locale, 'moves.refused.editedOnTarget')}`,
      `1: ${say(locale, 'moves.refused.noAnswer')}`,
    ]);
    // The list is read again, once. Who is left has a press of their own, and so have the two together.
    expect(await findPress(locale, 2)).toBeInTheDocument();
    expect(rowsWithButtons()).toBe(2);
    expect(timesAsked(LIST.managed)).toBe(2);
    const askedByThen = timesAsked(door('GET'));
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(timesAsked(door('GET'))).toBe(askedByThen);
  });

  it('is there with an empty list, which is what a list is once all of them went', async () => {
    holds([]);
    server.order = order({ count: 8, removed: 8, state: 'done', endedAt: '2027-01-02T10:20:00.000Z' });
    show('nl');
    await waitFor(() => expect(line()).toHaveTextContent('8 oude kopieën zijn verwijderd in het nieuwe account.'));
    expect(screen.queryByText(/blijven staan:/)).toBeNull();
    expect(screen.getByText(say('nl', 'moves.empty.open'))).toBeInTheDocument();
  });

  it.each([
    ['no_answer', 'moves.removeAll.stopped.noAnswer'],
    ['after_cutover', 'moves.refused.afterCutover'],
    ['mass_deletion_suspected', 'moves.refused.massDeletionSuspected'],
    ['removed_record_pending', 'moves.refused.removedRecordPending'],
    ['target_cannot_confirm', 'moves.refused.targetCannotConfirm'],
  ] as const)('and why, where it ended early: %s', async (stoppedBecause, why) => {
    for (const [removed, went] of [[0, 'none'], [1, 'one']] as const) {
      cleanup();
      server.order = order({ removed, state: 'stopped', stoppedBecause, endedAt: '2027-01-02T10:20:00.000Z' });
      show('nl');
      await waitFor(() =>
        expect(line()).toHaveTextContent(`${say('nl', `moves.removeAll.removed.${went}`)} ${say('nl', 'moves.removeAll.stopped')} ${say('nl', why)}`),
      );
    }
  });

  it('of an order that a finished migration left halfway, what went, and nothing is asked any more', async () => {
    holds([moved(1)], { migrationStatus: 'done', reportingClosed: 'It ended.' });
    server.order = order({ removed: 2 });
    show('en');
    await waitFor(() => expect(line()).toHaveTextContent('2 old copies were removed in the new account.'));
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(timesAsked(door('GET'))).toBe(0);
  });
});

describe('*Stop*, and a press that is not taken', () => {
  it.each(['managed', 'selfhost'] as const)('stops it, and the list is read again a moment later (%s)', async (edition) => {
    editionFlag.ed = edition;
    server.order = order({ removed: 1 });
    // What was under way then ends a moment later, and is counted. A list that is read at once says one too few, for good.
    server.afterStop = () => setTimeout(() => (server.order = { ...(server.order as OldCopiesOrder), removed: 2 }), 60);
    show('en', 250);
    const stop = await screen.findByRole('button', { name: 'Stop' });
    stop.focus();
    fireEvent.click(stop);
    await waitFor(() => expect(line()).toHaveTextContent(say('en', 'moves.removeAll.stoppedByHand')));
    expect(line()).toHaveFocus();
    expect(timesAsked(door('POST', '/stop'))).toBe(1);
    await waitFor(() => expect(line()).toHaveTextContent('2 old copies were removed in the new account.'));
    await waitFor(() => expect(timesAsked(LIST[edition])).toBe(2));
    expect(await findPress('en', 3)).toBeInTheDocument();
  });

  it('says why a *Stop* was not taken, and it can be pressed again', async () => {
    server.order = order({ removed: 1 });
    server.insteadOf.set(door('POST', '/stop'), { status: 404, data: { error: 'migration_not_found', message: 'No such migration.', messageNl: 'Deze migratie is er niet.' } });
    show('nl');
    fireEvent.click(await screen.findByRole('button', { name: 'Stoppen' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Deze migratie is er niet.');
    expect(screen.getByRole('button', { name: 'Stoppen' })).not.toHaveAttribute('aria-disabled');
  });

  it.each([
    ['en', { status: 409, data: OLD_COPIES_CHANGED }, OLD_COPIES_CHANGED.message],
    ['nl', { status: 409, data: OLD_COPIES_CHANGED }, OLD_COPIES_CHANGED.messageNl],
    // The gates say their own in English alone, and the page has the Dutch for its code.
    ['nl', { status: 403, data: { error: 'after_cutover', message: 'This data type is past its cutover.' } }, STRINGS.nl['moves.refused.afterCutover']],
  ] as const)('says why it was not taken, reads the list again, and nothing goes, in %s', async (locale, answer, why) => {
    server.insteadOf.set(door('POST'), answer);
    show(locale);
    await pressAndConfirm(locale, 3);
    expect(await screen.findByRole('alert')).toHaveTextContent(why);
    await waitFor(() => expect(timesAsked(LIST.managed)).toBe(2));
    expect(await findPress(locale, 3)).toHaveFocus();
    expect(rowsWithButtons()).toBe(3);
    expect(line()).toBeEmptyDOMElement();
    // Pressed again, and taken, it says that no more.
    server.insteadOf.clear();
    await pressAndConfirm(locale, 3);
    await waitFor(() => expect(line()).toHaveTextContent(say(locale, 'moves.removeAll.going')));
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('which answer is the latest', () => {
  it('of two orders the later one, and of one the one that is further', () => {
    const [older, newer] = [order(), order({ orderedAt: '2027-01-03T10:00:00.000Z' })];
    const ended = order({ state: 'done', removed: 3, orderedAt: AT });
    expect(theLatest(undefined, undefined)).toBeUndefined();
    for (const [a, b, latest] of [[older, undefined, older], [older, newer, newer], [ended, newer, newer], [older, ended, ended], [order({ removed: 2 }), older, order({ removed: 2 })], [order({ stayed: [{ code: 'not_ours', count: 1 }] }), older, order({ stayed: [{ code: 'not_ours', count: 1 }] })]] as const) {
      expect(theLatest(a, b)).toEqual(latest);
      expect(theLatest(b, a)).toEqual(latest);
    }
  });
});

describe('a file whose two places differ in capitals alone', () => {
  const capitals = (n: number) => moved(n, { from: "2016/foto's", to: "2016/Foto's" });

  it('says both places in full, so that the difference is seen', async () => {
    holds([capitals(1)]);
    show('nl');
    const row = (await screen.findByTitle(key(1))).closest('li')!;
    expect(within(row).getByText("/2016/foto's/1.jpg")).toBeInTheDocument();
    expect(within(row).getByText("/2016/Foto's/1.jpg")).toBeInTheDocument();
  });

  it.each(['en', 'nl'] as const)('and one line above them says how many, and that nobody need have moved them, in %s', async (locale) => {
    const accent = moved(7, { from: 'Café'.normalize('NFD'), to: 'Café'.normalize('NFC') });
    holds([capitals(1), capitals(2), accent, moved(4), moved(5, { from: 'Docs', to: 'Docs', toDisplayName: 'other.jpg' }), { ...capitals(6), domain: 'email' }]);
    show(locale);
    expect(await screen.findByText(say(locale, 'moves.capitals.many', { count: 3 }))).toBeInTheDocument();
  });

  it('in its own words for one, and not at all where a file really moved', async () => {
    holds([capitals(1), moved(2)]);
    show('en');
    expect(await screen.findByText(say('en', 'moves.capitals.one'))).toBeInTheDocument();
    cleanup();
    holds([moved(2), moved(3)]);
    show('en');
    await screen.findAllByRole('listitem');
    expect(screen.queryByText(/only capitals differ/)).toBeNull();
  });
});
