// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * AN INVITATION YOU CAN PUT OFF (the UX sweep, 2026-10-17).
 *
 * *Not now* on the invitation screen used to send a signed-in person to
 * `/login`. The session was still in the store, so the sign-in page offered
 * them a sign-in they did not need, and pressing it went through the provider,
 * which was still signed in, back to `/auth/callback`. That page sends anybody
 * with an open invitation to `/invitations`: a loop, and a member of another
 * organisation had no way to their migrations. A decline that left nothing
 * landed on `/login` in the same way.
 *
 * What this holds:
 *
 *  - *Not now* for somebody who belongs somewhere (or an operator) goes to the
 *    landing page, `/`, which knows where each of them goes; for somebody who
 *    belongs nowhere it signs them out, of the sign-in service too;
 *  - a decline that leaves an organisation goes to the migrations, one that
 *    leaves an operator goes to the queue, and one that leaves nothing signs
 *    out; none of them shows the sign-in page while still signed in;
 *  - the role reads as the app names it, in the reader's language;
 *  - joining stores the name from the address, as the two sign-in doors do;
 *  - the page says which address signed in, and offers *Sign out*;
 *  - an invitation answered in another window, or withdrawn, leaves no button
 *    that only refuses (2026-12-23): whoever is in by then goes on, a decline
 *    of one that is gone is a decline, and anybody else reads that it is not
 *    there and sees the list as it is now. Whoever joined it in another window
 *    and declines it here is in it, so that is not a decline, and it says so;
 *  - what the page reads of where they belong decides where *Not now* leads, and
 *    not what a sign-in from before it left in the store. It is read again at the
 *    press: they may have joined in another tab, or been removed. Where it cannot
 *    be read, the page says why and stays, with *Sign out* beside it;
 *  - where somebody else signed in in another tab, every press here would be
 *    theirs: nothing is answered, nobody is signed out and nobody is taken into
 *    the app as somebody else. The page says who this browser is signed in as and
 *    what to do (2026-12-24);
 *  - while a press waits no other can be made, only *Join* says *Joining…*, and
 *    after a press that stopped all three can be pressed again.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router';
import { LocaleProvider } from '../i18n/index.tsx';
import { STRINGS } from '../i18n/strings.ts';

const { fetchMeMock, answerMock, endSessionMock, leaveMock } = vi.hoisted(() => ({
  fetchMeMock: vi.fn(),
  answerMock: vi.fn(),
  endSessionMock: vi.fn(),
  leaveMock: vi.fn(),
}));

vi.mock('../services/session.ts', () => ({
  fetchMe: fetchMeMock,
  fetchMeSignedIn: fetchMeMock,
  answerInvitation: answerMock,
  endSession: endSessionMock,
  signOutAddress: () => '/api/session/end',
}));
// Leaving for the API's sign-out address, which redirects to the sign-in
// service's end-session address (workplan 0158 T2).
vi.mock('../services/oidc.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/oidc.ts')>();
  return { ...actual, leaveForIssuer: leaveMock };
});
// The build stamp asks the server what it runs; not this file's subject.
vi.mock('../components/BuildStamp.tsx', () => ({ default: () => null }));

import Invitations from './Invitations.tsx';
import { useAuthStore } from '../stores/auth-store.ts';

/** Where the sign-out leaves for: the API's address, which redirects to the issuer. */
const END = '/api/session/end';

const INVITATION = { tenantId: 'tenant-b', name: 'Jansen & Partners', role: 'admin', invitedAt: null };

const me = (over: Record<string, unknown> = {}) => ({
  userId: 'sub-1',
  email: 'marieke@jansen-partners.nl',
  tenants: [],
  invitations: [INVITATION],
  operator: false,
  ...over,
});

/** What the server says of a member of another organisation. */
const IN_ONE = { tenantId: 'tenant-a', role: 'owner', tenants: [{ tenantId: 'tenant-a', role: 'owner' }] };

/** The store as a sign-in leaves it, belonging to `tenantCount` organisations. */
function signedIn(tenantCount: number, operator = false): void {
  useAuthStore
    .getState()
    .login(
      { id: 'sub-1', email: 'marieke@jansen-partners.nl', name: 'marieke', role: '' },
      tenantCount > 0 ? 'tenant-a' : '',
      operator,
      tenantCount,
    );
}

