// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * AFTER START, A WORD (workplan 0189 T3, F12). A press on *Start* landed on the
 * person's page, or on Migrations, without a word: nothing said that it had
 * worked, or when anything would be seen. The page a start lands on now says
 * so once, and a reload of that page does not say it again.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { LocaleProvider } from '../i18n/index.tsx';
import { JustStarted, STARTED } from './JustStarted.tsx';

afterEach(() => window.localStorage.removeItem('ownpace.locale'));

/** What the address holds after the page drew: a reload reads it again. */
const Kept: React.FC = () => <span data-kept>{JSON.stringify(useLocation().state)}</span>;

const draw = (state: unknown, locale: 'en' | 'nl' = 'en') => {
  if (locale === 'nl') window.localStorage.setItem('ownpace.locale', 'nl');
  return render(
    <LocaleProvider>
      <MemoryRouter initialEntries={[{ pathname: '/people/p-anna', state }]}>
        <Routes>
          <Route
            path="/people/:id"
            element={
              <>
                <JustStarted />
                <Kept />
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    </LocaleProvider>,
  );
};

describe('the page a start lands on', () => {
  it('says that it started, when copying begins, and that the page keeps itself up to date', () => {
    draw(STARTED);
    expect(screen.getByRole('status').textContent).toBe(
      'Started. Copying begins by itself, usually within a few minutes. This page keeps itself up to date.',
    );
  });

  it('nl', () => {
    draw(STARTED, 'nl');
    expect(screen.getByRole('status').textContent).toBe(
      'Gestart. Het kopiëren begint vanzelf, meestal binnen een paar minuten. Deze pagina werkt zichzelf bij.',
    );
  });

  it('says it once: the address no longer holds it, so a reload says nothing', async () => {
    draw(STARTED);
    expect(screen.getByRole('status')).toBeInTheDocument();
    await screen.findByText('null');
    // Still on the screen for the person who is reading it.
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('says nothing on a page nobody started from', () => {
    draw(null);
    expect(screen.queryByRole('status')).toBeNull();
    draw({ somethingElse: true });
    expect(screen.queryByRole('status')).toBeNull();
  });
});
