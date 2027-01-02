// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * ONE PRESS THAT LEAVES THOUSANDS AS THEY ARE, AND ARRIVES (workplan 0164 T6).
 *
 * *Keep all copies* on *Deleted in the old account* sent a request for each
 * row, all at the same moment, and read the whole list again after every
 * answer. The API takes 1,200 requests a minute from one address, so with
 * 6,000 rows most were refused, each in a sentence of its own. And *Moved in
 * the old account*, where a folder that got another name is a row for each
 * file in it, had no such press at all.
 *
 * Over the real operating service, with only axios's transport replaced: by a
 * server that holds a list, closes the rows it is sent, and counts what it is
 * asked. So this holds what a person's press does to the API, and what is on
 * the page afterwards:
 *
 *  1. 1,201 rows are three requests, one after the other, and one reading of
 *     the list, and the page is drawn a handful of times and not per row;
 *  2. a piece that is refused ends it, in both languages: said once, nothing
 *     sent after it, and every row without an answer has its buttons back;
 *  3. no answer at all is said the same way, and the press can be made again;
 *  4. while it runs the press and the rows' buttons are quiet, and focus goes
 *     to the list's heading once the press is gone;
 *  5. on *Moved* the press stands above the rows from two on, with the line
 *     that is true of them: a file has two copies, a mail has one.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { AxiosRequestConfig } from 'axios';
import {
  DELETIONS_MEANING,
  DELETION_GUIDANCE,
  KEPT_AT_ONCE,
  MOVES_MEANING,
  MOVE_GUIDANCE,
  decisionEffectFields,
  deletionsKeptEffect,
  movesKeptEffect,
  type ItemDeletion,
  type ItemMove,
} from '@openmig/shared';
import { STRINGS, type StringKey } from '../i18n/strings.ts';
import { LocaleProvider } from '../i18n/index.tsx';

type Locale = 'en' | 'nl';
type Queue = 'deletions' | 'moves';
type Answer = { readonly status: number; readonly data?: unknown };

/** The fake server: the rows it holds, the ones it closed, and what it was asked. */
const server = vi.hoisted(() => ({
  rows: [] as Array<{ naturalKeyHash: string }>,
  closed: new Set<string>(),
  /** Each request to keep: its path, and the keys it named. */
  kept: [] as Array<{ readonly path: string; readonly action: unknown; readonly keys: readonly string[] }>,
  /** Every other request that writes: none of these presses may make one. */
  otherPosts: [] as string[],
  listRead: 0,
  /** Requests to keep under way at one moment: more than one is what filled the limit. */
  underWay: 0,
  mostAtOnce: 0,
  /** What the nth request to keep is answered with instead of doing it (from 1). */
  insteadOf: new Map<number, { status: number; data?: unknown }>(),
  /** Each held until the test lets go, when set: a request to keep, and a reading of the list. */
  gate: undefined as Promise<void> | undefined,
  listGate: undefined as Promise<void> | undefined,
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
  const create = (config?: AxiosRequestConfig) =>
    real.create({ ...config, adapter: adapter as unknown as AxiosRequestConfig['adapter'] });
  return { ...actual, default: Object.assign(Object.create(real) as typeof real, real, { create }) };
});

vi.mock('../services/edition', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/edition.ts')>();
  return {
    ...actual,
    edition: () => editionFlag.ed,
    isSelfHost: () => editionFlag.ed === 'selfhost',
    queuePath: (queue: Parameters<typeof actual.queuePathFor>[1], mappingId?: string) =>
      actual.queuePathFor(editionFlag.ed, queue, mappingId),
    mappingPath: (mappingId: string) => actual.mappingPathFor(editionFlag.ed, mappingId),
  };
});

import Deletions from './Deletions.tsx';
import Moves from './Moves.tsx';

const MAPPING = 'm-many';

/** A key as the ledger makes one: 64 characters of hex. */
const key = (n: number): string => n.toString(16).padStart(64, '0');

