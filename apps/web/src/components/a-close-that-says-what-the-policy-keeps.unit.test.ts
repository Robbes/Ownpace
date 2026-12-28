// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A CLOSE THAT SAYS WHAT THE POLICY KEEPS (workplan 0189 T6, F28).
 *
 * The form said *"what we keep is erased when you choose below"*, and the
 * answer to the press said *"So the erasure completes by …"*. Section 9 of the
 * privacy policy keeps some things longer: the sign-in service's history,
 * support mail for six months more, a search by address for twelve months.
 * On this screen the retention table is the decision, and a careful reader
 * found the screen and the policy apart.
 *
 * So the form names what goes on the day chosen, says that a few things stay
 * longer, and names the section that lists them, with the policy beside it.
 * This file holds each of those to the policy's own rows, in both languages:
 * a row that changes there fails here.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import { STRINGS } from '../i18n/strings.ts';

const read = (name: string) => readFileSync(join(__dirname, '..', '..', '..', '..', 'site', 'legal', name), 'utf8');

/** Section 9's table, as `what → kept for`, with the text's emphasis taken off. */
function rows(text: string, heading: RegExp): Map<string, string> {
  const start = text.search(heading);
  expect(start, `the policy has no heading ${heading}`).toBeGreaterThan(-1);
  const end = text.indexOf('\n## ', start + 1);
  const table = new Map<string, string>();
  for (const line of text.slice(start, end === -1 ? undefined : end).split('\n')) {
    const cells = /^\| (.+?) \| (.+) \|$/.exec(line);
    if (cells) table.set(cells[1]!.replace(/\*\*/g, ''), cells[2]!.replace(/\*\*/g, ''));
  }
  return table;
}

/** The row whose first cell begins with these words. */
function row(table: Map<string, string>, begins: string): string {
  const found = [...table].filter(([what]) => what.startsWith(begins));
  expect(found, `one row begins with "${begins}"`).toHaveLength(1);
  return found[0]![1];
}

const EN = rows(read('privacy.md'), /^## 9\. How long we keep it$/m);
const NL = rows(read('privacy.nl.md'), /^## 9\. Hoe lang we het bewaren$/m);

describe('the closing form says what section 9 keeps', () => {
  it('in these words', () => {
    expect(STRINGS.en['tenants.close.effect']).toBe(
      'No new pass starts. On the day you choose below, we erase what we keep about your organisation. That includes the access to your accounts, your migrations with their records, and your members.',
    );
    expect(STRINGS.nl['tenants.close.effect']).toBe(
      'Er begint geen nieuwe ronde meer. Op de dag die u hieronder kiest, wissen wij wat wij over uw organisatie bewaren. Daarbij horen de toegang tot uw accounts, uw migraties met hun gegevens en uw leden.',
    );
    expect(STRINGS.en['tenants.close.longer']).toBe(
      'A few things stay longer. The privacy policy lists them in section 9.',
    );
    expect(STRINGS.nl['tenants.close.longer']).toBe(
      'Een paar dingen blijven langer staan. De privacyverklaring noemt ze in paragraaf 9.',
    );
    expect(STRINGS.en['tenants.close.untouched']).toBe(
      'What is at your old and your new provider stays where it is.',
    );
    expect(STRINGS.nl['tenants.close.untouched']).toBe('Wat bij uw oude en uw nieuwe aanbieder staat, blijft daar staan.');
  });

  it('the section it names is the one that says how long things are kept', () => {
    // `rows` refuses a policy whose section 9 has another heading.
    expect(EN.size).toBeGreaterThan(10);
    expect(NL.size).toBe(EN.size);
  });

  it('what it says goes on that day, goes on that day', () => {
    // The access to your accounts.
    expect(row(EN, 'Credentials')).toContain('All of it is destroyed when your data is erased.');
    expect(row(NL, 'Toegangsgegevens')).toContain('Alles wordt vernietigd wanneer uw gegevens worden gewist.');
    // Your migrations with their records.
    expect(row(EN, 'The migration ledger')).toContain('Otherwise until your data is erased.');
    expect(row(NL, 'Het migratieregister')).toContain('Anders tot uw gegevens worden gewist.');
    expect(row(EN, 'The record of each pass')).toContain('until your data is erased.');
    expect(row(NL, 'Het overzicht van elke ronde')).toContain('tot uw gegevens worden gewist.');
    // Your members.
    expect(row(EN, 'What belongs to your organisation')).toMatch(/^Until your data is erased/);
    expect(row(NL, 'Wat bij uw organisatie hoort')).toMatch(/^Tot uw gegevens worden gewist/);
  });

  it('a few things do stay longer', () => {
    expect(row(EN, 'The history our sign-in service keeps')).toMatch(/^As long as we run this sign-in service/);
    expect(row(NL, 'De geschiedenis die onze inlogdienst')).toMatch(/^Zolang we deze inlogdienst draaien/);
    expect(row(EN, 'Support mail and problem reports')).toContain('and then 6 months more');
    expect(row(NL, 'Supportmail en probleemmeldingen')).toContain('en daarna nog 6 maanden');
    expect(row(EN, 'The record of what we viewed')).toContain('These are deleted 12 months after they were recorded.');
    expect(row(NL, 'De vastlegging van wat wij bij uw account inzagen')).toContain(
      'Die worden 12 maanden na het vastleggen verwijderd.',
    );
  });

  it('the old sentence, that all we keep goes when chosen, is gone', () => {
    for (const table of [STRINGS.en, STRINGS.nl]) {
      const said = Object.entries(table)
        .filter(([key]) => key.startsWith('tenants.close.'))
        .map(([, text]) => text)
        .join(' ');
      expect(said).not.toMatch(/what we keep is erased when you choose|wat wij bewaren wordt gewist op het moment/);
    }
  });
});
