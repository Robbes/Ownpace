// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A YEAR WITHOUT A CONFIRMATION (terms §8, *We do not bill beyond twelve months
 * without your explicit confirmation*; workplan 0189 T21; the owner,
 * 2026-12-30), the two mails' words in both languages. When they go is the
 * morning job's (`a-year-nobody-confirmed`, worker), and the rule is the
 * managed edition's (`twelve-months.unit.test.ts`).
 *
 * What the first has to say, a month and a week before: which migration, on
 * which day it stops and why, what each answer does, and that what was copied
 * stays. And the second, on the day: that it stopped, that nothing was lost, and
 * how to go on, which differs for one that had been switched over.
 */

import { describe, expect, it } from 'vitest';
import { renderEvent, type NotificationEvent } from './notifications.ts';

type Stops = Extract<NotificationEvent, { kind: 'stops_unless_confirmed' }>;
type Stopped = Extract<NotificationEvent, { kind: 'stopped_unconfirmed' }>;

const STOPS: Stops = {
  kind: 'stops_unless_confirmed',
  migrations: [{ mapping: { id: 'a1', name: 'Gmail naar Soverin' }, person: 'Anna', confirmed: '15 maart 2027' }],
  stops: '1 maart 2028',
  plan: 'Klein',
  url: 'https://app.example.org/mappings/a1',
};
const STOPPED: Stopped = {
  kind: 'stopped_unconfirmed',
  migrations: [{ mapping: { id: 'a1', name: 'Gmail naar Soverin' }, person: 'Anna' }],
  stopped: '1 maart 2028',
  url: 'https://app.example.org/mappings/a1',
};

describe('before it stops', () => {
  it('says the day in the subject, why, what each answer does, and what happens without one', () => {
    expect(renderEvent(STOPS, 'nl')).toEqual({
      subject: 'Ownpace — de migratie van Anna stopt op 1 maart 2028',
      body: [
        'Deze migratie stopt op 1 maart 2028, tenzij u voor Houden kiest. We rekenen niet langer dan twaalf maanden zonder dat u dat bevestigt.',
        '',
        'Migratie: Gmail naar Soverin',
        '  - Persoon: Anna',
        '  - Voor het laatst bevestigd op 15 maart 2027.',
        '',
        'U antwoordt met één klik op de pagina van de migratie in de app.',
        'https://app.example.org/mappings/a1',
        '',
        'Met Houden verandert er niets. U bevestigt dat de migratie meetelt voor uw pakket, deze maand Klein.',
        '',
        'Na Afronden wordt er niets meer gekopieerd. Wat gekopieerd is, blijft staan. De app helpt u er stap voor stap bij.',
        '',
        'Antwoordt u niet, dan wordt er vanaf 1 maart 2028 niets meer gekopieerd, en telt de migratie niet meer mee. Wat gekopieerd is, blijft staan, en u kunt later verdergaan.',
      ].join('\n'),
    });
  });

  it('says the same in English', () => {
    expect(renderEvent({ ...STOPS, stops: '1 March 2028', plan: 'Small' }, 'en')).toEqual({
      subject: "Ownpace — Anna's migration stops on 1 March 2028",
      body: [
        'This migration stops on 1 March 2028, unless you choose Keep. We do not bill longer than twelve months unless you confirm it.',
        '',
        'Migration: Gmail naar Soverin',
        '  - Person: Anna',
        '  - Last confirmed on 15 maart 2027.',
        '',
        'You answer with one click on the migration’s page in the app.',
        'https://app.example.org/mappings/a1',
        '',
        'With Keep nothing changes. You confirm that the migration counts for your plan, Small this month.',
        '',
        'After Finish nothing is copied any more. What was copied stays. The app takes you through it step by step.',
        '',
        'If you do not answer, nothing is copied from 1 March 2028, and the migration no longer counts. What was copied stays, and you can go on later.',
      ].join('\n'),
    });
  });

  it('names several in one mail, and nobody where it is nobody’s', () => {
    const several = renderEvent(
      {
        ...STOPS,
        migrations: [...STOPS.migrations, { mapping: { id: 'b2', name: null }, confirmed: '2 april 2027' }],
        url: 'https://app.example.org/decisions',
      },
      'nl',
    );
    expect(several.subject).toBe('Ownpace — deze migraties stoppen op 1 maart 2028');
    expect(several.body.split('\n')).toEqual(
      expect.arrayContaining([
        'Deze migraties stoppen op 1 maart 2028, tenzij u voor Houden kiest. We rekenen niet langer dan twaalf maanden zonder dat u dat bevestigt.',
        'Migratie: b2',
        '  - Voor het laatst bevestigd op 2 april 2027.',
        'U antwoordt per migratie met één klik, in de app onder Wacht op u.',
        'Met Houden verandert er niets. U bevestigt dat de migratie meetelt voor uw pakket, deze maand Klein.',
        'Antwoordt u niet, dan wordt er vanaf 1 maart 2028 niets meer gekopieerd, en tellen ze niet meer mee. Wat gekopieerd is, blijft staan, en u kunt later verdergaan.',
      ]),
    );
    const { person: _nobody, ...rest } = STOPS.migrations[0]!;
    expect(renderEvent({ ...STOPS, migrations: [rest] }, 'nl').subject).toBe('Ownpace — een migratie stopt op 1 maart 2028');
    expect(renderEvent({ ...STOPS, migrations: [rest] }, 'en').subject).toBe('Ownpace — a migration stops on 1 maart 2028');
  });
});

