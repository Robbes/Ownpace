// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MIGRATION IS FINISHED, AND A MAIL SAYS SO (workplan 0189 T22, finding F34;
 * the owner, 2026-12-29: *"ok, in that order"*, to three new mails, this one
 * first).
 *
 * The managed service told nobody. Its app says it on the Finish page, to
 * whoever pressed the last *End*, and a family's move runs over weeks and more
 * than one reader. What the mail has to say is what somebody asks at that
 * moment: whose, whether anything is missing, and what they may do with the old
 * account now.
 *
 * Both editions send this event, and in the same words. An appliance knows
 * neither whose migration it is nor an address for its app, and its mail says
 * the rest.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderEvent, type NotificationEvent } from './notifications.ts';

const PAGE = 'https://app.example.test/mappings/0b6f/finish';

/** Anna's, everything in the new account, and the only migration of hers. */
const anna = {
  kind: 'migration_finished',
  mapping: { id: '0b6f', name: 'Gmail to Soverin' },
  person: 'Anna',
  url: PAGE,
} as const satisfies NotificationEvent;

/** What the web app writes for a key, English and then Dutch. */
function inTheApp(file: string, key: string): string[] {
  const strings = readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'apps', 'web', 'src', 'i18n', 'strings', file),
    'utf8',
  );
  return [...strings.matchAll(new RegExp(`'${key.replaceAll('.', '\\.')}':\\s+'([^']+)'`, 'g'))].map((m) => m[1]!);
}

