// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A PERMISSION DESCRIBED AS IT IS (workplan 0144 T3 (a) and (c)).
 *
 * The readiness review of 2026-09-23 found the grant page opening a green box
 * with *"Read-only."* directly above the scope Google was about to record. For
 * a Gmail link that scope is `https://mail.google.com/`, and Google's own
 * screen, one click later, says the app may read, send and permanently delete
 * all mail. Calendars and contacts are the same: `auth/calendar` and
 * `auth/carddav` allow changes. Only Drive and Tasks are asked for with a scope
 * Google itself holds to reading. And the wizard's *Connect with Google* said
 * nothing about it at all, so the first a tester heard of "delete all your
 * email" was Google's page.
 *
 * What is true on both: Ownpace only reads, whatever the permission allows.
 * The page and the line now say that, and say "read-only" only where Google
 * enforces it.
 *
 * What is pinned, in English and in Dutch:
 *  1. the grant page, for a grant Google does not hold to reading, says Ownpace
 *     only reads and that Google describes the permission more broadly, and its
 *     box does not open with "Read-only" / "Alleen lezen"; for one Google does
 *     hold to reading, it does;
 *  2. one line sits beside *Connect with Google*, in the consent panel the
 *     Accounts page and *Start a migration* share (the wizard, which had its
 *     own button, retired: 0153 D5), when the consent asks for mail,
 *     calendars or contacts, and not for Drive or Tasks alone, nor beside
 *     another provider's button. The deployment's app or the person's own
 *     makes no difference: the scope Google shows is the same. What the
 *     deployment does decide is which faces a consent may ask for at all, and
 *     a tick outside that answer asks Google for nothing, so it brings no line.
 *     The line is §3's two sentences, whole: which three, and that Ownpace
 *     only reads and changes and deletes nothing.
 */

import React from 'react';
import { render, screen, fireEvent, waitFor, cleanup, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { credentialFieldsFor } from '@openmig/shared';
import { LocaleProvider } from './i18n/index.tsx';
import { STRINGS } from './i18n/strings.ts';

const { readMock, clients } = vi.hoisted(() => ({ readMock: vi.fn(), clients: vi.fn() }));

vi.mock('./services/grant-service.ts', () => ({
  grantApi: { read: readMock, authorize: vi.fn() },
}));
vi.mock('./services/link-report-service.ts', () => ({
  linkReportApi: { available: vi.fn().mockResolvedValue(false), send: vi.fn() },
}));
vi.mock('./services/mapping-service', () => ({
  mappingApi: {
    create: vi.fn(),
    googleAuthorize: vi.fn(),
    dropboxAuthorize: vi.fn(),
    microsoftAuthorize: vi.fn(),
    listSharedDrives: vi.fn(),
    listSharedFolders: vi.fn(),
    listDropboxSharedFolders: vi.fn(),
  },
  connectionsApi: {
    list: vi.fn().mockResolvedValue([]),
    add: vi.fn().mockResolvedValue({ ok: false, reason: 'not in this test' }),
    rotate: vi.fn(),
    test: vi.fn(),
  },
  providerAccountsApi: { get: vi.fn().mockResolvedValue({}) },
  providerClientsApi: { get: clients },
  setupApi: { get: vi.fn(), setStep: vi.fn() },
}));

import Grant from './pages/Grant.tsx';
import { ProviderConsentPanel, useProviderConsent } from './components/ProviderConsent.tsx';

type Locale = 'en' | 'nl';
const LOCALES: ReadonlyArray<Locale> = ['en', 'nl'];

/** A key read without the compiler's help, so a missing string fails here, not in tsc. */
const words = (locale: Locale, key: string): string => {
  const s = (STRINGS[locale] as Record<string, string>)[key];
  expect(s, `${locale} has no '${key}'`).toBeTruthy();
  return s as string;
};

/** How the box opened before this task, in each language. */
const READ_ONLY_OPENING: Readonly<Record<Locale, RegExp>> = { en: /^Read-only\./, nl: /^Alleen lezen\./ };
/** What the broader sentence has to name, in each language: the three whose permission can write. */
const THE_THREE: Readonly<Record<Locale, RegExp>> = {
  en: /mail, calendars and contacts/,
  nl: /e-mail, agenda’s en contacten/,
};
/**
 * What the line beside the button promises, in §3's words: Ownpace only reads,
 * and changes AND deletes nothing. Deletion is the word Google's screen uses
 * ("permanently delete"), so it is the one a tester is most likely to worry
 * about, and a line that dropped it would answer the smaller fear.
 */
const THE_PROMISE: Readonly<Record<Locale, RegExp>> = {
  en: /Ownpace only reads: it changes and deletes nothing/,
  nl: /Ownpace leest alleen; het wijzigt en verwijdert niets/,
};

function wrap(locale: Locale, node: React.ReactNode, path: string, route: string) {
  globalThis.localStorage.setItem('ownpace.locale', locale);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <LocaleProvider>
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path={route} element={node} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </LocaleProvider>,
  );
}

const SUBJECT = {
  organisation: 'Acme Legal',
  checkedCompany: null,
  askedBy: 'owner@example.org',
  organisationPhone: null,
  domains: ['email'],
  scope: 'https://mail.google.com/ openid https://www.googleapis.com/auth/userinfo.email',
  from: 'someone@example.invalid',
  to: { provider: 'nextcloud', host: 'cloud.example.org', account: 'dest@example.org' },
  expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
};

beforeEach(() => {
  vi.clearAllMocks();
  globalThis.sessionStorage.clear();
  clients.mockResolvedValue({ google: 'deployment', dropbox: 'deployment', microsoft: 'deployment' });
});
afterEach(() => {
  cleanup();
  globalThis.localStorage.removeItem('ownpace.locale');
});

