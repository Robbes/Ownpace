// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A DECISION SAYS ITS QUESTION IN THE READER'S LANGUAGE (the UX sweep, the
 * owner's answer of 2026-10-18 on `queues-decisions-server-english`).
 *
 * *Wacht op u* showed Dutch category chips above English sentences, and a new
 * mailbox's button promised *Create a mapping for this mailbox* though
 * pressing it only records the answer. The sentence is now built from the
 * decision's category and its detail, in English and Dutch, here in shared
 * (class 4 of `docs/i18n-prose-boundary.md`); the detectors store the English
 * of the same function, and the stored summary is what a decision the
 * builder cannot say falls back to.
 */

import { describe, it, expect } from 'vitest';
import {
  NEW_MAILBOX_ANSWER,
  decisionAcceptLabel,
  decisionEffectFields,
  decisionEffectText,
  decisionResolvedEffect,
  decisionSummary,
  deletionRemovedEffect,
  failureEffect,
  deletionsKeptEffect,
  failureGroupEffect,
  movesKeptEffect,
  newMailboxSummary,
  oldCopyRemovedEffect,
  sharedAddressSummary,
} from './decision-words.ts';
import { DECISION_EFFECTS, QUEUE_EFFECTS } from './operating-contract.ts';
import type { DecisionRow } from './decisions.ts';

type Said = Pick<DecisionRow, 'category' | 'summary' | 'detail' | 'proposedDefault'>;

const row = (over: Partial<DecisionRow>): Said => ({
  category: 'new_mailbox',
  summary: 'stored english',
  detail: {},
  ...over,
});

describe('a new mailbox', () => {
  it('says the owner’s words, in English and in Dutch', () => {
    expect(newMailboxSummary('info@acme.nl', 'en')).toBe(
      'info@acme.nl is in the old account, and no migration covers it. Nothing is copied from it.',
    );
    expect(newMailboxSummary('info@acme.nl', 'nl')).toBe(
      'info@acme.nl staat in het oude account, en geen migratie omvat het. Er wordt niets van gekopieerd.',
    );
  });

  it('is built from the detail’s address, whatever the stored sentence said', () => {
    // A row raised before 2026-10-18 stored "exists on the source"; it reads
    // like a new one now, in either language.
    const old = row({
      summary: 'info@acme.nl exists on the source and no migration covers it. Nothing is being copied from it.',
      detail: { address: 'info@acme.nl' },
    });
    expect(decisionSummary(old, 'nl')).toEqual({
      text: 'info@acme.nl staat in het oude account, en geen migratie omvat het. Er wordt niets van gekopieerd.',
      lang: 'nl',
    });
    expect(decisionSummary(old, 'en').text).toBe(
      'info@acme.nl is in the old account, and no migration covers it. Nothing is copied from it.',
    );
  });

  it('offers a button that records, and says so, never one that promises a mapping', () => {
    expect(NEW_MAILBOX_ANSWER).toEqual({
      en: 'Noted, I will handle it',
      nl: 'Genoteerd, ik regel het zelf',
    });
    // An old row's stored proposal said "Create a mapping for this mailbox".
    // Pressing it never made one, so the button says what pressing does.
    const old = row({ proposedDefault: 'Create a mapping for this mailbox' });
    expect(decisionAcceptLabel(old, 'en')).toEqual({ text: 'Noted, I will handle it', lang: 'en' });
    expect(decisionAcceptLabel(old, 'nl')).toEqual({ text: 'Genoteerd, ik regel het zelf', lang: 'nl' });
    for (const lang of ['en', 'nl'] as const) {
      expect(decisionAcceptLabel(old, lang)?.text).not.toMatch(/mapping/i);
    }
  });

  it('falls back to the stored English when the detail has no address', () => {
    expect(decisionSummary(row({ detail: {} }), 'nl')).toEqual({ text: 'stored english', lang: 'en' });
    expect(decisionSummary(row({ detail: { address: '  ' } }), 'nl')).toEqual({
      text: 'stored english',
      lang: 'en',
    });
    expect(decisionSummary(row({ detail: { address: 42 } }), 'en')).toEqual({
      text: 'stored english',
      lang: 'en',
    });
  });
});

