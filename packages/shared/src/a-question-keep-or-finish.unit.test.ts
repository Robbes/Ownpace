// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * KEEP IT, OR FINISH IT? (terms §8; workplan 0189 T21; the owner, 2026-12-30),
 * the mail's words in both languages. When it goes and to whom is the morning
 * job's (`a-question-asked-every-month`, worker), and on which migrations it
 * stands is the managed edition's rule (`keep-or-finish.unit.test.ts`).
 *
 * What the mail has to say, whoever reads it:
 *
 *  - the question itself, first: which migration, whose, and since when
 *    nothing happens in it;
 *  - where it is answered, and that one click does it;
 *  - what each answer does, and that no answer changes nothing;
 *  - what comes before *Finish* where the app refuses it still: a paused
 *    migration runs first, and one of the last 90 days copies everything first;
 *  - what it counts for where the month costs something, with that *Keep* is
 *    the confirmation terms §8 speak of; and that it costs nothing where it
 *    does not. A price is never named where none is paid.
 */

import { describe, expect, it } from 'vitest';
import { renderEvent, summariseQueues, wantsAttention, type NotificationEvent, type NotificationLocale } from './notifications.ts';

type Asked = Extract<NotificationEvent, { kind: 'keep_or_finish' }>;

const ONE: Asked = {
  kind: 'keep_or_finish',
  migrations: [
    { mapping: { id: 'a1', name: 'Gmail naar Soverin' }, person: 'Anna', why: 'copied', since: '28 november 2026' },
  ],
  url: 'https://app.example.org/mappings/a1',
};
const FOUR: Asked = {
  kind: 'keep_or_finish',
  migrations: [
    { ...ONE.migrations[0]!, nowDaily: true },
    { mapping: { id: 'b2', name: 'Drive naar Nextcloud' }, why: 'recent_copied', since: '1 november 2026' },
    { mapping: { id: 'c3', name: 'Gedeelde agenda' }, person: 'Bram', why: 'kept_copying', since: '2 september 2026' },
    { mapping: { id: 'd4', name: null }, why: 'paused', since: '12 oktober 2026' },
  ],
  plan: 'Klein',
  url: 'https://app.example.org/decisions',
};
const mail = (event: Asked, locale: NotificationLocale) => renderEvent(event, locale);

describe('one migration', () => {
  it('is named with whose it is, in the subject and in the mail, and costs nothing where no plan is named', () => {
    expect(mail(ONE, 'nl')).toEqual({
      subject: 'Ownpace — de migratie van Anna houden of afronden?',
      body: [
        'Wilt u deze migratie houden of afronden?',
        '',
        'Migratie: Gmail naar Soverin',
        '  - Persoon: Anna',
        '  - Alles is gekopieerd sinds 28 november 2026.',
        '',
        'U antwoordt met één klik op de pagina van de migratie in de app.',
        'https://app.example.org/mappings/a1',
        '',
        'Met Houden verandert er niets. We vragen het dan over drie maanden opnieuw.',
        '',
        'Na Afronden wordt er niets meer gekopieerd. Wat gekopieerd is, blijft staan. De app helpt u er stap voor stap bij.',
        '',
        'Dit kost u niets. We vragen het omdat de laatste stap van u is.',
        '',
        'Antwoordt u niet, dan verandert er niets, en vragen we het over een maand opnieuw.',
      ].join('\n'),
    });
  });

  it('says the same in English', () => {
    expect(mail(ONE, 'en')).toEqual({
      subject: "Ownpace — keep Anna's migration, or finish it?",
      body: [
        'Do you want to keep this migration, or finish it?',
        '',
        'Migration: Gmail naar Soverin',
        '  - Person: Anna',
        '  - Everything has been copied since 28 november 2026.',
        '',
        'You answer with one click on the migration’s page in the app.',
        'https://app.example.org/mappings/a1',
        '',
        'With Keep nothing changes. We then ask again in three months.',
        '',
        'After Finish nothing is copied any more. What was copied stays. The app takes you through it step by step.',
        '',
        'This costs you nothing. We ask because the last step is yours.',
        '',
        'If you do not answer, nothing changes, and we ask again in a month.',
      ].join('\n'),
    });
  });

  it('says nobody’s name where it is nobody’s, and stands without an address', () => {
    const { person: _nobody, ...rest } = ONE.migrations[0]!;
    const { url: _none, ...without } = ONE;
    const said = mail({ ...without, migrations: [rest] }, 'nl');
    expect(said.subject).toBe('Ownpace — een migratie houden of afronden?');
    expect(said.body).not.toContain('Persoon');
    expect(said.body).not.toContain('http');
  });
});

