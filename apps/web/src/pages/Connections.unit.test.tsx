// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The connections screen (workplan 0062).
 *
 * The value of this page is the Test button and what it shows: a provider
 * refusal is the ANSWER somebody came for, so it must render as readable text
 * rather than vanish, and it must be the provider's own sentence rather than
 * a rephrasing of it (hard rule 9). The usage count is the other half — it
 * says whether a broken connection matters.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PROVIDER_ACCOUNT_DOMAINS } from '@openmig/shared';
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useParams } from 'react-router';
import { AxiosError, AxiosHeaders } from 'axios';
import { credentialFieldsFor, isServerSetting, wizardTypeForConnectionKind } from '@openmig/shared';
import type { ConnectionSummary } from '../services/mapping-service.ts';
import { STRINGS } from '../i18n/strings.ts';
import { LocaleProvider } from '../i18n/index.tsx';

/** An axios-shaped 400, the way the real apiClient delivers a refusal. */
const axiosStatus = (status: number, statusText: string, data: unknown): AxiosError => {
  const err = new AxiosError(`Request failed with status code ${status}`);
  err.response = {
    status,
    statusText,
    headers: {},
    config: { headers: new AxiosHeaders() },
    data,
  };
  return err;
};
const axios409 = (data: unknown): AxiosError => axiosStatus(409, 'Conflict', data);
const axios400 = (data: unknown): AxiosError => {
  const err = new AxiosError('Request failed with status code 400');
  err.response = {
    status: 400,
    statusText: 'Bad Request',
    headers: {},
    config: { headers: new AxiosHeaders() },
    data,
  };
  return err;
};

const {
  list,
  test: testConnection,
  rotate,
  remove,
  add,
  providerClients,
  providerAccounts,
  googleAuthorize,
  dropboxAuthorize,
  microsoftAuthorize,
} = vi.hoisted(() => ({
  list: vi.fn(),
  test: vi.fn(),
  rotate: vi.fn(),
  remove: vi.fn(),
  add: vi.fn(),
  // Which OAuth applications the deployment carries (ADR-0041), one fact
  // per provider, as the add-form reads them. Neither by default: the pair
  // stays in plain view, as on an appliance.
  providerClients: vi.fn(),
  // The faces each provider account serves on this deployment, as the
  // add-form reads them; unanswered by default, so the shared table answers.
  providerAccounts: vi.fn(),
  googleAuthorize: vi.fn(),
  dropboxAuthorize: vi.fn(),
  microsoftAuthorize: vi.fn(),
}));

// The edition, through the sanctioned seam: managed unless a case says not.
const { editionFlag } = vi.hoisted(() => ({ editionFlag: { selfhost: false } }));
vi.mock('../services/edition.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/edition.ts')>();
  return { ...actual, isSelfHost: () => editionFlag.selfhost };
});
afterEach(() => {
  editionFlag.selfhost = false;
});

vi.mock('../services/mapping-service', () => ({
  connectionsApi: { list, test: testConnection, rotate, remove, add },
  providerClientsApi: { get: providerClients },
  providerAccountsApi: { get: providerAccounts },
  mappingApi: { googleAuthorize, dropboxAuthorize, microsoftAuthorize },
}));

import Connections from './Connections.tsx';

/**
 * A new account starts with every face this deployment serves ticked (the
 * owner, 2026-12-22: "Yes. By default a user want to be able to migrate all.
 * So tick all by default."). Untick them all, so a case can tick exactly the
 * ones it asks for; it answers how many were ticked before.
 */
async function untickEvery(): Promise<number> {
  const legend = await screen.findByText('What this account will serve');
  const set = legend.closest('fieldset') as HTMLElement;
  const boxes = (): HTMLInputElement[] => within(set).getAllByRole('checkbox') as HTMLInputElement[];
  await waitFor(() => expect(boxes().length).toBeGreaterThan(0));
  const ticked = boxes().filter((b) => b.checked).length;
  for (const box of boxes()) if (box.checked) fireEvent.click(box);
  await waitFor(() => expect(boxes().some((b) => b.checked)).toBe(false));
  return ticked;
}

const conn = (over: Partial<ConnectionSummary> = {}): ConnectionSummary => ({
  id: 'c1',
  role: 'source',
  kind: 'box',
  displayName: 'Acme migration (source)',
  status: 'connected',
  createdAt: '2026-08-01T10:00:00Z',
  usedByMigrations: 3,
  ...over,
});

/**
 * The word on a row's credential button (workplan 0140 T2 (b)): *Reconnect* on
 * a row whose kind has a consent button, *Replace credentials* on every other.
 * Read from the same descriptor the page reads, so the tests below that open
 * the panel open it the way a person would, by the word on the row.
 */
const panelLabel = (kind: string, role: 'source' | 'target'): string =>
  role === 'source' &&
  credentialFieldsFor(role, wizardTypeForConnectionKind(kind)).find((f) => f.key === 'refreshToken')
    ?.consent !== undefined
    ? STRINGS.en['connections.reconnect']
    : STRINGS.en['connections.rotate'];

/**
 * Why a Connect button is greyed out: the status line straight under it
 * (workplan 0145 T7 (a)), where a finger can read it. It used to be the
 * button's `title`.
 */
const reasonUnder = (button: HTMLElement): HTMLElement => {
  const line = button.nextElementSibling;
  expect(line?.getAttribute('role'), 'no reason under the greyed-out button').toBe('status');
  return line as HTMLElement;
};

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Connections />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/**
 * The page inside a router that also has the checklist's route, which says
 * where it landed and what the link said it came from: the checklist's back
 * link reads that `from` to return to Connections (workplan 0074).
 */
function Landed() {
  const { side, provider } = useParams();
  return <p>{`landed on ${side}/${provider}`}</p>;
}

function renderAt(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/connections" element={<Connections />} />
          <Route path="/setup/:side/:provider" element={<Landed />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** Every checklist link on the page, in order. */
const setupHrefs = (): string[] =>
  screen
    .getAllByRole('link')
    .map((link) => link.getAttribute('href') ?? '')
    .filter((href) => href.startsWith('/setup/'));

beforeEach(() => {
  list.mockReset();
  testConnection.mockReset();
  rotate.mockReset();
  providerClients.mockReset().mockResolvedValue({ google: 'connection', dropbox: 'connection', microsoft: 'connection' });
  googleAuthorize.mockReset();
  dropboxAuthorize.mockReset();
  microsoftAuthorize.mockReset();
  add.mockReset();
  remove.mockReset();
});

describe('the connections screen', () => {
  it('says how many migrations depend on a connection — whether it matters', async () => {
    // Migrations, not mailboxes (owner remark 2026-09-02): a Dropbox
    // connection carries files and a Google account four faces. And none
    // yet is a sentence, never "0 … use this". One is one: the row said
    // "1 migration(s) use this" until 2026-10-05.
    list.mockResolvedValue([
      conn(),
      conn({ id: 'c2', displayName: 'Spare', usedByMigrations: 0 }),
      conn({ id: 'c3', displayName: 'Single', usedByMigrations: 1 }),
    ]);
    renderPage();

    expect(await screen.findByText('Acme migration (source)')).toBeTruthy();
    expect(screen.getByText('Used by 3 migrations')).toBeTruthy();
    expect(screen.getByText('Used by 1 migration')).toBeTruthy();
    expect(screen.getByText('Not used by any migration yet')).toBeTruthy();
    expect(screen.queryByText(/\(s\)/)).toBeNull();
    expect(screen.queryByText(/mailbox/)).toBeNull();
  });

  it('says whom an account saved for a person waits for, with no Test until they have connected it (0174 §8.2)', async () => {
    list.mockResolvedValue([
      conn({
        id: 'c-anna',
        kind: 'apple',
        displayName: 'Anna · iCloud',
        status: 'error',
        waitingFor: { personId: 'p-anna', name: 'Anna' },
      }),
      conn({ id: 'c-mine', displayName: 'Mine' }),
    ]);
    renderPage();
    const anna = (await screen.findByText('Anna · iCloud')).closest('li') as HTMLElement;
    expect(within(anna).getByText('Waiting for Anna: they type its password themselves, with their grant link.')).toBeTruthy();
    expect(within(anna).queryByRole('button', { name: 'Test' })).toBeNull();
    const mine = screen.getByText('Mine').closest('li') as HTMLElement;
    expect(within(mine).getByRole('button', { name: 'Test' })).toBeTruthy();
    expect(within(mine).queryByText(/Waiting for/)).toBeNull();
  });

  it('a sign-in account saved for a person: waiting, or connected by them, never an error (0174 §8.2, 2026-11-25)', async () => {
    list.mockResolvedValue([
      conn({
        id: 'c-waits',
        kind: 'google',
        displayName: 'Family · Google',
        status: 'error',
        usedByMigrations: 2,
        waitingFor: { personId: 'p-family', name: 'A family member' },
        signInOnMigrations: true,
        qualification: null,
      }),
      conn({
        id: 'c-theirs',
        kind: 'dropbox',
        displayName: 'Family · Dropbox',
        status: 'error',
        connectedBy: { personId: 'p-family', name: 'A family member' },
        signInOnMigrations: true,
        qualification: null,
      }),
    ]);
    renderPage();
    const waits = (await screen.findByText('Family · Google')).closest('li') as HTMLElement;
    expect(within(waits).getByText('Waiting for A family member: they sign in themselves, with their grant link.')).toBeTruthy();
    expect(within(waits).queryByRole('button', { name: 'Test' })).toBeNull();
    expect(waits.querySelector('.text-red-600')).toBeNull();
    expect(within(waits).queryByText(/Unmeasured|Not measured|clientId|refreshToken/)).toBeNull();
    const theirs = screen.getByText('Family · Dropbox').closest('li') as HTMLElement;
    expect(within(theirs).getByText('A family member connected this account themselves. If the connection stops, they connect it again through their own link.')).toBeTruthy();
    expect(theirs.querySelector('.text-red-600')).toBeNull();
    // Test is there: it measures through their sign-in, on the server.
    expect(within(theirs).getByRole('button', { name: 'Test' })).toBeTruthy();
  });

  it('says a provider’s temporary error in Dutch, from its parts, on the card and in the Test (2026-11-25)', async () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    const temporary = {
      answer: 'unknown' as const,
      reason: 'temporary',
      detail: 'Google had a temporary error (502). Test again in a minute.',
      plain: { kind: 'answered' as const, provider: 'Google', status: 502 },
    };
    const yes = { answer: 'yes' as const, detail: 'Read.' };
    try {
      list.mockResolvedValue([
        conn({
          kind: 'google',
          displayName: 'Mine · Google',
          qualification: { domains: { mail: yes, calendar: yes, contact: temporary, file: yes, task: yes } },
        }),
      ]);
      testConnection.mockResolvedValue({
        ok: false,
        reason: 'Google had a temporary error (502). Test again in a minute.',
        outcome: { code: 'providerTemporary', status: 502 },
        plain: { kind: 'answered', provider: 'Google', status: 502 },
      });
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      render(
        <QueryClientProvider client={client}>
          <LocaleProvider>
            <MemoryRouter>
              <Connections />
            </MemoryRouter>
          </LocaleProvider>
        </QueryClientProvider>,
      );
      const card = (await screen.findByText('Mine · Google')).closest('li') as HTMLElement;
      expect(within(card).getByText('Contacten: Google had een tijdelijke fout (502). Test over een minuut opnieuw.')).toBeTruthy();
      fireEvent.click(within(card).getByRole('button', { name: STRINGS.nl['connections.test'] }));
      expect(await within(card).findByText(/^Google had een tijdelijke fout \(502\)\. Test over een minuut opnieuw\.$/)).toBeTruthy();
      expect(card.textContent).not.toMatch(/<|temporary error/);
    } finally {
      window.localStorage.removeItem('ownpace.locale');
    }
  });

  it('says in Dutch that a provider could not be reached, on the card and in the Test (2026-11-25)', async () => {
    // The owner's second Test that evening: *"Files: … fetch failed"*.
    window.localStorage.setItem('ownpace.locale', 'nl');
    const unreachable = {
      answer: 'unknown' as const,
      reason: 'temporary',
      detail: 'Google could not be reached just now (the connection was cut off). Test again in a minute.',
      plain: { kind: 'unreachable' as const, provider: 'Google', cause: 'cut' as const },
    };
    const yes = { answer: 'yes' as const, detail: 'Read.' };
    try {
      list.mockResolvedValue([
        conn({
          kind: 'google',
          displayName: 'Mine · Google',
          qualification: { domains: { mail: yes, calendar: yes, contact: yes, file: unreachable, task: yes } },
        }),
      ]);
      testConnection.mockResolvedValue({
        ok: false,
        reason: 'Google could not be reached just now. Test again in a minute.',
        outcome: { code: 'providerTemporary' },
        plain: { kind: 'unreachable', provider: 'Google' },
      });
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      render(
        <QueryClientProvider client={client}>
          <LocaleProvider>
            <MemoryRouter>
              <Connections />
            </MemoryRouter>
          </LocaleProvider>
        </QueryClientProvider>,
      );
      const card = (await screen.findByText('Mine · Google')).closest('li') as HTMLElement;
      expect(
        within(card).getByText('Bestanden: Google was zojuist niet bereikbaar (de verbinding werd verbroken). Test over een minuut opnieuw.'),
      ).toBeTruthy();
      // The record's evidence lines, in the server's English, are no hover
      // a finger cannot open (0145 T7 (b)): the refused one is said above,
      // and Test says them fresh.
      expect(card.querySelector('[title*="Read."]')).toBeNull();
      fireEvent.click(within(card).getByRole('button', { name: STRINGS.nl['connections.test'] }));
      expect(await within(card).findByText(/^Google was zojuist niet bereikbaar\. Test over een minuut opnieuw\.$/)).toBeTruthy();
      expect(card.textContent).not.toMatch(/fetch failed|could not be reached/);
    } finally {
      window.localStorage.removeItem('ownpace.locale');
    }
  });

  it('offers no new password on a row a person types it for, or typed it on themselves (0174 §4.3, §8.2, D6)', async () => {
    list.mockResolvedValue([
      conn({ id: 'c-waits', kind: 'soverin', role: 'target', displayName: 'Anna · Soverin', status: 'error', waitingFor: { personId: 'p-anna', name: 'Anna' } }),
      conn({ id: 'c-hers', kind: 'cirrux', role: 'target', displayName: 'Anna · Cirrux', connectedBy: { personId: 'p-anna', name: 'Anna' } }),
      conn({ id: 'c-mine', displayName: 'Mine' }),
    ]);
    renderPage();
    const waits = (await screen.findByText('Anna · Soverin')).closest('li') as HTMLElement;
    expect(within(waits).queryByRole('button', { name: 'Replace credentials' })).toBeNull();
    const hers = screen.getByText('Anna · Cirrux').closest('li') as HTMLElement;
    expect(within(hers).queryByRole('button', { name: 'Replace credentials' })).toBeNull();
    // The rotation door's own sentence (`connectedByThemselves`), so the page and the door say one thing.
    expect(within(hers).getByText('Anna connected this account themselves. If the connection stops, they connect it again through their own link.')).toBeTruthy();
    const mine = screen.getByText('Mine').closest('li') as HTMLElement;
    expect(within(mine).getByRole('button', { name: 'Replace credentials' })).toBeTruthy();
  });

  it('draws each group as a white card on the paper, and its title over it (2026-10-05)', async () => {
    // The owner, on the paper the app took that day: the rows sat on the page
    // with nothing to lift them, unlike Migrations, Needs you and Team.
    list.mockResolvedValue([conn(), conn({ id: 't1', role: 'target', kind: 'soverin', displayName: 'Acme target' })]);
    renderPage();

    const source = (await screen.findByText('Acme migration (source)')).closest('section');
    const target = screen.getByText('Acme target').closest('section');
    expect(source?.className).toContain('bg-white');
    expect(target?.className).toContain('bg-white');
    expect(source).not.toBe(target);
    expect(source?.querySelector('h2')?.textContent).toBe('Sources');
    expect(target?.querySelector('h2')?.textContent).toBe('Destinations');
  });

  it('says when the door answered before the measuring finished (2026-09-02)', async () => {
    list.mockResolvedValue([conn()]);
    testConnection.mockResolvedValue({ ok: true, detail: 'reachable', qualificationPending: true });
    renderPage();

    fireEvent.click(await screen.findByText('Test'));

    expect(await screen.findByText(/Still measuring what this account can carry/)).toBeTruthy();
  });

  it("shows a refusal VERBATIM — that sentence is what somebody came to find out", async () => {
    list.mockResolvedValue([conn()]);
    testConnection.mockResolvedValue({
      ok: false,
      reason:
        'Box refused the token request (400): unauthorized_client — a Box admin must authorise ' +
        'the app in the Admin Console.',
    });
    renderPage();

    fireEvent.click(await screen.findByText('Test'));

    expect(await screen.findByText(/a Box admin must authorise the app/)).toBeTruthy();
  });

  it('a success is shown too, so "I tested it" has evidence', async () => {
    list.mockResolvedValue([conn()]);
    testConnection.mockResolvedValue({ ok: true, detail: 'Listed 12 folders.' });
    renderPage();

    fireEvent.click(await screen.findByText('Test'));

    expect(await screen.findByText('Listed 12 folders.')).toBeTruthy();
  });

  it('a thrown error still reaches the person rather than disappearing', async () => {
    list.mockResolvedValue([conn()]);
    testConnection.mockRejectedValue(new Error('Network is unreachable'));
    renderPage();

    fireEvent.click(await screen.findByText('Test'));

    expect(await screen.findByText(/Network is unreachable/)).toBeTruthy();
  });

  it('offers the provider setup steps beside each connection', async () => {
    list.mockResolvedValue([conn()]);
    renderPage();

    const link = (await screen.findByText('Setup steps')) as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/setup/source/box');
  });

  /**
   * A stored `o365` row came from one of two cards, and nothing on the row
   * says which (workplan 0148 T5 (a)): *Via IMAP* and *Via the Graph API*
   * store the same config. Their checklists differ, Office 365 Exchange
   * Online's `IMAP.AccessAsApp` against Microsoft Graph's `Mail.Read`, so a
   * single link to Graph's sent a Via IMAP connection to a permission that
   * does nothing for its token. The row offers both, each by its card's name,
   * and each still says it came from here so the checklist's back link returns.
   */
  it("an o365 row offers each Microsoft card's checklist, by the card's name (0148 T5 (a))", async () => {
    list.mockResolvedValue([conn({ kind: 'o365', role: 'source' })]);
    renderAt('/connections');

    const imap = await screen.findByRole('link', { name: STRINGS.en['account.m365.viaImap'] });
    const graph = screen.getByRole('link', { name: STRINGS.en['account.m365.viaGraph'] });
    expect(imap.getAttribute('href')).toBe('/setup/source/oauth2');
    expect(graph.getAttribute('href')).toBe('/setup/source/graph');
    expect(setupHrefs()).toEqual(['/setup/source/oauth2', '/setup/source/graph']);

    fireEvent.click(imap);
    expect(await screen.findByText('landed on source/oauth2')).toBeTruthy();
  });

  it('the Via the Graph API link lands on its own checklist too', async () => {
    // Its way back is Accounts wherever it is opened from, since the wizard
    // it could also lead back to retired (0153 D5), so the link carries no
    // origin of its own.
    list.mockResolvedValue([conn({ kind: 'o365', role: 'source' })]);
    renderAt('/connections');

    fireEvent.click(await screen.findByRole('link', { name: STRINGS.en['account.m365.viaGraph'] }));
    expect(await screen.findByText('landed on source/graph')).toBeTruthy();
  });

  it('a row of any other kind keeps its one checklist link', async () => {
    list.mockResolvedValue([conn({ kind: 'box' }), conn({ id: 'c2', kind: 'webdav', role: 'target' })]);
    renderAt('/connections');

    expect(await screen.findAllByText('Setup steps')).toHaveLength(2);
    expect(setupHrefs()).toEqual(['/setup/source/box', '/setup/target/webdav']);
  });

  // *Instellen* read as an action, while the link opens the *Instelchecklist*;
  // the English says *Setup steps* (the owner, 2026-10-18).
  it('names the checklist link Instelstappen in Dutch, never Instellen', async () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    try {
      list.mockResolvedValue([conn({ kind: 'box' })]);
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      render(
        <QueryClientProvider client={client}>
          <LocaleProvider>
            <MemoryRouter initialEntries={['/connections']}>
              <Routes>
                <Route path="/connections" element={<Connections />} />
              </Routes>
            </MemoryRouter>
          </LocaleProvider>
        </QueryClientProvider>,
      );
      const link = (await screen.findByText('Instelstappen')) as HTMLAnchorElement;
      expect(link.getAttribute('href')).toBe('/setup/source/box');
      expect(screen.queryByText('Instellen')).toBeNull();
    } finally {
      window.localStorage.removeItem('ownpace.locale');
    }
  });

  it('an empty tenant says so instead of rendering nothing', async () => {
    list.mockResolvedValue([]);
    renderPage();

    expect(await screen.findByText(/No accounts yet/)).toBeTruthy();
  });
});