describe('a shared address the old account did not describe', () => {
  const REASON = 'the source did not say';
  const REASON_NL = 'de bron gaf het niet aan';

  it('asks the owner’s question with the classifier’s reason, in each language', () => {
    expect(
      sharedAddressSummary({ address: 'info@acme.nl', displayName: 'Info', reason: REASON }, 'en'),
    ).toBe(
      'Do the people who get mail at Info (info@acme.nl) read it together in one shared mailbox, ' +
        'or should each of them get their own copy (a distribution list)? ' +
        'We could not tell from the old account: the source did not say.',
    );
    expect(
      sharedAddressSummary({ address: 'info@acme.nl', displayName: 'Info', reason: REASON_NL }, 'nl'),
    ).toBe(
      'Lezen de mensen die mail krijgen op Info (info@acme.nl) die samen in één gedeeld postvak, ' +
        'of moet ieder een eigen kopie krijgen (een distributielijst)? ' +
        'Dat konden we niet zien in het oude account: de bron gaf het niet aan.',
    );
  });

  it('reads the reason in the reader’s language from the detail', () => {
    const d = row({
      category: 'shared_address_pattern',
      detail: { address: 'info@acme.nl', reason: REASON, reasonNl: REASON_NL },
    });
    expect(decisionSummary(d, 'nl').text).toContain(': de bron gaf het niet aan.');
    expect(decisionSummary(d, 'nl').text).not.toContain(REASON);
    expect(decisionSummary(d, 'en').text).toContain(': the source did not say.');
  });

  it('asks without a reason for a row stored before reasons were kept', () => {
    // A row raised before 2026-10-18 has no reason in its detail. Its stored
    // summary has one, in English only; the Dutch is never half English.
    const old = row({ category: 'shared_address_pattern', detail: { address: 'info@acme.nl' } });
    expect(decisionSummary(old, 'en')).toEqual({
      text:
        'Do the people who get mail at info@acme.nl read it together in one shared mailbox, ' +
        'or should each of them get their own copy (a distribution list)? We could not tell from the old account.',
      lang: 'en',
    });
    expect(decisionSummary(old, 'nl').text).toMatch(/Dat konden we niet zien in het oude account\.$/);
    // An English reason with no Dutch twin is not pasted into the Dutch.
    const halfway = row({
      category: 'shared_address_pattern',
      detail: { address: 'info@acme.nl', reason: REASON },
    });
    expect(decisionSummary(halfway, 'nl').text).not.toContain(REASON);
  });

  it('offers no accept button: it has no default, which is why it is asked', () => {
    expect(decisionAcceptLabel(row({ category: 'shared_address_pattern' }), 'nl')).toBeUndefined();
  });
});

describe('a category nothing here can say', () => {
  it('shows the stored English, marked as English', () => {
    const quota = row({ category: 'quota', summary: 'The mailbox is 98% full', detail: { usedGb: 49 } });
    expect(decisionSummary(quota, 'nl')).toEqual({ text: 'The mailbox is 98% full', lang: 'en' });
    expect(decisionSummary(quota, 'en')).toEqual({ text: 'The mailbox is 98% full', lang: 'en' });
  });

  it('keeps the detector’s own proposal as the button, as served', () => {
    const quota = row({ category: 'quota', proposedDefault: 'raise the quota' });
    expect(decisionAcceptLabel(quota, 'nl')).toEqual({ text: 'raise the quota', lang: 'en' });
    expect(decisionAcceptLabel(row({ category: 'quota' }), 'nl')).toBeUndefined();
  });
});

describe('what answering says it did', () => {
  it('claims the migration acts only where the answer changed something', () => {
    // A shared address's pattern, written back to its discovered group, is
    // the one answer the migration reads, and the resolve says whether it
    // was: a new mailbox's answer, or a shared address's answer that names
    // no pattern (the API accepts one), is only recorded.
    expect(decisionResolvedEffect(true)).toBe(DECISION_EFFECTS.resolved);
    expect(decisionResolvedEffect(false)).toBe(DECISION_EFFECTS.recorded);
    expect(DECISION_EFFECTS.recorded.en).not.toMatch(/acts on it/);
    expect(DECISION_EFFECTS.recorded.nl).not.toMatch(/handelt er/);
  });
});