function renderPage(locale: 'en' | 'nl' = 'en') {
  window.localStorage.setItem('ownpace.locale', locale);
  return render(
    <LocaleProvider>
      <MemoryRouter initialEntries={['/invitations']}>
        <Routes>
          <Route path="/invitations" element={<Invitations />} />
          <Route path="/" element={<div>screen:landing</div>} />
          <Route path="/login" element={<div>screen:login</div>} />
          <Route path="/mappings" element={<div>screen:mappings</div>} />
          <Route path="/access-requests" element={<div>screen:queue</div>} />
        </Routes>
      </MemoryRouter>
    </LocaleProvider>,
  );
}

beforeEach(() => {
  // Reset, and not cleared: an answer one case did not use up is not the next one's.
  vi.resetAllMocks();
  window.localStorage.clear();
  endSessionMock.mockResolvedValue(undefined);
  fetchMeMock.mockResolvedValue(me());
  answerMock.mockResolvedValue({ tenantId: INVITATION.tenantId, outcome: 'declined' });
});

afterEach(() => {
  useAuthStore.getState().logout();
  window.localStorage.clear();
});

describe('Not now', () => {
  it('takes a member of another organisation to the landing page, never to the sign-in page', async () => {
    signedIn(1);
    fetchMeMock.mockResolvedValue(me(IN_ONE));
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Not now' }));

    expect(await screen.findByText('screen:landing')).toBeInTheDocument();
    expect(screen.queryByText('screen:login')).toBeNull();
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
    expect(leaveMock).not.toHaveBeenCalled();
  });

  it('takes an operator with no organisation to the landing page too, which knows the queue', async () => {
    signedIn(0, true);
    fetchMeMock.mockResolvedValue(me({ operator: true }));
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Not now' }));

    expect(await screen.findByText('screen:landing')).toBeInTheDocument();
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
  });

  it('signs out somebody who belongs nowhere yet, of the sign-in service too', async () => {
    signedIn(0);
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Not now' }));

    await waitFor(() => expect(leaveMock).toHaveBeenCalledWith(END));
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(window.localStorage.getItem('auth_token')).toBeNull();
    expect(screen.queryByText('screen:login')).toBeNull();
  });
});

describe('where they belong now, and not at their sign-in', () => {
  it('let in since, with an invitation waiting: *Not now* is a way into the app', async () => {
    signedIn(0);
    fetchMeMock.mockResolvedValue(me(IN_ONE));
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Not now' }));

    expect(await screen.findByText('screen:landing')).toBeInTheDocument();
    expect(leaveMock).not.toHaveBeenCalled();
    expect(useAuthStore.getState()).toMatchObject({ tenantId: 'tenant-a', tenantCount: 1, user: { role: 'owner' } });
  });

  it('let in after this page was opened, in another tab: *Not now* is a way into the app too', async () => {
    signedIn(0);
    fetchMeMock.mockResolvedValueOnce(me()).mockResolvedValue(me(IN_ONE));
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Not now' }));

    expect(await screen.findByText('screen:landing')).toBeInTheDocument();
    expect(leaveMock).not.toHaveBeenCalled();
    expect(useAuthStore.getState()).toMatchObject({ isAuthenticated: true, tenantId: 'tenant-a', tenantCount: 1 });
    // Asked, and still not answered.
    expect(answerMock).not.toHaveBeenCalled();
  });

  it.each([
    ['somebody who belongs nowhere', 0, {}],
    ['a member', 1, IN_ONE],
  ] as const)('where that cannot be read, *Not now* says why to %s, and stays', async (_who, tenantCount, now) => {
    // It signed them out: whoever this browser is signed in as by then, which
    // the page had just failed to ask.
    signedIn(tenantCount);
    const refusal = Object.assign(new Error('Request failed with status code 429'), {
      isAxiosError: true,
      response: { status: 429, data: { error: 'too_many', message: 'Try again later.', messageNl: 'Probeer het later.' } },
    });
    fetchMeMock.mockResolvedValueOnce(me(now)).mockRejectedValueOnce(refusal).mockResolvedValue(me(IN_ONE));
    renderPage('nl');
    await userEvent.click(await screen.findByRole('button', { name: STRINGS.nl['invite.skip'] }));

    expect((await screen.findByRole('alert')).textContent).toBe('Probeer het later.');
    expect(leaveMock).not.toHaveBeenCalled();
    expect(screen.queryByText('screen:landing')).toBeNull();
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
    expect(screen.getByRole('button', { name: STRINGS.nl['nav.signOut'] })).toBeEnabled();

    // And the next press, once it can be read, goes on.
    await userEvent.click(screen.getByRole('button', { name: STRINGS.nl['invite.skip'] }));
    expect(await screen.findByText('screen:landing')).toBeInTheDocument();
  });

  it('made an operator after this page was opened: *Not now* leads to the landing page, which knows the queue', async () => {
    signedIn(0);
    fetchMeMock.mockResolvedValueOnce(me()).mockResolvedValue(me({ operator: true }));
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Not now' }));

    expect(await screen.findByText('screen:landing')).toBeInTheDocument();
    expect(leaveMock).not.toHaveBeenCalled();
    expect(useAuthStore.getState()).toMatchObject({ isAuthenticated: true, operator: true });
  });

  it('removed after this page was opened: *Not now* signs out, where every page leads back here', async () => {
    signedIn(1);
    fetchMeMock.mockResolvedValueOnce(me(IN_ONE)).mockResolvedValue(me());
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Not now' }));

    await waitFor(() => expect(leaveMock).toHaveBeenCalledWith(END));
    expect(screen.queryByText('screen:landing')).toBeNull();
  });

  it('let in since, and nothing waits: there is a way back, beside Sign out', async () => {
    signedIn(0);
    fetchMeMock.mockResolvedValue(me({ ...IN_ONE, invitations: [] }));
    renderPage();
    await userEvent.click(await screen.findByRole('link', { name: STRINGS.en['notFound.back'] }));
    expect(await screen.findByText('screen:landing')).toBeInTheDocument();
  });

  it('removed since, and invited elsewhere: *Not now* signs out, where every page leads back here', async () => {
    signedIn(1);
    fetchMeMock.mockResolvedValue(me());
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Not now' }));

    await waitFor(() => expect(leaveMock).toHaveBeenCalledWith(END));
    expect(screen.queryByText('screen:landing')).toBeNull();
  });
});