/**
 * ONE HEADING ON EVERY STATE (the UX sweep's follow-ups). The frame's bar is a
 * line of text on this page, because the page draws its own `<h1>` (`Layout`'s
 * OWN_H1_PREFIXES); while the list loaded and when it could not be read, the
 * page drew a bare sentence and no heading at all.
 */
describe('one heading on every state', () => {
  const h1s = () => screen.queryAllByRole('heading', { level: 1 }).map((h) => h.textContent);

  it('while the list loads: Accounts, over Loading', async () => {
    list.mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(await screen.findByText('Loading…')).toBeInTheDocument();
    expect(h1s()).toEqual(['Accounts']);
  });

  it('when the list could not be read: Accounts, over the reason', async () => {
    list.mockRejectedValue(axiosStatus(500, 'Error', { error: 'list_failed', message: 'The accounts could not be read.' }));
    renderPage();
    expect(await screen.findByText(/The accounts could not be read/)).toBeInTheDocument();
    expect(h1s()).toEqual(['Accounts']);
  });

  it('with the list: Accounts, once', async () => {
    list.mockResolvedValue([]);
    renderPage();
    expect(await screen.findByText(/No accounts yet/)).toBeInTheDocument();
    expect(h1s()).toEqual(['Accounts']);
  });
});