const deleted = (n: number): ItemDeletion => ({
  domain: 'file',
  collection: 'Foto',
  displayName: `${n}.jpg`,
  absentPasses: 0,
  confirmed: true,
  // Assumed rows have no delete button, and are kept by the same press.
  evidence: n % 2 === 0 ? 'inferred' : 'reported',
  naturalKeyHash: key(n),
});

const moved = (n: number, domain: ItemMove['domain'] = 'file'): ItemMove => ({
  domain,
  naturalKeyHash: key(n),
  displayName: `${n}.jpg`,
  from: 'Foto',
  to: 'Fotos 2026',
  ...(domain === 'file' ? { toNaturalKeyHash: key(100_000 + n), toDisplayName: `${n}.jpg` } : {}),
});

const many = <T,>(count: number, row: (n: number) => T): T[] => Array.from({ length: count }, (_, i) => row(i + 1));

const EFFECT = { deletions: deletionsKeptEffect, moves: movesKeptEffect };

/** The list as the API answers it: what was closed stands under *Already decided*. */
function theList(queue: Queue): unknown {
  const decided = (at: boolean) =>
    server.rows
      .filter((row) => server.closed.has(row.naturalKeyHash) === at)
      .map((row) => (at ? { ...row, acknowledgedAt: '2027-01-02T00:00:00Z', decided: 'kept' } : row));
  const shared = { migrationStatus: 'active', afterCutover: [], acknowledged: decided(true) };
  return {
    [MAPPING]:
      queue === 'deletions'
        ? {
            ...shared,
            confirmed: decided(false),
            watching: [],
            whatThisMeans: DELETIONS_MEANING,
            howToResolve: DELETION_GUIDANCE,
            earlierExports: { waiting: [], kept: [] },
          }
        : { ...shared, open: decided(false), whatThisMeans: MOVES_MEANING, howToResolve: MOVE_GUIDANCE },
  };
}

server.answer = async (path, body): Promise<Answer> => {
  const list = /^GET (?:\/migrations\/m-many)?\/(deletions|moves)$/.exec(path);
  if (list) {
    server.listRead += 1;
    await server.listGate;
    return { status: 200, data: theList(list[1] as Queue) };
  }
  if (path.endsWith('/apply-deletions')) return { status: 200, data: { autoApplyRelocations: false, source: 'mapping' } };
  const press = /^POST \/(?:migrations|mappings)\/m-many\/(deletions|moves)$/.exec(path);
  if (!press) {
    if (path.startsWith('POST')) server.otherPosts.push(path);
    return { status: 404, data: { error: 'no_such_route', message: path } };
  }
  const asked = body as { action?: unknown; naturalKeyHashes: readonly string[] };
  server.kept.push({ path: path.slice('POST '.length), action: asked.action, keys: asked.naturalKeyHashes });
  const nth = server.kept.length;
  server.underWay += 1;
  server.mostAtOnce = Math.max(server.mostAtOnce, server.underWay);
  // A round trip: whatever else is sent at the same moment is under way with it.
  await new Promise((resolve) => setTimeout(resolve, 1));
  await server.gate;
  server.underWay -= 1;
  const instead = server.insteadOf.get(nth);
  if (instead) return instead;
  const open = asked.naturalKeyHashes.filter((k) => !server.closed.has(k));
  for (const k of open) server.closed.add(k);
  const effect = EFFECT[press[1] as Queue](open.length);
  return { status: 200, data: { status: 'ok', action: 'keep', matched: open.length, ...decisionEffectFields(effect) } };
};

/** How often the page was drawn. */
let drawn = 0;

