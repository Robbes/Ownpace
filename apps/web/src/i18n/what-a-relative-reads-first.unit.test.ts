// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHAT A RELATIVE READS FIRST (workplan 0189 T5, F26). The first screen of a
 * person's link said *"Ownpace leest daar alleen"*. To somebody asked for the
 * key to their mail, *leest* is the frightening word, and *alleen* can be heard
 * as *alone*. It also left one question open: for how long. The screen now
 * says in three short sentences what Ownpace does, what it does not do, and
 * that it can be stopped.
 *
 * ONE SENTENCE IS LEFT OUT ON PURPOSE (the owner, 2026-12-27: *"Leave it
 * out"*): that no person at Ownpace reads the mail. It is a promise about
 * people, and no sentence of a person's pages makes it.
 *
 * And where the member makes the link, the line under their own name says what
 * the name is for.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CONSENT_STATE_TTL_MS } from '@openmig/shared';
import { STRINGS } from './strings.ts';
import { NL_JE } from './informal.ts';

describe('the first screen of a person’s link says what Ownpace does, in three short sentences', () => {
  it('en', () => {
    expect(STRINGS.en['grant.person.fact.reads']).toBe(
      'Ownpace only makes a copy. It does not delete or change anything there. You can stop it whenever you like.',
    );
  });

  it('nl', () => {
    expect(STRINGS.nl['grant.person.fact.reads']).toBe(
      'Ownpace maakt alleen een kopie. Het verwijdert en wijzigt daar niets. Stoppen kan altijd.',
    );
  });

  it('says read of nothing: the frightening word is gone from the sentence, in both languages', () => {
    expect(STRINGS.en['grant.person.fact.reads']).not.toMatch(/\bread/i);
    expect(STRINGS.nl['grant.person.fact.reads']).not.toMatch(/\bl(ees|eest|ezen)\b/i);
  });

  it('has no twin to keep: it speaks of Ownpace, and addresses nobody', () => {
    expect(NL_JE['grant.person.fact.reads' as keyof typeof NL_JE]).toBeUndefined();
    expect(STRINGS.nl['grant.person.fact.reads']).not.toMatch(/\b(u|uw)\b/);
  });

  it('and no sentence of a person’s pages promises who at Ownpace does not read the mail', () => {
    for (const locale of ['en', 'nl'] as const) {
      for (const [key, text] of Object.entries(STRINGS[locale] as Record<string, string>)) {
        if (!/^(grant|view)\./.test(key)) continue;
        expect(text, `${key} (${locale})`).not.toMatch(/no person reads|geen mens (uw|je) mail|leest geen mens/i);
      }
    }
  });
});

/**
 * TEN MINUTES NOBODY MENTIONED (workplan 0189 T5, F24). A sign-in the server
 * began waits ten minutes for its ending (`CONSENT_STATE_TTL_MS`). Two screens
 * earlier the page says *there is no hurry*, and somebody who took longer at
 * the provider was told that it had failed. A time limit is said before it
 * starts, with its number, which is the server's own.
 */
describe('before the provider’s button, the page says how long the sign-in may take', () => {
  it('en, nl and the informal twin, each with the number as a variable', () => {
    expect(STRINGS.en['grant.person.see.minutes']).toBe(
      'After you press the button you have {minutes} minutes to sign in at {provider}.',
    );
    expect(STRINGS.nl['grant.person.see.minutes']).toBe('Na de knop hebt u {minutes} minuten om bij {provider} in te loggen.');
    expect(NL_JE['grant.person.see.minutes']).toBe('Na de knop heb je {minutes} minuten om bij {provider} in te loggen.');
  });

  it('and the number is the server’s: ten', () => {
    expect(CONSENT_STATE_TTL_MS / 60_000).toBe(10);
  });

  const SAID = "t('grant.person.see.minutes', { provider: name, minutes: CONSENT_STATE_TTL_MS / 60_000 })";
  const page = (file: string) => readFileSync(join(__dirname, '..', 'pages', file), 'utf8');

  it('the link page draws it with that number, above the button it is about', () => {
    const source = page('PersonGrant.tsx');
    const said = source.indexOf(SAID);
    expect(said, 'the link page does not say it').toBeGreaterThan(-1);
    const button = source.indexOf("t('grant.person.signIn', { provider: name })");
    expect(button, 'the link page has no such button').toBeGreaterThan(-1);
    expect(said, 'the link page says it under the button').toBeLessThan(button);
  });

  it('and the sheet that says everything on one page says it too, where it says what the provider shows', () => {
    const source = page('PersonGrantOnePage.tsx');
    const said = source.indexOf(SAID);
    expect(said, 'the one page does not say it').toBeGreaterThan(-1);
    expect(said, 'the one page says it before what the provider shows').toBeGreaterThan(source.indexOf("t('grant.person.see.stop')"));
  });
});

describe('where the link is made, the line under the member’s name says what it is for', () => {
  it('en, within a hint’s twelve words', () => {
    expect(STRINGS.en['personLink.name.hint']).toBe('Shown on {name}’s page, so {name} can check it is you.');
  });

  it('nl, within a hint’s twelve words', () => {
    expect(STRINGS.nl['personLink.name.hint']).toBe('Staat op de pagina van {name}, zodat {name} u herkent.');
  });
});
