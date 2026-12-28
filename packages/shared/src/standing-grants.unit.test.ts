// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The permission only the customer can take back (workplan 0085 T4b).
 *
 * Two properties, and the second is the one that keeps this honest:
 *
 *  1. the reminder appears for the providers where a grant really does persist;
 *  2. it does NOT appear for the ones where it does not. A reminder attached to
 *     a plain IMAP password — which has no consent object in any console —
 *     would be noise, and noise is how people learn to skim past the reminders
 *     that matter.
 */

import { describe, it, expect } from 'vitest';
import {
  standingGrantsFor,
  standingGrantReminders,
  leavesAStandingGrant,
  grantIds,
  identifiersWithStandingGrants,
  credentialRetirementsFor,
  identifiersWithRetirableCredentials,
  accessThatOutlivesErasure,
} from './standing-grants.ts';

describe('standing grants', () => {
  it('names a grant for the providers that keep one', () => {
    // The five where consent outlives the token: an Entra ADMIN consent, a
    // Microsoft USER consent, a Google account authorization, a Dropbox app
    // link, a Box admin auth.
    //
    // Microsoft appears twice on purpose (workplan 0114). The two grants share
    // a provider and nothing else: `microsoft` is the admin consent an
    // administrator removes in an Entra tenant, often over other people's
    // mailboxes; `microsoft-account` is the signed-in person's own delegated
    // consent, removed by them, in a different console, over their own data.
    // Telling somebody who pressed a button that they need an administrator is
    // a dead end at the moment they are trying to leave — and the reverse is
    // worse, leaving a tenant-wide permission live while an admin believes it
    // is gone.
    expect([...grantIds()].sort()).toEqual([
      'box',
      'dropbox',
      'google',
      'microsoft',
      'microsoft-account',
    ]);
  });

  it('answers in BOTH vocabularies, because this product uses both', () => {
    // A stored `connection.kind` and a wizard source type name the same
    // provider differently, and they do not line up. Keying on one would have
    // made the reminder silently never fire for callers holding the other —
    // the customer told nothing, and nothing looking wrong.
    expect(standingGrantsFor(['o365'])[0]?.id).toBe('microsoft');
    expect(standingGrantsFor(['graph'])[0]?.id).toBe('microsoft');
    expect(standingGrantsFor(['oauth2'])[0]?.id).toBe('microsoft');
    expect(standingGrantsFor(['google_drive'])[0]?.id).toBe('google');
    expect(standingGrantsFor(['google-drive'])[0]?.id).toBe('google');
  });

  it('reminds once per grant, not once per connector', () => {
    // Three Google connectors share ONE account authorization. Three reminders
    // pointing at the same page would teach the reader to skim.
    const reminders = standingGrantReminders(
      ['gmail', 'google_drive', 'google_calendar'],
      'en',
    );
    expect(reminders).toHaveLength(1);
  });

  it('says nothing about a password-based connection', () => {
    // No consent object exists for these. Inventing one would be a reminder to
    // go and remove something that is not there.
    for (const kind of ['imap', 'caldav', 'carddav', 'webdav', 'jmap', 'nextcloud']) {
      expect(leavesAStandingGrant(kind), kind).toBe(false);
    }
    expect(standingGrantsFor(['imap', 'jmap'])).toEqual([]);
  });

  it('returns nothing at all when nothing applies', () => {
    // So a caller renders no section, rather than an empty heading.
    expect(standingGrantReminders(['imap'], 'en')).toEqual([]);
    expect(standingGrantReminders([], 'nl')).toEqual([]);
  });

  it('reminds only about the providers this tenant actually used', () => {
    const reminders = standingGrantReminders(['o365', 'imap'], 'en');
    expect(reminders).toHaveLength(1);
    expect(reminders[0]?.body).toMatch(/Microsoft Entra/);
  });

  it('is bilingual, and the destination is not translated', () => {
    for (const kind of identifiersWithStandingGrants()) {
      const [en] = standingGrantReminders([kind], 'en');
      const [nl] = standingGrantReminders([kind], 'nl');
      expect(en, kind).toBeDefined();
      expect(nl, kind).toBeDefined();
      expect(nl!.body, kind).not.toBe(en!.body);
      // `where` is a URL or a path through somebody else's console — the same
      // rule as a credential field name: it is the literal thing to go to.
      expect(nl!.where, kind).toBe(en!.where);
      expect(nl!.heading, kind).toBe(en!.heading);
    }
  });

  it('tells the person it is theirs to do, not ours', () => {
    // The whole point. Every message has to make clear the grant persists until
    // THEY remove it — a "revoke access" button that only deleted our row would
    // leave the grant standing while saying it was gone.
    for (const kind of identifiersWithStandingGrants()) {
      const [en] = standingGrantReminders([kind], 'en');
      expect(en!.body, kind).toMatch(/stays|remains/i);
      expect(en!.body, kind).toMatch(/until (you|an administrator)/i);
    }
  });
});

