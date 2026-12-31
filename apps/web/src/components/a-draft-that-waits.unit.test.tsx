// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A DRAFT THAT WAITS IS SAID WHERE SOMEBODY LOOKS FOR IT (workplan 0092 T19).
 *
 * A pass that came by itself leaves a draft alone until nothing in it has changed for a day. Somebody
 * who opens the new account and misses this morning's draft looks at the migration's page, and the
 * e-mail row says how many wait. Why, and how to take them along at once, folds under it, with the
 * button by its own name.
 */
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import type { PassMetrics } from '@openmig/shared';
import { LocaleProvider } from '../i18n/index.tsx';
import { STRINGS } from '../i18n/strings.ts';
import LiveProgress, { type LiveProgressRow } from './LiveProgress.tsx';

afterEach(() => window.localStorage.removeItem('ownpace.locale'));

const PASS: PassMetrics = { items: 3, wallMs: 900, sourceFetchMs: 0, targetWriteMs: 0, ledgerMs: 0, hashMs: 0, overlap: 0 };
const row = (domain: LiveProgressRow['domain'], draftsWaiting?: number): LiveProgressRow => ({
  domain,
  state: 'completed',
  itemsSynced: 18234,
  itemsFailed: 0,
  bytesTransferred: 0,
  itemsRetrying: 0,
  itemsNeedingDecision: 0,
  itemsFound: 18235,
  lastSyncedAt: new Date(Date.now() - 120_000).toISOString(),
  lastPass: { ...PASS, ...(draftsWaiting !== undefined ? { draftsWaiting } : {}) },
});

function shown(locale: 'en' | 'nl', ...rows: LiveProgressRow[]) {
  window.localStorage.setItem('ownpace.locale', locale);
  render(
    <MemoryRouter>
      <LocaleProvider>
        <LiveProgress domains={rows} />
      </LocaleProvider>
    </MemoryRouter>,
  );
  return document.body.textContent ?? '';
}

describe('the e-mail row of a migration', () => {
  it.each([
    ['en', 1, '1 draft waits'],
    ['en', 3, '3 drafts wait'],
    ['nl', 1, '1 concept wacht'],
    ['nl', 3, '3 concepten wachten'],
  ] as const)('says in %s that %i of them wait, and why', (locale, count, words) => {
    expect(shown(locale, row('email', count))).toContain(words);
    const why = STRINGS[locale]['confirm.progress.draftsWait.why'];
    expect(screen.getByText(why)).toBeInTheDocument();
    expect(why).toContain(STRINGS[locale]['mappings.action.triggerSync']);
  });

  it('says nothing of it when none waits', () => {
    const text = shown('nl', row('email'), row('email', 0), row('calendar'));
    expect(text).not.toMatch(/concept/i);
  });
});