describe('replacing credentials', () => {
  it('never re-asks where the migration is rooted', async () => {
    // Rotation replaces a credential, not a root folder — re-presenting the
    // latter invites somebody to change it while fixing a login (0065).
    list.mockResolvedValue([conn({ kind: 'box' })]);
    renderPage();

    fireEvent.click(await screen.findByText('Replace credentials'));

    expect(screen.getByText(/Client secret/)).toBeTruthy();
    expect(screen.queryByText(/Root folder ID/), 'config is not re-asked').toBeNull();
  });

  /**
   * The rule this table exists for (workplan 0071): **a rotate panel must
   * render every field the rotate route requires.**
   *
   * It did not. The panel asked for `f.secret || f.key === 'username'`, and
   * the route validates every `f.required` — so Dropbox's App key, which is
   * required and not secret, had no input and the refusal read
   * `Still needed: clientId.` beside a form with no such box. Rotation was
   * impossible for box, dropbox, graph, oauth2, imap and EVERY target; only
   * the four Google types worked, and only because their client id is
   * optional. The owner found it on Dropbox.
   *
   * This is the fourth time a gate has demanded a field its screen does not
   * render (0037 T1, 0067 T1, 0067 T2), and the first three were each fixed
   * by hand for the one provider that surfaced it. Hence a table over every
   * stored `connection.kind` rather than a case: adding a provider whose
   * required fields the panel cannot supply fails HERE.
   */
  const KINDS: { kind: string; role: 'source' | 'target' }[] = [
    { kind: 'imap', role: 'source' },
    { kind: 'o365', role: 'source' },
    { kind: 'google_drive', role: 'source' },
    { kind: 'gmail', role: 'source' },
    { kind: 'google_calendar', role: 'source' },
    { kind: 'google_contacts', role: 'source' },
    { kind: 'dropbox', role: 'source' },
    { kind: 'box', role: 'source' },
    // The ACCOUNT kinds, absent from this table until 2026-09-08 — and the
    // two the owner could not replace credentials for. A table meant to cover
    // every stored `connection.kind` that skips the two kinds "Connect with
    // Google" and "Connect with Microsoft" create is covering the easy half.
    { kind: 'google', role: 'source' },
    { kind: 'microsoft', role: 'source' },
    { kind: 'jmap', role: 'target' },
    { kind: 'imap', role: 'target' },
    { kind: 'caldav', role: 'target' },
    { kind: 'carddav', role: 'target' },
    { kind: 'webdav', role: 'target' },
  ];

  it.each(KINDS)('$role/$kind renders every field its rotate would require', async ({ kind, role }) => {
    list.mockResolvedValue([conn({ kind, role })]);
    renderPage();

    fireEvent.click(await screen.findByText(panelLabel(kind, role)));

    // Exactly the server's own rule, read from the same descriptor the route
    // reads — not a list copied into this test to agree by hand. Where the
    // account's server is, the door neither asks for nor reads since
    // 2026-12-26 (`isServerSetting`, the list both sides share).
    const required = credentialFieldsFor(role, wizardTypeForConnectionKind(kind)).filter(
      (f) => f.required && !isServerSetting(f.key),
    );
    expect(required.length, `${kind} declares no required fields`).toBeGreaterThan(0);
    for (const field of required) {
      expect(
        screen.queryAllByText(STRINGS.en[field.labelKey as keyof typeof STRINGS.en]).length,
        `rotating a ${kind} ${role} would be refused for '${field.key}', which this panel never asks for`,
      ).toBeGreaterThan(0);
    }
  });

  /**
   * The SECOND rule this table exists for (owner, 2026-09-08): **a rotate
   * panel must offer the consent its descriptor names.**
   *
   * A refresh token is the credential most likely to need replacing — it is
   * the one a provider revokes — and the panel offered a box for it with no
   * button beside it. On a managed deployment the person has no client pair
   * of their own, so there was no way anywhere in the product to mint a
   * replacement for a connection that already existed. The owner met it on a
   * Google connection and a Microsoft one: "it offers fields and no
   * grant-button".
   *
   * Same shape as the required-fields rule above, and the same reason: a
   * provider added later must fail HERE rather than in somebody's hands.
   */
  const CONSENT_KINDS = KINDS.filter(
    ({ kind, role }) =>
      credentialFieldsFor(role, wizardTypeForConnectionKind(kind)).find(
        (f) => f.key === 'refreshToken',
      )?.consent !== undefined && role === 'source',
  );

  it('has kinds whose descriptor names a consent, or the rule below proves nothing', () => {
    expect(CONSENT_KINDS.length).toBeGreaterThan(0);
  });

  it.each(CONSENT_KINDS)('$role/$kind offers the consent its descriptor names', async ({ kind, role }) => {
    list.mockResolvedValue([conn({ kind, role })]);
    renderPage();

    // Reconnect, since 0140 T2 (b): the same panel, named for what it does here.
    fireEvent.click(await screen.findByText('Reconnect'));

    const provider = credentialFieldsFor(role, wizardTypeForConnectionKind(kind)).find(
      (f) => f.key === 'refreshToken',
    )!.consent!;
    const label = STRINGS.en[`account.${provider}.connect` as keyof typeof STRINGS.en];
    await waitFor(() =>
      expect(
        screen.queryAllByText(label).length,
        `Replace credentials on a ${kind} connection asks for a refresh token and gives no way ` +
          `to obtain one. On a managed deployment that is a dead end: the person has no client ` +
          `pair to run a consent themselves, and the panel exists for exactly this credential.`,
      ).toBeGreaterThan(0),
    );
  });

  /** Where a member types a new password, the panel said nothing of what becomes of it (workplan 0189 T4, F8). */
  it('says under a new password what becomes of it, and links the privacy policy', async () => {
    // Another mail provider's account: its panel asks for a password.
    list.mockResolvedValue([conn({ kind: 'imap' })]);
    renderPage();
    fireEvent.click(await screen.findByText('Replace credentials'));

    const notice = await waitFor(() => {
      const found = document.querySelector<HTMLElement>('[data-password-notice]');
      expect(found).not.toBeNull();
      return found!;
    });
    expect(notice.textContent).toContain(
      'We store it encrypted, and no screen shows it again. Whoever runs Ownpace’s server could technically read it. Delete the account under Accounts and our copy is gone.',
    );
    expect(within(notice).getByRole('link', { name: /Privacy/ })).toHaveAttribute('target', '_blank');
    // Under the box, before the button that stores it.
    const box = document.querySelector('input[type="password"]')!;
    expect(box.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('says nothing of a password in a panel that asks for none', async () => {
    list.mockResolvedValue([conn({ kind: 'box' })]);
    renderPage();
    fireEvent.click(await screen.findByText('Replace credentials'));
    expect(await screen.findByText(/Client secret/)).toBeTruthy();
    expect(document.querySelector('[data-password-notice]')).toBeNull();
  });

  it('runs the consent from the rotate panel, and the token lands in its own box', async () => {
    // The whole point: the button is not decoration. It asks the provider,
    // opens the popup, and the token the popup posts back fills the SAME box
    // a pasted one fills (ADR-0037), and is stored from there at once
    // (`a-reconnect-that-stores-what-it-was-given.unit.test.tsx`).
    // The MANAGED case, which is the dead end: the deployment carries the
    // Google application, so the person has no pair of their own to run a
    // consent with — this button is the only way to a new token.
    providerClients.mockResolvedValue({ google: 'deployment' });
    list.mockResolvedValue([
      conn({ kind: 'google', role: 'source', knownValues: { username: 'anna@acme.net' } }),
    ]);
    googleAuthorize.mockResolvedValue({ url: 'https://accounts.google.com/o/oauth2/v2/auth?state=s' });
    // The window opens in the press, blank, and is sent to the provider once
    // the address arrives (0145 T5, `services/consent-window.ts`).
    const popup = { location: { href: 'about:blank' }, closed: false, close: vi.fn() };
    const opened = vi.spyOn(window, 'open').mockReturnValue(popup as unknown as Window);
    renderPage();

    fireEvent.click(await screen.findByText('Reconnect'));
    // An account kind asks for faces, and Reconnect starts from what the
    // account carries (the owner, 2026-11-15): with no record yet, every face
    // this deployment serves, so the button is live without a tick
    // (`a-reconnect-that-keeps-its-ticks.unit.test.tsx`).
    const connect = await screen.findByText(STRINGS.en['account.google.connect']);
    await waitFor(() => expect(screen.getAllByRole('checkbox').length).toBeGreaterThan(0));
    expect(screen.getAllByRole('checkbox').every((box) => (box as HTMLInputElement).checked)).toBe(true);
    await waitFor(() => expect((connect as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(connect);

    await waitFor(() => expect(googleAuthorize).toHaveBeenCalled());
    expect(opened).toHaveBeenCalledWith('', 'ownpace-google-consent', expect.stringContaining('popup'));
    await waitFor(() =>
      expect(popup.location.href).toBe('https://accounts.google.com/o/oauth2/v2/auth?state=s'),
    );

    // The popup's answer, over the same postMessage the add form listens for.
    await act(async () => {
      window.dispatchEvent(
        new MessageEvent('message', {
          origin: window.location.origin,
          data: { type: 'ownpace-google-consent', state: 's', refreshToken: 'granted-here', same: true },
        }),
      );
    });

    await waitFor(() => expect(screen.getByDisplayValue('granted-here')).toBeTruthy());
    opened.mockRestore();
  });

  it('offers a Google client id BESIDE its secret, so a rotated pair is a pair (ADR-0041)', async () => {
    // The id is neither required nor secret since the deployment may carry
    // the client, so "required or secret" dropped it — and a new secret typed
    // here travelled alone, to a door that refuses half a pair. Read from the
    // descriptor's `pairedWith`, not from a Google list kept in this page.
    list.mockResolvedValue([conn({ kind: 'gmail', role: 'source' })]);
    renderPage();
    fireEvent.click(await screen.findByText('Reconnect'));

    expect(screen.queryAllByText(STRINGS.en['account.clientId']).length).toBeGreaterThan(0);
    expect(screen.queryAllByText(STRINGS.en['account.sourceClientSecret']).length).toBeGreaterThan(0);
  });

  it('offers an Infomaniak account’s two mailbox boxes together, so a replaced mail login is whole (0161 T1)', async () => {
    // The mailbox's address is neither required nor secret, so "required or
    // secret" would offer the new mail password alone, and every door refuses
    // half a mail login. Read from the descriptor's `loginPairedWith`.
    list.mockResolvedValue([conn({ kind: 'infomaniak', role: 'target' })]);
    renderPage();
    fireEvent.click(await screen.findByText('Replace credentials'));

    expect(screen.getByText(STRINGS.en['account.mailUsername'])).toBeTruthy();
    expect(screen.getByText(STRINGS.en['account.mailPassword'])).toBeTruthy();
    // The mailbox password is masked, and nothing pretends to know it.
    const masked = [...document.querySelectorAll('input[type="password"]')] as HTMLInputElement[];
    expect(masked.length).toBe(2);
    expect(masked.every((input) => input.value === '')).toBe(true);
    // The box is labelled in the form's own words, which the guide quotes.
    expect(STRINGS.en['account.mailUsername']).toBe('Mailbox address');
  });

  it('shows no mailbox boxes for a destination that signs in with one login', async () => {
    list.mockResolvedValue([conn({ kind: 'soverin', role: 'target' })]);
    renderPage();
    fireEvent.click(await screen.findByText('Replace credentials'));
    expect(screen.queryByText(STRINGS.en['account.mailUsername'])).toBeNull();
    expect(screen.queryByText(STRINGS.en['account.mailPassword'])).toBeNull();
  });

  it('starts from what the connection already knows (0078)', async () => {
    // Rotating an expired secret meant retyping the account that had not
    // changed. Only NON-SECRET config values arrive — the encrypted record is
    // never opened — so the secrets stay blank, which is the half this test
    // also pins.
    list.mockResolvedValue([
      conn({
        kind: 'jmap',
        role: 'target',
        knownValues: { host: 'stalwart.acme.example', port: '443', username: 'anna@acme.net' },
      }),
    ]);
    renderPage();

    fireEvent.click(await screen.findByText('Replace credentials'));

    expect(screen.getByDisplayValue('anna@acme.net')).toBeTruthy();
    // The password is what you came to change, and nothing pretends to know it.
    const password = document.querySelector('input[type="password"]') as HTMLInputElement;
    expect(password.value, 'a secret must never be prefilled').toBe('');
  });

  /**
   * WHERE THE ACCOUNT'S SERVER IS (2026-12-26). The door stores none of it: a
   * rotation replaces a sign-in, not where the migrations on the account are
   * rooted. The panel showed it as boxes all the same, filled in and open to
   * typing, so somebody could type another server, see the check pass against
   * the old one, and believe the account had moved.
   */
  describe('where the account’s server is', () => {
    const SAVED = { username: 'anna@acme.net' };
    const jmap = () =>
      conn({
        kind: 'jmap',
        role: 'target',
        knownValues: { host: 'stalwart.acme.example', port: '443', ...SAVED },
        savedAs: SAVED,
      });
    const nextcloud = () =>
      conn({
        kind: 'nextcloud',
        role: 'target',
        knownValues: { url: 'https://cloud.acme.example/remote.php/dav' },
        savedAs: SAVED,
      });

    it('is shown as what the account has, not as a box to type in', async () => {
      list.mockResolvedValue([jmap()]);
      renderPage();
      fireEvent.click(await screen.findByText('Replace credentials'));

      expect(screen.getByText('stalwart.acme.example')).toBeVisible();
      expect(screen.getByText('443')).toBeVisible();
      expect(screen.queryByDisplayValue('stalwart.acme.example'), 'the host is a box').toBeNull();
      expect(screen.queryByDisplayValue('443'), 'the port is a box').toBeNull();
    });

    it('says that the server stays, and how another one is used', async () => {
      list.mockResolvedValue([jmap()]);
      renderPage();
      fireEvent.click(await screen.findByText('Replace credentials'));

      expect(screen.getByText(STRINGS.en['connections.rotate.server'])).toBeVisible();
      expect(screen.getByText(STRINGS.en['connections.rotate.server.why'])).toBeInTheDocument();
    });

    it('is not sent: the press carries the sign-in and whose account it is', async () => {
      list.mockResolvedValue([jmap()]);
      rotate.mockResolvedValue({ ok: true, rotated: true });
      renderPage();
      fireEvent.click(await screen.findByText('Replace credentials'));
      const password = document.querySelector('input[type="password"]') as HTMLInputElement;
      fireEvent.change(password, { target: { value: 'a-new-password' } });
      fireEvent.click(screen.getByText('Check and replace'));

      await waitFor(() => expect(rotate).toHaveBeenCalledTimes(1));
      expect(rotate.mock.calls[0]![1]).toEqual({ username: 'anna@acme.net', password: 'a-new-password' });
    });

    it('shows a Nextcloud destination its address, the one setting that kind has', async () => {
      list.mockResolvedValue([nextcloud()]);
      renderPage();
      fireEvent.click(await screen.findByText('Replace credentials'));

      expect(screen.getByText('https://cloud.acme.example/remote.php/dav')).toBeVisible();
      expect(screen.queryByDisplayValue('https://cloud.acme.example/remote.php/dav')).toBeNull();
      expect(screen.getByDisplayValue('anna@acme.net')).toBeTruthy();
    });

    it('says nothing of a server for an account that has none to show', async () => {
      // A Dropbox account has no server of its own, and an address that
      // carries a sign-in is never handed to a screen (`knownConnectionValues`).
      list.mockResolvedValue([conn({ kind: 'nextcloud', role: 'target', knownValues: {}, savedAs: SAVED })]);
      renderPage();
      fireEvent.click(await screen.findByText('Replace credentials'));

      expect(screen.queryByText(STRINGS.en['connections.rotate.server'])).toBeNull();
      // And no box for it either: the door does not ask.
      expect(screen.queryByText(STRINGS.en['account.targetDavUrl'])).toBeNull();
    });
  });

  it('shows the same example the wizard does (0077)', async () => {
    // Somebody adding a Dropbox connection here was asked for an "App key"
    // with no indication of what one looks like, while the same field two
    // screens away showed a shape. Since 0075 the examples live on the
    // descriptor, so both doors read them instead of one door owning them.
    list.mockResolvedValue([conn({ kind: 'dropbox' })]);
    renderPage();

    fireEvent.click(await screen.findByText('Reconnect'));

    expect(screen.getByPlaceholderText('someone@example.com')).toBeTruthy();
    expect(screen.getByPlaceholderText('1//…')).toBeTruthy();
  });

  it('names the missing field the way the FORM does, not the way the database does', async () => {
    // `Still needed: clientId.` in a Dutch UI, beside an input labelled
    // App-sleutel (workplan 0071). The keys are the handle; the labels are
    // what a person can act on, and they already exist in both locales.
    list.mockResolvedValue([conn({ kind: 'dropbox' })]);
    rotate.mockRejectedValue(
      // As the API answers it since 0182 T3: the sentence as `message`, the keys beside it.
      axios400({ error: 'missing_fields', message: 'Still needed: clientId.', fields: ['clientId'] }),
    );
    renderPage();

    fireEvent.click(await screen.findByText('Reconnect'));
    fireEvent.click(screen.getByText('Check and replace'));

    // The refusal's own sentence: the greyed-out Connect's reason under it
    // names the App key too (0145 T7 (a)).
    expect(await screen.findByText(/To continue, fill in:.*App key/)).toBeTruthy();
    expect(screen.queryByText(/clientId/), 'a storage key is not a field name').toBeNull();
  });

  it('names the field the FORM does when a value is the wrong shape (0072)', async () => {
    // `port: Invalid input: expected number, received NaN` — a zod path and a
    // zod sentence, in English, naming a storage key. The owner met it adding
    // a target connection.
    list.mockResolvedValue([conn({ kind: 'jmap', role: 'target' })]);
    rotate.mockRejectedValue(
      axios400({
        error: 'invalid_values',
        message: 'port: Invalid input: expected number, received NaN',
        fields: ['port'],
      }),
    );
    renderPage();

    fireEvent.click(await screen.findByText('Replace credentials'));
    fireEvent.click(screen.getByText('Check and replace'));

    // The whole sentence: 'Port' alone also matches the field's own label.
    expect(
      await screen.findByText(`${STRINGS.en['connections.invalidValues.lead']} Port`),
    ).toBeTruthy();
    expect(screen.queryByText(/received NaN/), 'a zod path is not a field name').toBeNull();
  });

  it('keeps the OLD credentials when the new ones do not work', async () => {
    list.mockResolvedValue([conn()]);
    rotate.mockResolvedValue({
      ok: false,
      rotated: false,
      reason: 'Box refused the token request (400): invalid_client.',
    });
    renderPage();

    fireEvent.click(await screen.findByText('Replace credentials'));
    fireEvent.click(screen.getByText('Check and replace'));

    // The provider's words, and nothing silently swapped underneath.
    expect(await screen.findByText(/invalid_client/)).toBeTruthy();
    expect(screen.getByText('Check and replace'), 'the form stays open to retry').toBeTruthy();
  });

  it('closes and refreshes once the new credentials prove out', async () => {
    list.mockResolvedValue([conn()]);
    rotate.mockResolvedValue({ ok: true, rotated: true, detail: 'Listed 12 folders.' });
    renderPage();

    fireEvent.click(await screen.findByText('Replace credentials'));
    fireEvent.click(screen.getByText('Check and replace'));

    await waitFor(() => expect(screen.queryByText('Check and replace')).toBeNull());
  });
});

describe('deleting a connection', () => {
  it('renders OUR frame around the SERVER\'s names, so it can be read in Dutch', async () => {
    // 0068 T4 was right that this refusal must answer why, what to do first
    // and where. It shipped as one English paragraph on the route, which is
    // how a Dutch operator got five clauses of English (workplan 0071). The
    // migrations are the finding and render verbatim; the sentence is ours.
    list.mockResolvedValue([conn({ usedByMigrations: 3 })]);
    remove.mockRejectedValue(
      // As the API answers it since 0182 T3: the sentence as `message`, the finding beside it.
      axios409({
        error: 'in_use',
        message: 'This connection is still used by “Acme mail”, “Acme files”.',
        migrations: ['Acme mail', 'Acme files'],
        used: 3,
      }),
    );
    renderPage();

    fireEvent.click(await screen.findByText('Delete'));
    // It asks first (workplan 0189 T12).
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' }));

    // The names, verbatim — a person can go and act on those.
    expect(await screen.findByText(/Acme mail/)).toBeTruthy();
    expect(screen.getByText(/Acme files/)).toBeTruthy();
    // ...and the frame is the dictionary's, which is what makes it Dutch
    // under nl rather than a paragraph nobody translated.
    expect(screen.getByText(new RegExp(STRINGS.en['connections.inUse.reason']))).toBeTruthy();
  });

  it('says it in Dutch even when the migration has no name (0072)', async () => {
    // `mailbox_mapping.name` is nullable — the appliance writes rows without
    // one — so `migrations` can be shorter than `used`. Falling back to the
    // server's English sentence for that case put the reader back in English
    // for the case they were most likely to meet.
    list.mockResolvedValue([conn({ usedByMigrations: 1 })]);
    remove.mockRejectedValue(
      axios409({
        error: 'in_use',
        message: 'This connection is still used by 1 mailbox.',
        migrations: [],
        used: 1,
      }),
    );
    renderPage();

    fireEvent.click(await screen.findByText('Delete'));
    // It asks first (workplan 0189 T12).
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' }));

    expect(await screen.findByText(new RegExp(STRINGS.en['connections.inUse.unnamed']))).toBeTruthy();
    expect(screen.getByText(new RegExp(STRINGS.en['connections.inUse.reason']))).toBeTruthy();
    // The server's English sentence must NOT be what reaches the screen.
    expect(screen.queryByText(/still used by 1 mailbox/)).toBeNull();
  });

  it('says what happened to the grant when the delete goes through: revoked', async () => {
    // A deleted copy of a live grant is not a revoked grant (2026-09-20). The
    // route now revokes and answers with the outcome; the row is gone after the
    // refetch, so the sentence lives on the page and outlives it.
    list.mockResolvedValue([conn({})]);
    remove.mockResolvedValue({
      deleted: true,
      id: 'c1',
      revocation: { kind: 'google', status: 'revoked' },
    });
    renderPage();

    fireEvent.click(await screen.findByText('Delete'));
    // It asks first (workplan 0189 T12).
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' }));

    expect(await screen.findByText(new RegExp(STRINGS.en['connections.removed.revoked']))).toBeTruthy();
    expect(screen.getByText(new RegExp(STRINGS.en['connections.removed.done']))).toBeTruthy();
  });

  it('does not soften a failed revocation: our frame, then the provider\'s reason verbatim', async () => {
    list.mockResolvedValue([conn({})]);
    remove.mockResolvedValue({
      deleted: true,
      id: 'c1',
      revocation: { kind: 'google', status: 'failed', reason: 'Google answered 503 to the revocation.' },
    });
    renderPage();

    fireEvent.click(await screen.findByText('Delete'));
    // It asks first (workplan 0189 T12).
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' }));

    const sentence = await screen.findByText(/Google answered 503/);
    expect(sentence.textContent).toContain(STRINGS.en['connections.removed.failed']);
    expect(screen.queryByText(new RegExp(STRINGS.en['connections.removed.revoked']))).toBeNull();
  });

  it('says nothing about the grant when an older server answers 204', async () => {
    list.mockResolvedValue([conn({})]);
    remove.mockResolvedValue(null);
    renderPage();

    fireEvent.click(await screen.findByText('Delete'));
    // It asks first (workplan 0189 T12).
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' }));

    expect(await screen.findByText(new RegExp(STRINGS.en['connections.removed.done']))).toBeTruthy();
    expect(screen.queryByText(new RegExp(STRINGS.en['connections.removed.revoked']))).toBeNull();
    expect(screen.queryByText(new RegExp(STRINGS.en['connections.removed.failed']))).toBeNull();
  });

  it("refuses while anything uses it, and names what — not a flat no", async () => {
    // The cascade is the reason: mailbox.connection_id cascades and item hangs
    // off the mailboxes, so deleting one in use would take the migration
    // ledger with it silently (workplan 0066).
    list.mockResolvedValue([conn({ usedByMigrations: 3 })]);
    remove.mockRejectedValue(
      new Error('3 mailbox(es) still use this connection (Acme mail). Deleting it would take their migration history with it, so remove those migrations first.'),
    );
    renderPage();

    fireEvent.click(await screen.findByText('Delete'));
    // It asks first (workplan 0189 T12); the server's refusal follows the yes.
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' }));

    expect(await screen.findByText(/Acme mail/)).toBeTruthy();
    expect(screen.getByText(/migration history/)).toBeTruthy();
  });

  it('deletes one nothing depends on, and refreshes', async () => {
    list.mockResolvedValue([conn({ usedByMigrations: 0 })]);
    remove.mockResolvedValue(undefined);
    renderPage();

    fireEvent.click(await screen.findByText('Delete'));
    expect(remove, 'deleted before the question was answered').not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' }));

    await waitFor(() => expect(remove).toHaveBeenCalledWith('c1'));
  });
});

/**
 * THE SAME DOOR THE WIZARD DRAWS (workplan 0107; owner remark 2026-09-01).
 *
 * The add-form used to be two drop-downs — "the same authority, rendered
 * plainly" — which, beside the wizard's cards, read as a different product. It
 * now renders the wizard's own chooser. What is pinned here is that picking a
 * card does what picking the option did: the chosen provider's OWN fields
 * appear, read from the same descriptor the server reads, and switching the
 * side switches the cards.
 */
describe('adding a connection through the front door', () => {
  const open = async () => {
    list.mockResolvedValue([]);
    renderPage();
    fireEvent.click(await screen.findByText('Add an account'));
  };

  /**
   * NO CARD CHOSEN FOR THE PERSON (UX sweep 2026-10-17; 0153's "Provider
   * tiles, with none preselected"). The form opened on IMAP, the LAST card on
   * the page, with its Host and Port boxes already open: the first thing
   * somebody read was a server address for a provider they had not picked. It
   * opens on the cards and one sentence now, and the same after switching the
   * side.
   */
  it('opens with no card chosen: one sentence asks for one, and no field is drawn yet', async () => {
    await open();
    expect(screen.getByText('Choose a provider above.')).toBeTruthy();
    expect(screen.queryByLabelText(/^Host/), 'a server box is open before any card was picked').toBeNull();
    expect(screen.queryByRole('button', { name: 'Add and test' })).toBeNull();
    // Cancel still closes the form.
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByText('Choose a provider above.')).toBeNull();
    expect(screen.getByRole('button', { name: 'Add an account' })).toBeTruthy();
  });

  it('switching the side chooses no card there either, and a pick then draws its form', async () => {
    await open();
    fireEvent.click(screen.getByRole('radio', { name: 'Destinations' }));
    expect(screen.getByText('Choose a provider above.')).toBeTruthy();
    expect(screen.queryByLabelText(/^Host/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^IMAP/ }));
    expect(screen.queryByText('Choose a provider above.')).toBeNull();
    expect(screen.getAllByLabelText(/^Host/).length).toBeGreaterThan(0);
  });

  it('offers the wizard’s cards, grouped the wizard’s way', async () => {
    await open();
    // A family heading, a provider card and a protocol card — the three
    // shapes the wizard's chooser draws, and a `<select>` has none of them.
    // The groups sort what is under the fold (workplan 0189 T12).
    expect(screen.queryByText('Your provider')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'More ways to connect' }));
    expect(screen.getByText('Your provider')).toBeTruthy();
    expect(screen.getByText('Any server, by protocol')).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Google[ -]account/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Another mail provider/ })).toBeTruthy();
  });

  it('picking a card asks for that provider’s own fields', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'More ways to connect' }));
    fireEvent.click(screen.getByRole('button', { name: /^Gmail/ }));
    // Exactly the server's rule, from the same descriptor — not a list copied
    // into this test to agree by hand.
    for (const field of credentialFieldsFor('source', 'gmail').filter((f) => f.required)) {
      expect(
        screen.queryAllByText(STRINGS.en[field.labelKey as keyof typeof STRINGS.en]).length,
        `gmail's '${field.key}' is not asked for after picking its card`,
      ).toBeGreaterThan(0);
    }
  });

  it('the export archive asks WHICH export as a choice, and posts no username (0116 T1; E2E #154)', async () => {
    // The kind whose credential is a location. Its descriptor has no username
    // field, so the body this form posts must carry none — the managed gate's
    // honest body was refused for exactly that until the door followed the
    // descriptor. And "which export" is a CLOSED list: a misspelt id is not
    // refused, it is a reader that finds none of its landmarks. The appliance
    // draws the card; managed no longer does (the owner, 2026-10-04: "6. A").
    editionFlag.selfhost = true;
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'More ways to connect' }));
    fireEvent.click(screen.getByRole('button', { name: /^(?:Export archive|Exportarchief)/ }));
    const which = screen.getByLabelText(/^Which export/) as HTMLSelectElement;
    expect(which.tagName, 'which export is a box to spell an id into').toBe('SELECT');
    expect([...which.options].map((o) => o.value)).toEqual(['', 'google-takeout', 'apple-privacy']);
    expect([...which.options].map((o) => o.textContent)).toContain('Google Takeout');

    fireEvent.change(which, { target: { value: 'google-takeout' } });
    // The export in a folder of the destination's files (0148 T9), so the path
    // is asked for as that folder, and the store is posted with it.
    fireEvent.click(screen.getByRole('radio', { name: /^In a folder in the new account \(Nextcloud or WebDAV\)/ }));
    fireEvent.change(screen.getByLabelText(/^Folder in the new account's files/), {
      target: { value: 'Exports/takeout-20260904' },
    });
    fireEvent.change(screen.getByLabelText(/^Name for this account/), { target: { value: 'my photos' } });
    add.mockResolvedValue({ ok: true });
    fireEvent.click(screen.getByRole('button', { name: 'Add and test' }));
    await waitFor(() => expect(add).toHaveBeenCalled());
    expect(add.mock.calls[0]![0]).toEqual({
      role: 'source',
      type: 'archive',
      displayName: 'my photos',
      values: { provider: 'google-takeout', path: 'Exports/takeout-20260904', where: 'target' },
    });
  });

  /**
   * THE ASTERISK TELLS THE TRUTH ON AN APPLIANCE TOO (2026-09-07, the owner:
   * "the appliance might require those fields").
   *
   * A client pair is `required: false` because the DEPLOYMENT may carry one.
   * This door asked the descriptor alone, so on an appliance carrying none —
   * where those two fields are the only way forward — it rendered them
   * unmarked and offered no fold either. The marker now asks
   * `credentialFieldRequired`, the same question the wizard asks.
   */
  const marked = (): string[] =>
    Array.from(document.querySelectorAll('label'))
      .filter((l) => (l.textContent ?? '').trim().endsWith('*'))
      .map((l) => (l.textContent ?? '').replace(/\s*\*\s*$/, '').trim());
  /** By the label's OPENING words: "Client ID (application ID)" is one. */
  const isMarked = (label: string): boolean => marked().some((l) => l.startsWith(label));

  it('marks the client pair where the deployment carries no client of its own', async () => {
    providerClients.mockResolvedValue({ google: 'connection', dropbox: 'connection', microsoft: 'connection' });
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'More ways to connect' }));
    fireEvent.click(screen.getByRole('button', { name: /^Gmail/ }));

    await waitFor(() => expect(isMarked('Client ID')).toBe(true));
    expect(isMarked('Client secret')).toBe(true);
    // The token is the person's either way — no client ever mints it.
    expect(isMarked('Refresh token')).toBe(true);
  });

  it('marks neither half where it does — the button supplies them', async () => {
    providerClients.mockResolvedValue({ google: 'deployment', dropbox: 'connection', microsoft: 'connection' });
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'More ways to connect' }));
    fireEvent.click(screen.getByRole('button', { name: /^Gmail/ }));

    await waitFor(() => expect(isMarked('Client ID')).toBe(false));
    expect(isMarked('Client secret')).toBe(false);
    // ...and the account still is, because no deployment can know it.
    expect(isMarked('Username')).toBe(true);
  });

  it('marks both again the moment one half is typed — half a pair is refused', async () => {
    providerClients.mockResolvedValue({ google: 'deployment', dropbox: 'connection', microsoft: 'connection' });
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'More ways to connect' }));
    fireEvent.click(screen.getByRole('button', { name: /^Gmail/ }));
    await waitFor(() => expect(isMarked('Client ID')).toBe(false));

    fireEvent.change(screen.getByPlaceholderText('…apps.googleusercontent.com'), {
      target: { value: 'my-own.apps.googleusercontent.com' },
    });

    await waitFor(() => expect(isMarked('Client ID')).toBe(true));
    expect(isMarked('Client secret')).toBe(true);
  });

  it('folds the Google client pair away where the deployment carries the client (ADR-0041)', async () => {
    // The owner's remark of 2026-09-02: on a managed deployment a person
    // grants Ownpace's own application; "use your own" is the exception. So
    // the pair sits behind a disclosure, both halves inside it, and the
    // default form is the address and the token. Which kinds fold is the
    // descriptor's answer — an id paired with its secret — not a list here.
    providerClients.mockResolvedValue({ google: 'deployment', dropbox: 'connection', microsoft: 'connection' });
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'More ways to connect' }));
    fireEvent.click(screen.getByRole('button', { name: /^Gmail/ }));
    const fold = (
      await screen.findByText('Use your own Google client')
    ).closest('details');
    expect(fold).not.toBeNull();
    expect(fold).toContainElement(screen.getByPlaceholderText('…apps.googleusercontent.com'));
    expect(fold).toContainElement(screen.getByPlaceholderText('••••••••'));
    // The address stays in plain view — it is what the fold is not about.
    expect(screen.getByPlaceholderText('someone@example.com').closest('details')).toBeNull();
  });

  it('offers Connect with Google where the deployment carries the client, and the token it hands back lands inside the fold', async () => {
    // Owner step 4, 2026-09-02: the fold took the pair away (#709) and left
    // no way to obtain the token — on a managed deployment this door's Gmail
    // and Drive paths were dead ends. The wizard's consent, on this door.
    providerClients.mockResolvedValue({ google: 'deployment', dropbox: 'connection', microsoft: 'connection' });
    googleAuthorize.mockResolvedValue({
      url: 'https://accounts.google.com/o/oauth2/v2/auth?scope=x&state=s',
      redirectUri: 'https://app.example.test/api/migrations/google/callback',
      scope: 'x',
    });
    const opened = vi.spyOn(window, 'open').mockReturnValue(null);
    try {
      add.mockResolvedValue({ ok: true, id: 'c1', detail: 'reachable' });
      await open();
      fireEvent.click(screen.getByRole('button', { name: 'More ways to connect' }));
      fireEvent.click(screen.getByRole('button', { name: /^Gmail/ }));
      fireEvent.change(screen.getByPlaceholderText('someone@example.com'), {
        target: { value: 'owner@gmail.com' },
      });
      const button = await screen.findByRole('button', { name: /Connect with Google/ });
      await waitFor(() => expect(button).toBeEnabled());
      // The token box is inside the fold, with the pair — not above it with
      // an asterisk, asking for what the button supplies.
      const fold = screen.getByText('Use your own Google client').closest('details');
      expect(fold).toContainElement(screen.getByPlaceholderText('1//…'));

      fireEvent.click(button);
      await waitFor(() => expect(googleAuthorize).toHaveBeenCalled());
      // The deployment's client: no pair sent, not even empty strings.
      expect(googleAuthorize.mock.calls[0]![0]).toEqual({ sourceType: 'gmail', account: 'owner@gmail.com', locale: 'en' });
      expect(opened).toHaveBeenCalled();

      // The popup hands the token back; same origin, the flow's own shape.
      window.dispatchEvent(
        new MessageEvent('message', {
          data: { type: 'ownpace-google-consent', state: 's', refreshToken: '1//granted', same: true },
          origin: window.location.origin,
        }),
      );
      await screen.findByText(/Signed in\. The account is being saved and tested\./);
      expect((screen.getByPlaceholderText('1//…') as HTMLInputElement).value).toBe('1//granted');
      // …and it is saved and tested in one go (owner remark 2026-09-02): no
      // second press, the address as the name where none was typed.
      await waitFor(() => expect(add).toHaveBeenCalled());
      expect(add.mock.calls[add.mock.calls.length - 1]![0]).toMatchObject({
        role: 'source',
        type: 'gmail',
        displayName: 'owner@gmail.com',
        values: { username: 'owner@gmail.com', refreshToken: '1//granted' },
      });
      await screen.findByText(/reachable/);
    } finally {
      opened.mockRestore();
    }
  });

  it('the account kind starts with every face ticked, asks for the faces ticked, and nothing with none ticked', async () => {
    providerClients.mockResolvedValue({ google: 'deployment', dropbox: 'connection', microsoft: 'connection' });
    googleAuthorize.mockResolvedValue({ url: 'https://accounts.google.com/x', redirectUri: 'r', scope: 'x' });
    const opened = vi.spyOn(window, 'open').mockReturnValue(null);
    try {
      await open();
      fireEvent.click(screen.getByRole('button', { name: /^Google[ -]account/ }));
      fireEvent.change(screen.getByPlaceholderText('someone@example.com'), {
        target: { value: 'owner@gmail.com' },
      });
      const button = await screen.findByRole('button', { name: /Connect with Google/ });
      // A connection has no mapping to read the faces from, so it asks. It
      // starts with every face served ticked (the owner, 2026-12-22), so it can
      // ask at once; with none ticked there is nothing to ask Google for.
      await screen.findByText('What this account will serve');
      await waitFor(() => expect(button).toBeEnabled());
      expect(await untickEvery()).toBeGreaterThan(1);
      await waitFor(() => expect(button).toBeDisabled());
      fireEvent.click(screen.getByLabelText('Calendar'));
      await waitFor(() => expect(button).toBeEnabled());
      fireEvent.click(button);
      await waitFor(() => expect(googleAuthorize).toHaveBeenCalled());
      expect(googleAuthorize.mock.calls[0]![0]).toEqual({ domains: ['calendar'], account: 'owner@gmail.com', locale: 'en' });
    } finally {
      opened.mockRestore();
    }
  });

  it('the Microsoft 365 account offers its fifth face, Tasks, and the consent asks for the ones ticked (2026-09-06)', async () => {
    // A fixed list of Google's four served every provider's form, so this
    // form never offered Tasks and the consent never asked Tasks.Read — the
    // owner read "Tasks ✗" on an account whose registration carried it.
    providerClients.mockResolvedValue({ google: 'connection', dropbox: 'connection', microsoft: 'deployment' });
    providerAccounts.mockResolvedValue({
      google: { domains: ['calendar', 'contact'], client: 'connection' },
      microsoft: { domains: [...PROVIDER_ACCOUNT_DOMAINS.microsoft], client: 'deployment' },
    });
    microsoftAuthorize.mockResolvedValue({ url: 'https://login.microsoftonline.com/x', redirectUri: 'r' });
    const opened = vi.spyOn(window, 'open').mockReturnValue(null);
    try {
      await open();
      fireEvent.click(screen.getByRole('button', { name: /^Microsoft 365[ -]account/ }));
      fireEvent.change(screen.getByPlaceholderText('someone@example.com'), {
        target: { value: 'someone@contoso.example' },
      });
      await screen.findByText('What this account will serve');
      const tasks = await screen.findByLabelText('Tasks');
      await untickEvery();
      fireEvent.click(screen.getByLabelText('Calendar'));
      fireEvent.click(tasks);
      const button = await screen.findByRole('button', { name: /Connect with Microsoft/ });
      await waitFor(() => expect(button).toBeEnabled());
      fireEvent.click(button);
      await waitFor(() => expect(microsoftAuthorize).toHaveBeenCalled());
      expect(microsoftAuthorize.mock.calls[0]![0]).toEqual({
        domains: ['calendar', 'task'],
        account: 'someone@contoso.example',
        locale: 'en',
      });
    } finally {
      opened.mockRestore();
    }
  });

  it("a Google account offers the ticks the deployment answers with — its list, not Microsoft's", async () => {
    // Until 0126 T2 Google had no Tasks face at all and this pinned its
    // absence. The point it keeps: the Google form ticks what the deployment
    // answered, and does not borrow Microsoft's list, which has Tasks.
    providerClients.mockResolvedValue({ google: 'deployment', dropbox: 'connection', microsoft: 'connection' });
    providerAccounts.mockResolvedValue({
      google: { domains: ['calendar', 'contact'], client: 'deployment' },
      microsoft: { domains: [...PROVIDER_ACCOUNT_DOMAINS.microsoft], client: 'connection' },
    });
    await open();
    fireEvent.click(screen.getByRole('button', { name: /^Google[ -]account/ }));
    await screen.findByText('What this account will serve');
    await screen.findByLabelText('Contacts');
    expect(screen.queryByLabelText('Tasks')).toBeNull();
    expect(screen.queryByLabelText('Email')).toBeNull();
  });

  it('a Google account offers Tasks since 0126 T2, and the consent asks for it when ticked', async () => {
    providerClients.mockResolvedValue({ google: 'deployment', dropbox: 'connection', microsoft: 'connection' });
    providerAccounts.mockResolvedValue({
      google: { domains: [...PROVIDER_ACCOUNT_DOMAINS.google], client: 'deployment' },
      microsoft: { domains: [...PROVIDER_ACCOUNT_DOMAINS.microsoft], client: 'connection' },
    });
    googleAuthorize.mockResolvedValue({ url: 'https://accounts.google.com/x', redirectUri: 'r', scope: 'x' });
    const opened = vi.spyOn(window, 'open').mockReturnValue(null);
    try {
      await open();
      fireEvent.click(screen.getByRole('button', { name: /^Google[ -]account/ }));
      fireEvent.change(screen.getByPlaceholderText('someone@example.com'), {
        target: { value: 'owner@gmail.com' },
      });
      await screen.findByText('What this account will serve');
      const tasks = await screen.findByLabelText('Tasks');
      expect(screen.queryByLabelText('Email')).toBeNull();
      await untickEvery();
      fireEvent.click(tasks);
      const button = await screen.findByRole('button', { name: /Connect with Google/ });
      await waitFor(() => expect(button).toBeEnabled());
      fireEvent.click(button);
      await waitFor(() => expect(googleAuthorize).toHaveBeenCalled());
      expect(googleAuthorize.mock.calls[0]![0]).toEqual({ domains: ['task'], account: 'owner@gmail.com', locale: 'en' });
    } finally {
      opened.mockRestore();
    }
  });

  it('while the facts are still on their way, the shared table answers — Tasks is offered for Microsoft', async () => {
    providerClients.mockResolvedValue({ google: 'connection', dropbox: 'connection', microsoft: 'deployment' });
    providerAccounts.mockReturnValue(new Promise(() => {}));
    await open();
    fireEvent.click(screen.getByRole('button', { name: /^Microsoft 365[ -]account/ }));
    await screen.findByText('What this account will serve');
    expect(await screen.findByLabelText('Tasks')).toBeInTheDocument();
  });

  it('where each connection brings its own client, the button waits for the whole pair', async () => {
    googleAuthorize.mockResolvedValue({ url: 'https://accounts.google.com/x', redirectUri: 'r', scope: 'x' });
    const opened = vi.spyOn(window, 'open').mockReturnValue(null);
    try {
      await open();
      fireEvent.click(screen.getByRole('button', { name: 'More ways to connect' }));
      fireEvent.click(screen.getByRole('button', { name: /^Gmail/ }));
      fireEvent.change(screen.getByPlaceholderText('someone@example.com'), {
        target: { value: 'owner@gmail.com' },
      });
      const button = screen.getByRole('button', { name: /Connect with Google/ });
      expect(button).toBeDisabled();
      fireEvent.change(screen.getByPlaceholderText('…apps.googleusercontent.com'), {
        target: { value: 'cid.apps.googleusercontent.com' },
      });
      // Half a pair is still no pair (ADR-0041).
      expect(button).toBeDisabled();
      fireEvent.change(screen.getByPlaceholderText('••••••••'), { target: { value: 'shh' } });
      expect(button).toBeEnabled();
      fireEvent.click(button);
      await waitFor(() => expect(googleAuthorize).toHaveBeenCalled());
      expect(googleAuthorize.mock.calls[0]![0]).toEqual({
        locale: 'en',
        sourceType: 'gmail',
        account: 'owner@gmail.com',
        clientId: 'cid.apps.googleusercontent.com',
        clientSecret: 'shh',
      });
    } finally {
      opened.mockRestore();
    }
  });

  it('keeps the pair in plain view where each connection brings its own', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'More ways to connect' }));
    fireEvent.click(screen.getByRole('button', { name: /^Gmail/ }));
    expect(screen.queryByText('Use your own Google client')).toBeNull();
    expect(screen.getByPlaceholderText('…apps.googleusercontent.com').closest('details')).toBeNull();
  });

  it('offers Connect with Microsoft, asks for the ticked faces only, and never falls through to Google', async () => {
    // Owner ask 2026-09-03: "make the south grants button for Microsoft like
    // o365 mail, OneDrive, calendar, and the other kinds we support."
    //
    // The assertion that matters most is the LAST one. Before workplan 0114
    // this page chose its consent with `grantProvider === 'dropbox' ? dropbox
    // : google`, whose else branch would have sent a Microsoft customer to
    // GOOGLE's consent screen and reported success. A two-way condition
    // meeting a third provider does not fail to compile.
    providerClients.mockResolvedValue({
      google: 'connection',
      dropbox: 'connection',
      microsoft: 'deployment',
    });
    microsoftAuthorize.mockResolvedValue({
      url: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize?client_id=x',
      redirectUri: 'https://app.example.test/api/migrations/microsoft/callback',
    });
    const opened = vi.spyOn(window, 'open').mockReturnValue(null);
    try {
      await open();
      fireEvent.click(screen.getByRole('button', { name: /^Microsoft 365[ -]account/ }));
      fireEvent.change(screen.getByPlaceholderText('someone@example.com'), {
        target: { value: 'someone@contoso.example' },
      });
      const button = await screen.findByRole('button', { name: /Connect with Microsoft/ });
      // An ACCOUNT kind, so the faces come first: the consent asks for exactly
      // what is ticked, and nothing ticked is nothing to ask for. A new account
      // starts with every face ticked (the owner, 2026-12-22).
      await waitFor(() => expect(button).toBeEnabled());
      await untickEvery();
      await waitFor(() => expect(button).toBeDisabled());
      fireEvent.click(screen.getByRole('checkbox', { name: /Calendar/i }));
      await waitFor(() => expect(button).toBeEnabled());
      expect(screen.queryByRole('button', { name: /Connect with Google/ })).toBeNull();
      expect(screen.queryByRole('button', { name: /Connect with Dropbox/ })).toBeNull();

      // Microsoft's words on the fold, and its own three fields inside it.
      const fold = screen.getByText('Use your own app registration').closest('details');
      expect(fold).not.toBeNull();
      expect(fold).toHaveTextContent(/Ownpace has its own Microsoft app/);

      fireEvent.click(button);
      await waitFor(() => expect(microsoftAuthorize).toHaveBeenCalled());
      // The deployment's registration: no pair sent, not even empty strings —
      // and the ticked face, not a default somebody never chose.
      expect(microsoftAuthorize.mock.calls[0]![0]).toEqual({
        domains: ['calendar'],
        account: 'someone@contoso.example',
        locale: 'en',
      });
      expect(googleAuthorize).not.toHaveBeenCalled();
      expect(dropboxAuthorize).not.toHaveBeenCalled();
      expect(opened.mock.calls[0]?.[1]).toBe('ownpace-microsoft-consent');
    } finally {
      opened.mockRestore();
    }
  });

  it('offers Connect with Dropbox where the deployment carries a Dropbox app, folds the App key pair away, and a consent that lands saves and tests in one go', async () => {
    // Owner ask 2026-09-02: "add the grant button for Dropbox, similar to how
    // we now have Google". Which kinds have a button is the descriptor's
    // answer (`consent` on the token field), so Dropbox's arrival changed no
    // list in this page — and the fact is Dropbox's own: a deployment with
    // no Google client and a Dropbox app folds Dropbox's pair, not Google's.
    providerClients.mockResolvedValue({ google: 'connection', dropbox: 'deployment', microsoft: 'connection' });
    dropboxAuthorize.mockResolvedValue({
      url: 'https://www.dropbox.com/oauth2/authorize?client_id=x&token_access_type=offline&state=s',
      redirectUri: 'https://app.example.test/api/migrations/dropbox/callback',
    });
    const opened = vi.spyOn(window, 'open').mockReturnValue(null);
    try {
      add.mockResolvedValue({ ok: true, id: 'c2', detail: 'reachable' });
      await open();
      fireEvent.click(screen.getByRole('button', { name: /^Dropbox/ }));
      fireEvent.change(screen.getByPlaceholderText('someone@example.com'), {
        target: { value: 'owner@example.invalid' },
      });
      const button = await screen.findByRole('button', { name: /Connect with Dropbox/ });
      await waitFor(() => expect(button).toBeEnabled());
      expect(screen.queryByRole('button', { name: /Connect with Google/ })).toBeNull();
      // Dropbox's words on the fold, and the App key, its secret and the
      // token inside it — the same fold Google's kinds get, in its words.
      const fold = screen.getByText('Use your own Dropbox app').closest('details');
      expect(fold).not.toBeNull();
      expect(fold).toHaveTextContent(/has its own Dropbox app/);
      expect(fold).toContainElement(screen.getByLabelText(/App key/));
      expect(fold).toContainElement(screen.getByPlaceholderText('••••••••'));
      expect(fold).toContainElement(screen.getByPlaceholderText('1//…'));

      fireEvent.click(button);
      await waitFor(() => expect(dropboxAuthorize).toHaveBeenCalled());
      // The deployment's app: no pair sent, not even empty strings — and
      // Dropbox's route, never Google's.
      expect(dropboxAuthorize.mock.calls[0]![0]).toEqual({ account: 'owner@example.invalid', locale: 'en' });
      expect(googleAuthorize).not.toHaveBeenCalled();
      expect(opened.mock.calls[0]?.[1]).toBe('ownpace-dropbox-consent');

      // A Google popup's message is not this form's: same origin, wrong flow.
      window.dispatchEvent(
        new MessageEvent('message', {
          data: { type: 'ownpace-google-consent', state: 's', refreshToken: 'not-for-dropbox', same: true },
          origin: window.location.origin,
        }),
      );
      await act(async () => {});
      expect((screen.getByPlaceholderText('1//…') as HTMLInputElement).value).toBe('');
      expect(add).not.toHaveBeenCalled();

      window.dispatchEvent(
        new MessageEvent('message', {
          data: { type: 'ownpace-dropbox-consent', state: 's', refreshToken: 'dbx-granted', same: true },
          origin: window.location.origin,
        }),
      );
      await screen.findByText(/Signed in\. The account is being saved and tested\./);
      expect((screen.getByPlaceholderText('1//…') as HTMLInputElement).value).toBe('dbx-granted');
      // Saved and tested in one go, the address as the name; the connection
      // stores neither half of the pair (ADR-0041).
      await waitFor(() => expect(add).toHaveBeenCalled());
      const saved = add.mock.calls[add.mock.calls.length - 1]![0];
      expect(saved).toMatchObject({
        role: 'source',
        type: 'dropbox',
        displayName: 'owner@example.invalid',
        values: { username: 'owner@example.invalid', refreshToken: 'dbx-granted' },
      });
      expect(saved.values).not.toHaveProperty('clientId');
      expect(saved.values).not.toHaveProperty('clientSecret');
      await screen.findByText(/reachable/);
    } finally {
      opened.mockRestore();
    }
  });

  it('a consent that saved the row leaves no live Add button behind it — one row per form (2026-09-06)', async () => {
    // The owner's first green Microsoft Test: the consent saved and tested
    // in one go, the verdict stayed on screen, and "Add and test" sat live
    // beneath it. A second press would have stored a second connection with
    // the same grant. Once a row exists the button says Added and is inert,
    // and Cancel becomes Close.
    providerClients.mockResolvedValue({ google: 'connection', dropbox: 'deployment', microsoft: 'connection' });
    dropboxAuthorize.mockResolvedValue({ url: 'https://www.dropbox.com/oauth2/authorize?state=s', redirectUri: 'r' });
    const opened = vi.spyOn(window, 'open').mockReturnValue(null);
    try {
      add.mockResolvedValue({ ok: true, id: 'c9', detail: 'reachable' });
      await open();
      fireEvent.click(screen.getByRole('button', { name: /^Dropbox/ }));
      fireEvent.change(screen.getByPlaceholderText('someone@example.com'), {
        target: { value: 'owner@example.invalid' },
      });
      const consent = await screen.findByRole('button', { name: /Connect with Dropbox/ });
      await waitFor(() => expect(consent).toBeEnabled());
      fireEvent.click(consent);
      await waitFor(() => expect(dropboxAuthorize).toHaveBeenCalled());
      window.dispatchEvent(
        new MessageEvent('message', {
          data: { type: 'ownpace-dropbox-consent', state: 's', refreshToken: 'dbx-granted', same: true },
          origin: window.location.origin,
        }),
      );
      await screen.findByText(/reachable/);
      expect(add).toHaveBeenCalledTimes(1);

      const done = screen.getByRole('button', { name: /^Added$/ });
      // It cannot be pressed, and says so. Not `disabled`, which takes focus
      // from a button in every browser (workplan 0189 T17, F35).
      expect(done).toHaveAttribute('aria-disabled', 'true');
      fireEvent.click(done);
      await act(async () => {});
      expect(add).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('button', { name: /^Add and test$/ })).toBeNull();
      expect(screen.getByRole('button', { name: /^Close$/ })).toBeEnabled();
    } finally {
      opened.mockRestore();
    }
  });

  it('where each connection brings its own Dropbox app, the button waits for the whole pair and sends it', async () => {
    dropboxAuthorize.mockResolvedValue({ url: 'https://www.dropbox.com/oauth2/authorize', redirectUri: 'r' });
    const opened = vi.spyOn(window, 'open').mockReturnValue(null);
    try {
      await open();
      fireEvent.click(screen.getByRole('button', { name: /^Dropbox/ }));
      fireEvent.change(screen.getByPlaceholderText('someone@example.com'), {
        target: { value: 'owner@example.invalid' },
      });
      const button = screen.getByRole('button', { name: /Connect with Dropbox/ });
      expect(button).toBeDisabled();
      expect(reasonUnder(button)).toHaveTextContent('Enter the App key and App secret first');
      // No fold: the pair is required here, so it is in plain view.
      expect(screen.queryByText('Use your own Dropbox app')).toBeNull();
      expect(screen.getByLabelText(/App key/).closest('details')).toBeNull();
      fireEvent.change(screen.getByLabelText(/App key/), { target: { value: 'dbx-app-key' } });
      // Half a pair is still no pair (ADR-0041).
      expect(button).toBeDisabled();
      fireEvent.change(screen.getByPlaceholderText('••••••••'), { target: { value: 'dbx-app-secret' } });
      expect(button).toBeEnabled();
      fireEvent.click(button);
      await waitFor(() => expect(dropboxAuthorize).toHaveBeenCalled());
      expect(dropboxAuthorize.mock.calls[0]![0]).toEqual({
        locale: 'en',
        account: 'owner@example.invalid',
        clientId: 'dbx-app-key',
        clientSecret: 'dbx-app-secret',
      });
    } finally {
      opened.mockRestore();
    }
  });

  it('waits for the account address before offering the consent (the owner’s walk, 2026-09-02)', async () => {
    // The consent saves and tests in one go, and the save needs the address:
    // pressed before it was typed, the door answered "Still needed: username"
    // to a form whose button had just said yes.
    providerClients.mockResolvedValue({ google: 'connection', dropbox: 'deployment', microsoft: 'connection' });
    await open();
    fireEvent.click(screen.getByRole('button', { name: /^Dropbox/ }));
    const button = await screen.findByRole('button', { name: /Connect with Dropbox/ });
    // Until the deployment's answer arrives the form asks for its own app's
    // pair; one turn of the event loop is not always enough for it on a busy
    // runner (CI, 2026-10-17), so wait for the reason this test is about.
    await waitFor(() => expect(reasonUnder(button)).toHaveTextContent('Fill in the username first'));
    expect(button).toBeDisabled();
    fireEvent.change(screen.getByPlaceholderText('someone@example.com'), {
      target: { value: 'owner@example.invalid' },
    });
    await waitFor(() => expect(button).toBeEnabled());
  });

  it('switching the side switches the cards', async () => {
    await open();
    fireEvent.click(screen.getByRole('radio', { name: 'Destinations' }));
    fireEvent.click(screen.getByRole('button', { name: 'More ways to connect' }));
    expect(screen.getByRole('button', { name: /^JMAP/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Soverin/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Gmail/ })).toBeNull();
  });

  // THE PROVIDER DIRECTORY (0106 T5; owner 2026-09-03, after finding
  // Soverin's help page by hand: "can we add the default already, like
  // servers and ports?"). A named provider's card pre-fills what its help
  // page publishes; the boxes stay boxes, and what is sent is what they hold.
  it('the Soverin card pre-fills its published servers and ports, says so, and sends what the boxes hold', async () => {
    add.mockResolvedValue({ ok: true, id: 'c9', detail: 'Connected. 2 collections visible.' });
    await open();
    fireEvent.click(screen.getByRole('radio', { name: 'Destinations' }));
    fireEvent.click(screen.getByRole('button', { name: /^Soverin/ }));
    expect(screen.getByDisplayValue('caldav.soverin.net')).toBeTruthy();
    expect(screen.getByDisplayValue('443')).toBeTruthy();
    expect(screen.getByDisplayValue('imap.soverin.net')).toBeTruthy();
    expect(screen.getByDisplayValue('993')).toBeTruthy();
    // Whose settings, read when — never presented as measured.
    expect(
      screen.getByText(/Pre-filled from Soverin’s published settings, read \d{4}-\d{2}-\d{2}\./),
    ).toBeTruthy();
    // A typed value wins over the pre-filled one, and the untouched
    // defaults travel exactly as they were shown.
    fireEvent.change(screen.getByDisplayValue('caldav.soverin.net'), {
      target: { value: 'dav.mine.example' },
    });
    fireEvent.change(screen.getByLabelText(STRINGS.en['connections.name']), {
      target: { value: 'My Soverin' },
    });
    fireEvent.change(screen.getByPlaceholderText('someone@example.com'), {
      target: { value: 'owner@example.invalid' },
    });
    fireEvent.change(screen.getByPlaceholderText('••••••••'), {
      target: { value: 'app-password' },
    });
    const button = screen.getByRole('button', { name: /Add and test/ });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    await waitFor(() => expect(add).toHaveBeenCalled());
    expect(add.mock.calls[0]![0]).toMatchObject({
      role: 'target',
      type: 'soverin',
      values: {
        host: 'dav.mine.example',
        port: '443',
        mailHost: 'imap.soverin.net',
        mailPort: '993',
        username: 'owner@example.invalid',
        password: 'app-password',
      },
    });
  });

  it('a protocol card fills in its usual port and nothing else — "CardDAV" names no provider — and a pick after Soverin keeps none of Soverin', async () => {
    // The owner, 2026-10-04 (0153's *not carried over*, "B"): the wizard
    // filled in 993 and 443, and its retirement had left the box empty.
    await open();
    fireEvent.click(screen.getByRole('button', { name: /^Another mail provider/ }));
    expect(screen.getByLabelText(/^Port/)).toHaveValue(993);
    fireEvent.click(screen.getByRole('radio', { name: 'Destinations' }));
    fireEvent.click(screen.getByRole('button', { name: 'More ways to connect' }));
    fireEvent.click(screen.getByRole('button', { name: /^JMAP/ }));
    expect(screen.getByLabelText(/^Port/)).toHaveValue(443);
    expect(screen.getByLabelText(/^Host/)).toHaveValue('');
    expect(screen.queryByText(/Pre-filled from/)).toBeNull();
    // A picked card stands alone: the list comes back for the next one.
    const another = () => fireEvent.click(screen.getByRole('button', { name: 'Choose another provider' }));
    another();
    fireEvent.click(screen.getByRole('button', { name: /^IMAP/ }));
    expect(screen.getByLabelText(/^Port/)).toHaveValue(993);
    another();
    fireEvent.click(screen.getByRole('button', { name: /^Soverin/ }));
    expect(screen.getByDisplayValue('caldav.soverin.net')).toBeTruthy();
    another();
    fireEvent.click(screen.getByRole('button', { name: /^CardDAV/ }));
    expect(screen.queryByDisplayValue('caldav.soverin.net')).toBeNull();
    expect(screen.queryByDisplayValue('imap.soverin.net')).toBeNull();
    expect(screen.getByLabelText(/^Port/)).toHaveValue(443);
    expect(screen.queryByText(/Pre-filled from/)).toBeNull();
  });
});

