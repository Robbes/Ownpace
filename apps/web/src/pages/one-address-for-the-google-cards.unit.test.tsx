// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * ONE ADDRESS FOR THE GOOGLE CARDS, AND THE TEXT ABOUT THE BUTTON SAID ONCE
 * (workplan 0189 T11, finding F6).
 *
 * Where a deployment does not declare Google's restricted scopes, a Gmail user
 * signs in at Google three times: for the account, for mail and for files. The
 * review walked it on a phone. Each of the three cards had its own *Username*
 * box, the same four paragraphs about the button, two folds, a question and
 * two links. The address typed in the first card left the other two empty.
 * For Google alone the screen was 3,226 pixels and 470 words.
 *
 * What is pinned, in English and in Dutch, on screen 4 of *Start a migration*
 * (`ConnectStep`), with the form each card really draws:
 *
 * - **One line says how often, and for what.** It counts the cards and names
 *   what each sign-in is for, from the kinds that were ticked. With mail and
 *   files alone it says twice.
 * - **The address is typed once.** The first Google card has the box. Each
 *   later one has *Same address as above*, ticked, and no box. What is asked
 *   of Google for that card names the first card's address.
 * - **A card can still take its own.** With the tick off, the card draws its
 *   box again and waits for it.
 * - **A first card that is connected already** hands on what it is connected
 *   as, and so does a first card whose address is saved for a link.
 * - **The lines about the button stand once,** above the cards, and every
 *   button is still described by the line that must be heard before it is
 *   pressed.
 * - **One Google card is as it was:** no line, no tick, its lines in the card.
 */

import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor, fireEvent, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { DISCOVERY_DOMAINS } from '@openmig/shared';
import { LocaleProvider } from '../i18n/index.tsx';
import { STRINGS } from '../i18n/strings.ts';
import type { ConnectionNeed } from '../services/start-plan.ts';

const { googleAuthorize, add, clients } = vi.hoisted(() => ({
  googleAuthorize: vi.fn(),
  add: vi.fn(),
  clients: vi.fn(),
}));

vi.mock('../services/mapping-service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/mapping-service.ts')>()),
  mappingApi: { googleAuthorize, dropboxAuthorize: vi.fn(), microsoftAuthorize: vi.fn() },
  connectionsApi: { list: vi.fn().mockResolvedValue([]), add, addForPerson: vi.fn(), remove: vi.fn(), folders: vi.fn() },
  providerAccountsApi: { get: vi.fn().mockResolvedValue({ google: { domains: ['calendar', 'contact', 'task'], client: 'deployment' } }) },
  providerClientsApi: { get: clients },
}));

import { ConnectStep, type Accounts, type Signed } from './StartMigration.tsx';

type Locale = 'en' | 'nl';
const LOCALES: ReadonlyArray<Locale> = ['en', 'nl'];

/** A key read without the compiler's help, so a missing string fails here, not in tsc. */
const words = (locale: Locale, key: string): string => {
  const s = (STRINGS[locale] as Record<string, string>)[key];
  expect(s, `${locale} has no '${key}'`).toBeTruthy();
  return s as string;
};

/** The three sign-ins of a Gmail user, where Google's restricted scopes are not declared. */
const THREE: ReadonlyArray<ConnectionNeed> = [
  { provider: 'google', card: 'google', types: ['calendar', 'contact'] },
  { provider: 'google', card: 'gmail', types: ['email'] },
  { provider: 'google', card: 'google-drive', types: ['file'] },
];

/** The plan's line, word for word but for *email*, which is this app's word for the kind (0189 F6). */
const THREE_TIMES: Readonly<Record<Locale, string>> = {
  en: 'You sign in at Google three times: for calendar and contacts, for email, and for files. It is the same account each time.',
  nl: 'U meldt zich drie keer aan bij Google: voor agenda en contacten, voor e-mail en voor bestanden. Het is steeds hetzelfde account.',
};
const TWICE: Readonly<Record<Locale, string>> = {
  en: 'You sign in at Google twice: for email and for files. It is the same account each time.',
  nl: 'U meldt zich twee keer aan bij Google: voor e-mail en voor bestanden. Het is steeds hetzelfde account.',
};

