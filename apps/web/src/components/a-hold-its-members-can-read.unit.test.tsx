// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A HOLD ON ONE ORGANISATION, AS ITS MEMBERS MEET IT (workplan 0143 T2d).
 *
 * An operator can stop one organisation's migrations while everybody else's go
 * on. From where its members sit, that is a migration that stands still for no
 * reason, unless something says why. In the app's own frame, with only the HTTP
 * client stood in for:
 *
 *  1. **every page says it**: that copying is paused, for whom, since when, and
 *     the operator's own words, exactly as they typed them; and without any,
 *     ours, in the reader's language;
 *  2. **it is not the platform's hold.** Both can be open, each is said with
 *     its own words, and this one never promises what is only true of an
 *     update: that a running pass finishes, or that nothing is wrong;
 *  3. **a read that failed says nothing**, and neither does an answer that says
 *     *held* without since when: "we could not ask" is not "we are holding";
 *  4. **the screen that counts by itself waits for the right one**: it counts
 *     again when neither hold is on, and not when the first of two is lifted;
 *  5. **the appliance never asks**: it has no such route.
 */

import { act, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AxiosError, AxiosHeaders } from 'axios';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { apiGet, apiPost, auth, edition } = vi.hoisted(() => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  auth: {
    isAuthenticated: true,
    user: { id: 'user-eva', email: 'eva@example.test', name: 'Eva', role: 'viewer' },
    tenantId: 'acme',
    operator: false,
    tenantCount: 1,
    logout: () => {},
  },
  edition: { selfhost: false },
}));
vi.mock('../services/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/api.ts')>()),
  default: { get: apiGet, post: apiPost },
}));
vi.mock('../services/edition', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/edition.ts')>()),
  isSelfHost: () => edition.selfhost,
}));
vi.mock('../stores/auth-store', () => ({
  useAuthStore: (selector?: (s: typeof auth) => unknown) => (selector ? selector(auth) : auth),
}));

import Layout from './Layout.tsx';
import { ConfirmMigration } from './ConfirmMigration.tsx';
import { SCOPE_MANIFEST } from '@openmig/shared';
import { STRINGS } from '../i18n/strings.ts';
import { LocaleProvider } from '../i18n/index.tsx';
import { formatDateTime } from '../i18n/datetime.ts';
import { organisationHoldKey } from '../services/organisation-hold.ts';

const EN = STRINGS.en;
const NL = STRINGS.nl;
const SINCE = '2026-12-24T03:28:00.123Z';
const SENTENCE = 'Your calendar was read wrongly.\nWe are repairing it; nothing you have is lost.';

interface Hold {
  readonly held: boolean;
  readonly since?: string;
  readonly message?: string;
}
/** The API's two facts: the organisation's own hold, and the platform's. A function throws its refusal. */
let own: Hold | (() => never);
let platform: Hold;
/** What the read of their own hold waits for, in a case where it is slow. */
let ownReadWaits: Promise<void>;
/** Whether the door that starts a count refuses, and how often it was pressed. */
let countRefused: string | null;

const MIGRATION = {
  id: 'm1',
  tenantId: 'acme',
  name: 'Eva',
  sourceType: 'google',
  targetType: 'nextcloud',
  sourceConfig: {},
  targetConfig: {},
  syncConfig: { domains: ['email'] },
  status: 'paused',
  mode: 'mirror',
  domainStatus: [],
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
};
const LIMITS = { largestFileBytes: 10 * 1024 ** 3, unfinishedMigrations: 12, copiedAtOnce: 2 };

const refusal = (status: number, data: unknown) => {
  const config = { headers: new AxiosHeaders() };
  return new AxiosError('refused', 'ERR_BAD_REQUEST', config, {}, { status, statusText: '', headers: {}, config, data });
};
const answer = (fact: Hold | (() => never)) => ({ data: typeof fact === 'function' ? fact() : fact });

