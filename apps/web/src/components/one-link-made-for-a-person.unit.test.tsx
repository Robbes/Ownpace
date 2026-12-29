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

const { issueMock, revokeMock, askAgainMock, extendMock, memberList, auth } = vi.hoisted(() => ({
  issueMock: vi.fn(),
  revokeMock: vi.fn(),
  askAgainMock: vi.fn(),
  extendMock: vi.fn(),
  memberList: vi.fn(),
  auth: { user: { id: 'pat', email: 'pat@example.org', name: 'Pat', role: 'owner' }, tenantId: 'acme' },
}));

vi.mock('../services/grant-link-service.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/grant-link-service.ts')>();
  return {
    ...actual,
    personLinkApi: { list: vi.fn(), issue: issueMock, revoke: revokeMock, askAgain: askAgainMock, extend: extendMock },
  };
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

/**
 * ASKING AGAIN, ON THE SAME LINK (workplan 0176 T4, §8.4, §15; D4 (a)). After
 * a person stopped an account themselves, their page asks nothing for it. A
 * member's press opens the asking on the link the person already has, for
 * thirty days. And a member can extend the page; a link never extends itself.
 */
describe('asking again on the same link, and extending its page', () => {
  const rows = () => screen.getAllByRole('listitem');

  beforeEach(() => {
    askAgainMock.mockResolvedValue({ id: 'l-one', asksUntil: ASKS_UNTIL, expiresAt: PAGE_UNTIL, asks: 2 });
    extendMock.mockResolvedValue({ id: 'l-one', asksUntil: ASKS_UNTIL, expiresAt: PAGE_UNTIL });
  });

  it('offers both on the one link that still works, and on no other link', () => {
    renderSection({
      links: [
        link({ id: 'l-one' }),
        link({ id: 'l-grant', purpose: 'grant', asksUntil: undefined }),
        link({ id: 'l-view', purpose: 'view', asksUntil: undefined }),
        link({ id: 'l-gone', state: 'revoked', revokedAt: '2026-12-30T10:00:00.000Z' }),
      ],
    });
    const [one, grant, view, gone] = rows();
    expect(within(one!).getByRole('button', { name: 'Ask again' })).toBeInTheDocument();
    expect(within(one!).getByRole('button', { name: 'Extend the page' })).toBeInTheDocument();
    for (const row of [grant!, view!, gone!]) {
      expect(within(row).queryByRole('button', { name: 'Ask again' })).not.toBeInTheDocument();
      expect(within(row).queryByRole('button', { name: 'Extend the page' })).not.toBeInTheDocument();
    }
  });

  it('asks again through the link the person has, and says what to tell them', async () => {
    renderSection({ links: [link({ id: 'l-one' })] });
    await userEvent.click(screen.getByRole('button', { name: 'Ask again' }));
    await waitFor(() => expect(askAgainMock).toHaveBeenCalledWith('p-anna', 'l-one'));
    expect(
      await screen.findByText('Anna’s own link asks again, for 30 days. Tell Anna to open it.'),
    ).toBeInTheDocument();
    // Nothing was made, and nothing was sent.
    expect(issueMock).not.toHaveBeenCalled();
  });

  it('says why connected accounts are asked, when every account was connected', async () => {
    askAgainMock.mockResolvedValue({ id: 'l-one', asksUntil: ASKS_UNTIL, expiresAt: PAGE_UNTIL, asks: 2, asksEachAgain: true });
    renderSection({ links: [link({ id: 'l-one' })] });
    await userEvent.click(screen.getByRole('button', { name: 'Ask again' }));
    expect(
      await screen.findByText(
        'Every account of Anna was connected, so the link asks for each again, for 30 days. Tell Anna to open it.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/own link asks again/)).not.toBeInTheDocument();
  });

  it('says so when there is nothing to ask for', async () => {
    askAgainMock.mockResolvedValue({ id: 'l-one', asksUntil: ASKS_UNTIL, expiresAt: PAGE_UNTIL, asks: 0 });
    renderSection({ links: [link({ id: 'l-one' })] });
    await userEvent.click(screen.getByRole('button', { name: 'Ask again' }));
    expect(await screen.findByText('There is nothing to ask Anna for now.')).toBeInTheDocument();
    expect(screen.queryByText(/asks again, for 30 days/)).not.toBeInTheDocument();
  });

  it('says a refusal in the server’s words, on that row', async () => {
    askAgainMock.mockRejectedValue(new Error('409'));
    renderSection({ links: [link({ id: 'l-one' })] });
    await userEvent.click(screen.getByRole('button', { name: 'Ask again' }));
    expect(await within(rows()[0]!).findByText('a server sentence')).toBeInTheDocument();
  });

  it('extends the page, and says until when it works now', async () => {
    extendMock.mockResolvedValue({ id: 'l-one', asksUntil: ASKS_UNTIL, expiresAt: '2027-06-27T10:00:00.000Z' });
    renderSection({ links: [link({ id: 'l-one' })] });
    await userEvent.click(screen.getByRole('button', { name: 'Extend the page' }));
    await waitFor(() => expect(extendMock).toHaveBeenCalledWith('p-anna', 'l-one'));
    expect(await screen.findByText(/^The page now works until Jun 27, 2027/)).toBeInTheDocument();
  });

  it('says both in Dutch', async () => {
    renderSection({ locale: 'nl', links: [link({ id: 'l-one' })] });
    expect(screen.getByRole('button', { name: 'Pagina verlengen' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Opnieuw vragen' }));
    expect(
      await screen.findByText('De eigen link van Anna vraagt het opnieuw, 30 dagen lang. Vertel Anna dat de link weer open moet.'),
    ).toBeInTheDocument();
  });

  it('says of a link made while every account is connected that it asks nothing now', async () => {
    issueMock.mockResolvedValue({ ...ISSUED, asksNothing: true });
    renderSection();
    await userEvent.click(tick());
    await userEvent.click(screen.getByRole('button', { name: 'Create link' }));
    expect(
      await screen.findByText(
        'Every account of Anna is connected, so the link asks nothing now. If a connection stops, the link asks again by itself.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/asks them to connect each one again/)).not.toBeInTheDocument();
  });
});