/** The green box's sentence: the one `<span>` beside the shield. */
async function boxText(): Promise<string> {
  const button = await screen.findByRole('button', { name: /Continue with Google|Doorgaan met Google/ });
  const box = button.ownerDocument.querySelector('.bg-green-50');
  expect(box, 'the grant page has no box above the scope').not.toBeNull();
  return (box as HTMLElement).textContent ?? '';
}

describe('the grant page says "read-only" only where Google enforces it (0144 T3 (c))', () => {
  for (const locale of LOCALES) {
    it(`${locale}: a grant Google does not hold to reading says Ownpace only reads, and that Google describes more`, async () => {
      readMock.mockResolvedValue({ ...SUBJECT, readOnlyAtProvider: false });
      wrap(locale, <Grant />, '/grant/abc.def', '/grant/:link');
      const text = await boxText();
      expect(text).toBe(words(locale, 'grant.readsOnly'));
      expect(text).not.toMatch(READ_ONLY_OPENING[locale]);
      expect(text).toMatch(THE_THREE[locale]);
      // Everything the old box promised that stays true is still said.
      expect(text).toMatch(locale === 'en' ? /never deletes or changes/ : /verwijdert of wijzigt nooit/);
      expect(text).toMatch(locale === 'en' ? /Nobody else sees your password/ : /Niemand anders ziet uw wachtwoord/);
    });

    it(`${locale}: a grant Google holds to reading keeps "Read-only", which is then true`, async () => {
      readMock.mockResolvedValue({
        ...SUBJECT,
        domains: ['task'],
        scope: 'https://www.googleapis.com/auth/tasks.readonly openid https://www.googleapis.com/auth/userinfo.email',
        readOnlyAtProvider: true,
      });
      wrap(locale, <Grant />, '/grant/abc.def', '/grant/:link');
      const text = await boxText();
      expect(text).toBe(words(locale, 'grant.readOnly'));
      expect(text).toMatch(READ_ONLY_OPENING[locale]);
    });
  }
});

/** The Connections page's consent, without the page around it. */
const Panel: React.FC<{ type: string; values: Record<string, string> }> = ({ type, values }) => {
  const consent = useProviderConsent({
    role: 'source',
    type,
    fields: credentialFieldsFor('source', type),
    values,
    onToken: () => {},
    onForget: () => {},
    refusalText: (e) => String(e),
  });
  return <ProviderConsentPanel consent={consent} />;
};

const renderPanel = (locale: Locale, type: string) =>
  wrap(
    locale,
    <Panel type={type} values={{ username: 'owner@example.invalid' }} />,
    '/connections',
    '/connections',
  );

/**
 * A new account starts with every face ticked (the owner, 2026-12-22: "Yes. By
 * default a user want to be able to migrate all. So tick all by default.").
 * Untick them all, so a case can tick exactly the one it is about.
 */
async function untickEvery(locale: Locale): Promise<void> {
  const legend = await screen.findByText(words(locale, 'connections.googleFaces'));
  const set = legend.closest('fieldset') as HTMLElement;
  const boxes = (): HTMLInputElement[] => within(set).getAllByRole('checkbox') as HTMLInputElement[];
  await waitFor(() => expect(boxes().length).toBeGreaterThan(0));
  for (const box of boxes()) if (box.checked) fireEvent.click(box);
  await waitFor(() => expect(boxes().some((x) => x.checked)).toBe(false));
}

/** Whether the line sits beside this button: inside the block the button is in. */
function lineBeside(locale: Locale, button: HTMLElement): HTMLElement | null {
  const line = screen.queryByText(words(locale, 'account.google.readsOnly'));
  if (line) expect(button.parentElement, 'the line is not beside the button').toContainElement(line);
  return line;
}

describe('one line beside Connect with Google, in the consent panel (0144 T3 (a))', () => {
  for (const locale of LOCALES) {
    const connect = () =>
      screen.getByRole('button', { name: words(locale, 'account.google.connect') });

    it(`${locale}: a Google account with calendars ticked shows it`, async () => {
      renderPanel(locale, 'google');
      await untickEvery(locale);
      fireEvent.click(await screen.findByLabelText(words(locale, 'domain.calendar')));
      const line = lineBeside(locale, connect());
      expect(line).not.toBeNull();
      // Which three, and the whole promise: reads only, changes and deletes nothing.
      expect(line!.textContent).toMatch(THE_THREE[locale]);
      expect(line!.textContent).toMatch(THE_PROMISE[locale]);
    });

    it(`${locale}: a Google account with tasks alone does not`, async () => {
      renderPanel(locale, 'google');
      await untickEvery(locale);
      fireEvent.click(await screen.findByLabelText(words(locale, 'domain.task')));
      expect(lineBeside(locale, connect())).toBeNull();
    });

    for (const [type, shown] of [
      ['gmail', true],
      ['google-calendar', true],
      ['google-contacts', true],
      ['google-drive', false],
    ] as const) {
      it(`${locale}: the ${type} card ${shown ? 'shows it' : 'does not'}`, async () => {
        renderPanel(locale, type);
        await waitFor(() => expect(connect()).toBeTruthy());
        expect(lineBeside(locale, connect()) !== null).toBe(shown);
      });
    }

    for (const [type, provider] of [
      ['dropbox', 'dropbox'],
      ['microsoft', 'microsoft'],
    ] as const) {
      it(`${locale}: ${type}'s own button carries no Google line`, async () => {
        renderPanel(locale, type);
        expect(
          await screen.findByRole('button', { name: words(locale, `account.${provider}.connect`) }),
        ).toBeTruthy();
        expect(screen.queryByText(words(locale, 'account.google.readsOnly'))).toBeNull();
      });
    }
  }
});

