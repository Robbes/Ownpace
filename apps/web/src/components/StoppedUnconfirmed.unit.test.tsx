// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHY IT STANDS STILL, WHEN NOBODY PRESSED PAUSE (terms §8, *We do not bill
 * beyond twelve months without your explicit confirmation*; workplan 0189 T21).
 * The server says on which day a migration stopped (`stoppedUnconfirmed`).
 * Held here: that it is said under its lines on every page that draws them, in
 * place of the pause's own sentence, with nothing lost and the way to go on,
 * which is another one for a migration that had been switched over.
 */

import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { LocaleProvider } from '../i18n/index.tsx';
import { MigrationLines, type MigrationLineFacts } from './MigrationLines.tsx';
import { StoppedUnconfirmed } from './StoppedUnconfirmed.tsx';

afterEach(() => localStorage.clear());

const ID = '0189c5e3-e29b-41d4-a716-446655440031';
const show = (ui: React.ReactElement, locale: 'en' | 'nl' = 'nl') => {
  localStorage.setItem('ownpace.locale', locale);
  return render(
    <LocaleProvider>
      <MemoryRouter>{ui}</MemoryRouter>
    </LocaleProvider>,
  );
};
const facts = (over: Partial<MigrationLineFacts> = {}): MigrationLineFacts => ({
  id: ID,
  sourceType: 'gmail',
  targetType: 'soverin',
  status: 'paused',
  domains: ['email'],
  lastSyncAt: '2028-02-28T10:00:00Z',
  ...over,
});

describe('a migration that stopped because nobody confirmed it', () => {
  it('says since when and why, that nothing was lost, and how to go on', () => {
    show(<StoppedUnconfirmed mappingId={ID} stoppedFrom="2028-03-01" afterTheSwitch={false} />);
    const said = screen.getByText(/^Gestopt op 1 maart 2028\./);
    expect(said).toHaveTextContent(
      'Gestopt op 1 maart 2028. U hebt deze migratie twaalf maanden niet bevestigd, dus ze telt niet meer mee voor uw pakket. Wat gekopieerd is, blijft staan. Om verder te gaan waar ze gebleven was, kiest u Controleer en start.',
    );
    expect(screen.getByRole('link', { name: 'Controleer en start' })).toHaveAttribute('href', `/mappings/${ID}/confirm`);
  });

  it('after its switch it goes on from the Finish page', () => {
    show(<StoppedUnconfirmed mappingId={ID} stoppedFrom="2028-03-01" afterTheSwitch />, 'en');
    const said = screen.getByText(/^Stopped on March 1, 2028\./);
    expect(said).toHaveTextContent(
      'Stopped on March 1, 2028. You did not confirm this migration for twelve months, so it no longer counts for your plan. What was copied stays. To go on copying, choose Keep copying on the Finish page.',
    );
    expect(screen.getByRole('link', { name: 'Finish page' })).toHaveAttribute('href', `/mappings/${ID}/finish`);
  });

  it('says nothing of one that did not stop', () => {
    const { container } = show(<StoppedUnconfirmed mappingId={ID} stoppedFrom={undefined} afterTheSwitch={false} />);
    expect(container.textContent).toBe('');
  });
});

describe('under a migration’s lines', () => {
  it('stands in place of what a pause means: that one keeps its place, and this one gave it back', () => {
    show(<MigrationLines migration={facts({ stoppedUnconfirmed: '2028-03-01' })} />);
    expect(screen.getByText(/^Gestopt op 1 maart 2028\./)).toBeInTheDocument();
    expect(screen.queryByText(/Er wordt niets gekopieerd tot u weer start/)).toBeNull();
  });

  it('is not there for a pause somebody pressed', () => {
    show(<MigrationLines migration={facts()} />);
    expect(screen.getByText(/Er wordt niets gekopieerd tot u weer start/)).toBeInTheDocument();
    expect(screen.queryByText(/^Gestopt op/)).toBeNull();
  });
});
