// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * ONE WORD FOR ONE THING (workplan 0189 T8, finding F38).
 *
 * A review of the screens found one act under three words on one screen
 * (*koppelen*, *verbinden*, *aanmelden*), the test phase under two names on one
 * page (*de Alpha*, *de Alpha-fase*), and one person called *zij*. The glossary
 * has a row for each now (`GLOSSARY.md`). This holds the Dutch the dictionary
 * says, and the informal twins of a person's pages, to those rows, so that the
 * word that went does not come back in the next sentence somebody writes.
 *
 * Each rule names the keys it leaves alone and why. A key added to a list is
 * a decision somebody reads in review, which is the point of the list.
 *
 * The second batch added the two places (question 10 of the plan; the owner:
 * *"Account everywhere"*). Where somebody leaves is *the old account*, where
 * they go is *the new account*, and what acts there is *the provider*: it
 * refuses, answers, lists and keeps. The screens said *system*, *source*,
 * *destination*, *target* and *new home* for them, and in Dutch *systeem*,
 * *bron*, *bestemming* and *doel*. Both languages are held, because the
 * English had as many words as the Dutch.
 *
 * The third batch added the verb (question 3; the owner: *"Yes, kopiëren"*).
 * What happens to mail, files and other items is *kopiëren*, *copying*, on a
 * member's screens as on a person's own. *De migratie* stays the name of the
 * thing, and *migreren* what a person does as a whole: *Wilt u migreren?*
 * A reader hears in *uw mail wordt gemigreerd* that the mail goes away, and
 * *gekopieerd* says that the original stays.
 *
 * The fourth batch is the Dutch itself, which followed the English in a few
 * shapes (`VOICE.md`). One person was *zij* and *hun*, because English says
 * *they* of one. A sentence opened with *U vroeg* where Dutch says *U hebt
 * gevraagd*. A migration waited *op haar beurt*. The opening *Kon* is held by
 * `scripts/one-thought-then-a-full-stop.unit.test.ts`, which counts it in
 * every file a person reads from.
 *
 * The last part is the English for *pakket*. The screens said *tier* in 28
 * places and *package* in three, and the glossary's row said *package*. The
 * owner chose *plan* on 2026-12-28. Dutch says *pakket*, as it always did. The
 * code keeps its own name: a key, a placeholder or a field called `tier` is
 * not a word that somebody reads.
 */
import { describe, it, expect } from 'vitest';
import { STRINGS } from './strings.ts';
import { NL_JE } from './informal.ts';

const DUTCH: ReadonlyArray<readonly [string, string]> = [
  ...Object.entries(STRINGS.nl as Record<string, string>),
  ...Object.entries(NL_JE as Record<string, string>).map(([key, text]) => [`je · ${key}`, text] as const),
];

/** The keys whose Dutch says `word`, the listed ones left out. */
const saying = (word: RegExp, apart: ReadonlySet<string> = new Set()): string[] =>
  DUTCH.filter(([key, text]) => !apart.has(key.replace(/^je · /, '')) && word.test(text)).map(([key]) => key);

const ENGLISH: ReadonlyArray<readonly [string, string]> = Object.entries(STRINGS.en as Record<string, string>);

/** A text without its placeholders: `{source}` is a name the code fills in, not a word somebody reads. */
const read = (text: string): string => text.replace(/\{[^}]*\}/g, '');

/** The keys whose English says `word`, the listed ones left out. */
const sayingInEnglish = (word: RegExp, apart: ReadonlySet<string> = new Set()): string[] =>
  ENGLISH.filter(([key, text]) => !apart.has(key) && word.test(read(text))).map(([key]) => key);

/**
 * The Accounts page sorts accounts by what they are for, under the headings
 * *Sources* and *Destinations*, and a new one goes in one of the two. Those
 * are the page's own names for its two lists, kept by the plan (F38:
 * *"outside the heading Bestemmingen"*). The question it asks of a new one
 * names neither since 2026-12-29 (workplan 0189 T12).
 */
const THE_ACCOUNTS_PAGE_ITS_TWO_LISTS = ['connections.sources', 'connections.targets'];
/** The appliance's mapping file has fields called `source` and `target`, and the sentence names them. */
const THE_MAPPING_FILES_OWN_FIELDS = ['confirm.noMappings.more'];

