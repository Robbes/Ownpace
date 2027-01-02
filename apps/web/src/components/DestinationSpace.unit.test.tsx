// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * Free space at the destination, said before Start (workplan 0171 T9).
 *
 * One line per pool: room enough, too little (and Start held behind *Start
 * anyway*, D4 (a)), or not known (said, Start allowed, D3 (a)). No line for
 * calendars and contacts alone, which are not asked, nor for a destination
 * that says it has no limit. A question that failed as a whole is said.
 *
 * And what a line says of the need goes by what the count knows (T14): a size
 * of everything, of a part, or none, which was *0 B to copy* of a full mailbox.
 */
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { DiscoveryRecord } from '@openmig/shared';
import { DestinationSpaceLines, spaceHolds, spaceLinesShown } from './DestinationSpace.tsx';
import { LocaleProvider } from '../i18n/index.tsx';
import type { DestinationSpacePool } from '../services/operating-service.ts';

// A plain function, steered by the test, rather than a `vi.fn()`: a spy's
// rejected result is reported by the runner against every test after it.
const fake = vi.hoisted(() => ({
  calls: 0,
  answer: (): Promise<unknown> => Promise.resolve([]),
}));
vi.mock('../services/operating-service.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/operating-service.ts')>()),
  fetchDestinationSpace: () => {
    fake.calls += 1;
    return fake.answer();
  },
}));
const answer = (pools: DestinationSpacePool[]) => {
  fake.answer = () => Promise.resolve(pools);
};

const MB = 1024 * 1024;
const GB = 1024 * MB;

const pool = (over: Partial<DestinationSpacePool>): DestinationSpacePool => ({
  pool: 'p',
  destination: 'cloud.example.org',
  dataTypes: ['file'],
  needBytes: 2 * GB,
  capacity: { known: true, freeBytes: 5 * GB, pool: 'p' },
  ...over,
});

function renderLines(enabled = true, counted?: ReadonlyArray<DiscoveryRecord>) {
  const onHolds = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <LocaleProvider>
      <QueryClientProvider client={client}>
        <DestinationSpaceLines mappingId="m1" enabled={enabled} counted={counted} onHolds={onHolds} />
      </QueryClientProvider>
    </LocaleProvider>,
  );
  return onHolds;
}

beforeEach(() => {
  fake.calls = 0;
  fake.answer = () => Promise.resolve([]);
});

describe('the lines', () => {
  it('says what fits, and holds nothing', async () => {
    answer([pool({})]);
    const onHolds = renderLines();
    expect(await screen.findByText('2.0 GB to copy; 5.0 GB free at cloud.example.org.')).toBeTruthy();
    expect(onHolds).toHaveBeenLastCalledWith('m1', false);
  });

  it('says what is short, why, and holds Start (D4 (a))', async () => {
    answer([pool({ needBytes: 6 * GB })]);
    const onHolds = renderLines();
    expect(await screen.findByText('6.0 GB to copy, but only 5.0 GB free at cloud.example.org.')).toBeTruthy();
    expect(screen.getByText(/Make room or raise the quota first, then start\./)).toBeTruthy();
    await waitFor(() => expect(onHolds).toHaveBeenLastCalledWith('m1', true));
  });

  it('says what is not known, what to check, and lets Start through (D3 (a))', async () => {
    answer([
      pool({ pool: 'u', destination: 'mail.example.org', dataTypes: ['email'], needBytes: 300 * MB, capacity: { known: false, why: 'not_offered' } }),
    ]);
    const onHolds = renderLines();
    expect(await screen.findByText('mail.example.org does not tell us its free space.')).toBeTruthy();
    expect(screen.getByText('Check it at mail.example.org before you start: there is 300.0 MB to copy.')).toBeTruthy();
    expect(onHolds).toHaveBeenLastCalledWith('m1', false);
  });

  it('says a question that failed as a whole, in the server’s words', async () => {
    fake.answer = () => Promise.reject(new Error('Network Error'));
    renderLines();
    expect(await screen.findByText(/The free space in the new account could not be read:/)).toBeTruthy();
  });

  it('asks nothing until the count is in', () => {
    renderLines(false);
    expect(fake.calls).toBe(0);
  });
});

/**
 * THERE IS 0 B TO COPY (the owner's screen of 2027-01-02). Of a Microsoft
 * account with a full mailbox, because Microsoft's listing gives no size. The
 * need is the sum of the sizes there are, so a line says what it is without.
 */
