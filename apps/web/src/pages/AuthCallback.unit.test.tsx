// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The redirect target (ADR-0042).
 *
 * Two of these are the reason this file exists rather than being covered by
 * `oidc.unit.test.ts`:
 *
 *  - **The exchange must happen ONCE.** An authorization code is single-use, so
 *    a second attempt gets `invalid_grant` from the issuer — which would draw a
 *    failure over a sign-in that actually worked. React 18's StrictMode mounts
 *    every effect twice in development, so this is the ordinary case, not an
 *    edge one.
 *  - **A token is not a session.** `GET /api/me` is what says which
 *    organisation somebody may act on, and if it fails there must be no
 *    half-session left behind holding a token and no tenant.
 *
 * And, since the second reading of the first screens (2026-12-23):
 *
 *  - **The page that stays is one to come back to.** Somebody in no
 *    organisation reads it, reloads it, and comes *Back* to it from the
 *    request form. The used-up answer was still in its address, so each of the
 *    three called a sign-in that had worked a failure, and signed them out.
 *  - **A sign-in that never got to the API ends nothing.** The browser's own
 *    sign-in is left as it was.
 */

import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { StrictMode } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import AuthCallback from './AuthCallback.tsx';
import { useAuthStore } from '../stores/auth-store.ts';
import { STRINGS } from '../i18n/strings.ts';
import { completeSignIn } from '../services/oidc.ts';
import { endSession, fetchMe, fetchMeSignedIn, startSession } from '../services/session.ts';

const EN = STRINGS.en;

const navigateMock = vi.fn();
vi.mock('react-router', async () => {
  const actual = await vi.importActual<typeof import('react-router')>('react-router');
  return { ...actual, useNavigate: () => navigateMock };
});

vi.mock('../services/oidc.ts', () => ({ completeSignIn: vi.fn() }));
vi.mock('../services/session.ts', () => ({
  fetchMe: vi.fn(),
  fetchMeSignedIn: vi.fn(),
  startSession: vi.fn(),
  endSession: vi.fn(async () => undefined),
}));

const completeSignInMock = vi.mocked(completeSignIn);
const fetchMeMock = vi.mocked(fetchMe);
const fetchMeSignedInMock = vi.mocked(fetchMeSignedIn);
const startSessionMock = vi.mocked(startSession);
const endSessionMock = vi.mocked(endSession);

/** Rendered bare by default; the StrictMode case passes StrictMode as `Wrapper`. */
const Passthrough: React.FC<{ children: React.ReactNode }> = ({ children }) => <>{children}</>;

const renderCallback = (
  Wrapper: React.ComponentType<{ children: React.ReactNode }> = Passthrough,
  at = '/auth/callback?code=c&state=s',
) =>
  render(
    <Wrapper>
      <MemoryRouter initialEntries={[at]}>
        <AuthCallback />
      </MemoryRouter>
    </Wrapper>,
  );

/** Signed in, in no organisation, as the page that says so leaves the store. */
const signedInNowhere = () =>
  useAuthStore
    .getState()
    .login({ id: 'nobody-1', email: 'someone@example.test', name: 'someone', role: 'member' }, '', false, 0);

beforeEach(() => {
  navigateMock.mockReset();
  completeSignInMock.mockReset();
  fetchMeMock.mockReset();
  fetchMeSignedInMock.mockReset();
  endSessionMock.mockClear();
  startSessionMock.mockReset();
  startSessionMock.mockResolvedValue(undefined);
  useAuthStore.getState().logout();
  localStorage.clear();
});

