// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A FAMILY FINDS ITS PROVIDER FIRST (workplan 0189 T12, finding F11; the owner
 * said yes on 2026-12-29).
 *
 * *Add an account* asked *Source or destination?* and then offered fifteen
 * cards, sorted by technique: some 3,000 pixels on a phone. Somebody who looks
 * for their provider met *Via the Graph API* second. And the card for any
 * other mail provider was called *IMAP* there, and *Another mail provider* in
 * *Start a migration*.
 *
 * Pinned here, in both languages:
 *
 * - the cards a family needs come first, in the order *Start a migration* has
 *   its tiles, and every other card is under *More ways to connect*, which is
 *   closed until somebody opens it;
 * - there is one Google card among them (the owner, 2026-12-29: *"I want the
 *   one Google card that covers everything, so we dont confuse people"*), and
 *   its line says what it covers on this deployment;
 * - each of the first is a card that a tile of *Start a migration* leads to,
 *   and the one such tile that is left under the fold is Box, which takes an
 *   administrator of the enterprise to connect;
 * - the fold is a button that says whether it is open, and keeps the focus;
 * - it is still open when the list comes back after a pick under it;
 * - a card has the name here that *Start a migration* gives it;
 * - the new account form asks which of the two accounts this is.
 *
 * What a phone's window shows of it, and the keyboard, is the browser suite's.
 */

import React from 'react';
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { DISCOVERY_DOMAINS } from '@openmig/shared';

const { list, accounts } = vi.hoisted(() => ({ list: vi.fn(), accounts: vi.fn() }));
const edition = vi.hoisted(() => ({ selfhost: false }));
vi.mock('../services/edition.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/edition.ts')>()),
  isSelfHost: () => edition.selfhost,
}));
vi.mock('../services/mapping-service', () => ({
  mappingApi: {},
  connectionsApi: { list },
  providerAccountsApi: { get: accounts },
  providerClientsApi: { get: vi.fn().mockResolvedValue({}) },
}));

import { FrontDoorChooser } from './FrontDoorChooser.tsx';
import { FIRST_CARDS, cardsInTwoParts, frontDoorCards, type FrontDoorCard } from './front-door-cards.ts';
import Connections from '../pages/Connections.tsx';
import { START_PROVIDERS, connectionsFor, offers } from '../services/start-plan.ts';
import { LocaleProvider } from '../i18n/index.tsx';
import type { Locale } from '../i18n/strings.ts';

const FAMILY = {
  source: ['google', 'microsoft', 'apple', 'dropbox', 'imap'],
  target: ['soverin', 'nextcloud', 'cirrux', 'infomaniak', 'imap'],
} as const;

const MORE = { en: 'More ways to connect', nl: 'Meer manieren om te verbinden' } as const;
const ANOTHER = { en: 'Choose another provider', nl: 'Andere aanbieder kiezen' } as const;

const Harness: React.FC<{ role: 'source' | 'target'; only?: ReadonlyArray<string> }> = ({ role, only }) => {
  const [picked, setPicked] = React.useState('');
  return (
    <LocaleProvider>
      <FrontDoorChooser
        cards={frontDoorCards(role).filter((c) => only === undefined || only.includes(c.id))}
        role={role}
        selectedId={picked}
        onPick={(card: FrontDoorCard) => setPicked(card.id)}
        onChooseAnother={() => setPicked('')}
        gridClass="sm:grid-cols-2"
      />
    </LocaleProvider>
  );
};

/** The cards a person can press now, in the order they stand. */
const cards = (): string[] => [...document.querySelectorAll<HTMLElement>('button[data-card]')].map((b) => b.dataset.card!);
const card = (id: string): HTMLElement => document.querySelector<HTMLElement>(`button[data-card="${id}"]`)!;
const fold = (locale: Locale = 'en'): HTMLElement => screen.getByRole('button', { name: MORE[locale] });
const inLocale = (locale: Locale): void => globalThis.localStorage.setItem('ownpace.locale', locale);

beforeEach(() => {
  globalThis.localStorage.clear();
  list.mockReset().mockResolvedValue([]);
  accounts.mockReset().mockResolvedValue({});
  edition.selfhost = false;
});
afterEach(cleanup);

