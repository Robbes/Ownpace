// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A GRACE PERIOD THAT ENDS TOMORROW, AND A MAIL THAT SAYS SO (workplan 0189
 * T22, finding F34; the owner, 2026-12-29: *"ok, in that order"*, to three new
 * mails, this one third).
 *
 * After a switch a migration goes on copying for a while, so that what still
 * arrives in the old account is not left behind (workplan 0128 T2). Then it
 * stops by itself, and until now its owner heard of that in the next summary,
 * afterwards. The mail says it the day before: for which data types, on which
 * moment, what happens when nobody chooses, and where to choose.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderEvent, type NotificationEvent } from './notifications.ts';

const PAGE = 'https://app.example.test/mappings/0b6f/finish';

const anna = {
  kind: 'grace_ends_soon',
  mapping: { id: '0b6f', name: 'Gmail to Soverin' },
  person: 'Anna',
  when: 'tomorrow',
  ends: [
    { domain: 'email', at: '31 December 2026 at 10:04 UTC' },
    { domain: 'calendar', at: '31 December 2026 at 10:30 UTC' },
  ],
  url: PAGE,
} as const satisfies NotificationEvent;

const inDutch = {
  ...anna,
  ends: [
    { domain: 'email', at: '31 december 2026 om 10:04 UTC' },
    { domain: 'calendar', at: '31 december 2026 om 10:30 UTC' },
  ],
} as const satisfies NotificationEvent;

describe('a grace period that ends tomorrow (0189 T22)', () => {
  it('says whose, what stops, when, and what happens when nobody chooses: in English', () => {
    expect(renderEvent(anna, 'en')).toEqual({
      subject: "Ownpace — Anna's migration stops copying tomorrow",
      body: [
        'Migration: Gmail to Soverin',
        'Person: Anna',
        '',
        'You are switching over, and the grace period is almost over. While it runs, we copy what still arrives in the old account to the new one. After that we do not.',
        '',
        'It ends for:',
        '  - email: 31 December 2026 at 10:04 UTC',
        '  - calendar: 31 December 2026 at 10:30 UTC',
        '',
        'If you choose nothing, the copying stops by itself. What was copied stays, and you can still choose afterwards.',
        '',
        'On the Finish page of this migration you can end the copying, or keep copying.',
        PAGE,
      ].join('\n'),
    });
  });

  it('and in Dutch', () => {
    expect(renderEvent(inDutch, 'nl')).toEqual({
      subject: 'Ownpace — de migratie van Anna stopt morgen met kopiëren',
      body: [
        'Migratie: Gmail to Soverin',
        'Persoon: Anna',
        '',
        'U bent aan het overstappen, en de overgangsperiode is bijna voorbij. Zolang die loopt, kopiëren wij wat nog in het oude account binnenkomt naar het nieuwe. Daarna niet meer.',
        '',
        'Die loopt af voor:',
        '  - e-mail: 31 december 2026 om 10:04 UTC',
        '  - agenda: 31 december 2026 om 10:30 UTC',
        '',
        'Kiest u niets, dan stopt het kopiëren vanzelf. Wat gekopieerd is, blijft staan, en u kunt daarna nog kiezen.',
        '',
        'Op de pagina Afronden van deze migratie kunt u het kopiëren beëindigen, of blijven kopiëren.',
        PAGE,
      ].join('\n'),
    });
  });

  it('says today where it is today, and part of it where the rest goes on', () => {
    expect(renderEvent({ ...anna, when: 'today' }, 'en').subject).toBe("Ownpace — Anna's migration stops copying today");
    expect(renderEvent({ ...inDutch, when: 'today' }, 'nl').subject).toBe('Ownpace — de migratie van Anna stopt vandaag met kopiëren');
    expect(renderEvent({ ...anna, partly: true }, 'en').subject).toBe("Ownpace — part of Anna's migration stops copying tomorrow");
    expect(renderEvent({ ...inDutch, partly: true }, 'nl').subject).toBe(
      'Ownpace — een deel van de migratie van Anna stopt morgen met kopiëren',
    );
  });

  it('names nobody where the migration is nobody’s, and links nothing where no address is known', () => {
    const { person: _person, url: _url, ...rest } = anna;
    expect(renderEvent(rest, 'en').subject).toBe('Ownpace — a migration stops copying tomorrow');
    expect(renderEvent({ ...rest, when: 'today', partly: true }, 'en').subject).toBe('Ownpace — part of a migration stops copying today');
    expect(renderEvent(rest, 'nl').subject).toBe('Ownpace — een migratie stopt morgen met kopiëren');
    expect(renderEvent({ ...rest, partly: true }, 'nl').subject).toBe('Ownpace — een deel van een migratie stopt morgen met kopiëren');
    const { body } = renderEvent(rest, 'en');
    expect(body).not.toMatch(/Person|undefined|https?:/);
    expect(body.split('\n').at(-1)).toBe('On the Finish page of this migration you can end the copying, or keep copying.');
  });

  it('calls the page and its two choices as the app does', () => {
    const web = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'apps', 'web', 'src', 'i18n', 'strings');
    const [en, nl] = [...readFileSync(join(web, 'app.ts'), 'utf8').matchAll(/'nav\.finish': '([^']+)'/g)].map((m) => m[1]!);
    expect(renderEvent(anna, 'en').body).toContain(`On the ${en} page of this migration `);
    expect(renderEvent(inDutch, 'nl').body).toContain(`Op de pagina ${nl} van deze migratie `);
    for (const locale of ['en', 'nl'] as const) {
      expect(renderEvent(anna, locale).body).not.toMatch(/Open the app to act on this|Open de app om te zien/);
    }
  });
});
