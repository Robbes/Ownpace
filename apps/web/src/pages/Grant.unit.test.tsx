// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * The migrator's page (workplan 0108 T4).
 *
 * What is asserted is what a person consenting is entitled to see BEFORE they
 * press anything: who is asking, what will be read, that it is read-only, the
 * scope in Google's own words, when the link stops working, and where the
 * privacy policy is. Those are not decoration — they are the in-product
 * disclosure ADR-0041 and Google's own verification require, and a page that
 * quietly dropped one would still look finished.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import { AxiosError, AxiosHeaders } from 'axios';
import { LINK_REFUSAL } from '@openmig/shared';
import { LocaleProvider } from '../i18n/index.tsx';
import { STRINGS } from '../i18n/strings.ts';

const { readMock, authorizeMock, serverMessageMock, assignMock, reportAvailableMock } = vi.hoisted(() => ({
  readMock: vi.fn(),
  authorizeMock: vi.fn(),
  serverMessageMock: vi.fn(() => 'a server sentence'),
  assignMock: vi.fn(),
  reportAvailableMock: vi.fn(async () => false),
}));

vi.mock('../services/grant-service.ts', () => ({
  grantApi: { read: readMock, authorize: authorizeMock },
}));
// Whether *Report this link* can reach anybody; no helpdesk unless a case says so.
vi.mock('../services/link-report-service.ts', () => ({
  linkReportApi: { available: reportAvailableMock, send: vi.fn() },
}));
vi.mock('../services/api.ts', () => ({ default: {}, serverMessage: serverMessageMock }));

import Grant from './Grant.tsx';

const SCOPE = 'https://mail.google.com/';
const SUBJECT = {
  organisation: 'Acme Legal',
  checkedCompany: 'ACME LEGAL B.V.',
  askedBy: 'owner@example.org',
  organisationPhone: '+31 20 123 4567',
  domains: ['email'],
  scope: SCOPE,
  // Gmail's scope also sends and deletes, so Google does not hold it to
  // reading (workplan 0144 T3 (c)), and the server says so.
  readOnlyAtProvider: false,
  from: 'someone@example.invalid',
  to: { provider: 'nextcloud', host: 'cloud.example.org', account: 'dest@example.org' },
  expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
};

function renderPage() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <LocaleProvider>
        <MemoryRouter initialEntries={['/grant/abc.def']}>
          <Routes>
            <Route path="/grant/:link" element={<Grant />} />
          </Routes>
        </MemoryRouter>
      </LocaleProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.setItem('ownpace.locale', 'en');
  serverMessageMock.mockReturnValue('a server sentence');
  readMock.mockResolvedValue(SUBJECT);
  vi.stubGlobal('location', { assign: assignMock });
});

/**
 * A refusal as the link client delivers one: the server's sentence in the
 * body, which is what the page reads (`link-refusal.ts`), not the error's own
 * message.
 */
function refused(status: number, data: unknown): AxiosError {
  const err = new AxiosError(`Request failed with status code ${status}`);
  err.response = { status, statusText: '', headers: {}, config: { headers: new AxiosHeaders() }, data };
  return err;
}

