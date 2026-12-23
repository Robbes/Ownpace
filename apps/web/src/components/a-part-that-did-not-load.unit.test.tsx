// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A PART THAT DID NOT LOAD (workplan 0145).
 *
 * A deploy replaces every file of the build, so a tab left open across one
 * asks for a part it had not loaded yet by a name that is gone. That was a
 * blank page. What must hold now, wherever a part is loaded on its own:
 *
 * - it is said where the part would have been, in the reader's language, with
 *   one button that reloads, and the rest of the page stays as it was, what
 *   somebody typed in it too;
 * - it says *updated* only when the site serves another build. A line that
 *   dropped fails the same way, and is not an update;
 * - the page reloads by itself only where nothing can be lost: the site serves
 *   another build, the part is the whole page, nothing on the screen can be
 *   typed into, and this tab has not done it before. Never twice, so never a
 *   loop;
 * - any other fault says that something went wrong, and never in the error's
 *   own words;
 * - and while a part takes long to load, the line other pages show says so.
 *
 * That each part of the app has this around it is
 * `../a-fault-that-left-a-blank-page.unit.test.tsx`'s.
 */

import type React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LATE_MS, lazyPart } from './lazy-part.tsx';
import { FaultBoundary } from './FaultBoundary.tsx';
import { LocaleProvider } from '../i18n/index.tsx';
import type { Locale } from '../i18n/strings.ts';

const PAGE = { version: '0.3.1', commit: 'aaaaaaa1111111' };
const NEWER = { version: '0.3.2', commit: 'bbbbbbb2222222' };

vi.mock('../services/build-identity.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../services/build-identity.ts')>()),
  uiBuild: () => PAGE,
}));

const EN = {
  updated: 'Ownpace has been updated. This part of the page needs the new version.',
  notLoaded: 'This part of the page could not be loaded. Check your connection first.',
  wrong: 'Something went wrong on this page.',
  cost: 'Reload the page; anything you have not saved yet is lost.',
  button: 'Reload the page',
};
const NL = {
  updated: 'Ownpace is bijgewerkt. Voor dit deel van de pagina is de nieuwe versie nodig.',
  notLoaded: 'Dit deel van de pagina kon niet worden geladen. Controleer eerst de verbinding.',
  wrong: 'Er ging iets mis op deze pagina.',
  cost: 'Laad de pagina opnieuw; wat nog niet was opgeslagen, gaat daarbij verloren.',
  button: 'Pagina opnieuw laden',
};

/** What a browser rejects an import with when the file does not load. */
const GONE = new TypeError('Failed to fetch dynamically imported module: https://app.example.org/assets/Part-gone.js');

const reload = vi.fn();
const asked = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();
/** What the site says it serves, or null for a site nobody can reach. */
let served: typeof PAGE | null;

