// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A STAGE WITH NO WORD (workplan 0154 T1 (a)).
 *
 * `stageOf` in `@openmig/shared` decides the stage; `STATE_TABLE.stage` is
 * where it gets its word and its colour. A stage added to one and not the
 * other is a chip that renders its raw key on a person's page. So the two
 * lists are held equal here, and each stage renders the glossary's word in
 * both languages.
 *
 * ONE CHIP IS NO STAGE (workplan 0189 T2; the owner, 2026-12-27): *Needs you*,
 * which a member's chip says where a `failed` stage's only cause is a sign-in
 * that ended (`chipOf`). It is named here by itself, after *Failed*, so the
 * table still holds no other word that no stage has.
 */

import { describe, it, expect, afterEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { STAGES } from '@openmig/shared';
import { LocaleProvider } from '../i18n/index.tsx';
import StateChip, { STATE_TABLE } from './StateChip.tsx';

const WORDS = {
  en: ['Not started', 'Failed', 'Paused', 'Copying', 'Kept in step', 'Ready to switch', 'Switching', 'Done'],
  nl: [
    'Nog niet gestart',
    'Mislukt',
    'Gepauzeerd',
    'Wordt gekopieerd',
    'Wordt bijgehouden',
    'Klaar om over te stappen',
    'Bezig met overstappen',
    'Afgerond',
  ],
} as const;

afterEach(() => {
  cleanup();
  globalThis.localStorage.removeItem('ownpace.locale');
});

describe('a stage with no word', () => {
  it('has a word and a colour for every stage, and no word for a stage there is not', () => {
    const withTheTwoChips = STAGES.flatMap((stage) => (stage === 'failed' ? [stage, 'needs_you'] : stage === 'paused' ? [stage, 'starting_over'] : [stage]));
    expect(Object.keys(STATE_TABLE.stage)).toEqual(withTheTwoChips);
  });

  it.each([
    ['en', 'needs_you', 'Needs you'],
    ['nl', 'needs_you', 'Wacht op u'],
    ['en', 'starting_over', 'Starting over'],
    ['nl', 'starting_over', 'Begint opnieuw'],
  ] as const)('says the two chips that are no stage, in %s (%s), in the yellow of what waits', (locale, chip, word) => {
    globalThis.localStorage.setItem('ownpace.locale', locale);
    render(
      <LocaleProvider>
        <StateChip entity="stage" state={chip} />
      </LocaleProvider>,
    );
    expect(screen.getByText(word).className).toContain('bg-yellow-100');
  });

  it.each(['en', 'nl'] as const)('says every stage in the glossary\'s words, in %s', (locale) => {
    globalThis.localStorage.setItem('ownpace.locale', locale);
    render(
      <LocaleProvider>
        {STAGES.map((stage) => (
          <StateChip key={stage} entity="stage" state={stage} />
        ))}
      </LocaleProvider>,
    );
    for (const word of WORDS[locale]) {
      expect(screen.getByText(word)).toBeTruthy();
    }
  });
});