/**
 * The step with accounts that remember what is typed, as the page's own do
 * (`useAccounts`), and with what a test says is connected or saved already.
 */
const Step: React.FC<{
  needs: ReadonlyArray<ConnectionNeed>;
  connected?: Readonly<Record<string, Signed>>;
  byLink?: (card: string) => boolean;
  someoneElse?: boolean;
}> = ({ needs, connected = {}, byLink, someoneElse }) => {
  const [typed, setTyped] = React.useState<Record<string, Record<string, string>>>({});
  const [kept, setKept] = React.useState<Record<string, Signed>>({});
  const accounts: Accounts = {
    saved: [],
    loading: false,
    failed: false,
    personName: 'Anna',
    choice: (key) => (connected[key] ?? kept[key])?.connectionId ?? 'new',
    signed: (id) => [...Object.values(connected), ...Object.values(kept)].find((s) => s.connectionId === id),
    keep: (key, connectionId, username) =>
      setKept((prev) => ({ ...prev, [key]: { connectionId, card: key.slice(7), ready: false, username, perMapping: {} } })),
    choose: () => undefined,
    values: (key, initial) => typed[key] ?? { ...initial },
    onValues: (key, initial) => (action) =>
      setTyped((prev) => {
        const current = prev[key] ?? { ...initial };
        return { ...prev, [key]: typeof action === 'function' ? action(current) : action };
      }),
    onAdded: () => undefined,
    failedCheck: () => undefined,
    tryAgain: () => undefined,
    formKey: () => 0,
  };
  return (
    <ConnectStep
      needs={needs}
      accounts={accounts}
      {...(byLink ? { byLink } : {})}
      {...(someoneElse ? { someoneElse } : {})}
    />
  );
};

function drawn(locale: Locale, step: React.ReactNode) {
  globalThis.localStorage.setItem('ownpace.locale', locale);
  return render(
    <LocaleProvider>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>{step}</MemoryRouter>
      </QueryClientProvider>
    </LocaleProvider>,
  );
}

/** The three cards, in the order of the page. */
const cards = (): HTMLElement[] => screen.getAllByRole('listitem');
const usernameBoxes = (locale: Locale, at: HTMLElement = document.body): HTMLElement[] =>
  within(at).queryAllByLabelText(new RegExp(`^${words(locale, 'account.sourceUsername')}`));
const sameAsAbove = (locale: Locale, card: HTMLElement): HTMLInputElement =>
  within(card).getByRole('checkbox', { name: words(locale, 'start.connect.sameAddress') });
const connect = (locale: Locale, card: HTMLElement): HTMLElement =>
  within(card).getByRole('button', { name: words(locale, 'account.google.connect') });
/** The address a card's press named to Google, by the card's own kind. */
const namedFor = (sourceType: string): unknown =>
  googleAuthorize.mock.calls.map(([asked]) => asked as { sourceType?: string; account: string }).find((a) => a.sourceType === sourceType)
    ?.account;

beforeEach(() => {
  vi.clearAllMocks();
  clients.mockResolvedValue({ google: 'deployment', dropbox: 'deployment', microsoft: 'deployment' });
  // Held: these cases ask what a press names, and no window is opened for it.
  googleAuthorize.mockReturnValue(new Promise(() => {}));
  vi.spyOn(window, 'open').mockReturnValue(null);
});
afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
  globalThis.localStorage.removeItem('ownpace.locale');
});