describe('what a person sees before consenting', () => {
  it('names who is asking — consenting to an anonymous request is not consenting', async () => {
    renderPage();
    expect(await screen.findByText(/Acme Legal is migrating your email, calendar and files/)).toBeInTheDocument();
  });

  it('says what will be read, and that nothing is deleted or changed', async () => {
    renderPage();
    expect(await screen.findByText(/your email: messages, folders and labels/)).toBeInTheDocument();
    // Not "Read-only" above Gmail's scope, which Google describes as sending
    // and deleting too (0144 T3 (c)): what Ownpace does, and what Google says.
    expect(screen.getByText(/Ownpace only reads/)).toBeInTheDocument();
    expect(screen.getByText(/never deletes or changes anything in your account/)).toBeInTheDocument();
    expect(screen.queryByText(/Read-only/)).not.toBeInTheDocument();
    expect(screen.getByText(/sees your password/)).toBeInTheDocument();
    expect(screen.getByText(/sign in to Google yourself/)).toBeInTheDocument();
  });

  it('shows the scope AS a scope, not only as a paraphrase (ADR-0041)', async () => {
    renderPage();
    // The exact string their own Google account will record, so they can check
    // it there afterwards: still on the page, inside *Technical details*
    // (the owner, 2026-10-14).
    expect(await screen.findByText(SCOPE)).toBeInTheDocument();
    expect(screen.getByText(SCOPE).closest('details')).not.toBeNull();
  });

  it('states when the link stops working, before the button', async () => {
    renderPage();
    expect(await screen.findByText(/This link works until/)).toBeInTheDocument();
  });

  it('puts the privacy policy and terms beside the button, before any redirect', async () => {
    renderPage();
    const privacy = await screen.findByRole('link', { name: 'Privacy policy' });
    // The files the site build writes (site/copy.mjs `files`). Its nginx has no
    // `.html` fallback, so the extension-less `/privacy` these said was a 404.
    expect(privacy).toHaveAttribute('href', 'https://www.ownpace.eu/privacy.html');
    expect(screen.getByRole('link', { name: 'Terms of service' })).toHaveAttribute(
      'href',
      'https://www.ownpace.eu/terms.html',
    );
    // Named as everywhere else in the app (`acceptance.doc.*`), and apart.
    expect(privacy.parentElement).toHaveTextContent(/Privacy policy · Terms of service$/);
  });

  it('links a Dutch reader to the Dutch policy and terms, not the English ones', async () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    renderPage();
    const privacy = await screen.findByRole('link', { name: 'Privacyverklaring' });
    expect(privacy).toHaveAttribute('href', 'https://www.ownpace.eu/nl/privacy.html');
    expect(screen.getByRole('link', { name: 'Servicevoorwaarden' })).toHaveAttribute(
      'href',
      'https://www.ownpace.eu/nl/voorwaarden.html',
    );
  });

  it('names the page in the browser’s tab, in the reader’s language', async () => {
    renderPage();
    await screen.findByRole('heading', { level: 1, name: 'Connect your account' });
    expect(document.title).toBe('Connect your account — Ownpace');
    await userEvent.click(within(screen.getByRole('group', { name: 'Language' })).getByRole('button', { name: 'NL' }));
    expect(document.title).toBe('Verbind uw account — Ownpace');
  });

  it('gives the tab its name back on the way out', async () => {
    document.title = 'Ownpace';
    const page = renderPage();
    await screen.findByRole('heading', { level: 1, name: 'Connect your account' });
    expect(document.title).toBe('Connect your account — Ownpace');
    page.unmount();
    expect(document.title).toBe('Ownpace');
  });

  it('says from which account and to which destination, before the button (0108 T8a)', async () => {
    renderPage();
    const from = await screen.findByText('someone@example.invalid');
    expect(screen.getByText('dest@example.org')).toBeInTheDocument();
    // The destination's kind by the name its card carries, and where it is.
    expect(screen.getByText('Nextcloud at cloud.example.org')).toBeInTheDocument();
    // With the question that makes the two facts worth reading.
    const check = screen.getByText(
      'Only continue if you know who asked and the new account is yours or your organisation’s.',
    );
    // Both before the button: a check read after the redirect is no check.
    const button = screen.getByRole('button', { name: /Continue with Google/ });
    for (const before of [from, check]) {
      expect(before.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it('says who asked, by address, before the button (0108 T8a)', async () => {
    renderPage();
    expect(await screen.findByText('Asked by')).toBeInTheDocument();
    const asker = screen.getByText('owner@example.org');
    const button = screen.getByRole('button', { name: /Continue with Google/ });
    expect(asker.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('names the company as the EU VAT register does, and says where that name comes from', async () => {
    renderPage();
    expect(await screen.findByText('Company')).toBeInTheDocument();
    const company = screen.getByText('ACME LEGAL B.V.');
    expect(screen.getByText('Checked in the EU VAT register (VIES).')).toBeInTheDocument();
    const button = screen.getByRole('button', { name: /Continue with Google/ });
    expect(company.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows no company line when no checked name exists, rather than an unchecked one', async () => {
    readMock.mockResolvedValue({ ...SUBJECT, checkedCompany: null });
    renderPage();
    expect(await screen.findByText('owner@example.org')).toBeInTheDocument();
    expect(screen.queryByText('Company')).not.toBeInTheDocument();
    expect(screen.queryByText(/EU VAT register/)).not.toBeInTheDocument();
  });

  it("gives the organisation's number to call, as a link a phone can dial", async () => {
    renderPage();
    expect(await screen.findByText('Phone')).toBeInTheDocument();
    const number = screen.getByRole('link', { name: '+31 20 123 4567' });
    expect(number).toHaveAttribute('href', 'tel:+31201234567');
  });

  it('leaves the number out when the organisation gave none — it is optional', async () => {
    readMock.mockResolvedValue({ ...SUBJECT, organisationPhone: null });
    renderPage();
    expect(await screen.findByText('owner@example.org')).toBeInTheDocument();
    expect(screen.queryByText('Phone')).not.toBeInTheDocument();
  });

  it('leaves out who asked when the server cannot say, rather than a blank', async () => {
    readMock.mockResolvedValue({ ...SUBJECT, askedBy: null });
    renderPage();
    expect(await screen.findByText('someone@example.invalid')).toBeInTheDocument();
    expect(screen.queryByText('Asked by')).not.toBeInTheDocument();
  });

  it('says which account to sign in with, and that any other is refused, before the button (0108 T8 (b))', async () => {
    // The account is a condition, not a label: the server stores nothing for
    // any other, so the person is told before they go to Google, with why
    // Google will also ask to share their address.
    renderPage();
    const line = await screen.findByText(
      'Sign in as someone@example.invalid. Google tells Ownpace which address signed in. Only that account will work.',
    );
    const button = screen.getByRole('button', { name: /Continue with Google/ });
    expect(line.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('names a destination with no host by its kind alone', async () => {
    readMock.mockResolvedValue({ ...SUBJECT, to: { provider: 'jmap', host: null, account: null } });
    renderPage();
    expect(await screen.findByText('JMAP')).toBeInTheDocument();
    expect(screen.queryByText(/^JMAP at/)).not.toBeInTheDocument();
  });

  it('names a kind no card carries as it is stored, rather than nothing', async () => {
    readMock.mockResolvedValue({
      ...SUBJECT,
      to: { provider: 'selfhosted_mail', host: 'mail.example.org', account: null },
    });
    renderPage();
    expect(await screen.findByText('selfhosted_mail at mail.example.org')).toBeInTheDocument();
  });

  it('tells them how to take the access back afterwards', async () => {
    renderPage();
    expect(await screen.findByText(/withdraw this access at any time/)).toBeInTheDocument();
  });
});

describe('pressing the button', () => {
  it('follows the URL the server built, rather than one the page composed', async () => {
    authorizeMock.mockResolvedValue({ url: 'https://accounts.google.com/o/oauth2/v2/auth?x=1' });
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: /Continue with Google/ }));
    // With the page's language, so the ending after Google is in it (0145 T6).
    await waitFor(() => expect(authorizeMock).toHaveBeenCalledWith('abc.def', 'en', 'google'));
    expect(assignMock).toHaveBeenCalledWith('https://accounts.google.com/o/oauth2/v2/auth?x=1');
  });

  it("shows a refusal in the server's words rather than a dead button", async () => {
    authorizeMock.mockRejectedValue(
      refused(409, {
        error: 'not_ready',
        message:
          'This migration is not ready to be connected, because it has nothing to copy at the moment. You cannot fix this yourself. Please tell the person who sent you the link.',
      }),
    );
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: /Continue with Google/ }));
    expect(await screen.findByText(/^This migration is not ready to be connected/)).toBeInTheDocument();
    expect(assignMock).not.toHaveBeenCalled();
    // And the button comes back, rather than staying stuck on "Opening…".
    expect(screen.getByRole('button', { name: /Continue with Google/ })).toBeInTheDocument();
  });
});

describe('when the link is refused', () => {
  /**
   * THE SECOND DAY (workplan 0189 T5, F25). A relative taps the only link they
   * have, to see how it is going. Under *Connect your account* it said that the
   * link cannot be used and to ask for a new one, which reads as *it went
   * wrong* to somebody who gave permission yesterday.
   */
  it('says in its heading that the link no longer works, and that nothing is wrong if permission was given', async () => {
    readMock.mockRejectedValue(
      refused(401, { error: 'link_unusable', message: 'This link no longer works. Ask them for a new link.' }),
    );
    renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: 'This link no longer works' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Connect your account' })).toBeNull();
    // The server's sentence stays, and one more follows it.
    expect(screen.getByText(/Ask them for a new link/)).toBeInTheDocument();
    expect(
      screen.getByText(
        'If you already gave permission through this link, nothing is wrong. Your own page is at the address you got afterwards.',
      ),
    ).toBeInTheDocument();
  });

  /**
   * THE HEADING'S WORDS, ONCE (workplan 0189 T10). The server's sentence for
   * such a link opens with the words this page's heading has, since §11 made
   * it say *no longer works* too. Under the heading the eye would read them
   * twice. A screen reader hears an alert on its own, so it still gets them.
   */
  it.each(['en', 'nl'] as const)('%s: shows the words of its heading once, and still says them in the alert', async (locale) => {
    const heading = STRINGS[locale]['grant.unusable.title'];
    const sentence = LINK_REFUSAL[locale];
    // What the page relies on: the sentence opens with the heading, as written.
    expect(sentence.startsWith(`${heading}. `)).toBe(true);
    window.localStorage.setItem('ownpace.locale', locale);
    readMock.mockRejectedValue(
      refused(401, { error: 'link_unusable', message: LINK_REFUSAL.en, messageNl: LINK_REFUSAL.nl }),
    );
    renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeInTheDocument();
    const alert = screen.getByRole('alert');
    // Heard whole.
    expect(alert).toHaveTextContent(sentence);
    // Seen once: the opening is there for a screen reader only.
    const heard = alert.querySelector('.sr-only');
    expect(heard).toHaveTextContent(`${heading}.`);
    const seen = Array.from(alert.childNodes)
      .filter((n) => n !== heard)
      .map((n) => n.textContent)
      .join('');
    expect(seen).toBe(sentence.slice(`${heading}. `.length));
  });

  it('shows a sentence that opens otherwise as the server sent it', async () => {
    readMock.mockRejectedValue(
      refused(401, { error: 'link_unusable', message: 'This link was turned off. Ask them for a new link.' }),
    );
    renderPage();
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('This link was turned off. Ask them for a new link.');
    expect(alert.querySelector('.sr-only')).toBeNull();
  });

  it('keeps its own heading for any other refusal, and adds nothing to it', async () => {
    readMock.mockRejectedValue(refused(429, { error: 'too_many_requests', message: 'Too many tries. Wait a minute.' }));
    renderPage();
    expect(await screen.findByText(/Too many tries/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Connect your account' })).toBeInTheDocument();
    expect(screen.queryByText(/If you already gave permission through this link/)).toBeNull();
  });

  it("shows the server's sentence and offers no button to press", async () => {
    readMock.mockRejectedValue(
      refused(401, { error: 'link_unusable', message: 'This link no longer works. Ask them for a new link.' }),
    );
    renderPage();
    expect(await screen.findByText(/Ask them for a new link/)).toBeInTheDocument();
    // Only the language switch (0145 T6): nothing that starts a consent.
    expect(screen.queryByRole('button', { name: /Continue with Google/ })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['EN', 'NL']);
  });
});

/**
 * A PERSON'S link (ADR-0035, amended 2026-09-29; workplan 0153 T5 (b)): one
 * card per Google account, each asked once, with its own button, and a card
 * that is connected already has none.
 */
/**
 * THE PERMISSION IN WORDS, THE SCOPE IN A FOLD (the owner, 2026-10-14).
 *
 * The page said *Google will record this permission as:* above three
 * addresses in monospace. A tester reads the permission per scope now, as
 * what it allows, in their language, and the exact string waits in a closed
 * *Technical details* fold: on the page (ADR-0041), never in the open.
 */
describe('the permission, in words', () => {
  const ASKED = 'https://mail.google.com/ openid https://www.googleapis.com/auth/userinfo.email';

  afterEach(() => {
    window.localStorage.setItem('ownpace.locale', 'en');
  });

  for (const c of [
    {
      locale: 'en',
      intro: 'The permission Google will ask you for:',
      mail: 'Gmail: read, send and permanently delete all your email.',
      account: 'Your Google account: which account you sign in with, and its email address.',
      fold: 'Technical details',
    },
    {
      locale: 'nl',
      intro: 'De toestemming die Google u vraagt:',
      mail: 'Gmail: al uw e-mail lezen, verzenden en definitief verwijderen.',
      account: 'Uw Google-account: met welk account u zich aanmeldt, en het e-mailadres ervan.',
      fold: 'Technische details',
    },
  ]) {
    it(`${c.locale}: lists each scope in words, and the raw scope only inside the closed fold`, async () => {
      window.localStorage.setItem('ownpace.locale', c.locale);
      readMock.mockResolvedValue({ ...SUBJECT, scope: ASKED });
      renderPage();

      const intro = await screen.findByText(c.intro);
      const list = intro.parentElement!.querySelector('ul')!;
      // One line per permission: openid and the address are one fact, said once.
      expect([...list.querySelectorAll('li')].map((li) => li.textContent)).toEqual([c.mail, c.account]);
      expect(screen.getByText(c.mail)).toBeVisible();

      const raw = screen.getByText(ASKED);
      const fold = raw.closest('details')!;
      expect(fold).not.toBeNull();
      expect(fold.open).toBe(false);
      expect(raw).not.toBeVisible();
      expect(within(fold).getByText(c.fold).tagName).toBe('SUMMARY');
      // Nowhere outside the fold does an address of a scope appear.
      const outside = document.body.cloneNode(true) as HTMLElement;
      outside.querySelectorAll('details').forEach((d) => d.remove());
      expect(outside.textContent).not.toMatch(/googleapis|mail\.google\.com|openid/);
    });
  }

  it('says a scope it has no words for, rather than dropping it', async () => {
    readMock.mockResolvedValue({ ...SUBJECT, scope: 'https://www.googleapis.com/auth/photoslibrary.readonly' });
    renderPage();
    expect(await screen.findByText('Another permission, named under Technical details.')).toBeVisible();
    expect(screen.getByText('https://www.googleapis.com/auth/photoslibrary.readonly').closest('details')).not.toBeNull();
  });
});

describe("a person's link", () => {
  const PERSON = {
    kind: 'person',
    organisation: 'Acme Legal',
    checkedCompany: null,
    askedBy: 'owner@example.org',
    organisationPhone: null,
    accounts: [
      {
        account: 'anna@gmail.com',
        granted: true,
        domains: ['calendar', 'contact'],
        scope: 'https://www.googleapis.com/auth/calendar https://www.googleapis.com/auth/carddav',
        readOnlyAtProvider: false,
        notReady: null,
        migrations: [
          { domains: ['calendar'], to: { provider: 'nextcloud', host: 'cloud.example.org', account: 'anna' }, granted: true },
          { domains: ['contact'], to: { provider: 'soverin', host: null, account: 'anna@soverin.net' }, granted: true },
        ],
      },
      {
        account: 'anna@work.example',
        granted: false,
        domains: ['email'],
        scope: 'https://mail.google.com/ openid',
        readOnlyAtProvider: false,
        notReady: null,
        migrations: [
          { domains: ['email'], to: { provider: 'soverin', host: null, account: 'anna@soverin.net' }, granted: false },
        ],
      },
      {
        account: 'anna@old.example',
        granted: false,
        domains: [],
        scope: null,
        readOnlyAtProvider: false,
        notReady: { reason: 'Two applications, one sign-in.', reasonNl: 'Twee applicaties, één aanmelding.' },
        migrations: [
          { domains: ['file'], to: { provider: 'nextcloud', host: 'cloud.example.org', account: 'anna' }, granted: false },
        ],
      },
    ],
    expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
  };

  beforeEach(() => {
    readMock.mockResolvedValue(PERSON);
    // The first screen's answer is kept for the tab (0176 §5.1); each case starts unanswered.
    window.sessionStorage.clear();
  });

  /**
   * Since 2026-11-26 a person's link asks one thing at a time (workplan 0176
   * T1): with one account connected it opens on the accounts, where each
   * waiting account has *Connect {account}*; then *Have this ready*, *Next*,
   * and *Sign in with Google* on the account's last step. The cards said it
   * all on one page, each with *Continue with Google as {account}*.
   */
  async function toGoogleButton(account: string): Promise<HTMLElement> {
    await userEvent.click(await screen.findByRole('button', { name: `Connect ${account}` }));
    await userEvent.click(await screen.findByRole('button', { name: 'Next' }));
    return screen.findByRole('button', { name: 'Sign in with Google' });
  }

  it('offers Report this link, for the person’s own link (0108 T8 (d))', async () => {
    reportAvailableMock.mockResolvedValue(true);
    renderPage();
    expect(await screen.findByRole('button', { name: 'Report this link' })).toBeInTheDocument();
    expect(reportAvailableMock).toHaveBeenCalledWith('grant', 'abc.def');
  });

  it('draws a card per account, saying where each of its migrations goes and what it copies', async () => {
    renderPage();
    // One group, the accounts the data is copied from (0174 §4.5), each account a card under it.
    expect(await screen.findByRole('heading', { level: 2, name: 'The accounts your data is copied from' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2, name: 'The accounts your data is copied to' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'anna@gmail.com' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'anna@work.example' })).toBeInTheDocument();
    expect(screen.getByText('To anna, Nextcloud at cloud.example.org: your calendars and their events.')).toBeInTheDocument();
    expect(screen.getByText('To anna@soverin.net, Soverin: your contacts.')).toBeInTheDocument();
    // Who asks and for what is the first screen's (2026-11-26, workplan 0176 T1, §5.1): a link
    // with an account connected opens on the accounts, which do not say it again.
  });

  it('offers no button for a connected account, and says why an account cannot be asked', async () => {
    renderPage();
    await screen.findByRole('heading', { level: 3, name: 'anna@gmail.com' });
    expect(screen.getByText('Connected. Nothing more is needed for this account.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /as anna@gmail\.com/ })).not.toBeInTheDocument();
    expect(screen.getByText('Two applications, one sign-in.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /as anna@old\.example/ })).not.toBeInTheDocument();
    // *Connect {account}* on the accounts screen (2026-11-26, workplan 0176 T1, §5.3).
    expect(screen.getAllByRole('button', { name: /^Connect / }).map((b) => b.textContent)).toEqual(['Connect anna@work.example']);
  });

  it('offers a connected account again when the link asks for it, and says why (managed migration 0036)', async () => {
    const [connected, ...rest] = PERSON.accounts;
    readMock.mockResolvedValue({ ...PERSON, accounts: [{ ...connected, again: true }, ...rest] });
    authorizeMock.mockResolvedValue({ url: 'https://accounts.google.com/o/oauth2/v2/auth?z=3' });
    renderPage();
    // Said on the first screen, which an account asked again opens on, naming who asks
    // (2026-11-26, workplan 0176 T1, §5.1); the button is the account's own, on its last step.
    expect(
      await screen.findByText('This account was connected before. owner@example.org asks you to connect it again.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Connected. Nothing more is needed for this account.')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Yes, that is right' }));
    await userEvent.click(await toGoogleButton('anna@gmail.com'));
    await waitFor(() => expect(authorizeMock).toHaveBeenCalledWith('abc.def', 'en', 'google', 'anna@gmail.com'));
  });

  it('asks for the account whose button was pressed, and follows the URL the server built', async () => {
    authorizeMock.mockResolvedValue({ url: 'https://accounts.google.com/o/oauth2/v2/auth?y=2' });
    renderPage();
    await userEvent.click(await toGoogleButton('anna@work.example'));
    await waitFor(() => expect(authorizeMock).toHaveBeenCalledWith('abc.def', 'en', 'google', 'anna@work.example'));
    expect(assignMock).toHaveBeenCalledWith('https://accounts.google.com/o/oauth2/v2/auth?y=2');
  });

  it('is in Dutch for a Dutch reader, the refusal too', async () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    renderPage();
    // *{account} verbinden* on the accounts screen (2026-11-26, workplan 0176 T1, §5.3).
    expect(await screen.findByRole('button', { name: 'anna@work.example verbinden' })).toBeInTheDocument();
    expect(screen.getByText('Twee applicaties, één aanmelding.')).toBeInTheDocument();
    expect(screen.getByText('Verbonden. Voor dit account hoeft u niets meer te doen.')).toBeInTheDocument();
  });

  // The owner's decisions of 2026-11-26, change 3.
  describe('who can open the copy', () => {
    const withTheirs = () => {
      const subject = structuredClone(PERSON);
      const work = subject.accounts[1]!;
      (work as { migrations: unknown[] }).migrations = [{ ...work.migrations[0]!, theOrganisationOpensIt: true }];
      return subject;
    };

    it('says plainly, not in a fold, that whoever set it up can open the copy at a destination the organisation connected', async () => {
      readMock.mockResolvedValue(withTheirs());
      renderPage();
      const line = await screen.findByText('owner@example.org can open the copy at Soverin too.');
      expect(line).toBeVisible();
      expect(line.closest('details')).toBeNull();
      // Only under that migration.
      expect(screen.getAllByText(/can open the copy at/)).toHaveLength(1);
    });

    it('says nothing where the person connects the destination themselves, or the server does not say', async () => {
      renderPage();
      await screen.findByRole('heading', { level: 3, name: 'anna@work.example' });
      expect(screen.queryByText(/can open the copy at/)).not.toBeInTheDocument();
    });

    it('names the organisation where the page knows no one who asked', async () => {
      readMock.mockResolvedValue({ ...withTheirs(), askedBy: null });
      renderPage();
      expect(await screen.findByText('Acme Legal can open the copy at Soverin too.')).toBeInTheDocument();
    });

    it('in Dutch', async () => {
      window.localStorage.setItem('ownpace.locale', 'nl');
      readMock.mockResolvedValue(withTheirs());
      renderPage();
      expect(await screen.findByText('owner@example.org kan de kopie bij Soverin ook openen.')).toBeInTheDocument();
    });
  });

  // The owner's decisions of 2026-11-26, change 4.
  describe('do it together, during the alpha', () => {
    const TOGETHER =
      'Google shows a warning screen next, because this service is new. You can do this step together with owner@example.org: on the phone, or at the table.';
    afterEach(() => vi.unstubAllEnvs());

    // On a person's link the line stands on a Google account's *Have this ready*, the step
    // before Google's screens are told (2026-11-26, workplan 0176 T1, §5.4), where it stood
    // above each Google button: *Do this together with {who} if you can*.
    it('says it on the Google account’s Have this ready, naming who set it up', async () => {
      vi.stubEnv('VITE_OWNPACE_STAGE', 'alpha');
      renderPage();
      await userEvent.click(await screen.findByRole('button', { name: 'Connect anna@work.example' }));
      await screen.findByRole('heading', { level: 1, name: 'Have this ready' });
      const lines = screen.getAllByText('Do this together with owner@example.org if you can: on the phone, or at the table.');
      expect(lines).toHaveLength(1);
      expect(lines[0]!.textContent).not.toMatch(/\bhelp\b/i);
    });

    it('says nothing once the alpha is over', async () => {
      vi.stubEnv('VITE_OWNPACE_STAGE', 'beta');
      renderPage();
      await userEvent.click(await screen.findByRole('button', { name: 'Connect anna@work.example' }));
      await screen.findByRole('heading', { level: 1, name: 'Have this ready' });
      expect(screen.queryByText(/together with .* if you can/)).not.toBeInTheDocument();
    });

    it('in Dutch, with no request for help in it', async () => {
      vi.stubEnv('VITE_OWNPACE_STAGE', 'alpha');
      window.localStorage.setItem('ownpace.locale', 'nl');
      renderPage();
      await userEvent.click(await screen.findByRole('button', { name: 'anna@work.example verbinden' }));
      const line = await screen.findByText('Doe dit het liefst samen met owner@example.org: aan de telefoon, of aan tafel.');
      expect(line.textContent).not.toMatch(/hulp|hoi/i);
    });

    it('on a migration’s own link too, before its button', async () => {
      vi.stubEnv('VITE_OWNPACE_STAGE', 'alpha');
      readMock.mockResolvedValue(SUBJECT);
      renderPage();
      const line = await screen.findByText(TOGETHER);
      expect(line.nextElementSibling).toBe(screen.getByRole('button', { name: 'Continue with Google' }));
    });
  });
});

/**
 * A MICROSOFT ACCOUNT'S LINK (workplan 0171 §3.4): the same page, its button,
 * sentences and scope in Microsoft's words, and the browser sent to
 * Microsoft's own sign-in and nowhere else.
 */
describe('a Microsoft account’s link (0171 §3.4)', () => {
  const MICROSOFT = {
    ...SUBJECT,
    provider: 'microsoft',
    domains: ['email', 'file'],
    scope: 'offline_access openid email profile User.Read Mail.Read Files.Read',
    readOnlyAtProvider: true,
  };

  it('says Microsoft where the page says Google, and names the account on the button', async () => {
    readMock.mockResolvedValue(MICROSOFT);
    renderPage();
    expect(await screen.findByRole('button', { name: 'Continue with Microsoft as someone@example.invalid' })).toBeInTheDocument();
    expect(
      screen.getByText(
        'Sign in as someone@example.invalid. Microsoft tells Ownpace which account signed in. Only that account will work.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('The permission Microsoft will ask you for:')).toBeInTheDocument();
    expect(screen.getByText('Outlook: read your email.')).toBeInTheDocument();
    expect(screen.getByText('OneDrive: read your files.')).toBeInTheDocument();
    expect(screen.getByText(/your files in OneDrive/)).toBeInTheDocument();
    expect(screen.queryByText(/Google/)).not.toBeInTheDocument();
  });

  it('follows Microsoft’s own sign-in, asked at the Microsoft door', async () => {
    readMock.mockResolvedValue(MICROSOFT);
    authorizeMock.mockResolvedValue({ url: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize?z=3' });
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: /Continue with Microsoft/ }));
    await waitFor(() => expect(authorizeMock).toHaveBeenCalledWith('abc.def', 'en', 'microsoft'));
    expect(assignMock).toHaveBeenCalledWith('https://login.microsoftonline.com/common/oauth2/v2.0/authorize?z=3');
  });

  it('refuses to follow an address that is not Microsoft’s, and says so', async () => {
    readMock.mockResolvedValue(MICROSOFT);
    authorizeMock.mockResolvedValue({ url: 'https://accounts.google.com/o/oauth2/v2/auth?x=1' });
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: /Continue with Microsoft/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Microsoft/);
    expect(assignMock).not.toHaveBeenCalled();
  });

  it('says it in Dutch too', async () => {
    readMock.mockResolvedValue(MICROSOFT);
    window.localStorage.setItem('ownpace.locale', 'nl');
    renderPage();
    expect(await screen.findByRole('button', { name: 'Doorgaan met Microsoft als someone@example.invalid' })).toBeInTheDocument();
    expect(screen.getByText('De toestemming die Microsoft u vraagt:')).toBeInTheDocument();
  });
});

/**
 * A DROPBOX LINK (workplan 0174 §6): the same page, its button, sentences and
 * scope in Dropbox's words, and the browser sent to Dropbox's own sign-in and
 * nowhere else.
 */
describe('a Dropbox link (0174 §6)', () => {
  const DROPBOX = {
    ...SUBJECT,
    provider: 'dropbox',
    domains: ['file'],
    scope: 'account_info.read files.metadata.read files.content.read',
    readOnlyAtProvider: true,
  };

  it('says Dropbox where the page says Google, and names the account on the button', async () => {
    readMock.mockResolvedValue(DROPBOX);
    renderPage();
    expect(await screen.findByRole('button', { name: 'Continue with Dropbox as someone@example.invalid' })).toBeInTheDocument();
    expect(
      screen.getByText(
        'Sign in as someone@example.invalid. Dropbox tells Ownpace which account signed in. Only that account will work. If Dropbox offers another account, sign out of it first.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('The permission Dropbox will ask you for:')).toBeInTheDocument();
    // The two read scopes are one line, as Dropbox's own screen puts them.
    expect(screen.getAllByText('Dropbox: read your files.')).toHaveLength(1);
    expect(
      screen.getByText('Your Dropbox account: read your name, your email address and how much space you use.'),
    ).toBeInTheDocument();
    expect(screen.getByText(/your files in Dropbox/)).toBeInTheDocument();
    expect(screen.queryByText(/another permission/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Google|Microsoft/)).not.toBeInTheDocument();
  });

  it('follows Dropbox’s own sign-in, asked at the Dropbox door', async () => {
    readMock.mockResolvedValue(DROPBOX);
    authorizeMock.mockResolvedValue({ url: 'https://www.dropbox.com/oauth2/authorize?z=3' });
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: /Continue with Dropbox/ }));
    await waitFor(() => expect(authorizeMock).toHaveBeenCalledWith('abc.def', 'en', 'dropbox'));
    expect(assignMock).toHaveBeenCalledWith('https://www.dropbox.com/oauth2/authorize?z=3');
  });

  it('refuses to follow an address that is not Dropbox’s, and says so', async () => {
    readMock.mockResolvedValue(DROPBOX);
    authorizeMock.mockResolvedValue({ url: 'https://dropbox.com.example.invalid/oauth2/authorize?x=1' });
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: /Continue with Dropbox/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Dropbox/);
    expect(assignMock).not.toHaveBeenCalled();
  });

  it('says it in Dutch too', async () => {
    readMock.mockResolvedValue(DROPBOX);
    window.localStorage.setItem('ownpace.locale', 'nl');
    renderPage();
    expect(await screen.findByRole('button', { name: 'Doorgaan met Dropbox als someone@example.invalid' })).toBeInTheDocument();
    expect(screen.getByText('De toestemming die Dropbox u vraagt:')).toBeInTheDocument();
    expect(screen.getByText('Dropbox: uw bestanden lezen.')).toBeInTheDocument();
  });
});
