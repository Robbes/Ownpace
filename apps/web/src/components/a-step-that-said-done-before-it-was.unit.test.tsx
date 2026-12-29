// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A STEP THAT SAID *DONE* BEFORE IT WAS (workplan 0189 T1, F22; the owner,
 * 2026-12-29: *"Kan, hoeft niet"*).
 *
 * *Bevestigd* showed *Klaar* in green as soon as the check passed. Nothing
 * had been read back, and the step's own button starts a job of hours. A
 * person working the list from the top read six of seven as done and went on
 * to the switch believing the account had been confirmed item by item.
 *
 * The row now says what is true of the read-back: that it is not needed to
 * switch and takes hours, that one runs, that the last one did not finish, or
 * that it was read back and when. And *Klaar* only for the last.
 */
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, it, expect } from 'vitest';
import type { CheckFacts, MappingAttention, ReadBackFacts } from '@openmig/shared';
import { CutoverSteps, type StepsRow } from './CutoverSteps.tsx';
import { LocaleProvider } from '../i18n/index.tsx';

const quiet = (mappingId: string): MappingAttention => ({
  mappingId,
  pendingDecisions: 0,
  deletionsWaiting: 0,
  movesWaiting: 0,
  failuresWaiting: 0,
  readyForCutover: false,
  autoApplied: 0,
  sharingOpen: 0,
});
const PASSED: CheckFacts = { state: 'passed', at: '2026-10-02T09:05:00.000Z' };
const NOT_RUN: CheckFacts = { state: 'not_run' };
const READ = { queues: false, check: false, lifecycle: false };
const ANNA: StepsRow = { id: 'm1', status: 'active', label: 'Anna mail', domains: ['email'] };

function drawn(
  locale: 'en' | 'nl',
  readBack: ReadBackFacts | undefined,
  { check = PASSED, migrations = [ANNA] }: { check?: CheckFacts; migrations?: StepsRow[] } = {},
) {
  window.localStorage.setItem('ownpace.locale', locale);
  render(
    <LocaleProvider>
      <MemoryRouter>
        <CutoverSteps
          migrations={migrations}
          attention={new Map(migrations.map((m) => [m.id, quiet(m.id)]))}
          checks={new Map(migrations.map((m): [string, CheckFacts] => [m.id, check]))}
          readBacks={readBack === undefined ? new Map() : new Map(migrations.map((m) => [m.id, readBack]))}
          pending={READ}
        />
      </MemoryRouter>
    </LocaleProvider>,
  );
  return document.querySelector('[data-step="confirmed"]') as HTMLElement;
}

afterEach(() => window.localStorage.removeItem('ownpace.locale'));

describe('Confirmed, once the check passed and nothing was read back', () => {
  it.each([
    ['nl', 'Niet nodig om over te stappen. Duurt uren.', 'Kan, hoeft niet', /Klaar/],
    ['en', 'Not needed to switch. Takes hours.', 'Optional', /Done|Ready to read/],
  ] as const)('says that it may be done and need not be, and never that it is done (%s)', (locale, line, word, done) => {
    const row = drawn(locale, { state: 'not_run' });
    expect(row.textContent).toContain(line);
    expect(row.textContent).toContain(word);
    expect(row.textContent).not.toMatch(done);
  });

  it('says the same where the server did not say whether one was read back', () => {
    const row = drawn('nl', undefined);
    expect(row.textContent).toContain('Niet nodig om over te stappen. Duurt uren.');
    expect(row.textContent).toContain('Kan, hoeft niet');
    expect(row.textContent).not.toMatch(/Klaar/);
  });

  it('is quiet: the grey of a step that asks for nothing, not the amber of one that waits', () => {
    const row = drawn('nl', { state: 'not_run' });
    const pill = [...row.querySelectorAll('span')].find((s) => s.textContent === 'Kan, hoeft niet')!;
    expect(pill.className).toContain('bg-gray-100');
    expect(pill.className).not.toContain('amber');
  });
});

describe('Confirmed, while a read-back runs or after one stopped', () => {
  it.each([
    ['nl', 'Wordt nu teruggelezen'],
    ['en', 'Being read back now'],
  ] as const)('says that one runs now (%s)', (locale, line) => {
    const row = drawn(locale, { state: 'running' });
    expect(row.textContent).toContain(line);
    expect(row.textContent).not.toMatch(/Klaar|Done/);
  });

  it.each([
    ['nl', 'Het laatste teruglezen is niet afgemaakt', 'Kan, hoeft niet'],
    ['en', 'The last read-back did not finish', 'Optional'],
  ] as const)('says that the last one did not finish, and is still optional (%s)', (locale, line, word) => {
    const row = drawn(locale, { state: 'unfinished' });
    expect(row.textContent).toContain(line);
    expect(row.textContent).toContain(word);
    expect(row.textContent).not.toMatch(/Klaar|Done/);
  });
});

describe('Confirmed, once it was read back', () => {
  it.each([
    ['nl', /Teruggelezen .*geleden/, 'Klaar'],
    ['en', /Read back .*ago/, 'Done'],
  ] as const)('says that it was, when, and that it is done (%s)', (locale, line, word) => {
    const row = drawn(locale, { state: 'done', at: new Date(Date.now() - 2 * 3_600_000).toISOString() });
    expect(row.textContent).toMatch(line);
    expect(row.textContent).toContain(word);
    expect(row.textContent).not.toMatch(/Kan, hoeft niet|Optional/);
  });

  it('of a person’s two, says it without a moment', () => {
    const two: StepsRow[] = [ANNA, { id: 'm2', status: 'active', label: 'Anna files', domains: ['file'] }];
    const row = drawn('nl', { state: 'done', at: '2026-10-02T13:30:00.000Z' }, { migrations: two });
    expect(row.textContent).toContain('Teruggelezen');
    expect(row.textContent).not.toMatch(/geleden/);
    expect(row.textContent).toContain('Klaar');
  });
});

describe('Confirmed, before the check passed', () => {
  it('still comes after the check, whatever was read back', () => {
    const row = drawn('nl', { state: 'done', at: '2026-10-02T13:30:00.000Z' }, { check: NOT_RUN });
    expect(row.textContent).toContain('Na de verificatie');
    expect(row.textContent).toContain('Nog niet');
    expect(row.textContent).not.toMatch(/Klaar|Kan, hoeft niet/);
  });
});