/**
 * THE LINE UNDER A DECIDED DECISION, IN THE READER'S LANGUAGE (workplan 0159
 * §6 item 12). *Wacht op u* said its questions in Dutch from 2026-10-18 on,
 * and then, under the answer, *Answer recorded. Nothing in your migrations
 * changes because of it.*, in English, marked `lang="en"`: the effect lines
 * had no Dutch twin. The Dutch lives beside the English here (class 4 of
 * `docs/i18n-prose-boundary.md`), both editions serve it as `effectNl` beside
 * `effect`, and the page says the half in its reader's language.
 *
 * The item queues' lines joined them on 2026-11-08 (workplan 0159 §6 item
 * 18): `QUEUE_EFFECTS`, which this guard reads beside `DECISION_EFFECTS`.
 */
describe('what answering says it did, in English and in Dutch', () => {
  /** Every line a decision's answer can say, by its table and key. */
  const EVERY_EFFECT = [
    ...Object.entries(DECISION_EFFECTS).map(([key, said]) => [`DECISION_EFFECTS.${key}`, said] as const),
    ...Object.entries(QUEUE_EFFECTS).map(([key, said]) => [`QUEUE_EFFECTS.${key}`, said] as const),
  ];
  const placeholders = (text: string) => [...text.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort();

  it('has a Dutch twin beside every English line', () => {
    // Both tables, so a line added to either without its Dutch fails here.
    expect(EVERY_EFFECT.length).toBe(Object.keys(DECISION_EFFECTS).length + Object.keys(QUEUE_EFFECTS).length);
    for (const [key, said] of EVERY_EFFECT) {
      expect(typeof said.en, `${key} has no English`).toBe('string');
      expect(typeof said.nl, `${key} has no Dutch`).toBe('string');
      expect(said.en, key).toMatch(/\S/);
      expect(said.nl, `${key}'s Dutch is empty`).toMatch(/\S/);
      expect(said.nl, key).not.toBe(said.en);
      // A count is said in both languages or in neither.
      expect(placeholders(said.nl), key).toEqual(placeholders(said.en));
      // The register the glossary sets for all the Dutch: *u*, never *je* or *jij*.
      expect(said.nl, key).not.toMatch(/\b(je|jij|jou|jouw)\b/i);
    }
  });

  it('says each line in the builder’s words, the Dutch in the glossary’s', () => {
    // The English is unchanged: a page from before the twin reads it.
    // The Dutch is the builder's, for the owner to read; it sets aside
    // (*terzijde leggen*), never rejects, as the glossary and the button do.
    expect(DECISION_EFFECTS).toEqual({
      resolved: {
        en: 'Answer recorded. The migration follows it from now on.',
        nl: 'Antwoord vastgelegd. De migratie handelt er vanaf nu naar.',
      },
      recorded: {
        en: 'Answer recorded. Nothing in your migrations changes because of it.',
        nl: 'Antwoord vastgelegd. Er verandert daardoor niets aan uw migraties.',
      },
      dismissed: {
        en: 'Set aside. Nothing was done with it. If things stay as they are, the question may come back.',
        nl: 'Terzijde gelegd. Er is niets mee gedaan. Blijft de situatie zo, dan kan de vraag terugkomen.',
      },
    });
  });

  it('travels as `effect` in English and `effectNl` in Dutch', () => {
    expect(decisionEffectFields(DECISION_EFFECTS.dismissed)).toEqual({
      effect: DECISION_EFFECTS.dismissed.en,
      effectNl: DECISION_EFFECTS.dismissed.nl,
    });
    expect(decisionEffectFields(decisionResolvedEffect(false))).toEqual({
      effect: DECISION_EFFECTS.recorded.en,
      effectNl: DECISION_EFFECTS.recorded.nl,
    });
  });

  it('says the half in the reader’s language', () => {
    const served = decisionEffectFields(DECISION_EFFECTS.recorded);
    expect(decisionEffectText(served, 'nl')).toEqual({ text: DECISION_EFFECTS.recorded.nl, lang: 'nl' });
    expect(decisionEffectText(served, 'en')).toEqual({ text: DECISION_EFFECTS.recorded.en, lang: 'en' });
  });

  it('says the English as served, marked English, when the server sent no Dutch', () => {
    // An appliance from before the twin answers with `effect` alone.
    expect(decisionEffectText({ effect: 'Closed without acting.' }, 'nl')).toEqual({
      text: 'Closed without acting.',
      lang: 'en',
    });
    expect(decisionEffectText({ effect: 'Closed without acting.', effectNl: '' }, 'nl')).toEqual({
      text: 'Closed without acting.',
      lang: 'en',
    });
  });

  it('says nothing when nothing was served', () => {
    expect(decisionEffectText({}, 'nl')).toBeUndefined();
    expect(decisionEffectText({ effectNl: 'Alleen Nederlands.' }, 'en')).toBeUndefined();
  });
});

/**
 * WHAT A DECISION ON DELETIONS, MOVES OR FAILURES SAYS IT DID, IN ENGLISH AND
 * IN DUTCH (workplan 0159 §6 item 18). The line where the buttons were was
 * the server's English under a Dutch page, each edition writing its own copy.
 * Both now answer from `QUEUE_EFFECTS`, the English as `effect` and the Dutch
 * as `effectNl`, and the queues say the half in the reader's language.
 */
describe('what a queue decision says it did', () => {
  it('says the English both editions send, and the Dutch in the builder’s words', () => {
    // The English of the three failure lines is word for word what both
    // editions sent until 2026-11-08. The six lines about a deletion or a move
    // said *the source* and *the target* until workplan 0189 T8 (the owner on
    // question 10: *"Account everywhere"*), and say *the old account* and *the
    // new account* now, as their Dutch and the queues' own words do. A page
    // from before the Dutch still reads `effect`, whatever it says.
    // The Dutch is the builder's, for the owner to read.
    expect(QUEUE_EFFECTS).toEqual({
      deletionKept: {
        en: 'Choice recorded. The copy stays in the new account. This item is not reported again, unless it comes back in the old account and then disappears again.',
        nl: 'Keuze vastgelegd. De kopie blijft in het nieuwe account staan. Dit item wordt niet meer gemeld, tenzij het in het oude account terugkomt en weer verdwijnt.',
      },
      deletionRemoved: {
        en: 'Removed from the new account for good. Ownpace cannot bring it back.',
        nl: 'Definitief verwijderd in het nieuwe account. Ownpace kan het niet terughalen.',
      },
      deletionRemovedToBin: {
        en: "Removed from the new account. It is still in that account's bin, for as long as the provider keeps it. Ownpace cannot bring it back, but the provider may still be able to.",
        nl: 'Verwijderd in het nieuwe account. Het staat daar nog in de prullenbak, zolang die aanbieder het bewaart. Ownpace kan het niet terughalen, maar de nieuwe aanbieder misschien nog wel.',
      },
      moveKept: {
        en: 'Choice recorded. Nothing changed in the old account or the new account. This move is not reported again, unless the item moves somewhere else again.',
        nl: 'Keuze vastgelegd. Aan geen van beide kanten is iets veranderd. Deze verplaatsing wordt niet meer gemeld, tenzij het item weer ergens anders heen wordt verplaatst.',
      },
      // Many at once (workplan 0164 T6), the builder's words in both languages.
      deletionsKept: {
        en: 'Choice recorded for {count} items. Their copies stay in the new account. They are not reported again, unless one comes back in the old account and then disappears again.',
        nl: 'Keuze vastgelegd voor {count} items. De kopieën blijven in het nieuwe account staan. Ze worden niet meer gemeld, tenzij er een in het oude account terugkomt en weer verdwijnt.',
      },
      movesKept: {
        en: 'Choice recorded for {count} items. Nothing changed in the old account or the new account. These moves are not reported again, unless an item moves somewhere else again.',
        nl: 'Keuze vastgelegd voor {count} items. Aan geen van beide kanten is iets veranderd. Deze verplaatsingen worden niet meer gemeld, tenzij een item weer ergens anders heen wordt verplaatst.',
      },
      keptNone: {
        en: 'Nothing changed. None of these was still waiting for an answer.',
        nl: 'Er is niets veranderd. Geen van deze wachtte nog op een antwoord.',
      },
      oldCopyRemoved: {
        en: 'The old copy is removed from the new account. The file itself is still there, under the name and folder it got in the old account. That copy was made before this removal and was checked again just now.',
        nl: 'De oude kopie is verwijderd in het nieuwe account. Het bestand zelf staat er nog, onder de naam en in de map die het in het oude account kreeg. Die kopie is gemaakt vóór deze verwijdering en is zojuist opnieuw gecontroleerd.',
      },
      oldCopyInBin: {
        en: "The old copy is still in the new account's bin, for as long as the provider keeps it.",
        nl: 'De oude kopie staat nog in de prullenbak van het nieuwe account, zolang die aanbieder die bewaart.',
      },
      failureRetried: {
        en: 'The count of attempts is reset. The next scheduled pass goes through everything again and tries once more.',
        nl: 'De telling van de pogingen is teruggezet. De volgende geplande ronde doorloopt alles opnieuw en probeert het nog eens.',
      },
      failureAccepted: {
        en: 'This item is left behind for good. It is not tried again, and the check leaves it out. It stays in the report.',
        nl: 'Dit item gaat definitief niet mee. Het wordt niet meer opnieuw geprobeerd en telt niet mee bij de verificatie. Het blijft wel in het rapport staan.',
      },
      failuresMatchedNothing: {
        en: 'Nothing matched, so nothing changed. Check the kind and the words you typed. They are compared exactly as you typed them, not as a pattern.',
        nl: 'Er paste niets, dus er is niets veranderd. Controleer de soort en de tekst. Wat u typt, wordt precies zo vergeleken, niet als patroon.',
      },
      failuresRetried: {
        en: 'The count of attempts is reset for {count} items. The next scheduled pass goes through everything again and tries them once more.',
        nl: 'De telling van de pogingen is teruggezet voor {count} items. De volgende geplande ronde doorloopt alles opnieuw en probeert ze nog eens.',
      },
      failuresRetriedOne: {
        en: 'The count of attempts is reset for 1 item. The next scheduled pass goes through everything again and tries it once more.',
        nl: 'De telling van de pogingen is teruggezet voor 1 item. De volgende geplande ronde doorloopt alles opnieuw en probeert het nog eens.',
      },
      failuresAccepted: {
        en: '{count} items are left behind for good. They are not tried again, and the check leaves them out. They stay in the report.',
        nl: '{count} items gaan definitief niet mee. Ze worden niet meer opnieuw geprobeerd en tellen niet mee bij de verificatie. Ze blijven wel in het rapport staan.',
      },
      failuresAcceptedOne: {
        en: '1 item is left behind for good. It is not tried again, and the check leaves it out. It stays in the report.',
        nl: '1 item gaat definitief niet mee. Het wordt niet meer opnieuw geprobeerd en telt niet mee bij de verificatie. Het blijft wel in het rapport staan.',
      },
    });
  });

  it('says the queues’ own Dutch words, and no new ones', () => {
    for (const [key, said] of Object.entries(QUEUE_EFFECTS)) {
      // The old and the new account, as `QUEUE_GUIDANCE` and the decided rows
      // say them: never *bron* or *doel* for the source and the target.
      expect(said.nl, key).not.toMatch(/\b(bron|doel)\b/i);
      // A pass is a *ronde* (the glossary), and a cursor is no word a tester
      // reads: the retry hint says *doorloopt alles opnieuw* for it.
      expect(said.nl, key).not.toMatch(/cursor|\bpass\b|\bpassage\b/i);
    }
    // A group of one said the template's English with a 1 in it, *1 item(s)*,
    // until 2026-12-28 (workplan 0189 T10). It has its own singular now, as the
    // Dutch always had, and no answer says *item(s)*.
    expect(QUEUE_EFFECTS.failuresRetriedOne.en).toMatch(/^The count of attempts is reset for 1 item\. .* tries it once more\.$/);
    expect(QUEUE_EFFECTS.failuresAcceptedOne.en).toMatch(/^1 item is left behind for good\. It is not tried again/);
    for (const [key, said] of Object.entries(QUEUE_EFFECTS)) expect(said.en, key).not.toMatch(/item\(s\)/);
  });

  it('says whether the new account’s bin still holds what was removed', () => {
    expect(deletionRemovedEffect('binned')).toBe(QUEUE_EFFECTS.deletionRemovedToBin);
    expect(deletionRemovedEffect('deleted')).toBe(QUEUE_EFFECTS.deletionRemoved);
    expect(oldCopyRemovedEffect('deleted')).toBe(QUEUE_EFFECTS.oldCopyRemoved);
    // The bin's sentence follows the removal's, in each language.
    expect(oldCopyRemovedEffect('binned')).toEqual({
      en: `${QUEUE_EFFECTS.oldCopyRemoved.en} ${QUEUE_EFFECTS.oldCopyInBin.en}`,
      nl: `${QUEUE_EFFECTS.oldCopyRemoved.nl} ${QUEUE_EFFECTS.oldCopyInBin.nl}`,
    });
  });

  it('says what a retry or an accept did to one item', () => {
    expect(failureEffect('retry')).toBe(QUEUE_EFFECTS.failureRetried);
    expect(failureEffect('accept')).toBe(QUEUE_EFFECTS.failureAccepted);
  });

  it('says how many items a group decision changed, in each language, and when it matched none', () => {
    for (const action of ['retry', 'accept'] as const) {
      expect(failureGroupEffect(action, 0)).toBe(QUEUE_EFFECTS.failuresMatchedNothing);
    }
    expect(failureGroupEffect('retry', 1)).toBe(QUEUE_EFFECTS.failuresRetriedOne);
    expect(failureGroupEffect('accept', 1)).toBe(QUEUE_EFFECTS.failuresAcceptedOne);
    expect(failureGroupEffect('retry', 82)).toEqual({
      en: 'The count of attempts is reset for 82 items. The next scheduled pass goes through everything again and tries them once more.',
      nl: 'De telling van de pogingen is teruggezet voor 82 items. De volgende geplande ronde doorloopt alles opnieuw en probeert ze nog eens.',
    });
    expect(failureGroupEffect('accept', 3)).toEqual({
      en: '3 items are left behind for good. They are not tried again, and the check leaves them out. They stay in the report.',
      nl: '3 items gaan definitief niet mee. Ze worden niet meer opnieuw geprobeerd en tellen niet mee bij de verificatie. Ze blijven wel in het rapport staan.',
    });
  });

  it('says how many one press left as they are, one in the words of its own press, and when there were none', () => {
    for (const effect of [deletionsKeptEffect, movesKeptEffect]) expect(effect(0)).toBe(QUEUE_EFFECTS.keptNone);
    expect(deletionsKeptEffect(1)).toBe(QUEUE_EFFECTS.deletionKept);
    expect(movesKeptEffect(1)).toBe(QUEUE_EFFECTS.moveKept);
    expect(deletionsKeptEffect(500).en).toMatch(/^Choice recorded for 500 items\. Their copies stay in the new account\./);
    expect(deletionsKeptEffect(500).nl).toMatch(/^Keuze vastgelegd voor 500 items\. De kopieën blijven in het nieuwe account staan\./);
    expect(movesKeptEffect(2).en).toMatch(/^Choice recorded for 2 items\. Nothing changed in the old account or the new account\./);
    expect(movesKeptEffect(2).nl).toMatch(/^Keuze vastgelegd voor 2 items\. Aan geen van beide kanten is iets veranderd\./);
  });

  it('travels as `effect` in English and `effectNl` in Dutch, and is said in the reader’s half', () => {
    const served = decisionEffectFields(failureGroupEffect('retry', 3));
    expect(served.effect).toBe(
      'The count of attempts is reset for 3 items. The next scheduled pass goes through everything again and tries them once more.',
    );
    expect(decisionEffectText(served, 'nl')).toEqual({ text: served.effectNl, lang: 'nl' });
    expect(decisionEffectText(served, 'en')).toEqual({ text: served.effect, lang: 'en' });
  });
});
