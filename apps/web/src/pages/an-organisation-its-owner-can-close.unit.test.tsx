// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN ORGANISATION ITS OWNER CAN CLOSE (workplan 0144 T8; the owner,
 * 2026-12-23: *"yes. We need it."*).
 *
 * The API decides who may close and what a close does
 * (`a-closure-the-screen-can-read.unit.test.ts` and
 * `an-organisation-closed-at-every-door.unit.test.ts` in apps/api). What a
 * person using the screen could get wrong is what this file asserts, on the
 * Team page inside the app's own frame, with only the HTTP client stood in for:
 *
 *  1. **Whose it is.** The owner has the section, last on the page; an admin,
 *     a member and a viewer have none.
 *  2. **That nothing closes by accident.** No answer is chosen beforehand, the
 *     first press only asks, *Cancel* goes back, and 0 days, which cannot be
 *     undone, needs the organisation's name typed too.
 *  3. **That what was chosen is what is sent**, once, and nothing else.
 *  4. **That the answer is the API's**, in the reader's language, with where to
 *     end the access only they can end; and that it is there again after a
 *     reload, from the read.
 *  5. **That everyone is told**: the line at the top, the day in it, and for
 *     the owner the way to the reopen. Nothing when the read failed.
 *  6. **That a reopen is offered only while it can happen**, and that after it
 *     the page is as it was.
 */

import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AxiosError, AxiosHeaders } from 'axios';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { accessThatOutlivesErasure, erasureScopeText, erasureTimeline, erasureTimelineText } from '@openmig/shared';

const { apiGet, apiPost, auth } = vi.hoisted(() => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  auth: {
    isAuthenticated: true,
    user: { id: 'user-eva', email: 'eva@example.test', name: 'Eva', role: 'owner' },
    tenantId: 'acme',
    operator: false,
    tenantCount: 1,
    logout: () => {},
  },
}));
vi.mock('../services/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/api.ts')>()),
  default: { get: apiGet, post: apiPost },
}));
vi.mock('../stores/auth-store', () => ({
  useAuthStore: (selector?: (s: typeof auth) => unknown) => (selector ? selector(auth) : auth),
}));

import Layout from '../components/Layout.tsx';
import { isTheName } from '../components/CloseOrganisation.tsx';
import { STRINGS } from '../i18n/strings.ts';
import { LocaleProvider } from '../i18n/index.tsx';
import { formatDateTime } from '../i18n/datetime.ts';
import { legalUrl } from '../services/legal-links.ts';
import Tenants from './Tenants.tsx';

const EN = STRINGS.en;
const NL = STRINGS.nl;
const NAME = "Eva's familie";
const DAY = 24 * 60 * 60 * 1000;

/** What the API answers a close with, by the functions that write it there. */
function promise(closedAt: Date, windowDays: number) {
  const close = erasureTimeline({ closedAt, windowDays, backupRetentionDays: 7 });
  const kinds = ['imap', 'google-drive'];
  return {
    purgeAfter: close.purgeAfter.toISOString(),
    windowDays,
    backupsExpireAt: close.backupsExpireAt.toISOString(),
    backupRetentionDays: 7,
    erasureCompletesText: { en: erasureTimelineText(close, 'en'), nl: erasureTimelineText(close, 'nl') },
    canReopenUntil: windowDays > 0 ? close.purgeAfter.toISOString() : null,
    outlivingAccess: { en: accessThatOutlivesErasure(kinds, 'en'), nl: accessThatOutlivesErasure(kinds, 'nl') },
    neverTouched: { en: erasureScopeText('en'), nl: erasureScopeText('nl'), boundaries: [] },
  };
}

/** The API's one fact for these cases: whether it is closed, and since when. */
let closed: { closedAt: Date; windowDays: number } | null = null;
/** What the read answers instead, when a case sets it. */
let readAnswers: (() => Promise<unknown>) | null = null;

const refusal = (status: number, data: unknown) => {
  const config = { headers: new AxiosHeaders() };
  return new AxiosError('refused', 'ERR_BAD_REQUEST', config, {}, { status, statusText: '', headers: {}, config, data });
};

/** jsdom draws nothing, so it has none: what was brought into view, by its heading. */
const broughtIntoView: string[] = [];