describe('the Dutch says one word for one thing', () => {
  it('reads the dictionary and the informal twins, so an empty walk cannot pass', () => {
    expect(DUTCH.length).toBeGreaterThan(2000);
    expect(saying(/\bverbonden\b|\bverbinding\b/).length).toBeGreaterThan(5);
  });

  it('an account is *verbonden*, never *gekoppeld*', () => {
    const ANOTHER_SENSE = new Set([
      // An address change tied to a person: not an account joined to Ownpace.
      'addresses.peopleFailed',
      // A moved item matched to its old self.
      'autoApply.why',
      // The appliance's mounted folder.
      'confirm.noMappings.more',
      // The tester guide's part, by its own title on the site: *Als u Google koppelt*.
      'alpha.google.lead',
      'alpha.google.guide',
    ]);
    // *Loskoppelen* is another act: taking Cirrux Drive off an account.
    const koppelen = /(?<!los)(?<!losge)(?<!los te )\b(ge)?koppel(d|t|en|ing|ingen)?\b/i;
    expect(saying(koppelen, ANOTHER_SENSE)).toEqual([]);
  });

  it('the test phase is *de Alpha*, on every screen', () => {
    expect(saying(/Alpha-fase/)).toEqual([]);
  });

  it('one person is never *zij zelf*, and tries things *in* their own tempo', () => {
    expect(saying(/\bZij zelf\b/)).toEqual([]);
    expect(saying(/\bop (uw|je) eigen tempo\b/)).toEqual([]);
  });
});

describe('where somebody leaves is the old account, and where they go is the new account', () => {
  const KEPT = new Set([...THE_ACCOUNTS_PAGE_ITS_TWO_LISTS, ...THE_MAPPING_FILES_OWN_FIELDS]);

  it('says so often enough that an empty walk cannot pass', () => {
    expect(saying(/\b(het|uw|je) (oude|nieuwe) account\b/i).length).toBeGreaterThan(100);
    expect(sayingInEnglish(/\b(the|your) (old|new) account\b/i).length).toBeGreaterThan(100);
    expect(saying(/\b(oude|nieuwe) aanbieder\b/i).length).toBeGreaterThan(20);
    expect(sayingInEnglish(/\b(old|new) provider\b/i).length).toBeGreaterThan(20);
  });

  it('Dutch: never *het oude systeem*, *het nieuwe systeem*, *de twee systemen*, *doelsysteem*, *nieuwe thuis* or *uw nieuwe server*', () => {
    expect(saying(/\b(oude|nieuwe) systeem\b|\btwee systemen\b|doelsysteem|bronsysteem|nieuwe thuis/i)).toEqual([]);
    expect(saying(/\b(oude|nieuwe) server\b/i)).toEqual([]);
  });

  it('Dutch: *bron*, *bestemming* and *doel* only where the Accounts page names its two lists', () => {
    expect(saying(/\bbron(nen)?\b|bronkant|bronaccount/i, KEPT)).toEqual([]);
    expect(saying(/bestemming(en)?\b/i, KEPT)).toEqual([]);
    expect(saying(/\bhet doel\b|doelaccount|doelserver|doelkant/i, KEPT)).toEqual([]);
    // The lists are really there, so the exceptions are not dead.
    expect((STRINGS.nl as Record<string, string>)['connections.targets']).toBe('Bestemmingen');
    expect((STRINGS.nl as Record<string, string>)['connections.sources']).toBe('Bronnen');
  });

  it('English: never *the old system*, *the new system*, *the two systems*, *new home* or *your new server*', () => {
    expect(sayingInEnglish(/\b(old|new) system\b|\btwo systems\b|\bnew home\b/i)).toEqual([]);
    expect(sayingInEnglish(/\b(old|new) server\b/i)).toEqual([]);
  });

  it('English: *source*, *destination* and *target* only where the Accounts page names its two lists', () => {
    expect(sayingInEnglish(/\bsources?\b/i, KEPT)).toEqual([]);
    expect(sayingInEnglish(/\bdestinations?\b/i, KEPT)).toEqual([]);
    expect(sayingInEnglish(/\btargets?\b/i, KEPT)).toEqual([]);
    expect((STRINGS.en as Record<string, string>)['connections.targets']).toBe('Destinations');
    expect((STRINGS.en as Record<string, string>)['connections.sources']).toBe('Sources');
  });
});

