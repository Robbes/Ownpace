// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A STEP LIST THAT SAYS WHAT IS TRUE OF THESE MIGRATIONS (UX sweep, 2026-10-17).
 *
 * The seven steps before a switch (`CutoverSteps`, 0154 T4) said the same
 * words whatever the migrations were:
 *
 * - Finish said *Switch mail delivery, then end* of a Dropbox, a Box, or a
 *   calendar-and-contacts migration, whose Finish page has no mail step;
 * - a migration kept in step after its switch read *Not yet* at Finish, as if
 *   it had started over;
 * - a person's queue steps listed every migration under every step, most of
 *   them as *(0)*, a link to no work.
 *
 * The owner's sentence stays for every migration that carries mail, and for
 * any whose data types are not known.
 */
import { render, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, it, expect } from 'vitest';
import type { CheckFacts, MappingAttention } from '@openmig/shared';
import { CutoverSteps, type StepsRow } from './CutoverSteps.tsx';
import { LocaleProvider } from '../i18n/index.tsx';

const quiet = (mappingId: string, over: Partial<MappingAttention> = {}): MappingAttention => ({
  mappingId,
  pendingDecisions: 0,
  deletionsWaiting: 0,
  movesWaiting: 0,
  failuresWaiting: 0,
  readyForCutover: false,
  autoApplied: 0,
  sharingOpen: 0,
  ...over,
});
const NOT_RUN: CheckFacts = { state: 'not_run' };
const READ = { queues: false, check: false, lifecycle: false };
/** The progress read's word that nothing of these was read back yet. */
const noneReadBack = (ids: readonly string[]) => new Map(ids.map((id): [string, boolean] => [id, false]));

function drawn(migrations: StepsRow[], attention: MappingAttention[] = migrations.map((m) => quiet(m.id))) {
  render(
    <MemoryRouter>
      <CutoverSteps
        migrations={migrations}
        attention={new Map(attention.map((a) => [a.mappingId, a]))}
        checks={new Map(migrations.map((m): [string, CheckFacts] => [m.id, NOT_RUN]))}
        readBacks={noneReadBack(migrations.map((m) => m.id))}
        pending={READ}
      />
    </MemoryRouter>,
  );
}
const step = (key: string) => document.querySelector(`[data-step="${key}"]`) as HTMLElement;

// 2026-12-23: a finished migration showed *None* and *Done* on every queue.
describe('a finished migration', () => {
  it.each([
    ['en', 'No longer reported: this migration is finished', 'Needs you', '3 to go through'],
    ['nl', 'Wordt niet meer gemeld: deze migratie is afgerond', 'Wacht op u', '3 om door te lopen'],
  ] as const)('says its queues no longer report, and asks for its sharing (%s)', (locale, closed, needsYou, rows) => {
    window.localStorage.setItem('ownpace.locale', locale);
    try {
      render(
        <LocaleProvider>
          <MemoryRouter>
            <CutoverSteps
              migrations={[{ id: 'm1', status: 'done', label: 'Anna files', domains: ['file'] }]}
              attention={new Map([['m1', quiet('m1', { finished: true, sharingOpen: 3 })]])}
              checks={new Map([['m1', NOT_RUN]])}
              readBacks={noneReadBack(['m1'])}
              pending={READ}
            />
          </MemoryRouter>
        </LocaleProvider>,
      );
      for (const key of ['deletions', 'moves', 'failures']) {
        expect(step(key).textContent, key).toContain(closed);
        expect(step(key).textContent, key).not.toMatch(/None|Done|Geen|Klaar/);
      }
      expect(step('sharing').textContent).toContain(rows);
      expect(step('sharing').textContent).toContain(needsYou);
    } finally {
      window.localStorage.removeItem('ownpace.locale');
    }
  });

  it.each([
    ['en', 'No longer reported: these migrations are finished'],
    ['nl', 'Wordt niet meer gemeld: deze migraties zijn afgerond'],
  ] as const)('says it of several as of several (%s)', (locale, closed) => {
    window.localStorage.setItem('ownpace.locale', locale);
    try {
      render(
        <LocaleProvider>
          <MemoryRouter>
            <CutoverSteps
              migrations={['m1', 'm2'].map((id) => ({ id, status: 'done', label: id, domains: ['file'] }))}
              attention={new Map(['m1', 'm2'].map((id) => [id, quiet(id, { finished: true })]))}
              checks={new Map()}
              readBacks={new Map()}
              pending={READ}
            />
          </MemoryRouter>
        </LocaleProvider>,
      );
      expect(step('failures').textContent).toContain(closed);
    } finally {
      window.localStorage.removeItem('ownpace.locale');
    }
  });

  it('is not listed under a queue it no longer reports, beside one that does', () => {
    drawn(
      [
        { id: 'm1', status: 'done', label: 'Anna files' },
        { id: 'm2', status: 'active', label: 'Anna mail' },
      ],
      [quiet('m1', { finished: true, sharingOpen: 1 }), quiet('m2', { deletionsWaiting: 2 })],
    );
    expect(step('deletions').textContent).toContain('Anna mail (2)');
    expect(step('deletions').textContent).not.toContain('Anna files');
  });
});

