// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The sidebar stops impersonating a login, and the header says where you are
 * (0034 T2 + T3).
 *
 * Before these tests: the appliance rendered an avatar "U", "User",
 * "user@example.com" and a Sign out button — on an edition with no accounts,
 * where sign-out could only clear a store nothing reads. And per-mapping
 * routes titled themselves with the brand (selfhost) or a bare "Mappings"
 * (managed), naming no mapping.
 */
import { render, screen, within, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi, beforeEach, onTestFinished } from 'vitest';
import { LocaleProvider } from '../i18n/index.tsx';

const { editionFlag, authState } = vi.hoisted(() => ({
  editionFlag: { selfhost: false },
  authState: {
    isAuthenticated: true,
    user: null as null | { name: string; email: string; role?: string },
    logout: () => {},
    operator: false,
    // ONE ORGANISATION IS THE ORDINARY CASE, and it has to be stated rather
    // than defaulted, because the state this file used to render was somebody
    // in NO organisation being shown every tenant-scoped screen — which is the
    // defect the `inOrganisation` axis exists to fix. Leaving it at nought here
    // would have hidden the nav from every test below and read as a bug in the
    // component.
    tenantCount: 1,
  },
}));

// VITE_EDITION is baked by vite `define`; component tests mock the module
// (the 0034 guardrail's sanctioned seam).
vi.mock('../services/edition', () => ({
  isSelfHost: () => editionFlag.selfhost,
  // Layout renders BuildStamp, which asks the server what IT is running.
  // A partial mock of a module the component tree imports from fails at
  // render with "No export is defined on the mock", so the mock has to
  // grow whenever the tree reaches for something new.
  operatingBaseUrl: () => '',
}));

vi.mock('../stores/auth-store', () => ({
  useAuthStore: (selector?: (s: typeof authState) => unknown) =>
    selector ? selector(authState) : authState,
}));

// The header reads a migration's NAME from the same service, and the same
// query key, the hub uses. A never-resolving default keeps every existing test
// exactly as it was — the header shows the id, as it did — and the tests about
// the name resolve it themselves.
const { mappingGet } = vi.hoisted(() => ({
  mappingGet: vi.fn(() => new Promise<never>(() => {})),
}));
vi.mock('../services/mapping-service', () => ({ mappingApi: { get: mappingGet } }));

// What waits on the organisation, for the count beside *Needs you* (0153 T3
// (c)). Never resolving by default, so every test that is not about the count
// renders the menu as it loads: no count at all.
const { attentionFetch } = vi.hoisted(() => ({
  attentionFetch: vi.fn((): Promise<unknown> => new Promise<never>(() => {})),
}));
vi.mock('../services/operating-service', () => ({ fetchAttention: attentionFetch }));

// Whether *Subscriptions/services* is offered here (workplan 0188 §6.5):
// switched off by default, as every deployment starts, so every test that is
// not about that entry renders the menu as it was.
const { whoWritesFetch } = vi.hoisted(() => ({
  whoWritesFetch: vi.fn((): Promise<unknown> => Promise.resolve({ enabled: false, mailboxes: [], accounts: [] })),
}));
vi.mock('../services/correspondent-service', () => ({ fetchWhoWritesOverview: whoWritesFetch }));

import Layout from './Layout.tsx';
import { usePageNamesTheTab } from './tab-title.tsx';

/**
 * A QueryClient, because the layout now asks a question.
 *
 * `PlatformPauseBanner` (managed migration 0023) reads whether the platform is
 * holding, on every signed-in screen — which is where that notice has to be,
 * since a hold stops copying for every migration a person has. `App.tsx` wraps
 * the whole router in a provider; this mirrors it. `retry: false` so a failed
 * read in a test is one attempt and no timers left running.
 */
const renderLayout = (path = '/') =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <LocaleProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/" element={<Layout />}>
              <Route path="*" element={<div>page-body</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </LocaleProvider>
    </QueryClientProvider>,
  );

beforeEach(() => {
  editionFlag.selfhost = false;
  authState.user = null;
  authState.operator = false;
  authState.tenantCount = 1;
  attentionFetch.mockReset();
  attentionFetch.mockImplementation(() => new Promise<never>(() => {}));
  whoWritesFetch.mockReset();
  whoWritesFetch.mockImplementation(() => Promise.resolve({ enabled: false, mailboxes: [], accounts: [] }));
});

/** The overview's answer where the list is on and one mailbox is the reader's. */
const ONE_MAILBOX = {
  enabled: true,
  mailboxes: [{ mappingId: 'm-1', mailbox: 'jan@old.example', consented: false, cannotStart: null, accountId: null }],
  accounts: [],
};
/** And where the only thing on offer is an account that is in no migration yet (workplan 0188 §12). */
const ONE_ACCOUNT = { enabled: true, mailboxes: [], accounts: [{ accountId: 'a-1', mailbox: 'jan@old.example', consented: false }] };

/** A migration's line of `GET /api/attention` with nothing waiting. */
const quiet = (mappingId: string, over: Record<string, unknown> = {}) => ({
  mappingId,
  pendingDecisions: 0,
  deletionsWaiting: 0,
  movesWaiting: 0,
  failuresWaiting: 0,
  readyForCutover: false,
  autoApplied: 0,
  sharingOpen: 0,
  ...over,
});

