// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * ONE LINK MADE FOR A PERSON (ADR-0035, amended 2026-11-26; workplan 0176 T4,
 * §8, §12; the owner: *"Yes, we work with one link."*).
 *
 * A person's page in the app had two sections, one that made a grant link and
 * one that made a progress link, and the person was sent two addresses. They
 * are one section now, *A link for {name}*:
 *
 * - **it makes the one link**, after the tick, with the voice chosen for them;
 * - **the member's one choice is how long they can connect** (D5): 30 days
 *   first, or 7 or 1. The page's ninety days are not asked;
 * - **what was made says both dates**: until when they can connect, and until
 *   when the page works. The message to send says the first;
 * - **the sheet to print is under the link's own address**;
 * - **the list holds every link of theirs**: the one link with both its
 *   dates, and a grant link or a progress link sent before, each named for
 *   what it is, so the member can tell which to revoke;
 * - in Dutch.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { LocaleProvider } from '../i18n/index.tsx';

const { issueMock, revokeMock, memberList, auth } = vi.hoisted(() => ({
  issueMock: vi.fn(),
  revokeMock: vi.fn(),
  memberList: vi.fn(),
  auth: { user: { id: 'pat', email: 'pat@example.org', name: 'Pat', role: 'owner' }, tenantId: 'acme' },
}));

vi.mock('../services/grant-link-service.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/grant-link-service.ts')>();
  return { ...actual, personLinkApi: { list: vi.fn(), issue: issueMock, revoke: revokeMock } };
});
vi.mock('../services/mapping-service.ts', () => ({ memberApi: { list: memberList, setMine: vi.fn() } }));
vi.mock('../stores/auth-store.ts', () => ({ useAuthStore: () => auth }));
vi.mock('../services/edition.ts', () => ({ isSelfHost: () => false }));
vi.mock('../services/api.ts', () => ({ default: {}, serverMessage: () => 'a server sentence' }));
vi.mock('../services/operating-service.ts', () => ({ fetchPeople: vi.fn(), createPerson: vi.fn(), addMigrationToPerson: vi.fn() }));

import { PersonGrantLinkSection } from './MappingLinksPanel.tsx';

const ASKS_UNTIL = '2027-01-28T10:00:00.000Z';
const PAGE_UNTIL = '2027-03-29T10:00:00.000Z';

const ISSUED = {
  id: 'link-1',
  purpose: 'one',
  url: 'https://app.example/link/p.link-1.sekrit',
  expiresAt: PAGE_UNTIL,
  asksUntil: ASKS_UNTIL,
  expiryDays: 30,
  distribution: '',
  copies: { domains: ['email', 'calendar'], to: ['soverin'] },
};

const link = (over: Record<string, unknown>) => ({
  id: 'l-1',
  purpose: 'one',
  state: 'live',
  createdAt: '2026-12-29T10:00:00.000Z',
  createdBy: 'pat@example.org',
  expiresAt: PAGE_UNTIL,
  asksUntil: ASKS_UNTIL,
  usedAt: null,
  revokedAt: null,
  ...over,
});

function renderSection(opts: { locale?: 'en' | 'nl'; links?: unknown[] } = {}) {
  window.localStorage.setItem('ownpace.locale', opts.locale ?? 'en');
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <LocaleProvider>
        <MemoryRouter>
          <PersonGrantLinkSection
            personId="p-anna"
            personName="Anna"
            links={(opts.links ?? []) as never}
            loadFailed={false}
            personVoice={null}
          />
        </MemoryRouter>
      </LocaleProvider>
    </QueryClientProvider>,
  );
}

const tick = () => screen.getByRole('checkbox', { name: 'I have told Anna that a link is coming: by phone, or in person.' });

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  memberList.mockResolvedValue([
    { id: 'm-1', tenantId: 'acme', userId: 'pat', email: 'pat@example.org', role: 'owner', status: 'active', displayName: 'Pat', phone: '+31 6 1234 5678' },
  ]);
  issueMock.mockResolvedValue(ISSUED);
});

describe('one section, where there were two', () => {
  it('is named for the person, and says what the one link does', () => {
    renderSection();
    expect(screen.getByRole('heading', { level: 3, name: 'A link for Anna' })).toBeInTheDocument();
    expect(
      screen.getByText('It asks Anna to connect each account once. After that it is their own page, with how far the copying is.'),
    ).toBeInTheDocument();
    // No word of the two links it replaces.
    expect(document.body.textContent).not.toMatch(/grant link|progress link/i);
  });

  it('asks one thing of the member: how long they can connect, thirty days first', () => {
    renderSection();
    const choice = screen.getByRole('combobox', { name: 'How long can Anna connect?' }) as HTMLSelectElement;
    expect(choice.value).toBe('30');
    expect(within(choice).getAllByRole('option').map((o) => o.textContent)).toEqual(['1 day', '7 days', '30 days']);
  });

  it('makes the one link, after the tick, in the voice chosen for them', async () => {
    renderSection();
    const make = screen.getByRole('button', { name: /Create link/ });
    expect(make).toBeDisabled();
    await userEvent.click(tick());
    await userEvent.click(make);
    await waitFor(() => expect(issueMock).toHaveBeenCalledTimes(1));
    expect(issueMock).toHaveBeenCalledWith('p-anna', 'one', 30, { voice: 'en' });
  });

  it('says both dates of what was made, and the message says the one they can connect until', async () => {
    renderSection();
    await userEvent.click(tick());
    await userEvent.click(screen.getByRole('button', { name: /Create link/ }));
    const shown = (await screen.findByLabelText('The link')) as HTMLInputElement;
    expect(shown.value).toBe(ISSUED.url);
    expect(
      screen.getByText(/^Anna can connect until Jan 28, 2027.*\. The page works until Mar 29, 2027/),
    ).toBeInTheDocument();
    const message = (screen.getByLabelText('A message to send with it') as HTMLTextAreaElement).value;
    expect(message).toMatch(/Jan 28, 2027/);
    expect(message).not.toMatch(/Mar 29, 2027/);
    expect(message).toContain(ISSUED.url);
    // The sheet to print, under the link's own address.
    expect(screen.getByRole('link', { name: /Print a sheet for Anna/ })).toHaveAttribute('href', `${ISSUED.url}/all`);
  });
});

