// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The progress page (workplan 0122 T4).
 *
 * The reader has no account, no other screen and nobody to ask but the person
 * who sent them the link, so what is asserted here is what would mislead
 * somebody in that position:
 *
 *  - **zero and nothing-yet are different sentences**, and the page must not
 *    reach for the first when the truth is the second;
 *  - **a completion and a last-touched time are different claims**, and the
 *    weaker one has to be worded as the weaker one;
 *  - **a failure is explained in words this reader can use**, never in the
 *    owner's remedies and never in the provider's prose;
 *  - **a refused link answers with the server's own sentence**, which is the
 *    one written to be forwarded.
 *
 * Assertions are on the English strings, relying on `useLocale`'s documented
 * un-provided fallback, the same way `Grant.unit.test.tsx` does.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import { AxiosError, AxiosHeaders } from 'axios';

const { readMock, withdrawMock, withdrawAccountMock, serverMessageMock, reportAvailableMock } = vi.hoisted(() => ({
  readMock: vi.fn(),
  withdrawMock: vi.fn(),
  withdrawAccountMock: vi.fn(),
  serverMessageMock: vi.fn(() => 'a server sentence'),
  reportAvailableMock: vi.fn(async () => false),
}));

// Whether *Report this link* can reach anybody; no helpdesk unless a case says so.
vi.mock('../services/link-report-service.ts', () => ({
  linkReportApi: { available: reportAvailableMock, send: vi.fn() },
}));

vi.mock('../services/view-service.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/view-service.ts')>();
  return {
    ...actual,
    viewApi: { read: readMock, withdraw: withdrawMock, withdrawAccount: withdrawAccountMock },
  };
});
vi.mock('../services/api.ts', () => ({ default: {}, serverMessage: serverMessageMock }));

// The managed service unless a case says the appliance: only the edition's answer is replaced.
const { editionFlag } = vi.hoisted(() => ({ editionFlag: { selfhost: false } }));
vi.mock('../services/edition.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/edition.ts')>()),
  isSelfHost: () => editionFlag.selfhost,
}));

import View from './View.tsx';
import { LocaleProvider } from '../i18n/index.tsx';

const YESTERDAY = new Date(Date.now() - 86_400_000).toISOString();
const IN_A_MONTH = new Date(Date.now() + 30 * 86_400_000).toISOString();

const row = (over: Record<string, unknown> = {}) => ({
  domain: 'email' as const,
  state: 'in_progress' as const,
  itemsSynced: 4211,
  itemsFailed: 0,
  bytesTransferred: 91_000_000,
  itemsRetrying: 0,
  itemsNeedingDecision: 0,
  ...over,
});

const payload = (over: Record<string, unknown> = {}) => ({
  organisation: 'Example family',
  state: 'active' as const,
  started: true,
  domains: [row()],
  expiresAt: IN_A_MONTH,
  grant: { state: 'none' as const },
  ...over,
});

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/view/abc.def']}>
        <Routes>
          <Route path="/view/:link" element={<View />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  serverMessageMock.mockReturnValue('a server sentence');
  readMock.mockResolvedValue(payload());
});