describe('a decline', () => {
  beforeEach(() => {
    vi.spyOn(globalThis, 'confirm').mockReturnValue(true);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('that leaves nothing signs out, and never shows the sign-in page while still signed in', async () => {
    signedIn(0);
    fetchMeMock
      .mockResolvedValueOnce(me())
      .mockResolvedValue(me({ invitations: [] }));
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Decline' }));

    await waitFor(() => expect(leaveMock).toHaveBeenCalledWith(END));
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(screen.queryByText('screen:login')).toBeNull();
  });

  it('that leaves an organisation goes to the migrations', async () => {
    signedIn(1);
    fetchMeMock
      .mockResolvedValueOnce(me())
      .mockResolvedValue(me({ invitations: [], tenants: [{ tenantId: 'tenant-a', role: 'owner' }] }));
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Decline' }));

    expect(await screen.findByText('screen:mappings')).toBeInTheDocument();
    expect(leaveMock).not.toHaveBeenCalled();
  });

  it('that leaves an operator with no organisation goes to the queue', async () => {
    signedIn(0, true);
    fetchMeMock.mockResolvedValueOnce(me({ operator: true })).mockResolvedValue(me({ invitations: [], operator: true }));
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Decline' }));

    expect(await screen.findByText('screen:queue')).toBeInTheDocument();
    expect(leaveMock).not.toHaveBeenCalled();
  });
});

describe('joining', () => {
  it('stores the name from the address, as the two sign-in doors do', async () => {
    signedIn(0);
    answerMock.mockResolvedValue({ tenantId: INVITATION.tenantId, outcome: 'accepted' });
    fetchMeMock
      .mockResolvedValueOnce(me())
      .mockResolvedValue(
        me({ invitations: [], tenantId: 'tenant-b', role: 'admin', tenants: [{ tenantId: 'tenant-b', role: 'admin' }] }),
      );
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Join' }));

    expect(await screen.findByText('screen:mappings')).toBeInTheDocument();
    expect(useAuthStore.getState().user).toMatchObject({
      email: 'marieke@jansen-partners.nl',
      name: 'marieke',
    });
  });
});

describe('an invitation that is not there any more', () => {
  const GONE = {
    en: 'No open invitation for you at that organisation.',
    nl: 'Er staat voor u geen uitnodiging open bij die organisatie.',
  } as const;
  const IN_IT = { invitations: [], tenantId: 'tenant-b', role: 'admin', tenants: [{ tenantId: 'tenant-b', role: 'admin' }] };
  beforeEach(() => {
    answerMock.mockRejectedValue(
      Object.assign(new Error('Request failed with status code 404'), {
        isAxiosError: true,
        response: { status: 404, data: { error: 'invitation_not_found', message: GONE.en, messageNl: GONE.nl } },
      }),
    );
  });
  afterEach(() => void vi.restoreAllMocks());

  it('takes whoever joined in another window on, as Join does', async () => {
    signedIn(0);
    fetchMeMock.mockResolvedValueOnce(me()).mockResolvedValue(me(IN_IT));
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Join' }));

    expect(await screen.findByText('screen:mappings')).toBeInTheDocument();
    expect(useAuthStore.getState()).toMatchObject({ tenantId: 'tenant-b', tenantCount: 1, user: { role: 'admin' } });
  });

  it.each(['en', 'nl'] as const)('says so when it was withdrawn, and takes its buttons away, in %s', async (locale) => {
    signedIn(0);
    fetchMeMock.mockResolvedValueOnce(me()).mockResolvedValue(me({ invitations: [] }));
    renderPage(locale);
    await userEvent.click(await screen.findByRole('button', { name: STRINGS[locale]['invite.accept'] }));

    expect((await screen.findByRole('alert')).textContent).toBe(GONE[locale]);
    expect(screen.getByText(STRINGS[locale]['invite.none'])).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: STRINGS[locale]['invite.accept'] })).toBeNull();
    // Somebody in no organisation has nowhere to go back to: *Sign out* is their way on.
    expect(screen.queryByRole('link', { name: STRINGS[locale]['notFound.back'] })).toBeNull();
    expect(screen.getByRole('button', { name: STRINGS[locale]['nav.signOut'] })).toBeInTheDocument();
  });

  it('and shows the ones that still wait', async () => {
    signedIn(0);
    const other = { ...INVITATION, tenantId: 'tenant-c', name: 'De Wit' };
    fetchMeMock.mockResolvedValueOnce(me({ invitations: [INVITATION, other] })).mockResolvedValue(me({ invitations: [other] }));
    renderPage();
    await userEvent.click((await screen.findAllByRole('button', { name: 'Join' }))[0]!);

    expect((await screen.findByRole('alert')).textContent).toBe(GONE.en);
    expect(screen.queryByText(INVITATION.name)).toBeNull();
    expect(screen.getByText('De Wit')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Join' })).toHaveLength(1);
  });

  it('joined in another window, and declined here: it says that nothing waits, and does not take them in', async () => {
    vi.spyOn(globalThis, 'confirm').mockReturnValue(true);
    signedIn(0);
    fetchMeMock.mockResolvedValueOnce(me()).mockResolvedValue(me(IN_IT));
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Decline' }));

    expect((await screen.findByRole('alert')).textContent).toBe(GONE.en);
    expect(screen.queryByText('screen:mappings')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Decline' })).toBeNull();
    // They are in it, so there is a way there.
    expect(screen.getByRole('link', { name: STRINGS.en['notFound.back'] })).toBeInTheDocument();
  });

  it('one of two joined in another window and the other withdrawn: a way to the one they are in', async () => {
    signedIn(0);
    const other = { ...INVITATION, tenantId: 'tenant-c', name: 'De Wit' };
    fetchMeMock.mockResolvedValueOnce(me({ invitations: [other, INVITATION] })).mockResolvedValue(me(IN_IT));
    renderPage();
    await userEvent.click((await screen.findAllByRole('button', { name: 'Join' }))[0]!);

    expect((await screen.findByRole('alert')).textContent).toBe(GONE.en);
    expect(screen.getByRole('link', { name: STRINGS.en['notFound.back'] })).toBeInTheDocument();
  });

  it('takes a decline of it for a decline', async () => {
    vi.spyOn(globalThis, 'confirm').mockReturnValue(true);
    signedIn(1);
    fetchMeMock
      .mockResolvedValueOnce(me())
      .mockResolvedValue(me({ invitations: [], tenants: [{ tenantId: 'tenant-a', role: 'owner' }] }));
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Decline' }));

    expect(await screen.findByText('screen:mappings')).toBeInTheDocument();
  });

  it('leaves somebody in another organisation a way back to it', async () => {
    signedIn(1);
    fetchMeMock
      .mockResolvedValueOnce(me())
      .mockResolvedValue(me({ invitations: [], tenants: [{ tenantId: 'tenant-a', role: 'owner' }] }));
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Join' }));

    expect((await screen.findByRole('alert')).textContent).toBe(GONE.en);
    await userEvent.click(screen.getByRole('link', { name: STRINGS.en['notFound.back'] }));
    expect(await screen.findByText('screen:landing')).toBeInTheDocument();
  });
});

describe('somebody else signed in in another tab of this browser', () => {
  // Families share a computer. The cookie is Daan's from then on, and he is
  // invited to the same organisation: every press on Marieke's old page would
  // answer for him, and end his sign-in.
  const THEIRS = me({ userId: 'sub-2', email: 'daan@example.org', invitations: [INVITATION, { ...INVITATION, tenantId: 'tenant-c', name: 'De Wit' }] });
  const SAID = {
    en:
      'This browser is signed in as daan@example.org now. Reload the page to go on as daan@example.org, ' +
      'or sign out and sign in as marieke@jansen-partners.nl.',
    nl:
      'Deze browser is nu aangemeld als daan@example.org. Laad de pagina opnieuw om als daan@example.org ' +
      'verder te gaan, of meld u af en meld u aan als marieke@jansen-partners.nl.',
  } as const;
  const NOTHING_CHANGED = { en: 'Nothing was changed.', nl: 'Er is niets gewijzigd.' } as const;
  const STILL_MARIEKE = { isAuthenticated: true, user: { id: 'sub-1', email: 'marieke@jansen-partners.nl' } };
  beforeEach(() => void vi.spyOn(globalThis, 'confirm').mockReturnValue(true));
  afterEach(() => void vi.restoreAllMocks());

  it.each([
    ['en', 'invite.accept'],
    ['en', 'invite.decline'],
    ['en', 'invite.skip'],
    ['nl', 'invite.accept'],
    ['nl', 'invite.decline'],
    ['nl', 'invite.skip'],
  ] as const)('in %s, %s answers nothing for them, signs nobody out, and says so', async (locale, press) => {
    signedIn(0);
    fetchMeMock.mockResolvedValueOnce(me()).mockResolvedValue(THEIRS);
    renderPage(locale);
    await userEvent.click(await screen.findByRole('button', { name: STRINGS[locale][press] }));

    expect((await screen.findByRole('alert')).textContent).toBe(`${NOTHING_CHANGED[locale]} ${SAID[locale]}`);
    expect(answerMock).not.toHaveBeenCalled();
    expect(leaveMock).not.toHaveBeenCalled();
    // The page stays Marieke's, with neither his list nor his account on it.
    expect(screen.getByText(INVITATION.name)).toBeInTheDocument();
    expect(screen.queryByText('De Wit')).toBeNull();
    expect(useAuthStore.getState()).toMatchObject(STILL_MARIEKE);
    // And what the sentence says to press is there.
    expect(screen.getByRole('button', { name: STRINGS[locale]['nav.signOut'] })).toBeEnabled();
  });

  it.each([
    ['a member', 1, false, IN_ONE],
    ['an operator with no organisation', 0, true, { operator: true }],
  ] as const)('*Not now* of %s does not lead into the app as them', async (_who, tenantCount, operator, now) => {
    signedIn(tenantCount, operator);
    fetchMeMock
      .mockResolvedValueOnce(me(now))
      .mockResolvedValue({ ...THEIRS, tenantId: 'tenant-c', role: 'owner', tenants: [{ tenantId: 'tenant-c', role: 'owner' }] });
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Not now' }));

    expect((await screen.findByRole('alert')).textContent).toBe(`${NOTHING_CHANGED.en} ${SAID.en}`);
    expect(screen.queryByText('screen:landing')).toBeNull();
    expect(leaveMock).not.toHaveBeenCalled();
    expect(useAuthStore.getState()).toMatchObject({ ...STILL_MARIEKE, operator });
  });

  it('after the answer went out: this page does not become theirs, nor says that nothing was changed', async () => {
    signedIn(0);
    answerMock.mockResolvedValue({ tenantId: INVITATION.tenantId, outcome: 'accepted' });
    const joined = me({ ...THEIRS, tenants: [{ tenantId: 'tenant-c', role: 'owner' }], tenantId: 'tenant-c', role: 'owner' });
    fetchMeMock.mockResolvedValueOnce(me()).mockResolvedValueOnce(me()).mockResolvedValue(joined);
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Join' }));

    expect((await screen.findByRole('alert')).textContent).toBe(SAID.en);
    expect(answerMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('screen:mappings')).toBeNull();
    expect(useAuthStore.getState()).toMatchObject(STILL_MARIEKE);
  });
});

describe('while a press waits', () => {
  const ALL = ['invite.accept', 'invite.decline', 'invite.skip'] as const;
  beforeEach(() => void vi.spyOn(globalThis, 'confirm').mockReturnValue(true));
  afterEach(() => void vi.restoreAllMocks());

  it.each([
    ['en', 'invite.accept', 'Joining…'],
    ['en', 'invite.decline', 'Join'],
    ['en', 'invite.skip', 'Join'],
    ['nl', 'invite.accept', 'Bezig toe te treden…'],
    ['nl', 'invite.decline', 'Meedoen'],
    ['nl', 'invite.skip', 'Meedoen'],
  ] as const)('in %s, after %s: no other can be made, and the first button reads %s', async (locale, press, reads) => {
    signedIn(0);
    // Two organisations wait, and only the pressed one's button says it.
    const two = me({ invitations: [INVITATION, { ...INVITATION, tenantId: 'tenant-c', name: 'De Wit' }] });
    let answered: (value: unknown) => void = () => {};
    fetchMeMock.mockResolvedValueOnce(two).mockReturnValueOnce(new Promise((resolve) => (answered = resolve)));
    renderPage(locale);
    const pressed = (await screen.findAllByRole('button', { name: STRINGS[locale][press] }))[0]!;
    const card = within(pressed.closest('li')!);
    await userEvent.click(pressed);

    const buttons = card.getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual([
      reads,
      STRINGS[locale]['invite.decline'],
      STRINGS[locale]['invite.skip'],
    ]);
    for (const list of screen.getAllByRole('listitem')) {
      for (const button of within(list).getAllByRole('button')) expect(button).toBeDisabled();
    }
    expect(within(screen.getAllByRole('listitem')[1]!).getAllByRole('button')[0]!.textContent).toBe(
      STRINGS[locale]['invite.accept'],
    );

    // Somebody else signed in: it stops, and every button is back as it was.
    answered(me({ userId: 'sub-2', email: 'daan@example.org' }));
    await screen.findByRole('alert');
    for (const key of ALL) {
      for (const button of screen.getAllByRole('button', { name: STRINGS[locale][key] })) expect(button).toBeEnabled();
    }
  });
});

describe('a list that could not be read', () => {
  it.each([
    ['en', 'We are at capacity.', 'Nothing is waiting for you.'],
    ['nl', 'Wij zitten vol.', 'Er wacht niets op u.'],
  ] as const)('says why, in %s, and does not say that nothing waits', async (locale, why, nothing) => {
    signedIn(0);
    const refusal = Object.assign(new Error('Request failed with status code 429'), {
      isAxiosError: true,
      response: { status: 429, data: { error: 'too_many', message: 'We are at capacity.', messageNl: 'Wij zitten vol.' } },
    });
    fetchMeMock.mockRejectedValue(refusal);
    renderPage(locale);

    expect((await screen.findByRole('alert')).textContent).toBe(why);
    expect(document.body.textContent).not.toContain(nothing);
  });

  it('and says that nothing waits when the list was read, and is empty', async () => {
    signedIn(1);
    fetchMeMock.mockResolvedValue(me({ invitations: [] }));
    renderPage('nl');
    expect(await screen.findByText('Er wacht niets op u.')).toBeInTheDocument();
  });
});

describe('what the page says', () => {
  it.each([
    ['nl', 'als beheerder'],
    ['en', 'as admin'],
  ] as const)('names the role as the app does, in %s', async (locale, said) => {
    signedIn(0);
    renderPage(locale);
    expect(await screen.findByText(new RegExp(`^${said}$`))).toBeInTheDocument();
  });

  it.each([
    ['owner', 'als eigenaar'],
    ['member', 'als lid'],
    ['viewer', 'als kijker'],
  ] as const)('says %s in Dutch', async (role, said) => {
    signedIn(0);
    fetchMeMock.mockResolvedValue(me({ invitations: [{ ...INVITATION, role }] }));
    renderPage('nl');
    expect(await screen.findByText(new RegExp(`^${said}$`))).toBeInTheDocument();
  });

  it('says in Dutch who signed in, beside a sentence that may say who the browser is signed in as now', async () => {
    signedIn(0);
    renderPage('nl');
    expect(await screen.findByText('U hebt zich aangemeld als marieke@jansen-partners.nl.')).toBeInTheDocument();
  });

  it('names the address that signed in, and offers Sign out', async () => {
    signedIn(0);
    renderPage();
    expect(await screen.findByText('You signed in as marieke@jansen-partners.nl.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(leaveMock).toHaveBeenCalledWith(END));
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
  });

  it('is one page: a main landmark under one first-level heading', async () => {
    signedIn(0);
    renderPage();
    expect(await screen.findByRole('main')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });
});