describe('AuthCallback', () => {
  it('exchanges the code, asks who this is, and only then has a session', async () => {
    completeSignInMock.mockResolvedValue('the-token');
    fetchMeMock.mockResolvedValue({
      userId: 'sub-1',
      email: 'owner@demo.test',
      tenantId: 'tenant-a',
      role: 'owner',
      tenants: [{ tenantId: 'tenant-a', role: 'owner' }],
    });

    renderCallback();

    await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/mappings', { replace: true }));
    // The tenant and role come from /api/me, NOT from the token — ADR-0042
    // narrowed the claims to sub and email precisely so they could not.
    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(true);
    expect(state.tenantId).toBe('tenant-a');
    expect(state.user).toMatchObject({ id: 'sub-1', email: 'owner@demo.test', role: 'owner' });
    // The header shows the local part, the same way the paste-box path does.
    expect(state.user?.name).toBe('owner');
    // The token went to the API once, for the cookie no script reads (0158
    // T2), before /api/me was asked; and nothing on the page kept it.
    expect(startSessionMock).toHaveBeenCalledWith('the-token');
    expect(startSessionMock.mock.invocationCallOrder[0]).toBeLessThan(fetchMeMock.mock.invocationCallOrder[0]!);
    expect(JSON.stringify({ ...localStorage })).not.toContain('the-token');
    expect(JSON.stringify(state)).not.toContain('the-token');
  });

  it('exchanges the code ONCE under StrictMode — a code is single-use', async () => {
    completeSignInMock.mockResolvedValue('the-token');
    fetchMeMock.mockResolvedValue({
      userId: 'sub-1',
      tenantId: 'tenant-a',
      role: 'owner',
      tenants: [{ tenantId: 'tenant-a', role: 'owner' }],
    });

    renderCallback(StrictMode);

    await waitFor(() => expect(navigateMock).toHaveBeenCalled());
    expect(completeSignInMock).toHaveBeenCalledTimes(1);
  });

  it('falls back to the subject when the issuer asserts no email', async () => {
    completeSignInMock.mockResolvedValue('the-token');
    fetchMeMock.mockResolvedValue({
      userId: 'sub-1',
      tenantId: 'tenant-a',
      role: 'owner',
      tenants: [{ tenantId: 'tenant-a', role: 'owner' }],
    });

    renderCallback();

    await waitFor(() => expect(navigateMock).toHaveBeenCalled());
    expect(useAuthStore.getState().user?.email).toBe('sub-1');
  });

  it('takes a platform operator to the queue, not to a landing page that would 403', async () => {
    // An operator belongs to no organisation by design (workplan 0093 T6), so
    // the dashboard's first request would be refused. The queue is what they
    // signed in for.
    completeSignInMock.mockResolvedValue('the-token');
    fetchMeMock.mockResolvedValue({ userId: 'op-1', tenants: [], operator: true });

    renderCallback();

    await waitFor(() =>
      expect(navigateMock).toHaveBeenCalledWith('/access-requests', { replace: true }),
    );
    expect(useAuthStore.getState().operator).toBe(true);
    // AND THE STORE IS TOLD THEY ARE IN NONE. Landing them correctly is only
    // half of it: `Layout` decides what to OFFER from this count, so a door
    // that routes right but forgets to say "nowhere" still hands them six
    // tenant-scoped entries, each of which 403s and signs them out. Dropping
    // this argument from the call was a break that no test caught until it was
    // written down here.
    expect(useAuthStore.getState().tenantCount).toBe(0);
  });

  it('tells the store how many organisations there are, for an ordinary member', () => {
    // The other half, so the assertion above is not satisfied by a constant.
    completeSignInMock.mockResolvedValue('the-token');
    fetchMeMock.mockResolvedValue({
      userId: 'u-1',
      email: 'a@b.test',
      tenantId: 't1',
      role: 'owner',
      tenants: [{ tenantId: 't1', role: 'owner' }],
    });

    renderCallback();

    return waitFor(() => expect(useAuthStore.getState().tenantCount).toBe(1));
  });

  it('SAYS SO when somebody belongs to nothing, rather than landing them on a page that cannot load', async () => {
    // Waiting on a grant, or holding an invitation that did not bind because
    // the issuer never verified their address. Either way a dashboard that
    // cannot load is the version of this that becomes a support ticket.
    completeSignInMock.mockResolvedValue('the-token');
    fetchMeMock.mockResolvedValue({
      userId: 'nobody-1',
      email: 'rh+tagged@example.test',
      tenants: [],
      operator: false,
    });

    renderCallback();

    expect(
      await screen.findByRole('heading', { name: /not part of an organisation \(family, team, etc\.\) yet/i }),
    ).toBeInTheDocument();
    // Nowhere but here: the one navigation takes the answer out of the address.
    expect(navigateMock.mock.calls).toEqual([['/auth/callback', { replace: true }]]);
  });

  it('is not drawn as a failure, because the sign-in did not fail', async () => {
    // THE SCREEN THE OWNER MET on 2026-09-01: a Google round trip that worked
    // perfectly, under the heading "That sign-in did not complete". The token
    // verified and there is no membership — an ANSWER, not an error, and the
    // difference is the difference between "try again" and "ask for access".
    completeSignInMock.mockResolvedValue('the-token');
    fetchMeMock.mockResolvedValue({
      userId: 'nobody-1',
      email: 'someone@example.test',
      tenants: [],
      operator: false,
    });

    renderCallback();

    await screen.findByRole('heading', { name: /not part of an organisation \(family, team, etc\.\) yet/i });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText(/did not complete/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /try again/i })).toBeNull();
  });

  it('names the address that arrived, and carries it to the form', async () => {
    // A social button can sign somebody in as an identity they did not mean to
    // use, which is invisible on a screen that names no address. The `+` is
    // the point of the encoding: unescaped it reads back as a space.
    completeSignInMock.mockResolvedValue('the-token');
    fetchMeMock.mockResolvedValue({
      userId: 'nobody-1',
      email: 'rh+tagged@example.test',
      tenants: [],
      operator: false,
    });

    renderCallback();

    expect(await screen.findByText(/rh\+tagged@example\.test/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /ask for access/i })).toHaveAttribute(
      'href',
      '/request-access?email=rh%2Btagged%40example.test',
    );
  });

  it('still offers the way out when the issuer asserted no address', async () => {
    // An issuer that will not assert `email` is an ordinary case (email is not
    // identity — see /api/me). The form is still where this person needs to
    // go; they just type the address themselves.
    completeSignInMock.mockResolvedValue('the-token');
    fetchMeMock.mockResolvedValue({ userId: 'nobody-1', tenants: [], operator: false });

    renderCallback();

    expect(await screen.findByRole('link', { name: /ask for access/i })).toHaveAttribute(
      'href',
      '/request-access',
    );
    expect(screen.queryByText(/you signed in as/i)).toBeNull();
  });

  it('does not claim a request exists, because nothing here can know', async () => {
    // `access_request` has no SELECT policy for the asker and the public POST
    // answers every caller identically on purpose. The old sentence — "If you
    // asked for access, we will email you when it is ready" — read as though
    // something were in motion when nothing was.
    completeSignInMock.mockResolvedValue('the-token');
    fetchMeMock.mockResolvedValue({
      userId: 'nobody-1',
      email: 'someone@example.test',
      tenants: [],
      operator: false,
    });

    renderCallback();

    await screen.findByRole('heading', { name: /not part of an organisation \(family, team, etc\.\) yet/i });
    expect(screen.queryByText(/we will email you when it is ready/i)).toBeNull();
  });

  it("shows the service's own sentence, and creates no session", async () => {
    completeSignInMock.mockRejectedValue(
      new Error('This sign-in did not start in this browser tab. Start again from the sign-in page.'),
    );

    renderCallback();

    expect(await screen.findByRole('alert')).toHaveTextContent(/did not start in this browser tab/);
    // Not "sign-in failed" — the sentence names what to do next.
    expect(navigateMock).not.toHaveBeenCalled();
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(localStorage.getItem('auth_token')).toBeNull();
  });

  it('ends no sign-in over one that never got to the API', async () => {
    // Somebody signed in here already, on a page that a second sign-in came
    // back to: that one failed before it was handed over, and theirs stands.
    signedInNowhere();
    completeSignInMock.mockRejectedValue(new Error('The sign-in service did not complete your sign-in. Try again.'));

    renderCallback();

    expect(await screen.findByRole('alert')).toHaveTextContent(/did not complete your sign-in/);
    expect(endSessionMock).not.toHaveBeenCalled();
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
  });

  it('leaves no half-session when the exchange works but /api/me does not', async () => {
    completeSignInMock.mockResolvedValue('the-token');
    fetchMeMock.mockRejectedValue(new Error('No active membership for this tenant'));

    renderCallback();

    expect(await screen.findByRole('alert')).toHaveTextContent(/No active membership/);
    // A token without a tenant is not a session, and storing one would put
    // somebody on a dashboard that 403s on its first request.
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(JSON.stringify({ ...localStorage })).not.toContain('the-token');
    expect(navigateMock).not.toHaveBeenCalled();
    // And no cookie: the hand-over had set one, and a sign-in the screen calls
    // failed must not leave it live (workplan 0158 T2).
    expect(endSessionMock).toHaveBeenCalled();
  });

  it('nor when the API refused the hand-over itself', async () => {
    completeSignInMock.mockResolvedValue('the-token');
    startSessionMock.mockRejectedValue(new Error('Invalid token'));

    renderCallback();

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid token');
    expect(endSessionMock).toHaveBeenCalled();
  });
});