describe('what the page says', () => {
  it('names who is doing this, in a sentence rather than a chip', async () => {
    renderPage();
    expect(await screen.findByText(/Example family is migrating your email, calendar and files/)).toBeInTheDocument();
    // `active` reads as "Active" everywhere else in the product. Here it is a
    // whole sentence, because the reader is not scanning twenty migrations —
    // they are reading about their own.
    // In D1's words since 2026-11-26, workplan 0176 T2.
    expect(screen.getByText('Copying is in progress.')).toBeInTheDocument();
    expect(screen.queryByText('Active')).not.toBeInTheDocument();
  });

  // *Kept in sync* left the progress row long ago: the stage says *kept in
  // step* / *wordt bijgehouden*, and this sentence now does too (the owner,
  // 2026-10-18), saying where the new things come from.
  // And copied, in D1's words (2026-11-26, workplan 0176 T2, §15).
  it.each([
    ['en', 'Anything new on your old account is still copied.'],
    ['nl', 'Wat nieuw binnenkomt op uw oude account, wordt ook nog gekopieerd.'],
  ] as const)('%s: a migration that keeps following says so in the stage’s words', async (locale, sentence) => {
    window.localStorage.setItem('ownpace.locale', locale);
    try {
      readMock.mockResolvedValue(payload({ state: 'continuous' }));
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      render(
        <QueryClientProvider client={qc}>
          <LocaleProvider>
            <MemoryRouter initialEntries={['/view/abc.def']}>
              <Routes>
                <Route path="/view/:link" element={<View />} />
              </Routes>
            </MemoryRouter>
          </LocaleProvider>
        </QueryClientProvider>,
      );
      expect(await screen.findByText(sentence)).toBeInTheDocument();
      expect(screen.queryByText(/in sync/)).not.toBeInTheDocument();
    } finally {
      window.localStorage.removeItem('ownpace.locale');
    }
  });

  it('counts what has been copied, and says how much has moved', async () => {
    renderPage();
    // *copied*, where it said *migrated* (2026-11-26, workplan 0176 D1, T2).
    expect(await screen.findByText('4211 copied')).toBeInTheDocument();
    expect(screen.getByText('Email')).toBeInTheDocument();
    expect(screen.getByText(/86.8 MB moved so far/)).toBeInTheDocument();
  });

  it('says nothing has been copied rather than showing zeroes', async () => {
    // The hour after somebody grants: no status rows exist. Five domains
    // reading `0` would say FINISHED, and moved nothing.
    readMock.mockResolvedValue(payload({ started: false, domains: [] }));
    renderPage();
    expect(await screen.findByText('Nothing has been copied yet.')).toBeInTheDocument();
    expect(screen.queryByText(/^\d+ copied$/)).not.toBeInTheDocument();
    expect(screen.queryByText(/moved so far/)).not.toBeInTheDocument();
  });

  it('separates "up to date as of" from "last worked on"', async () => {
    // A COMPLETION is the only honest source for the strong claim. A domain
    // that has never completed gets the weaker sentence, worded as weaker.
    readMock.mockResolvedValue(payload({ domains: [row({ lastActiveAt: YESTERDAY })] }));
    renderPage();
    expect(await screen.findByText(/Still copying; last worked on/)).toBeInTheDocument();
    expect(screen.queryByText(/Up to date as of/)).not.toBeInTheDocument();
  });

  it('says not started yet when a domain has neither time', async () => {
    // Never `undefined` beside a label, and never a date we do not have.
    readMock.mockResolvedValue(payload({ domains: [row({ itemsSynced: 0 })] }));
    renderPage();
    expect(await screen.findByText('Not started yet.')).toBeInTheDocument();
  });

  it('states its own expiry, for somebody who bookmarked it', async () => {
    renderPage();
    expect(await screen.findByText(/This page works until/)).toBeInTheDocument();
  });
});

describe('the accessibility statement (workplan 0145 T9 (b))', () => {
  it('is linked at the foot of the page, for a person who has only this link', async () => {
    renderPage();
    const link = await screen.findByRole('link', { name: 'Accessibility' });
    expect(link.getAttribute('href')).toMatch(/\/accessibility\.html$/);
  });
});

describe('the privacy policy (the owner, 2026-11-23)', () => {
  afterEach(() => {
    editionFlag.selfhost = false;
  });

  it('is linked beside the accessibility statement on the managed service', async () => {
    renderPage();
    const link = await screen.findByRole('link', { name: 'Privacy policy' });
    expect(link.getAttribute('href')).toMatch(/\/privacy\.html$/);
    expect(link.parentElement).toBe(screen.getByRole('link', { name: 'Accessibility' }).parentElement);
  });

  it('is not linked on an appliance, which runs under its owner\'s policy, not ours', async () => {
    editionFlag.selfhost = true;
    renderPage();
    await screen.findByRole('link', { name: 'Accessibility' });
    expect(screen.queryByRole('link', { name: 'Privacy policy' })).toBeNull();
  });
});

