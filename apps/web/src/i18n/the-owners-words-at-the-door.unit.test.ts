// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * THE OWNER'S WORDS AT THE DOOR (the owner's answers of 2026-10-18 to the UX
 * sweep's word choices: sign-in, the first screens and the grant page).
 *
 * Each line below was the owner's own, from the text review of 2026-10-10, and
 * the sweep found a defect in it that only the owner could choose to fix: an
 * abbreviation (*zsm.*), English words in Dutch (*support*, *Service status*),
 * a comma splice, a pun, a Dutch sentence that said the opposite of its
 * English, a sign-out word that was not the pair of the sign-in word, and
 * *provider* where the rest of the Dutch says *aanbieder*. The owner chose
 * the words pinned here; the tagline is the owner's own.
 *
 * Literals, not the dictionary read back, so a word changed without the
 * owner is seen here.
 */
import { describe, it, expect } from 'vitest';
import { STRINGS } from './strings.ts';

const en = STRINGS.en as Record<string, string>;
const nl = STRINGS.nl as Record<string, string>;

describe('the owner’s words of 2026-10-18', () => {
  it('signs in with Aanmelden and out with Afmelden, in one pair', () => {
    expect(nl['login.title']).toBe('Aanmelden bij Ownpace');
    expect(nl['nav.signOut']).toBe('Afmelden');
    expect(nl['acceptance.notNow']).toBe('Nu niet, afmelden');
    expect(nl['acceptance.forbidden']).toBe(
      'Dit account heeft geen toegang tot deze organisatie. Meld u af en meld u opnieuw aan met het account waarmee u bent uitgenodigd.',
    );
    const other = Object.entries(nl).filter(([, v]) => /uitlog|log\s+uit\b/i.test(v));
    expect(other.map(([k]) => k), 'Dutch that still signs out with uitloggen').toEqual([]);
  });

  it('gives the same advice about asking again in both languages', () => {
    expect(en['login.noOrganisation.already.why']).toBe(
      "Asking again doesn't help: a second request while the first is open is not recorded twice.",
    );
    expect(nl['login.noOrganisation.already.why']).toBe(
      'Nogmaals aanvragen helpt niet: een tweede aanvraag terwijl de eerste openstaat, wordt niet dubbel vastgelegd.',
    );
  });

  it('says what moves under the sign-in title, in the owner’s own words', () => {
    expect(en['login.tagline']).toBe('Your mail, calendars, tasks, contacts and files back to Europe.');
    expect(nl['login.tagline']).toBe('Uw e-mail, agenda\'s, taken, contacten en bestanden terug naar Europa.');
  });

  it('writes the four entry lines without an abbreviation, English words or a comma splice', () => {
    expect(nl['invite.skipHelp']).toBe('Kiest u nu niet, dan vragen wij het opnieuw bij uw volgende aanmelding.');
    expect(en['report.lead']).toBe('Tell us what happened. We read every report and will contact you by email.');
    // 2026-12-28 (workplan 0189 T7, small finding k): the Dutch promised *zo
    // snel mogelijk*, a speed the English and the conditions do not promise. It
    // now says what the English says. Changed under the owner's answer of
    // 2026-12-27, *"Change them, list them"*, and listed in that pull request.
    expect(nl['report.lead']).toBe('Wat is er aan de hand? Wij lezen elke melding en antwoorden per e-mail.');
    expect(en['acceptance.fault.read']).toBe('Something went wrong on our side. Try again later, or write to us.');
    expect(nl['acceptance.fault.read']).toBe('Er ging bij ons iets mis. Probeer het later opnieuw, of schrijf ons.');
    expect(en['status.link']).toBe('Service status');
    expect(nl['status.link']).toBe('Servicestatus');
    // Not chosen: the invitation's subtitle keeps the owner's words.
    expect(en['invite.subtitle']).toBe('Join if you want to migrate.');
    expect(nl['invite.subtitle']).toBe('Wilt u migreren?');
  });

  // 2026-11-25 (workplan 0174 T6): a link connects every account a person
  // can grant, not Google's alone (the owner: "I want all sources/targets that
  // supports granting to be able to use the others-grant-page"), so the line
  // that said only Google is re-pinned in the same sentence shape. The Dutch's
  // last sentence is the owner's read of 2026-11-25 ("all ok, advice yes").
  it('says who signs in to a linked account in whole English sentences, the Dutch in the same shape', () => {
    // 2026-12-28 (workplan 0189 T10, §11): the English said *you never hold
    // those credentials* and *where no link can reach*. It now says what the
    // Dutch says, which is the owner's sentence: the passwords never reach
    // you, and where a link cannot be used. Changed under the owner's answer
    // of 2026-12-27, *"Change them, list them"*, and listed in that pull request.
    expect(en['start.who.someoneElse.line']).toBe(
      'They connect their own accounts, so their passwords never reach you. Where a link cannot be used, you sign in together.',
    );
    // 2026-12-27, the owner on question 9 of workplan 0189: *"Use the name"*.
    // Dutch has no *they* for one person, so the line names the person, and
    // says *Die persoon* until a name is typed. The rest is the owner's
    // sentence of 2026-11-25, word for word.
    expect(nl['start.who.someoneElse.line.named']).toBe(
      '{person} verbindt de eigen accounts zelf, zodat u de wachtwoorden nooit in handen krijgt. Waar geen link werkt, meldt u zich samen aan.',
    );
    expect(nl['start.who.someoneElse.line']).toBe(
      'Die persoon verbindt de eigen accounts zelf, zodat u de wachtwoorden nooit in handen krijgt. Waar geen link werkt, meldt u zich samen aan.',
    );
    // English has a *they* for one person: both forms keep the owner's words.
    expect(en['start.who.someoneElse.line.named']).toBe(en['start.who.someoneElse.line']);
  });

  it('asks what is moving in Dutch postvakken, the glossary’s word for a mailbox', () => {
    expect(nl['access.noteHint']).toBe('Ongeveer hoeveel postvakken en bestanden, hoe groot, en waarvandaan; één zin is genoeg.');
  });
});