describe('the completion report carries it (workplan 0085 T4b)', () => {
  it('names the grant on a finished Microsoft → JMAP migration', async () => {
    const { buildCompletionReport, renderCompletionReportMarkdown } = await import(
      './completion-report.ts'
    );
    const report = buildCompletionReport({
      mappingId: 'm1',
      sourceType: 'graph',
      targetType: 'jmap',
      lifecycle: 'done',
      generatedAt: '2026-08-18T12:00:00.000Z',
      domains: [{ domain: 'email', state: 'completed' } as never],
      moves: [],
      deletions: [],
      failures: [],
    });
    expect(report.standingGrants.map((g) => g.id)).toEqual(['microsoft']);

    const md = renderCompletionReportMarkdown(report);
    // The section exists, and says whose job it is.
    expect(md).toContain('Access you granted, which only you can withdraw');
    expect(md).toContain('Nobody can do that for you');
    expect(md).toContain('entra.microsoft.com');
  });

  const reportFor = async (sourceType: string, targetType: string) => {
    const { buildCompletionReport, renderCompletionReportMarkdown } = await import(
      './completion-report.ts'
    );
    const report = buildCompletionReport({
      mappingId: 'm2',
      sourceType,
      targetType,
      lifecycle: 'done',
      generatedAt: '2026-08-18T12:00:00.000Z',
      domains: [{ domain: 'email', state: 'completed' } as never],
      moves: [],
      deletions: [],
      failures: [],
    });
    return { report, md: renderCompletionReportMarkdown(report) };
  };

  it('an IMAP-only migration is reminded about the password, not passed over', async () => {
    // This test used to assert the opposite, on the reasoning that a password
    // connection leaves "no consent object sitting in a console". True, and
    // beside the point (owner, 2026-08-18): the app password we were given
    // still authenticates after we delete our copy, so somebody finishing an
    // IMAP migration is exactly who needs telling.
    const { report, md } = await reportFor('imap', 'imap');

    // No CONSENT — that part of the old reasoning was right.
    expect(report.standingGrants).toEqual([]);
    // But there is something outstanding, and it is a password.
    expect(report.outlivingAccess.map((a) => a.category)).toEqual(['credential']);
    expect(md).toContain('Access you granted, which only you can withdraw');
    expect(md).toContain('Passwords that still work');
    expect(md).toMatch(/app password/i);
  });

  it('shows passwords above permissions when a migration leaves both', async () => {
    const { md } = await reportFor('imap', 'graph');
    expect(md.indexOf('Passwords that still work')).toBeLessThan(
      md.indexOf('Permissions you granted'),
    );
  });

  it('says nothing when nothing is left behind', async () => {
    // No empty heading: a section with nothing under it reads as a bug and
    // trains people to skim past the real ones. Note this needs an
    // UNRECOGNISED type — every connection kind the schema actually allows now
    // leaves either a consent or a credential, which is the point.
    const { report, md } = await reportFor('nothing_we_know_of', 'nothing_we_know_of');

    expect(report.outlivingAccess).toEqual([]);
    expect(md).not.toContain('only you can withdraw');
  });
});