describe('what a line says of the need, by what the count knows', () => {
  afterEach(() => window.localStorage.removeItem('ownpace.locale'));

  const row = (domain: DiscoveryRecord['domain'], over: Partial<DiscoveryRecord> = {}): DiscoveryRecord => ({
    domain,
    collections: 1,
    items: 120,
    discoveredAt: '2027-01-02T00:00:00Z',
    ...over,
  });
  const mail = row('email');
  const files = row('file', { bytes: 2 * GB });
  const both: DestinationSpacePool['dataTypes'] = ['email', 'file'];
  const untold: DestinationSpacePool['capacity'] = { known: false, why: 'not_offered' };

  /** Every sentence under the counts, in the reader's language. */
  async function said(locale: 'en' | 'nl', line: Partial<DestinationSpacePool>, counted?: ReadonlyArray<DiscoveryRecord>) {
    window.localStorage.setItem('ownpace.locale', locale);
    answer([pool({ destination: 'Cirrux', ...line })]);
    const onHolds = renderLines(true, counted);
    const list = await screen.findByRole('list');
    return { sentences: [...list.querySelectorAll('p')].map((p) => p.textContent), onHolds };
  }

  it.each([
    ['en', ['2.0 GB to copy; 5.0 GB free at Cirrux.'], ['Cirrux does not tell us its free space.', 'Check it at Cirrux before you start: there is 2.0 GB to copy.']],
    ['nl', ['2,0 GB te kopiëren; 5,0 GB vrij bij Cirrux.'], ['Cirrux vertelt ons niet hoeveel ruimte vrij is.', 'Kijk het na bij Cirrux voordat u start: er is 2,0 GB te kopiëren.']],
  ] as const)('a size of everything: that much to copy (%s)', async (locale, fits, unknown) => {
    const counted = [row('email', { bytes: 1 * GB }), row('file', { bytes: 1 * GB })];
    expect((await said(locale, { dataTypes: both }, counted)).sentences).toEqual(fits);
    cleanup();
    expect((await said(locale, { dataTypes: both, capacity: untold }, counted)).sentences).toEqual(unknown);
  });

  it.each([
    [
      'en',
      ['At least 2.0 GB to copy. 5.0 GB free at Cirrux.', 'Your old account gives no size for this: Email.'],
      [
        'Cirrux does not tell us its free space.',
        'Check it at Cirrux before you start. There is at least 2.0 GB to copy.',
        'Your old account gives no size for this: Email.',
      ],
    ],
    [
      'nl',
      ['Minstens 2,0 GB te kopiëren. 5,0 GB vrij bij Cirrux.', 'Uw oude account geeft hiervan geen grootte: E-mail.'],
      [
        'Cirrux vertelt ons niet hoeveel ruimte vrij is.',
        'Kijk het na bij Cirrux voordat u start. Er is minstens 2,0 GB te kopiëren.',
        'Uw oude account geeft hiervan geen grootte: E-mail.',
      ],
    ],
  ] as const)('a size of a part: at least that much, and what has none (%s)', async (locale, fits, unknown) => {
    expect((await said(locale, { dataTypes: both }, [mail, files])).sentences).toEqual(fits);
    cleanup();
    const { sentences, onHolds } = await said(locale, { dataTypes: both, capacity: untold }, [mail, files]);
    expect(sentences).toEqual(unknown);
    expect(onHolds).toHaveBeenLastCalledWith('m1', false);
  });

  it.each([
    [
      'en',
      ['5.0 GB free at Cirrux.', 'Your old account gives no size for this: Email and Files.'],
      ['Cirrux does not tell us its free space.', 'Check it at Cirrux before you start.', 'Your old account gives no size for this: Email and Files.'],
    ],
    [
      'nl',
      ['5,0 GB vrij bij Cirrux.', 'Uw oude account geeft hiervan geen grootte: E-mail en Bestanden.'],
      [
        'Cirrux vertelt ons niet hoeveel ruimte vrij is.',
        'Kijk het na bij Cirrux voordat u start.',
        'Uw oude account geeft hiervan geen grootte: E-mail en Bestanden.',
      ],
    ],
  ] as const)('no size at all: what is free, or where to look, and never 0 B to copy (%s)', async (locale, fits, unknown) => {
    const counted = [mail, row('file')];
    expect((await said(locale, { dataTypes: both, needBytes: 0 }, counted)).sentences).toEqual(fits);
    cleanup();
    expect((await said(locale, { dataTypes: both, needBytes: 0, capacity: untold }, counted)).sentences).toEqual(unknown);
  });

  it.each([
    ['whose count failed', { items: 0, lastError: 'connector auth failed: 401' }],
    ['whose count failed, with the words kept from this page', { items: 0, lastErrorWithheld: true }],
  ] as const)('names a data type %s, for its size is not in the sum either', async (_which, over) => {
    const { sentences } = await said('en', { dataTypes: both }, [row('email', over), files]);
    expect(sentences).toEqual(['At least 2.0 GB to copy. 5.0 GB free at Cirrux.', 'Your old account gives no size for this: Email.']);
  });

  it.each([
    ['an empty mailbox', [row('email', { items: 0 })]],
    ['one that is not counted yet', []],
    ['a screen that hands over no count', undefined],
    // Small beside mail and files, and nobody asks a destination about them (§6.2).
    ['a calendar, which has no size by design', [row('email', { items: 0 }), row('calendar')]],
  ])('says of %s that nothing lacks a size', async (_which, counted) => {
    const line = { dataTypes: ['email', 'calendar'], needBytes: 0 } satisfies Partial<DestinationSpacePool>;
    expect((await said('en', line, counted)).sentences).toEqual(['5.0 GB free at Cirrux.']);
  });

  it('says too little room as it did, whatever has no size, and Start is held as it was', async () => {
    const { sentences, onHolds } = await said('en', { dataTypes: both, needBytes: 6 * GB }, [mail, files]);
    expect(sentences).toEqual([
      '6.0 GB to copy, but only 5.0 GB free at Cirrux.',
      'What does not fit is refused by the new provider, item by item, and listed for you. Make room or raise the quota first, then start.',
    ]);
    await waitFor(() => expect(onHolds).toHaveBeenLastCalledWith('m1', true));
  });
});

describe('which lines are drawn, and what holds Start', () => {
  const calendars = pool({ pool: 'c', dataTypes: ['calendar', 'contact'], capacity: { known: false, why: 'not_offered' } });
  const unlimited = pool({ pool: 'n', capacity: { known: false, why: 'unlimited' } });
  const short = pool({ pool: 's', needBytes: 9 * GB });

  it('leaves out calendars and contacts alone, and a destination without a limit', () => {
    expect(spaceLinesShown([calendars, unlimited, short]).map((p) => p.pool)).toEqual(['s']);
  });

  it('holds only for a known pool that is short', () => {
    expect(spaceHolds([calendars, unlimited])).toBe(false);
    expect(spaceHolds([calendars, short])).toBe(true);
    expect(spaceHolds(undefined)).toBe(false);
  });
});
