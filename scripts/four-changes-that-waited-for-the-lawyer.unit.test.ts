// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * FOUR CHANGES THAT WAITED FOR THE LAWYER (workplan 0139; the owner,
 * 2026-12-19: *"D: yes and now"*).
 *
 * Four changes to the texts a tester accepts were drafted and decided, and
 * then parked until the lawyer had read them. Meanwhile the texts said things
 * that were no longer true: that a person decides every request for access,
 * while a code lets its person in at once since alpha.21; that only
 * households take part, while the tester guide names family and
 * acquaintances; nothing of what a person's own pages show of the member who
 * sent the link; and *Free* in Dutch text, where Dutch copy says *Gratis*.
 * Asked on 2026-12-19 whether they go in now or after the lawyer, the owner
 * answered *"D: yes and now"*: now, because testers accept before the lawyer
 * reads. Nobody has accepted any version, so each goes in under 1.0, edited
 * in place:
 *
 *   (a) privacy §4.4, §5 and §9: a free gift is a recommendation, and a code
 *       lets its person in at once (workplan 0177 T7, the owner's *"Q1: yes"*;
 *       managed migration 0066), in the words drafted in #2198, but for one
 *       sentence the owner dropped the same day (*"drop the §4.4 sentence"*): that
 *       a declined request with a code lets the giver recommend someone
 *       else. §5 says that a person decides every request made without a
 *       code.
 *   (b) the Alpha conditions §1: private individuals, with their own accounts
 *       or those of family and acquaintances they help, as the tester guide
 *       says (workplan 0176 D19). Privacy §3 cites §1, and follows it.
 *   (c) privacy §4.6: how a person's own pages speak to them, and what those
 *       pages show of the member who sent the link (workplan 0176 T10, the
 *       owner's *"P: yes"*), in the words drafted in #2196.
 *   (d) the Dutch terms §6 and §8 name the free plan *Gratis* (workplan 0180
 *       L2).
 *
 * Each case holds the new words and refuses the old ones, in both languages
 * where the text has both, outside HTML comments: the briefings quote old
 * lines on purpose. White space is made single before comparing, as the
 * texts wrap their lines. The link page's sentence above the two links (0176
 * D18) is the app's, and its own test holds it
 * (`a-link-page-that-asks-one-thing-at-a-time`).
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');

/**
 * The text without its HTML comments, found by scanning rather than by a regular expression that
 * CodeQL reads as an incomplete HTML sanitizer: nothing is sanitized here, the files are our own. A
 * comment ends at the first `-->` after its `<!--`, as in Markdown, and one left open runs to the end.
 */
function withoutComments(text: string): string {
  let out = '';
  let at = 0;
  for (let open = text.indexOf('<!--'); open !== -1; open = text.indexOf('<!--', at)) {
    out += text.slice(at, open);
    const close = text.indexOf('-->', open + 4);
    if (close === -1) return out;
    at = close + 3;
  }
  return out + text.slice(at);
}

/** A file's prose: outside HTML comments, white space made single. */
const prose = (path: string): string => withoutComments(readFileSync(join(ROOT, path), 'utf8')).replace(/\s+/g, ' ');

const PRIVACY = { en: 'site/legal/privacy.md', nl: 'site/legal/privacy.nl.md' } as const;
const ALPHA = { en: 'site/legal/alpha.md', nl: 'site/legal/alpha.nl.md' } as const;
const TERMS_NL = 'site/legal/terms.nl.md';

