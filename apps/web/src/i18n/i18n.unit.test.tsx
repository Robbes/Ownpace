// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The i18n foundation (workplan 0024 T1, ADR-0013).
 *
 * Key parity is compile-time (nl is typed against en's key set); the runtime
 * assertion here is belt-and-braces so a `as any` escape hatch cannot ship a
 * half-translated dictionary. The behavioral tests cover detection order
 * (storage beats navigator), persistence, and the un-provided fallback.
 */

// @vitest-environment jsdom

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { STRINGS, LOCALES } from './strings.ts';
import { DELETE_BY_HAND_WARNING, DELETE_BY_HAND_WARNING_NL } from '@openmig/shared';
import { LocaleProvider, useLocale, detectLocale } from './index.tsx';
import { ReceiptStatus } from '../components/queues/primitives.tsx';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.restoreAllMocks();
});

beforeEach(() => {
  window.localStorage.clear();
});

describe('the dictionary', () => {
  it('carries the exact same key set in every locale', () => {
    const enKeys = Object.keys(STRINGS.en).sort();
    for (const locale of LOCALES) {
      expect(Object.keys(STRINGS[locale]).sort()).toEqual(enKeys);
    }
  });

  it('has no empty translations', () => {
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(STRINGS[locale])) {
        expect(value.trim(), `${locale}:${key}`).not.toBe('');
      }
    }
  });

  it('says no form of verhuizen in Dutch: the owner chose migratie (0152 D6, 0153 T6 (b))', () => {
    const saying = Object.entries(STRINGS.nl)
      .filter(([, value]) => /verhui[sz]/i.test(value))
      .map(([key]) => key);
    expect(saying, 'Dutch strings that still say a form of verhuizen').toEqual([]);
  });

  it('sends nobody to the wizard, in either language: it retired (0153 D5)', () => {
    // The setup checklist still said "complete the wizard" the day the wizard
    // went. Its keys were `wizard.*` until 2026-10-11 and are `account.*` now;
    // what a person reads names *Start a migration*, the form or Accounts.
    const saying = LOCALES.flatMap((locale) =>
      Object.entries(STRINGS[locale])
        .filter(([, value]) => /wizard/i.test(value))
        .map(([key]) => `${locale}:${key}`),
    );
    expect(saying, 'strings that still name the wizard').toEqual([]);
  });

  it('the shared destructive-path warning exists in both languages and they differ', () => {
    expect(DELETE_BY_HAND_WARNING_NL.trim()).not.toBe('');
    expect(DELETE_BY_HAND_WARNING_NL).not.toBe(DELETE_BY_HAND_WARNING);
  });
});

describe('detectLocale', () => {
  it('prefers the persisted choice over the browser language', () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('nl-NL');
    window.localStorage.setItem('ownpace.locale', 'en');
    expect(detectLocale()).toBe('en');
  });

  it('falls back to the browser language (nl* -> nl)', () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('nl-BE');
    expect(detectLocale()).toBe('nl');
  });

  it('defaults to English for anything else', () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('de-DE');
    expect(detectLocale()).toBe('en');
  });

  it('still honours a choice saved under the OLD key', () => {
    // The rename from `openmig.locale`, from the browser's side. Somebody who
    // set their language before it happened has that key and no other; without
    // this read they silently revert to `navigator.language` and have to set
    // it again, which is the whole cost of renaming a key that is really an
    // interface to data somebody else is holding.
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('de-DE');
    window.localStorage.setItem('openmig.locale', 'nl');
    expect(detectLocale()).toBe('nl');
  });

  it('prefers the new key when a browser somehow has both', () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('de-DE');
    window.localStorage.setItem('openmig.locale', 'nl');
    window.localStorage.setItem('ownpace.locale', 'en');
    expect(detectLocale()).toBe('en');
  });
});

const Probe: React.FC = () => {
  const { locale, setLocale, t } = useLocale();
  return (
    <div>
      <span data-testid="locale">{locale}</span>
      <span data-testid="deletions">{t('nav.deletions')}</span>
      <button onClick={() => setLocale('nl')}>to-nl</button>
    </div>
  );
};