describe('what happens to mail and files is kopiëren, and the thing is de migratie', () => {
  /** Any form of the verb, and never the noun: *migreert*, *gemigreerd*, *migreren*; not *migratie*. */
  const MIGREREN = /(gemigreerde?|migreert|migreerden?|migreren|\bmigreer)\b/i;
  const TO_MIGRATE = /\bmigrat(e|es|ed|ing)\b/i;

  /** What a person does as a whole: they migrate, away from one provider and to another. */
  const WHAT_A_PERSON_DOES = [
    'invite.subtitle',
    'access.note',
    'access.answers.noFrom',
    'start.from.heading',
    'start.what.heading',
    'start.what.needOne',
    'mappings.empty.hint',
    'account.google.connect.needsDomains',
    'setup.choose.sources',
    'setup.choose.targets',
    // The page nobody was looking for, which says it of Ownpace itself.
    'notFound.heading',
  ];
  /** An account or a person is migrated. No mail of theirs is said to go anywhere. */
  const AN_ACCOUNT_OR_A_PERSON = [
    'setup.box.subject_user_id.title',
    'setup.box.subject_user_id.detail',
    'setup.dropbox.consent.detail',
    'setup.graph.app_registration.detail',
    'setup.imap.app_password.detail',
    'grantLink.blurb',
    'hub.grantWithdrawn',
    'confirmed.passStopped.withdrawn',
    'start.who.peopleFailed',
  ];
  /** The button on Failures, and the sentence that names it: the migration goes on without the item. */
  const MIGRATE_WITHOUT_IT = ['failures.accept', 'failures.acceptAll', 'failures.group.accept', 'failures.acceptedLeave'];
  /**
   * Billing's own numbers. The conditions count a package in *gemigreerde
   * gegevens*, *data moved*, and Billing says the conditions' word for what
   * it counts. What happens to an item there is still *kopiëren*.
   */
  const WHAT_A_PACKAGE_IS_COUNTED_IN = [
    'billing.moved',
    'billing.moved.none',
    'billing.moved.failed',
    'billing.tierAlphaMoved',
    'billing.tierDecidedByBoth',
    'billing.tierDataMoved',
    'billing.ceiling.moved',
    'billing.ceiling.alphaMoved',
    'billing.pick.lead',
  ];
  /** What only an old link's page says, left as the owner read it (`a-persons-pages-say-kopieren`). */
  const ONLY_AN_OLD_LINKS_PAGE = ['grant.asking', 'view.who', 'view.notStarted.why'];

  const KEPT = new Set([
    ...WHAT_A_PERSON_DOES,
    ...AN_ACCOUNT_OR_A_PERSON,
    ...MIGRATE_WITHOUT_IT,
    ...WHAT_A_PACKAGE_IS_COUNTED_IN,
    ...ONLY_AN_OLD_LINKS_PAGE,
  ]);

  it('says kopiëren and copying often enough that an empty walk cannot pass', () => {
    expect(saying(/gekopieerd|kopieert|kopiëren/i).length).toBeGreaterThan(200);
    expect(sayingInEnglish(/\bcop(y|ies|ied|ying)\b/i).length).toBeGreaterThan(250);
  });

  it('Dutch: *gemigreerd*, *migreert* and *migreren* only where a person, an account or a package is meant', () => {
    expect(saying(MIGREREN, KEPT)).toEqual([]);
  });

  it('English: *migrate* as a verb only in those same places', () => {
    expect(sayingInEnglish(TO_MIGRATE, KEPT)).toEqual([]);
  });

  it('every key it leaves alone still says the verb in one language at least, so the list holds no dead entry', () => {
    const nl = STRINGS.nl as Record<string, string>;
    const en = STRINGS.en as Record<string, string>;
    expect([...KEPT].filter((key) => !MIGREREN.test(nl[key] ?? '') && !TO_MIGRATE.test(read(en[key] ?? '')))).toEqual([]);
  });

  it('the stage and the count say it, where a member looks first', () => {
    const nl = STRINGS.nl as Record<string, string>;
    expect(nl['state.stage.copying']).toBe('Wordt gekopieerd');
    expect(nl['confirm.progress.totalNotKnown']).toBe('{done} gekopieerd · totaal niet bekend');
    expect(nl['start.check.intro']).toMatch(/er wordt niets gekopieerd vóór Starten/);
    // *Kon niet worden gekopieerd* for one batch: a label says *Niet …*, with no *Kon* (VOICE.md).
    expect(nl['failures.title']).toBe('Niet gekopieerd');
  });
});