describe('one address for the Google cards (0189 T11, F6)', () => {
  for (const locale of LOCALES) {
    describe(locale, () => {
      it('says once how often Google asks, and for what', () => {
        drawn(locale, <Step needs={THREE} />);
        expect(screen.getByText(THREE_TIMES[locale])).toBeVisible();
        // The sentence it replaces counted, and gave no reason a person could use.
        expect(document.body.textContent).not.toContain(locale === 'nl' ? 'dus dit zijn 3 aanmeldingen' : 'so this takes 3 sign-ins');
      });

      it('says twice where mail and files are all that moves', () => {
        drawn(locale, <Step needs={THREE.slice(1)} />);
        expect(screen.getByText(TWICE[locale])).toBeVisible();
      });

      it('asks for the address once: the later cards say *Same address as above*, ticked, and have no box', async () => {
        drawn(locale, <Step needs={THREE} />);
        const [account, gmail, drive] = cards() as [HTMLElement, HTMLElement, HTMLElement];
        expect(usernameBoxes(locale)).toHaveLength(1);
        expect(usernameBoxes(locale, account)).toHaveLength(1);
        expect(within(account).queryByRole('checkbox', { name: words(locale, 'start.connect.sameAddress') })).toBeNull();
        expect(sameAsAbove(locale, gmail)).toBeChecked();
        expect(sameAsAbove(locale, drive)).toBeChecked();

        // Nothing typed yet: each button waits for the address, and says so.
        await waitFor(() => expect(within(gmail).getByText(words(locale, 'account.consent.needsAccount'))).toBeVisible());
        expect(connect(locale, gmail)).toBeDisabled();

        fireEvent.change(usernameBoxes(locale)[0]!, { target: { value: 'anna@gmail.com' } });
        await waitFor(() => expect(connect(locale, gmail)).toBeEnabled());
        await waitFor(() => expect(connect(locale, drive)).toBeEnabled());
        fireEvent.click(connect(locale, gmail));
        fireEvent.click(connect(locale, drive));
        await waitFor(() => expect(googleAuthorize).toHaveBeenCalledTimes(2));
        expect(namedFor('gmail')).toBe('anna@gmail.com');
        expect(namedFor('google-drive')).toBe('anna@gmail.com');
      });

      it('follows the first card as it is typed, and not what it held at first', async () => {
        drawn(locale, <Step needs={THREE} />);
        const [, gmail] = cards() as [HTMLElement, HTMLElement];
        fireEvent.change(usernameBoxes(locale)[0]!, { target: { value: 'ana@gmail.com' } });
        fireEvent.change(usernameBoxes(locale)[0]!, { target: { value: 'anna@gmail.com' } });
        await waitFor(() => expect(connect(locale, gmail)).toBeEnabled());
        fireEvent.click(connect(locale, gmail));
        await waitFor(() => expect(googleAuthorize).toHaveBeenCalledTimes(1));
        expect(namedFor('gmail')).toBe('anna@gmail.com');
      });

      it('lets a card take an address of its own, and waits for it', async () => {
        drawn(locale, <Step needs={THREE} />);
        const [, gmail, drive] = cards() as [HTMLElement, HTMLElement, HTMLElement];
        fireEvent.change(usernameBoxes(locale)[0]!, { target: { value: 'anna@gmail.com' } });
        await waitFor(() => expect(connect(locale, drive)).toBeEnabled());

        fireEvent.click(sameAsAbove(locale, drive));
        expect(sameAsAbove(locale, drive)).not.toBeChecked();
        const own = usernameBoxes(locale, drive);
        expect(own).toHaveLength(1);
        expect(own[0]).toHaveValue('');
        await waitFor(() => expect(connect(locale, drive)).toBeDisabled());
        fireEvent.change(own[0]!, { target: { value: 'work@example.org' } });
        await waitFor(() => expect(connect(locale, drive)).toBeEnabled());
        fireEvent.click(connect(locale, drive));
        await waitFor(() => expect(googleAuthorize).toHaveBeenCalledTimes(1));
        expect(namedFor('google-drive')).toBe('work@example.org');
        // The other card still follows the first.
        expect(usernameBoxes(locale, gmail)).toHaveLength(0);

        // Ticked again, the box goes and the card follows the first once more.
        fireEvent.click(sameAsAbove(locale, drive));
        expect(usernameBoxes(locale, drive)).toHaveLength(0);
        fireEvent.click(connect(locale, drive));
        await waitFor(() => expect(googleAuthorize).toHaveBeenCalledTimes(2));
        expect(googleAuthorize.mock.calls[1]![0]).toMatchObject({ sourceType: 'google-drive', account: 'anna@gmail.com' });
      });

      it('hands on what the first card is connected as, once it is', async () => {
        const connected = {
          'source:google': { connectionId: 'c-account', card: 'google', ready: true, username: 'anna@gmail.com', perMapping: {} },
        };
        drawn(locale, <Step needs={THREE} connected={connected} />);
        const [account, gmail] = cards() as [HTMLElement, HTMLElement];
        // The first card is done: no form, and so no box anywhere.
        expect(within(account).getByText(words(locale, 'start.connect.as').replace('{account}', 'anna@gmail.com'))).toBeVisible();
        expect(usernameBoxes(locale)).toHaveLength(0);
        await waitFor(() => expect(connect(locale, gmail)).toBeEnabled());
        fireEvent.click(connect(locale, gmail));
        await waitFor(() => expect(googleAuthorize).toHaveBeenCalledTimes(1));
        expect(namedFor('gmail')).toBe('anna@gmail.com');
      });

      it('hands on an address that is typed for a link, where mail and files are signed in to together', async () => {
        // Somebody else's accounts, on the narrow default: the account by a link, mail and files together.
        drawn(locale, <Step needs={THREE} someoneElse byLink={(card) => card === 'google'} />);
        const [, gmail] = cards() as [HTMLElement, HTMLElement];
        const theirs = screen.getByLabelText(
          words(locale, 'start.connect.theirAddress').replace('{provider}', 'Google').replace('{person}', 'Anna'),
        );
        expect(sameAsAbove(locale, gmail)).toBeChecked();
        fireEvent.change(theirs, { target: { value: 'anna@gmail.com' } });
        await waitFor(() => expect(connect(locale, gmail)).toBeEnabled());
        fireEvent.click(connect(locale, gmail));
        await waitFor(() => expect(googleAuthorize).toHaveBeenCalledTimes(1));
        expect(namedFor('gmail')).toBe('anna@gmail.com');
      });

      it('says the lines about the button once, above the cards, and every button is still described by the one to hear first', async () => {
        drawn(locale, <Step needs={THREE} />);
        const list = screen.getByRole('list');
        for (const key of ['account.google.connect.hint', 'account.google.readsOnly', 'account.google.inAppBrowser', 'account.consent.legal']) {
          const said = screen.getAllByText((_, el) => el?.tagName === 'P' && (el.textContent ?? '').startsWith(words(locale, key)));
          expect(said, `${key} is said ${said.length} times`).toHaveLength(1);
          expect(list.contains(said[0]!), `${key} is said inside a card`).toBe(false);
          expect(said[0]!.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING, `${key} stands under the cards`).not.toBe(0);
        }
        fireEvent.change(usernameBoxes(locale)[0]!, { target: { value: 'anna@gmail.com' } });
        for (const card of cards()) {
          await waitFor(() => expect(connect(locale, card)).toBeEnabled());
          expect(connect(locale, card)).toHaveAccessibleDescription(words(locale, 'account.google.inAppBrowser'));
        }
      });

      it('leaves one Google card as it was: no line, no tick, and its lines in the card', () => {
        // Every kind in one card: what a stack that declares the restricted scopes asks for.
        drawn(locale, <Step needs={[{ provider: 'google', card: 'google', types: [...DISCOVERY_DOMAINS] }]} />);
        const [only] = cards() as [HTMLElement];
        expect(screen.queryByText(/Google (three times|twice)|(drie|twee) keer aan bij Google/)).toBeNull();
        expect(screen.queryByRole('checkbox', { name: words(locale, 'start.connect.sameAddress') })).toBeNull();
        expect(usernameBoxes(locale, only)).toHaveLength(1);
        expect(within(only).getByText(words(locale, 'account.google.connect.hint'))).toBeVisible();
      });

      it('carries nothing to another provider’s card', () => {
        const mixed: ReadonlyArray<ConnectionNeed> = [...THREE.slice(1), { provider: 'imap', card: 'imap', types: ['email'] }];
        drawn(locale, <Step needs={mixed} />);
        const [, drive, other] = cards() as [HTMLElement, HTMLElement, HTMLElement];
        expect(sameAsAbove(locale, drive)).toBeChecked();
        expect(within(other).queryByRole('checkbox', { name: words(locale, 'start.connect.sameAddress') })).toBeNull();
        expect(usernameBoxes(locale, other)).toHaveLength(1);
      });
    });
  }
});