beforeEach(() => {
  vi.clearAllMocks();
  broughtIntoView.length = 0;
  Element.prototype.scrollIntoView = function (this: Element) {
    broughtIntoView.push(this.querySelector('h2')?.textContent ?? '');
  };
  auth.user.role = 'owner';
  closed = null;
  readAnswers = null;
  apiGet.mockImplementation(async (path: string) => {
    if (path === '/tenants/acme/closure') {
      if (readAnswers) return readAnswers();
      return closed
        ? { data: { closed: true, closedAt: closed.closedAt.toISOString(), ...promise(closed.closedAt, closed.windowDays) } }
        : { data: { closed: false } };
    }
    if (path === '/tenants/acme') {
      return { data: { id: 'acme', name: NAME, slug: 'evas-familie', createdAt: '2026-10-01T10:00:00.000Z' } };
    }
    if (path === '/tenants/acme/members') {
      const eva = { id: 'm-1', tenantId: 'acme', userId: 'user-eva', email: 'eva@example.test', role: 'owner', status: 'active' };
      return { data: { members: [{ ...eva, invitedAt: null, joinedAt: '2026-10-01T10:00:00.000Z' }] } };
    }
    throw new Error(`no part of this case: ${path}`);
  });
  apiPost.mockImplementation(async (path: string, body: { windowDays: number }) => {
    if (path === '/tenants/acme/close') {
      closed = { closedAt: new Date(), windowDays: body.windowDays };
      return { data: { status: 'closed', passesStopped: 0, standingGrants: [], ...promise(closed.closedAt, body.windowDays) } };
    }
    if (path === '/tenants/acme/reopen') {
      closed = null;
      return { data: { status: 'active' } };
    }
    throw new Error(`no part of this case: ${path}`);
  });
});
afterEach(() => {
  delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  window.localStorage.clear();
  vi.unstubAllEnvs();
});

/** The Team page, in the app's frame, as a reader of `locale` has it. */
function open(locale: 'en' | 'nl' = 'en', at = '/tenants') {
  window.localStorage.setItem('ownpace.locale', locale);
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <LocaleProvider>
        <MemoryRouter initialEntries={[at]}>
          <Routes>
            <Route path="/" element={<Layout />}>
              <Route path="tenants" element={<Tenants />} />
              <Route path="*" element={<p>another page</p>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </LocaleProvider>
    </QueryClientProvider>,
  );
}

const section = (name: string) => screen.findByRole('region', { name });
const fill = (text: string, vars: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (whole, key: string) => String(vars[key] ?? whole));

describe('whose it is', () => {
  it('the owner has the section, last on the page', async () => {
    open();
    const close = await section(EN['tenants.close.heading']);
    const headings = screen.getAllByRole('heading', { level: 2 });
    expect(headings[headings.length - 1]).toBe(within(close).getByRole('heading', { level: 2 }));
  });

  it.each(['admin', 'member', 'viewer'])('a %s has none', async (role) => {
    auth.user.role = role;
    open();
    await screen.findByText('eva@example.test');
    await waitFor(() => expect(apiGet).toHaveBeenCalledWith('/tenants/acme/closure'));
    expect(screen.queryByRole('heading', { name: EN['tenants.close.heading'] })).not.toBeInTheDocument();
  });
});

