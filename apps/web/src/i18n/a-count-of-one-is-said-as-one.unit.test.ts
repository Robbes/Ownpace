// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A COUNT OF ONE IS SAID AS ONE (workplan 0189 T18, small finding r).
 *
 * Seen on a phone while the browser suite was filled in (T20): a person's
 * report said *1 oude kopieën van verplaatste items verwijderd*. The Check
 * page had the same slip in every sentence that opens on a count. *1 items
 * (e-mail) staan in het oude account maar niet in het nieuwe* is what a first
 * check says most often, because one message that came in during the copy is
 * the commonest thing it finds. Three tests held that slip as the right answer.
 * Before Start a tick read *(1 files)*. And five sentences wrote both forms
 * at once, *file(s)*, *dag(en)*, *zit(ten) … bijgekocht(e) blok(ken)*, which
 * no person says.
 *
 * The dictionary already had the way to say it: 92 keys end in `.one`, each
 * picked where the count is known. So each sentence here has a twin for one.
 *
 * WHAT THIS HOLDS:
 *
 *  1. no text writes a plural in brackets, in either language;
 *  2. every Check sentence that says a count has a twin for one, in both
 *     languages, and the twin says no `{n}` and fills the same other blanks;
 *  3. a finding of exactly one gets the twin, and none, two and a thousand
 *     get the sentence for many;
 *  4. the other twins exist in both languages: the tick before Start, the
 *     two lines about bands, the days a top-up pays back in, the two lines
 *     of the format chooser, and *All 412 copied*;
 *  5. one Google file has the name of one, and so has every other kind the
 *     screens name: *1 Google-document*, never *1 Google Documenten*. The
 *     owner gave the first three Dutch names on 2026-12-29.
 *
 * The sentence in the report that started it has no twin: no noun follows a
 * number there now (`Report.unit.test.tsx` reads it for one and for twelve).
 */
import { describe, it, expect } from 'vitest';
import type { DataTypeVerification } from '@openmig/shared';
import { STRINGS, LOCALES, type StringKey } from './strings.ts';
import { issueSentence, ONE } from './verdict-words.ts';
import { countedKindKey, nativeKindKey } from './native-kind-key.ts';

const blanks = (text: string): string[] => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!).sort();

