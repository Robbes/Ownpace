// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * ONE ORGANISATION PER ACCOUNT, on the screens (2026-12-23).
 *
 * Somebody in two organisations was refused by every signed-in screen, in
 * English, about a header the app never sends. No door adds a second one now
 * (`apps/api/src/one-organisation.ts`), and this holds what a person sees of
 * that, in both languages:
 *
 *  - *Join* on an invitation to a second one says why it is refused and what
 *    to do, and leaves the invitation where it was;
 *  - somebody who has two from before reads what is so on the page they land
 *    on, and not the transport's *Request failed with status code 400*;
 *  - the screen for somebody in no organisation has a *Sign out*. It had no
 *    way out: with the provider still signed in, every sign-in came back to it.
 *
 * And since 2026-12-24 an organisation of somebody's own that holds nothing
 * gives way (`apps/api/src/own-organisation-gives-way.ts`): the invitation
 * says before the press that joining takes them out of their own.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AxiosError, AxiosHeaders } from 'axios';
import { LocaleProvider } from '../i18n/index.tsx';
import { STRINGS } from '../i18n/strings.ts';

const { fetchMeMock, answerMock, leaveMock, completeMock, listMock, peopleMock } = vi.hoisted(() => ({
  fetchMeMock: vi.fn(),
  answerMock: vi.fn(),
  leaveMock: vi.fn(),
  completeMock: vi.fn(),
  listMock: vi.fn(),
  peopleMock: vi.fn(),
}));

vi.mock('../services/session.ts', () => ({
  fetchMe: fetchMeMock,
  fetchMeSignedIn: fetchMeMock,
  answerInvitation: answerMock,
  startSession: vi.fn(async () => undefined),
  endSession: vi.fn(async () => undefined),
  signOutAddress: () => '/api/session/end',
}));
vi.mock('../services/oidc.ts', () => ({ completeSignIn: completeMock, leaveForIssuer: leaveMock }));
vi.mock('../services/mapping-service.ts', () => ({ mappingApi: { list: listMock } }));
vi.mock('../services/operating-service.ts', () => ({
  fetchPeople: peopleMock,
  fetchAttention: vi.fn(async () => ({ mappings: [] })),
}));
vi.mock('../services/problem-report-service.ts', () => ({ fetchReportingAvailable: vi.fn(async () => false) }));
// The build stamp asks the server what it runs; not this file's subject.
vi.mock('../components/BuildStamp.tsx', () => ({ default: () => null }));

import AuthCallback from './AuthCallback.tsx';
import Invitations from './Invitations.tsx';
import Mappings from './Mappings.tsx';
import { useAuthStore } from '../stores/auth-store.ts';

type Locale = 'en' | 'nl';
const LANGUAGES: Locale[] = ['en', 'nl'];

/** What the server says (`apps/api/src/one-organisation.ts`), each in both languages. */
const IN_ONE_ALREADY = {
  en:
    'Your account already belongs to an organisation, and for now an account can belong to only one. ' +
    'One that you closed counts until its data is deleted. ' +
    'Nothing was changed. Please contact us if you want to belong to this one instead.',
  nl:
    'Uw account hoort al bij een organisatie, en voorlopig kan een account maar bij één organisatie horen. ' +
    'Een organisatie die u hebt gesloten, telt mee tot de gegevens ervan zijn verwijderd. ' +
    'Er is niets gewijzigd. Neem contact met ons op als u in plaats daarvan bij deze organisatie wilt horen.',
};
const IN_MORE_THAN_ONE = {
  en:
    'Your account belongs to more than one organisation, and for now Ownpace cannot open any of them then. ' +
    'Please contact us, and tell us which one you want to keep.',
  nl:
    'Uw account hoort bij meer dan één organisatie, en voorlopig kan Ownpace er dan geen openen. ' +
    'Neem contact met ons op, en laat ons weten welke u wilt houden.',
};

/** The refusal as axios hands it to a page: the body the route answers, and the transport's own English. */
function refused(status: number, body: Record<string, unknown>): AxiosError {
  const err = new AxiosError(`Request failed with status code ${status}`);
  err.response = { status, statusText: '', headers: {}, config: { headers: new AxiosHeaders() }, data: body };
  return err;
}

const INVITATION = { tenantId: 'tenant-b', name: 'Family Jansen', role: 'member', invitedAt: null };

function renderAt(path: string, locale: Locale) {
  window.localStorage.setItem('ownpace.locale', locale);
  return render(
    <LocaleProvider>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/invitations" element={<Invitations />} />
            <Route path="/mappings" element={<Mappings />} />
            <Route path="/auth/callback" element={<AuthCallback />} />
            <Route path="/login" element={<div>screen:login</div>} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </LocaleProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  peopleMock.mockResolvedValue({ people: [], unassigned: [] });
  completeMock.mockResolvedValue('the-token');
});
afterEach(() => {
  useAuthStore.getState().logout();
  window.localStorage.clear();
});