function show(queue: Queue, locale: Locale): void {
  window.localStorage.setItem('ownpace.locale', locale);
  const Page = queue === 'deletions' ? Deletions : Moves;
  const at = editionFlag.ed === 'managed' ? { path: `/mappings/:mappingId/${queue}`, url: `/mappings/${MAPPING}/${queue}` } : { path: `/${queue}`, url: `/${queue}` };
  render(
    <LocaleProvider>
      <MemoryRouter initialEntries={[at.url]}>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <React.Profiler id="page" onRender={() => (drawn += 1)}>
            <Routes>
              <Route path={at.path} element={<Page />} />
            </Routes>
          </React.Profiler>
        </QueryClientProvider>
      </MemoryRouter>
    </LocaleProvider>,
  );
}

const say = (locale: Locale, k: StringKey, values: Record<string, number> = {}): string =>
  Object.entries(values).reduce((text, [name, value]) => text.split(`{${name}}`).join(String(value)), STRINGS[locale][k] as string);
const KEEP_ALL: Record<Queue, StringKey> = { deletions: 'deletions.keepAll', moves: 'moves.keepAll' };

/** The press, by its words: a search by role reads every one of thousands of buttons. */
const thePress = async (queue: Queue, locale: Locale, count: number): Promise<HTMLElement> =>
  (await screen.findByText(say(locale, KEEP_ALL[queue], { count }), {}, { timeout: 20_000 })).closest('button')!;
const rowsWithButtons = (): number => document.querySelectorAll('[data-row-buttons]').length;
const waiting = (locale: Locale): string | null =>
  screen.getByText(say(locale, 'queue.waitingOnYou'), { selector: 'h4' }).textContent;

beforeEach(() => {
  server.rows = [];
  server.closed.clear();
  server.kept.length = 0;
  server.otherPosts.length = 0;
  server.listRead = 0;
  server.underWay = 0;
  server.mostAtOnce = 0;
  server.insteadOf.clear();
  server.gate = undefined;
  server.listGate = undefined;
  editionFlag.ed = 'managed';
  drawn = 0;
});
afterEach(() => {
  window.localStorage.removeItem('ownpace.locale');
});

describe('1,201 rows, one press', () => {
  it.each([
    { queue: 'deletions', locale: 'en', path: '/migrations/m-many/deletions', edition: 'managed' },
    { queue: 'moves', locale: 'nl', path: '/mappings/m-many/moves', edition: 'selfhost' },
  ] as const)(
    '$queue ($edition, $locale): three requests one after the other, and the list read once at the end',
    async ({ queue, locale, path, edition }) => {
      editionFlag.ed = edition;
      server.rows = queue === 'deletions' ? many(1201, deleted) : many(1201, (n) => moved(n));
      show(queue, locale);
      const press = await thePress(queue, locale, 1201);
      expect(rowsWithButtons()).toBe(1201);
      const drawnBefore = drawn;

      fireEvent.click(press);
      await waitFor(() => expect(waiting(locale)).toContain('(0)'), { timeout: 60_000 });

      // In pieces, in the list's order, and never two at the same moment.
      expect(server.kept.map(({ keys }) => keys.length)).toEqual([KEPT_AT_ONCE, KEPT_AT_ONCE, 201]);
      expect(server.kept.map((asked) => [asked.path, asked.action])).toEqual(Array(3).fill([path, 'keep']));
      expect(server.kept.flatMap(({ keys }) => keys)).toEqual(server.rows.map((row) => row.naturalKeyHash));
      expect(server.mostAtOnce).toBe(1);
      expect(server.otherPosts).toEqual([]);
      // Once when the page opened, and once at the end.
      expect(server.listRead).toBe(2);
      // The rows of a piece are answered in one go: a handful of drawings, and not one for each row.
      expect(drawn - drawnBefore).toBeLessThan(20);

      expect(rowsWithButtons()).toBe(0);
      const decided = screen.getByText(say(locale, 'queue.alreadyDecided'), { selector: 'h4' });
      expect(decided.textContent).toContain('(1201)');
      expect(screen.queryByRole('alert')).toBeNull();
    },
    120_000,
  );
});