describe('the sidebar identity block (T2)', () => {
  it('selfhost: no Sign out, no placeholder identity — the language switcher stays', () => {
    editionFlag.selfhost = true;
    renderLayout('/confirm');

    expect(screen.queryByText('Sign out')).not.toBeInTheDocument();
    expect(screen.queryByText('User')).not.toBeInTheDocument();
    expect(screen.queryByText('user@example.com')).not.toBeInTheDocument();
    // The switcher is real on both editions.
    expect(screen.getByRole('button', { name: 'NL' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'EN' })).toBeInTheDocument();
  });

  it('managed: the signed-in claims render — never the dead fallbacks', () => {
    authState.user = { name: 'Alex', email: 'owner@example.invalid' };
    renderLayout('/mappings');

    expect(screen.getByText('Alex')).toBeInTheDocument();
    expect(screen.getByText('owner@example.invalid')).toBeInTheDocument();
    expect(screen.getByText('Sign out')).toBeInTheDocument();
    expect(screen.queryByText('user@example.com')).not.toBeInTheDocument();
  });

  it('managed with no claims: an absent block, not a fake identity', () => {
    renderLayout('/mappings');

    expect(screen.queryByText('User')).not.toBeInTheDocument();
    expect(screen.queryByText('user@example.com')).not.toBeInTheDocument();
    // Sign out is still real on managed.
    expect(screen.getByText('Sign out')).toBeInTheDocument();
  });
});

describe('the build stamp is at the bottom of the sidebar in both editions', () => {
  // The bug report form's Build field sends a managed tester here, and a
  // self-host tester on the Docker image: its first log line says `unknown`
  // where the commit goes (scripts/a-release-that-names-itself.unit.test.ts,
  // (c)). The form says "the bottom of the sidebar", so the stamp is looked
  // for in the <aside> and nowhere else, and nothing in it may come after.
  // Only `/version` is answered; anything else fails as an unstubbed relative
  // fetch does in this environment.
  beforeEach(() => {
    vi.stubGlobal('fetch', (url: string) =>
      String(url).endsWith('/version')
        ? Promise.resolve({ ok: true, json: async () => ({ version: '0.2.0-alpha.1', commit: 'abc1234def567890' }) })
        : Promise.reject(new TypeError(`not stubbed: ${String(url)}`)),
    );
    return () => vi.unstubAllGlobals();
  });

  it.each([
    ['the appliance', true, '/confirm'],
    ['managed', false, '/mappings'],
  ] as const)('%s', async (_, selfhost, path) => {
    editionFlag.selfhost = selfhost;
    const sidebar = renderLayout(path).container.querySelector('aside');
    if (!sidebar) throw new Error('the layout rendered no <aside>');
    expect(await within(sidebar).findByText('v0.2.0-alpha.1 · abc1234')).toBeInTheDocument();
    expect(sidebar.textContent?.trimEnd(), 'something in the sidebar comes after the stamp').toMatch(/v0\.2\.0-alpha\.1 · abc1234$/);
  });
});

describe('the phone menu has a name a screen reader can say', () => {
  // Below 1024px the menu button is the only way to the navigation, and it
  // and its close button held only a lucide icon, which lucide marks
  // aria-hidden: two controls announced as "button" and nothing else.
  //
  // A NARROW SCREEN, stated: the menu exists only below `lg`, and since 0145
  // T1 the layout asks `matchMedia` which side it is on. jsdom has none, and
  // without one the layout is the wide sidebar, whose drawer never opens.
  // The focus half is a-menu-that-gives-focus-back.unit.test.tsx.
  beforeEach(() => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    return () => vi.unstubAllGlobals();
  });

  it('names the menu button and says whether the menu is open, and names its close button', () => {
    renderLayout('/mappings');

    const menu = screen.getByRole('button', { name: 'Menu' });
    expect(menu).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(menu);
    expect(menu).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(menu).toHaveAttribute('aria-expanded', 'false');
  });
});