describe('Join, for somebody who has an organisation', () => {
  beforeEach(() => {
    useAuthStore
      .getState()
      .login({ id: 'sub-1', email: 'marieke@example.org', name: 'marieke', role: 'owner' }, 'tenant-a', false, 1);
    fetchMeMock.mockResolvedValue({
      userId: 'sub-1',
      email: 'marieke@example.org',
      tenantId: 'tenant-a',
      role: 'owner',
      tenants: [{ tenantId: 'tenant-a', role: 'owner' }],
      invitations: [INVITATION],
      operator: false,
    });
    answerMock.mockRejectedValue(
      refused(409, { error: 'already_in_an_organisation', message: IN_ONE_ALREADY.en, messageNl: IN_ONE_ALREADY.nl }),
    );
  });

  it.each(LANGUAGES)('says what is so and what to do, in %s, and leaves the invitation open', async (locale) => {
    renderAt('/invitations', locale);
    await userEvent.click(await screen.findByRole('button', { name: locale === 'nl' ? 'Meedoen' : 'Join' }));

    expect((await screen.findByRole('alert')).textContent).toBe(IN_ONE_ALREADY[locale]);
    expect(screen.getByText('Family Jansen')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: locale === 'nl' ? 'Meedoen' : 'Join' })).toBeEnabled();
  });
});

describe('Join, for somebody whose own organisation holds nothing (the owner, 2026-12-24)', () => {
  const me = (invitation: Record<string, unknown>) => ({
    userId: 'sub-1',
    email: 'marieke@example.org',
    tenantId: 'tenant-a',
    role: 'owner',
    tenants: [{ tenantId: 'tenant-a', role: 'owner' }],
    invitations: [invitation],
    operator: false,
  });
  beforeEach(() => {
    useAuthStore
      .getState()
      .login({ id: 'sub-1', email: 'marieke@example.org', name: 'marieke', role: 'owner' }, 'tenant-a', false, 1);
  });

  it.each(LANGUAGES)('says before the press that joining takes them out of their own, in %s', async (locale) => {
    fetchMeMock.mockResolvedValue(me({ ...INVITATION, joining: 'leavesOwn' }));
    renderAt('/invitations', locale);

    const said = await screen.findByText(STRINGS[locale]['invite.leavesOwn']);
    // In the invitation's own card, above its buttons.
    const card = said.closest('li')!;
    expect(card.textContent).toContain('Family Jansen');
    const join = screen.getByRole('button', { name: locale === 'nl' ? 'Meedoen' : 'Join' });
    expect(card.contains(join)).toBe(true);
    expect(said.compareDocumentPosition(join) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(join).toBeEnabled();
    // Nothing was answered by reading it.
    expect(answerMock).not.toHaveBeenCalled();
  });

  it('says nothing of it on an invitation that takes them out of nothing', async () => {
    fetchMeMock.mockResolvedValue(me(INVITATION));
    renderAt('/invitations', 'en');

    await screen.findByRole('button', { name: 'Join' });
    expect(screen.queryByText(STRINGS.en['invite.leavesOwn'])).toBeNull();
  });
});

describe('somebody who is in two organisations from before', () => {
  it.each(LANGUAGES)('reads what is so on the page they land on, in %s', async (locale) => {
    const answer = refused(400, {
      error: 'tenant_required',
      message: IN_MORE_THAN_ONE.en,
      messageNl: IN_MORE_THAN_ONE.nl,
      tenants: [
        { tenantId: 'tenant-a', role: 'owner' },
        { tenantId: 'tenant-b', role: 'member' },
      ],
    });
    listMock.mockRejectedValue(answer);
    peopleMock.mockRejectedValue(answer);
    renderAt('/mappings', locale);

    expect((await screen.findAllByText(IN_MORE_THAN_ONE[locale])).length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toMatch(/status code|header/i);
  });
});

describe('the screen for somebody in no organisation', () => {
  it.each([
    ['en', 'Sign out'],
    ['nl', 'Afmelden'],
  ] as const)('has a way out, in %s: of the sign-in service too', async (locale, words) => {
    fetchMeMock.mockResolvedValue({ userId: 'sub-1', email: 'marieke@example.org', tenants: [], operator: false });
    renderAt('/auth/callback', locale);

    await userEvent.click(await screen.findByRole('button', { name: words }));
    await waitFor(() => expect(leaveMock).toHaveBeenCalledWith('/api/session/end'));
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });
});