describe('the cards in two parts', () => {
  it.each(['source', 'target'] as const)('%s: what a family needs first, and each other card under the fold once', (role) => {
    const { first, more } = cardsInTwoParts(frontDoorCards(role), role);
    expect(first.map((c) => c.id)).toEqual(FAMILY[role]);
    expect([...first, ...more].map((c) => c.id).sort()).toEqual(frontDoorCards(role).map((c) => c.id).sort());
    expect(more.length).toBeGreaterThan(0);
  });

  it('the first are what the tiles of Start a migration lead to, without the protocols, and without Box', () => {
    const served = { google: DISCOVERY_DOMAINS };
    const byName = START_PROVIDERS.filter((p) => !['caldav', 'carddav', 'webdav'].includes(p));
    const led = byName.flatMap((provider) =>
      connectionsFor(provider, offers(provider, served), served).map((need) => need.card),
    );
    expect(led.filter((id) => !(FIRST_CARDS.source as ReadonlyArray<string>).includes(id))).toEqual(['box']);
    expect(FIRST_CARDS.source.filter((id) => !led.includes(id))).toEqual([]);
    // In the order of the tiles.
    const tiles = FIRST_CARDS.source.map((id) => byName.findIndex((p) => p === id));
    expect(tiles).toEqual([...tiles].sort((a, b) => a - b));
  });
});