describe('(a) privacy: a recommendation, and a code that lets its person in at once (0177 T7)', () => {
  const SAID = {
    en: [
      '**Recommendations.** If someone in the Alpha recommends you, we keep who recommended you, a fingerprint of the code (never the code itself), the card\'s language, when it was made, until when it is valid, and when it was used and for which request, or when it was withdrawn.',
      'If the giver gave us their name, whoever types the code sees it on that page, and in the email that lets them in.',
      'We keep no name, address or message of the person it is for.',
      'If you use a code, you are let in at once: we keep your request like any request that is granted, marked as a recommendation from the giver, and the giver sees that the code was used.',
      'If you say at the door that your address is a Google account you want to move, we keep that answer with your request, and enter the address in the list of test users that Google keeps for our app (§6).',
      "A recommendation is deleted with the giver's organisation.",
      "| A recommendation (§4.4) | Letting a member recommend someone, letting that person in, recognising their request as the member's recommendation, and showing whoever types the code the giver's name, if they gave one | Contract with the giver; for your request, steps you ask for before a contract (Art. 6(1)(b)) |",
      "| A recommendation (§4.4) | Until the giver's organisation is deleted. |",
      'We make no decision about you by automated means alone: a member of staff decides every request for access made without a code, and with a code you are let in at once, on the recommendation of the member who made it (§4.4).',
    ],
    nl: [
      '**Aanbevelingen.** Als iemand in de Alpha u aanbeveelt, bewaren we wie u aanbeval, een vingerafdruk van de code (nooit de code zelf), de taal van de kaart, wanneer die werd gemaakt, tot wanneer die geldig is, en wanneer die werd gebruikt en voor welke aanvraag, of wanneer die werd ingetrokken.',
      'Heeft de gever ons een naam gegeven, dan ziet wie de code typt die naam op die pagina, en in de e-mail waarmee die wordt toegelaten.',
      'We bewaren geen naam, adres of boodschap van degene voor wie die is.',
      'Gebruikt u een code, dan wordt u meteen toegelaten: we bewaren uw aanvraag zoals elke aanvraag die is toegekend, gemarkeerd als aanbeveling van de gever, en de gever ziet dat de code is gebruikt.',
      'Zegt u bij het gebruiken van de code dat uw e-mailadres een Google-account is waar u weg wilt, dan bewaren we dat antwoord bij uw aanvraag, en zetten we het adres op de lijst van testgebruikers die Google voor onze app bijhoudt (§6).',
      'Een aanbeveling wordt verwijderd met de organisatie van de gever.',
      '| Een aanbeveling (§4.4) | Een lid iemand laten aanbevelen, die persoon toelaten, een aanvraag als die aanbeveling herkennen, en wie de code typt de naam van de gever tonen, als die er een gaf | Overeenkomst met de gever; voor uw aanvraag: stappen die u vóór een overeenkomst vraagt (art. 6 lid 1 sub b) |',
      '| Een aanbeveling (§4.4) | Tot de organisatie van de gever wordt verwijderd. |',
      'We nemen geen besluit over u dat alleen op geautomatiseerde verwerking berust: over elke aanvraag voor toegang zonder code beslist een medewerker, en met een code wordt u meteen toegelaten, op aanbeveling van het lid dat die code maakte (§4.4).',
    ],
  } as const;

  /**
   * What the policy said before: a gift, given back on a decline, and a person deciding every request.
   * And the sentence #2198 drafted for a declined request with a code, which the owner dropped on
   * 2026-12-19 (*"drop the §4.4 sentence"*).
   */
  const GONE = {
    en: [
      '**Gifts.**',
      'the giver gets the gift back',
      '| A gift (§4.4) |',
      'a person decides every request for access.',
      'a person decides every request for access made without a code',
      'If we decline a request that came with a code',
    ],
    nl: [
      '**Cadeaus.**',
      'krijgt de gever het cadeau terug',
      '| Een cadeau (§4.4) |',
      'over elke aanvraag voor toegang beslist een mens.',
      'zonder code beslist een mens',
      'Wijzen wij een aanvraag af die met een code kwam',
    ],
  } as const;

  it.each(['en', 'nl'] as const)('%s: says it', (locale) => {
    const text = prose(PRIVACY[locale]);
    for (const sentence of SAID[locale]) expect(text, PRIVACY[locale]).toContain(sentence);
  });

  it.each(['en', 'nl'] as const)('%s: and no longer says what it replaced', (locale) => {
    const text = prose(PRIVACY[locale]);
    for (const old of GONE[locale]) expect(text, PRIVACY[locale]).not.toContain(old);
  });
});

