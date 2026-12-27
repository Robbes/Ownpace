// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A REFUSED PRESS, IN THE READER'S LANGUAGE (2026-12-23).
 *
 * The server says why it refused a press in `message`, and in Dutch in
 * `messageNl` where it has it (workplan 0182). Five places on the queue pages
 * read that refusal without saying in which language, and so in English: a
 * Dutch owner of a closed organisation read English at every button there,
 * though the Dutch had come with it.
 *
 * One refusal, at each of those buttons, in both languages.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DELETIONS_MEANING, DELETION_GUIDANCE, MOVES_MEANING, MOVE_GUIDANCE } from '@openmig/shared';
import { LocaleProvider } from '../../i18n/index.tsx';
import { STRINGS, type StringKey } from '../../i18n/strings.ts';

const refuse = vi.hoisted(() => vi.fn());
vi.mock('../../services/operating-service.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/operating-service.ts')>()),
  fetchDeletions: vi.fn(),
  fetchMoves: vi.fn(),
  fetchApplyDeletionsFlag: vi.fn(),
  keepDeletion: refuse,
  applyMove: refuse,
  setApplyDeletionsFlag: refuse,
  decideFailureGroup: refuse,
}));
vi.mock('../../services/edition.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/edition.ts')>()),
  isSelfHost: () => false,
}));

import {
  DecisionRefusedError,
  fetchApplyDeletionsFlag,
  fetchDeletions,
  fetchMoves,
} from '../../services/operating-service.ts';
import Deletions from '../../pages/Deletions.tsx';
import Moves from '../../pages/Moves.tsx';
import { ApplyDeletionsPanel } from './ApplyDeletionsPanel.tsx';
import { useAuthStore } from '../../stores/auth-store.ts';
import { FailureGroupPanel } from './FailureGroupPanel.tsx';

type Locale = 'en' | 'nl';
const LANGUAGES: Locale[] = ['en', 'nl'];
const CLOSED = { en: 'This organisation was closed on 2026-12-01.', nl: 'Deze organisatie is op 2026-12-01 gesloten.' };

function show(page: React.ReactNode, locale: Locale): void {
  window.localStorage.setItem('ownpace.locale', locale);
  render(
    <LocaleProvider>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>{page}</MemoryRouter>
      </QueryClientProvider>
    </LocaleProvider>,
  );
}

/** Press the button of that name, and its armed second press where it has one. */
async function press(locale: Locale, first: StringKey, armed?: StringKey): Promise<void> {
  await userEvent.click(await screen.findByRole('button', { name: STRINGS[locale][first] }));
  if (armed) await userEvent.click(await screen.findByRole('button', { name: STRINGS[locale][armed] }));
}

const BUTTONS: ReadonlyArray<[string, (locale: Locale) => Promise<void>]> = [
  [
    'keeping a deleted item’s copy',
    async (locale) => {
      show(<Deletions />, locale);
      await press(locale, 'deletions.keep');
    },
  ],
  [
    'removing a moved item’s old copy',
    async (locale) => {
      show(<Moves />, locale);
      await press(locale, 'moves.apply', 'moves.applyArmed');
    },
  ],
  [
    'the switch on Deletions',
    async (locale) => {
      // The owner's press: nobody else is offered it since 2026-12-27.
      useAuthStore.setState({ user: { id: 'u-owner', email: 'owner@example.test', name: 'Owner', role: 'owner' } });
      show(<ApplyDeletionsPanel mappingId="m1" />, locale);
      await press(locale, 'autoApply.turnOff');
    },
  ],
  [
    'a decision over a group of failures',
    async (locale) => {
      show(
        <FailureGroupPanel
          mappingId="m1"
          failures={['f1', 'f2'].map((naturalKeyHash) => ({
            naturalKeyHash,
            domain: 'file' as const,
            collection: '/Documents',
            lastError: 'refused',
            category: 'target_refused' as const,
            attempts: 5,
            needsDecision: true,
          }))}
          textWithheld={false}
        />,
        locale,
      );
      const [group] = await screen.findAllByRole('button', { name: STRINGS[locale]['failures.group.retry'] });
      await userEvent.click(group!);
    },
  ],
];

beforeEach(() => {
  vi.clearAllMocks();
  refuse.mockRejectedValue(
    new DecisionRefusedError({ error: 'account_closed', message: CLOSED.en, messageNl: CLOSED.nl }, 409),
  );
  vi.mocked(fetchApplyDeletionsFlag).mockResolvedValue({ autoApplyRelocations: true, source: 'mapping' });
  vi.mocked(fetchDeletions).mockResolvedValue({
    m1: {
      migrationStatus: 'active',
      afterCutover: [],
      confirmed: [
        { naturalKeyHash: 'h1', domain: 'email', collection: 'INBOX', absentPasses: 0, confirmed: true, evidence: 'reported' },
      ],
      watching: [],
      acknowledged: [],
      whatThisMeans: DELETIONS_MEANING,
      howToResolve: DELETION_GUIDANCE,
      earlierExports: { waiting: [], kept: [] },
    },
  });
  vi.mocked(fetchMoves).mockResolvedValue({
    m1: {
      migrationStatus: 'active',
      afterCutover: [],
      open: [{ naturalKeyHash: 'h2', domain: 'file', from: 'Old', to: 'New', toNaturalKeyHash: 'h3' }],
      acknowledged: [],
      whatThisMeans: MOVES_MEANING,
      howToResolve: MOVE_GUIDANCE,
    },
  });
});
afterEach(() => window.localStorage.clear());

describe.each(BUTTONS)('%s, refused', (_button, pressIt) => {
  it.each(LANGUAGES)('says why in %s', async (locale) => {
    await pressIt(locale);
    expect(await within(document.body).findByText(CLOSED[locale])).toBeInTheDocument();
  });
});