// §8.4: the link a person has holds back for an account they stopped. A new
// one is the member's act and asks for it again, so the member is told at the
// one moment they can still decide not to send it.
describe('what the member is told about what the new link asks again', () => {
  const made = async (over: Record<string, unknown>, locale: 'en' | 'nl' = 'en') => {
    issueMock.mockResolvedValue({ ...ISSUED, ...over });
    renderSection({ locale });
    await userEvent.click(
      screen.getByRole('checkbox', {
        name: locale === 'en' ? /I have told Anna that a link is coming/ : /Ik heb Anna verteld dat er een link komt/,
      }),
    );
    await userEvent.click(screen.getByRole('button', { name: locale === 'en' ? 'Create link' : 'Link maken' }));
    await screen.findByLabelText(locale === 'en' ? 'The link' : 'De link');
  };

  it('says that it asks again for an account they stopped, and to send it only if they agree', async () => {
    await made({ asksAfterAStop: true });
    expect(
      screen.getByText(
        'Anna stopped the copying for an account. This link asks for it again. Send it only if Anna agrees to continue.',
      ),
    ).toBeInTheDocument();
  });

  it('says it in Dutch', async () => {
    await made({ asksAfterAStop: true }, 'nl');
    expect(
      screen.getByText(
        'Anna heeft het kopiëren voor een account gestopt. Deze link vraagt er opnieuw om. Stuur de link alleen als Anna verder wil.',
      ),
    ).toBeInTheDocument();
  });

  it('says nothing of a stop when there was none', async () => {
    await made({});
    expect(screen.queryByText(/stopped the copying/)).not.toBeInTheDocument();
  });

  it('still says when every account was connected and each is asked again', async () => {
    await made({ asksAgain: true });
    expect(screen.getByText(/so this link asks them to connect each one again/)).toBeInTheDocument();
  });
});

describe('the list holds every link of theirs', () => {
  const LINKS = [
    link({ id: 'l-one' }),
    link({ id: 'l-grant', purpose: 'grant', asksUntil: undefined, expiresAt: '2027-01-05T10:00:00.000Z' }),
    link({ id: 'l-view', purpose: 'view', asksUntil: undefined, createdBy: 'granted-by-link' }),
  ];

  it('says of the one link until when they can connect and until when the page works', () => {
    renderSection({ links: LINKS });
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(rows[0]!.textContent).toMatch(
      /Anna can connect until Jan 28, 2027.*\. The page works until Mar 29, 2027/,
    );
  });

  it('names a grant link and a progress link sent before for what they are', () => {
    renderSection({ links: LINKS });
    const rows = screen.getAllByRole('listitem');
    expect(rows[1]!.textContent).toContain('A grant link, sent before.');
    expect(rows[2]!.textContent).toContain('A progress link, sent before.');
    expect(rows[0]!.textContent).not.toMatch(/sent before/);
  });

  it('says of the one link past its ask date that it asks nothing more, and is still their page', () => {
    renderSection({ links: [link({ id: 'l-old', asksUntil: '2026-12-01T10:00:00.000Z' })] });
    const [row] = screen.getAllByRole('listitem');
    expect(row!.textContent).toMatch(/Connecting through it has ended\. The page works until Mar 29, 2027/);
  });

  it('revokes any of them that still works', async () => {
    revokeMock.mockResolvedValue(undefined);
    renderSection({ links: LINKS });
    const row = screen.getAllByRole('listitem')[0]!;
    await userEvent.click(within(row).getByRole('button', { name: 'Revoke' }));
    await userEvent.click(within(row).getByRole('button', { name: 'Confirm revoke' }));
    await waitFor(() => expect(revokeMock).toHaveBeenCalledWith('p-anna', 'l-one'));
  });
});

describe('in Dutch', () => {
  it('names the section, the choice and the button', () => {
    renderSection({ locale: 'nl' });
    expect(screen.getByRole('heading', { level: 3, name: 'Een link voor Anna' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Hoe lang kan Anna verbinden?' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Link maken/ })).toBeInTheDocument();
    expect(
      screen.getByText('De link vraagt Anna om elk account één keer te verbinden. Daarna is het de eigen pagina van Anna, met hoe ver het kopiëren is.'),
    ).toBeInTheDocument();
  });

  it('says both dates in the list', () => {
    renderSection({ locale: 'nl', links: [link({})] });
    const [row] = screen.getAllByRole('listitem');
    expect(row!.textContent).toMatch(/Anna kan verbinden tot .*28 jan 2027.*De pagina werkt tot .*29 mrt 2027/);
  });
});