describe.each(['en', 'nl'] as const)('the list, before a pick (%s)', (locale) => {
  beforeEach(() => inLocale(locale));

  it.each(['source', 'target'] as const)('%s: the first cards alone, and a closed fold under them', (role) => {
    render(<Harness role={role} />);
    expect(cards()).toEqual(FAMILY[role]);
    expect(fold(locale)).toHaveAttribute('aria-expanded', 'false');
    const last = card(FAMILY[role][FAMILY[role].length - 1]!);
    expect(last.compareDocumentPosition(fold(locale)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it.each(['source', 'target'] as const)('%s: opened, every other card stands under it, and pressed again it closes', (role) => {
    render(<Harness role={role} />);
    const press = fold(locale);
    press.focus();
    fireEvent.click(press);
    expect(fold(locale), 'the fold is another button now').toBe(press);
    expect(press).toHaveAttribute('aria-expanded', 'true');
    expect(document.activeElement, 'the fold gave the focus away').toBe(press);
    const under = cards().slice(FAMILY[role].length);
    expect(cards().slice(0, FAMILY[role].length)).toEqual(FAMILY[role]);
    expect([...under].sort()).toEqual(
      frontDoorCards(role).map((c) => c.id).filter((id) => !(FAMILY[role] as ReadonlyArray<string>).includes(id)).sort(),
    );
    expect(press.compareDocumentPosition(card(under[0]!)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // What the button says it opens is what holds them.
    const held = document.getElementById(press.getAttribute('aria-controls')!)!;
    expect(within(held).getAllByRole('button').filter((b) => b.dataset.card)).toHaveLength(under.length);

    fireEvent.click(press);
    expect(cards()).toEqual(FAMILY[role]);
    expect(press).toHaveAttribute('aria-expanded', 'false');
    expect(document.activeElement).toBe(press);
  });

  it('a card has the name Start a migration gives it', () => {
    render(<Harness role="source" />);
    fireEvent.click(fold(locale));
    const names =
      locale === 'en'
        ? { imap: 'Another mail provider', caldav: 'Calendar server (CalDAV)', carddav: 'Contacts server (CardDAV)', webdav: 'File server (WebDAV)' }
        : { imap: 'Een andere mailaanbieder', caldav: 'Agendaserver (CalDAV)', carddav: 'Contactenserver (CardDAV)', webdav: 'Bestandsserver (WebDAV)' };
    for (const [id, name] of Object.entries(names)) expect(within(card(id)).getByText(name), id).toBeInTheDocument();
    // Somebody who looks for IMAP finds it on the card that is it.
    expect(card('imap')).toHaveTextContent('IMAP');
  });

  it('a destination keeps the protocol’s name, as “Where does it go?” says it', () => {
    render(<Harness role="target" />);
    fireEvent.click(fold(locale));
    for (const [id, name] of Object.entries({ imap: 'IMAP', jmap: 'JMAP', caldav: 'CalDAV', carddav: 'CardDAV', webdav: 'WebDAV' })) {
      expect(within(card(id)).getByText(name), id).toBeInTheDocument();
    }
  });

  it('the picked card keeps that name', () => {
    render(<Harness role="source" />);
    fireEvent.click(card('imap'));
    expect(
      screen.getByRole('group', { name: locale === 'en' ? 'Chosen: Another mail provider' : 'Gekozen: Een andere mailaanbieder' }),
    ).toBeInTheDocument();
  });
});

describe('the fold and a pick', () => {
  it('is still open when the list comes back after a pick under it', () => {
    render(<Harness role="source" />);
    fireEvent.click(fold());
    const all = cards();
    fireEvent.click(card('box'));
    fireEvent.click(screen.getByRole('button', { name: ANOTHER.en }));
    expect(fold()).toHaveAttribute('aria-expanded', 'true');
    expect(cards()).toEqual(all);
  });

  it('is not drawn where nothing would be under it', () => {
    render(<Harness role="source" only={['google', 'imap']} />);
    expect(cards()).toEqual(['google', 'imap']);
    expect(screen.queryByRole('button', { name: MORE.en })).toBeNull();
  });
});

describe('Add an account asks which account this is', () => {
  const open = async (locale: Locale) => {
    inLocale(locale);
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <LocaleProvider>
          <MemoryRouter>
            <Connections />
          </MemoryRouter>
        </LocaleProvider>
      </QueryClientProvider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: locale === 'en' ? 'Add an account' : 'Account toevoegen' }));
  };

  it.each([
    ['en', 'Is this the account you are leaving, or the one you are moving to?', ['Sources', 'Destinations']],
    ['nl', 'Is dit het account waar u weggaat, of het account waar u naartoe gaat?', ['Bronnen', 'Bestemmingen']],
  ] as const)('%s: the question, with the two lists as its answers, in its order', async (locale, question, answers) => {
    await open(locale);
    const group = screen.getByRole('radiogroup', { name: question });
    expect(screen.getByText(question)).toBeInTheDocument();
    expect(within(group).getAllByRole('radio').map((r) => r.textContent)).toEqual(answers);
  });

  const EVERYTHING = {
    en: 'One Google account, one sign-in: mail, calendars, tasks, contacts and files.',
    nl: 'Eén Google-account, één aanmelding: e-mail, agenda’s, taken, contacten en bestanden.',
  } as const;
  const WITHOUT = {
    en: 'One Google account for calendars, contacts and tasks (no mail, no files)',
    nl: 'Eén Google-account voor agenda’s, contacten en taken (geen e-mail, geen bestanden)',
  } as const;

  it.each(['en', 'nl'] as const)('%s: the one Google card says that it covers everything, where it does', async (locale) => {
    accounts.mockResolvedValue({ google: { domains: DISCOVERY_DOMAINS, client: 'deployment' } });
    await open(locale);
    await waitFor(() => expect(card('google')).toHaveTextContent(EVERYTHING[locale]));
    expect(cards().filter((id) => /^g(oogle|mail)/.test(id))).toEqual(['google']);
  });

  it.each([
    ['en', 'it says so', { google: { domains: ['calendar', 'contact', 'task'], client: 'deployment' } }],
    ['nl', 'it says so', { google: { domains: ['calendar', 'contact', 'task'], client: 'deployment' } }],
    ['en', 'it does not say', {}],
  ] as const)('%s: where the service cannot read mail and files that way, the line says so (%s)', async (locale, _why, served) => {
    accounts.mockResolvedValue(served);
    await open(locale);
    await waitFor(() => expect(accounts).toHaveBeenCalled());
    expect(card('google')).toHaveTextContent(WITHOUT[locale]);
    expect(card('google')).not.toHaveTextContent(EVERYTHING[locale]);
    // The two cards that do read them are under the fold.
    fireEvent.click(fold(locale));
    expect(cards()).toEqual(expect.arrayContaining(['gmail', 'google-drive']));
  });

  it('an appliance is not asked, since it has no such answer, and the card names the three it reads', async () => {
    edition.selfhost = true;
    await open('en');
    expect(card('google')).toHaveTextContent(WITHOUT.en);
    expect(accounts).not.toHaveBeenCalled();
  });

  it('the other side starts with its fold closed', async () => {
    await open('en');
    fireEvent.click(fold());
    expect(fold()).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(screen.getByRole('radio', { name: 'Destinations' }));
    await waitFor(() => expect(cards()).toEqual(FAMILY.target));
    expect(fold()).toHaveAttribute('aria-expanded', 'false');
  });
});
