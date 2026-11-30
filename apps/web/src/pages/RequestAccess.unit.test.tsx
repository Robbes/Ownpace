// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The request-access form (workplan 0093 T3).
 *
 * The property worth pinning is not that the form renders — it is WHAT IT
 * SENDS. A blank optional field must not travel as an empty string: the columns
 * are nullable precisely so "left blank" and "typed nothing" stay different,
 * and a row full of `''` is one a human then has to squint at.
 */

import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import RequestAccess from './RequestAccess.tsx';
import { LocaleProvider } from '../i18n/index.tsx';

const postMock = vi.fn();
vi.mock('../services/api.ts', () => ({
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

  it("shows the server's own sentence when it refuses", async () => {
    // A 429 says how long to wait; paraphrasing it would lose that.
    postMock.mockRejectedValue(new Error('Request failed with status code 429'));
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText(/email address/i), 'someone@example.test');
    await user.click(screen.getByRole('button', { name: /send request/i }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('429');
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