describe('Finish, in words that fit the migrations', () => {
  it('says the switch to the new account for migrations that move no mail', () => {
    drawn([
      { id: 'm-files', status: 'active', label: 'Anna files', domains: ['file'] },
      { id: 'm-cal', status: 'active', label: 'Anna calendar', domains: ['calendar', 'contact'] },
    ]);
    expect(step('finish').textContent).toContain('Switch to the new account, then end');
    expect(step('finish').textContent).not.toContain('mail delivery');
  });

  it('keeps the mail’s switch where one of them carries mail', () => {
    drawn([
      { id: 'm-files', status: 'active', label: 'Anna files', domains: ['file'] },
      { id: 'm-mail', status: 'active', label: 'Anna mail', domains: ['email', 'calendar'] },
    ]);
    expect(step('finish').textContent).toContain('Switch mail delivery, then end');
  });

  it('keeps the mail’s switch where the data types are not known', () => {
    drawn([{ id: 'm1', status: 'active', label: 'Acme' }]);
    expect(step('finish').textContent).toContain('Switch mail delivery, then end');
  });

  it('says it in Dutch too', () => {
    window.localStorage.setItem('ownpace.locale', 'nl');
    try {
      render(
        <LocaleProvider>
          <MemoryRouter>
            <CutoverSteps
              migrations={[
                { id: 'm-files', status: 'active', label: 'Bestanden', domains: ['file'] },
                { id: 'm-box', status: 'continuous', label: 'Box', domains: ['file'] },
              ]}
              attention={new Map([['m-files', quiet('m-files')], ['m-box', quiet('m-box')]])}
              checks={new Map([['m-files', NOT_RUN]])}
              readBacks={noneReadBack(['m-files', 'm-box'])}
              pending={READ}
            />
          </MemoryRouter>
        </LocaleProvider>,
      );
      expect(step('finish').textContent).toContain('Stap over op het nieuwe account, en rond dan af');
    } finally {
      window.localStorage.removeItem('ownpace.locale');
    }
  });
});

/** Only the last 90 days (workplan 0170, D8): no switch before Copy everything. */
describe('Finish, of a person with a migration of only the last 90 days', () => {
  const recent: StepsRow = { id: 'm-mail', status: 'active', label: 'Anna mail', domains: ['email'], stages: ['kept_in_step'], recentOnly: true };
  const files: StepsRow = { id: 'm-files', status: 'active', label: 'Anna files', domains: ['file'], stages: ['copying'] };

  it('says what comes first, beside one that is still copying', () => {
    drawn([recent, files]);
    expect(step('finish').textContent).toContain('After Copy everything');
    expect(step('finish').textContent).toContain('Not yet');
  });

  it('is about the one that is ready, where another is', () => {
    render(
      <MemoryRouter>
        <CutoverSteps
          migrations={[recent, { ...files, stages: ['ready_to_switch'] }]}
          attention={new Map([recent, files].map((m) => [m.id, quiet(m.id)]))}
          checks={new Map([recent, files].map((m): [string, CheckFacts] => [m.id, { state: 'passed', at: '2026-10-01T09:05:00.000Z' }]))}
          readBacks={noneReadBack(['m-mail', 'm-files'])}
          pending={READ}
        />
      </MemoryRouter>,
    );
    expect(step('finish').textContent).toContain('Needs you');
    expect(step('finish').textContent).not.toContain('After Copy everything');
  });

  it('asks for nothing more of one that finished with its last 90 days', () => {
    drawn([{ ...recent, status: 'done', stages: ['done'] }, files]);
    expect(step('finish').textContent).not.toContain('After Copy everything');
  });
});

