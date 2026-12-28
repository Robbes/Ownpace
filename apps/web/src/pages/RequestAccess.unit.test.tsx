// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The request-access form (workplan 0093 T3).
 *
 * The property worth pinning is not that the form renders — it is WHAT IT
 * SENDS. A blank optional field must not travel as an empty string: the columns
 * are nullable precisely so "left blank" and "typed nothing" stay different,
 * and a row full of `''` is one a human then has to squint at. What it says
 * when a request is refused is `a-front-door-that-says-why.unit.test.tsx`.
 */

import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import RequestAccess from './RequestAccess.tsx';
import { LocaleProvider } from '../i18n/index.tsx';

const postMock = vi.fn();
vi.mock('../services/api.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/api.ts')>()),
  default: { post: (...args: unknown[]) => postMock(...args) },
}));

const renderPage = (path = '/request-access') =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}>
        <RequestAccess />
      </MemoryRouter>
    </QueryClientProvider>,
  );

/** As the app mounts it: inside the real LocaleProvider, whose setLocale works. */
const renderInLocale = (path: string) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}>
      <LocaleProvider>
        <MemoryRouter initialEntries={[path]}>
          <RequestAccess />
        </MemoryRouter>
      </LocaleProvider>
    </QueryClientProvider>,
  );

beforeEach(() => {
  postMock.mockReset();
  postMock.mockResolvedValue({ data: { received: true } });
  // setLocale persists `ownpace.locale`; one test's choice must not be the next one's default.
  window.localStorage.clear();
});

afterEach(() => {
  window.localStorage.clear();
  vi.unstubAllEnvs();
});