describe('when something is wrong', () => {
  it('counts what needs attention and points at the right person', async () => {
    readMock.mockResolvedValue(
      payload({ domains: [row({ itemsFailed: 3, itemsNeedingDecision: 3 })] }),
    );
    renderPage();
    expect(
      await screen.findByText('3 items need someone to look at them.'),
    ).toBeInTheDocument();
  });

  it('explains a failure in THIS reader’s words, not the owner’s remedy', async () => {
    readMock.mockResolvedValue(
      payload({
        domains: [row({ itemsNeedingDecision: 1, lastErrorCategory: 'auth_expired', failedSide: 'source' })],
      }),
    );
    renderPage();
    // The owner's sentence for this category sends somebody to the Connections
    // page. This reader has no account to reach one with, so they are told the
    // fact and who can act on it.
    expect(await screen.findByText(/needs renewing/)).toBeInTheDocument();
    expect(screen.queryByText(/Connections page/)).not.toBeInTheDocument();
    // Their old account, not "the source side".
    expect(screen.getByText(/your old account/)).toBeInTheDocument();
  });

  /**
   * A FAULT OF OURS (workplan 0182 T10; the owner's words of 2026-12-02). Our
   * own database refusing our own role was filed `auth_expired`, and this
   * reader was told the connection to their account needed renewing. It did
   * not: the line says the fault is ours, and asks nothing of them.
   */
  it('says a fault of ours as ours, and that it carries on', async () => {
    readMock.mockResolvedValue(payload({ domains: [row({ lastErrorCategory: 'fault_on_our_side' })] }));
    renderPage();
    expect(
      await screen.findByText(
        'Something went wrong on our side, not at any of your accounts. It carries on once it is put right.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/needs renewing/)).not.toBeInTheDocument();
  });

  it('renders a pause as a reason, not as a failure', async () => {
    readMock.mockResolvedValue(
      payload({
        domains: [
          row({
            pausedReason: {
              kind: 'daily-download-ceiling',
              provider: 'imap.gmail.com',
              windowResetsAt: null,
            },
          }),
        ],
      }),
    );
    renderPage();
    expect(await screen.findByRole('note')).toBeInTheDocument();
    expect(screen.getByText(/imap.gmail.com/)).toBeInTheDocument();
  });

  it('ignores a pause reason it does not recognise rather than rendering it raw', async () => {
    // A jsonb column accepts whatever the writer put there, and a row from an
    // older or newer build must not become a half-sentence on the one page
    // whose reader cannot check anything.
    readMock.mockResolvedValue(payload({ domains: [row({ pausedReason: { kind: 'hibernating' } })] }));
    renderPage();
    await screen.findByText('4211 copied');
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
  });

  it("shows a refused link in the SERVER's words — they are written to be forwarded", async () => {
    // The server's sentence in the body, which is what the page reads
    // (`link-refusal.ts`), not the error's own message.
    const refused = new AxiosError('Request failed with status code 401');
    refused.response = {
      status: 401,
      statusText: '',
      headers: {},
      config: { headers: new AxiosHeaders() },
      data: { error: 'link_unusable', message: 'This link no longer works. Ask them for a new link.' },
    };
    readMock.mockRejectedValue(refused);
    renderPage();
    expect(await screen.findByText(/Ask them for a new link/)).toBeInTheDocument();
    // And no counts of any kind: a refusal is not a migration with nothing in it.
    expect(screen.queryByText(/copied|migrated/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Nothing has been copied yet/)).not.toBeInTheDocument();
    // The stop is on this page only, and the page no longer opens (workplan
    // 0189 T5, F25): it says that the access can be ended without it.
    expect(
      screen.getByText(
        'You do not need this page to end the access. At your own provider, remove Ownpace from the apps that have access, or change the password you gave.',
      ),
    ).toBeInTheDocument();
  });
});

describe('the access they gave, and taking it back (0108 T8 (c))', () => {
  const WITHDRAWN_AT = '2026-09-24T06:00:00.000Z';

  // *Stop copying*, its question a screen of its own with two answers of one size, then what
  // the provider answered (2026-11-26, workplan 0176 D2, T5, §9.1): *Withdraw access* opened a row under it.
  it('offers to stop, and asks once more, on a screen of its own, before it does', async () => {
    readMock.mockResolvedValue(payload({ organisation: 'Example Care', grant: { state: 'granted' } }));
    renderPage();
    expect(await screen.findByText(/Example Care reads your Google account/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Stop copying' }));

    // Said before the second press: what stops, what stays, that Google takes it back for the
    // whole app, and that continuing later needs a new link.
    expect(await screen.findByRole('heading', { level: 1, name: 'Stop copying from your Google account?' })).toBeInTheDocument();
    expect(screen.getByText(/What is already copied stays where it was copied to/)).toBeInTheDocument();
    expect(screen.getByText(/Google ends everything you allowed Ownpace/)).toBeInTheDocument();
    expect(screen.getByText('Continuing later needs a new link from Example Care.')).toBeInTheDocument();
    expect(withdrawMock).not.toHaveBeenCalled();
  });

  it('keeps it when the person thinks better of it', async () => {
    readMock.mockResolvedValue(payload({ grant: { state: 'granted' } }));
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Stop copying' }));
    fireEvent.click(await screen.findByRole('button', { name: 'No, do not stop' }));

    expect(await screen.findByRole('button', { name: 'Stop copying' })).toBeInTheDocument();
    expect(withdrawMock).not.toHaveBeenCalled();
  });

  it('says Google confirmed it, when Google did', async () => {
    readMock.mockResolvedValue(payload({ grant: { state: 'granted' } }));
    withdrawMock.mockResolvedValue({ withdrawnAt: WITHDRAWN_AT, atGoogle: 'revoked' });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Stop copying' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Yes, stop' }));

    expect(await screen.findByText('Google confirmed it. Ownpace can no longer reach this account.')).toBeInTheDocument();
    expect(withdrawMock).toHaveBeenCalledWith('abc.def');
    expect(screen.getByText('You do not have to do anything.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /myaccount\.google\.com/ })).not.toBeInTheDocument();
  });

  it('says it was deleted here and where to finish it, when Google did not confirm', async () => {
    readMock.mockResolvedValue(payload({ grant: { state: 'granted' } }));
    withdrawMock.mockResolvedValue({ withdrawnAt: WITHDRAWN_AT, atGoogle: 'not_confirmed' });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Stop copying' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Yes, stop' }));

    expect(await screen.findByText(/Google did not confirm\./)).toBeInTheDocument();
    expect(screen.getByText(/remove Ownpace yourself from the list of apps at Google/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'myaccount.google.com/connections' })).toHaveAttribute(
      'href',
      'https://myaccount.google.com/connections',
    );
  });

  /** A 409 with the server's two halves, as `view.ts` answers a withdrawal it refuses. */
  const alreadyWithdrawn = () => {
    const refused = new AxiosError('Request failed with status code 409');
    refused.response = {
      status: 409,
      statusText: '',
      headers: {},
      config: { headers: new AxiosHeaders() },
      data: {
        error: 'nothing_granted',
        message: 'You already withdrew your permission, on 2026-09-24.',
        messageNl: 'U hebt uw toestemming op 2026-09-24 al ingetrokken.',
      },
    };
    return refused;
  };

  it('shows the server’s own sentence when there was nothing to take back, and announces it', async () => {
    readMock.mockResolvedValue(payload({ grant: { state: 'granted' } }));
    withdrawMock.mockRejectedValue(alreadyWithdrawn());
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Stop copying' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Yes, stop' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('You already withdrew your permission, on 2026-09-24.');
  });

  // The owner's decisions of 2026-11-26: the Dutch page showed the English half.
  it('says the refusal in Dutch on a Dutch page', async () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    try {
      readMock.mockResolvedValue(payload({ grant: { state: 'granted' } }));
      withdrawMock.mockRejectedValue(alreadyWithdrawn());
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      render(
        <QueryClientProvider client={qc}>
          <LocaleProvider>
            <MemoryRouter initialEntries={['/view/abc.def']}>
              <Routes>
                <Route path="/view/:link" element={<View />} />
              </Routes>
            </MemoryRouter>
          </LocaleProvider>
        </QueryClientProvider>,
      );
      // *Kopiëren stoppen*, where it said *Toegang intrekken* (2026-11-26, workplan 0176 D2).
      fireEvent.click(await screen.findByRole('button', { name: 'Kopiëren stoppen' }));
      fireEvent.click(await screen.findByRole('button', { name: /^Ja,/ }));
      expect(await screen.findByRole('alert')).toHaveTextContent('U hebt uw toestemming op 2026-09-24 al ingetrokken.');
    } finally {
      window.localStorage.removeItem('ownpace.locale');
    }
  });

  it('once withdrawn, says copying stopped and when, instead of that it is copying, and offers nothing more', async () => {
    readMock.mockResolvedValue(payload({ grant: { state: 'withdrawn', withdrawnAt: WITHDRAWN_AT } }));
    renderPage();

    // What stopped, and when, without the blame (2026-11-26, workplan 0176 D2, §9.1).
    expect(await screen.findByText(/^Copying stopped on .+\.$/)).toBeInTheDocument();
    expect(screen.queryByText('Copying is in progress.')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Stop copying' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'myaccount.google.com/connections' })).toBeInTheDocument();
  });

  it('offers nothing where there is no grant to take back', async () => {
    renderPage();

    expect(await screen.findByText('Copying is in progress.')).toBeInTheDocument();
    expect(screen.queryByText('The access you gave')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Stop copying' })).not.toBeInTheDocument();
  });
});