describe('a piece that is refused ends it', () => {
  // The API's own limit, as it answers (`api-rate-limit.ts`).
  const LIMITED = {
    status: 429,
    data: { error: 'rate_limited', message: 'That is more requests than we expected.', messageNl: 'Dat waren meer verzoeken dan wij verwachten.' },
  };
  const WHY = { en: LIMITED.data.message, nl: LIMITED.data.messageNl };

  it.each([
    { queue: 'deletions', locale: 'nl' },
    { queue: 'moves', locale: 'en' },
  ] as const)(
    '$queue ($locale): the second of three. It is said once, nothing is sent after it, and 701 rows have their buttons back',
    async ({ queue, locale }) => {
      server.rows = queue === 'deletions' ? many(1201, deleted) : many(1201, (n) => moved(n));
      server.insteadOf.set(2, LIMITED);
      show(queue, locale);
      fireEvent.click(await thePress(queue, locale, 1201));

      // The list read at the end has the rows that got no answer, and the press is for those.
      const again = await thePress(queue, locale, 701);
      await waitFor(() => expect(waiting(locale)).toContain('(701)'), { timeout: 60_000 });
      expect(server.kept.map(({ keys }) => keys.length)).toEqual([500, 500]);
      expect(server.listRead).toBe(2);
      expect(rowsWithButtons()).toBe(701);
      expect(again).not.toHaveAttribute('aria-disabled');

      // Once, with how far it came and why.
      expect(screen.getByRole('alert').textContent).toBe(
        `${say(locale, 'queue.keepAll.stopped', { done: 500, count: 1201 })} ${WHY[locale]}`,
      );
      expect(screen.getAllByText(new RegExp(WHY[locale]))).toHaveLength(1);

      // And pressed once more, it goes on with them, and says no more that it stopped.
      fireEvent.click(again);
      await waitFor(() => expect(waiting(locale)).toContain('(0)'), { timeout: 60_000 });
      expect(server.kept.map(({ keys }) => keys.length)).toEqual([500, 500, 500, 201]);
      expect(server.listRead).toBe(3);
      expect(screen.queryByRole('alert')).toBeNull();
    },
    120_000,
  );

  it.each(['en', 'nl'] as const)('the first, with no answer at all, is said too, in %s', async (locale) => {
    server.rows = many(3, deleted);
    server.insteadOf.set(1, { status: 0 });
    show('deletions', locale);
    fireEvent.click(await thePress('deletions', locale, 3));

    const said = await screen.findByRole('alert');
    expect(said.textContent).toMatch(new RegExp(`^${say(locale, 'queue.keepAll.failed')} .+`));
    await thePress('deletions', locale, 3);
    expect(rowsWithButtons()).toBe(3);
    await waitFor(() => expect(server.listRead).toBe(2));
  });
});

describe('while it runs', () => {
  it('the press and the rows’ buttons are quiet, a second press sends nothing, and focus ends on the list’s heading', async () => {
    let letGo: () => void = () => undefined;
    server.gate = new Promise((resolve) => (letGo = resolve));
    server.rows = many(3, (n) => moved(n));
    show('moves', 'en');
    const press = await thePress('moves', 'en', 3);
    press.focus();
    fireEvent.click(press);

    await waitFor(() => expect(press).toHaveAttribute('aria-disabled', 'true'));
    // It is still there, says how many it is for, and has the focus it had.
    expect(press).toHaveTextContent('Leave them all where they are (3)');
    expect(press).toHaveFocus();
    const inTheRows = [...document.querySelectorAll('[data-row-buttons] button')];
    expect(inTheRows.length).toBe(6);
    for (const button of inTheRows) expect(button).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(press);
    fireEvent.click(inTheRows[0]!);

    await act(async () => letGo());
    const heading = screen.getByText('Waiting on you', { selector: 'h4' });
    await waitFor(() => expect(heading).toHaveFocus());
    await waitFor(() => expect(heading.textContent).toContain('(0)'));
    expect(heading).toHaveFocus();
    expect(server.kept).toHaveLength(1);
    expect(server.otherPosts).toEqual([]);
  });

  it('each row of a piece says what the server said of it, until the list is read again', async () => {
    let letGo: () => void = () => undefined;
    server.rows = many(2, (n) => moved(n));
    show('moves', 'nl');
    const press = await thePress('moves', 'nl', 2);
    server.listGate = new Promise((resolve) => (letGo = resolve));
    fireEvent.click(press);
    expect(await screen.findAllByText(/^Keuze vastgelegd voor 2 items\. Aan geen van beide kanten is iets veranderd\./)).toHaveLength(2);
    // Nothing is offered for a row that has its answer, and no press for all of them either.
    expect(rowsWithButtons()).toBe(0);
    expect(screen.queryByText(/Laat alles staan/)).toBeNull();

    await act(async () => letGo());
    await waitFor(() => expect(waiting('nl')).toContain('(0)'));
    expect(screen.getAllByText('Blijft staan in het nieuwe account')).toHaveLength(2);
  });
});