beforeEach(() => {
  vi.clearAllMocks();
  edition.selfhost = false;
  own = { held: false };
  platform = { held: false };
  ownReadWaits = Promise.resolve();
  countRefused = null;
  apiGet.mockImplementation(async (path: string) => {
    if (path === '/tenants/acme/hold') return ownReadWaits.then(() => answer(own));
    if (path === '/platform-pause') return answer(platform);
    if (path === '/tenants/acme/closure') return { data: { closed: false } };
    // What the screen that counts reads beside its count.
    if (path === '/migrations/m1') return { data: MIGRATION };
    if (path === '/migrations/m1/discovery') return { data: { mappingId: 'm1', discovered: false, domains: [] } };
    if (path === '/scope-manifest') return { data: SCOPE_MANIFEST };
    if (path === '/limits') return { data: LIMITS };
    throw new Error(`no part of this case: ${path}`);
  });
  apiPost.mockImplementation(async (path: string) => {
    if (path !== '/migrations/m1/discover') throw new Error(`no part of this case: ${path}`);
    if (countRefused) throw refusal(409, { error: countRefused, message: 'Not now.', since: SINCE });
    return { data: {} };
  });
});
afterEach(() => {
  window.localStorage.clear();
});

const aClient = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

/** Any page, in the app's frame, as a reader of `locale` has it. */
function open(locale: 'en' | 'nl' = 'en', client = aClient()) {
  window.localStorage.setItem('ownpace.locale', locale);
  return render(
    <QueryClientProvider client={client}>
      <LocaleProvider>
        <MemoryRouter initialEntries={['/anything']}>
          <Routes>
            <Route path="/" element={<Layout />}>
              <Route path="*" element={<p>another page</p>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </LocaleProvider>
    </QueryClientProvider>,
  );
}

/** How often the page asked whether this organisation is held. */
const asked = () => apiGet.mock.calls.filter(([path]) => path === '/tenants/acme/hold').length;

/** The note under this heading, or null. */
const note = (heading: string) => (screen.queryByText(heading)?.closest('[role="note"]') ?? null) as HTMLElement | null;

describe('every page says it', () => {
  it('that it is their organisation’s, since when, and the operator’s words as they typed them', async () => {
    own = { held: true, since: SINCE, message: SENTENCE };
    open();
    await screen.findByText(EN['pause.organisation.heading']);
    const said = note(EN['pause.organisation.heading'])!;
    // Word for word, the line break too.
    expect([...said.querySelectorAll('p')].map((p) => p.textContent)).toContain(SENTENCE);
    expect(said).toHaveTextContent(formatDateTime(SINCE, 'en'));
    // And not ours beside it: two sentences that say nearly the same are how a notice stops being read.
    expect(said).not.toHaveTextContent(EN['pause.organisation.default']);
    expect(note(EN['pause.hold.heading'])).toBeNull();
  });

  it.each([
    ['en', EN],
    ['nl', NL],
  ] as const)('ours in %s, when the operator typed none', async (locale, words) => {
    own = { held: true, since: SINCE };
    open(locale);
    await screen.findByText(words['pause.organisation.heading']);
    const said = note(words['pause.organisation.heading'])!;
    expect(said).toHaveTextContent(words['pause.organisation.default']);
    expect(said).toHaveTextContent(`${words['pause.hold.since']} ${formatDateTime(SINCE, locale)}`);
    expect(within(said).getByText(words['pause.organisation.why'])).toBeInTheDocument();
  });

  it('nothing while nobody holds it', async () => {
    open();
    await waitFor(() => expect(apiGet).toHaveBeenCalledWith('/tenants/acme/hold'));
    await screen.findByText('another page');
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('and goes within a minute of the lift, on a page nobody touches', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      own = { held: true, since: SINCE };
      open();
      await screen.findByText(EN['pause.organisation.heading']);
      own = { held: false };
      await act(() => vi.advanceTimersByTimeAsync(60_000));
      await waitFor(() => expect(note(EN['pause.organisation.heading'])).toBeNull());
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('it is not the platform’s hold', () => {
  it('says both while both are on, each with its own words', async () => {
    own = { held: true, since: SINCE, message: 'Ours to repair.' };
    platform = { held: true, since: '2026-12-24T05:00:00.000Z', message: 'An update until 15:00.' };
    open();
    await screen.findByText(EN['pause.organisation.heading']);
    await screen.findByText(EN['pause.hold.heading']);
    expect(note(EN['pause.organisation.heading'])).toHaveTextContent('Ours to repair.');
    expect(note(EN['pause.organisation.heading'])).not.toHaveTextContent('An update until 15:00.');
    expect(note(EN['pause.hold.heading'])).toHaveTextContent('An update until 15:00.');
  });

  it.each([
    ['en', EN, /update|finish normally|nothing is wrong/i, /for your organisation only/i, /goes on from there by itself/i],
    ['nl', NL, /update|normaal afgerond|niets mis/i, /alleen voor uw organisatie/i, /gaat vanaf daar vanzelf verder/i],
  ] as const)('promises in %s only what is true of this one', (_locale, words, onlyOfAnUpdate, whose, after) => {
    for (const key of ['pause.organisation.heading', 'pause.organisation.default', 'pause.organisation.why'] as const) {
      expect(words[key], key).not.toMatch(onlyOfAnUpdate);
    }
    expect(words['pause.organisation.why']).toMatch(whose);
    expect(words['pause.organisation.why']).toMatch(after);
  });
});

describe('what it does not claim', () => {
  it.each([
    ['a read that failed', () => { throw refusal(500, { error: 'hold_read_failed', message: 'Something went wrong.' }); }],
    ['an answer that says held, and not since when', { held: true }],
  ] as const)('%s says nothing', async (_what, fact) => {
    own = fact as typeof own;
    open();
    await waitFor(() => expect(apiGet).toHaveBeenCalledWith('/tenants/acme/hold'));
    await screen.findByText('another page');
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('a read that failed is asked again with the next minute, and not before', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      own = () => { throw refusal(500, { error: 'hold_read_failed', message: 'Something went wrong.' }); };
      // A client as the library makes one, which would try three times more.
      open('en', new QueryClient());
      await waitFor(() => expect(asked()).toBe(1));
      await act(() => vi.advanceTimersByTimeAsync(45_000));
      expect(asked()).toBe(1);
      await act(() => vi.advanceTimersByTimeAsync(20_000));
      expect(asked()).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('the appliance never asks', async () => {
    edition.selfhost = true;
    own = { held: true, since: SINCE };
    open();
    await screen.findByText('another page');
    expect(screen.queryByRole('note')).toBeNull();
    expect(apiGet.mock.calls.map(([path]) => path)).not.toContain('/tenants/acme/hold');
  });
});

describe('the screen that counts by itself waits for the right hold', () => {
  const counts = () => apiPost.mock.calls.filter(([path]) => path === '/migrations/m1/discover').length;
  const openTheCount = () => {
    const client = aClient();
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <ConfirmMigration mappingId="m1" onStarted={vi.fn()} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    return client;
  };
  const says = async () => waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(EN['confirm.countAgain']));

  it('counts again once this organisation’s own is lifted, and says beforehand that it will', async () => {
    own = { held: true, since: SINCE };
    countRefused = 'organisation_held';
    const client = openTheCount();
    await says();
    expect(counts()).toBe(1);

    countRefused = null;
    act(() => void client.setQueryData(organisationHoldKey('acme'), { held: false }));
    await waitFor(() => expect(counts()).toBe(2));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });

  it('not while the platform’s is still on: the next press would be refused again', async () => {
    own = { held: true, since: SINCE };
    platform = { held: true, since: SINCE };
    countRefused = 'organisation_held';
    const client = openTheCount();
    await says();

    act(() => void client.setQueryData(organisationHoldKey('acme'), { held: false }));
    await says();
    expect(counts()).toBe(1);

    countRefused = null;
    act(() => void client.setQueryData(['platform-pause'], { held: false }));
    await waitFor(() => expect(counts()).toBe(2));
  });

  it('nor while nobody has said yet whether this one is on', async () => {
    let answered = () => {};
    ownReadWaits = new Promise<void>((done) => { answered = done; });
    platform = { held: true, since: SINCE };
    countRefused = 'platform_held';
    const client = openTheCount();
    await says();

    countRefused = null;
    act(() => void client.setQueryData(['platform-pause'], { held: false }));
    // Long enough for the page to have heard that one, which comes on a timer.
    await act(() => new Promise((heard) => setTimeout(heard, 50)));
    expect(counts()).toBe(1);

    answered();
    await waitFor(() => expect(counts()).toBe(2));
  });

  it('and does not promise it for a refusal with no hold behind it', async () => {
    countRefused = 'a_refusal_of_another_kind';
    openTheCount();
    const alert = await screen.findByRole('alert');
    await waitFor(() => expect(apiGet).toHaveBeenCalledWith('/tenants/acme/hold'));
    await waitFor(() => expect(apiGet).toHaveBeenCalledWith('/platform-pause'));
    await act(async () => {});
    expect(alert).not.toHaveTextContent(EN['confirm.countAgain']);
    expect(counts()).toBe(1);
  });
});
