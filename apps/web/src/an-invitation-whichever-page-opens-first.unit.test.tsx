// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * AN INVITATION IS ASKED FIRST, WHICHEVER PAGE OPENS (workplan 0099; 2026-12-24).
 *
 * Somebody who is invited, and in no organisation yet, is led to the page with
 * *Join* and *Decline* by the API's refusal of whatever they opened
 * (`onInvitationUnanswered`). Team, Billing, the setup checklist and the guides
 * ask the API nothing that is refused that way, so whoever opened one of those
 * first saw a page of an organisation they are not in, and no word of the
 * invitation. The route table asks once where they belong now, for everybody
 * who is in no organisation, and an invitation goes before the page.
 *
 * Out on purpose: a platform operator, who belongs to no organisation by
 * design; somebody who is in an organisation already, whose pages work and who
 * was asked at sign-in; a guide read by a visitor who is not signed in; every
 * page outside the signed-in tree, the invitation's own among them; and the
 * appliance, which has no accounts.
 */
import type { ReactNode } from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useNavigate, type NavigateFunction } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { edition, thrown } = vi.hoisted(() => ({ edition: { selfhost: false }, thrown: [] as unknown[] }));
// What the page's first question does with what went wrong is one rule
// (`letGoOfARequestThatFailed`). What that rule throws would be a rejection
// nobody handles, which ends a test run: it is kept here to be read.
vi.mock('./services/session.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./services/session.ts')>();
  return {
    ...actual,
    letGoOfARequestThatFailed: (err: unknown) => {
      try {
        actual.letGoOfARequestThatFailed(err);
      } catch (ours) {
        thrown.push(ours);
      }
    },
  };
});
vi.mock('./services/edition.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./services/edition.ts')>();
  return { ...actual, isSelfHost: () => edition.selfhost };
});
// Markers, not screens: which one is mounted is what is under test. The frame
// around them, and the texts' own gate, ask the API questions of their own.
vi.mock('./components/Layout.tsx', async () => {
  const { Outlet } = await import('react-router');
  return { default: () => <Outlet /> };
});
vi.mock('./components/AcceptanceGate.tsx', () => ({
  default: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock('./pages/Invitations.tsx', () => ({ default: () => <div>screen:invitations</div> }));
vi.mock('./pages/Mappings.tsx', () => ({ default: () => <div>screen:mappings</div> }));
vi.mock('./pages/Tenants.tsx', () => ({ default: () => <div>screen:tenants</div> }));
vi.mock('./pages/Billing.tsx', () => ({ default: () => <div>screen:billing</div> }));
vi.mock('./pages/Setup.tsx', () => ({ default: () => <div>screen:setup</div> }));
vi.mock('./pages/Docs.tsx', () => ({ default: () => <div>screen:docs</div> }));
vi.mock('./pages/PublicDocs.tsx', () => ({ default: () => <div>screen:public-docs</div> }));
vi.mock('./pages/AccessRequests.tsx', () => ({ default: () => <div>screen:access-requests</div> }));

import apiClient from './services/api.ts';
import { useAuthStore } from './stores/auth-store.ts';
import AppRoutes from './AppRoutes.tsx';

const INVITATION = { tenantId: 't-2', name: 'Family Jansen', role: 'member', invitedAt: null };
const NOWHERE = { userId: 'sub-1', email: 'marieke@example.org', tenants: [], operator: false, invitations: [] as object[] };

let me: { status: number; data: unknown };
let asked: number;
const signIn = (tenantCount: number, operator = false) =>
  useAuthStore
    .getState()
    .login({ id: 'sub-1', email: 'marieke@example.org', name: 'marieke', role: 'member' }, tenantCount === 0 ? '' : 't-1', operator, tenantCount);

let go: NavigateFunction;
const Hand = () => {
  go = useNavigate();
  return null;
};
const open = (path: string) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <Hand />
        <AppRoutes />
      </MemoryRouter>
    </QueryClientProvider>,
  );

beforeEach(() => {
  edition.selfhost = false;
  thrown.length = 0;
  asked = 0;
  me = { status: 200, data: { ...NOWHERE, invitations: [INVITATION] } };
  apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    if (config.url === '/me') asked += 1;
    const response = { ...(config.url === '/me' ? me : { status: 200, data: {} }), statusText: '', headers: {}, config };
    if (response.status >= 400) {
      throw new AxiosError(`Request failed with status code ${response.status}`, 'ERR_BAD_REQUEST', config, {}, response as never);
    }
    return response as never;
  };
});
afterEach(() => {
  useAuthStore.getState().logout();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

/** Time for a read to answer and the page to act on it, where nothing should happen. */
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));

describe('somebody invited, in no organisation yet', () => {
  it.each(['/tenants', '/billing', '/setup', '/docs', '/docs/google'])('is led to the invitation from %s', async (path) => {
    signIn(0);
    open(path);
    expect(await screen.findByText('screen:invitations')).toBeInTheDocument();
    expect(screen.queryByText(/^screen:(?!invitations)/)).toBeNull();
  });

  it('is in the organisation that let them in since they signed in, and stays on the page', async () => {
    me = { status: 200, data: { ...NOWHERE, tenantId: 't-1', role: 'member', tenants: [{ tenantId: 't-1', role: 'member' }], invitations: [INVITATION] } };
    signIn(0);
    open('/tenants');
    await waitFor(() => expect(useAuthStore.getState().tenantCount).toBe(1));
    await settle();
    expect(screen.getByText('screen:tenants')).toBeInTheDocument();
  });
});

describe('nobody else is led away', () => {
  it('not somebody in no organisation whom nobody invited, who is asked about once', async () => {
    me = { status: 200, data: NOWHERE };
    signIn(0);
    open('/tenants');
    await waitFor(() => expect(asked).toBe(1));
    await settle();
    expect(screen.getByText('screen:tenants')).toBeInTheDocument();
    act(() => void go('/setup'));
    expect(await screen.findByText('screen:setup')).toBeInTheDocument();
    await settle();
    expect(asked).toBe(1);
  });

  it('and a read that failed changes nothing: the page stays, and says itself what it could not read', async () => {
    me = { status: 500, data: { error: 'fault', message: 'No.' } };
    signIn(0);
    open('/tenants');
    await waitFor(() => expect(asked).toBe(1));
    await settle();
    expect(screen.getByText('screen:tenants')).toBeInTheDocument();
    expect(thrown, 'a request that failed is let go').toEqual([]);
  });

  it('but a fault of ours in that read is not let go with it (an outside check, 2026-12-25)', async () => {
    // Not a request that failed: something of ours that threw while asking.
    const ours = new TypeError('a fault of ours');
    const answers = apiClient.defaults.adapter as (config: InternalAxiosRequestConfig) => Promise<never>;
    apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
      if (config.url !== '/me') return answers(config);
      asked += 1;
      throw ours;
    };
    signIn(0);
    open('/tenants');
    await waitFor(() => expect(thrown).toEqual([ours]));
    expect(screen.getByText('screen:tenants')).toBeInTheDocument();
  });

  it.each([
    ['a member of an organisation, with another invitation open', '/tenants', () => signIn(1), 'screen:tenants'],
    ['a platform operator', '/access-requests', () => signIn(0, true), 'screen:access-requests'],
    ['a visitor who reads a guide', '/docs/google', () => {}, 'screen:public-docs'],
    ['whoever is on the invitation already', '/invitations', () => signIn(0), 'screen:invitations'],
  ] as const)('not %s, about whom nothing is asked', async (_who, path, who, marker) => {
    who();
    open(path);
    expect(await screen.findByText(marker)).toBeInTheDocument();
    await settle();
    expect(screen.getByText(marker)).toBeInTheDocument();
    expect(asked).toBe(0);
  });

  it('nor anybody on an appliance, which has no accounts', async () => {
    edition.selfhost = true;
    open('/docs');
    expect(await screen.findByText('screen:docs')).toBeInTheDocument();
    await settle();
    expect(asked).toBe(0);
  });
});
