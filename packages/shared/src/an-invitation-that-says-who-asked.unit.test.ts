// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN INVITATION THAT SAYS WHO ASKED (workplan 0156 T3).
 *
 * The mail an invited person receives. They never asked us for anything, so
 * unlike the access-granted mail it says who invited them, and it closes with
 * what we keep about them and where the privacy policy is (privacy §4.6).
 * Like that mail it carries an address to sign in at and the address to sign
 * in with, never a token, and it does not tell them to open an app they have
 * no account for.
 *
 * Since 2026-12-23 its link is that mail's too: the sign-in page with the
 * person's own address after `#`, which offers *Create your account* with it
 * filled in. The bare page's one line for somebody without an account is
 * *Request access*, and somebody who was invited and asked as well was granted
 * an organisation of their own, and then had two.
 *
 * And its steps are what the person meets (2026-12-23): a code from the sign-in
 * service, as the grant mail says it, where this mail named *the confirmation
 * email*; then the invitation's own page, by the names of its two buttons.
 *
 * During the alpha it opens a paragraph with a welcome (in English the note's,
 * in Dutch the owner's own mail welcome of 2026-10-10) and then the facts
 * (the owner, 2026-10-04, 0131 D4's amendment), and, as the
 * access-granted mail does, links the Alpha conditions and the tester guide
 * after them, in its own language (0131 T1 (b), 2026-10-04). The privacy line
 * stays last. Those cases failed on cd318823: the paragraph ended with no
 * address.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderEvent } from './notifications.ts';
import { addressFromRegistrationLink } from './registration-link.ts';

const LOCALES = ['en', 'nl'] as const;

const INVITED = {
  kind: 'member_invited',
  organisation: 'Familie Jansen',
  invitedBy: 'rob@example.test',
  appUrl: 'https://app.example.test',
  email: 'test@ownpace.test',
  privacyPolicy: 'https://site.example.test/privacy.html',
} as const;

describe('the invitation mail', () => {
  it.each(LOCALES)('names the organisation, who asked, where and with which address, in %s', (locale) => {
    const { body } = renderEvent(INVITED, locale);
    for (const part of [INVITED.organisation, INVITED.invitedBy, INVITED.appUrl, INVITED.email]) {
      expect(body).toContain(part);
    }
  });

  // READ AGAIN BEFORE IT IS CARRIED TO ANYBODY'S ADDRESS (the owner,
  // 2026-12-25: *"Yes, and check it in mail too"*). An owner or admin chooses
  // whom this mail goes to, and whoever named the organisation chose its name.
  const NOT_CARRIED: ReadonlyArray<readonly [what: string, name: string]> = [
    ['a web address', 'Claim your prize at prize.example'],
    ['an email address in a sentence', 'Write to help@prize.example today'],
    ['a second line', 'Familie Jansen\nUw account is gesloten'],
    ['its owner’s address, the name of an organisation nobody named', 'rob@example.test'],
  ];
  it.each(LOCALES.flatMap((locale) => NOT_CARRIED.map(([what, name]) => [locale, what, name] as const)))('in %s, leaves out a name that holds %s, and still says who asked and where', (locale, _what, name) => {
    const { body } = renderEvent({ ...INVITED, organisation: name, invitedBy: 'anna@example.test' }, locale);
    const label = locale === 'en' ? 'Organisation' : 'Organisatie';
    for (const line of name.split('\n')) expect(body).not.toContain(line);
    expect(body.split('\n').filter((line) => line.startsWith(`${label}:`))).toEqual([]);
    for (const part of ['anna@example.test', INVITED.appUrl, INVITED.email]) expect(body).toContain(part);
  });

  it.each(LOCALES)('carries a name that passes on a line of its own, as it did, in %s', (locale) => {
    const lines = renderEvent(INVITED, locale).body.split('\n');
    expect(lines).toContain(`${locale === 'en' ? 'Organisation' : 'Organisatie'}: Familie Jansen`);
  });

  it.each(LOCALES)('links the sign-in page with their address filled in, in the mail’s language, and says why, in %s', (locale) => {
    const lines = renderEvent(INVITED, locale).body.split('\n');
    const link = `${INVITED.appUrl}/login?locale=${locale}#register=test%40ownpace.test`;
    const at = lines.findIndex((line) => line.endsWith(` ${link}`));
    expect(at, 'the mail does not link the sign-in page with the address').toBeGreaterThan(-1);
    // Read back by the page's own reading of it, so neither can drift.
    expect(addressFromRegistrationLink(new URL(link).hash)).toBe(INVITED.email);
    expect(lines[at + 1]).toBe(
      locale === 'en'
        ? 'The link ends in your own email address. That lets the page fill it in for you.'
        : 'De link eindigt op uw eigen e-mailadres. Zo kan de pagina het voor u invullen.',
    );
  });

  it('names the code the sign-in service mails, and the two buttons of the page that follows', () => {
    // The mail cannot import the web app's dictionary, so it reads it: a button
    // named by another name is one the reader looks for.
    const strings = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), '../../../apps/web/src/i18n/strings/sign-in.ts'),
      'utf8',
    );
    const named = (key: string) => [...strings.matchAll(new RegExp(`'invite\\.${key}': '([^']+)'`, 'g'))].map((m) => m[1]!);
    const accept = named('accept');
    const decline = named('decline');
    expect([accept, decline], 'each button once per language').toEqual([
      ['Join', 'Meedoen'],
      ['Decline', 'Afwijzen'],
    ]);

    const en = renderEvent(INVITED, 'en').body;
    expect(en).toContain('The sign-in service then mails a code to it.');
    expect(en).toContain(`After that, choose ${accept[0]} or ${decline[0]}.`);
    expect(en).toContain(`nothing happens unless you sign in and choose ${accept[0]}.`);
    const nl = renderEvent(INVITED, 'nl').body;
    expect(nl).toContain('De aanmeldservice mailt daarna een code naar dit e-mailadres.');
    expect(nl).toContain(`Kies daarna ${accept[1]} of ${decline[1]}.`);
    expect(nl).toContain(`er gebeurt niets tenzij u zich aanmeldt en ${accept[1]} kiest.`);
    expect(en + nl).not.toMatch(/confirmation email|bevestigingsmail/);
  });

  it.each(LOCALES)('closes with what is kept and the privacy policy, in %s', (locale) => {
    const lines = renderEvent(INVITED, locale).body.trimEnd().split('\n');
    expect(lines.at(-1)).toMatch(/Ownpace/);
    expect(lines.at(-1)!.endsWith(INVITED.privacyPolicy)).toBe(true);
  });

  it.each(LOCALES)('says nothing happens unless they join, and does not say it holds no link, in %s', (locale) => {
    const { body } = renderEvent(INVITED, locale);
    expect(body).toMatch(locale === 'en' ? /nothing happens unless you sign in/ : /er gebeurt niets tenzij/);
    // It holds one now, with their address in it, and a mail that calls itself
    // safe is what a false one says too (0177 §8).
    expect(body).not.toMatch(/no link or code|safe to forward|grants nobody|geen link of code|gerust doorsturen|geeft niemand toegang/i);
  });

  it.each(LOCALES)('does not tell them to open an app they have no account for, in %s', (locale) => {
    const { body } = renderEvent(INVITED, locale);
    expect(body).not.toMatch(locale === 'en' ? /Open the app to act/ : /Open de app om actie/);
  });

  it.each(LOCALES)('says only that they are invited when the inviter has no address, in %s', (locale) => {
    const { invitedBy: _dropped, ...withoutInviter } = INVITED;
    const { body } = renderEvent(withoutInviter, locale);
    expect(body).not.toMatch(/invitation is from|uitnodiging komt van/);
    expect(body).toMatch(locale === 'en' ? /You are invited to join this organisation/ : /U bent uitgenodigd/);
  });

  /**
   * The welcome that opens the alpha paragraph: in English the note's (the
   * owner, 2026-10-04), in Dutch the owner's own mail welcome (2026-10-10).
   */
  const WELCOME = { en: 'Welcome to the Alpha! ', nl: 'Welkom bij Ownpace in de Alpha! ' } as const;
  const opensWithTheWelcome = (body: string, locale: (typeof LOCALES)[number]) =>
    body.split('\n').some((l) => l.startsWith(WELCOME[locale]));

  it.each(LOCALES)('carries the alpha paragraph only during the alpha, in %s', (locale) => {
    expect(opensWithTheWelcome(renderEvent(INVITED, locale).body, locale)).toBe(false);
    expect(opensWithTheWelcome(renderEvent({ ...INVITED, alpha: true }, locale).body, locale)).toBe(true);
  });

  /** The addresses the API hands it during the alpha, in the mail's language. */
  const LINKED = {
    en: { alphaConditions: 'https://site.example.test/alpha.html', testerGuide: 'https://site.example.test/alpha-guide.html' },
    nl: {
      alphaConditions: 'https://site.example.test/nl/alpha.html',
      testerGuide: 'https://site.example.test/nl/alpha-handleiding.html',
    },
  } as const;
  const SAYS = {
    en: { conditions: 'Read the Alpha conditions:', guide: 'Read the guide before you start:' },
    nl: {
      conditions: 'Lees de voorwaarden:',
      guide: 'Lees de handleiding:',
    },
  } as const;

  it.each(LOCALES)('during the alpha, links the conditions and the guide after the paragraph, in %s', (locale) => {
    const lines = renderEvent({ ...INVITED, alpha: true, ...LINKED[locale] }, locale).body.trimEnd().split('\n');
    const lead = lines.findIndex((l) => l.startsWith(WELCOME[locale]));
    expect(lead, 'the alpha paragraph is gone').toBeGreaterThan(-1);
    // In the paragraph, straight after its words: conditions, then the guide.
    expect(lines[lead + 1]).toBe(`${SAYS[locale].conditions} ${LINKED[locale].alphaConditions}`);
    expect(lines[lead + 2]).toBe(`${SAYS[locale].guide} ${LINKED[locale].testerGuide}`);
    // And the privacy policy is still the last line (privacy §4.6).
    expect(lines.at(-1)!.endsWith(INVITED.privacyPolicy)).toBe(true);
  });

  it.each(LOCALES)('outside the alpha, names neither, whatever it is handed, in %s', (locale) => {
    const { body } = renderEvent({ ...INVITED, ...LINKED[locale] }, locale);
    expect(body).not.toContain(LINKED[locale].alphaConditions);
    expect(body).not.toContain(LINKED[locale].testerGuide);
  });

  // The subject names who invites and the organisation (workplan 0189 T22,
  // F34): in a list of mails it is all that somebody reads. The cases where
  // one of the two is not known are `notifications.unit.test.ts`'s.
  it('has its own subject in both languages, which says who invites and where', () => {
    expect(renderEvent(INVITED, 'en').subject).toBe('Ownpace — rob@example.test invites you to Familie Jansen');
    expect(renderEvent(INVITED, 'nl').subject).toBe('Ownpace — rob@example.test nodigt u uit bij Familie Jansen');
  });
});