describe('nothing closes by accident', () => {
  it('nothing is chosen beforehand, and the first press only asks', async () => {
    const user = userEvent.setup();
    open();
    const close = await section(EN['tenants.close.heading']);
    const windows = within(close).getAllByRole('radio');
    expect(windows).toHaveLength(4);
    for (const radio of windows) expect(radio).not.toBeChecked();
    const arm = within(close).getByRole('button', { name: EN['tenants.close.arm'] });
    expect(arm).toBeDisabled();

    await user.click(within(close).getByRole('radio', { name: fill(EN['tenants.close.window.n'], { days: 30 }) }));
    await user.click(arm);
    const question = within(close).getByRole('form', { name: fill(EN['tenants.close.confirm'], { name: NAME, days: 30 }) });
    expect(question).toHaveFocus();
    // The answer it asks about cannot change under it.
    for (const radio of windows) expect(radio).toBeDisabled();
    expect(apiPost).not.toHaveBeenCalled();

    await user.click(within(question).getByRole('button', { name: EN['common.cancel'] }));
    expect(within(close).getByRole('button', { name: EN['tenants.close.arm'] })).toHaveFocus();
    expect(apiPost).not.toHaveBeenCalled();
  });

  it('says under the pale button that the choice comes first, and stops once it is made (0189 T7, g)', async () => {
    const user = userEvent.setup();
    open();
    const close = await section(EN['tenants.close.heading']);
    const arm = within(close).getByRole('button', { name: EN['tenants.close.arm'] });
    expect(arm).toBeDisabled();
    expect(arm).toHaveAccessibleDescription('Choose first when the data should be erased.');
    await user.click(within(close).getByRole('radio', { name: fill(EN['tenants.close.window.n'], { days: 30 }) }));
    expect(arm).not.toHaveAttribute('aria-describedby');
    expect(within(close).queryByText('Choose first when the data should be erased.')).toBeNull();
  });

  it('the second press sends what was chosen, once, and nothing else', async () => {
    const user = userEvent.setup();
    open();
    const close = await section(EN['tenants.close.heading']);
    await user.click(within(close).getByRole('radio', { name: fill(EN['tenants.close.window.n'], { days: 7 }) }));
    await user.click(within(close).getByRole('button', { name: EN['tenants.close.arm'] }));
    await user.click(within(close).getByRole('button', { name: EN['tenants.close.yes'] }));
    await section(EN['tenants.closed.heading']);
    expect(apiPost.mock.calls).toEqual([['/tenants/acme/close', { windowDays: 7 }]]);
  });

  it('0 days, which cannot be undone, needs the name typed too', async () => {
    const user = userEvent.setup();
    open();
    const close = await section(EN['tenants.close.heading']);
    await user.click(within(close).getByRole('radio', { name: EN['tenants.close.window.0'] }));
    await user.click(within(close).getByRole('button', { name: EN['tenants.close.arm'] }));
    const yes = within(close).getByRole('button', { name: EN['tenants.close.yes'] });
    const field = within(close).getByRole('textbox', { name: EN['tenants.close.typeName'] });
    expect(yes).toBeDisabled();
    await user.type(field, 'Eva');
    expect(yes).toBeDisabled();
    await user.keyboard('{Enter}');
    expect(apiPost).not.toHaveBeenCalled();
    // As a phone writes it: its own apostrophe, a capital more, a space after.
    await user.clear(field);
    await user.type(field, 'Eva’s Familie ');
    expect(yes).toBeEnabled();
    await user.click(yes);
    await section(EN['tenants.closed.heading']);
    expect(apiPost.mock.calls).toEqual([['/tenants/acme/close', { windowDays: 0 }]]);
  });

  it('an empty answer is never the name, whatever the name is', () => {
    expect(isTheName('', '')).toBe(false);
    expect(isTheName('  ', ' ')).toBe(false);
    expect(isTheName('De “Boer”', 'de "boer"')).toBe(true);
    expect(isTheName('De Boer', 'De Boers')).toBe(false);
  });

  it('a refusal says why, and reads again what the organisation now is', async () => {
    const user = userEvent.setup();
    open();
    const close = await section(EN['tenants.close.heading']);
    await user.click(within(close).getByRole('radio', { name: fill(EN['tenants.close.window.n'], { days: 90 }) }));
    await user.click(within(close).getByRole('button', { name: EN['tenants.close.arm'] }));
    // A colleague who also owns it closed it a moment ago.
    apiPost.mockImplementationOnce(async () => {
      closed = { closedAt: new Date(), windowDays: 30 };
      throw refusal(409, { error: 'not_open', message: 'It is closed already.' });
    });
    await user.click(within(close).getByRole('button', { name: EN['tenants.close.yes'] }));
    expect(await section(EN['tenants.closed.heading'])).toBeInTheDocument();
  });

  it('a press that failed says so, and the question stays', async () => {
    const user = userEvent.setup();
    open('nl');
    const close = await section(NL['tenants.close.heading']);
    await user.click(within(close).getByRole('radio', { name: fill(NL['tenants.close.window.n'], { days: 90 }) }));
    await user.click(within(close).getByRole('button', { name: NL['tenants.close.arm'] }));
    apiPost.mockRejectedValueOnce(refusal(409, { error: 'not_open', message: 'In English.', messageNl: 'In het Nederlands.' }));
    await user.click(within(close).getByRole('button', { name: NL['tenants.close.yes'] }));
    expect(await within(close).findByRole('alert')).toHaveTextContent(`${NL['tenants.close.failed']} In het Nederlands.`);
    expect(within(close).getByRole('button', { name: NL['tenants.close.yes'] })).toBeEnabled();
  });
});