describe('a migration kept in step after its switch', () => {
  it('reads as switched and kept in step, not as one that has to start again', () => {
    drawn([{ id: 'm-box', status: 'continuous', label: 'Box', domains: ['file'] }]);
    expect(step('finish').textContent).toContain('Switched, and kept in step');
    expect(step('finish').textContent).toContain('Done');
    expect(step('check').textContent).toContain('Passed');
    expect(step('check').textContent).not.toContain('Not run yet');
  });

  it('says Finished once every one is done and none is kept in step', () => {
    drawn([{ id: 'm1', status: 'done', label: 'Acme', domains: ['email'] }]);
    expect(step('finish').textContent).toContain('Finished');
    expect(step('finish').textContent).not.toContain('kept in step');
  });
});

describe('a queue’s step, of a person’s several migrations', () => {
  const two: StepsRow[] = [
    { id: 'm-mail', status: 'active', label: 'Anna mail', domains: ['email'] },
    { id: 'm-files', status: 'active', label: 'Anna files', domains: ['file'] },
  ];
  const names = (key: string) => within(step(key)).queryAllByRole('link').map((a) => a.textContent);

  it('lists only the migrations with work in it', () => {
    drawn(two, [quiet('m-mail', { deletionsWaiting: 2 }), quiet('m-files')]);
    expect(names('deletions')).toEqual(['Anna mail (2)']);
    // Nothing in it anywhere: the count says None, and no link points at nothing.
    expect(step('moves').textContent).toContain('None');
    expect(names('moves')).toEqual([]);
    expect(step('moves').querySelector('ul')).toBeNull();
    // Not a queue: every migration, each to its own page.
    expect(names('check')).toEqual(['Anna mail', 'Anna files']);
    expect(names('finish')).toEqual(['Anna mail', 'Anna files']);
  });

  /** Hard rule 9: a count that could not be read is not none. */
  it('keeps the link of a migration whose count could not be read', () => {
    drawn(two, [quiet('m-mail'), quiet('m-files', { blindSpots: ['the deletions queue: timeout'] })]);
    expect(names('deletions')).toEqual(['Anna files (could not be read)']);
  });

  it('lists every migration while the count is still being read', () => {
    render(
      <MemoryRouter>
        <CutoverSteps migrations={two} attention={undefined} checks={undefined} readBacks={undefined} pending={{ ...READ, queues: true }} />
      </MemoryRouter>,
    );
    expect(names('failures')).toEqual(['Anna mail', 'Anna files']);
  });

  it('a migration that never ran: its empty queues are not yet done', () => {
    drawn([{ id: 'm1', status: 'paused', label: 'Acme', stages: ['not_started'], domains: ['email'] }]);
    for (const key of ['deletions', 'moves', 'failures']) {
      expect(step(key).textContent, key).toContain('None');
      expect(step(key).textContent, key).toContain('Not yet');
      expect(step(key).textContent, key).not.toContain('Done');
    }
  });
});

/**
 * TWO STEPS THAT SAY WHAT IS TRUE (workplan 0189 T1, F22; the owner,
 * 2026-12-29): sharing asks for its list before the switch and for its shares
 * right after it (ADR-0032), and *Confirmed* is a choice until something was
 * read back.
 */