describe('RequestAccess', () => {
  it('will not send without an email', async () => {
    renderPage();
    expect(screen.getByRole('button', { name: /send request/i })).toBeDisabled();
  });

  it('arrives filled in when the sign-in that went nowhere sent somebody here', async () => {
    // The other half of `services/no-organisation.ts`: a good sign-in with no
    // membership hands the verified address to this form. The `+` proves the
    // decoding, which a bare template would have turned into a space.
    renderPage('/request-access?email=rh%2Btagged%40example.test');
    expect(screen.getByLabelText(/email address/i)).toHaveValue('rh+tagged@example.test');
    expect(screen.getByRole('button', { name: /send request/i })).toBeEnabled();
  });

  it('sends the address it was given, not a decoration of it', async () => {
    const user = userEvent.setup();
    renderPage('/request-access?email=someone%40example.test');
    await user.click(screen.getByRole('button', { name: /send request/i }));
    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(1));
    expect(postMock.mock.calls[0]![1]).toEqual({
      email: 'someone@example.test',
      locale: 'en',
    });
  });

  it('arrives with the answers the site already had, as one sentence a person can edit (0152 T7 (a))', async () => {
    const user = userEvent.setup();
    renderPage('/request-access?from=google&what=mail,calendar,contacts,files&who=individual');
    const note = screen.getByLabelText(/what are you moving/i);
    // Joined as the app joins every list (formatList), with English's serial comma.
    expect(note).toHaveValue('Moving away from Google: email, calendar, contacts, and files, for one person.');
    // Theirs to change, and what is sent is what the field says.
    await user.clear(note);
    await user.type(note, 'Only my mail, from Google');
    await user.type(screen.getByLabelText(/email address/i), 'someone@example.test');
    await user.click(screen.getByRole('button', { name: /send request/i }));
    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(1));
    expect(postMock.mock.calls[0]![1]).toMatchObject({ note: 'Only my mail, from Google' });
  });

  it('names every source the estimate had ticked, and tasks as the app names them (the owner, 2026-10-04)', async () => {
    renderPage('/request-access?from=google,dropbox,nonsense,google&what=mail,tasks,files&who=individual');
    expect(screen.getByLabelText(/what are you moving/i)).toHaveValue(
      'Moving away from Google and Dropbox: email, tasks, and files, for one person.',
    );
    cleanup();
    renderInLocale('/request-access?locale=nl&from=microsoft,box&what=tasks');
    expect(await screen.findByLabelText(/wat wilt u migreren/i)).toHaveValue('Weg bij Microsoft 365 en Box: taken.');
  });

  it('says the answers in the language the site asked for, before the page has switched to it', async () => {
    renderInLocale('/request-access?locale=nl&from=dropbox&what=files&who=family');
    expect(await screen.findByLabelText(/wat wilt u migreren/i)).toHaveValue(
      'Weg bij Dropbox: bestanden, voor een huishouden.',
    );
  });

  it('puts no stranger’s text in the note: an unknown value is left out, and nothing known means no sentence', async () => {
    renderPage('/request-access?from=%3Cscript%3E&what=mail,nonsense,mail&who=everyone');
    // The one known value is kept, once; the rest is not repeated anywhere.
    expect(screen.getByLabelText(/what are you moving/i)).toHaveValue('Moving: email.');
    cleanup();
    renderPage('/request-access?from=nowhere&what=nothing&who=nobody');
    expect(screen.getByLabelText(/what are you moving/i)).toHaveValue('');
  });

  it('sends only the fields that were filled in', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText(/email address/i), 'someone@example.test');
    await user.type(screen.getByLabelText(/what are you moving/i), 'two mailboxes off Google');
    await user.click(screen.getByRole('button', { name: /send request/i }));

    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(1));
    const [path, body] = postMock.mock.calls[0]!;
    expect(path).toBe('/access-requests');
    // The two untouched fields are ABSENT, not ''.
    expect(body).toEqual({
      email: 'someone@example.test',
      note: 'two mailboxes off Google',
      locale: 'en',
    });
  });

  it('trims what a person typed, so a stray space is not a different address', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText(/email address/i), '  spaced@example.test  ');
    await user.click(screen.getByRole('button', { name: /send request/i }));

    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(1));
    expect(postMock.mock.calls[0]![1]).toMatchObject({ email: 'spaced@example.test' });
  });

  it('carries the tier as a guess when one is picked', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText(/email address/i), 'someone@example.test');
    await user.selectOptions(screen.getByLabelText(/which package/i), 'Medium');
    await user.click(screen.getByRole('button', { name: /send request/i }));

    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(1));
    expect(postMock.mock.calls[0]![1]).toMatchObject({ tier: 'Medium' });
  });

  it("says thank you, and does NOT say whether the address was already known", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText(/email address/i), 'someone@example.test');
    await user.click(screen.getByRole('button', { name: /send request/i }));

    // The server answers the same way for a new address, a known one and an
    // already-granted one — any other answer is an account-enumeration oracle,
    // and that is pinned where it is decided, in the route's integration test.
    // What this screen must not do is echo the address back: a page that
    // renders "someone@example.test" is a page that confirms the address
    // reached us, which is the same signal in a friendlier font.
    await screen.findByText(/thank you/i);
    expect(document.body.textContent).not.toContain('someone@example.test');
  });

  it('arrives with the tier the pricing page linked with, already chosen', async () => {
    // The site links "Start with Medium" here. Asking the same question again
    // is how a form loses somebody.
    const user = userEvent.setup();
    renderPage('/request-access?locale=en&tier=Large');

    await user.type(screen.getByLabelText(/email address/i), 'someone@example.test');
    await user.click(screen.getByRole('button', { name: /send request/i }));

    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(1));
    expect(postMock.mock.calls[0]![1]).toMatchObject({ tier: 'Large' });
  });

  it('offers four plans, and ignores a link that still names Extra large (the owner decided on 2026-11-24)', async () => {
    // A page cached before the four plans may still link with Extra large; past
    // Large a person talks to us, and the form offers nothing there.
    const user = userEvent.setup();
    renderPage('/request-access?locale=en&tier=Extra+large');
    const select = await screen.findByRole('combobox');
    expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Not sure yet',
      'Free',
      'Small',
      'Medium',
      'Large',
    ]);

    await user.type(screen.getByLabelText(/email address/i), 'someone@example.test');
    await user.click(screen.getByRole('button', { name: /send request/i }));

    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(1));
    expect(postMock.mock.calls[0]![1]).not.toHaveProperty('tier');
  });

  it('ignores a tier nobody offers, rather than putting a stranger text in a select', async () => {
    // The value comes out of a URL anybody can edit.
    const user = userEvent.setup();
    renderPage('/request-access?tier=<script>');

    await user.type(screen.getByLabelText(/email address/i), 'someone@example.test');
    await user.click(screen.getByRole('button', { name: /send request/i }));

    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(1));
    expect(postMock.mock.calls[0]![1]).not.toHaveProperty('tier');
  });

  it('arrives in the language the site linked with, and asks for the grant in it', async () => {
    // The Dutch site links here with ?locale=nl, and the locale this page
    // sends is the one the grant email is written in.
    const user = userEvent.setup();
    renderInLocale('/request-access?locale=nl');

    expect(await screen.findByRole('heading', { name: 'Toegang aanvragen' })).toBeInTheDocument();
    await user.type(screen.getByLabelText(/e-mailadres/i), 'someone@example.test');
    await user.click(screen.getByRole('button', { name: /aanvraag versturen/i }));

    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(1));
    expect(postMock.mock.calls[0]![1]).toMatchObject({ locale: 'nl' });
  });

  it('ignores a locale nobody offers', async () => {
    // Matched against the list like ?tier=: the value comes out of a URL.
    const user = userEvent.setup();
    renderInLocale('/request-access?locale=xx');

    expect(screen.getByRole('heading', { name: 'Request access' })).toBeInTheDocument();
    await user.type(screen.getByLabelText(/email address/i), 'someone@example.test');
    await user.click(screen.getByRole('button', { name: /send request/i }));

    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(1));
    expect(postMock.mock.calls[0]![1]).toMatchObject({ locale: 'en' });
  });
});