describe('the Dutch says it as a Dutch reader would', () => {
  /**
   * Several people or several things, where *zij*, *hun* and *hen* are right:
   * owners and administrators, the guests of an appointment, everybody a
   * file is shared with (*iedereen … met hen*), the copies, the kinds of
   * data, the addresses that keep their old one.
   */
  const MORE_THAN_ONE = new Set([
    'sharing.group.confirmFirst.why',
    'addresses.mapping.ended',
    'addresses.mapping.graceEnded',
    'billing.adminOnly',
    'confirm.progress.stopped.why',
    'confirm.progress.stoppedByYou.why',
    'finish.step2.doNotBlock',
    'settings.exportPolicy.consequence',
    'settings.exportPolicy.paper.consequence',
    'settings.kinds.consequence.why',
    'tenants.close.effect',
    'moves.refused.keptForGuests',
    'deletions.refused.keptForGuests',
  ]);
  /** *zij*, *hun* or *hen* as a word. Not the *zij-* of *de zij- of bovenknop*. */
  const THEY = /\b(zij|hun|hen)\b(?!-)/i;

  it('one person is never *zij*, *hun* or *hen*: Dutch has no *they* for one', () => {
    expect(saying(THEY, MORE_THAN_ONE)).toEqual([]);
  });

  it('every key that list leaves alone still says one of the three, so it holds no dead entry', () => {
    const nl = STRINGS.nl as Record<string, string>;
    expect([...MORE_THAN_ONE].filter((key) => !THEY.test(nl[key] ?? ''))).toEqual([]);
  });

  it('the person a migration is for is *de persoon van wie het account is*, and nobody is *gemigreerd*', () => {
    expect(saying(/\bdegene die gemigreerd wordt\b/i)).toEqual([]);
    expect(saying(/\bdegene van wie het account is\b/i)).toEqual([]);
    const nl = STRINGS.nl as Record<string, string>;
    expect(nl['grantLink.blurb']).toMatch(/^De persoon van wie het account is, geeft zelf toegang/);
  });

  it('what somebody did is said in the perfect: *U hebt gekozen*, not *U koos*', () => {
    const SIMPLE_PAST = /(^|[.!?:] )(U|Je) (vroeg|koos|meldde|gaf|kreeg|stuurde|maakte|startte|stopte|besloot)\b/;
    expect(saying(SIMPLE_PAST)).toEqual([]);
    expect((STRINGS.nl as Record<string, string>)['billing.pick.standing']).toMatch(/^U hebt \{tier\} gekozen\./);
  });

  it('a migration and a row are not yet *aan de beurt*, and a limit is *weer vrij*', () => {
    const nl = STRINGS.nl as Record<string, string>;
    expect(saying(/\bwacht op (haar|zijn) beurt\b/i)).toEqual([]);
    expect(nl['people.line.waitsForItsTurn']).toMatch(/^Is nog niet aan de beurt:/);
    expect(nl['deletions.all.waiting']).toBe('Nog niet aan de beurt');
    expect(saying(/\bzodra die reset\b/i)).toEqual([]);
    expect(nl['view.person.pause.ceiling.unknown']).toBe(nl['pause.ceiling.unknown']);
  });

  // 2026-12-28 (workplan 0189 T10): three Dutch lines named the button by its
  // English label, as in *Test controleert deze.* The button says *Testen*.
  it('a button is named as it reads: *Testen* does the checking, never the English *Test*', () => {
    const nl = STRINGS.nl as Record<string, string>;
    expect(nl['connections.test']).toBe('Testen');
    expect(saying(/\bTest (controleert|meet|leest|checkt)\b/)).toEqual([]);
    expect(nl['connections.intro']).toMatch(/Testen controleert ze/);
  });
});

describe('what Dutch calls *pakket* is a *plan* in English', () => {
  /**
   * Cirrux has storage tiers of its own, and this sentence is about theirs.
   * Dutch says *opslagniveau* there, not *pakket*.
   */
  const ANOTHER_PROVIDERS_OWN = new Set(['setup.cirrux.account_exists.detail']);

  it('says so often enough that an empty walk cannot pass', () => {
    expect(sayingInEnglish(/\bplans?\b/i).length).toBeGreaterThan(20);
    expect(saying(/\bpakket(ten)?\b/i).length).toBeGreaterThan(20);
  });

  it('never *tier* and never *package*', () => {
    expect(sayingInEnglish(/\btiers?\b/i, ANOTHER_PROVIDERS_OWN)).toEqual([]);
    expect(sayingInEnglish(/\bpackages?\b/i)).toEqual([]);
  });

  it('the sentence that is left alone still says *storage tier*, so the list holds no dead entry', () => {
    const en = STRINGS.en as Record<string, string>;
    expect([...ANOTHER_PROVIDERS_OWN].filter((key) => !/\bstorage tier\b/.test(en[key] ?? ''))).toEqual([]);
    expect((STRINGS.nl as Record<string, string>)['setup.cirrux.account_exists.detail']).toMatch(/opslagniveau/);
  });

  it('the request form asks which plan, and Billing lets somebody pick one', () => {
    const en = STRINGS.en as Record<string, string>;
    expect(en['access.tier']).toBe('Which plan looks right?');
    expect(en['billing.pick.title']).toBe('Pick a plan');
    expect((STRINGS.nl as Record<string, string>)['billing.pick.title']).toBe('Kies een pakket');
  });
});