/**
 * THE FIELDS COME RIGHT UNDER THE PICK, AND A NEW ACCOUNT STARTS WITH NO
 * NAME (the owner, 2026-12-24).
 *
 * Two remarks from adding accounts on a phone. *"It is weird to select a
 * provider, and find the fields to fill in way at the bottom"*: the form was
 * drawn under the whole list of cards, some fifteen of them one under the
 * other. And *"when adding Microsoft, then Cirrux, and still seeing that
 * Microsoft name"*: the name box kept what the account before it was called,
 * across a pick of another card, the other side, and the next opening.
 *
 * The chooser's own half (the picked card alone, and where the page and the
 * focus go) is pinned beside it, in `a-state-said-in-words`; a phone's window
 * is the browser suite's. Here: the page draws its form with the list folded
 * away, what is typed is one account's, and the name is the person's to
 * give, not to owe: its box carries no asterisk, and the button waited for it.
 */
describe('the fields come right under the pick, and a new account starts with no name (owner 2026-12-24)', () => {
  const open = async () => {
    list.mockResolvedValue([]);
    renderPage();
    fireEvent.click(await screen.findByText('Add an account'));
  };
  const cards = () => document.querySelectorAll('button[data-card]');
  const nameBox = () => screen.getByLabelText<HTMLInputElement>(STRINGS.en['connections.name']);
  const another = () => fireEvent.click(screen.getByRole('button', { name: 'Choose another provider' }));
  const typeAccount = () => {
    fireEvent.change(screen.getByPlaceholderText('someone@example.com'), { target: { value: ' owner@example.invalid ' } });
    fireEvent.change(screen.getByPlaceholderText('••••••••'), { target: { value: 'app-password' } });
  };

  it('a pick folds the list away: the picked card, the way back to the list, and then its fields', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'More ways to connect' }));
    const before = cards().length;
    expect(before).toBeGreaterThan(10);
    fireEvent.click(screen.getByRole('button', { name: /^File server \(WebDAV\)/ }));

    expect(cards(), 'cards are still drawn between the pick and its fields').toHaveLength(0);
    const chosen = screen.getByRole('group', { name: 'Chosen: File server (WebDAV)' });
    expect(chosen.compareDocumentPosition(nameBox()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText('Choose a provider above.')).toBeNull();

    another();
    expect(cards()).toHaveLength(before);
    expect(screen.queryByLabelText(STRINGS.en['connections.name'])).toBeNull();
    expect(screen.getByText('Choose a provider above.')).toBeTruthy();
  });

  it('a name typed for one card is gone at the next pick, and on the other side', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: /^Another mail provider/ }));
    fireEvent.change(nameBox(), { target: { value: 'Work mail' } });
    another();
    fireEvent.click(screen.getByRole('button', { name: 'More ways to connect' }));
    fireEvent.click(screen.getByRole('button', { name: /^Calendar server \(CalDAV\)/ }));
    expect(nameBox().value, 'the name of the card before').toBe('');

    fireEvent.change(nameBox(), { target: { value: 'Work calendar' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Destinations' }));
    fireEvent.click(screen.getByRole('button', { name: /^Soverin/ }));
    expect(nameBox().value, 'the name from the other side').toBe('');
  });

  it('a Cancel keeps what was typed, for the same card; once the account is added, the next opening starts with nothing', async () => {
    add.mockResolvedValue({ ok: true, id: 'c9', detail: 'Connected. 2 collections visible.' });
    await open();
    fireEvent.click(screen.getByRole('radio', { name: 'Destinations' }));
    fireEvent.click(screen.getByRole('button', { name: /^Soverin/ }));
    fireEvent.change(nameBox(), { target: { value: 'My Soverin' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add an account' }));
    expect(screen.getByRole('group', { name: 'Chosen: Soverin' })).toBeTruthy();
    expect(nameBox().value, 'a Cancel lost what was typed').toBe('My Soverin');

    typeAccount();
    fireEvent.click(screen.getByRole('button', { name: /Add and test/ }));
    fireEvent.click(await screen.findByRole('button', { name: /^Close$/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Add an account' }));
    // The owner's own case: one account added, then another of another
    // provider, "and still seeing that" first one's name.
    expect(screen.queryByRole('group', { name: /^Chosen: / }), 'the form opens on the account that was added').toBeNull();
    expect(cards(), 'the list of destinations is not drawn').toHaveLength(5);
    fireEvent.click(screen.getByRole('button', { name: /^Cirrux/ }));
    expect(nameBox().value, 'the name of the account added before').toBe('');
  });

  it('a second account begun on the form of one just added, and cancelled, keeps what was typed for it', async () => {
    add.mockResolvedValue({ ok: true, id: 'c9', detail: 'Connected. 2 collections visible.' });
    await open();
    fireEvent.click(screen.getByRole('radio', { name: 'Destinations' }));
    fireEvent.click(screen.getByRole('button', { name: /^Soverin/ }));
    typeAccount();
    fireEvent.click(screen.getByRole('button', { name: /Add and test/ }));
    await screen.findByRole('button', { name: /^Close$/ });
    // Not closed: straight on to the next one.
    another();
    fireEvent.click(screen.getByRole('button', { name: 'More ways to connect' }));
    fireEvent.click(screen.getByRole('button', { name: /^JMAP/ }));
    fireEvent.change(nameBox(), { target: { value: 'Second' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Add an account' }));
    expect(screen.getByRole('group', { name: 'Chosen: JMAP' })).toBeTruthy();
    expect(nameBox().value, 'the account added before it ended this one’s form').toBe('Second');
  });

  it('the name may be left empty: the box says what the account will be called, and it is added as that', async () => {
    add.mockResolvedValue({ ok: true, id: 'c9', detail: 'Connected. 2 collections visible.' });
    await open();
    fireEvent.click(screen.getByRole('radio', { name: 'Destinations' }));
    fireEvent.click(screen.getByRole('button', { name: /^Soverin/ }));
    const button = screen.getByRole('button', { name: /Add and test/ });
    expect(button, 'the button waits for a name the form does not mark as required').toBeEnabled();
    // Its provider's name until it has an address, then the address.
    expect(nameBox().placeholder).toBe('Soverin');
    typeAccount();
    expect(nameBox().placeholder).toBe('owner@example.invalid');
    fireEvent.click(button);
    await waitFor(() => expect(add).toHaveBeenCalled());
    expect(add.mock.calls[0]![0]).toMatchObject({ role: 'target', type: 'soverin', displayName: 'owner@example.invalid' });
    // The box still holds nothing: what was sent is not typed into it for the person.
    expect(nameBox().value).toBe('');
  });

  it('a typed name wins over the address, and with neither the account is called after its provider', async () => {
    add.mockResolvedValue({ ok: true, id: 'c9', detail: 'Connected. 2 collections visible.' });
    await open();
    fireEvent.click(screen.getByRole('radio', { name: 'Destinations' }));
    fireEvent.click(screen.getByRole('button', { name: /^Soverin/ }));
    fireEvent.click(screen.getByRole('button', { name: /Add and test/ }));
    await waitFor(() => expect(add).toHaveBeenCalledTimes(1));
    expect(add.mock.calls[0]![0]).toMatchObject({ displayName: 'Soverin' });

    another();
    fireEvent.click(screen.getByRole('button', { name: /^Soverin/ }));
    typeAccount();
    fireEvent.change(nameBox(), { target: { value: '  Home  ' } });
    fireEvent.click(screen.getByRole('button', { name: /Add and test/ }));
    await waitFor(() => expect(add).toHaveBeenCalledTimes(2));
    expect(add.mock.calls[1]![0]).toMatchObject({ displayName: 'Home' });
  });
});

describe('the card says WHAT, and the Test panel says HOW MUCH (owner 2026-09-07)', () => {
  /**
   * The owner, reading five live cards: *"I'm thinking of leaving out the
   * default depiction of the measures, because we do that ad hoc when
   * pressing Test, and during preflight we also do the measures more
   * precisely… if one wants to know a bit more, they press Test or look at
   * the preflight."*
   *
   * Three surfaces measure the same account and the CARD IS THE WORST OF
   * THEM: its figures are from whenever Test was last pressed — his Google
   * card read *43,377 messages ≈ 12.7 GB* beside a `4 days ago` that is the
   * connection's CREATION date, not the measurement's — while Test
   * re-measures on the spot and the preflight counts every collection for the
   * decision that actually needs a number. A stale figure with no visible age
   * is read as current, and somebody sizing a migration from it is using the
   * least accurate number the product has.
   *
   * ## Why this file, and why it did not exist before
   *
   * Removing the line broke NOTHING. Ninety-nine tests passed over a card
   * that had just lost a line it had rendered since 2026-09-02, because every
   * assertion about `Found:` was pointed at a Test RESULT and none at the
   * stored record. A surface nothing asserts about is a surface that can be
   * changed by accident — and "the card is quiet" is exactly the kind of
   * property that regresses by somebody adding one useful-looking line.
   *
   * So the pair is asserted together: absent on the card, present on the
   * panel, from the same record in the same test.
   */
  const measured = {
    domains: {
      mail: {
        answer: 'yes' as const,
        detail: 'x',
        count: 28,
        unit: 'folder' as const,
        volume: { items: 43_377, bytes: 13_600_000_000, estimated: true },
      },
      calendar: { answer: 'yes' as const, detail: 'x', count: 5, unit: 'calendar' as const },
    },
  };

  it('the card names the faces and shows no quantities at all', async () => {
    list.mockResolvedValue([conn({ kind: 'google', role: 'source', qualification: measured })]);
    renderPage();

    expect(await screen.findByText('Carries: Email · Calendar')).toBeTruthy();
    // Not "no Found: lead" — no NUMBER. A card that dropped the lead and kept
    // the figures would pass a lead-only check and fail the owner's ask.
    expect(screen.queryByText(/Found:/)).toBeNull();
    expect(screen.queryByText(/43,377/)).toBeNull();
    expect(screen.queryByText(/28 folders/)).toBeNull();
    expect(screen.queryByText(/12\.7 GB|GB/)).toBeNull();
  });

  it('and pressing Test answers with them, which is where they are fresh', async () => {
    list.mockResolvedValue([conn({ kind: 'google', role: 'source', qualification: measured })]);
    testConnection.mockResolvedValue({
      ok: true,
      detail: 'Connected. 5 calendars visible.',
      qualification: measured,
    });
    renderPage();

    fireEvent.click(await screen.findByText('Test'));

    expect(await screen.findByText(/Found: Email 28 folders, 43,377 messages/)).toBeTruthy();
  });

  it('a failed measure is silent on the card and speaks in the panel', async () => {
    // The owner's Google card carried five lines of raw CardDAV JSON to say a
    // COUNT was missing. With no counts on the card there is nothing for that
    // sentence to footnote; in the panel, beside the numbers, it is the whole
    // point. One record, two surfaces, two different right answers.
    const halfMeasured = {
      domains: {
        mail: { answer: 'yes' as const, detail: 'x', count: 28, unit: 'folder' as const },
        contact: {
          answer: 'yes' as const,
          detail: 'x',
          count: 1,
          unit: 'addressBook' as const,
          volume: { failed: 'addressbook-query REPORT failed with status 400' },
        },
      },
    };
    list.mockResolvedValue([conn({ kind: 'google', role: 'source', qualification: halfMeasured })]);
    testConnection.mockResolvedValue({ ok: true, detail: 'Connected.', qualification: halfMeasured });
    renderPage();

    expect(await screen.findByText('Carries: Email · Contacts')).toBeTruthy();
    expect(screen.queryByText(/addressbook-query/)).toBeNull();

    fireEvent.click(screen.getByText('Test'));

    expect(await screen.findByText(/Contacts — not measured: addressbook-query/)).toBeTruthy();
  });

  it('the card re-reads itself after a Test, so it cannot contradict the panel', async () => {
    // `POST /:id/test` stores what it measured. Nothing refetched the list, so
    // the card kept showing the record from page load while the panel beneath
    // it showed the new one — which the owner read as the Test not having
    // saved, and asked whether he should delete the connections and start
    // again. (He should not: those rows are used by migrations, and
    // `mailbox.connection_id` cascades on delete.)
    const before = { domains: { mail: { answer: 'yes' as const, detail: 'x' } } };
    const after = {
      domains: {
        mail: { answer: 'yes' as const, detail: 'x' },
        calendar: { answer: 'yes' as const, detail: 'x' },
      },
    };
    list
      .mockResolvedValueOnce([conn({ kind: 'google', role: 'source', qualification: before })])
      .mockResolvedValue([conn({ kind: 'google', role: 'source', qualification: after })]);
    testConnection.mockResolvedValue({ ok: true, detail: 'Connected.', qualification: after });
    renderPage();

    expect(await screen.findByText('Carries: Email')).toBeTruthy();

    fireEvent.click(screen.getByText('Test'));

    // The CARD, not the panel: the panel would say this from its own result
    // even with no refetch at all.
    await waitFor(() => {
      expect(screen.getAllByText('Carries: Email · Calendar').length).toBeGreaterThan(1);
    });
  });

  it('but a face the person can act on still speaks on the card', async () => {
    // The line that must NOT be swept up with the quantities: a `refused`
    // face's sentence is the remedy, and it is on the card precisely because
    // a phone has no hover and pressing Test to discover why something is
    // broken is a step too many.
    const refused = {
      domains: {
        mail: { answer: 'yes' as const, detail: 'x', count: 28, unit: 'folder' as const },
        contact: {
          answer: 'unknown' as const,
          reason: 'refused' as const,
          detail: 'Enable the Contacts CardDAV API for this project.',
        },
      },
    };
    list.mockResolvedValue([conn({ kind: 'google', role: 'source', qualification: refused })]);
    renderPage();

    expect(await screen.findByText(/Contacts: Enable the Contacts CardDAV API/)).toBeTruthy();
  });
});

describe('why a face is `?` is on screen, not in a hover (owner 2026-09-02)', () => {
  const REFUSAL =
    'The grant carries https://www.googleapis.com/auth/carddav, but the face did not answer: ' +
    'PROPFIND failed with status 403: accessNotConfigured — Google Contacts CardDAV API has not ' +
    'been used in project 123 before or it is disabled. Enable it by visiting ' +
    'https://console.developers.google.com/apis/api/carddav.googleapis.com/overview?project=123 then retry.';
  const qualification = {
    domains: {
      mail: { answer: 'yes' as const, detail: '29 folders visible.', count: 29, unit: 'folder' as const },
      calendar: { answer: 'yes' as const, detail: '5 calendars visible.', count: 5, unit: 'calendar' as const },
      // `refused` — we asked, Google said no, and the sentence IS the remedy.
    // That is the one unmeasured state the card still says out loud.
    contact: { answer: 'unknown' as const, reason: 'refused' as const, detail: REFUSAL },
      file: { answer: 'yes' as const, detail: '3 folders visible.', count: 3, unit: 'folder' as const },
    },
  };

  it('the test panel shows the sentence behind the `?` — the owner read "Contacts ?" on a phone and could not learn which switch to flip', async () => {
    list.mockResolvedValue([conn({ kind: 'google', role: 'source' })]);
    testConnection.mockResolvedValue({
      ok: true,
      detail: 'Connected. 5 calendars visible.',
      outcome: { code: 'connected', count: 5, unit: 'calendar' },
      qualification,
    });
    renderPage();

    fireEvent.click(await screen.findByText('Test'));

    // The carry line names the faces that answered — Contacts is not among
    // them and is no longer marked as absent (2026-09-07).
    expect(await screen.findByText('Carries: Email · Calendar · Files')).toBeTruthy();
    // …and the quantities live together on their own line.
    expect(screen.getByText(/Found: Email 29 folders · Calendar 5 calendars · Files 3 folders/)).toBeTruthy();
    // The sentence a person can act on is still on screen, not in a hover.
    expect(screen.getByText(/^Contacts: .*Google Contacts CardDAV API has not been used/)).toBeTruthy();
  });

  it('the card shows it too, without pressing Test — the stored record is what a phone opens first', async () => {
    list.mockResolvedValue([conn({ kind: 'google', role: 'source', qualification })]);
    renderPage();

    expect(await screen.findByText(/^Contacts: .*carddav\.googleapis\.com/)).toBeTruthy();
  });
});

describe('the measured-volume line (2026-09-02)', () => {
  it('the test panel says how much each reached face holds, beside what it can carry', async () => {
    list.mockResolvedValue([conn({ kind: 'google', role: 'source' })]);
    testConnection.mockResolvedValue({
      ok: true,
      detail: 'Connected. 5 calendars visible.',
      qualification: {
        domains: {
          mail: { answer: 'yes', detail: 'x', count: 29, unit: 'folder', volume: { items: 12400, bytes: 3_400_000_000, estimated: true } },
          calendar: { answer: 'yes', detail: 'x', count: 5, unit: 'calendar' },
          contact: { answer: 'yes', detail: 'x', count: 1, unit: 'addressBook', volume: { items: 412 } },
          file: { answer: 'yes', detail: 'x', count: 6, unit: 'folder', volume: { bytes: 1_900_000_000, nativeFilesExcluded: true } },
        },
      },
    });
    renderPage();

    fireEvent.click(await screen.findByText('Test'));

    // Collections and volume together, per face, on one line (2026-09-07):
    // the collection count used to sit on the capability line as evidence
    // that the tick was real, and read on screen as a quantity among
    // quantities that were somewhere else.
    expect(await screen.findByText(/Found: Email 29 folders, 12,400 messages, ≈ 3.2 GB/)).toBeTruthy();
    expect(screen.getByText(/Contacts 1 address book, 412 cards/)).toBeTruthy();
    expect(screen.getByText(/Files 6 folders, 1.8 GB, \(Docs, Sheets and Slides not counted\)/)).toBeTruthy();
    // And the capability line is still its own line — names only.
    expect(screen.getByText('Carries: Email · Calendar · Contacts · Files')).toBeTruthy();
  });
});

describe('what is standing against a connection (workplan 0094 T5)', () => {
  const twoHoursAgo = () => new Date(Date.now() - 2 * 3600 * 1000).toISOString();

  it('names the migration, when and which faces stopped, the remedy, and Test as the way to tell the side', async () => {
    // A pass failed since the last Test. `status` still says `connected`
    // (that is what the last Test found) and the line says what happened
    // since — both true, side by side.
    list.mockResolvedValue([
      conn({
        standingFailures: [
          {
            mappingId: 'm1',
            mappingName: 'Acme mail',
            category: 'auth_expired',
            domains: ['email', 'calendar'],
            asOf: twoHoursAgo(),
          },
        ],
      }),
    ]);
    renderPage();

    const name = await screen.findByText('Acme mail');
    // The migration's own page is one click away — that is where the prose is.
    expect(name.closest('a')?.getAttribute('href')).toBe('/mappings/m1');
    expect(screen.getByText(/Migration/)).toBeTruthy();
    expect(screen.getByText(/stopped .*\(Email, Calendar\):/)).toBeTruthy();
    // The remedy, said for THIS row: the button it shows, and no trip to "the
    // Accounts page" somebody is already on (UX sweep 2026-10-17).
    expect(
      screen.getByText(/The connection to this account has expired\. Press Replace credentials on this row\. The migration then carries on/),
    ).toBeTruthy();
    expect(screen.queryByText(/On the Accounts page/)).toBeNull();
    // And, because the category does not say which of the two sides failed:
    expect(screen.getByText(/Test this one to find out/)).toBeTruthy();
    // The remedy is beside the line.
    expect(screen.getByText('Replace credentials')).toBeTruthy();
  });

  /**
   * THE ROW'S OWN BUTTON, NOT BOTH (UX sweep 2026-10-17). `failure.authExpired`
   * names Reconnect AND Replace credentials because it sends somebody to this
   * page from elsewhere and cannot know the row (0140 T2 (b)). On the row
   * itself the button is known, so the line names the one beside it, in a
   * size a phone can read.
   */
  it('an expired consent row names Reconnect, its own button, and nothing else', async () => {
    list.mockResolvedValue([
      conn({
        kind: 'google',
        displayName: 'Anna Google',
        standingFailures: [
          { mappingId: 'm1', mappingName: 'Acme mail', category: 'auth_expired', domains: ['email'], asOf: twoHoursAgo() },
        ],
      }),
    ]);
    renderPage();

    const line = (await screen.findByText('Acme mail')).closest('span');
    expect(line?.textContent).toMatch(
      /The connection to this account has expired\. Press Reconnect on this row\. The migration then carries on/,
    );
    expect(line?.textContent).not.toContain('Replace credentials');
    expect(line?.textContent).not.toContain('Accounts page');
    expect(line?.className).toContain('text-sm');
    expect(line?.className).not.toContain('text-xs');
  });

  it('in Dutch, a password row names Inloggegevens vervangen', async () => {
    globalThis.localStorage.setItem('ownpace.locale', 'nl');
    try {
      list.mockResolvedValue([
        conn({
          standingFailures: [
            { mappingId: 'm1', mappingName: 'Acme mail', category: 'auth_expired', domains: ['email'], asOf: twoHoursAgo() },
          ],
        }),
      ]);
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      render(
        <LocaleProvider>
          <QueryClientProvider client={client}>
            <MemoryRouter>
              <Connections />
            </MemoryRouter>
          </QueryClientProvider>
        </LocaleProvider>,
      );
      const line = (await screen.findByText('Acme mail')).closest('span');
      expect(line?.textContent).toContain(
        'De verbinding met dit account is verlopen. Druk hier op Inloggegevens vervangen. De migratie gaat dan verder',
      );
    } finally {
      globalThis.localStorage.removeItem('ownpace.locale');
    }
  });

  /**
   * AN ACCOUNT ITS PERSON SIGNED IN TO (workplan 0189 T2). Its row has no
   * *Reconnect*: the sign-in is theirs, given through their link. The line
   * named that button all the same, and a member sent here by a card that said
   * *Needs you* looked for it.
   */
  it('a row its person signed in to names no button it does not have: a new link, on their page', async () => {
    list.mockResolvedValue([
      conn({
        kind: 'google',
        displayName: 'Anna Google',
        signInOnMigrations: true,
        connectedBy: { personId: 'p-anna', name: 'Anna' },
        standingFailures: [
          { mappingId: 'm1', mappingName: 'Acme mail', category: 'auth_expired', domains: ['email'], asOf: twoHoursAgo(), side: 'source' },
        ],
      }),
    ]);
    renderPage();

    const line = (await screen.findByText('Acme mail')).closest('span')!;
    expect(line.textContent).toContain(
      'The sign-in to this account has ended. Tell Anna to open their own link and sign in again there. If that does not work, make them a new link. After they sign in, the migration carries on where it stopped, and nothing is lost.',
    );
    expect(line.textContent).not.toContain('Press Reconnect');
    expect(screen.queryByRole('button', { name: 'Reconnect' })).toBeNull();
    expect(within(line).getByRole('link', { name: 'The link for Anna' })).toHaveAttribute(
      'href',
      '/people/p-anna#for-them',
    );
  });

  it('in Dutch: de eigen link vraagt er opnieuw om', async () => {
    globalThis.localStorage.setItem('ownpace.locale', 'nl');
    try {
      list.mockResolvedValue([
        conn({
          kind: 'google',
          displayName: 'Anna Google',
          signInOnMigrations: true,
          connectedBy: { personId: 'p-anna', name: 'Anna' },
          standingFailures: [
            { mappingId: 'm1', mappingName: 'Acme mail', category: 'auth_expired', domains: ['email'], asOf: twoHoursAgo(), side: 'source' },
          ],
        }),
      ]);
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      render(
        <LocaleProvider>
          <QueryClientProvider client={client}>
            <MemoryRouter>
              <Connections />
            </MemoryRouter>
          </QueryClientProvider>
        </LocaleProvider>,
      );
      const line = (await screen.findByText('Acme mail')).closest('span')!;
      expect(line.textContent).toContain(
        'De aanmelding bij dit account is beëindigd. Vertel Anna dat de eigen link weer open moet. Daar meldt Anna zich opnieuw aan. Lukt dat niet, maak dan een nieuwe link voor Anna. Na het aanmelden gaat de migratie verder waar die was gebleven. Er gaat niets verloren.',
      );
      expect(within(line).getByRole('link', { name: 'De link voor Anna' })).toBeInTheDocument();
    } finally {
      globalThis.localStorage.removeItem('ownpace.locale');
    }
  });

  it('an expired connection whose side the pass named says so once, without the generic tail', async () => {
    list.mockResolvedValue([
      conn({
        standingFailures: [
          {
            mappingId: 'm1',
            mappingName: 'Acme mail',
            category: 'auth_expired',
            domains: ['email'],
            asOf: twoHoursAgo(),
            side: 'source',
          },
        ],
      }),
    ]);
    renderPage();

    expect(await screen.findByText('Acme mail')).toBeInTheDocument();
    expect(screen.getByText(/The connection to this account has expired\./)).toBeInTheDocument();
    // The sentence already says it is this account: no second sentence saying so.
    expect(screen.queryByText(/Failed on this account\./)).toBeNull();
    expect(screen.queryByText(/Test this one to find out/)).toBeNull();
  });

  it('says the failure was on THIS connection when the pass named the side (second slice)', async () => {
    list.mockResolvedValue([
      conn({
        standingFailures: [
          {
            mappingId: 'm1',
            mappingName: 'Acme mail',
            // A category whose sentence names no account: the tail says which.
            category: 'unknown',
            domains: ['email'],
            asOf: twoHoursAgo(),
            side: 'source',
          },
        ],
      }),
    ]);
    renderPage();

    expect(await screen.findByText('Acme mail')).toBeInTheDocument();
    expect(screen.getByText(/Failed on this account\./)).toBeInTheDocument();
    // No guessing left, so no invitation to Test.
    expect(screen.queryByText(/Test this one to find out/)).toBeNull();
  });

  it('does not invite a Test for a failure that resolves on its own', async () => {
    list.mockResolvedValue([
      conn({
        standingFailures: [
          {
            mappingId: 'm1',
            mappingName: 'Acme files',
            category: 'rate_limited',
            domains: ['file'],
            asOf: twoHoursAgo(),
          },
        ],
      }),
    ]);
    renderPage();

    expect(await screen.findByText('Acme files')).toBeTruthy();
    expect(screen.getByText(new RegExp(STRINGS.en['failure.rateLimited'].slice(0, 40)))).toBeTruthy();
    // Its sentence says "nothing is wrong"; a tail asking for a Test would contradict it.
    expect(screen.queryByText(/Test this one to find out/)).toBeNull();
  });

  it('shows no line when nothing stands, and none from a server that predates the field', async () => {
    list.mockResolvedValue([
      conn({ standingFailures: [] }),
      conn({ id: 'c2', displayName: 'Older server' }),
    ]);
    renderPage();

    expect(await screen.findByText('Older server')).toBeTruthy();
    expect(screen.queryByText(/stopped/)).toBeNull();
    expect(screen.queryByText(/^Migration$/)).toBeNull();
  });

  it('skips a category this build has no sentence for rather than rendering nothing for it', async () => {
    list.mockResolvedValue([
      conn({
        standingFailures: [
          {
            mappingId: 'm9',
            mappingName: 'From the future',
            // A value a newer server may write; the page has no sentence for it.
            category: 'from_the_future' as never,
            domains: ['email'],
            asOf: twoHoursAgo(),
          },
        ],
      }),
    ]);
    renderPage();

    expect(await screen.findByText('Acme migration (source)')).toBeTruthy();
    expect(screen.queryByText('From the future')).toBeNull();
    expect(screen.queryByText(/stopped/)).toBeNull();
  });
});

/**
 * THE OWNER'S ENDING IS ASKED FOR IN THE PAGE'S LANGUAGE (workplan 0145 T6).
 *
 * Every consent case above runs in English, which is also the page's language
 * when nothing chose one, so a literal `locale: 'en'` at the call site would
 * pass all of them. These press the same three buttons with the page in Dutch.
 * The server records what it is sent and renders the ending in it; what it is
 * sent is this page's to get right.
 */
describe('the consent asks for its ending in the page’s language (0145 T6)', () => {
  beforeEach(() => window.localStorage.setItem('ownpace.locale', 'nl'));
  afterEach(() => window.localStorage.removeItem('ownpace.locale'));

  function renderInDutch() {
    list.mockResolvedValue([]);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <QueryClientProvider client={client}>
        <LocaleProvider>
          <MemoryRouter>
            <Connections />
          </MemoryRouter>
        </LocaleProvider>
      </QueryClientProvider>,
    );
  }

  it.each([
    { provider: 'Google', card: /^Gmail/, connect: 'account.google.connect', authorize: googleAuthorize, faces: false },
    { provider: 'Dropbox', card: /^Dropbox/, connect: 'account.dropbox.connect', authorize: dropboxAuthorize, faces: false },
    {
      provider: 'Microsoft',
      card: /^Microsoft 365[ -]account/,
      connect: 'account.microsoft.connect',
      authorize: microsoftAuthorize,
      faces: true,
    },
  ] as const)('Verbinden met $provider sends nl', async ({ card, connect, authorize, faces }) => {
    providerClients.mockResolvedValue({ google: 'deployment', dropbox: 'deployment', microsoft: 'deployment' });
    // The shared table answers the faces, as it does while the facts are on
    // their way.
    providerAccounts.mockReturnValue(new Promise(() => {}));
    authorize.mockResolvedValue({ url: 'https://provider.example/consent', redirectUri: 'r', scope: 'x' });
    const opened = vi.spyOn(window, 'open').mockReturnValue(null);
    try {
      renderInDutch();
      fireEvent.click(await screen.findByText(STRINGS.nl['connections.add']));
      fireEvent.click(screen.getByRole('button', { name: STRINGS.nl['account.moreWays'] }));
      fireEvent.click(screen.getByRole('button', { name: card }));
      // The example is Dutch on the Dutch screen (workplan 0189 T11).
      fireEvent.change(screen.getByPlaceholderText(STRINGS.nl['account.address.placeholder']), {
        target: { value: 'owner@example.invalid' },
      });
      const button = await screen.findByRole('button', { name: new RegExp(`^${STRINGS.nl[connect]}`) });
      if (faces) {
        await waitFor(() => expect(screen.getAllByRole('checkbox').length).toBeGreaterThan(0));
        fireEvent.click(screen.getAllByRole('checkbox')[0]!);
      }
      await waitFor(() => expect(button).toBeEnabled());
      fireEvent.click(button);
      await waitFor(() => expect(authorize).toHaveBeenCalled());
      expect(authorize.mock.calls[0]![0]).toMatchObject({ locale: 'nl' });
    } finally {
      opened.mockRestore();
    }
  });
});

/**
 * A TEST AT A TYPED ADDRESS, IN THE READER'S LANGUAGE (workplan 0136 T3).
 *
 * The managed API answers a Test at an address the tester typed from its
 * parts, and keeps them beside its English sentence with the reference that
 * finds the full text in its log. The card says them in Dutch to a Dutch
 * reader, the refused faces too, and the limit on tests is ours as well.
 * `apps/web/src/i18n/an-answer-a-dutch-tester-read-in-english.unit.test.ts`
 * holds every sentence; this holds that the card uses them.
 */
describe('a Test at a typed address reads in the page’s language (0136 T3)', () => {
  beforeEach(() => window.localStorage.setItem('ownpace.locale', 'nl'));
  afterEach(() => window.localStorage.removeItem('ownpace.locale'));

  function renderInDutch() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <QueryClientProvider client={client}>
        <LocaleProvider>
          <MemoryRouter>
            <Connections />
          </MemoryRouter>
        </LocaleProvider>
      </QueryClientProvider>,
    );
  }

  it('the answer and each refused face are said from their parts, with the reference', async () => {
    list.mockResolvedValue([conn({ kind: 'nextcloud', role: 'target' })]);
    const said = { kind: 'insideOurNetwork' as const, reference: '1a2b3c4d' };
    testConnection.mockResolvedValue({
      ok: false,
      reason: 'We did not connect to that address. … Reference 1a2b3c4d.',
      outcome: { code: 'insideOurNetwork' },
      said,
      qualification: {
        domains: {
          calendar: {
            answer: 'unknown',
            reason: 'refused',
            detail: 'Not measured: we did not connect to that address. … Reference 1a2b3c4d.',
            said,
          },
        },
      },
    });
    renderInDutch();

    fireEvent.click(await screen.findByText(STRINGS.nl['connections.test']));

    expect(
      await screen.findByText(/^Geen verbinding gemaakt met dat adres\. Vul een internetadres van de server in\. Referentie 1a2b3c4d\.$/),
    ).toBeTruthy();
    expect(screen.getByText(/^Agenda: Niet gemeten: geen verbinding gemaakt met dat adres\./)).toBeTruthy();
    expect(screen.queryByText(/we did not connect to that address/i)).toBeNull();
    // Nothing of what is inside this service, in either language (the owner, 2026-11-24).
    expect(screen.queryByText(/eigen netwerk|own network/)).toBeNull();
  });

  it('a refused sign-in is said plainly first, and on the data type it was refused for (2026-12-23)', async () => {
    list.mockResolvedValue([conn({ kind: 'infomaniak', role: 'target' })]);
    const said = {
      kind: 'answered' as const,
      protocol: 'dav' as const,
      status: 401,
      reference: '1a2b3c4d',
    };
    testConnection.mockResolvedValue({
      ok: false,
      reason: 'The server did not accept these sign-in details. … Reference 1a2b3c4d.',
      outcome: { code: 'providerRefused' },
      refusedLogin: true,
      said,
      qualification: {
        domains: {
          contact: { answer: 'unknown', reason: 'refused', detail: 'Not measured: …', refusedLogin: true, said },
        },
      },
    });
    renderInDutch();

    fireEvent.click(await screen.findByText(STRINGS.nl['connections.test']));

    expect(
      await screen.findByText(
        /^De server accepteerde deze inloggegevens niet\. Controleer ze en test opnieuw\. De server antwoordde 401 .* Referentie 1a2b3c4d\.$/,
      ),
    ).toBeTruthy();
    expect(
      screen.getByText(/^Contacten: Niet gemeten: de server accepteerde deze inloggegevens niet\./),
    ).toBeTruthy();
  });

  it.each([
    [
      'the limit on tests',
      'too_many_tests',
      'You have tested a lot of connections in the last hour. Wait a little, then test again.',
      STRINGS.nl['probe.tooManyTests'],
    ],
    [
      'four at once',
      'tests_under_way',
      'Four of your tests are still running. Wait until one has answered, then test again.',
      STRINGS.nl['probe.testsUnderWay'],
    ],
  ])('%s says so in Dutch, not in the server’s English', async (_what, error, message, dutch) => {
    list.mockResolvedValue([conn()]);
    testConnection.mockRejectedValue(axiosStatus(429, 'Too Many Requests', { error, message }));
    renderInDutch();

    fireEvent.click(await screen.findByText(STRINGS.nl['connections.test']));

    expect(await screen.findByText(dutch)).toBeTruthy();
    expect(screen.queryByText(message)).toBeNull();
  });
});

/**
 * BOXES A PHONE CAN FILL (workplan 0189 T11, finding F7).
 *
 * A review on a phone found the account form fighting it. An address started
 * with a capital and was corrected. A password was marked as a new one, which
 * invites a phone to make one up. Nothing showed what was typed, the red star
 * was the only sign that a box must be filled, and the Dutch screen gave an
 * English example. `CredentialInput.unit.test.tsx` holds the box itself. These
 * hold that both forms of this page draw it, in Dutch.
 */
describe('boxes a phone can fill (0189 T11)', () => {
  beforeEach(() => window.localStorage.setItem('ownpace.locale', 'nl'));
  afterEach(() => window.localStorage.removeItem('ownpace.locale'));

  function renderInDutch() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <QueryClientProvider client={client}>
        <LocaleProvider>
          <MemoryRouter>
            <Connections />
          </MemoryRouter>
        </LocaleProvider>
      </QueryClientProvider>,
    );
  }
  const labelled = (key: keyof typeof STRINGS.nl, within_: HTMLElement = document.body) =>
    within(within_).getByLabelText<HTMLInputElement>(new RegExp(`^${STRINGS.nl[key]}`));
  const noProse = (box: HTMLElement) => {
    expect(box).toHaveAttribute('autocapitalize', 'none');
    expect(box).toHaveAttribute('autocorrect', 'off');
    expect(box).toHaveAttribute('spellcheck', 'false');
  };

  it('Add an account: each box asks for its keyboard, gives a Dutch example and says that it must be filled', async () => {
    list.mockResolvedValue([]);
    renderInDutch();
    fireEvent.click(await screen.findByText(STRINGS.nl['connections.add']));
    fireEvent.click(screen.getByRole('button', { name: /^Een andere mailaanbieder/ }));

    const address = labelled('account.sourceUsername');
    expect(address).toHaveAttribute('placeholder', 'naam@voorbeeld.nl');
    expect(address).toHaveAttribute('inputmode', 'email');
    expect(address).toHaveAttribute('aria-required', 'true');
    noProse(address);

    const host = labelled('account.host');
    expect(host).toHaveAttribute('inputmode', 'url');
    expect(host).toHaveAttribute('aria-required', 'true');
    noProse(host);

    expect(labelled('account.port')).toHaveAttribute('inputmode', 'numeric');
  });

  it('Add an account: a password is never called a new one, and Tonen shows what was typed', async () => {
    list.mockResolvedValue([]);
    renderInDutch();
    fireEvent.click(await screen.findByText(STRINGS.nl['connections.add']));
    fireEvent.click(screen.getByRole('button', { name: /^Een andere mailaanbieder/ }));

    const password = labelled('account.sourcePassword');
    expect(password).toHaveAttribute('type', 'password');
    expect(password).toHaveAttribute('autocomplete', 'off');
    expect(document.querySelector('[autocomplete="new-password"]'), 'a box marked as a new password').toBeNull();
    fireEvent.change(password, { target: { value: 'abcd-efgh-ijkl' } });

    fireEvent.click(screen.getByRole('button', { name: 'Tonen' }));
    expect(password).toHaveAttribute('type', 'text');
    expect(password).toHaveValue('abcd-efgh-ijkl');
    // The label still names the box alone: the button is beside it, not in it.
    expect(password).toHaveAccessibleName(new RegExp(`^${STRINGS.nl['account.sourcePassword']}`));
    fireEvent.click(screen.getByRole('button', { name: 'Verbergen' }));
    expect(password).toHaveAttribute('type', 'password');
  });

  it('Replace credentials draws the same box', async () => {
    list.mockResolvedValue([conn({ kind: 'nextcloud', role: 'target' })]);
    renderInDutch();
    fireEvent.click(await screen.findByText(STRINGS.nl['connections.rotate']));

    const address = labelled('account.targetUsername');
    expect(address).toHaveAttribute('placeholder', 'naam@voorbeeld.nl');
    expect(address).toHaveAttribute('inputmode', 'email');
    noProse(address);

    const password = labelled('account.targetPassword');
    expect(password).toHaveAttribute('autocomplete', 'off');
    expect(document.querySelector('[autocomplete="new-password"]'), 'a box marked as a new password').toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Tonen' }));
    expect(password).toHaveAttribute('type', 'text');
  });

  it('says Show and Hide in the words a relative’s own card has', () => {
    for (const locale of ['en', 'nl'] as const) {
      expect(STRINGS[locale]['account.secret.show']).toBe(STRINGS[locale]['grant.password.show']);
      expect(STRINGS[locale]['account.secret.hide']).toBe(STRINGS[locale]['grant.password.hide']);
    }
  });
});

/**
 * THREE TRAPS ON THE ACCOUNTS PAGE (workplan 0189 T12, finding F10).
 *
 * This page holds the sign-ins a helper collected from a whole family. The
 * review found three places where one slip costs something that somebody else
 * has to give again.
 *
 * 1. **A refused test left a dead button.** A test that is refused saves the
 *    account all the same (the owner's decision of August, plan 0068, which
 *    stays). The button then said *Added*, greyed out, under a sentence that
 *    says *test again*. Nothing on the screen could.
 * 2. ***Setup steps* threw the form away.** It opened in the same tab, with a
 *    pasted password in the form it left.
 * 3. ***Delete* acted at once,** a finger's width from *Test*.
 */
describe('three traps on the Accounts page (0189 T12)', () => {
  const REFUSED = 'The server did not accept these sign-in details. Check them and test again.';
  const SAVED_NOT_WORKING = {
    en: 'Saved, but the sign-in does not work yet.',
    nl: 'Opgeslagen, maar de aanmelding werkt nog niet.',
  } as const;
  const inDutch = () => window.localStorage.setItem('ownpace.locale', 'nl');
  afterEach(() => window.localStorage.removeItem('ownpace.locale'));

  function renderIn(locale: 'en' | 'nl') {
    if (locale === 'nl') inDutch();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <QueryClientProvider client={client}>
        <LocaleProvider>
          <MemoryRouter>
            <Connections />
          </MemoryRouter>
        </LocaleProvider>
      </QueryClientProvider>,
    );
  }
  const said = (locale: 'en' | 'nl', key: keyof typeof STRINGS.en): string => STRINGS[locale][key];

  /** *Add an account* with the card for any mail provider filled in. */
  const aMailAccount = async (locale: 'en' | 'nl', password: string): Promise<void> => {
    list.mockResolvedValue([]);
    renderIn(locale);
    fireEvent.click(await screen.findByText(said(locale, 'connections.add')));
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${said(locale, 'start.from.otherMail')}`) }));
    const type = (key: keyof typeof STRINGS.en, value: string) =>
      fireEvent.change(screen.getByLabelText(new RegExp(`^${said(locale, key)}`)), { target: { value } });
    type('account.host', 'imap.example.org');
    type('account.port', '993');
    type('account.sourceUsername', 'anna@example.org');
    type('account.sourcePassword', password);
  };
  const password = (locale: 'en' | 'nl'): HTMLElement =>
    screen.getByLabelText(new RegExp(`^${said(locale, 'account.sourcePassword')}`));

  describe.each(['en', 'nl'] as const)('a test that is refused, in %s', (locale) => {
    it('says that the account is saved and does not work yet, and leaves a button that tests again', async () => {
      add.mockResolvedValue({ ok: false, id: 'c-first', reason: REFUSED });
      await aMailAccount(locale, 'the-normal-password');
      fireEvent.click(screen.getByRole('button', { name: said(locale, 'connections.addAndTest') }));

      const first = await screen.findByText(SAVED_NOT_WORKING[locale]);
      // Said first, and then why, in the one result.
      const result = first.closest('p')!.textContent ?? '';
      expect(result.startsWith(SAVED_NOT_WORKING[locale]), `the result opens with: ${result.slice(0, 60)}`).toBe(true);
      expect(result.indexOf(REFUSED), 'the reason is not said after it').toBeGreaterThan(0);
      const again = screen.getByRole('button', { name: said(locale, 'connections.testAgain') });
      expect(again).toBeEnabled();
      expect(screen.queryByRole('button', { name: said(locale, 'connections.added') }), 'a greyed-out Added').toBeNull();
    });

    it('tests again with what is in the form now, and leaves one account: the one that never worked goes first', async () => {
      add.mockResolvedValueOnce({ ok: false, id: 'c-first', reason: REFUSED }).mockResolvedValueOnce({ ok: true, id: 'c-second' });
      remove.mockResolvedValue(null);
      await aMailAccount(locale, 'the-normal-password');
      fireEvent.click(screen.getByRole('button', { name: said(locale, 'connections.addAndTest') }));
      await screen.findByText(SAVED_NOT_WORKING[locale]);

      fireEvent.change(password(locale), { target: { value: 'an-app-password' } });
      fireEvent.click(screen.getByRole('button', { name: said(locale, 'connections.testAgain') }));
      await waitFor(() => expect(add).toHaveBeenCalledTimes(2));
      expect(remove).toHaveBeenCalledTimes(1);
      expect(remove).toHaveBeenCalledWith('c-first');
      expect(remove.mock.invocationCallOrder[0]!, 'the new one was added before the old one went').toBeLessThan(
        add.mock.invocationCallOrder[1]!,
      );
      expect((add.mock.calls[1]![0] as { values: Record<string, string> }).values.password).toBe('an-app-password');

      // It works now: said, and the form is done.
      expect(await screen.findByText(new RegExp(said(locale, 'connections.ok').slice(0, 12)))).toBeVisible();
      expect(screen.queryByText(SAVED_NOT_WORKING[locale])).toBeNull();
      expect(screen.getByRole('button', { name: said(locale, 'connections.added') })).toHaveAttribute('aria-disabled', 'true');
      expect(screen.queryByRole('button', { name: said(locale, 'connections.testAgain') })).toBeNull();
    });

    it('refused a second time, it still does not work, and the button still tests again', async () => {
      add.mockResolvedValueOnce({ ok: false, id: 'c-first', reason: REFUSED }).mockResolvedValueOnce({ ok: false, id: 'c-second', reason: REFUSED });
      remove.mockResolvedValue(null);
      await aMailAccount(locale, 'the-normal-password');
      fireEvent.click(screen.getByRole('button', { name: said(locale, 'connections.addAndTest') }));
      await screen.findByText(SAVED_NOT_WORKING[locale]);
      fireEvent.change(password(locale), { target: { value: 'a-mistyped-app-password' } });
      fireEvent.click(screen.getByRole('button', { name: said(locale, 'connections.testAgain') }));
      await waitFor(() => expect(add).toHaveBeenCalledTimes(2));
      await screen.findByText(SAVED_NOT_WORKING[locale]);

      // The third try takes away the second row, not the first again.
      add.mockResolvedValueOnce({ ok: true, id: 'c-third' });
      fireEvent.change(password(locale), { target: { value: 'an-app-password' } });
      fireEvent.click(screen.getByRole('button', { name: said(locale, 'connections.testAgain') }));
      await waitFor(() => expect(add).toHaveBeenCalledTimes(3));
      expect(remove.mock.calls.map(([id]) => id)).toEqual(['c-first', 'c-second']);
    });
  });

  it('with nothing changed in the form, tests the saved account again and touches no row', async () => {
    add.mockResolvedValueOnce({ ok: false, id: 'c-first', reason: 'The server did not answer.' });
    testConnection.mockResolvedValue({ ok: true });
    await aMailAccount('en', 'an-app-password');
    fireEvent.click(screen.getByRole('button', { name: 'Add and test' }));
    await screen.findByText(SAVED_NOT_WORKING.en);
    fireEvent.click(screen.getByRole('button', { name: 'Test again' }));

    await waitFor(() => expect(testConnection).toHaveBeenCalledWith('c-first'));
    expect(add).toHaveBeenCalledTimes(1);
    expect(remove).not.toHaveBeenCalled();
    expect(await screen.findByRole('button', { name: 'Added' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByText(SAVED_NOT_WORKING.en)).toBeNull();
  });

  it('adds nothing where the account that never worked could not be taken away, and says why', async () => {
    add.mockResolvedValueOnce({ ok: false, id: 'c-first', reason: REFUSED });
    remove.mockRejectedValue(new Error('A migration uses this account.'));
    await aMailAccount('en', 'the-normal-password');
    fireEvent.click(screen.getByRole('button', { name: 'Add and test' }));
    await screen.findByText(SAVED_NOT_WORKING.en);
    fireEvent.change(password('en'), { target: { value: 'an-app-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Test again' }));

    expect(await screen.findByText(/A migration uses this account\./)).toBeVisible();
    expect(add, 'a second account was added beside the first').toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Test again' })).toBeEnabled();
  });

  describe('an account with a sign-in at the provider', () => {
    /** Gmail, signed in to: the sign-in lands, and the page saves and tests it at once. */
    const aSignInLands = async (token: string): Promise<void> => {
      googleAuthorize.mockResolvedValue({ url: 'https://accounts.google.com/o/oauth2/v2/auth?state=s', redirectUri: 'r' });
      const connect = await screen.findByRole('button', { name: STRINGS.en['account.google.connect'] });
      await waitFor(() => expect(connect).toBeEnabled());
      const before = googleAuthorize.mock.calls.length;
      fireEvent.click(connect);
      await waitFor(() => expect(googleAuthorize).toHaveBeenCalledTimes(before + 1));
      await act(async () => {
        window.dispatchEvent(
          new MessageEvent('message', {
            origin: window.location.origin,
            data: { type: 'ownpace-google-consent', state: 's', refreshToken: token, same: true, named: 'anna@gmail.com' },
          }),
        );
      });
    };
    const gmail = async (): Promise<void> => {
      providerClients.mockResolvedValue({ google: 'deployment', dropbox: 'deployment', microsoft: 'deployment' });
      list.mockResolvedValue([]);
      vi.spyOn(window, 'open').mockReturnValue({ closed: false, location: { href: '' }, close: () => undefined } as unknown as Window);
      renderIn('en');
      fireEvent.click(await screen.findByText('Add an account'));
      fireEvent.click(screen.getByRole('button', { name: 'More ways to connect' }));
      fireEvent.click(screen.getByRole('button', { name: /^Gmail/ }));
      fireEvent.change(screen.getByLabelText(/^Username/), { target: { value: 'anna@gmail.com' } });
    };
    afterEach(() => vi.restoreAllMocks());

    it('tests again on the account that is saved, and never takes it away: that would withdraw the sign-in at the provider', async () => {
      add.mockResolvedValue({ ok: false, id: 'c-gmail', reason: 'Gmail’s API is not switched on.' });
      testConnection.mockResolvedValue({ ok: true });
      await gmail();
      await aSignInLands('1//first');
      await screen.findByText(SAVED_NOT_WORKING.en);

      fireEvent.click(screen.getByRole('button', { name: 'Test again' }));
      await waitFor(() => expect(testConnection).toHaveBeenCalledWith('c-gmail'));
      expect(remove).not.toHaveBeenCalled();
      expect(add).toHaveBeenCalledTimes(1);
      expect(await screen.findByRole('button', { name: 'Added' })).toHaveAttribute('aria-disabled', 'true');
    });

    it('a new sign-in for an account that does not work yet replaces the saved one in place', async () => {
      add.mockResolvedValue({ ok: false, id: 'c-gmail', reason: 'Gmail’s API is not switched on.' });
      // Refused again, so nothing is stored, and then accepted.
      rotate.mockResolvedValueOnce({ ok: false, rotated: false, reason: 'Still not.' }).mockResolvedValueOnce({ ok: true, rotated: true });
      await gmail();
      await aSignInLands('1//first');
      await screen.findByText(SAVED_NOT_WORKING.en);

      await aSignInLands('1//second');
      await waitFor(() => expect(rotate).toHaveBeenCalledTimes(1));
      expect(rotate.mock.calls[0]![0]).toBe('c-gmail');
      expect(rotate.mock.calls[0]![1]).toMatchObject({ username: 'anna@gmail.com', refreshToken: '1//second' });
      await screen.findByText(/Still not\./);

      // The row still holds the first sign-in, so the form's second one is sent again, not tested as if stored.
      fireEvent.click(screen.getByRole('button', { name: 'Test again' }));
      await waitFor(() => expect(rotate).toHaveBeenCalledTimes(2));
      expect(rotate.mock.calls[1]![1]).toMatchObject({ refreshToken: '1//second' });
      expect(testConnection).not.toHaveBeenCalled();
      expect(remove).not.toHaveBeenCalled();
      expect(add).toHaveBeenCalledTimes(1);
      expect(await screen.findByRole('button', { name: 'Added' })).toHaveAttribute('aria-disabled', 'true');
    });

    it('a second sign-in goes to the account that is saved, and adds no second one', async () => {
      add.mockResolvedValue({ ok: true, id: 'c-gmail' });
      rotate.mockResolvedValue({ ok: true, rotated: true });
      await gmail();
      await aSignInLands('1//first');
      await waitFor(() => expect(add).toHaveBeenCalledTimes(1));
      await screen.findByRole('button', { name: 'Added' });

      await aSignInLands('1//second');
      await waitFor(() => expect(rotate).toHaveBeenCalledTimes(1));
      expect(rotate.mock.calls[0]![0]).toBe('c-gmail');
      expect(rotate.mock.calls[0]![1]).toMatchObject({ refreshToken: '1//second' });
      expect(add, 'the second sign-in was stored as a second account').toHaveBeenCalledTimes(1);
    });
  });

  it('opens *Setup steps* in a tab of its own, so what is typed stays', async () => {
    await aMailAccount('en', 'an-app-password');
    const steps = screen.getByRole('link', { name: 'Setup steps' });
    expect(steps).toHaveAttribute('target', '_blank');
    expect(steps.getAttribute('rel')).toContain('noreferrer');
    expect(steps).toHaveAttribute('href', '/setup/source/imap');
  });

  describe.each(['en', 'nl'] as const)('Delete, in %s', (locale) => {
    const QUESTION = {
      en: 'Delete Acme migration (source)? The saved sign-in is deleted here, and its access at the provider is revoked where that is possible.',
      nl: 'Acme migration (source) verwijderen? De opgeslagen aanmelding wordt hier verwijderd, en de toegang bij de aanbieder wordt ingetrokken waar dat kan.',
    } as const;
    const open = async (): Promise<HTMLElement> => {
      list.mockResolvedValue([conn({ usedByMigrations: 0 })]);
      remove.mockResolvedValue(null);
      renderIn(locale);
      const del = await screen.findByRole('button', { name: said(locale, 'connections.delete') });
      fireEvent.click(del);
      return del;
    };

    it('asks first, and deletes nothing until the answer is yes', async () => {
      await open();
      const question = screen.getByRole('group', { name: QUESTION[locale] });
      expect(remove).not.toHaveBeenCalled();
      const no = within(question).getByRole('button', { name: said(locale, 'connections.delete.no') });
      const yes = within(question).getByRole('button', { name: said(locale, 'connections.delete.yes') });
      // Two answers of one size, the safe one first and holding the focus.
      expect(no.className).toBe(yes.className);
      expect(no.compareDocumentPosition(yes) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
      expect(no).toHaveFocus();

      fireEvent.click(yes);
      await waitFor(() => expect(remove).toHaveBeenCalledWith('c1'));
      expect(remove).toHaveBeenCalledTimes(1);
    });

    it('a no leaves the account as it is, and gives the focus back to Delete', async () => {
      const del = await open();
      fireEvent.click(screen.getByRole('button', { name: said(locale, 'connections.delete.no') }));
      expect(screen.queryByRole('group', { name: QUESTION[locale] })).toBeNull();
      expect(remove).not.toHaveBeenCalled();
      expect(del).toHaveFocus();
      expect(screen.getByText('Acme migration (source)')).toBeVisible();
    });
  });
});

/**
 * ADD AN ACCOUNT KEEPS THE KEYBOARD, AND SAYS HOW IT WENT (workplan 0189 T17,
 * finding F35). Four presses on this form put a keyboard back at the top of
 * the page:
 *
 * 1. *Add an account* took itself away and drew the form under it.
 * 2. *Add and test* was `disabled` while it tested, which takes focus from a
 *    button in every browser.
 * 3. Once the account was added it stayed `disabled`, and how the test went
 *    was plain text that no screen reader said.
 * 4. *Close* and *Cancel* took the form away, themselves included.
 *
 * jsdom does not take focus from a button that becomes `disabled`, as every
 * browser does. So what is held here is that the button is never `disabled`,
 * and that focus is where it was. The browser suite holds the same with a
 * keyboard.
 */
describe('Add an account keeps the keyboard, and says how it went (0189 T17, F35)', () => {
  function renderPage() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <QueryClientProvider client={client}>
        <LocaleProvider>
          <MemoryRouter>
            <Connections />
          </MemoryRouter>
        </LocaleProvider>
      </QueryClientProvider>,
    );
  }
  /** The page with no account yet, and *Add an account* pressed with the keyboard in it. */
  const opened = async (): Promise<void> => {
    list.mockResolvedValue([]);
    renderPage();
    const open = await screen.findByRole('button', { name: 'Add an account' });
    open.focus();
    fireEvent.click(open);
  };
  /** The card for any mail provider, filled in. */
  const aMailAccount = async (): Promise<HTMLElement> => {
    await opened();
    fireEvent.click(screen.getByRole('button', { name: /^Another mail provider/ }));
    const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
    type(/^Host/, 'imap.example.org');
    type(/^Port/, '993');
    type(/^Username/, 'anna@example.org');
    type(/^Password/, 'an-app-password');
    const press = screen.getByRole('button', { name: 'Add and test' });
    press.focus();
    return press;
  };
  /** An answer that waits until the test lets it go. */
  const held = <T,>(): { promise: Promise<T>; answer: (value: T) => void } => {
    let answer: (value: T) => void = () => undefined;
    const promise = new Promise<T>((resolve) => (answer = resolve));
    return { promise, answer };
  };

  it('the form takes focus at its heading when it opens', async () => {
    await opened();
    const heading = screen.getByRole('heading', { name: 'Add an account' });
    expect(heading).toHaveFocus();
    // The button that opened it is gone, as before: the form is its own way back.
    expect(screen.queryByRole('button', { name: 'Add an account' })).toBeNull();
  });

  it('Cancel gives focus back to the button that opened the form', async () => {
    await opened();
    const cancel = screen.getByRole('button', { name: 'Cancel' });
    cancel.focus();
    fireEvent.click(cancel);
    expect(screen.queryByRole('heading', { name: 'Add an account' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Add an account' })).toHaveFocus();
  });

  it('the button keeps focus while it tests, and a second press adds nothing', async () => {
    const answer = held<{ ok: boolean; id: string }>();
    add.mockReturnValue(answer.promise);
    const press = await aMailAccount();
    fireEvent.click(press);

    const working = await screen.findByRole('button', { name: 'Testing…' });
    expect(working, 'another button was drawn in its place').toBe(press);
    expect(working, 'a disabled button loses focus in every browser').not.toBeDisabled();
    expect(working).toHaveAttribute('aria-disabled', 'true');
    expect(working).toHaveFocus();
    fireEvent.click(working);
    fireEvent.click(working);
    expect(add, 'a press on a working button added an account again').toHaveBeenCalledTimes(1);

    await act(async () => {
      answer.answer({ ok: true, id: 'c-first' });
      await answer.promise;
    });
  });

  it('a test that works is said, in a line that was there before the answer', async () => {
    const answer = held<{ ok: boolean; id: string }>();
    add.mockReturnValue(answer.promise);
    const press = await aMailAccount();
    // A form nobody pressed is no announcement.
    expect(screen.queryByRole('status')).toBeNull();
    fireEvent.click(press);
    await screen.findByRole('button', { name: 'Testing…' });
    // There and empty while the test runs: a screen reader says what is put into a line it knows.
    const line = screen.getByRole('status');
    expect(line).toBeEmptyDOMElement();

    await act(async () => {
      answer.answer({ ok: true, id: 'c-first' });
      await answer.promise;
    });
    await waitFor(() => expect(line.textContent).toContain(STRINGS.en['connections.ok']));
    expect(screen.getByRole('status'), 'the line was replaced, so nothing is said').toBe(line);
    expect(screen.queryByRole('alert'), 'a test that works is no alert').toBeNull();
  });

  it('once added the button says so and cannot be pressed, and it still has focus', async () => {
    add.mockResolvedValue({ ok: true, id: 'c-first' });
    const press = await aMailAccount();
    fireEvent.click(press);

    const done = await screen.findByRole('button', { name: 'Added' });
    expect(done).toBe(press);
    expect(done).not.toBeDisabled();
    expect(done).toHaveAttribute('aria-disabled', 'true');
    expect(done).toHaveFocus();
    fireEvent.click(done);
    expect(add).toHaveBeenCalledTimes(1);
    // The way onward is Close, which gives focus back to the page's own button.
    const close = screen.getByRole('button', { name: 'Close' });
    close.focus();
    fireEvent.click(close);
    expect(screen.getByRole('button', { name: 'Add an account' })).toHaveFocus();
  });

  it('a test that is refused is an alert, and the button that tests again has focus', async () => {
    add.mockResolvedValue({ ok: false, id: 'c-first', reason: 'The server did not accept these sign-in details.' });
    const press = await aMailAccount();
    fireEvent.click(press);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Saved, but the sign-in does not work yet.');
    expect(alert.textContent).toContain('The server did not accept these sign-in details.');
    // Not in the line for a test that works as well: it would be said twice.
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    const again = screen.getByRole('button', { name: 'Test again' });
    expect(again).toBe(press);
    expect(again).not.toHaveAttribute('aria-disabled');
    expect(again).toHaveFocus();
  });

  it('says it in Dutch too', async () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    try {
      list.mockResolvedValue([]);
      add.mockResolvedValue({ ok: true, id: 'c-first' });
      renderPage();
      const open = await screen.findByRole('button', { name: 'Account toevoegen' });
      open.focus();
      fireEvent.click(open);
      expect(screen.getByRole('heading', { name: 'Account toevoegen' })).toHaveFocus();
      fireEvent.click(screen.getByRole('button', { name: /^Een andere mailaanbieder/ }));
      const type = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
      type(/^Host/, 'imap.example.org');
      type(/^Poort/, '993');
      type(/^Gebruikersnaam/, 'anna@example.org');
      type(/^Wachtwoord/, 'een-app-wachtwoord');
      fireEvent.click(screen.getByRole('button', { name: 'Toevoegen en testen' }));
      await waitFor(() => expect(screen.getByRole('status').textContent).toContain(STRINGS.nl['connections.ok']));
      expect(screen.getByRole('button', { name: 'Toegevoegd' })).toHaveAttribute('aria-disabled', 'true');
    } finally {
      window.localStorage.removeItem('ownpace.locale');
    }
  });
});