// ---------------------------------------------------------------------------
/**
 * The credential half (owner's finding, 2026-08-18).
 *
 * The consent list used to be the whole story, on the reasoning that a
 * password connection has "no consent object sitting in a console". True, and
 * beside the point: there is very often a **credential** object — an app
 * password we deleted our copy of that still authenticates. The risk is the
 * same shape, so the reminder has to exist.
 */
describe('credentials that outlive our erasure', () => {
  it.each(['nextcloud', 'proton', 'imap', 'jmap', 'caldav', 'carddav', 'webdav', 'selfhosted_mail', 'soverin', 'cirrux', 'infomaniak'])(
    '%s leaves a credential the customer has to retire',
    (kind) => {
      const found = credentialRetirementsFor([kind]);
      expect(found, `${kind} has no retirement entry`).toHaveLength(1);
      expect(found[0]!.where.length).toBeGreaterThan(10);
    },
  );

  it('every password-shaped connection kind is covered', () => {
    // The coverage lock. A kind added to the schema without an entry here is a
    // credential nobody is ever told about — silent, and indistinguishable
    // from "nothing to do".
    const PASSWORD_KINDS = [
      'imap', 'jmap', 'caldav', 'carddav', 'webdav',
      'nextcloud', 'proton', 'soverin', 'cirrux', 'infomaniak', 'selfhosted_mail',
    ];
    const covered = new Set(identifiersWithRetirableCredentials());
    expect(PASSWORD_KINDS.filter((k) => !covered.has(k))).toEqual([]);
  });

  it('cirrux names the screen Cirrux names, and the app password, in both languages (workplan 0160)', () => {
    // Cirrux publishes where an app password lives (https://cirrux.co/help/setup),
    // so this is an exact screen, as Apple's and Nextcloud's are, and not the
    // generic "your mail provider's settings".
    const [item] = credentialRetirementsFor(['cirrux']);
    expect(item?.id).toBe('cirrux');
    expect(item!.whatTheyCallIt).toBe('Settings → Mailboxes → your mailbox → Passwords');
    expect(item!.where).toContain('https://mail.cirrux.co/settings/mailboxes');
    expect(item!.en).toMatch(/app password[^.]*still works/i);
    expect(item!.nl).toContain('app-wachtwoord');
    expect(item!.nl).toContain('Passwords');
  });

  it('infomaniak names BOTH places, because the account held two passwords (workplan 0161)', () => {
    // The sync login's app password lives on the Manager's application
    // passwords page (FAQ 2855); the mailbox's password is a device on the
    // address's Devices tab (FAQ 1321). A sentence naming one of them would
    // leave the other working, with nobody told.
    const [item] = credentialRetirementsFor(['infomaniak']);
    expect(item?.id).toBe('infomaniak');
    expect(item!.whatTheyCallIt).toContain('Application passwords');
    expect(item!.whatTheyCallIt).toContain('Devices');
    expect(item!.where).toContain('https://manager.infomaniak.com/v3/ng/profile/user/connection-history/application-password');
    expect(item!.where).toContain('Mail Service');
    expect(item!.where).toContain('Devices');
    for (const words of [item!.en, item!.nl]) {
      expect(words).toContain('Application passwords');
      expect(words).toContain('Devices');
    }
    expect(item!.en).toMatch(/two passwords[^.]*still work/i);
    expect(item!.nl).toContain('app-wachtwoord');
  });

  it('cirrux says where the Drive sign-in is ended at Cirrux, since no app can end it (workplan 0160)', () => {
    // Cirrux's Security page lists the apps a person authorized, each revocable
    // there (https://cirrux.co/help/security); its labels stay in English.
    const [item] = credentialRetirementsFor(['cirrux']);
    for (const text of [item!.en, item!.nl]) {
      expect(text).toContain('Settings → Security');
      expect(text).toContain('30');
    }
  });

  it('says the credential STILL WORKS, which is the whole point', () => {
    for (const kind of ['imap', 'nextcloud', 'proton', 'webdav']) {
      const [item] = credentialRetirementsFor([kind]);
      expect(item!.en, kind).toMatch(/still works|keeps working/i);
    }
  });

  it('the vague ones name what to look for, since we cannot name the screen', () => {
    // We do not know which mail provider they use. We do know what the thing
    // is called, and that is the half they cannot supply.
    const [item] = credentialRetirementsFor(['imap']);
    expect(item!.where).toMatch(/app password/i);
    expect(item!.en).toMatch(/belongs to your provider/i);
  });

  it('deduplicates, so one Google-shaped answer is not repeated per domain', () => {
    expect(credentialRetirementsFor(['caldav', 'carddav', 'webdav'])).toHaveLength(1);
  });

  it('an OAuth kind leaves a consent, not a credential', () => {
    expect(credentialRetirementsFor(['o365'])).toEqual([]);
    expect(credentialRetirementsFor(['gmail'])).toEqual([]);
  });
});