/**
 * ONE PAGE, IN A LANGUAGE, THAT SAYS WHY IT WAITS (the UX sweep, 2026-10-17).
 * The title is the page's one first-level heading inside its one `main`, in
 * the form and once the request has gone; the language switch sits beside the
 * way back to the site, as on the sign-in page; and the pale *Send request*
 * says why under it, tied to it, until an address is typed (the wizard's rule,
 * 0145 T7 (a)).
 */
describe('RequestAccess, as a page', () => {
  it('is one page: a main landmark around one first-level heading, and the tab says it', async () => {
    renderInLocale('/request-access');
    const main = screen.getByRole('main');
    expect(within(main).getByRole('heading', { level: 1, name: 'Request access' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(document.title).toBe('Request access — Ownpace');
  });

  it('is one page once the request has gone, too', async () => {
    const user = userEvent.setup();
    renderPage('/request-access?email=someone%40example.test');
    await user.click(screen.getByRole('button', { name: /send request/i }));
    const heading = await screen.findByRole('heading', { level: 1, name: /thank you/i });
    expect(screen.getByRole('main')).toContainElement(heading);
  });

  it('offers the language switch, and switching changes the form', async () => {
    const user = userEvent.setup();
    renderInLocale('/request-access');
    await user.click(within(screen.getByRole('group', { name: 'Language' })).getByRole('button', { name: 'NL' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Toegang aanvragen' })).toBeInTheDocument();
    expect(document.title).toBe('Toegang aanvragen — Ownpace');
  });

  it('gives the tab its name back on the way out', () => {
    document.title = 'Ownpace';
    const page = renderPage();
    expect(document.title).toBe('Request access — Ownpace');
    page.unmount();
    expect(document.title).toBe('Ownpace');
  });

  it('says under the pale button that the address comes first, and stops once it is typed', async () => {
    const user = userEvent.setup();
    renderPage();
    const button = screen.getByRole('button', { name: /send request/i });
    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleDescription('Fill in your email address first.');

    await user.type(screen.getByLabelText(/email address/i), 'someone@example.test');
    expect(button).toBeEnabled();
    expect(button).not.toHaveAttribute('aria-describedby');
    expect(screen.queryByText('Fill in your email address first.')).toBeNull();
  });

  // The owner's decisions of 2026-11-26: the packages were named in English on the Dutch form.
  it('names the packages in Dutch on the Dutch form, and still sends the name the server stores', async () => {
    const user = userEvent.setup();
    renderInLocale('/request-access?locale=nl&tier=Medium');
    const select = await screen.findByRole('combobox');
    const names = within(select).getAllByRole('option').map((o) => o.textContent);
    expect(names).toEqual(['Nog niet zeker', 'Gratis', 'Klein', 'Middel', 'Groot']);
    expect(within(select).getByRole('option', { name: 'Middel' })).toHaveProperty('selected', true);
    await user.type(screen.getByLabelText(/e-mailadres/i), 'someone@example.test');
    await user.click(screen.getByRole('button', { name: /aanvraag versturen/i }));
    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(1));
    expect(postMock.mock.calls[0]![1]).toMatchObject({ tier: 'Medium' });
  });

  it('says it in Dutch for a Dutch reader', async () => {
    renderInLocale('/request-access?locale=nl');
    const button = await screen.findByRole('button', { name: /aanvraag versturen/i });
    expect(button).toHaveAccessibleDescription('Vul eerst uw e-mailadres in.');
  });
});

/**
 * AFTER *SEND REQUEST* (workplan 0189 T7, F4 and small finding b).
 *
 * The page said thank you and *"You will hear back by email"*, then the
 * Alpha's welcome. A typing mistake in the address meant silence for ever,
 * the welcome under *we have your request* read as *I am in*, a reload showed
 * the empty form again, and a screen reader was told nothing.
 *
 * THE ADDRESS IS SHOWN BACK BEFORE THE PRESS, as the code door shows it, and
 * not after it: the case above keeps the thank-you from repeating an address,
 * and a mistake is better caught while it can still be mended. So nothing of
 * an address is kept for the reload either. After the press the page says
 * where the answer goes, how long it can take and what a yes brings, and
 * offers the form again.
 */
describe('RequestAccess, before and after Send request (0189 T7)', () => {
  /** What the page left in the browser's history for this address, read beside it. */
  let kept: unknown;
  const Kept: React.FC = () => {
    kept = useLocation().state;
    return null;
  };
  const page = (entry: string | { pathname: string; search?: string; state?: unknown }) =>
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}>
        <LocaleProvider>
          <MemoryRouter initialEntries={[entry]}>
            <RequestAccess />
            <Kept />
          </MemoryRouter>
        </LocaleProvider>
      </QueryClientProvider>,
    );
  const SENT = { en: 'Thank you. We have your request.', nl: 'Dank u. Wij hebben uw aanvraag ontvangen.' } as const;

  it('shows the address back above the button, once one is typed', async () => {
    const user = userEvent.setup();
    page('/request-access');
    expect(document.querySelector('[data-shown-back]')).toBeNull();
    await user.type(screen.getByLabelText(/email address/i), 'someone@example.test');
    const back = document.querySelector('[data-shown-back]')!;
    expect(back).toHaveTextContent('Our answer goes to someone@example.test. Check that it is right.');
    const button = screen.getByRole('button', { name: /send request/i });
    expect(back.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING, 'it stands under the button').toBeTruthy();
  });

  it('says under the address box what the address is for, the same in both languages', async () => {
    page('/request-access');
    expect(screen.getByText('We send our answer to this address.')).toBeInTheDocument();
    cleanup();
    page('/request-access?locale=nl');
    expect(await screen.findByText('Wij sturen ons antwoord naar dit adres.')).toBeInTheDocument();
  });

  it('says what is kept above the button, in the page’s own text size', () => {
    page('/request-access');
    const notice = screen.getByText(/^We keep what you fill in to decide on your request/);
    const button = screen.getByRole('button', { name: /send request/i });
    expect(notice.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING, 'the notice stands under the button').toBeTruthy();
    expect(notice).not.toHaveClass('text-xs');
    // The policy's link stays with it.
    const policy = screen.getByRole('link', { name: /^Privacy policy/ });
    expect(policy.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it.each(['en', 'nl'] as const)('%s: says where the answer goes, how long it can take and what a yes brings', async (locale) => {
    const user = userEvent.setup();
    page(`/request-access?email=someone%40example.test&locale=${locale}`);
    await user.click(await screen.findByRole('button', { name: locale === 'en' ? /send request/i : /aanvraag versturen/i }));
    const heading = await screen.findByRole('heading', { level: 1, name: SENT[locale] });
    // A screen reader starts on what happened, and hears the rest as it arrives.
    expect(heading).toHaveFocus();
    const said = screen.getByRole('status');
    const want = {
      en: [
        'We send our answer to the address you filled in.',
        'A person reads every request, so it can take a few days. If the answer is yes, the mail has a link to make your account.',
      ],
      nl: [
        'Wij sturen ons antwoord naar het adres dat u invulde.',
        'Een mens leest elke aanvraag, dus het kan een paar dagen duren. Is het antwoord ja, dan staat in de mail een link om uw account aan te maken.',
      ],
    }[locale];
    for (const sentence of want) expect(said).toHaveTextContent(sentence);
    expect(document.body.textContent).not.toContain('someone@example.test');
  });

  it('offers the form again, with what was typed still in it', async () => {
    const user = userEvent.setup();
    page('/request-access?email=someone%40example.test');
    await user.click(screen.getByRole('button', { name: /send request/i }));
    await screen.findByRole('heading', { level: 1, name: SENT.en });
    expect(screen.getByText('Was the address wrong?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Send the form again' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Request access' })).toBeInTheDocument();
    expect(screen.getByLabelText(/email address/i)).toHaveValue('someone@example.test');
    expect(kept).toBeNull();
    await user.click(screen.getByRole('button', { name: /send request/i }));
    await waitFor(() => expect(postMock).toHaveBeenCalledTimes(2));
  });

  it('is still there after a reload, and keeps no address for it', async () => {
    const user = userEvent.setup();
    const first = page('/request-access?email=someone%40example.test');
    await user.click(screen.getByRole('button', { name: /send request/i }));
    await screen.findByRole('heading', { level: 1, name: SENT.en });
    // What the press left for this address in the browser's history.
    expect(JSON.stringify(kept)).not.toContain('example.test');
    const left = kept;
    first.unmount();
    // A reload: the same address with what history kept, and nothing else.
    page({ pathname: '/request-access', state: left });
    expect(screen.getByRole('heading', { level: 1, name: SENT.en })).toBeInTheDocument();
    expect(postMock).toHaveBeenCalledTimes(1);
  });

  it('leaves the welcome out once the request has gone: nobody is in yet', async () => {
    vi.stubEnv('VITE_OWNPACE_STAGE', 'alpha');
    const user = userEvent.setup();
    page('/request-access?email=someone%40example.test');
    // On the form it welcomes whoever asks.
    expect(screen.getByRole('note')).toHaveTextContent('Welcome to the Alpha!');
    await user.click(screen.getByRole('button', { name: /send request/i }));
    await screen.findByRole('heading', { level: 1, name: SENT.en });
    expect(screen.queryByRole('note')).toBeNull();
    expect(document.body.textContent).not.toContain('Welcome to the Alpha!');
    // What the note linked is still offered, to read while waiting.
    const reading = screen.getByText('To read while you wait:').parentElement!;
    expect(within(reading).getAllByRole('link').map((a) => a.textContent)).toEqual([
      'Alpha conditions (opens in a new tab)',
      'Guide to the Alpha (opens in a new tab)',
    ]);
  });
});