describe('LocaleProvider', () => {
  it('serves English by default and Dutch after the toggle — and persists the choice', () => {
    render(
      <LocaleProvider>
        <Probe />
      </LocaleProvider>,
    );

    expect(screen.getByTestId('deletions').textContent).toBe('Deletions');
    fireEvent.click(screen.getByText('to-nl'));
    expect(screen.getByTestId('deletions').textContent).toBe('Verwijderingen');
    expect(window.localStorage.getItem('ownpace.locale')).toBe('nl');
  });

  it('boots in Dutch when the choice was persisted', () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    render(
      <LocaleProvider>
        <Probe />
      </LocaleProvider>,
    );
    expect(screen.getByTestId('locale').textContent).toBe('nl');
    expect(screen.getByTestId('deletions').textContent).toBe('Verwijderingen');
  });

  it('sets the document language to the UI language, so a screen reader reads Dutch as Dutch', () => {
    // index.html says `lang="en"`; left alone, every Dutch screen is read
    // with English pronunciation (WCAG 3.1.1).
    document.documentElement.lang = 'en';
    window.localStorage.setItem('ownpace.locale', 'en');
    render(
      <LocaleProvider>
        <Probe />
      </LocaleProvider>,
    );
    expect(document.documentElement.lang).toBe('en');

    fireEvent.click(screen.getByText('to-nl'));
    expect(document.documentElement.lang).toBe('nl');
  });

  it('degrades to a fixed English handle outside a provider (isolated renders must not crash)', () => {
    render(<Probe />);
    expect(screen.getByTestId('locale').textContent).toBe('en');
    expect(screen.getByTestId('deletions').textContent).toBe('Deletions');
  });

  it('the queue primitives speak Dutch under nl — and the refusal stays the server verbatim', () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    render(
      <LocaleProvider>
        <ReceiptStatus receipt={{ state: 'queued' } as never} />
        <ReceiptStatus
          receipt={{ state: 'refused', code: 'inferred_evidence', reason: 'Only positive evidence may be acted on' } as never}
        />
      </LocaleProvider>,
    );
    expect(screen.getByText(/Verwijderen aangevraagd/)).toBeTruthy();
    // Rule 2: the gates' words render untranslated, code included.
    expect(
      screen.getByText(/Only positive evidence may be acted on \(inferred_evidence\)/),
    ).toBeTruthy();
  });
});

describe('the 0035 T5 copy corrections stay corrected', () => {
  // Each of these was a MEANING drift found by the 2026-08-09 fleet's
  // native-copy-editor pass; pinned so a future retranslation cannot
  // silently reintroduce the wrong claim.
  it('NL: the auto-answer preset names a mailbox nothing migrates FOR', () => {
    // *waarvoor niets migreert* until workplan 0189 T8: the decision's own sentence says *geen migratie omvat het*.
    expect(STRINGS.nl['decisions.presets.newMailbox']).toContain('dat geen migratie omvat');
  });

  it('NL: dismiss sets aside, it does not reject', () => {
    expect(STRINGS.nl['decisions.dismiss']).toBe('Terzijde leggen');
    expect(STRINGS.nl['decisionStatus.dismissed']).toBe('Terzijde gelegd');
  });

  it('NL: the failures count agrees in number (1 kon / 2 konden)', () => {
    expect(STRINGS.nl['finish.step2.failures.one']).toBe('kon niet worden gekopieerd');
    expect(STRINGS.nl['finish.step2.failures.many']).toBe('konden niet worden gekopieerd');
  });

  it('EN: moves.intro has its comparator back', () => {
    // Another place or name THAN OUR COPY, which is the whole queue. It says what
    // is so, and not that somebody moved them: an earlier version of ours copied
    // files into a folder whose name had other capitals (0058 T31).
    expect(STRINGS.en['moves.intro']).toContain('another place or name than our copy');
    expect(STRINGS.nl['moves.intro']).toContain('een andere plek of naam dan onze kopie');
    for (const locale of ['en', 'nl'] as const) {
      expect(STRINGS[locale]['moves.intro']).not.toMatch(/moved|somebody|iemand|verplaatst/i);
    }
  });
});