describe('(b) the Alpha conditions §1: family and acquaintances, as the tester guide says (0176 D19)', () => {
  const SAID = {
    en: '**Private individuals only.** You take part as a private individual, with your own accounts, or those of family and acquaintances you help.',
    nl: '**Alleen particulieren.** U doet mee als particulier, met uw eigen accounts, of die van familie en kennissen die u helpt.',
  } as const;
  const GONE = {
    en: ['Households only.', "with your own accounts or your family's."],
    nl: ['Alleen huishoudens.', 'met uw eigen accounts of die van uw gezin.'],
  } as const;
  /** Privacy §3 cites §1 for who takes part. */
  const CITED = {
    en: { said: '**During the Alpha**, only private individuals take part (Alpha conditions §1).', gone: 'only households take part' },
    nl: { said: '**Tijdens de Alpha** doen alleen particulieren mee (§1 van de Voorwaarden voor de Alpha).', gone: 'alleen huishoudens mee' },
  } as const;

  it.each(['en', 'nl'] as const)('%s: §1 says it, and no longer says households', (locale) => {
    const text = prose(ALPHA[locale]);
    expect(text, ALPHA[locale]).toContain(SAID[locale]);
    for (const old of GONE[locale]) expect(text, ALPHA[locale]).not.toContain(old);
  });

  it.each(['en', 'nl'] as const)('%s: privacy §3 cites §1 in its new words', (locale) => {
    const text = prose(PRIVACY[locale]);
    expect(text, PRIVACY[locale]).toContain(CITED[locale].said);
    expect(text, PRIVACY[locale]).not.toContain(CITED[locale].gone);
  });
});

describe('(c) privacy §4.6: a person’s own pages, and the member they show (0176 T10)', () => {
  const SAID = {
    en: [
      '**The people you migrate for.** To group a person\'s migrations you give them a name, and if you like an email address for their grant links, and how their own pages speak to them: Dutch with *u*, Dutch with *je*, or English. We keep all three until you delete that person or your data is erased.',
      "**You, on the pages of the people you send a link to.** If you give a name and a phone number of your own, under *Team & organisation* or where you make a link, the pages of the people you send a link to show them: your name, and your number as something to check, or your organisation's where you gave none.",
      'The link page also shows the address you sign in with; the progress page shows no address of yours.',
      'For a copy that goes to an account your organisation set up, the progress page says that you can open the copy there too.',
      'Your name and number stay until you remove them, leave the organisation, or its data is erased.',
    ],
    nl: [
      "**De mensen voor wie u migreert.** Om iemands migraties bij elkaar te houden, geeft u die persoon een naam, en als u wilt een e-mailadres voor de toegangslinks, en hoe de eigen pagina's die persoon aanspreken: Nederlands met *u*, Nederlands met *je*, of Engels. We bewaren alle drie tot u die persoon verwijdert of uw gegevens worden gewist.",
      "**U, op de pagina's van de mensen naar wie u een link stuurt.** Geeft u een eigen naam en telefoonnummer op, bij *Team & organisatie* of waar u een link maakt, dan tonen de pagina's van de mensen naar wie u een link stuurt die: uw naam, en uw nummer om na te gaan, of dat van uw organisatie als u er geen opgaf.",
      'De pagina van de link toont ook het adres waarmee u inlogt; de voortgangspagina toont geen adres van u.',
      'Voor een kopie naar een account dat uw organisatie instelde, zegt de voortgangspagina dat u de kopie daar ook kunt openen.',
      'Uw naam en nummer blijven tot u ze verwijdert, de organisatie verlaat, of de gegevens ervan worden gewist.',
    ],
  } as const;
  const GONE = {
    en: 'We keep both until you delete that person',
    nl: 'We bewaren beide tot u die persoon',
  } as const;
  // The line named one place where a member gives a name and a number, Team & organisation. The
  // form that makes a link asks for both too (the name since 0176, the number since 0189 T15), so
  // since 2026-12-29 the line names both places, on the owner's word (workplan 0139).
  const ONE_PLACE = {
    en: 'of your own under *Team & organisation*',
    nl: 'Geeft u bij *Team & organisatie*',
  } as const;

  it.each(['en', 'nl'] as const)('%s: says it, and no longer keeps "both"', (locale) => {
    const text = prose(PRIVACY[locale]);
    for (const sentence of SAID[locale]) expect(text, PRIVACY[locale]).toContain(sentence);
    expect(text, PRIVACY[locale]).not.toContain(GONE[locale]);
    expect(text, PRIVACY[locale]).not.toContain(ONE_PLACE[locale]);
  });
});

describe('(d) the Dutch terms name the free plan Gratis (0180 L2)', () => {
  it('in §6 and §8, as Dutch copy does', () => {
    const text = prose(TERMS_NL);
    expect(text).toContain('**Gratis is gratis**: voor één persoon, 12 migraties tegelijk en tot 150 GB');
    expect(text).toContain('Op Gratis wordt niets gefactureerd');
    expect(text).toContain('een maand op Gratis betaalt niets.');
  });

  it('and nowhere Free, the English name', () => {
    expect(prose(TERMS_NL).match(/\bFree\b/g) ?? []).toEqual([]);
  });
});