describe('accessThatOutlivesErasure', () => {
  it('puts credentials before consents', () => {
    // A consent is a permission sitting unused; a live app password is a
    // working way in. If somebody reads one item and stops, it should be that.
    const items = accessThatOutlivesErasure(['o365', 'imap'], 'en');

    expect(items.map((i) => i.category)).toEqual(['credential', 'consent']);
  });

  it('returns both halves for a tenant that used both', () => {
    const items = accessThatOutlivesErasure(['gmail', 'nextcloud'], 'en');
    expect(items.map((i) => i.id).sort()).toEqual(['google', 'nextcloud']);
  });

  it('is empty when nothing applies, so no empty heading is rendered', () => {
    expect(accessThatOutlivesErasure(['something_unknown'], 'en')).toEqual([]);
  });

  it('translates the frame in Dutch and keeps the provider label verbatim', () => {
    const [nl] = accessThatOutlivesErasure(['apple'], 'nl');
    const [en] = accessThatOutlivesErasure(['apple'], 'en');

    expect(nl!.body).not.toBe(en!.body);
    expect(nl!.body).toMatch(/app-specifieke wachtwoord/);
    // The screen name is a label on their screen — never translated.
    expect(nl!.heading).toBe(en!.heading);
  });

  it('names a Dutch Nextcloud’s screen by the labels the app’s own Dutch steps quote', () => {
    // The connection form's Dutch steps and the Dutch Nextcloud guide send the
    // reader to *Instellingen → Beveiliging → Apparaten & sessies*; the report
    // said *Settings → Security → Devices & sessions* on the same Dutch page.
    const [nl] = accessThatOutlivesErasure(['nextcloud'], 'nl');

    expect(nl!.heading).toBe('Instellingen → Beveiliging → Apparaten & sessies');
    expect(nl!.where).toBe('uw Nextcloud-account → Instellingen → Beveiliging → Apparaten & sessies');
    expect(nl!.body).toMatch(/app-wachtwoord/);
  });

  it.each(['archive', 'imap', 'webdav', 'nextcloud'])(
    'says %s’s place in Dutch, since there it is our description and not their label',
    (kind) => {
      // Where we cannot name the screen we describe it, and a description is
      // our prose: English there would leave a Dutch page half-translated.
      const [nl] = accessThatOutlivesErasure([kind], 'nl');
      const [en] = accessThatOutlivesErasure([kind], 'en');

      expect(nl!.heading).not.toBe(en!.heading);
      expect(nl!.where).not.toBe(en!.where);
      expect(`${nl!.heading} ${nl!.where}`).toMatch(/\buw\b/);
    },
  );
});