/**
 * A PERSON'S PAGE (ADR-0035, amended 2026-09-29; 0153 T5 (b), slice 3): every
 * migration of theirs under the Google account it reads, and the access they
 * gave taken back per account, never named by its address.
 */
describe('a person’s progress page', () => {
  const ACCOUNT = 'a'.repeat(32);
  const WORK = 'b'.repeat(32);
  const personPayload = (over: Record<string, unknown> = {}) => ({
    kind: 'person' as const,
    organisation: 'Example family',
    expiresAt: IN_A_MONTH,
    migrations: [
      {
        from: 'google',
        to: 'nextcloud',
        state: 'active' as const,
        started: true,
        domains: [row({ domain: 'calendar', itemsSynced: 12 })],
        account: ACCOUNT,
      },
      { from: 'google', to: 'soverin', state: 'paused' as const, started: false, domains: [], account: ACCOUNT },
      { from: 'imap', to: 'soverin', state: 'active' as const, started: true, domains: [row()], account: null },
    ],
    accounts: [{ ref: ACCOUNT, grant: { state: 'granted' as const } }],
    ...over,
  });

  it('draws each migration under the account it reads, and the others after', async () => {
    readMock.mockResolvedValue(personPayload());
    renderPage();
    // In a person's own words (2026-11-26, workplan 0176 D1, T2, T6, §15).
    expect(await screen.findByRole('heading', { level: 1, name: 'How far is the copying?' })).toBeInTheDocument();
    // What was asked, and no more: these migrations copy a calendar and mail,
    // and no files (workplan 0189 T7, small finding f).
    expect(
      screen.getByText('Example family copies your email and calendar to a new provider. This page shows how far that is.'),
    ).toBeInTheDocument();

    const account = screen.getByRole('region', { name: 'Your Google account' });
    expect(within(account).getByRole('heading', { name: 'Google to Nextcloud' })).toBeInTheDocument();
    expect(within(account).getByText('12 copied')).toBeInTheDocument();
    expect(within(account).getByText('Copying is in progress.')).toBeInTheDocument();
    expect(within(account).getByRole('heading', { name: 'Google to Soverin' })).toBeInTheDocument();
    expect(within(account).getByText('Nothing has been copied yet.')).toBeInTheDocument();
    // Ownpace reads it, for whoever asked: no name the person never met.
    expect(
      within(account).getByText(
        'Ownpace reads this Google account for the copying above. You allowed that when Example family asked.',
      ),
    ).toBeInTheDocument();

    const others = screen.getByRole('region', { name: 'Your other accounts' });
    expect(within(others).getByText('4211 copied')).toBeInTheDocument();
    expect(within(others).queryByRole('button', { name: 'Stop copying' })).not.toBeInTheDocument();
  });

  it('says the owner’s three kinds while nothing has started, since the page does not know yet what was asked', async () => {
    readMock.mockResolvedValue(
      personPayload({
        migrations: [{ from: 'google', to: 'soverin', state: 'paused' as const, started: false, domains: [], account: ACCOUNT }],
      }),
    );
    renderPage();
    expect(
      await screen.findByText(
        'Example family copies your email, calendar and files to a new provider. This page shows how far that is.',
      ),
    ).toBeInTheDocument();
  });

  it('offers Report this link, for the person’s own progress link (0108 T8 (d))', async () => {
    readMock.mockResolvedValue(personPayload());
    reportAvailableMock.mockResolvedValue(true);
    renderPage();
    expect(await screen.findByRole('button', { name: 'Report this link' })).toBeInTheDocument();
    expect(reportAvailableMock).toHaveBeenCalledWith('view', 'abc.def');
  });

  it('numbers the accounts when there are two, and names neither by its address', async () => {
    const payload = personPayload({
      accounts: [
        { ref: ACCOUNT, grant: { state: 'granted' } },
        { ref: WORK, grant: { state: 'none' } },
      ],
    });
    payload.migrations[1] = { ...payload.migrations[1]!, account: WORK };
    readMock.mockResolvedValue(payload);
    renderPage();
    expect(await screen.findByRole('region', { name: 'Google account 1' })).toBeInTheDocument();
    const work = screen.getByRole('region', { name: 'Google account 2' });
    expect(within(work).getByRole('heading', { name: 'Google to Soverin' })).toBeInTheDocument();
    expect(within(work).queryByRole('button', { name: 'Stop copying' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Stop copying' })).toHaveLength(1);
  });

  it('takes one account’s access back by its ref, and says what Google answered', async () => {
    readMock.mockResolvedValue(personPayload());
    withdrawAccountMock.mockResolvedValue({ withdrawnAt: YESTERDAY, atGoogle: 'not_confirmed' });
    renderPage();
    const account = await screen.findByRole('region', { name: 'Your Google account' });
    // The question and the answer are screens of their own (2026-11-26, workplan 0176 T5, §9.1).
    fireEvent.click(within(account).getByRole('button', { name: 'Stop copying' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Yes, stop' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Copying has stopped' })).toBeInTheDocument();
    expect(screen.getByText(/so Ownpace cannot use it\. Google did not confirm\./)).toBeInTheDocument();
    expect(withdrawAccountMock).toHaveBeenCalledWith('abc.def', ACCOUNT);
    expect(withdrawMock).not.toHaveBeenCalled();
  });

  it('says on each of an account’s migrations that copying stopped, once its access is withdrawn', async () => {
    readMock.mockResolvedValue(
      personPayload({ accounts: [{ ref: ACCOUNT, grant: { state: 'withdrawn', withdrawnAt: YESTERDAY } }] }),
    );
    renderPage();
    const account = await screen.findByRole('region', { name: 'Your Google account' });
    // What stopped, and when, without the blame (2026-11-26, workplan 0176 D2, §9.1).
    expect(within(account).getAllByText(/^Copying stopped on .+\.$/)).toHaveLength(2);
    expect(within(account).queryByRole('button', { name: 'Stop copying' })).not.toBeInTheDocument();
  });

  it('shows a refused withdrawal in the page’s language, from the server’s two halves', async () => {
    readMock.mockResolvedValue(personPayload());
    const refused = new AxiosError('Request failed with status code 409');
    refused.response = {
      status: 409,
      statusText: '',
      headers: {},
      config: { headers: new AxiosHeaders() },
      data: { error: 'changed', message: 'It changed since this page was opened.', messageNl: 'Het is gewijzigd.' },
    };
    withdrawAccountMock.mockRejectedValue(refused);
    renderPage();
    const account = await screen.findByRole('region', { name: 'Your Google account' });
    fireEvent.click(within(account).getByRole('button', { name: 'Stop copying' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Yes, stop' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('It changed since this page was opened.');
  });

  /**
   * TWO MIGRATIONS ON ONE ROUTE (the UX sweep, 2026-10-17). A Google user
   * moving their mail and their calendar and contacts to Soverin has two
   * migrations, `gmail` and `google`, and both read *Google to Soverin*. Where
   * a route repeats within one section, each says what it migrates; a route
   * that is the only one of its kind there reads as before.
   */
  const twoToSoverin = () =>
    personPayload({
      migrations: [
        { from: 'gmail', to: 'soverin', state: 'active', started: true, domains: [row()], account: ACCOUNT },
        {
          from: 'google',
          to: 'soverin',
          state: 'active',
          started: true,
          domains: [row({ domain: 'calendar' }), row({ domain: 'contact' })],
          account: ACCOUNT,
        },
        { from: 'imap', to: 'soverin', state: 'active', started: true, domains: [row()], account: null },
      ],
    });

  it('says what each migrates where two in one section go the same way', async () => {
    readMock.mockResolvedValue(twoToSoverin());
    renderPage();
    const account = await screen.findByRole('region', { name: 'Your Google account' });
    expect(within(account).getByRole('heading', { name: 'Google to Soverin: email' })).toBeInTheDocument();
    expect(
      within(account).getByRole('heading', { name: 'Google to Soverin: calendar and contacts' }),
    ).toBeInTheDocument();
    expect(within(account).queryByRole('heading', { name: 'Google to Soverin' })).toBeNull();
    // Alone in its section, the route is still just the route.
    const others = screen.getByRole('region', { name: 'Your other accounts' });
    expect(within(others).getByRole('heading', { level: 3 })).toHaveTextContent(/ to Soverin$/);
  });

  it('says it in Dutch for a Dutch reader', async () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    try {
      readMock.mockResolvedValue(twoToSoverin());
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      render(
        <QueryClientProvider client={qc}>
          <LocaleProvider>
            <MemoryRouter initialEntries={['/view/abc.def']}>
              <Routes>
                <Route path="/view/:link" element={<View />} />
              </Routes>
            </MemoryRouter>
          </LocaleProvider>
        </QueryClientProvider>,
      );
      expect(await screen.findByRole('heading', { name: 'Google naar Soverin: e-mail' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Google naar Soverin: agenda en contacten' })).toBeInTheDocument();
      // No *migratie* in a person's title (2026-11-26, workplan 0176 D1, §10).
      expect(document.title).toBe('Hoe ver is het kopiëren? — Ownpace');
    } finally {
      window.localStorage.removeItem('ownpace.locale');
    }
  });

  it('names the page in the browser’s tab', async () => {
    readMock.mockResolvedValue(personPayload());
    renderPage();
    await screen.findByRole('heading', { level: 1, name: 'How far is the copying?' });
    expect(document.title).toBe('How far is the copying? — Ownpace');
  });

  it('gives the tab its name back on the way out', async () => {
    readMock.mockResolvedValue(personPayload());
    document.title = 'Ownpace';
    const page = renderPage();
    await screen.findByRole('heading', { level: 1, name: 'How far is the copying?' });
    expect(document.title).toBe('How far is the copying? — Ownpace');
    page.unmount();
    expect(document.title).toBe('Ownpace');
  });
});

/**
 * WHERE EACH DATA TYPE IS, OF HOW MANY, AND HOW LONG (workplan 0154 T8).
 *
 * The page says what the owner's pages say, in the same words: each data
 * type's stage, the owner's line under it (*4,211 of ~5,000 · last pass …*),
 * and how long. The stage and the time are the server's; the page says them.
 */
// A migration's own progress page is a person's page too since 2026-11-26, workplan 0176 (§6, D14 (a)):
// the same facts, in a person's words, where it said the owner's.
describe('stage, totals and time, as the owner’s pages say them (0154 T8)', () => {
  const kept = row({ stage: 'kept_in_step', itemsFound: 5000, lastSyncedAt: YESTERDAY });

  it('says each data type’s stage, and its count against what was found', async () => {
    readMock.mockResolvedValue(payload({ domains: [kept] }));
    renderPage();
    const mail = (await screen.findByText('Copied, and kept up to date')).closest('li')!;
    expect(within(mail).getByText(/^4,211 of ~5,000 · last copied /)).toBeInTheDocument();
    // The line says when, so the page does not say it twice.
    expect(within(mail).queryByText(/Up to date as of/)).not.toBeInTheDocument();
    // The stage stands where the bare count stood.
    expect(within(mail).queryByText('4211 copied')).not.toBeInTheDocument();
  });

  /** Workplan 0189 T18, small finding e. */
  it('says all of it is copied once a first full pass is in, and not of only the last 90 days', async () => {
    const all = { ...kept, itemsFound: 4211 };
    readMock.mockResolvedValue(payload({ domains: [all] }));
    const { unmount } = renderPage();
    expect(await screen.findByText(/^All 4,211 copied · last copied /)).toBeInTheDocument();
    unmount();

    readMock.mockResolvedValue(payload({ domains: [all], recentOnly: true }));
    renderPage();
    expect(await screen.findByText(/^4,211 of ~4,211 · last copied /)).toBeInTheDocument();
  });

  it('keeps its own *last worked* where the line does not say when, as while copying', async () => {
    readMock.mockResolvedValue(
      payload({ domains: [row({ stage: 'copying', itemsFound: 5000, lastActiveAt: YESTERDAY })] }),
    );
    renderPage();
    const mail = (await screen.findByText('Being copied')).closest('li')!;
    expect(within(mail).getByText('4,211 of ~5,000')).toBeInTheDocument();
    expect(within(mail).getByText(/Still copying; last worked on/)).toBeInTheDocument();
  });

  it('does not say *still copying* under *Paused*, nor *not started yet* under *Not started*', async () => {
    readMock.mockResolvedValue(
      payload({
        domains: [
          row({ stage: 'paused', itemsFound: 5000, lastActiveAt: YESTERDAY }),
          row({ domain: 'calendar', stage: 'not_started', itemsSynced: 0 }),
        ],
      }),
    );
    renderPage();
    await screen.findByText('On hold');
    expect(screen.getByText('Not started yet')).toBeInTheDocument();
    expect(screen.queryByText(/Still copying/)).not.toBeInTheDocument();
    expect(screen.queryByText('Not started yet.')).not.toBeInTheDocument();
  });

  it('says the check passed, and when, where the data type is ready to switch', async () => {
    readMock.mockResolvedValue(
      payload({
        domains: [row({ stage: 'ready_to_switch', itemsFound: 4211, lastSyncedAt: YESTERDAY })],
        checkPassedAt: YESTERDAY,
      }),
    );
    renderPage();
    const mail = (await screen.findByText('Copied, ready for the switch')).closest('li')!;
    expect(within(mail).getByText(/^The check passed /)).toBeInTheDocument();
  });

  it('says how long during the copy, from the passes, and who slowed it', async () => {
    readMock.mockResolvedValue(
      payload({
        domains: [kept],
        from: 'o365',
        time: {
          kind: 'whileCopying',
          estimate: { kind: 'range', unit: 'hours', low: 10, high: 11, passes: 3, slowed: true },
        },
      }),
    );
    renderPage();
    expect(await screen.findByText(/About 10 to 11 hours more\./)).toBeInTheDocument();
    expect(screen.getByText(/^Slowed by Microsoft/)).toBeInTheDocument();
  });

  it('before anything has run, says how long from the count', async () => {
    readMock.mockResolvedValue(
      payload({
        started: false,
        domains: [],
        time: { kind: 'beforeStart', estimate: { kind: 'gmailDays', low: 2, high: 3, filesToo: false } },
      }),
    );
    renderPage();
    expect(await screen.findByText('Nothing has been copied yet.')).toBeInTheDocument();
    expect(screen.getByText(/About 2 to 3 days, because Google lets a mailbox download 2.5 GB a day\./)).toBeInTheDocument();
  });

  it('says no time once the access is withdrawn: nothing reads the account, so nothing is coming', async () => {
    readMock.mockResolvedValue(
      payload({
        domains: [kept],
        grant: { state: 'withdrawn', withdrawnAt: YESTERDAY },
        time: { kind: 'whileCopying', estimate: { kind: 'afterThreePasses', passesSoFar: 1 } },
      }),
    );
    renderPage();
    await screen.findByText('Copied, and kept up to date');
    expect(screen.queryByText('How long:')).not.toBeInTheDocument();
  });

  it('says the same on a person’s page, per migration', async () => {
    readMock.mockResolvedValue({
      kind: 'person',
      organisation: 'Example family',
      expiresAt: IN_A_MONTH,
      migrations: [
        {
          from: 'gmail',
          to: 'soverin',
          state: 'active',
          started: true,
          domains: [kept],
          time: { kind: 'whileCopying', estimate: { kind: 'afterThreePasses', passesSoFar: 1 } },
          account: null,
        },
      ],
      accounts: [],
    });
    renderPage();
    // The same facts, in a person's words (2026-11-26, workplan 0176 D14 (a)): the member's screens keep theirs.
    expect(await screen.findByText('Copied, and kept up to date')).toBeInTheDocument();
    expect(screen.getByText(/^4,211 of ~5,000 · last copied /)).toBeInTheDocument();
    expect(screen.getByText(/How long is not known yet\. We will know after a few rounds of copying\./)).toBeInTheDocument();
  });

  it('says it in Dutch on a Dutch page, in the owner’s Dutch words', async () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    try {
      readMock.mockResolvedValue(
        payload({
          domains: [kept],
          time: {
            kind: 'whileCopying',
            estimate: { kind: 'range', unit: 'hours', low: 10, high: 11, passes: 3, slowed: false },
          },
        }),
      );
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      render(
        <QueryClientProvider client={qc}>
          <LocaleProvider>
            <MemoryRouter initialEntries={['/view/abc.def']}>
              <Routes>
                <Route path="/view/:link" element={<View />} />
              </Routes>
            </MemoryRouter>
          </LocaleProvider>
        </QueryClientProvider>,
      );
      const mail = (await screen.findByText('Gekopieerd, en wordt bijgehouden')).closest('li')!;
      expect(within(mail).getByText(/^4\.211 van ~5\.000 · laatst gekopieerd /)).toBeInTheDocument();
      expect(screen.getByText(/Ongeveer nog 10 tot 11 uur\./)).toBeInTheDocument();
    } finally {
      window.localStorage.removeItem('ownpace.locale');
    }
  });
});

/**
 * A DESTINATION'S PASSWORD REMOVED (the owner's decisions of 2026-11-26,
 * change 1): the hold it puts on the migrations into it is not the Google
 * access taken back, and the page must not say *you withdrew the access you
 * gave*, nor *nothing has been copied yet … nothing has gone wrong* under it.
 */
describe('a destination’s password removed is not the source’s access withdrawn', () => {
  const ACCOUNT = 'c'.repeat(32);
  const AT = '2026-11-20T09:00:00.000Z';
  const removed = { state: 'withdrawn' as const, withdrawnAt: AT, what: 'destination' as const, destination: 'soverin' };
  const DESTINATION_SENTENCE =
    /^The password for Soverin was removed on .+, so copying into it waits\. Your Google account was not touched, and nothing was deleted\. Example family can send you a new link\.$/;

  it('the migration’s own page names the destination, and shows no not-started fold', async () => {
    readMock.mockResolvedValue(payload({ from: 'google', started: false, domains: [], grant: removed }));
    renderPage();
    expect(await screen.findByText(DESTINATION_SENTENCE)).toBeInTheDocument();
    expect(screen.queryByText(/you withdrew the access you gave/)).not.toBeInTheDocument();
    expect(screen.queryByText('Nothing has been copied yet.')).not.toBeInTheDocument();
    expect(screen.queryByText(/Nothing is missing and nothing has gone wrong/)).not.toBeInTheDocument();
    // The Google access was not withdrawn, so the page does not say it was, nor where to check it.
    expect(screen.queryByText(/Nothing more is read from your account/)).not.toBeInTheDocument();
  });

  it('a person’s page says it on the migration that stopped, and only there', async () => {
    readMock.mockResolvedValue({
      kind: 'person',
      organisation: 'Example family',
      expiresAt: IN_A_MONTH,
      migrations: [
        {
          from: 'google',
          to: 'soverin',
          state: 'active',
          started: false,
          domains: [],
          account: ACCOUNT,
          stopped: { at: AT, what: 'destination', destination: 'soverin' },
        },
      ],
      // The Google access is still given (the owner's answer of 2026-11-26).
      accounts: [{ ref: ACCOUNT, grant: { state: 'granted' } }],
    });
    renderPage();
    const account = await screen.findByRole('region', { name: 'Your Google account' });
    expect(within(account).getByText(DESTINATION_SENTENCE)).toBeInTheDocument();
    expect(within(account).queryByText(/you withdrew the access you gave/)).not.toBeInTheDocument();
    expect(within(account).queryByText('Nothing has been copied yet.')).not.toBeInTheDocument();
    expect(within(account).queryByText(/Nothing more is read from your account/)).not.toBeInTheDocument();
    // And the person can still take the Google access back from here.
    expect(within(account).getByRole('button', { name: 'Stop copying' })).toBeInTheDocument();
  });

  it('the source’s access withdrawn keeps its own sentence, and no not-started fold either', async () => {
    readMock.mockResolvedValue(
      payload({ started: false, domains: [], grant: { state: 'withdrawn', withdrawnAt: AT, what: 'source' } }),
    );
    renderPage();
    expect(await screen.findByText(/^Copying stopped on .+\.$/)).toBeInTheDocument();
    expect(screen.queryByText('Nothing has been copied yet.')).not.toBeInTheDocument();
  });

  it('says it in Dutch, in the owner’s words', async () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    try {
      readMock.mockResolvedValue(payload({ from: 'google', started: false, domains: [], grant: removed }));
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      render(
        <QueryClientProvider client={qc}>
          <LocaleProvider>
            <MemoryRouter initialEntries={['/view/abc.def']}>
              <Routes>
                <Route path="/view/:link" element={<View />} />
              </Routes>
            </MemoryRouter>
          </LocaleProvider>
        </QueryClientProvider>,
      );
      expect(
        await screen.findByText(
          /^Het wachtwoord voor Soverin is op .+ verwijderd, dus het kopiëren wacht\. Aan uw Google-account is niets veranderd, en er is niets gewist\. Example family kan u een nieuwe link sturen\.$/,
        ),
      ).toBeInTheDocument();
    } finally {
      window.localStorage.removeItem('ownpace.locale');
    }
  });
});