describe('the press on *Moved*', () => {
  const TWO_COPIES = {
    en: 'Leaving one where it is removes nothing. The old copy and the new one both stay.',
    nl: 'Laat u er een staan, dan verdwijnt er niets. De oude en de nieuwe kopie blijven allebei.',
  };
  const ONE_COPY = { en: 'Leaving one where it is changes nothing.', nl: 'Laat u er een staan, dan verandert er niets.' };
  const PRESS = { en: 'Leave them all where they are (2)', nl: 'Laat alles staan (2)' };

  it.each(['en', 'nl'] as const)('stands above the rows with the line about a file’s two copies, in %s', async (locale) => {
    server.rows = [moved(1, 'email'), moved(2)];
    show('moves', locale);
    const press = await screen.findByRole('button', { name: PRESS[locale] });
    const line = screen.getByText(TWO_COPIES[locale]);
    expect(screen.queryByText(ONE_COPY[locale])).toBeNull();
    const before = (first: Element, second: Element) =>
      Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(before(line, press)).toBe(true);
    expect(before(press, screen.getAllByRole('listitem')[0]!)).toBe(true);
  });

  it.each(['en', 'nl'] as const)('says less where no row is a file: there is one copy, in %s', async (locale) => {
    server.rows = [moved(1, 'email'), moved(2, 'calendar')];
    show('moves', locale);
    await screen.findByRole('button', { name: PRESS[locale] });
    expect(screen.getByText(ONE_COPY[locale])).toBeInTheDocument();
    expect(screen.queryByText(TWO_COPIES[locale])).toBeNull();
  });

  it('is not there for one row, whose own button says it, and neither is its line', async () => {
    server.rows = [moved(1)];
    show('moves', 'en');
    const row = await screen.findByRole('group', { name: '/Foto/1.jpg' });
    expect(within(row).getByRole('button', { name: 'Leave it where it is' })).toBeInTheDocument();
    expect(screen.queryByText(/Leave them all where they are/)).toBeNull();
    expect(screen.queryByText(TWO_COPIES.en)).toBeNull();
  });

  it.each([
    ['en', 'press Leave them all where they are,'],
    ['nl', 'Druk dan op Laat alles staan en'],
  ] as const)('is what the refusal of too many at once names, in %s', (locale, named) => {
    const refusal = STRINGS[locale]['moves.refused.massRelocationSuspected'];
    expect(refusal).toContain(named);
    // By the words on the press itself.
    expect(named).toContain(STRINGS[locale]['moves.keepAll'].replace(' ({count})', ''));
    // And before it the press that goes by the file's own number, which many at once do not stop (0058 T31).
    expect(refusal.indexOf(STRINGS[locale]['moves.removeAll'].replace(' ({count})', ''))).toBeGreaterThan(0);
    expect(refusal.indexOf(STRINGS[locale]['moves.removeAll'].replace(' ({count})', ''))).toBeLessThan(refusal.indexOf(named));
    expect(refusal).not.toMatch(/for each|bij elk\b/);
  });
});