beforeEach(() => {
  served = NEWER;
  reload.mockReset();
  asked.mockReset();
  asked.mockImplementation(async () => {
    if (served === null) throw new TypeError('Failed to fetch');
    return new Response(JSON.stringify(served), { status: 200 });
  });
  vi.stubGlobal('fetch', asked);
  vi.stubGlobal('location', { ...window.location, reload });
  window.localStorage.clear();
  window.sessionStorage.clear();
  // React writes every fault it hands to a boundary to the console.
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function open(what: React.ReactNode, locale: Locale = 'en') {
  window.localStorage.setItem('ownpace.locale', locale);
  return render(<LocaleProvider>{what}</LocaleProvider>);
}

const missing = () => Promise.reject(GONE);

describe('a part whose file is gone, on a site that serves another build', () => {
  it.each([
    ['en', EN],
    ['nl', NL],
  ] as const)('says Ownpace was updated and offers a reload (%s)', async (locale, words) => {
    const Part = lazyPart(missing);
    open(<Part />, locale);

    const said = await screen.findByRole('alert');
    expect(said).toHaveTextContent(`${words.updated} ${words.cost}`);
    expect(asked).toHaveBeenCalledWith('/version.json', expect.objectContaining({ cache: 'no-store' }));
    expect(reload).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: words.button }));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('leaves the rest of the page as it was, and what somebody typed in it', async () => {
    const Part = lazyPart(missing);
    open(
      <form>
        <label>
          Name <input defaultValue="" />
        </label>
        <Part />
        <button type="submit">Start</button>
      </form>,
    );
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Anna' } });

    expect(await screen.findByText(EN.updated)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Anna');
    expect(screen.getByRole('button', { name: 'Start' })).toBeEnabled();
    expect(reload).not.toHaveBeenCalled();
  });

  it('shows the part, with what it was given, when its file does load', async () => {
    const Part = lazyPart(() => Promise.resolve({ default: ({ who }: { who: string }) => <p>For {who}</p> }));
    open(<Part who="Anna" />);

    expect(await screen.findByText('For Anna')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(asked).not.toHaveBeenCalled();
  });
});

describe('the one reload it does by itself', () => {
  const aPage = () => lazyPart(missing, { page: 'billing.title' });

  it('is where the part is the whole page, which keeps its heading, and it is one for the tab', async () => {
    const First = aPage();
    const opened = open(<First />);
    expect(await screen.findByText(EN.updated)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Billing');
    expect(reload).toHaveBeenCalledTimes(1);
    opened.unmount();

    // The page after the reload, and its file is still gone: the button, no loop.
    const Again = aPage();
    open(<Again />);
    expect(await screen.findByText(EN.updated)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: EN.button })).toBeInTheDocument();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['a field', <input key="x" aria-label="Search" />],
    ['a list', <select key="x" aria-label="Organisation" />],
    ['a text box', <textarea key="x" aria-label="Note" />],
    ['a form', <form key="x" aria-label="Form" />],
  ])('is not where %s is on the screen', async (_what, field) => {
    const Page = aPage();
    open(
      <>
        {field}
        <Page />
      </>,
    );
    expect(await screen.findByText(EN.updated)).toBeInTheDocument();
    expect(reload).not.toHaveBeenCalled();
    expect(window.sessionStorage.length, 'the one reload is spent on a page that did not reload').toBe(0);
  });

  it('is not in a browser that keeps nothing, where it could not be remembered', async () => {
    vi.stubGlobal('sessionStorage', {
      getItem: () => null,
      setItem: () => {
        throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      },
    });
    const Page = aPage();
    open(<Page />);
    expect(await screen.findByText(EN.updated)).toBeInTheDocument();
    expect(reload).not.toHaveBeenCalled();
  });

  it.each([
    ['cannot be reached', null],
    ['serves this page’s own build', PAGE],
  ])('is not when the site %s: nothing new would come', async (_why, build) => {
    served = build;
    const Page = aPage();
    open(<Page />);
    expect(await screen.findByText(EN.notLoaded)).toBeInTheDocument();
    expect(reload).not.toHaveBeenCalled();
    expect(window.sessionStorage.length, 'the one reload is spent on a page that did not reload').toBe(0);
  });
});

describe('a part that did not load, and no update known', () => {
  it.each([
    ['en', EN],
    ['nl', NL],
  ] as const)('says it could not be loaded, never that Ownpace was updated (%s)', async (locale, words) => {
    served = null;
    const Part = lazyPart(missing);
    open(<Part />, locale);

    const said = await screen.findByRole('alert');
    expect(said).toHaveTextContent(`${words.notLoaded} ${words.cost}`);
    expect(said).not.toHaveTextContent(words.updated);
    fireEvent.click(screen.getByRole('button', { name: words.button }));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('asks for the part again when it is opened again: a dropped line comes back', async () => {
    served = null;
    let line = false;
    const load = vi.fn(() => (line ? Promise.resolve({ default: () => <p>The part</p> }) : missing()));
    const Page = lazyPart(load, { page: 'billing.title' });
    const opened = open(<Page />);
    expect(await screen.findByText(EN.notLoaded)).toBeInTheDocument();
    opened.unmount();

    line = true;
    const again = open(<Page />);
    expect(await screen.findByText('The part')).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(2);
    again.unmount();

    // And not once more when it is there: it is loaded once.
    open(<Page />);
    expect(await screen.findByText('The part')).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('gives the site five seconds to say, and then says it', async () => {
    const outOfTime = new AbortController();
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(outOfTime.signal);
    asked.mockImplementation(
      (_url, init) =>
        new Promise((_ok, fail) => {
          init?.signal?.addEventListener('abort', () => fail(new DOMException('timed out', 'TimeoutError')));
        }),
    );
    const Part = lazyPart(missing);
    open(<Part />);
    await vi.waitFor(() => expect(asked).toHaveBeenCalledTimes(1));
    expect(timeout).toHaveBeenCalledWith(5_000);
    expect(screen.queryByRole('alert')).toBeNull();

    await act(async () => outOfTime.abort());
    expect(await screen.findByText(EN.notLoaded)).toBeInTheDocument();
  });
});

describe('any other fault', () => {
  const Broken: React.FC = () => {
    throw new Error('Cannot read properties of undefined');
  };

  it.each([
    ['en', EN],
    ['nl', NL],
  ] as const)('in a part: something went wrong, never the error’s own words (%s)', async (locale, words) => {
    const Page = lazyPart(() => Promise.resolve({ default: Broken }), { page: 'billing.title' });
    open(<Page />, locale);

    const said = await screen.findByRole('alert');
    expect(said).toHaveTextContent(`${words.wrong} ${words.cost}`);
    expect(document.body).not.toHaveTextContent('Cannot read properties');
    // Not an update, so the site is not asked and nothing reloads by itself.
    expect(asked).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: words.button }));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('around the app: the page’s own main and heading, since nothing else is left', () => {
    open(
      <FaultBoundary app>
        <Broken />
      </FaultBoundary>,
    );
    expect(screen.getByRole('main')).toContainElement(screen.getByRole('alert'));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(EN.wrong);
    expect(document.body).not.toHaveTextContent('Cannot read properties');
    expect(reload).not.toHaveBeenCalled();
  });

  it('and nothing at all while there is no fault', () => {
    open(
      <FaultBoundary app>
        <p>The app</p>
      </FaultBoundary>,
    );
    expect(screen.getByText('The app')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('a part that takes long to load', () => {
  it.each([
    ['en', 'Loading…'],
    ['nl', 'Laden…'],
  ] as const)('shows the line other pages show, once it is late (%s)', async (locale, line) => {
    vi.useFakeTimers();
    let arrive: (part: { default: React.FC }) => void = () => {};
    const Part = lazyPart(() => new Promise<{ default: React.FC }>((ok) => (arrive = ok)));
    open(<Part />, locale);

    // Not at once: on an ordinary connection it would only flicker.
    await act(async () => vi.advanceTimersByTime(LATE_MS - 1));
    expect(screen.queryByText(line)).toBeNull();
    await act(async () => vi.advanceTimersByTime(1));
    expect(screen.getByText(line)).toBeInTheDocument();

    await act(async () => arrive({ default: () => <p>The part</p> }));
    expect(screen.getByText('The part')).toBeInTheDocument();
    expect(screen.queryByText(line)).toBeNull();
  });
});