describe('what the owner is told', () => {
  it('the API’s own sentences, in Dutch to a Dutch reader, and again after a reload', async () => {
    const user = userEvent.setup();
    const first = open('nl');
    const close = await section(NL['tenants.close.heading']);
    await user.click(within(close).getByRole('radio', { name: fill(NL['tenants.close.window.n'], { days: 30 }) }));
    await user.click(within(close).getByRole('button', { name: NL['tenants.close.arm'] }));
    await user.click(within(close).getByRole('button', { name: NL['tenants.close.yes'] }));

    const said = async () => {
      const done = await section(NL['tenants.closed.heading']);
      const { erasureCompletesText, outlivingAccess, neverTouched, canReopenUntil } = promise(closed!.closedAt, 30);
      expect(within(done).getByText(erasureCompletesText.nl)).toBeInTheDocument();
      expect(
        within(done).getByText(fill(NL['tenants.closed.reopen.until'], { when: formatDateTime(canReopenUntil!, 'nl') })),
      ).toBeInTheDocument();
      const list = within(within(done).getByRole('list')).getAllByRole('listitem');
      expect(list.map((li) => li.textContent)).toEqual(
        outlivingAccess.nl.map((access) => `${access.heading}: ${access.body} (${access.where})`),
      );
      expect(outlivingAccess.nl.length).toBeGreaterThan(1);
      for (const paragraph of neverTouched.nl.split('\n\n')) expect(within(done).getByText(paragraph)).toBeInTheDocument();
      return done;
    };
    const done = await said();
    // The button pressed has gone: focus is on what the organisation now is.
    expect(within(done).getByRole('heading', { level: 2 })).toHaveFocus();
    first.unmount();
    open('nl');
    await said();
  });

  it('that a few things stay longer, with the policy beside it, before the press and after it (0189 T6)', async () => {
    const user = userEvent.setup();
    open('nl');
    const close = await section(NL['tenants.close.heading']);
    const policy = (within_: HTMLElement) => {
      const said = within(within_).getByText((_, el) => el?.tagName === 'P' && (el.textContent ?? '').startsWith(NL['tenants.close.longer']));
      const link = within(said).getByRole('link', { name: new RegExp(`^${NL['acceptance.doc.privacy']}`) });
      expect(link).toHaveAttribute('href', legalUrl('privacy', 'nl'));
      expect(link).toHaveAttribute('target', '_blank');
      return said;
    };
    // Before the press, between what goes and what is not touched at all.
    const before = policy(close);
    expect(before.previousElementSibling).toHaveTextContent(NL['tenants.close.effect']);
    expect(before.nextElementSibling).toHaveTextContent(NL['tenants.close.untouched']);

    await user.click(within(close).getByRole('radio', { name: fill(NL['tenants.close.window.n'], { days: 30 }) }));
    await user.click(within(close).getByRole('button', { name: NL['tenants.close.arm'] }));
    await user.click(within(close).getByRole('button', { name: NL['tenants.close.yes'] }));
    // After it, under the sentence that says when the erasure completes.
    const done = await section(NL['tenants.closed.heading']);
    const after = policy(done);
    expect(after.previousElementSibling).toHaveTextContent(promise(closed!.closedAt, 30).erasureCompletesText.nl);
  });

  it('what is left of a year paid ahead ends with it, said wherever it can be paid', async () => {
    const paid = open();
    await section(EN['tenants.close.heading']);
    expect(screen.getByText(EN['tenants.close.credit'])).toBeInTheDocument();
    paid.unmount();
    vi.stubEnv('VITE_OWNPACE_STAGE', 'alpha');
    open();
    await section(EN['tenants.close.heading']);
    expect(screen.queryByText(EN['tenants.close.credit'])).not.toBeInTheDocument();
  });

  it('a read that failed says so, and offers no press', async () => {
    readAnswers = async () => {
      throw refusal(500, { error: 'closure_read_failed', message: 'Reference 1a2b3c4d' });
    };
    open();
    const close = await section(EN['tenants.close.heading']);
    expect(within(close).getByText(EN['tenants.close.readError'])).toBeInTheDocument();
    expect(within(close).queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('everyone in it is told', () => {
  const note = () => screen.queryByText(/This organisation was closed/);
  const CLOSED_AT = new Date(Date.now() - 2 * DAY);

  it('at the top of every page, with the day its data goes, and for the owner the way to the reopen', async () => {
    closed = { closedAt: CLOSED_AT, windowDays: 30 };
    const user = userEvent.setup();
    open('en', '/mappings');
    expect(await screen.findByText(/This organisation was closed/)).toHaveTextContent(
      `This organisation was closed on ${CLOSED_AT.toISOString().slice(0, 10)}. No new work starts with the access it gave. ` +
        `Its data is removed from the service on ${new Date(CLOSED_AT.getTime() + 30 * DAY).toISOString().slice(0, 10)}. ` +
        'Until then, its owner can reopen it.',
    );
    await user.click(screen.getByRole('link', { name: EN['tenants.closed.toReopen'] }));
    const there = await section(EN['tenants.closed.heading']);
    await waitFor(() => expect(within(there).getByRole('heading', { level: 2 })).toHaveFocus());
    expect(broughtIntoView).toEqual([EN['tenants.closed.heading']]);
  });

  it.each(['admin', 'member', 'viewer'])('a %s reads the line, and gets no link to a press they do not have', async (role) => {
    auth.user.role = role;
    closed = { closedAt: CLOSED_AT, windowDays: 30 };
    open('en', '/mappings');
    expect(await screen.findByText(/This organisation was closed/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: EN['tenants.closed.toReopen'] })).not.toBeInTheDocument();
  });

  it('it appears with the close and goes with the reopen, on the page that is open', async () => {
    const user = userEvent.setup();
    open();
    const close = await section(EN['tenants.close.heading']);
    expect(note()).not.toBeInTheDocument();
    await user.click(within(close).getByRole('radio', { name: fill(EN['tenants.close.window.n'], { days: 30 }) }));
    await user.click(within(close).getByRole('button', { name: EN['tenants.close.arm'] }));
    await user.click(within(close).getByRole('button', { name: EN['tenants.close.yes'] }));
    expect(await screen.findByText(/This organisation was closed/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: EN['tenants.closed.reopen'] }));
    await waitFor(() => expect(note()).not.toBeInTheDocument());
  });

  it.each([
    ['while it is open', () => Promise.resolve({ data: { closed: false } })],
    ['when the read failed', () => Promise.reject(refusal(500, { error: 'closure_read_failed', message: 'x' }))],
  ])('says nothing %s', async (_name, answers) => {
    readAnswers = answers;
    open('en', '/mappings');
    await screen.findByText('another page');
    await waitFor(() => expect(apiGet).toHaveBeenCalledWith('/tenants/acme/closure'));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(note()).not.toBeInTheDocument();
  });

  it('closed by hand, with no day given: said, with no day and no reopen', async () => {
    readAnswers = async () => ({ data: { closed: true, closedAt: null, purgeAfter: null } });
    open();
    const done = await section(EN['tenants.closed.heading']);
    expect(within(done).queryByRole('button')).not.toBeInTheDocument();
    expect(note()).toHaveTextContent('This organisation was closed. No new work starts with the access it gave.');
    expect(screen.queryByRole('link', { name: EN['tenants.closed.toReopen'] })).not.toBeInTheDocument();
  });
});

describe('the reopen', () => {
  it('one press, while its window is open, and the page is as it was', async () => {
    closed = { closedAt: new Date(Date.now() - 6 * DAY), windowDays: 7 };
    const user = userEvent.setup();
    open();
    const done = await section(EN['tenants.closed.heading']);
    await user.click(within(done).getByRole('button', { name: EN['tenants.closed.reopen'] }));
    const close = await section(EN['tenants.close.heading']);
    expect(apiPost.mock.calls).toEqual([['/tenants/acme/reopen', {}]]);
    expect(within(close).getByRole('status')).toHaveTextContent(EN['tenants.closed.reopened']);
    expect(within(close).getByRole('heading', { level: 2 })).toHaveFocus();
    for (const radio of within(close).getAllByRole('radio')) expect(radio).not.toBeChecked();
  });

  it.each([
    ['its window has run out', { closedAt: new Date(Date.now() - 8 * DAY), windowDays: 7 }],
    ['it was closed with 0 days', { closedAt: new Date(), windowDays: 0 }],
  ])('is not offered once %s', async (_name, how) => {
    closed = how;
    open();
    const done = await section(EN['tenants.closed.heading']);
    expect(within(done).getByText(EN['tenants.closed.final'])).toBeInTheDocument();
    expect(within(done).queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: EN['tenants.closed.toReopen'] })).not.toBeInTheDocument();
  });

  it('a refusal says why, in the reader’s language', async () => {
    closed = { closedAt: new Date(), windowDays: 7 };
    apiPost.mockRejectedValueOnce(
      refusal(409, { error: 'cannot_reopen', message: 'In English.', messageNl: 'De termijn is voorbij.' }),
    );
    const user = userEvent.setup();
    open('nl');
    const done = await section(NL['tenants.closed.heading']);
    await user.click(within(done).getByRole('button', { name: NL['tenants.closed.reopen'] }));
    expect(await within(done).findByRole('alert')).toHaveTextContent(
      `${NL['tenants.closed.reopen.failed']} De termijn is voorbij.`,
    );
  });
});
