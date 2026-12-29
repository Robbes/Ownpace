// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * AN INVITATION THAT SAYS WHO INVITED (workplan 0189 T18, small finding i).
 *
 * The page named the organisation and the role, and not who invited. The
 * mail did. Somebody who signs in without that mail in front of them was
 * asked to join a name they might not know, with nobody behind it.
 *
 * What this holds:
 *
 *  - the invitation says who invited: the address, which the sign-in service
 *    checked, and the name before it where the member gave one;
 *  - in the reader's language, under the organisation's name and above the
 *    role;
 *  - an invitation the server names nobody for says nothing, and leaves no
 *    empty line;
 *  - each invitation says its own;
 *  - a long address breaks, so the card stays as wide as a phone.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router';
import { LocaleProvider } from '../i18n/index.tsx';

const { fetchMeMock } = vi.hoisted(() => ({ fetchMeMock: vi.fn() }));

vi.mock('../services/session.ts', () => ({
  fetchMe: fetchMeMock,
  fetchMeSignedIn: fetchMeMock,
  answerInvitation: vi.fn(),
  endSession: vi.fn(),
  signOutAddress: () => '/api/session/end',
}));
// The build stamp asks the server what it runs; not this file's subject.
vi.mock('../components/BuildStamp.tsx', () => ({ default: () => null }));

import Invitations from './Invitations.tsx';
import { useAuthStore } from '../stores/auth-store.ts';

const INVITATION = { tenantId: 'tenant-b', name: 'Familie Jansen', role: 'admin', invitedAt: null };

const me = (invitations: ReadonlyArray<Record<string, unknown>>) => ({
  userId: 'sub-1',
  email: 'nieuw@example.test',
  tenants: [],
  invitations,
  operator: false,
});

function renderPage(locale: 'en' | 'nl') {
  window.localStorage.setItem('ownpace.locale', locale);
  useAuthStore.getState().login({ id: 'sub-1', email: 'nieuw@example.test', name: 'nieuw', role: '' }, '', false, 0);
  return render(
    <LocaleProvider>
      <MemoryRouter initialEntries={['/invitations']}>
        <Routes>
          <Route path="/invitations" element={<Invitations />} />
        </Routes>
      </MemoryRouter>
    </LocaleProvider>,
  );
}

/** The card of the invitation to an organisation, by its name. */
const cardOf = async (organisation: string): Promise<HTMLElement> =>
  (await screen.findByText(organisation)).closest('li')!;

beforeEach(() => {
  vi.resetAllMocks();
  window.localStorage.clear();
});

afterEach(() => {
  useAuthStore.getState().logout();
  window.localStorage.clear();
});

describe('an invitation says who invited', () => {
  it('the address, where the member gave no name', async () => {
    fetchMeMock.mockResolvedValue(me([{ ...INVITATION, invitedBy: { email: 'rob@example.test' } }]));
    renderPage('en');

    const card = await cardOf('Familie Jansen');
    expect(within(card).getByText('Invited by rob@example.test')).toBeInTheDocument();
  });

  it('the name before the address, where they gave one', async () => {
    fetchMeMock.mockResolvedValue(
      me([{ ...INVITATION, invitedBy: { email: 'rob@example.test', name: 'Rob Jansen' } }]),
    );
    renderPage('en');

    const card = await cardOf('Familie Jansen');
    expect(within(card).getByText('Invited by Rob Jansen (rob@example.test)')).toBeInTheDocument();
  });

  it('in Dutch', async () => {
    fetchMeMock.mockResolvedValue(
      me([
        { ...INVITATION, invitedBy: { email: 'rob@example.test', name: 'Rob Jansen' } },
        { tenantId: 'tenant-c', name: 'De Buren', role: 'owner', invitedAt: null, invitedBy: { email: 'anna@example.test' } },
      ]),
    );
    renderPage('nl');

    expect(within(await cardOf('Familie Jansen')).getByText('Uitgenodigd door Rob Jansen (rob@example.test)')).toBeInTheDocument();
    // Each invitation says its own.
    const other = await cardOf('De Buren');
    expect(within(other).getByText('Uitgenodigd door anna@example.test')).toBeInTheDocument();
    expect(within(other).queryByText(/Rob Jansen/)).toBeNull();
  });

  it('stands under the organisation’s name and above the role', async () => {
    fetchMeMock.mockResolvedValue(me([{ ...INVITATION, invitedBy: { email: 'rob@example.test' } }]));
    renderPage('nl');

    const card = await cardOf('Familie Jansen');
    const lines = [...card.querySelectorAll('p')].map((p) => p.textContent);
    expect(lines.slice(0, 3)).toEqual(['Familie Jansen', 'Uitgenodigd door rob@example.test', 'als beheerder']);
  });

  it('says nothing where the server names nobody, and leaves no empty line', async () => {
    fetchMeMock.mockResolvedValue(me([INVITATION]));
    renderPage('nl');

    const card = await cardOf('Familie Jansen');
    expect(within(card).queryByText(/Uitgenodigd door/)).toBeNull();
    expect([...card.querySelectorAll('p')].map((p) => p.textContent)).toEqual(['Familie Jansen', 'als beheerder']);
  });

  it('lets a long address break, so the card stays as wide as a phone', async () => {
    const long = `${'een-heel-lang-adres-zonder-spaties'.repeat(3)}@voorbeeld.example`;
    fetchMeMock.mockResolvedValue(me([{ ...INVITATION, invitedBy: { email: long } }]));
    renderPage('nl');

    const line = within(await cardOf('Familie Jansen')).getByText(`Uitgenodigd door ${long}`);
    expect(line.className).toMatch(/\bbreak-words\b|\[overflow-wrap:anywhere\]/);
  });
});
