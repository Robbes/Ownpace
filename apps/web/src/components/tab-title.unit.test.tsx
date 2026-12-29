// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * THE TAB SAYS THE PAGE (workplan 0189 T17, finding F37).
 *
 * Three screens kept the English title of `index.html` in every language: an
 * address that is no screen, an invitation, and the acceptance screen. Held
 * here: the two hooks, and the page for an address that is no screen, in both
 * languages. `Layout.unit.test.tsx` holds the frame's half, and the browser
 * suite walks the screens themselves.
 */
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { TabNamedByThePage, tabTitle, usePageNamesTheTab, useTabTitle } from './tab-title.tsx';
import NotFound from '../pages/NotFound.tsx';
import { LocaleProvider } from '../i18n/index.tsx';
import { STRINGS } from '../i18n/strings.ts';

afterEach(() => {
  cleanup();
  window.localStorage.removeItem('ownpace.locale');
  document.title = 'Ownpace - Sovereign Data Migration';
});

describe('a tab’s title', () => {
  it('is the page, then the product, and the product alone where no page is named', () => {
    expect(tabTitle('Accounts')).toBe('Accounts — Ownpace');
    expect(tabTitle(null)).toBe('Ownpace');
    expect(tabTitle('')).toBe('Ownpace');
    // Never *Ownpace — Ownpace*.
    expect(tabTitle('Ownpace')).toBe('Ownpace');
  });
});

describe('a page outside the frame', () => {
  const Page: React.FC<{ name: string }> = ({ name }) => {
    useTabTitle(name);
    return null;
  };

  it('names the tab, follows its own name, and says the product again when it leaves', () => {
    document.title = 'Ownpace - Sovereign Data Migration';
    const { rerender, unmount } = render(<Page name="You have been invited" />);
    expect(document.title).toBe('You have been invited — Ownpace');
    // A switch of language renames the tab.
    rerender(<Page name="U bent uitgenodigd" />);
    expect(document.title).toBe('U bent uitgenodigd — Ownpace');
    unmount();
    // Not the page that is gone, and not the English line of index.html.
    expect(document.title).toBe('Ownpace');
  });
});

describe('a page inside the frame', () => {
  const Page: React.FC<{ name: string | null }> = ({ name }) => {
    usePageNamesTheTab(name);
    return null;
  };

  it('tells the frame its name, each new one, and takes it back when it leaves', () => {
    const frame = vi.fn();
    const at = (name: string | null) => (
      <TabNamedByThePage value={frame}>
        <Page name={name} />
      </TabNamedByThePage>
    );
    const { rerender, unmount } = render(at(null));
    expect(frame).toHaveBeenLastCalledWith(null);
    rerender(at('Anna'));
    expect(frame).toHaveBeenLastCalledWith('Anna');
    unmount();
    expect(frame).toHaveBeenLastCalledWith(null);
  });

  it('writes nothing itself: outside a frame it leaves the tab alone', () => {
    document.title = 'as it was';
    render(<Page name="Anna" />);
    expect(document.title).toBe('as it was');
  });
});

describe('an address that is no screen', () => {
  const draw = (locale: 'en' | 'nl') => {
    if (locale === 'nl') window.localStorage.setItem('ownpace.locale', 'nl');
    return render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <LocaleProvider>
          <MemoryRouter initialEntries={['/nothing-here']}>
            <NotFound />
          </MemoryRouter>
        </LocaleProvider>
      </QueryClientProvider>,
    );
  };

  it.each([
    ['en', 'Page not found — Ownpace'],
    ['nl', 'Pagina niet gevonden — Ownpace'],
  ] as const)('names its tab in the reader’s language (%s)', (locale, title) => {
    draw(locale);
    expect(document.title).toBe(title);
    expect(STRINGS[locale]['notFound.title']).toBe(title.replace(' — Ownpace', ''));
  });
});