describe('the header on per-mapping routes (T3)', () => {
  it('selfhost: names the screen and the mapping, links the id to the hub, lights the flat nav entry', () => {
    editionFlag.selfhost = true;
    renderLayout('/mappings/acme-mail/deletions');

    const heading = screen.getByRole('heading', { level: 1 });
    expect(heading.textContent).toContain('Deletions');
    expect(heading.textContent).toContain('acme-mail');
    expect(within(heading).getByRole('link', { name: 'acme-mail' }).getAttribute('href')).toBe(
      '/mappings/acme-mail',
    );

    const nav = screen.getByRole('navigation');
    const deletionsEntry = within(nav).getByRole('link', { name: /Deletions/ });
    expect(deletionsEntry.className).toContain('bg-blue-50');
  });

  it('managed: same header, and the Mappings entry stays lit', () => {
    authState.user = { name: 'Alex', email: 'owner@example.invalid' };
    renderLayout('/mappings/acme-mail/deletions');

    // While the name is on its way the bar says *Migration*, not the id: on
    // managed an id is a UUID (the UX sweep, `running-error-uuid-no-retry`).
    const heading = screen.getByRole('heading', { level: 1 });
    expect(heading.textContent).toBe('Deletions — Migration');

    const nav = screen.getByRole('navigation');
    // The nav says "Migrations" since the 0035 T3 glossary rename.
    const mappingsEntry = within(nav).getByRole('link', { name: /Migrations/ });
    expect(mappingsEntry.className).toContain('bg-blue-50');
  });

  // Who still writes to a mailbox (0188 §6): it read as the migration's own
  // page until 2026-12-26, so the bar named no screen and led nowhere up.
  it('names Subscriptions/services under a migration, and leads up to the migration', () => {
    renderLayout('/mappings/acme-mail/who-writes');
    const heading = screen.getByRole('heading', { level: 1 });
    expect(heading.textContent).toBe('Subscriptions/services — Migration');
    expect(within(heading).getByRole('link', { name: 'Migration' })).toHaveAttribute('href', '/mappings/acme-mail');
    expect(within(screen.getByRole('navigation')).getByRole('link', { name: /Migrations/ }).className).toContain('bg-blue-50');
  });

  // Beside the screen's name in one line, colour alone does not tell the
  // migration's name apart as a link (WCAG 1.4.1). axe found it in the
  // browser suite the first time a screen under a migration was read there.
  it('underlines the migration’s name in the bar always, not only under the pointer', () => {
    renderLayout('/mappings/acme-mail/deletions');
    const name = within(screen.getByRole('heading', { level: 1 })).getByRole('link', { name: 'Migration' });
    expect(name.className.split(/\s+/)).toContain('underline');
    expect(name.className).not.toContain('hover:underline');
  });

  it('managed: calls a migration by its NAME, not its id', async () => {
    // What the owner saw on 2026-09-22: `ff591fee-9e2a…-37de2233cb7b` at the
    // top of every screen of a migration they had named "Goog2NC".
    mappingGet.mockResolvedValueOnce({ name: 'Goog2NC' } as never);
    renderLayout('/mappings/ff591fee-9e2a-4b64-9707-37de2233cb7b');

    const heading = await screen.findByRole('heading', { level: 1, name: /Goog2NC/ });
    expect(heading.textContent).not.toContain('ff591fee');
  });

  it('managed: a name that could not be read says Migration, never the UUID, and keeps the id as a tooltip', async () => {
    mappingGet.mockRejectedValueOnce(new Error('the server is down'));
    renderLayout('/mappings/a0000000-0000-4000-8000-0000000000d1/deletions');

    await vi.waitFor(() => expect(mappingGet).toHaveBeenCalled());
    const heading = screen.getByRole('heading', { level: 1 });
    expect(heading.textContent).toBe('Deletions — Migration');
    const name = within(heading).getByRole('link', { name: 'Migration' });
    expect(name).toHaveAttribute('title', 'a0000000-0000-4000-8000-0000000000d1');
    expect(name.className).not.toContain('font-mono');
  });

  it('the tab names the screen and the migration, then Ownpace', async () => {
    mappingGet.mockResolvedValueOnce({ name: 'Goog2NC' } as never);
    renderLayout('/mappings/ff591fee-9e2a-4b64-9707-37de2233cb7b/deletions');
    await vi.waitFor(() => expect(document.title).toBe('Deletions — Goog2NC — Ownpace'));
  });

  // A PAGE WITH A HEADING OF ITS OWN NAMES THE TAB (workplan 0189 T17, F37).
  // *Start a migration* stands under Migrations in the menu, so the bar says
  // Migrations. Its six screens were six tabs of that one name.
  it('a page with a heading of its own names the tab, and the bar keeps the part of the menu', async () => {
    const Names: React.FC<{ name: string | null }> = ({ name }) => {
      usePageNamesTheTab(name);
      return <div>page-body</div>;
    };
    const at = (name: string | null, path = '/start') => (
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/" element={<Layout />}>
              <Route path="*" element={<Names name={name} />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    );
    const { rerender, unmount } = render(at('Who is it for? — Start a migration'));
    await vi.waitFor(() => expect(document.title).toBe('Who is it for? — Start a migration — Ownpace'));
    expect(screen.getByRole('banner').textContent).toContain('Migrations');
    // The next screen of the same page: the tab follows.
    rerender(at('What moves? — Start a migration'));
    await vi.waitFor(() => expect(document.title).toBe('What moves? — Start a migration — Ownpace'));
    // A page that has no name yet leaves the tab to the frame.
    rerender(at(null));
    await vi.waitFor(() => expect(document.title).toBe('Migrations — Ownpace'));
    unmount();
    expect(document.title).toBe('Ownpace');
  });

  it('managed: on the hub the name is the page you are on — no link to itself', async () => {
    // The click the owner made expecting to go back: the header's only link,
    // pointing at the page it was on.
    mappingGet.mockResolvedValueOnce({ name: 'Goog2NC' } as never);
    renderLayout('/mappings/ff591fee-9e2a-4b64-9707-37de2233cb7b');

    const heading = await screen.findByRole('heading', { level: 1, name: /Goog2NC/ });
    expect(within(heading).queryByRole('link')).not.toBeInTheDocument();
  });

  it('a back arrow goes UP: hub → the list, a screen under it → the hub', () => {
    renderLayout('/mappings/acme-mail');
    expect(screen.getByRole('link', { name: 'Back' }).getAttribute('href')).toBe('/mappings');
  });

  it('a back arrow on a screen under the hub leads to that hub', () => {
    renderLayout('/mappings/acme-mail/failures');
    expect(screen.getByRole('link', { name: 'Back' }).getAttribute('href')).toBe(
      '/mappings/acme-mail',
    );
  });

  it('names Sharing under a migration, and its back arrow leads to that migration', () => {
    editionFlag.selfhost = true;
    renderLayout('/mappings/acme-mail/sharing');
    const banner = screen.getByRole('banner');
    expect(within(banner).getByRole('heading', { level: 1 }).textContent).toBe('Sharing — acme-mail');
    expect(within(banner).getByRole('link', { name: 'Back' })).toHaveAttribute('href', '/mappings/acme-mail');
  });

  it.each([
    ['confirmed', 'Confirmed'],
    ['report', 'Report'],
    ['confirm', 'Review'],
  ])('names the %s screen under a migration, too', (path, words) => {
    editionFlag.selfhost = true;
    renderLayout(`/mappings/acme-mail/${path}`);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(`${words} — acme-mail`);
  });

  it('selfhost: the slug is the name, so nothing is fetched', () => {
    editionFlag.selfhost = true;
    renderLayout('/mappings/acme-mail/deletions');
    expect(mappingGet).not.toHaveBeenCalled();
  });

  it('ordinary routes keep their nav title', () => {
    editionFlag.selfhost = true;
    renderLayout('/deletions');

    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Deletions');
  });

  it('Start a migration lights Migrations, and the bar says Migrations, not Ownpace', () => {
    renderLayout('/start');
    const migrations = within(screen.getByRole('navigation')).getByRole('link', { name: 'Migrations' });
    expect(migrations.className).toContain('bg-blue-50');
    expect(screen.getByRole('banner').textContent).toContain('Migrations');
    expect(screen.getByRole('banner').textContent).not.toContain('Ownpace');
  });

  it('Report a problem names itself in the bar, and is not a second h1 there', () => {
    // Not a menu entry (it sits under the menu, by Sign out), so the bar used
    // to say Ownpace on it.
    renderLayout('/report');
    const banner = screen.getByRole('banner');
    expect(banner.textContent).toContain('Report a problem');
    expect(banner.textContent).not.toContain('Ownpace');
    expect(within(banner).queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
  });

  /**
   * PRIVACY AND CONDITIONS, BY SIGN OUT (workplan 0189 T6, finding F5). After
   * the yes, the three texts stood in no menu, and nobody could see what they
   * had accepted. The entry sits where Report a problem does, because it is
   * about the person and not about a migration.
   */
  it('offers Privacy and conditions by Sign out, and the bar names its page without a second h1', () => {
    authState.user = { name: 'A', email: 'a@acme.test', role: 'owner' };
    const anywhere = renderLayout('/mappings');
    const link = screen.getByRole('link', { name: 'Privacy and conditions' });
    expect(link).toHaveAttribute('href', '/conditions');
    // Under the menu, with Sign out, and before it.
    expect(within(screen.getByRole('navigation')).queryByRole('link', { name: 'Privacy and conditions' })).toBeNull();
    const signOut = screen.getByRole('button', { name: 'Sign out' });
    expect(link.compareDocumentPosition(signOut) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    anywhere.unmount();

    renderLayout('/conditions');
    const banner = screen.getByRole('banner');
    expect(banner.textContent).toContain('Privacy and conditions');
    expect(banner.textContent).not.toContain('Ownpace');
    expect(within(banner).queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
  });

  it('the appliance asks for no yes, and offers no such entry', () => {
    editionFlag.selfhost = true;
    renderLayout('/deletions');
    expect(screen.queryByRole('link', { name: 'Privacy and conditions' })).toBeNull();
  });

  /**
   * ONE H1 A PAGE (the UX sweep, `a11y-two-h1-per-page`). Billing, Migrations
   * and the other managed pages draw their own `<h1>`, so the bar's name is a
   * paragraph there; a page that draws none, such as Help's guides, keeps the
   * bar's `<h1>`.
   */
  it('is not a second h1 on a page that has its own, and stays the h1 where the page has none', () => {
    authState.user = { name: 'A', email: 'a@acme.test', role: 'owner' };
    const billing = renderLayout('/billing');
    const banner = screen.getByRole('banner');
    expect(banner.textContent).toContain('Billing');
    expect(within(banner).queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
    billing.unmount();

    renderLayout('/docs');
    expect(within(screen.getByRole('banner')).getByRole('heading', { level: 1, name: 'Help' })).toBeInTheDocument();
  });

  // A person's page, Decisions, Accounts and the log draw their own h1 on the
  // appliance too (0159 §6 item 1): the bar's name was a second h1 there, since
  // the list was managed-only. What each page draws is counted in a browser
  // (`test/ui/appliance-ui.ui.test.ts`).
  it.each(['/people/implicit', '/decisions', '/connections', '/log'])('is not a second h1 on the appliance’s %s either', (path) => {
    editionFlag.selfhost = true;
    renderLayout(path);
    const banner = screen.getByRole('banner');
    expect(banner.textContent).not.toBe('');
    expect(within(banner).queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
  });

  // The menu's page for the list of who writes draws its own h1 on both
  // editions (0188 §6.5), and the bar names it for whoever typed its address
  // where the entry is not offered: never a bare *Ownpace*.
  it.each([false, true])('names Subscriptions/services, not as a second h1, where its entry is not offered (appliance: %s)', (selfhost) => {
    editionFlag.selfhost = selfhost;
    renderLayout('/who-writes');
    const banner = screen.getByRole('banner');
    expect(banner.textContent).toContain('Subscriptions/services');
    expect(within(banner).queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
    expect(within(screen.getByRole('navigation')).queryByRole('link', { name: 'Subscriptions/services' })).not.toBeInTheDocument();
  });

  it('stays the h1 on the appliance’s queues, which draw none', () => {
    editionFlag.selfhost = true;
    renderLayout('/moves');
    expect(within(screen.getByRole('banner')).getByRole('heading', { level: 1, name: 'Moves' })).toBeInTheDocument();
  });

  // Recommend someone and the operator's Gifts draw their own h1 (workplans 0172, 0177).
  it.each(['/give', '/gifts'])('is not a second h1 on %s either', (path) => {
    authState.user = { name: 'A', email: 'a@acme.test', role: 'owner' };
    renderLayout(path);
    expect(within(screen.getByRole('banner')).queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
  });
});

describe('the Ownpace mark, and the language switch, in the sidebar', () => {
  it('draws the site’s mark beside the name, not a folder', () => {
    const sidebar = renderLayout('/mappings').container.querySelector('aside');
    if (!sidebar) throw new Error('the layout rendered no <aside>');
    const home = within(sidebar).getByRole('link', { name: 'Ownpace' });
    // SiteMark's teal square (site/brand/logo.svg).
    expect(home.querySelector('svg rect')).toHaveAttribute('fill', '#0E4F4A');
    expect(home.querySelectorAll('svg')).toHaveLength(1);
  });

  it('is one group named Language, whose buttons say which language they are in', () => {
    const sidebar = renderLayout('/mappings').container.querySelector('aside');
    if (!sidebar) throw new Error('the layout rendered no <aside>');
    const group = within(sidebar).getByRole('group', { name: 'Language' });
    expect(within(group).getByRole('button', { name: 'EN' })).toHaveAttribute('lang', 'en');
    expect(within(group).getByRole('button', { name: 'NL' })).toHaveAttribute('lang', 'nl');
  });
});

describe('the Billing nav entry follows the billing-read guard (owner decision 2026-08-10)', () => {
  it('managed admin sees Billing; viewer and member do not', () => {
    authState.user = { name: 'A', email: 'a@acme.test', role: 'admin' };
    const { unmount } = renderLayout('/mappings');
    expect(screen.getAllByRole('link', { name: /Billing/ }).length).toBeGreaterThan(0);
    unmount();

    for (const role of ['viewer', 'member']) {
      authState.user = { name: 'V', email: 'v@acme.test', role };
      const view = renderLayout('/mappings');
      // The server 403s a lesser role's billing reads — a nav entry that can
      // only lead to a refusal is hidden, like the appliance hides Billing.
      expect(screen.queryByRole('link', { name: /Billing/ })).not.toBeInTheDocument();
      view.unmount();
    }
  });
});

/**
 * THE NAV STOPPED OFFERING SCREENS THE SIGNED-IN PERSON CANNOT OPEN.
 *
 * A platform operator belongs to no organisation by design (0093 T6/T7). The
 * nav was built on two axes — edition, and operator/role — and had no axis for
 * "is this person in an organisation at all", so it offered them Dashboard,
 * Migrations, Connections, Setup guides, Decisions and Team. Each one's first
 * request answers
 *
 *     403 { error: 'not_a_member', message: 'No active membership for this tenant' }
 *
 * which `api.ts` reads as a dead session and signs them out. Reported from the
 * OTA instance on 2026-08-31: "I see the full menu, and if I click on any menu
 * items, I switch back to login." Six dead ends beside two working screens,
 * with nothing on screen to tell them apart.
 */
describe('somebody who is in no organisation (the operator)', () => {
  const nav = () => screen.getByRole('navigation');
  const linkNames = () =>
    within(nav())
      .getAllByRole('link')
      .map((a) => a.textContent?.trim() ?? '');

  const asOperatorWithNoOrganisation = () => {
    authState.user = { name: 'Pat', email: 'pat@example.test', role: 'member' };
    authState.operator = true;
    authState.tenantCount = 0;
  };

  /**
   * THE LABELS, EXACTLY, because two of them differ by one word.
   *
   * `nav.setup` is "Setup checklist" and `nav.docs` is "Setup guides" — a
   * substring match on "Setup" cannot tell them apart, and the first version
   * of these tests failed on precisely that: it asserted the checklist was
   * hidden and matched the guides entry, which stays. Adjacency again, the
   * mistake this repository keeps writing down.
   */
  const KEPT = ['Access requests', 'Support', 'Setup guides'] as const;
  /** A member's menu since 0153 T3 (c): the checklist is a tab under Help. */
  const MEMBERS = ['Migrations', 'Needs you', 'Accounts', 'Help', 'Team'] as const;
  const HIDDEN = [...MEMBERS, 'Setup checklist'] as const;

  // The overview is an organisation's: asked by somebody in none, it would
  // answer `not_a_member`, which reads as a dead session and signs them out.
  it('is never asked whether Subscriptions/services is offered', async () => {
    asOperatorWithNoOrganisation();
    renderLayout('/access-requests');
    await screen.findByText('page-body');
    expect(whoWritesFetch).not.toHaveBeenCalled();
    expect(linkNames()).not.toContain('Subscriptions/services');
  });

  it.each(KEPT)('still offers %s — it works without an organisation', (label) => {
    // The queue they came for, the support surface, and the guides — which
    // call no API at all, so they work for anybody signed in.
    asOperatorWithNoOrganisation();
    renderLayout('/access-requests');
    expect(linkNames()).toContain(label);
  });

  it.each(HIDDEN)('does not offer %s, which would 403 and sign them out', (label) => {
    asOperatorWithNoOrganisation();
    renderLayout('/access-requests');
    expect(
      linkNames().filter((n) => n === label),
      'the nav offers a tenant-scoped screen to somebody with no organisation.\n' +
        'Its first request answers 403 not_a_member, "No active membership for this tenant",\n' +
        'which api.ts reads as a dead session — so the entry is not merely a\n' +
        'dead end, it signs the operator out.',
    ).toEqual([]);
  });

  it('gives them back the moment they belong somewhere', () => {
    // The other half, and the reason the test above is not vacuous: the axis
    // is "no organisation", never "is an operator". An operator who is also a
    // member of an organisation gets the whole nav.
    asOperatorWithNoOrganisation();
    authState.tenantCount = 1;
    renderLayout('/mappings');

    const names = linkNames();
    for (const label of MEMBERS) expect(names).toContain(label);
    expect(names).toContain('Access requests');
    // Managed's log is under Support; the appliance's `/log` would redirect.
    expect(names).not.toContain('Log');
  });

  it('leaves the appliance exactly as it was', () => {
    // Self-host has no tenancy to belong to and its screens answer for the
    // mappings it is configured with, so the count is meaningless there.
    // Hiding the nav on an edition that never had this problem would be a
    // second bug introduced by the fix for the first.
    editionFlag.selfhost = true;
    authState.tenantCount = 0;
    renderLayout('/confirm');

    const names = linkNames();
    expect(names).toContain('Setup checklist');
    expect(names).toContain('Setup guides');
    expect(names).not.toContain('Help');
    // T6 (b)'s one word for what waits on you reaches the appliance too.
    expect(names).toContain('Needs you');
    // The owner's log (0129 D5), on the appliance only: managed has no `/log`.
    expect(names).toContain('Log');
  });
});

/**
 * THE APPLIANCE'S ONE PERSON (0153 T8): its menu leads first to their page, as
 * a member's Migrations leads to a person's, and lights it there. Its landing
 * goes there too once every migration has started (`landingPath`).
 */
describe('the appliance’s menu opens its one person’s page first (0153 T8)', () => {
  it('lists Migrations first, leading to the person’s page, and lights it there', () => {
    editionFlag.selfhost = true;
    renderLayout('/people/implicit');
    const links = within(screen.getByRole('navigation')).getAllByRole('link');
    expect(links[0]?.textContent?.trim()).toBe('Migrations');
    expect(links[0]).toHaveAttribute('href', '/people/implicit');
    expect(links[0]!.className, 'Migrations is not lit on the person’s page').toContain('bg-blue-50');
    // Review & confirm stays, where each migration is started.
    expect(within(screen.getByRole('navigation')).getByRole('link', { name: 'Review' })).toHaveAttribute(
      'href',
      '/confirm',
    );
  });
});

describe('the appliance’s menu offers Subscriptions/services after Finish (0188 §6.5)', () => {
  const linkNames = () =>
    within(screen.getByRole('navigation'))
      .getAllByRole('link')
      .map((a) => a.textContent?.trim() ?? '');

  it('once the appliance names a mailbox: after Finish, before the log', async () => {
    editionFlag.selfhost = true;
    whoWritesFetch.mockResolvedValue(ONE_MAILBOX);
    renderLayout('/people/implicit');
    const entry = await within(screen.getByRole('navigation')).findByRole('link', { name: 'Subscriptions/services' });
    expect(entry).toHaveAttribute('href', '/who-writes');
    const names = linkNames();
    expect(names.indexOf('Subscriptions/services')).toBe(names.indexOf('Finish') + 1);
    expect(names.indexOf('Log')).toBe(names.indexOf('Subscriptions/services') + 1);
  });

  it('lights it on a mailbox’s own list, as the flat entries are lit under a migration', async () => {
    editionFlag.selfhost = true;
    whoWritesFetch.mockResolvedValue(ONE_MAILBOX);
    renderLayout('/mappings/acme-mail/who-writes');
    const entry = await within(screen.getByRole('navigation')).findByRole('link', { name: 'Subscriptions/services' });
    expect(entry.className).toContain('bg-blue-50');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Subscriptions/services — acme-mail');
  });

  it('not while the list is switched off, which is how an appliance starts', async () => {
    editionFlag.selfhost = true;
    renderLayout('/people/implicit');
    await vi.waitFor(() => expect(whoWritesFetch).toHaveBeenCalled());
    expect(linkNames()).not.toContain('Subscriptions/services');
  });
});

/**
 * THE MENU A MEMBER READS (0153 T3 (c), T6 (b); the owner's D7, 2026-09-28):
 * Migrations, Needs you, Accounts, Help, Team, and Billing for an owner or an
 * admin. The Dashboard went, and Migrations is the landing page. Help is the
 * setup checklist and the setup guides, as two tabs of one entry.
 */
describe("a member's menu", () => {
  const linkNames = () =>
    within(screen.getByRole('navigation'))
      .getAllByRole('link')
      .map((a) => a.textContent?.trim() ?? '');

  it('is Migrations, Needs you, Accounts, Help, Team, Recommend someone and Billing, in that order', () => {
    authState.user = { name: 'Anna', email: 'anna@example.org', role: 'owner' };
    renderLayout('/mappings');
    // Recommend someone (workplans 0172, 0177): every member may recommend one person.
    expect(linkNames()).toEqual(['Migrations', 'Needs you', 'Accounts', 'Help', 'Team', 'Recommend someone', 'Billing']);
  });

  /**
   * SUBSCRIPTIONS/SERVICES (workplan 0188 §6.5), after the accounts it is
   * read from. Only once the server names a mailbox: the list is switched on
   * here, and one that copies mail is the member's own. Otherwise the menu is
   * the one above, exactly: an entry that led to a page with nothing to offer
   * would be a dead end, and switched off is how every deployment starts.
   */
  it('offers Subscriptions/services after Accounts once the server names a mailbox of the member’s', async () => {
    authState.user = { name: 'Anna', email: 'anna@example.org', role: 'owner' };
    whoWritesFetch.mockResolvedValue(ONE_MAILBOX);
    renderLayout('/mappings');
    const entry = await within(screen.getByRole('navigation')).findByRole('link', { name: 'Subscriptions/services' });
    expect(entry).toHaveAttribute('href', '/who-writes');
    expect(linkNames()).toEqual([
      'Migrations',
      'Needs you',
      'Accounts',
      'Subscriptions/services',
      'Help',
      'Team',
      'Recommend someone',
      'Billing',
    ]);
  });

  // An account added and in no migration yet is enough for the menu to offer it (0188 §12).
  it('offers Subscriptions/services where the only thing on offer is an account in no migration yet', async () => {
    authState.user = { name: 'Anna', email: 'anna@example.org', role: 'owner' };
    whoWritesFetch.mockResolvedValue(ONE_ACCOUNT);
    renderLayout('/mappings');
    const entry = await within(screen.getByRole('navigation')).findByRole('link', { name: 'Subscriptions/services' });
    expect(entry).toHaveAttribute('href', '/who-writes');
  });

  it('names an account’s own list as Subscriptions/services too, under the menu’s page', async () => {
    whoWritesFetch.mockResolvedValue(ONE_ACCOUNT);
    renderLayout('/who-writes/accounts/a-1');
    const entry = await within(screen.getByRole('navigation')).findByRole('link', { name: 'Subscriptions/services' });
    expect(entry.className).toContain('bg-blue-50');
    expect(screen.getByRole('banner').textContent).toContain('Subscriptions/services');
    // The page has its own first heading there, so the bar's is not a second one.
    expect(within(screen.getByRole('banner')).queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
  });

  it('lights Subscriptions/services on its own page, and names the page so', async () => {
    whoWritesFetch.mockResolvedValue(ONE_MAILBOX);
    renderLayout('/who-writes');
    const entry = await within(screen.getByRole('navigation')).findByRole('link', { name: 'Subscriptions/services' });
    expect(entry.className).toContain('bg-blue-50');
    expect(screen.getByRole('banner').textContent).toContain('Subscriptions/services');
  });

  it.each([
    ['the list is switched off here', () => Promise.resolve({ enabled: false, mailboxes: [], accounts: [] })],
    ['no mailbox here is the member’s own', () => Promise.resolve({ enabled: true, mailboxes: [], accounts: [] })],
    ['the question could not be asked', () => Promise.reject(new Error('network'))],
  ])('does not offer Subscriptions/services where %s', async (_why, answer) => {
    authState.user = { name: 'Anna', email: 'anna@example.org', role: 'owner' };
    whoWritesFetch.mockImplementation(answer);
    renderLayout('/mappings');
    await vi.waitFor(() => expect(whoWritesFetch).toHaveBeenCalled());
    // Asked, answered, and the menu is what it was.
    await vi.waitFor(() =>
      expect(linkNames()).toEqual(['Migrations', 'Needs you', 'Accounts', 'Help', 'Team', 'Recommend someone', 'Billing']),
    );
  });

  it('draws Recommend someone with the handshake the card carries, not a gift box (0177, the owner’s Q3)', () => {
    // The owner, 2026-11-26: "Q3: yes as advised", so the menu and the card match.
    renderLayout('/mappings');
    const icon = within(screen.getByRole('navigation')).getByRole('link', { name: 'Recommend someone' }).querySelector('svg');
    expect(icon).toHaveClass('lucide-handshake');
    expect(icon).not.toHaveClass('lucide-gift');
  });

  it('has no Dashboard, no Connections, and no Attention any more', () => {
    renderLayout('/mappings');
    const names = linkNames();
    for (const gone of ['Dashboard', 'Connections', 'Attention', 'Tenants', 'Setup checklist', 'Setup guides']) {
      expect(names, `the menu still offers ${gone}`).not.toContain(gone);
    }
  });

  it('lights Help, and names the page Help, on either of its tabs', () => {
    for (const path of ['/setup', '/docs', '/docs/google']) {
      const view = renderLayout(path);
      const help = within(screen.getByRole('navigation')).getByRole('link', { name: 'Help' });
      expect(help.className, `Help is not lit on ${path}`).toContain('bg-blue-50');
      expect(screen.getByRole('heading', { level: 1, name: 'Help' })).toBeInTheDocument();
      view.unmount();
    }
  });

  it("lights Migrations on a person's page, which is part of it (0153 T5)", () => {
    renderLayout('/people/p-anna');
    const migrations = within(screen.getByRole('navigation')).getByRole('link', { name: 'Migrations' });
    expect(migrations.className).toContain('bg-blue-50');
    // The person's page draws its own h1 (their name), so the bar's is not one.
    expect(screen.getByRole('banner').textContent).toContain('Migrations');
  });

  it('opens Help on the setup checklist', () => {
    renderLayout('/mappings');
    expect(within(screen.getByRole('navigation')).getByRole('link', { name: 'Help' })).toHaveAttribute('href', '/setup');
  });
});

/**
 * THE COUNT BESIDE *NEEDS YOU* (0153 T3 (c)): what the cards on Migrations
 * count, added up, and the organisation's own decisions, which no card
 * claims. The link keeps its name; the count is its description.
 */
describe('the count beside Needs you', () => {
  const needsYou = () => within(screen.getByRole('navigation')).getByRole('link', { name: 'Needs you' });

  it("adds up what the cards count and the organisation's decisions", async () => {
    attentionFetch.mockResolvedValue({
      mappings: [
        // Two failures and a grace period nobody chose; and the organisation's
        // decision riding on the first migration that reported.
        quiet('m1', { failuresWaiting: 2, graceEnded: ['email'], pendingDecisions: 1 }),
        // Neither a move, nor Ready to switch, nor the sharing checklist is counted.
        quiet('m2', { movesWaiting: 1, readyForCutover: true, sharingOpen: 3 }),
      ],
    });
    renderLayout('/mappings');

    await vi.waitFor(() => expect(needsYou()).toHaveAccessibleDescription('4 waiting on you 1 deleted or moved item can wait'));
    expect(needsYou().textContent?.trim()).toBe('Needs you');
  });

  it('counts a migration that failed until somebody acts as one thing, however many data types it is (2026-12-23)', async () => {
    attentionFetch.mockResolvedValue({
      mappings: [quiet('m1', { failing: ['email', 'calendar', 'contact'] }), quiet('m2', { failuresWaiting: 1 })],
    });
    renderLayout('/mappings');
    await vi.waitFor(() => expect(needsYou()).toHaveAccessibleDescription('2 waiting on you'));
  });

  it("counts the organisation's decisions when no migration reported", async () => {
    attentionFetch.mockResolvedValue({ mappings: [], tenant: { pendingDecisions: 1 } });
    renderLayout('/mappings');
    await vi.waitFor(() => expect(needsYou()).toHaveAccessibleDescription('1 waiting on you'));
  });

  /**
   * SMALL FINDING D OF WORKPLAN 0189 (T18). A deletion and a move stop nothing,
   * so they give the menu no number. They are said under the entry in small
   * grey words, and a screen reader hears what they are.
   */
  it.each([
    ['en', 'Needs you', { deletionsWaiting: 2, movesWaiting: 1 }, '3 can wait', '3 deleted or moved items can wait'],
    ['nl', 'Wacht op u', { deletionsWaiting: 2, movesWaiting: 1 }, '3 kunnen wachten', '3 verwijderde of verplaatste items kunnen wachten'],
    ['en', 'Needs you', { movesWaiting: 1 }, '1 can wait', '1 deleted or moved item can wait'],
    ['nl', 'Wacht op u', { movesWaiting: 1 }, '1 kan wachten', '1 verwijderd of verplaatst item kan wachten'],
  ] as const)('gives what stops nothing no number, and says it quietly (%s, %s, %o)', async (locale, name, waiting, short, full) => {
    window.localStorage.setItem('ownpace.locale', locale);
    onTestFinished(() => window.localStorage.removeItem('ownpace.locale'));
    attentionFetch.mockResolvedValue({ mappings: [quiet('m1', waiting)] });
    renderLayout('/mappings');
    const link = await screen.findByRole('link', { name });
    await vi.waitFor(() => expect(link).toHaveAccessibleDescription(full));
    expect(link).toHaveAttribute('href', '/decisions');
    expect(document.getElementById('nav-needs-you-count')).toBeNull();
    const said = screen.getByText(short);
    expect(said).toBeInTheDocument();
    expect(document.getElementById('nav-can-wait')!.className).not.toMatch(/amber|red|blue/);
  });

  it('says both in Dutch, the number first', async () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    onTestFinished(() => window.localStorage.removeItem('ownpace.locale'));
    attentionFetch.mockResolvedValue({ mappings: [quiet('m1', { failuresWaiting: 2, deletionsWaiting: 4 })] });
    renderLayout('/mappings');
    const link = await screen.findByRole('link', { name: 'Wacht op u' });
    await vi.waitFor(() =>
      expect(link).toHaveAccessibleDescription('2 wachten op u 4 verwijderde of verplaatste items kunnen wachten'),
    );
  });

  it('shows nothing when nothing waits', async () => {
    attentionFetch.mockResolvedValue({ mappings: [quiet('m1')] });
    renderLayout('/mappings');
    await vi.waitFor(() => expect(attentionFetch).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    expect(needsYou()).not.toHaveAttribute('aria-describedby');
  });

  it('says it could not count when the read fails, never nothing (hard rule 9)', async () => {
    attentionFetch.mockRejectedValue(new Error('the database is unreachable'));
    renderLayout('/mappings');
    await vi.waitFor(() => expect(needsYou()).toHaveAccessibleDescription('Could not count what needs you.'));
  });

  /**
   * A finished migration's row is its sharing checklist, which the menu does
   * not count. One that could not be read left the menu with no number for
   * everything else (2026-12-23).
   */
  it('still counts the rest when a finished migration’s sharing checklist could not be read', async () => {
    attentionFetch.mockResolvedValue({
      mappings: [
        quiet('m1', { failuresWaiting: 2 }),
        quiet('m2', { finished: true, blindSpots: ['the sharing checklist: timeout'] }),
      ],
    });
    renderLayout('/mappings');
    await vi.waitFor(() => expect(needsYou()).toHaveAccessibleDescription('2 waiting on you'));
  });

  it('says it could not count when a queue could not be read', async () => {
    attentionFetch.mockResolvedValue({
      mappings: [quiet('m1', { failuresWaiting: 2, blindSpots: ['the moves queue: timeout'] })],
    });
    renderLayout('/mappings');
    await vi.waitFor(() => expect(needsYou()).toHaveAccessibleDescription('Could not count what needs you.'));
  });

  it('asks nothing on the appliance, or for somebody in no organisation', () => {
    editionFlag.selfhost = true;
    const view = renderLayout('/confirm');
    view.unmount();
    editionFlag.selfhost = false;
    authState.operator = true;
    authState.tenantCount = 0;
    renderLayout('/access-requests');
    expect(attentionFetch).not.toHaveBeenCalled();
  });
});