describe('on the day', () => {
  it('says that it stopped and why, that nothing was lost, and how to go on', () => {
    expect(renderEvent(STOPPED, 'nl')).toEqual({
      subject: 'Ownpace — de migratie van Anna is gestopt',
      body: [
        'Deze migratie is gestopt op 1 maart 2028. U hebt twaalf maanden niet bevestigd dat u door wilt gaan, en langer rekenen we niet.',
        '',
        'Migratie: Gmail naar Soverin',
        '  - Persoon: Anna',
        '  - Verdergaan: kies Controleer en start op de pagina van de migratie.',
        '',
        'Wat gekopieerd is, blijft staan. Gaat u verder, dan wordt ook gekopieerd wat er sindsdien bij kwam.',
        'https://app.example.org/mappings/a1',
        '',
        'Wilt u niet verder, dan hoeft u niets te doen. De migratie telt niet meer mee voor uw pakket.',
      ].join('\n'),
    });
  });

  it('says the same in English, and for one that was switched over where that copying is taken up again', () => {
    expect(
      renderEvent({ ...STOPPED, stopped: '1 March 2028', migrations: [{ ...STOPPED.migrations[0]!, afterTheSwitch: true }] }, 'en'),
    ).toEqual({
      subject: "Ownpace — Anna's migration has stopped",
      body: [
        'This migration stopped on 1 March 2028. For twelve months you did not confirm that you want to go on, and we do not bill longer than that.',
        '',
        'Migration: Gmail naar Soverin',
        '  - Person: Anna',
        '  - To go on: choose Keep copying on its Finish page.',
        '',
        'What was copied stays. If you go on, what arrived since is copied too.',
        'https://app.example.org/mappings/a1',
        '',
        'If you do not want to go on, there is nothing to do. The migration no longer counts for your plan.',
      ].join('\n'),
    });
  });

  it('names several in one mail', () => {
    const { subject, body } = renderEvent(
      { ...STOPPED, migrations: [...STOPPED.migrations, { mapping: { id: 'b2', name: 'Gedeelde agenda' }, afterTheSwitch: true }] },
      'nl',
    );
    expect(subject).toBe('Ownpace — deze migraties zijn gestopt');
    expect(body.split('\n')).toEqual(
      expect.arrayContaining([
        'Deze migraties zijn gestopt op 1 maart 2028. U hebt twaalf maanden niet bevestigd dat u door wilt gaan, en langer rekenen we niet.',
        'Migratie: Gedeelde agenda',
        '  - Verdergaan: kies Blijven kopiëren op de pagina Afronden.',
        'Wilt u niet verder, dan hoeft u niets te doen. Ze tellen niet meer mee voor uw pakket.',
      ]),
    );
  });
});