describe('a count of one is said as one (0189 T18, r)', () => {
  it.each(LOCALES)('%s: no text writes a plural in brackets', (locale) => {
    const bracketed = (Object.entries(STRINGS[locale]) as Array<[string, string]>)
      .filter(([, text]) => /\p{L}\((?:s|es|en|ken|ten|e|n|’s|'s)\)/u.test(text))
      .map(([key, text]) => `${key}: ${text}`);
    expect(
      bracketed,
      'A text says one and many at once, as file(s) or bestand(en). Give it a twin for one\n' +
        '(`<key>.one`) and pick it where the count is known.',
    ).toEqual([]);
  });

  it('every Check sentence that says a count has a twin for one', () => {
    const counted = (Object.keys(STRINGS.en) as StringKey[]).filter(
      (key) => key.startsWith('verify.issue.') && !key.endsWith('.one') && STRINGS.en[key].includes('{n}'),
    );
    // The vacuity check: a filter that found nothing would pass everything below.
    expect(counted.length).toBeGreaterThanOrEqual(14);
    expect([...counted].sort()).toEqual((Object.keys(ONE) as StringKey[]).sort());
    for (const many of counted) {
      const one = ONE[many]!;
      expect(one, many).toBe(`${many}.one`);
      for (const locale of LOCALES) {
        const twin = STRINGS[locale][one];
        expect(twin, `${locale} ${one}`).toBeTruthy();
        expect(twin, `${locale} ${one} still says a count`).not.toContain('{n}');
        expect(blanks(twin), `${locale} ${one} fills other blanks than ${many}`).toEqual(
          blanks(STRINGS[locale][many]).filter((blank) => blank !== 'n'),
        );
        // And it says one thing: no *items*, and in Dutch no plural verb left behind.
        expect(twin, `${locale} ${one}`).not.toMatch(/\bitems\b/);
        expect(twin, `${locale} ${one}`).toMatch(locale === 'nl' ? /\b(1|ene) item\b|\ber 1 is\b/ : /\b1 (sampled )?\{type\} item\b|\b1 is recorded\b/);
      }
    }
  });

  /** One data type's result with nothing found, for a finding to be laid on. */
  const quiet = (over: Partial<DataTypeVerification>): DataTypeVerification =>
    ({
      dataType: 'mail',
      status: 'WARN',
      sourceCount: 0,
      targetCount: 0,
      matchedCount: 0,
      missingOnTarget: 0,
      extraOnTarget: 0,
      checksumSampleSize: 0,
      checksumMatches: 0,
      checksumMismatches: 0,
      checksumUnavailable: 0,
      totalBytesSource: 0,
      totalBytesTarget: null,
      issues: [],
      ...over,
    }) as DataTypeVerification;

  const changes = (n: number, over: Partial<NonNullable<DataTypeVerification['addressChanges']>> = {}) => ({
    addressChanges: { digest: null, changed: 0, older: n, ...over },
  });

  /** Each counted sentence: the finding's id, its severity, and the result that counts `n`. */
  const FINDINGS: ReadonlyArray<
    readonly [StringKey, string, 'ERROR' | 'WARNING', (n: number) => Partial<DataTypeVerification>]
  > = [
    ['verify.issue.missing', 'MISSING', 'ERROR', (n) => ({ missingOnTarget: n })],
    ['verify.issue.neverCopied', 'NEVER_COPIED', 'ERROR', (n) => ({ missingOnTarget: n, neverCopied: n })],
    ['verify.issue.checksum', 'CHECKSUM', 'ERROR', (n) => ({ checksumMismatches: n })],
    ['verify.issue.extra', 'EXTRA', 'WARNING', (n) => ({ extraOnTarget: n })],
    ['verify.issue.contentUnavailable', 'CHECKSUM_UNAVAILABLE', 'WARNING', (n) => ({ checksumUnavailable: n })],
    ['verify.issue.notSampled', 'CHECKSUM_NOT_SAMPLED', 'WARNING', (n) => ({ sourceCount: n })],
    ['verify.issue.notSampledHeld', 'CHECKSUM_NOT_SAMPLED', 'ERROR', (n) => ({ sourceCount: n })],
    ['verify.issue.notCompared', 'CHECKSUM_NOT_COMPARED', 'ERROR', (n) => ({ checksumSampleSize: n })],
    ['verify.issue.addressOlder', 'ADDRESS_OLDER_TABLE', 'WARNING', (n) => changes(n, { waitsFor: 'pass' })],
    ['verify.issue.addressOlderPress', 'ADDRESS_OLDER_TABLE', 'WARNING', (n) => changes(n, { waitsFor: 'press' })],
    ['verify.issue.addressOlderEnded', 'ADDRESS_OLDER_TABLE', 'WARNING', (n) => changes(n, { waitsFor: 'ended' })],
    ['verify.issue.addressOlderChoice', 'ADDRESS_OLDER_TABLE', 'WARNING', (n) => changes(n, { waitsFor: 'choice' })],
    ['verify.issue.addressUnguarded', 'ADDRESS_UNGUARDED', 'WARNING', (n) => changes(n, { unguarded: n })],
    ['verify.issue.addressLeft', 'ADDRESS_LEFT', 'WARNING', (n) => changes(n, { left: n })],
  ];

  it('the table above names every counted sentence', () => {
    expect(FINDINGS.map(([key]) => key).sort()).toEqual((Object.keys(ONE) as StringKey[]).sort());
  });

  it.each(FINDINGS)('%s: one finding gets the twin, and two or a thousand get the sentence for many', (key, prefix, severity, counting) => {
    const said = (n: number) =>
      issueSentence({ id: `${prefix}_mail`, severity, message: 'the server’s own words' }, quiet(counting(n)));

    expect(said(1)).toEqual({ key: `${key}.one`, n: 1 });
    expect(said(2)).toEqual({ key, n: 2 });
    expect(said(1234)).toEqual({ key, n: 1234 });
  });

  it.each(LOCALES)('%s: the other sentences that say a count have their twin too', (locale) => {
    const TWINS: ReadonlyArray<readonly [StringKey, StringKey]> = [
      ['confirm.refusedAck', 'confirm.refusedAck.one'],
      ['billing.tierBeyond.bands', 'billing.tierBeyond.bands.one'],
      ['billing.ceiling.bands', 'billing.ceiling.bands.one'],
      ['billing.ceiling.breakEven', 'billing.ceiling.breakEven.one'],
      ['settings.exportPolicy.refusedBefore.count', 'settings.exportPolicy.refusedBefore.count.one'],
      ['settings.exportPolicy.paper.refusedBefore.count', 'settings.exportPolicy.paper.refusedBefore.count.one'],
      ['confirm.progress.allCopied', 'confirm.progress.allCopied.one'],
      ['discovery.refusedNative.post', 'discovery.refusedNative.post.one'],
    ];
    for (const [many, one] of TWINS) {
      const twin = STRINGS[locale][one];
      expect(twin, `${locale} ${one}`).toBeTruthy();
      expect(twin, `${locale} ${one}`).not.toBe(STRINGS[locale][many]);
      // The twin says its one in words or as a digit, never through the blank.
      expect(blanks(twin), `${locale} ${one}`).toEqual(
        blanks(STRINGS[locale][many]).filter((blank) => !['n', 'count', 'days', 'total'].includes(blank)),
      );
    }
  });

  /** Each kind a count can name, `other` standing for one nobody has met yet: English, then Dutch. */
  const ONE_FILE: Readonly<Record<string, readonly [en: string, nl: string]>> = {
    document: ['Google Doc', 'Google-document'],
    spreadsheet: ['Google Sheet', 'Google-spreadsheet'],
    presentation: ['Google Slides presentation', 'Google-presentatie'],
    drawing: ['Google Drawing', 'Google-tekening'],
    paper: ['Dropbox Paper doc', 'Dropbox Paper-document'],
    other: ['Google file', 'Google-bestand'],
  };

  it('one file of a kind has a name of its own, and none, two and more have the kind’s', () => {
    // Every kind the dictionary names is in the table above.
    const PREFIX = 'discovery.refusedNative.kind.';
    const named = Object.keys(STRINGS.en).filter((key) => key.startsWith(PREFIX) && !key.endsWith('.one'));
    expect(named.map((key) => key.slice(PREFIX.length)).sort()).toEqual(Object.keys(ONE_FILE).sort());
    for (const [kind, [en, nl]] of Object.entries(ONE_FILE)) {
      expect([STRINGS.en[countedKindKey(kind, 1)], STRINGS.nl[countedKindKey(kind, 1)]], kind).toEqual([en, nl]);
      for (const n of [0, 2, 412]) expect(countedKindKey(kind, n), kind).toBe(nativeKindKey(kind));
      for (const locale of LOCALES) expect(STRINGS[locale][nativeKindKey(kind)], kind).not.toBe(STRINGS[locale][countedKindKey(kind, 1)]);
    }
  });
});