describe('a migration is finished (0189 T22)', () => {
  it('says whose it is, what became of the copy, and what not to do yet: in English', () => {
    expect(renderEvent(anna, 'en')).toEqual({
      subject: "Ownpace — Anna's migration is finished",
      body: [
        'Migration: Gmail to Soverin',
        'Person: Anna',
        '',
        'This migration is finished. Nothing is copied any more. What was copied stays in the new account. Ownpace deleted nothing in the old one.',
        '',
        'Do not close the old account yet. Wait until you are sure that nothing is missing.',
        '',
        'On the Finish page of this migration you find the report, and what is left for you to do.',
        PAGE,
      ].join('\n'),
    });
  });

  it('and in Dutch', () => {
    expect(renderEvent(anna, 'nl')).toEqual({
      subject: 'Ownpace — de migratie van Anna is afgerond',
      body: [
        'Migratie: Gmail to Soverin',
        'Persoon: Anna',
        '',
        'Deze migratie is afgerond. Er wordt niets meer gekopieerd. Wat gekopieerd is, blijft in het nieuwe account staan. Ownpace heeft in het oude account niets verwijderd.',
        '',
        'Zeg het oude account nog niet op. Wacht tot u zeker weet dat er niets ontbreekt.',
        '',
        'Op de pagina Afronden van deze migratie vindt u het rapport, en wat u zelf nog kunt doen.',
        PAGE,
      ].join('\n'),
    });
  });

  it('says how much was not copied, before what it says of the old account', () => {
    const some = (notCopied: number) => ({ ...anna, notCopied }) as const;
    const en = renderEvent(some(1204), 'en').body;
    expect(en).toContain('\n\n1,204 items were not copied. The report says which ones, and why.\n\n');
    expect(en.indexOf('1,204 items')).toBeLessThan(en.indexOf('Do not close the old account'));
    expect(renderEvent(some(1204), 'nl').body).toContain(
      '\n\n1.204 items zijn niet gekopieerd. In het rapport staat welke, en waarom.\n\n',
    );
    // One is said as one (small finding r).
    expect(renderEvent(some(1), 'en').body).toContain('1 item was not copied. The report says which one, and why.');
    expect(renderEvent(some(1), 'nl').body).toContain('1 item is niet gekopieerd. In het rapport staat welk, en waarom.');
  });

  // The report names nothing of an account the person connected themselves
  // (ADR-0035 decision 5), so the mail promises why and not which (2026-12-30).
  it('promises only why, where the report withholds the names', () => {
    const theirs = (notCopied: number) => ({ ...anna, notCopied, namesWithheld: true }) as const;
    expect(renderEvent(theirs(1204), 'en').body).toContain('\n\n1,204 items were not copied. The report says why.\n\n');
    expect(renderEvent(theirs(1), 'en').body).toContain('1 item was not copied. The report says why.');
    expect(renderEvent(theirs(1204), 'nl').body).toContain('\n\n1.204 items zijn niet gekopieerd. In het rapport staat waarom.\n\n');
    expect(renderEvent(theirs(1), 'nl').body).toContain('1 item is niet gekopieerd. In het rapport staat waarom.');
  });

  it('says nothing about what was not copied where everything was', () => {
    for (const event of [anna, { ...anna, notCopied: 0 }] as const) {
      expect(renderEvent(event, 'en').body).not.toContain('not copied');
      expect(renderEvent(event, 'nl').body).not.toContain('niet gekopieerd');
    }
  });

  // A person with a migration for mail and one for files: the first to finish is not the end of their move.
  it('where the person has another that is not finished, the subject says one of theirs, and the mail says how many', () => {
    const more = (othersOpen: number) => ({ ...anna, othersOpen }) as const;
    expect(renderEvent(more(1), 'en').subject).toBe("Ownpace — one of Anna's migrations is finished");
    expect(renderEvent(more(1), 'nl').subject).toBe('Ownpace — een migratie van Anna is afgerond');
    expect(renderEvent(more(1), 'en').body).toContain('\n\nAnna has 1 other migration that is not finished.\n\n');
    expect(renderEvent(more(1), 'nl').body).toContain('\n\nAnna heeft nog 1 migratie die niet is afgerond.\n\n');
    expect(renderEvent(more(2), 'en').body).toContain('Anna has 2 other migrations that are not finished.');
    expect(renderEvent(more(2), 'nl').body).toContain('Anna heeft nog 2 migraties die niet zijn afgerond.');
    // The last of them: whose it is, and nothing of others.
    expect(renderEvent(more(0), 'en')).toEqual(renderEvent(anna, 'en'));
  });

  it('on an appliance, which names nobody and links nothing: the same words, under the subject it had', () => {
    const own = { kind: 'migration_finished', mapping: { id: '0b6f', name: 'Gmail to Soverin' } } as const;
    expect(renderEvent(own, 'en')).toEqual({
      subject: 'Ownpace — the migration is finished',
      body: [
        'Migration: Gmail to Soverin',
        '',
        'This migration is finished. Nothing is copied any more. What was copied stays in the new account. Ownpace deleted nothing in the old one.',
        '',
        'Do not close the old account yet. Wait until you are sure that nothing is missing.',
        '',
        'On the Finish page of this migration you find the report, and what is left for you to do.',
      ].join('\n'),
    });
    expect(renderEvent(own, 'nl').subject).toBe('Ownpace — de migratie is afgerond');
  });

  it('never sends its reader to the app to act: it ends with the page', () => {
    for (const locale of ['en', 'nl'] as const) {
      const lines = renderEvent(anna, locale).body.split('\n');
      expect(lines.at(-1)).toBe(PAGE);
      expect(lines.join('\n')).not.toMatch(/Open the app to act on this|Open de app om te zien/);
    }
  });

  it('calls the page by the name the app gives it, and says of the old account what that page says', () => {
    const [en, nl] = inTheApp('app.ts', 'nav.finish');
    expect(renderEvent(anna, 'en').body).toContain(`On the ${en} page of this migration `);
    expect(renderEvent(anna, 'nl').body).toContain(`Op de pagina ${nl} van deze migratie `);
    // The page goes on with how access is taken back, which the mail leaves to it.
    const [saidEn, saidNl] = inTheApp('finish.ts', 'finish.done.oldAccount');
    for (const [locale, said] of [
      ['en', saidEn],
      ['nl', saidNl],
    ] as const) {
      const two = said!.split('. ').slice(0, 2).join('. ');
      expect(renderEvent(anna, locale).body).toContain(`${two}.`);
    }
  });
});