describe.each([
  [
    'en',
    {
      sharing: 'Who could reach what you shared. Note it before you switch. Share it again at the new provider afterwards.',
      noList: 'No list yet',
      waits: '3 for after the switch',
      notYet: 'Not yet',
      open: '3 to go through',
      needsYou: 'Needs you',
      optional: 'Optional',
      why: 'Not needed to switch. Takes hours.',
      done: 'Done',
      ready: 'Ready to read',
    },
  ],
  [
    'nl',
    {
      sharing: "Wie bij uw gedeelde mappen en agenda's kon. Noteer het voordat u overstapt. Deel het daarna opnieuw bij de nieuwe aanbieder.",
      noList: 'Nog geen lijst',
      waits: '3 voor na de overstap',
      notYet: 'Nog niet',
      open: '3 om door te lopen',
      needsYou: 'Wacht op u',
      optional: 'Kan, hoeft niet',
      why: 'Niet nodig om over te stappen. Duurt uren.',
      done: 'Klaar',
      ready: 'Klaar om te lezen',
    },
  ],
] as const)('Sharing and Confirmed on the list (%s)', (locale, says) => {
  beforeEach(() => window.localStorage.setItem('ownpace.locale', locale));
  afterEach(() => window.localStorage.removeItem('ownpace.locale'));

  const one: StepsRow = { id: 'm1', status: 'active', label: 'Anna files', domains: ['file'], stages: ['kept_in_step'] };
  const draw = (sharing: Partial<MappingAttention>, readBack: boolean, migrations: StepsRow[] = [one]) =>
    render(
      <LocaleProvider>
        <MemoryRouter>
          <CutoverSteps
            migrations={migrations}
            attention={new Map(migrations.map((m) => [m.id, quiet(m.id, sharing)]))}
            checks={new Map(migrations.map((m): [string, CheckFacts] => [m.id, { state: 'passed', at: '2026-10-01T09:05:00.000Z' }]))}
            readBacks={new Map(migrations.map((m) => [m.id, readBack]))}
            pending={READ}
          />
        </MemoryRouter>
      </LocaleProvider>,
    );
  /** The state's own word, as its chip shows it. */
  const chip = (key: string) => step(key).querySelector('.rounded-full');

  it('lets a list wait for the switch, in grey, and says to note it before and share after', () => {
    draw({ sharingOpen: 3 }, false);
    expect(step('sharing').textContent).toContain(says.sharing);
    expect(step('sharing').textContent).toContain(says.waits);
    expect(step('sharing').textContent).not.toContain(says.open);
    expect(chip('sharing')!.textContent).toBe(says.notYet);
    expect(chip('sharing')!.className).toContain('bg-gray-100');
  });

  it('asks for the shares from the switch on, in amber', () => {
    draw({ sharingOpen: 3 }, false, [{ ...one, status: 'cutover', stages: ['switching'] }]);
    expect(step('sharing').textContent).toContain(says.open);
    expect(chip('sharing')!.textContent).toBe(says.needsYou);
    expect(chip('sharing')!.className).toContain('bg-amber-100');
  });

  it('asks for the list where there is none, and never says it is done', () => {
    draw({ sharingListEmpty: true }, false);
    expect(step('sharing').textContent).toContain(says.noList);
    expect(chip('sharing')!.textContent).toBe(says.needsYou);
  });

  it('names each migration that has no list yet, with no number', () => {
    draw({ sharingListEmpty: true }, false, [one, { ...one, id: 'm2', label: 'Anna mail' }]);
    expect(within(step('sharing')).getAllByRole('link').map((a) => a.textContent)).toEqual(['Anna files', 'Anna mail']);
  });

  it('says Confirmed is a choice, in grey, until a read-back has finished', () => {
    draw({}, false);
    expect(chip('confirmed')!.textContent).toBe(says.optional);
    expect(chip('confirmed')!.className).toContain('bg-gray-100');
    expect(step('confirmed').textContent).toContain(says.why);
    expect(step('confirmed').textContent).not.toContain(says.ready);
  });

  it('says it is done and ready to read after one', () => {
    draw({}, true);
    expect(chip('confirmed')!.textContent).toBe(says.done);
    expect(step('confirmed').textContent).toContain(says.ready);
    expect(step('confirmed').textContent).not.toContain(says.why);
  });
});