describe('the page that stays, reloaded or come back to', () => {
  const NOWHERE = { userId: 'nobody-1', email: 'someone@example.test', tenants: [], operator: false };
  const LET_IN = {
    ...NOWHERE,
    tenantId: 'tenant-a',
    role: 'owner',
    tenants: [{ tenantId: 'tenant-a', role: 'owner' }],
  };
  const BARE = '/auth/callback';
  const nowhere = { name: /not part of an organisation \(family, team, etc\.\) yet/i };

  it('asks who is signed in, and says the same, with no second exchange', async () => {
    signedInNowhere();
    fetchMeSignedInMock.mockResolvedValue(NOWHERE);

    renderCallback(Passthrough, BARE);

    expect(await screen.findByRole('heading', nowhere)).toBeInTheDocument();
    expect(completeSignInMock).not.toHaveBeenCalled();
    expect(endSessionMock).not.toHaveBeenCalled();
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it('and so for a page loaded again, which has a sign-in’s mark and nobody’s name (0189 T18)', async () => {
    signedInNowhere();
    useAuthStore.setState({ isAuthenticated: false, user: null, tenantId: null });
    fetchMeSignedInMock.mockResolvedValue(NOWHERE);

    renderCallback(Passthrough, BARE);

    expect(await screen.findByRole('heading', nowhere)).toBeInTheDocument();
    expect(completeSignInMock).not.toHaveBeenCalled();
    expect(useAuthStore.getState().user).toMatchObject({ id: NOWHERE.userId, email: NOWHERE.email });
  });

  it('takes somebody let in meanwhile on, with where they belong', async () => {
    signedInNowhere();
    fetchMeSignedInMock.mockResolvedValue(LET_IN);

    renderCallback(Passthrough, BARE);

    await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/mappings', { replace: true }));
    expect(useAuthStore.getState()).toMatchObject({ tenantId: 'tenant-a', tenantCount: 1, user: { role: 'owner' } });
  });

  it('and somebody invited meanwhile to the invitation', async () => {
    signedInNowhere();
    fetchMeSignedInMock.mockResolvedValue({
      ...NOWHERE,
      invitations: [{ tenantId: 'tenant-b', name: 'Family Jansen', role: 'member', invitedAt: null }],
    });

    renderCallback(Passthrough, BARE);

    await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/invitations', { replace: true }));
  });

  it('says that the account could not be read, not that a sign-in failed, when that is what failed', async () => {
    signedInNowhere();
    fetchMeSignedInMock.mockRejectedValue(new Error('No answer.'));

    renderCallback(Passthrough, BARE);

    expect(await screen.findByRole('alert')).toHaveTextContent('No answer.');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(EN['acceptance.readFailed']);
    expect(endSessionMock).not.toHaveBeenCalled();
    // Again is this page again, not a second sign-in.
    screen.getByRole('button', { name: EN['login.callback.again'] }).click();
    expect(navigateMock).toHaveBeenCalledWith(0);
  });

  it.each(['?error=access_denied&state=s', '?state=s', '?code=c&state=s'])(
    'reads %s as an answer of the sign-in service’s, for somebody signed in too',
    async (answer) => {
      signedInNowhere();
      completeSignInMock.mockRejectedValue(new Error(EN['login.oidc.notCompleted']));

      renderCallback(Passthrough, `${BARE}${answer}`);

      expect(await screen.findByRole('alert')).toHaveTextContent(EN['login.oidc.notCompleted']);
      expect(completeSignInMock).toHaveBeenCalledWith(answer);
      expect(fetchMeSignedInMock).not.toHaveBeenCalled();
    },
  );

  it('is what the way back always was for somebody who is not signed in', async () => {
    completeSignInMock.mockRejectedValue(new Error(EN['login.oidc.otherTab']));

    renderCallback(Passthrough, BARE);

    expect(await screen.findByRole('alert')).toHaveTextContent(EN['login.oidc.otherTab']);
    expect(fetchMeSignedInMock).not.toHaveBeenCalled();
  });

  it('leaves its address without the answer that was used', async () => {
    // Over the real navigation: what a reload asks for afterwards.
    const { useNavigate } = await vi.importActual<typeof import('react-router')>('react-router');
    const Follow: React.FC = () => {
      const go = useNavigate();
      const { pathname, search } = useLocation();
      navigateMock.mockImplementation((...to: Parameters<typeof go>) => go(...to));
      return <p>{`at:${pathname}${search}`}</p>;
    };
    completeSignInMock.mockResolvedValue('the-token');
    fetchMeMock.mockResolvedValue(NOWHERE);
    render(
      <MemoryRouter initialEntries={['/auth/callback?code=c&state=s']}>
        <Follow />
        <AuthCallback />
      </MemoryRouter>,
    );

    expect(await screen.findByText('at:/auth/callback')).toBeInTheDocument();
    // Still the same page, and nothing was asked a second time.
    expect(screen.getByRole('heading', nowhere)).toBeInTheDocument();
    expect(completeSignInMock).toHaveBeenCalledTimes(1);
    expect(fetchMeSignedInMock).not.toHaveBeenCalled();
  });
});