/**
 * TRUE IN BOTH EDITIONS, AT EVERY MOMENT SOMEBODY READS THEM (2026-12-24).
 *
 * Four readers show these sentences: a migration's report, while the password
 * is still stored; a close, days before anything is erased, and its page until
 * then; and the appliance's `forget-me`, on somebody's own machine, before they
 * delete anything. They said *we have deleted our copy* and of an export's path
 * that it *is now deleted*. At none of those moments had anything been, and on
 * an appliance there is no *we*: the reader runs it themselves.
 */
describe('what the reminders say of the copy kept here', () => {
  const kinds = [...new Set([...identifiersWithStandingGrants(), ...identifiersWithRetirableCredentials()])];
  const said = (kind: string, locale: 'en' | 'nl'): string =>
    accessThatOutlivesErasure([kind], locale)
      .map((a) => `${a.heading}. ${a.body} ${a.where}`)
      .join(' ');

  it.each(kinds)('%s: speaks as nobody, and says of nothing that it was deleted', (kind) => {
    const [en, nl] = [said(kind, 'en'), said(kind, 'nl')];
    expect(en).not.toMatch(/\b(?:we|us|our|ours|ourselves)\b/i);
    expect(nl).not.toMatch(/\b(?:wij|we|ons|onze|onszelf)\b/i);
    expect(en).not.toMatch(/\b(?:have|has) deleted\b|\bnow deleted\b|\bdeleted too\b/i);
    expect(nl).not.toMatch(/\b(?:heb|heeft|hebben)\b[^.;]*\bverwijderd\b|\b(?:nu|ook) verwijderd\b/i);
  });

  it('says of a password that deleting the copy here does not end it there', () => {
    for (const kind of ['imap', 'webdav', 'nextcloud', 'apple', 'cirrux', 'infomaniak']) {
      expect(said(kind, 'en'), kind).toMatch(/Deleting the cop(?:y|ies) Ownpace keeps does not /);
      expect(said(kind, 'nl'), kind).toMatch(/Het verwijderen van de kopie(?:ën)? bij Ownpace \S+ (?:het|ze) .*niet/);
    }
  });

  it('says of an export that Ownpace keeps the path to it and no copy, and both places it can be', () => {
    // On managed it is always in the destination's files (0148 T9), which *on your own disk* denied.
    expect(said('archive', 'en')).toContain('keeps no copy of it, only the path');
    expect(said('archive', 'en')).toContain('on your own computer or drive, or in a folder in your new account');
    expect(said('archive', 'nl')).toContain('bewaart er geen kopie van, alleen het pad');
    expect(said('archive', 'nl')).toContain('op uw eigen computer of schijf, of in een map in uw nieuwe account');
    for (const locale of ['en', 'nl'] as const) {
      const body = accessThatOutlivesErasure(['archive'], locale)[0]!.body;
      expect(body).not.toMatch(/on your own disk|op uw eigen schijf/);
    }
  });

  it('and the report that carries them speaks as nobody too, and calls no running migration finished', async () => {
    const { buildCompletionReport, renderCompletionReportMarkdown } = await import('./completion-report.ts');
    const md = renderCompletionReportMarkdown(
      buildCompletionReport({
        mappingId: 'm3',
        sourceType: 'gmail',
        targetType: 'imap',
        lifecycle: 'active',
        generatedAt: '2026-12-24T12:00:00.000Z',
        domains: [{ domain: 'email', state: 'in_progress' } as never],
        moves: [],
        deletions: [],
        failures: [],
      }),
    );
    const section = md.slice(md.indexOf('## Access you granted, which only you can withdraw'));
    expect(section).toContain('Passwords that still work');
    expect(section).not.toMatch(/\b(?:we|us|our)\b/i);
    expect(section).not.toMatch(/finished/i);
  });
});