describe('a provider is an aanbieder in Dutch (GLOSSARY.md)', () => {
  it('no Dutch sentence says provider, outside a name filled in and the identity provider', () => {
    const said = Object.entries(nl)
      .filter(([, v]) => /\bproviders?\b/i.test(v.replace(/\{[^}]*\}/g, '')))
      .map(([k]) => k);
    expect(said).toEqual([]);
  });

  it('the grant page and the progress page say it in the owner’s chosen words', () => {
    expect(nl['grant.asking']).toBe(
      '{organisation} migreert uw e-mail, agenda en bestanden naar een nieuwe aanbieder en heeft uw toestemming nodig om te lezen wat u nu bewaart.',
    );
    expect(nl['view.who']).toBe('{organisation} migreert uw e-mail, agenda en bestanden naar een nieuwe aanbieder.');
    // A person's own two pages say *kopiëren* (2026-11-26, workplan 0176 D1, T2): the link
    // page's first screen says who wants to copy what, and the progress page who copies it.
    expect(nl['grant.person.whatMany']).toMatch(/^\{who\} wil uw \{what\} kopiëren\./);
    expect(nl['view.person.who']).toBe(
      '{who} kopieert uw e-mail, agenda en bestanden naar een nieuwe aanbieder. Op deze pagina ziet u hoe ver dat is.',
    );
    expect(nl['view.failure.rateLimited']).toBe(
      'Uw aanbieder vroeg ons (automatisch) rustiger aan te doen. Dit gaat vanzelf verder.',
    );
    expect(nl['failure.rateLimited']).toBe(
      'De aanbieder vroeg ons (automatisch) om rustiger aan te doen. Er is niets mis: dit pauzeert en hervat vanzelf.',
    );
    expect(nl['pause.ceiling.why']).toMatch(/^Deze limiet is van uw oude aanbieder, niet van ons\. /);
  });
});

/**
 * The owner's decisions of 2026-11-26, change 2: the near-free wording fixes
 * on the pages a family member sees and the start wizard's choice for them.
 */
describe('the owner’s wording fixes of 2026-11-26', () => {
  it('the start wizard: someone new, and they sign in themselves', () => {
    expect(nl['start.who.someoneNew']).toBe('Iemand nieuw');
    // It read *Zij zelf, met een link* until 2026-12-27 (workplan 0189, question
    // 9; the owner: *"Use the name"*): with the name where there is one.
    expect(nl['start.who.someoneElse.named']).toBe('{person} zelf, met een link');
    expect(nl['start.who.someoneElse']).toBe('Die persoon zelf, met een link');
    expect(en['start.who.someoneElse']).toBe('They do, with a link');
    expect(en['start.who.someoneElse.named']).toBe('They do, with a link');
  });

  it('a migration in cutover is switching over, not switched', () => {
    expect(nl['state.lifecycle.cutover']).toBe('Bezig met overstappen');
  });

  it('a connected account on a person’s link needs nothing more, in Dutch too', () => {
    expect(en['grant.person.connected']).toBe('Connected. Nothing more is needed for this account.');
    expect(nl['grant.person.connected']).toBe('Verbonden. Voor dit account hoeft u niets meer te doen.');
  });

  it('says what is moving as email, calendar and files, not "and/or content"', () => {
    // `grant.person.asking` left with the cards; a person's progress page says it (2026-11-26,
    // workplan 0176 T1, T2).
    for (const key of ['grant.asking', 'view.person.who', 'view.who']) {
      expect(en[key]).toContain('your email, calendar and files');
      expect(en[key]).not.toMatch(/and\/or|account \/ content/);
      expect(nl[key]).toContain('uw e-mail, agenda en bestanden');
    }
  });
});