describe('several migrations', () => {
  it('are one mail: each with why nothing is left to do, and the plan they count for', () => {
    expect(mail(FOUR, 'nl')).toEqual({
      subject: 'Ownpace — deze migraties houden of afronden?',
      body: [
        'Wilt u deze migraties houden of afronden?',
        '',
        'Migratie: Gmail naar Soverin',
        '  - Persoon: Anna',
        '  - Alles is gekopieerd sinds 28 november 2026.',
        '  - We kijken hier nu één keer per dag naar wijzigingen.',
        '',
        'Migratie: Drive naar Nextcloud',
        '  - De laatste 90 dagen zijn gekopieerd sinds 1 november 2026. Wat ouder is, wacht tot u Alles kopiëren kiest.',
        '  - Voor afronden kiest u eerst Alles kopiëren.',
        '',
        'Migratie: Gedeelde agenda',
        '  - Persoon: Bram',
        '  - U hebt op 2 september 2026 gekozen voor Blijven kopiëren.',
        '',
        'Migratie: d4',
        '  - Gepauzeerd sinds 12 oktober 2026. Er wordt niets gekopieerd, en de migratie houdt haar plek.',
        '  - Voor afronden kiest u eerst Controleer en start.',
        '',
        'U antwoordt per migratie met één klik, in de app onder Wacht op u.',
        'https://app.example.org/decisions',
        '',
        'Met Houden verandert er niets. We vragen het dan over drie maanden opnieuw.',
        '',
        'Na Afronden wordt er niets meer gekopieerd. Wat gekopieerd is, blijft staan. De app helpt u er stap voor stap bij.',
        '',
        'Tot u ze afrondt, tellen ze mee voor uw pakket, deze maand Klein. Met Houden bevestigt u dat.',
        '',
        'Antwoordt u niet, dan verandert er niets, en vragen we het over een maand opnieuw.',
      ].join('\n'),
    });
  });

  it('say the same in English', () => {
    const { subject, body } = mail({ ...FOUR, plan: 'Small' }, 'en');
    expect(subject).toBe('Ownpace — keep these migrations, or finish them?');
    expect(body.split('\n')).toEqual(
      expect.arrayContaining([
        'Do you want to keep these migrations, or finish them?',
        '  - We now look for changes here once a day.',
        '  - The last 90 days have been copied since 1 november 2026. What is older waits until you choose Copy everything.',
        '  - To finish it, choose Copy everything first.',
        '  - You chose Keep copying on 2 september 2026.',
        '  - Paused since 12 oktober 2026. Nothing is copied, and the migration keeps its place.',
        '  - To finish it, choose Review and start first.',
        'You answer with one click for each, in the app under Needs you.',
        'Until you finish them, they count for your plan, Small this month. With Keep you confirm that.',
      ]),
    );
  });
});

describe('what the summary does with it', () => {
  it('carries it to the screens, and sends no summary for it: it has a mail of its own', () => {
    const question = { why: 'copied', since: '2026-11-28T10:00:00.000Z' } as const;
    const one = summariseQueues(
      { id: 'a1', name: 'Gmail naar Soverin' },
      { deletions: [], moves: [], failures: [], pendingDecisions: 0, status: 'active', keepOrFinish: question, blindSpots: [] },
    );
    expect(one.keepOrFinish).toEqual(question);
    expect(wantsAttention(one)).toBe(false);
  });
});
