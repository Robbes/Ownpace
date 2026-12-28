// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHAT YOU ACCEPTED, AND WHEN: *PRIVACY AND CONDITIONS* IN THE MENU (workplan
 * 0189 T6, finding F5).
 *
 * The screen that asks for the yes says *"We record which version of each text
 * you accepted, in which language, and when."* After the yes the three texts
 * stood in no menu, and nobody could read that record back. A person who
 * wonders a week later what they agreed to had to find the site.
 *
 * So the menu has *Privacy and conditions*, by *Sign out*. Its page links
 * each text in the reader's language and says under it *You accepted version
 * 1.0 on December 28, 2026.*, from the record's own time
 * (`legal_acceptance.accepted_at`, which `GET /api/me` now sends).
 *
 * HELD HERE:
 *  - the day is written in words, in the reader's language;
 *  - a text accepted before the answer carried a time still says its version;
 *  - a deployment that asks nobody shows the texts and claims no yes;
 *  - a read that failed says so, and is never an empty page (hard rule 9).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { LocaleProvider } from '../i18n/index.tsx';

const { meMock, stage } = vi.hoisted(() => ({ meMock: vi.fn(), stage: { alpha: true } }));

vi.mock('../services/session.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/session.ts')>();
  return { ...actual, fetchMeSignedIn: meMock };
});
vi.mock('../components/AlphaNote.tsx', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../components/AlphaNote.tsx')>();
  return { ...actual, isAlpha: () => stage.alpha };
});

import Conditions from './Conditions.tsx';
import { useAuthStore } from '../stores/auth-store.ts';

const SITE = 'https://www.ownpace.eu';
/** Midday in Greenwich: the same day in every time zone a suite runs in. */
const WHEN = '2026-12-28T12:00:00.000Z';

const accepted = (overrides: Partial<Record<'alpha' | 'privacy' | 'terms', { acceptedAt?: string }>> = {}) =>
  (['alpha', 'privacy', 'terms'] as const).map((document) => ({
    document,
    version: '1.0',
    accepted: true,
    ...(overrides[document] ?? { acceptedAt: WHEN }),
  }));

const me = (acceptance?: unknown) => ({
  userId: 'tester',
  email: 'tester@example.invalid',
  tenantId: 't-1',
  tenants: [],
  invitations: [],
  operator: false,
  ...(acceptance ? { acceptance } : {}),
});

function drawn(locale: 'en' | 'nl' = 'en') {
  window.localStorage.setItem('ownpace.locale', locale);
  return render(
    <LocaleProvider>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>
          <Conditions />
        </MemoryRouter>
      </QueryClientProvider>
    </LocaleProvider>,
  );
}

/** Each text as the page lists it: its link's name, where it goes, and the line under it. */
const listed = () =>
  within(screen.getByRole('list'))
    .getAllByRole('listitem')
    .map((item) => {
      const link = within(item).getByRole('link');
      return [link.textContent, link.getAttribute('href'), item.querySelector('p')?.textContent ?? null];
    });

beforeEach(() => {
  vi.resetAllMocks();
  stage.alpha = true;
  useAuthStore.setState({ tenantId: 't-1' });
});
afterEach(() => window.localStorage.removeItem('ownpace.locale'));

describe('Privacy and conditions: what a person accepted, and when', () => {
  it('links each text and says the version and the day, in words', async () => {
    meMock.mockResolvedValue(me({ due: false, documents: accepted() }));
    drawn();

    expect(await screen.findByRole('heading', { level: 1, name: 'Privacy and conditions' })).toBeInTheDocument();
    expect(await screen.findByRole('list')).toBeInTheDocument();
    expect(screen.getByText('What you accepted in this organisation, and when.')).toBeInTheDocument();
    expect(listed()).toEqual([
      ['Alpha conditions (opens in a new tab)', `${SITE}/alpha.html`, 'You accepted version 1.0 on December 28, 2026.'],
      ['Privacy policy (opens in a new tab)', `${SITE}/privacy.html`, 'You accepted version 1.0 on December 28, 2026.'],
      ['Terms of service (opens in a new tab)', `${SITE}/terms.html`, 'You accepted version 1.0 on December 28, 2026.'],
    ]);
    // A new tab, and the text's page cannot reach back.
    for (const link of within(screen.getByRole('list')).getAllByRole('link')) {
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }
  });

  it('says it in Dutch, with the Dutch texts and the day as Dutch writes it', async () => {
    meMock.mockResolvedValue(me({ due: false, documents: accepted() }));
    drawn('nl');

    expect(await screen.findByRole('heading', { level: 1, name: 'Privacy en voorwaarden' })).toBeInTheDocument();
    await screen.findByRole('list');
    expect(screen.getByText('Wat u in deze organisatie hebt aanvaard, en wanneer.')).toBeInTheDocument();
    expect(listed().map(([, href, line]) => [href, line])).toEqual([
      [`${SITE}/nl/alpha.html`, 'U hebt versie 1.0 aanvaard op 28 december 2026.'],
      [`${SITE}/nl/privacy.html`, 'U hebt versie 1.0 aanvaard op 28 december 2026.'],
      [`${SITE}/nl/voorwaarden.html`, 'U hebt versie 1.0 aanvaard op 28 december 2026.'],
    ]);
  });

  it('still says the version where the answer carries no time', async () => {
    meMock.mockResolvedValue(me({ due: false, documents: accepted({ terms: {} }) }));
    drawn();

    await screen.findByRole('list');
    expect(listed().map(([, , line]) => line)).toEqual([
      'You accepted version 1.0 on December 28, 2026.',
      'You accepted version 1.0 on December 28, 2026.',
      'You accepted version 1.0.',
    ]);
  });

  it('shows the texts and claims no yes where this deployment asks nobody', async () => {
    stage.alpha = false;
    meMock.mockResolvedValue(me());
    drawn();

    await screen.findByRole('list');
    expect(listed()).toEqual([
      ['Privacy policy (opens in a new tab)', `${SITE}/privacy.html`, null],
      ['Terms of service (opens in a new tab)', `${SITE}/terms.html`, null],
    ]);
    expect(document.body.textContent).not.toMatch(/You accepted/);
  });

  it('says so when the record could not be read, and reads again on Try again', async () => {
    meMock.mockRejectedValueOnce(new Error('down'));
    meMock.mockResolvedValue(me({ due: false, documents: accepted() }));
    const user = userEvent.setup();
    drawn();

    expect(await screen.findByRole('alert')).toHaveTextContent(/^Your account could not be read\./);
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByRole('list');
    expect(listed()).toHaveLength(3);
  });
});
