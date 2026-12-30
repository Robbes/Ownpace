// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The notification rules (workplan 0030 T1).
 *
 * The two load-bearing ones get the most tests, because they are the ones
 * that decide whether this channel is worth reading:
 *
 *   - an empty digest sends NOTHING (a weekly "all clear" trains its reader
 *     to filter the channel, taking the one that mattered with it);
 *   - a blind spot is never silence (rule 9 — "I found nothing" and "I could
 *     not look" must not be the same email, and here they are not even the
 *     same decision about whether to send).
 *
 * Plus the prose boundary: the server's own findings ride verbatim.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  renderDigest,
  renderEvent,
  wantsAttention,
  type MappingAttention,
  type NotificationEvent,
  type StoppedOn,
} from './notifications.ts';
import { addressFromRegistrationLink } from './registration-link.ts';

const quiet: MappingAttention = {
  mappingId: 'acme-mail',
  pendingDecisions: 0,
  deletionsWaiting: 0,
  movesWaiting: 0,
  failuresWaiting: 0,
  readyForCutover: false,
  autoApplied: 0,
  sharingOpen: 0,
};

describe('when NOT to send', () => {
  it('sends nothing when nothing is waiting — silence is the signal', () => {
    expect(renderDigest([quiet], 'en', 'daily')).toBeUndefined();
    expect(renderDigest([quiet, { ...quiet, mappingId: 'acme-files' }], 'nl', 'weekly')).
      toBeUndefined();
  });

  it('sends nothing for no mappings at all, rather than an empty list', () => {
    expect(renderDigest([], 'en', 'weekly')).toBeUndefined();
  });

  it('OMITS quiet mappings from a digest another mapping triggered', () => {
    const msg = renderDigest(
      [quiet, { ...quiet, mappingId: 'acme-files', failuresWaiting: 2 }],
      'en',
      'daily',
    );
    expect(msg?.body).toContain('acme-files');
    // The quiet one is not padding — a digest of one real item should read
    // as one item.
    expect(msg?.body).not.toContain('acme-mail');
  });
});

describe('the migration is named the way its owner named it', () => {
  /**
   * Reported from a live mailpit on 2026-09-14: an owner's summary opened
   * "Migration: 0cc9a844-4075-4d65-a562-374df8299b77". On the managed side
   * `mailbox_mapping.id` is a UUID and the name the owner typed in the wizard
   * lives in its own column, which the digest never read — so the email
   * addressed them by a handle that appears on no screen they have seen.
   */
  it('prints the NAME, and not the id, when the migration has one', () => {
    const msg = renderDigest(
      [{ ...quiet, mappingId: '0cc9a844-4075-4d65-a562-374df8299b77', name: 'Gmail to Nextcloud', failuresWaiting: 34 }],
      'en',
      'daily',
    );
    expect(msg?.body).toContain('Migration: Gmail to Nextcloud');
    // Not "as well as": a UUID beside the name is the noise this removes.
    expect(msg?.body).not.toContain('0cc9a844-4075-4d65-a562-374df8299b77');
  });

  it('falls back to the id for a migration that genuinely has no name', () => {
    // `mailbox_mapping.name` is nullable — rows the appliance wrote have none.
    // An id is a poor label; a blank one is worse, and leaves the reader
    // unable to tell which migration the counts belong to.
    const msg = renderDigest([{ ...quiet, failuresWaiting: 1 }], 'en', 'daily');
    expect(msg?.body).toContain('Migration: acme-mail');
  });

  it('says it in Dutch too, since the name is not ours to translate', () => {
    const msg = renderDigest(
      [{ ...quiet, name: 'Gmail naar Nextcloud', failuresWaiting: 2 }],
      'nl',
      'daily',
    );
    expect(msg?.body).toContain('Migratie: Gmail naar Nextcloud');
  });
});

describe('a blind spot is never silence (rule 9)', () => {
  it('SENDS on a blind spot alone, with every count at zero', () => {
    const msg = renderDigest(
      [{ ...quiet, blindSpots: ['the file queue could not be read: ECONNREFUSED'] }],
      'en',
      'daily',
    );
    // The decisive assertion of this file: all-zero + unreadable must not be
    // reported as all-clear by staying quiet.
    expect(msg).toBeDefined();
    expect(msg?.body).toContain('this summary is incomplete, because this could not be read:');
    // Verbatim — the server's own reason, not a paraphrase.
    expect(msg?.body).toContain('the file queue could not be read: ECONNREFUSED');
  });

  it('counts as attention in the predicate too, not only in the renderer', () => {
    expect(wantsAttention(quiet)).toBe(false);
    expect(wantsAttention({ ...quiet, blindSpots: ['nope'] })).toBe(true);
  });
});

describe('what a digest says', () => {
  it('lists only the categories that have something in them', () => {
    const msg = renderDigest(
      [{ ...quiet, pendingDecisions: 3, failuresWaiting: 1 }],
      'en',
      'daily',
    );
    expect(msg?.body).toContain('3 changes needing a decision');
    expect(msg?.body).toContain('1 items that could not be copied');
    // Categories at zero are absent, not rendered as "0".
    expect(msg?.body).not.toContain('deletions to look at');
    expect(msg?.body).not.toContain('moves to acknowledge');
  });

  it('names the cadence in the subject, in both languages', () => {
    const busy = { ...quiet, pendingDecisions: 1 };
    expect(renderDigest([busy], 'en', 'daily')?.subject).toContain('today');
    expect(renderDigest([busy], 'en', 'weekly')?.subject).toContain('this week');
    expect(renderDigest([busy], 'nl', 'daily')?.subject).toContain('vandaag');
    expect(renderDigest([busy], 'nl', 'weekly')?.subject).toContain('deze week');
  });

  it('reports readiness to finish, which has no count', () => {
    const msg = renderDigest([{ ...quiet, readyForCutover: true }], 'en', 'weekly');
    expect(msg?.body).toContain('ready to finish');
  });

  it('is Dutch end to end when the recipient is Dutch', () => {
    const msg = renderDigest([{ ...quiet, deletionsWaiting: 2 }], 'nl', 'daily');
    expect(msg?.subject).toContain('aandacht');
    expect(msg?.body).toContain('verwijderingen om te bekijken');
    expect(msg?.body).toContain('Deze zaken wachten op uw beslissing.');
  });
});

describe('immediate events', () => {
  it("carries a decision's summary verbatim — the server's words, not ours", () => {
    const summary = 'A mailbox appeared on the source that no mapping covers: nieuw@acme.nl';
    for (const locale of ['en', 'nl'] as const) {
      const msg = renderEvent({ kind: 'decision_raised', summary }, locale);
      expect(msg.body).toContain(summary);
    }
  });

  it("carries a run's lastError verbatim, in both languages", () => {
    const lastError = 'getaddrinfo ENOTFOUND stalwart';
    for (const locale of ['en', 'nl'] as const) {
      const msg = renderEvent(
        { kind: 'runs_failing', mapping: { id: 'acme-mail' }, consecutiveFailures: 4, lastError },
        locale,
      );
      expect(msg.body).toContain(lastError);
      expect(msg.body).toContain('4');
    }
  });

  it('distinguishes a passed check from a failed one, loudly', () => {
    const pass = renderEvent(
      { kind: 'verification_finished', mapping: { id: 'm' }, passed: true },
      'en',
    );
    const fail = renderEvent(
      { kind: 'verification_finished', mapping: { id: 'm' }, passed: false },
      'en',
    );
    expect(pass.body).toContain('passed');
    expect(fail.body).toContain('The check did not pass.');
    expect(pass.body).not.toEqual(fail.body);
  });

  it('says what is true NOW after a rollback, and whose words the reason is', () => {
    // Somebody reading this at 22:00 has one question: where is my mail
    // arriving? So the body answers that first — old system authoritative,
    // syncing resumed — and only then gives the reason.
    const msg = renderEvent(
      {
        kind: 'rollback_finished',
        mapping: { id: 'm' },
        reason: 'target rejected 4% of messages during the first hour',
      },
      'en',
    );
    expect(msg.body).toContain('rolled back');
    expect(msg.body).toContain('the one that counts again');
    // DNS is verify-only: claiming the MX record was put back would be a lie
    // about the one thing that decides where mail actually lands.
    expect(msg.body).toContain('change it back yourself');
    // The operator's sentence, untouched — the prose boundary covers a
    // human's words for the same reason it covers the server's.
    expect(msg.body).toContain('target rejected 4% of messages during the first hour');
  });

  it('carries the rollback reason verbatim in Dutch too', () => {
    const msg = renderEvent(
      { kind: 'rollback_finished', mapping: { id: 'm' }, reason: 'target rejected 4% of messages' },
      'nl',
    );
    expect(msg.subject).toContain('teruggedraaid');
    // Frame translated, finding NOT translated (docs/i18n-prose-boundary.md).
    expect(msg.body).toContain('target rejected 4% of messages');
  });

  it('gives every event a subject in both languages', () => {
    const events = [
      { kind: 'decision_raised', summary: 's' },
      { kind: 'runs_failing', mapping: { id: 'm' }, consecutiveFailures: 1, lastError: 'e' },
      { kind: 'verification_finished', mapping: { id: 'm' }, passed: true },
      { kind: 'migration_finished', mapping: { id: 'm' } },
      { kind: 'rollback_finished', mapping: { id: 'm' }, reason: 'r' },
      {
        kind: 'first_copy_complete',
        person: 'Anna Jansen',
        counts: [{ domain: 'email', arrived: 1, leftAsIs: 0, notCopied: 0 }],
      },
      { kind: 'looking_less_often', migrations: [{ mapping: { id: 'm' }, step: 'six-hourly' }] },
      {
        kind: 'migration_needs_you',
        mapping: { id: 'm' },
        stopped: [{ why: 'failing', domains: ['calendar'], accounts: [], wayBack: 'its_page' }],
      },
      {
        kind: 'contract_withdrawn',
        organisation: 'o',
        name: 'n',
        tier: 'Small',
        since: '1 October 2026',
        withdrawnAt: '3 October 2026 at 10:04 UTC',
        confirmTo: 'n@example.invalid',
        credits: 1,
        beganOnRequest: false,
      },
      {
        kind: 'order_confirmed',
        organisation: 'o',
        order: { kind: 'top_up', band: '100 GB', price: '€19.00' },
        orderedAt: '1 October 2026 at 09:30 UTC',
        withdrawUntil: null,
        beganOnRequest: false,
        terms: 'https://www.ownpace.eu/terms.html',
      },
    ] as const;
    for (const event of events) {
      for (const locale of ['en', 'nl'] as const) {
        const msg = renderEvent(event, locale);
        expect(msg.subject.length, `${event.kind}/${locale}`).toBeGreaterThan(0);
        expect(msg.body.length, `${event.kind}/${locale}`).toBeGreaterThan(0);
      }
    }
  });

  it('renders the two languages differently — a missing translation is a bug', () => {
    // Cheap parity check: if an NL string were left as its EN twin by
    // accident, this catches it for every event at once.
    for (const event of [
      { kind: 'migration_finished', mapping: { id: 'm' } },
      { kind: 'verification_finished', mapping: { id: 'm' }, passed: true },
      { kind: 'rollback_finished', mapping: { id: 'm' }, reason: 'reason' },
    ] as const) {
      expect(renderEvent(event, 'en').subject).not.toEqual(renderEvent(event, 'nl').subject);
      expect(renderEvent(event, 'en').body).not.toEqual(renderEvent(event, 'nl').body);
    }
  });
});

/**
 * THE FIRST COPY, ONE MAIL PER PERSON (workplan 0154 T7; the owner: "One per
 * person"). Who it is about and, per data type, how many arrived, how many
 * were left as they are and how many were not copied, with where to read
 * which and why; that it keeps up until the switch; and what to do next. It
 * counts, and never says that everything arrived (2026-12-23): it went out
 * over items that were not copied, in those words. Nor does it say that it is
 * kept in step, or that nothing needs them, where one of theirs has stopped.
 */
describe('the first copy is done, once per person (0154 T7)', () => {
  const anna = {
    kind: 'first_copy_complete',
    person: 'Anna Jansen',
    counts: [
      { domain: 'email', arrived: 18_234, leftAsIs: 0, notCopied: 0 },
      { domain: 'calendar', arrived: 120, leftAsIs: 0, notCopied: 0 },
      { domain: 'contact', arrived: 210, leftAsIs: 402, notCopied: 0 },
    ],
  } as const;
  /** The same first copy, with three files that were not copied. */
  const withFailures = {
    ...anna,
    counts: [...anna.counts, { domain: 'file', arrived: 900, leftAsIs: 1, notCopied: 3 }],
  } as const;

  it('names the person and counts each data type, in both languages', () => {
    const en = renderEvent(anna, 'en');
    // The subject says whose it is (0189 T22, F34).
    expect(en.subject).toBe("Ownpace — Anna Jansen's first copy is done");
    expect(en.body).toContain('Person: Anna Jansen');
    expect(en.body).toContain(
      'The first copy is done. What arrived:\n  - email: 18,234\n  - calendar: 120\n  - contacts: 210 (402 left as they are)\n',
    );
    expect(en.body).toContain('It is kept in step until you switch. Nothing needs you right now.');
    const nl = renderEvent(anna, 'nl');
    expect(nl.subject).toBe('Ownpace — de eerste kopie van Anna Jansen is klaar');
    expect(nl.body).toContain('Persoon: Anna Jansen');
    expect(nl.body).toContain(
      'De eerste kopie is klaar. Dit is aangekomen:\n  - e-mail: 18.234\n  - agenda: 120\n  - contacten: 210 (402 ongemoeid gelaten)\n',
    );
    expect(nl.body).toContain(
      'Het wordt bijgehouden tot u overstapt. Er is niets dat dringend uw aandacht vraagt.',
    );
  });

  it('never says that everything arrived: Trash and Spam stay behind, whatever the counts', () => {
    for (const event of [anna, withFailures]) {
      for (const [locale, word] of [['en', /everything/i], ['nl', /\balles\b/i]] as const) {
        const said = renderEvent(event, locale);
        expect(said.subject, locale).not.toMatch(word);
        expect(said.body, locale).not.toMatch(word);
      }
    }
  });

  // *Not copied*, never *could not be copied*: the count holds the items still
  // being tried, and those a decision left behind, beside the refused ones.
  it('says how many were not copied, and that the report says which and why', () => {
    const en = renderEvent(withFailures, 'en').body;
    expect(en).toContain('  - files: 900 (1 left as it is, 3 not copied)\n');
    expect(en).toContain(
      'What was not copied, and why, is in the report: open the migration in the app and choose The report.',
    );
    // Three files may be waiting on them, so not "nothing needs your attention".
    expect(en).toContain('It is kept in step until you switch.');
    expect(en).not.toContain('Nothing needs you right now.');
    const nl = renderEvent(withFailures, 'nl').body;
    expect(nl).toContain('  - bestanden: 900 (1 ongemoeid gelaten, 3 niet gekopieerd)\n');
    expect(nl).toContain(
      'Wat niet is gekopieerd, en waarom, staat in het rapport: open de migratie in de app en kies Het rapport.',
    );
    expect(nl).not.toContain('Er is niets dat dringend uw aandacht vraagt.');
    // One alone, in each language.
    const one = { ...anna, counts: [{ domain: 'email', arrived: 5, leftAsIs: 0, notCopied: 1 }] } as const;
    expect(renderEvent(one, 'en').body).toContain('  - email: 5 (1 not copied)\n');
    expect(renderEvent(one, 'nl').body).toContain('  - e-mail: 5 (1 niet gekopieerd)\n');
    // Nothing failed: no word of the report.
    expect(renderEvent(anna, 'en').body).not.toContain('not copied');
  });

  it('says neither kept in step nor nothing urgent where one of theirs stopped until somebody acts', () => {
    for (const event of [
      { ...anna, stopped: true, onePassADay: true },
      { ...withFailures, stopped: true, onePassADay: true },
    ] as const) {
      const en = renderEvent(event, 'en').body;
      expect(en).not.toContain('It is kept in step until you switch.');
      expect(en).not.toContain('Nothing needs you right now.');
      // Free's pace explains keeping in step, and goes with it.
      expect(en).not.toContain('On Free');
      expect(en).not.toContain('\n\n\n');
      const nl = renderEvent(event, 'nl').body;
      expect(nl).not.toContain('Het wordt bijgehouden tot u overstapt.');
      expect(nl).not.toContain('Er is niets dat dringend uw aandacht vraagt.');
      expect(nl).not.toContain('Op Gratis');
    }
    // What arrived, and what comes next, are still said.
    const said = renderEvent({ ...anna, stopped: true }, 'en').body;
    expect(said).toContain(
      '  - contacts: 210 (402 left as they are)\n\nWhen you are ready, check what arrived: open the migration in the app and choose Check.',
    );
  });

  it('says what to do next, when the reader is ready: the Check step (owner, 2026-10-18)', () => {
    // The Dutch said 'U hoeft niets te doen' while the tester guide's next step
    // is Verificatie, and neither language named it.
    const en = renderEvent(anna, 'en').body;
    expect(en).toContain('When you are ready, check what arrived: open the migration in the app and choose Check.');
    const nl = renderEvent(anna, 'nl').body;
    expect(nl).toContain(
      'Bent u er klaar voor? Controleer dan wat er is aangekomen: open de migratie in de app en kies Verificatie.',
    );
    expect(nl).not.toContain('U hoeft niets te doen');
    // Its own paragraph, after Free's pace: "that is one pass a day" explains
    // keeping in step, and must still follow the sentence it explains.
    const free = renderEvent({ ...anna, onePassADay: true }, 'en').body;
    expect(free).toContain('It is kept in step until you switch. Nothing needs you right now.\nOn Free that is one pass a day.');
    expect(free).toContain('in the app.\n\nWhen you are ready, check what arrived');
    // And where something could not be copied, it still explains keeping in step.
    expect(renderEvent({ ...withFailures, onePassADay: true }, 'en').body).toContain(
      'It is kept in step until you switch.\nOn Free that is one pass a day.',
    );
  });

  it('names the step and the report by the names the app gives them, in each language', () => {
    // The mail cannot import the web app's dictionary, so it reads it: a step
    // renamed on the migration's page would otherwise send the reader to a
    // button that no longer exists.
    const web = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'apps', 'web', 'src', 'i18n', 'strings');
    const namesOf = (file: string, key: string) =>
      [...readFileSync(join(web, file), 'utf8').matchAll(new RegExp(`'${key.replaceAll('.', '\\.')}': '([^']+)'`, 'g'))].map((m) => m[1]);
    const check = namesOf('migrations.ts', 'hub.check.name');
    expect(check).toEqual(['Check', 'Verificatie']);
    expect(renderEvent(anna, 'en').body).toContain(`choose ${check[0]}.`);
    expect(renderEvent(anna, 'nl').body).toContain(`kies ${check[1]}.`);
    const report = namesOf('report.ts', 'migrationReport.open');
    expect(report).toEqual(['The report', 'Het rapport']);
    expect(renderEvent(withFailures, 'en').body).toContain(`choose ${report[0]}.`);
    expect(renderEvent(withFailures, 'nl').body).toContain(`kies ${report[1]}.`);
  });

  it('says one data type on its own, and names nobody for the appliance’s one person', () => {
    // On Free, outside the alpha (workplan 0157 T5): what keeping in step means.
    const free = { ...anna, onePassADay: true } as const;
    expect(renderEvent(free, 'en').body).toContain(
      'On Free that is one pass a day. A higher plan looks for changes as often as every 15 minutes: check plans in the Billing section in the app.',
    );
    expect(renderEvent(free, 'nl').body).toContain(
      'Op Gratis is dat één ronde per dag. Bij een hoger pakket kijken we tot maximaal iedere 15 minuten naar wijzigingen: pas het pakket aan via Facturering in de app.',
    );
    expect(renderEvent(anna, 'en').body).not.toContain('On Free');
    const msg = renderEvent(
      { kind: 'first_copy_complete', counts: [{ domain: 'file', arrived: 12, leftAsIs: 0, notCopied: 0 }] },
      'en',
    );
    expect(msg.body).toContain('What arrived:\n  - files: 12\n');
    expect(msg.body).not.toContain('Person:');
  });

  it('does not ask the reader to act, having just said nothing is needed', () => {
    for (const locale of ['en', 'nl'] as const) {
      const body = renderEvent(anna, locale).body;
      expect(body).not.toContain('Open the app to act on this.');
      expect(body).not.toContain('Open de app om te zien wat u kunt doen.');
    }
  });
});

/**
 * A SLOWER CADENCE, SAID ONCE (workplan 0157 T7; the owner, 2026-10-05: "sync
 * slow down once a migration is in step: yes", each step said in the app and
 * by email). One mail for an organisation's morning, each migration by its
 * name and its person, how often it looks now, and how to choose more often.
 */
describe('everything is in step, so we look less often (0157 T7)', () => {
  const two = {
    kind: 'looking_less_often',
    migrations: [
      { mapping: { id: 'm1', name: 'Anna mail' }, person: 'Anna Jansen', step: 'six-hourly' },
      { mapping: { id: 'm2', name: 'Shared files' }, step: 'daily' },
    ],
  } as const;

  it('names each migration, its person and how often it looks now, in both languages', () => {
    const en = renderEvent(two, 'en');
    expect(en.subject).toBe('Ownpace — everything is in step, so we look less often');
    expect(en.body).toBe(
      [
        'Everything is in step, so we now look for changes less often:',
        '',
        'Migration: Anna mail',
        '  - Person: Anna Jansen',
        '  - Now every 6 hours',
        '',
        'Migration: Shared files',
        '  - Now once a day',
        '',
        'Choose more often any time, under \'How often to look for changes\' on each migration in the app. ' +
          'Open a migration and we look every hour again, for 14 days.',
      ].join('\n'),
    );
    const nl = renderEvent(two, 'nl');
    expect(nl.subject).toBe('Ownpace — alles is bijgewerkt, dus we doen het wat rustiger aan');
    expect(nl.body).toContain('Alles is bijgewerkt, dus we doen het nu wat rustiger aan:');
    expect(nl.body).toContain('Migratie: Anna mail\n  - Persoon: Anna Jansen\n  - Nu elke 6 uur');
    expect(nl.body).toContain('Migratie: Shared files\n  - Nu eens per dag');
    expect(nl.body).toContain('Opent u een migratie, dan kijken we weer 14 dagen elk uur.');
  });

  it('names a migration with no name by its id, as every event does', () => {
    const body = renderEvent(
      { kind: 'looking_less_often', migrations: [{ mapping: { id: 'm3', name: ' ' }, step: 'daily' }] },
      'en',
    ).body;
    expect(body).toContain('Migration: m3\n  - Now once a day');
  });

  it('does not ask the reader to act: it has just said how to choose more often', () => {
    for (const locale of ['en', 'nl'] as const) {
      const body = renderEvent(two, locale).body;
      expect(body).not.toContain('Open the app to act on this.');
      expect(body).not.toContain('Open de app om te zien wat u kunt doen.');
    }
  });
});

/**
 * A MIGRATION THAT STOPPED UNTIL SOMEBODY ACTS (2026-12-23). When it is sent,
 * and to whom, is the worker's (`a-connection-that-ended-is-told-once`); this
 * holds what it says: the migration and whose it is, which provider, that
 * nothing was lost, and the button that brings it back, by the name on it.
 */
describe('a migration that stopped until somebody acts', () => {
  const mapping = { id: 'm', name: 'Gmail to Nextcloud' };
  const google = {
    why: 'expired',
    side: 'source',
    domains: ['email', 'calendar'],
    accounts: ['Gmail'],
    wayBack: 'reconnect',
    url: 'https://app.example.org/connections',
  } as const;
  const said = (stopped: readonly StoppedOn[], locale: 'en' | 'nl') =>
    renderEvent({ kind: 'migration_needs_you', mapping, person: 'Anna Jansen', stopped }, locale).body;

  /** What the web app writes on a button or a menu entry, English and then Dutch. */
  const nameOf = (file: string, key: string): string[] => {
    const strings = readFileSync(
      join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'apps', 'web', 'src', 'i18n', 'strings', file),
      'utf8',
    );
    return [...strings.matchAll(new RegExp(`'${key.replaceAll('.', '\\.')}': '([^']+)'`, 'g'))].map((m) => m[1]!);
  };

  it('names the way back by the button the app has for it, in each language', () => {
    // The mail cannot import the web app's dictionary, so it reads it: a button
    // renamed there would otherwise send the reader to one that is not there.
    for (const [wayBack, file, key] of [
      ['reconnect', 'connect.ts', 'connections.reconnect'],
      ['replace_credentials', 'connect.ts', 'connections.rotate'],
      ['connect_cirrux_drive', 'connect.ts', 'account.cirrux.connect'],
    ] as const) {
      const [en, nl] = nameOf(file, key);
      expect(en, `${key} was not found in the web app's words`).toBeDefined();
      expect(said([{ ...google, wayBack }], 'en'), key).toContain(`press ${en} on this account. The migration then carries on from where it stopped.`);
      expect(said([{ ...google, wayBack }], 'nl'), key).toContain(`bij dit account '${nl}'. De migratie gaat dan verder waar die was gebleven.`);
    }
    for (const locale of ['en', 'nl'] as const) {
      const either = said(
        [{ why: 'expired', domains: ['email'], accounts: ['Gmail', 'Nextcloud'], wayBack: 'either_button' }],
        locale,
      );
      const at = locale === 'en' ? 0 : 1;
      expect(either).toContain(nameOf('connect.ts', 'connections.reconnect')[at]);
      expect(either).toContain(nameOf('connect.ts', 'connections.rotate')[at]);
      expect(either).toContain(nameOf('app.ts', 'nav.connections')[at]);
    }
  });

  it('says that nothing was lost before it says what to do, and ends on the page to open', () => {
    const lines = said([google], 'en').split('\n');
    const lost = lines.indexOf('Nothing is lost. Nothing in either account was changed because of this.');
    const todo = lines.findIndex((l) => l.includes('press Reconnect'));
    expect(lost).toBeGreaterThan(-1);
    expect(todo).toBeGreaterThan(lost);
    expect(lines.at(-1)).toBe('https://app.example.org/connections');
  });

  it('does not close with "open the app to act on this": it has just said what to do', () => {
    expect(said([google], 'en')).not.toContain('Open the app to act on this.');
    expect(said([google], 'nl')).not.toContain('Open de app om te zien wat u kunt doen.');
  });

  it('says of two accounts that stopped which one each step is for', () => {
    const both = said(
      [google, { ...google, side: 'target', domains: ['file'], accounts: ['Cirrux'], wayBack: 'connect_cirrux_drive' }],
      'en',
    );
    expect(both).toContain('Gmail: On the Accounts page in the app, press Reconnect on this account.');
    expect(both).toContain('Cirrux: On the Accounts page in the app, press Connect Cirrux Drive on this account.');
    expect(both.match(/Nothing is lost/g)).toHaveLength(1);
  });

  it('writes a name as it is, whatever it looks like', () => {
    const body = said([{ ...google, wayBack: 'new_grant_link', linkFor: '$& de Vries' }], 'nl');
    expect(body).toContain('$& de Vries heeft dit account zelf verbonden.');
    expect(body).toContain('Zodra $& de Vries het account opnieuw heeft verbonden, gaat de migratie verder waar die was gebleven.');
    expect(body).not.toContain('{person}');
  });
});

/**
 * A WITHDRAWAL, RECEIVED (workplan 0111 T7; terms §7). What article 11a of the
 * Consumer Rights Directive asks the acknowledgement to say: what was sent and
 * when it arrived; then what follows from it, in the organisation's language,
 * and nothing asked of its reader.
 */
describe('a withdrawal, received — the acknowledgement on a durable medium (0111 T7)', () => {
  const withdrawn = {
    kind: 'contract_withdrawn',
    organisation: 'De Vries thuis',
    name: 'Sam de Vries',
    // The plan by its Dutch name, as the API says it in a Dutch mail (the owner
    // decided on 2026-11-24: Dutch names in Dutch copy).
    tier: 'Klein',
    since: '1 oktober 2026',
    withdrawnAt: '3 oktober 2026 om 10:04 UTC',
    confirmTo: 'sam@example.invalid',
    credits: 1,
    beganOnRequest: false,
  } as const;

  it('says what was sent and when, that the organisation is on Free, and that it is credited in full', () => {
    const nl = renderEvent(withdrawn, 'nl');
    expect(nl.subject).toBe('Ownpace — uw herroeping is ontvangen');
    expect(nl.body).toBe(
      [
        'Organisatie: De Vries thuis',
        '',
        'We hebben uw herroeping van de overeenkomst ontvangen op 3 oktober 2026 om 10:04 UTC. Met deze e-mail bevestigen we dat.',
        '',
        'Wat u stuurde:',
        '  - Naam: Sam de Vries',
        '  - De overeenkomst: Ownpace Klein, gesloten op 1 oktober 2026',
        '  - Bevestiging naar: sam@example.invalid',
        '',
        'Vanaf dat moment staat uw organisatie op Gratis. Uw account en uw migraties blijven, in het tempo van Gratis.',
        '',
        'Voor de dagen vóór uw herroeping wordt niets in rekening gebracht: wat gefactureerd is, crediteren we volledig, met een creditnota per factuur.',
        '',
        'Wat u meer betaalde dan u verschuldigd bent, betalen we binnen 14 dagen terug, met het betaalmiddel dat u gebruikte.',
      ].join('\n'),
    );
  });

  it('says the days used are billed when we were asked to begin early, in English too', () => {
    const en = renderEvent(
      { ...withdrawn, tier: 'Small', since: '1 October 2026', withdrawnAt: '3 October 2026 at 10:04 UTC', beganOnRequest: true },
      'en',
    );
    expect(en.subject).toBe('Ownpace — we received your withdrawal');
    expect(en.body).toContain('We received your withdrawal from the contract on 3 October 2026 at 10:04 UTC. This email confirms it.');
    expect(en.body).toContain('  - The contract: Ownpace Small, concluded on 1 October 2026');
    expect(en.body).toContain('The days you used are billed in proportion to the agreed price.');
    expect(en.body).toContain('we pay back within 14 days, by the means of payment you used.');
  });

  it('says nothing needs crediting when nothing was invoiced, and asks nothing of its reader', () => {
    const en = renderEvent({ ...withdrawn, credits: 0 }, 'en');
    expect(en.body).toContain('Nothing was invoiced that needs crediting.');
    expect(en.body).not.toContain('pay back');
    expect(en.body).not.toMatch(/open the app/i);
  });
});

describe('access requested — the knock, addressed to the operator (0093 T3)', () => {
  const full = {
    kind: 'access_requested',
    email: 'stranger@example.test',
    organisation: 'Familie de Vries',
    tier: 'Small',
  } as const;

  it('carries the address, because replying to a person is the whole job', () => {
    for (const locale of ['en', 'nl'] as const) {
      expect(renderEvent(full, locale).body).toContain('stranger@example.test');
    }
  });

  it('carries NO note — the applicant’s own words stay in the database', () => {
    // The row's most useful field, and deliberately not in the mail. An email
    // is forwarded, archived and searched far more casually than a table is;
    // the queue shows the note behind authentication. Same reasoning that
    // keeps the name and the note out of the log line (§17).
    const withNote = { ...full, note: 'Moving 40 mailboxes off Microsoft 365' } as const;
    for (const locale of ['en', 'nl'] as const) {
      expect(renderEvent(withNote, locale).body).not.toContain('Moving 40 mailboxes');
    }
  });

  it('says plainly that nothing has been granted', () => {
    // The operator is being told to LOOK, not that a decision was made. A
    // subject line somebody skims at 23:00 must not read like a completed act.
    expect(renderEvent(full, 'en').body).toMatch(/[Nn]othing has been granted/);
  });

  it('omits the optional fields rather than printing them empty', () => {
    // `Organisation:` with nothing after it reads like a value that went
    // missing, and the operator goes looking for it. They left the field blank.
    const bare = { kind: 'access_requested', email: 'a@b.test' } as const;
    for (const locale of ['en', 'nl'] as const) {
      const { body } = renderEvent(bare, locale);
      expect(body).not.toMatch(/Organisation:\s*$/m);
      expect(body).not.toMatch(/Organisatie:\s*$/m);
      expect(body).toContain('a@b.test');
    }
  });

  it('closes with "open the app", because this reader HAS one', () => {
    // Unlike the two events addressed to a stranger. The operator's next step
    // is the queue, and the line that would confuse a non-member is the right
    // one here.
    expect(renderEvent(full, 'en').body).toMatch(/[Oo]pen the app/);
  });

  it('is in English whatever language is asked for: it is the operator’s (ADR-0013, amended 2026-10-11)', () => {
    expect(renderEvent(full, 'nl')).toEqual(renderEvent(full, 'en'));
    expect(renderEvent(full, 'nl').subject).toBe('Ownpace — somebody asked for access');
  });
});

describe('access granted — the one event addressed to a non-member (0095)', () => {
  const event = {
    kind: 'access_granted',
    organisation: 'Familie de Vries',
    appUrl: 'https://app.ownpace.eu',
    email: 'stranger@example.test',
  } as const;

  it('carries NO code or token — nothing to keep, nothing to leak', () => {
    // The property, not a preference. The issuer owns identity (ADR-0042), so
    // this mail authorises nothing, which is what makes forwarding or
    // intercepting it harmless. The next person to "improve" this into a
    // one-click link should fail here first.
    for (const locale of ['en', 'nl'] as const) {
      const { body } = renderEvent(event, locale);
      // The app's sign-in page is the only URL, and its one query is the
      // mail's language (the UX sweep, 2026-10-17): nothing that could
      // smuggle a token in.
      //
      // ITS ONE FRAGMENT IS THE ADDRESS THE MAIL PRINTS (0095 T6, the owner,
      // 2026-10-29), so the sign-in page can open registration with it filled
      // in. Exactly that, and once: still no token, and the address binds
      // nothing until the issuer has verified it with a code.
      const urls = body.match(/https?:\/\/\S+/g) ?? [];
      expect(urls).toEqual([
        `https://app.ownpace.eu/login?locale=${locale}#register=stranger%40example.test`,
      ]);
      expect(body).not.toMatch(/token|code=|invite=|\?t=/i);
      expect(body.split('#'), 'one fragment, the link’s').toHaveLength(2);
      expect(addressFromRegistrationLink(new URL(urls[0]!).hash)).toBe(event.email);
      expect(body).toContain(`${event.email}\n`);
    }
  });

  it('says which address to use, because the binding is on that address', () => {
    // Registering with a different address succeeds and lands somebody in an
    // account belonging to nothing (migration 0006 matches on the verified
    // address). So the email has to be explicit, in both languages.
    for (const locale of ['en', 'nl'] as const) {
      const { body } = renderEvent(event, locale);
      expect(body).toContain('stranger@example.test');
      expect(body).toContain('Familie de Vries');
      expect(body).toContain('https://app.ownpace.eu');
    }
  });

  it('is written in the language they asked in', () => {
    // ADR-0013: the reply comes back in the language of the request. The
    // access form records the locale precisely so this can.
    expect(renderEvent(event, 'en').subject).toBe('Ownpace — your access is ready');
    expect(renderEvent(event, 'nl').subject).toBe('Ownpace — uw toegang staat klaar');
    expect(renderEvent(event, 'nl').body).not.toEqual(renderEvent(event, 'en').body);
  });

  /**
   * THE SIGN-IN PAGE IN THE MAIL'S LANGUAGE (the UX sweep, 2026-10-17). The
   * bare app address opened the sign-in page in the browser's language, so a
   * Dutch tester with an English browser met it in English. The address now
   * ends in `/login?locale=` and the mail's own language, which the sign-in
   * page reads once on arrival. One trailing slash on the setting is not
   * doubled.
   */
  it.each([
    ['en', 'https://app.ownpace.eu'],
    ['nl', 'https://app.ownpace.eu/'],
  ] as const)('sends them to the sign-in page in the mail’s language (%s)', (locale, appUrl) => {
    const { body } = renderEvent({ ...event, appUrl }, locale);
    // Step 1's words since 0177 (D11 (a)), and the link on a line of its own under them.
    const said = locale === 'en' ? '1. Open the sign-in page with this link:' : '1. Open de aanmeldpagina met deze link:';
    expect(body).toContain(
      `${said}\nhttps://app.ownpace.eu/login?locale=${locale}#register=stranger%40example.test\n`,
    );
  });

  it('does not tell somebody to open an app they cannot open yet', () => {
    // Every other event closes with "open the app to take action". This one is
    // read by somebody who has no account, so that line would be an instruction
    // they cannot follow.
    const other = renderEvent({ kind: 'verification_finished', mapping: { id: 'm-1' }, passed: true }, 'en');
    expect(other.body).toContain('Open the app');
    expect(renderEvent(event, 'en').body).not.toContain('Open the app');
  });
});

describe('access declined — saying no is a courtesy too (0095 T5)', () => {
  const event = { kind: 'access_declined' } as const;

  it('has NOWHERE to put the operator\'s note, by construction', () => {
    // The queue labels that field "Note (for you, not for them)" in both
    // languages, and a promise made on a screen has to hold in the pipe behind
    // it. The strongest form of that is a TYPE with no fields: there is nothing
    // to pass in, so no later "just include the reason, it is friendlier" can
    // reach a reader without first changing the shape and failing here.
    //
    // Asserted as a property of the value, not by inspecting the string: the
    // event object itself is only its kind.
    expect(Object.keys(event)).toEqual(['kind']);

    // And the render is a pure function of it, so no note, organisation or
    // tier can appear in a body that was never given one.
    for (const locale of ['en', 'nl'] as const) {
      const { body } = renderEvent(event, locale);
      expect(body).not.toMatch(/note|notitie/i);
      expect(body).not.toMatch(/https?:\/\//);
    }
  });

  it('says that a reply is the way to answer, and no longer that a person reads it', () => {
    // A refusal nobody can answer is the kind that gets forwarded to a
    // regulator rather than back to us. There is no address to write to in the
    // body on purpose — the reply-to of the mail is the channel, and hardcoding
    // one here would put a second, staler address into circulation.
    //
    // Until 2026-12-28 the line ended *A person reads it.* / *Een mens leest uw
    // antwoord.* (0177, D12 (a)). The owner, that day: *"don't say 'Een mens
    // leest uw antwoord.'. that is over the top: ofcourse a human reads mail."*
    // That a reply reaches a person stays true of the address it goes to
    // (0133); the mail no longer says so.
    for (const locale of ['en', 'nl'] as const) {
      const { body } = renderEvent(event, locale);
      expect(body).toMatch(/Reply to this email\.$|Beantwoord dan deze e-mail\.$/);
      expect(body).not.toMatch(/person reads|mens leest/i);
    }
  });

  it('is written in the language they asked in', () => {
    expect(renderEvent(event, 'en').subject).toBe('Ownpace — about your request');
    expect(renderEvent(event, 'nl').subject).toBe('Ownpace — over uw aanvraag');
    expect(renderEvent(event, 'nl').body).not.toEqual(renderEvent(event, 'en').body);
  });

  it('does not close by telling them to open the app', () => {
    // Same reason as the grant, and worse here: the reader has just been told
    // no, so pointing them at a door that will not open reads as a taunt.
    expect(renderEvent(event, 'en').body).not.toContain('Open the app');
    expect(renderEvent(event, 'nl').body).not.toContain('Open de app');
  });

  it('promises nothing it cannot keep — no "yet", no queue, no criteria', () => {
    // "Not right now" is what is true. "Not yet" is a promise nobody made, and
    // naming criteria invites an argument about them with somebody who is
    // already disappointed.
    const { body } = renderEvent(event, 'en');
    expect(body).not.toMatch(/waiting list|wait list|not yet|come back|reapply/i);
  });
});

describe('the yes mail, as the owner chose it (workplan 0177 §8, D11 (a))', () => {
  const asked = {
    kind: 'access_granted',
    organisation: 'Familie de Vries',
    appUrl: 'https://app.ownpace.eu',
    email: 'stranger@example.test',
  } as const;
  const byCode = { ...asked, withCode: true } as const;
  const LOCALES = ['en', 'nl'] as const;

  const FIRST = {
    en: { asked: 'You asked Ownpace for access. The answer is yes.', code: 'You used a code from someone you know. You are in.' },
    nl: {
      // The owner's own words of 2026-12-28.
      asked: 'U hebt Ownpace om toegang gevraagd, en bent toegelaten.',
      code: 'U gebruikte een code van iemand die u kent. U bent toegelaten.',
    },
  } as const;

  it.each(LOCALES)('opens with what happened: one line for a request, another for a code, in %s', (locale) => {
    expect(renderEvent(asked, locale).body.split('\n')[0]).toBe(FIRST[locale].asked);
    expect(renderEvent(byCode, locale).body.split('\n')[0]).toBe(FIRST[locale].code);
  });

  it.each(LOCALES)('names who sent the code in its first line, as the door does (0177 T9), in %s', (locale) => {
    const named = { ...byCode, giver: 'Anna de Vries' } as const;
    expect(renderEvent(named, locale).body.split('\n')[0]).toBe(
      locale === 'en' ? 'You used a code from Anna de Vries. You are in.' : 'U gebruikte een code van Anna de Vries. U bent toegelaten.',
    );
    // No name: the line the owner read, word for word. Never an address, never an empty name.
    for (const giver of [undefined, '', '   ']) {
      const event = giver === undefined ? byCode : { ...byCode, giver };
      expect(renderEvent(event, locale).body.split('\n')[0], String(giver)).toBe(FIRST[locale].code);
    }
    // A request the owner granted names nobody, whatever it is handed.
    expect(renderEvent({ ...asked, giver: 'Anna de Vries' }, locale).body).not.toContain('Anna de Vries');
  });

  it.each(LOCALES)('writes the name as it was given, even one that looks like a pattern, in %s', (locale) => {
    const giver = "Anna $& $1 {email} O'Brien <b>";
    const first = renderEvent({ ...byCode, giver }, locale).body.split('\n')[0];
    expect(first).toBe(
      locale === 'en' ? `You used a code from ${giver}. You are in.` : `U gebruikte een code van ${giver}. U bent toegelaten.`,
    );
  });

  it.each(LOCALES)('numbers its three steps, with the link and the address under the first two, in %s', (locale) => {
    const lines = renderEvent(asked, locale).body.split('\n');
    const at = (n: number) => lines.findIndex((line) => line.startsWith(`${n}. `));
    expect([at(1), at(2), at(3)].every((i) => i > 0)).toBe(true);
    expect(at(1) < at(2) && at(2) < at(3)).toBe(true);
    expect(lines.filter((line) => /^\d\. /.test(line))).toHaveLength(3);
    // Under step 1 the link, and why it ends in the person's own address.
    expect(lines[at(1) + 1]).toBe(`https://app.ownpace.eu/login?locale=${locale}#register=stranger%40example.test`);
    expect(lines[at(1) + 2]).toBe(
      locale === 'en'
        ? 'The link ends in your own email address. That lets the page fill it in for you.'
        : 'De link eindigt op uw eigen e-mailadres. Zo kan de pagina het voor u invullen.',
    );
    // Under step 2 the address to make the account with.
    expect(lines[at(2) + 1]).toBe('stranger@example.test');
    expect(lines[at(3)]).toBe(
      locale === 'en'
        ? '3. Choose a password. The sign-in service then mails a code to this email address. With it you confirm that it is yours.'
        : '3. Kies een wachtwoord. De aanmeldservice mailt daarna een code naar dit e-mailadres. Daarmee bevestigt u dat het van u is.',
    );
  });

  it.each(LOCALES)('no longer says it holds no link, and calls itself safe nowhere, in %s', (locale) => {
    for (const event of [asked, byCode, { ...byCode, alpha: true }]) {
      const { body } = renderEvent(event, locale);
      expect(body).not.toMatch(/no link or code|safe to forward|grants nobody|geen link of code|gerust doorsturen|geeft niemand toegang/i);
      expect(body).not.toMatch(/\bsafe\b|\bveilig\b/i);
    }
  });

  it.each(LOCALES)('names the guide before the person starts, then explains the word organisation, in %s', (locale) => {
    const { body } = renderEvent(
      {
        ...asked,
        alpha: true,
        alphaConditions: { en: 'https://legal.example.test/alpha.html', nl: 'https://legal.example.test/nl/alpha.html' },
        testerGuide: { en: 'https://site.example.test/alpha-guide.html', nl: 'https://site.example.test/nl/alpha-handleiding.html' },
      },
      locale,
    );
    const guide =
      locale === 'en'
        ? 'Read the guide before you start: https://site.example.test/alpha-guide.html'
        : 'Lees de handleiding voordat u begint: https://site.example.test/nl/alpha-handleiding.html';
    const name =
      locale === 'en'
        ? 'In the app your own space is called an organisation. Yours is called: Familie de Vries'
        : 'In de app heet uw eigen ruimte een organisatie. De uwe heet: Familie de Vries';
    const lines = body.split('\n');
    expect(lines).toContain(guide);
    expect(lines).toContain(name);
    expect(lines.indexOf(guide)).toBeLessThan(lines.indexOf(name));
    expect(lines.indexOf(lines.find((l) => /^3\. /.test(l))!)).toBeLessThan(lines.indexOf(guide));
    // The organisation is no longer a bare label at the top.
    expect(body).not.toMatch(/^Organisation: |^Organisatie: /m);
    // The conditions' address stays with the Alpha's paragraph, after the name.
    const conditions = lines.findIndex((l) => l.includes('legal.example.test'));
    expect(conditions).toBeGreaterThan(lines.indexOf(name));
  });

  it.each(LOCALES)('after a yes about Google carries the last screen’s sentence, with the address; without it, not, in %s', (locale) => {
    const said =
      locale === 'en'
        ? 'You want to move away from Google. We add stranger@example.test to a list at Google by hand, and write to you when that is done. Until then Google does not allow the connection.'
        : 'U wilt weg bij Google. Wij zetten stranger@example.test met de hand op een lijst bij Google, en schrijven u als dat is gebeurd. Tot dan laat Google de verbinding niet toe.';
    expect(renderEvent({ ...byCode, google: true }, locale).body.split('\n')).toContain(said);
    expect(renderEvent(byCode, locale).body).not.toContain('Google');
  });

  it.each(LOCALES)('keeps the same subject, in %s', (locale) => {
    expect(renderEvent(byCode, locale).subject).toBe(renderEvent(asked, locale).subject);
  });
});

describe('the no mail, one text in both languages (workplan 0177 §8, D12 (a))', () => {
  const event = { kind: 'access_declined' } as const;
  const paragraphs = (locale: 'en' | 'nl') => renderEvent(event, locale).body.split('\n\n');

  it('says the same things in both languages: the same paragraphs, in the same order', () => {
    expect(paragraphs('en')).toEqual([
      'You asked Ownpace for access. We cannot let you in now.',
      'We keep your request for 30 days and then delete it.',
      'Ownpace is open source: you can also run it yourself.',
      'Do you think we misunderstood you? Reply to this email.',
    ]);
    expect(paragraphs('nl')).toEqual([
      'U hebt Ownpace om toegang gevraagd. Wij kunnen u nu niet toelaten.',
      'Wij bewaren uw aanvraag nog 30 dagen en verwijderen die daarna.',
      'Ownpace is open source: u kunt het ook zelf draaien.',
      'Denkt u dat wij u verkeerd hebben begrepen? Beantwoord dan deze e-mail.',
    ]);
  });

  it('names the 30 days in both, and promises a later message in neither', () => {
    for (const locale of ['en', 'nl'] as const) {
      const { body } = renderEvent(event, locale);
      expect(body).toMatch(/\b30 (days|dagen)\b/);
      expect(body).not.toMatch(/inform you|let you know|when the Alpha has ended|open for everyone|laten weten|informeren|zodra/i);
    }
  });

  it('says nothing about a recommendation or a code: none is ever declined', () => {
    for (const locale of ['en', 'nl'] as const) {
      expect(renderEvent(event, locale).body).not.toMatch(/recommend|aanbevel|\bcode\b|gift|cadeau/i);
    }
  });
});

describe('the operator’s notice for a code (workplan 0177 §8)', () => {
  const letIn = { kind: 'access_requested', email: 'cato@example.test', withCode: true } as const;

  it('says somebody was let in with a recommendation, that nothing waits, and names the address', () => {
    const { body } = renderEvent(letIn, 'en');
    expect(body.split('\n\n')[0]).toBe(
      'Someone was let in with a recommendation. Nothing is waiting for you. The queue shows whose it was.',
    );
    expect(body).toContain('From: cato@example.test');
    expect(body).not.toMatch(/Nothing has been granted|Open the app/);
  });

  it('after a yes about Google, says to add the address to Google’s list and then to write to them', () => {
    expect(renderEvent({ ...letIn, google: true }, 'en').body).toContain(
      "They said this address is a Google account they want to move. Add it to Google's list of test users, then write to them.",
    );
    expect(renderEvent(letIn, 'en').body).not.toContain('Google');
  });

  it('is in English whatever language is asked for, with a subject that says what happened', () => {
    expect(renderEvent(letIn, 'nl')).toEqual(renderEvent(letIn, 'en'));
    expect(renderEvent(letIn, 'en').subject).toBe('Ownpace — somebody was let in with a recommendation');
  });

  it('a plain knock still says that nothing has been granted, and names no code', () => {
    const { body } = renderEvent({ kind: 'access_requested', email: 'dirk@example.test' }, 'en');
    expect(body).toMatch(/Nothing has been granted/);
    expect(body).not.toMatch(/recommendation|code/i);
  });
});

describe('renderDigest — tenant-level attention (0043 T4)', () => {
  it('sends for a tenant-level decision even with NO mappings at all', () => {
    // The hole 0030 T4 recorded: the digest was a list of mappings, so a
    // decision belonging to the tenant had nowhere to ride and reached nobody.
    const message = renderDigest([], 'en', 'daily', { pendingDecisions: 3 });

    expect(message, 'a pending decision must not be silence').toBeDefined();
    expect(message!.body).toContain('Your organisation');
    expect(message!.body).toContain('3');
  });

  it('keeps silence as the signal when nothing at all is waiting', () => {
    // The rule that makes the channel worth reading survives the change: an
    // empty digest is still no email.
    expect(renderDigest([], 'en', 'daily', { pendingDecisions: 0 })).toBeUndefined();
    expect(renderDigest([], 'en', 'daily', {})).toBeUndefined();
    expect(renderDigest([], 'en', 'daily')).toBeUndefined();
  });

  it('carries a tenant-level blind spot verbatim', () => {
    // "I could not look" is not "nothing is waiting" (rule 9).
    const message = renderDigest([], 'en', 'weekly', {
      blindSpots: ['the decision queue: connection refused'],
    });

    expect(message).toBeDefined();
    expect(message!.body).toContain('connection refused');
  });

  it('says it in Dutch too', () => {
    // EN/NL parity is a compile-time property for the KEYS; this pins that the
    // Dutch heading actually reaches the body rather than falling back to EN.
    const message = renderDigest([], 'nl', 'daily', { pendingDecisions: 1 });

    expect(message!.body).toContain('Uw organisatie');
    expect(message!.body).not.toContain('Your organisation');
  });
});

describe('auto-applied removals are narrated (ADR-0031, workplan 0048)', () => {
  it('keeps the email alive on their own — silent tidying is the one forbidden mode', () => {
    const m: MappingAttention = { ...quiet, autoApplied: 3 };
    expect(wantsAttention(m)).toBe(true);
    const digest = renderDigest([m], 'en', 'daily');
    expect(digest?.body).toContain('3 old copies of moved or renamed files removed automatically');
    // And each is recorded — the sentence says so, because an owner reading
    // this must know there is an audit row per removal, not a bulk note.
    expect(digest?.body).toContain('removed automatically (auto-apply)');
  });

  it('says it in Dutch too, and stays silent at zero', () => {
    const nl = renderDigest([{ ...quiet, autoApplied: 1 }], 'nl', 'weekly');
    expect(nl?.body).toContain('automatisch verwijderd');
    expect(renderDigest([quiet], 'en', 'daily')).toBeUndefined();
  });
});

describe('open sharing-checklist rows are narrated (ADR-0032, workplan 0052 T6a)', () => {
  it('keep the email alive on their own — a forgotten checklist is what the digest prevents', () => {
    const m: MappingAttention = { ...quiet, sharingOpen: 4 };
    expect(wantsAttention(m)).toBe(true);
    const en = renderDigest([m], 'en', 'daily');
    expect(en?.body).toContain('4 rows open on the sharing checklist');
    const nl = renderDigest([m], 'nl', 'weekly');
    expect(nl?.body).toContain('4 regels open op de Delen-checklist');
  });
});

/**
 * An order, confirmed (workplan 0111 T7, slice 7e; terms §6, §7; article 8(7)
 * of the Consumer Rights Directive): what was ordered, at which price and
 * when; while a consumer's fourteen days run, how to withdraw, and the
 * request to begin in the order button's own words when it was made; the
 * terms; and nothing asked of its reader.
 */
describe('an order, confirmed by email (0111 T7, slice 7e)', () => {
  const ordered = {
    kind: 'order_confirmed',
    organisation: 'De Vries thuis',
    // In a Dutch mail the API names the plan in Dutch (the owner decided on 2026-11-24).
    order: { kind: 'tier', tier: 'Klein', monthly: '€ 5,00' },
    orderedAt: '1 oktober 2026 om 09:30 UTC',
    withdrawUntil: '15 oktober 2026',
    beganOnRequest: true,
    terms: 'https://www.ownpace.eu/nl/voorwaarden.html',
  } as const;

  it('says what was ordered and when, how to withdraw, and the request to begin, in Dutch', () => {
    const nl = renderEvent(ordered, 'nl');
    expect(nl.subject).toBe('Ownpace — uw bestelling');
    expect(nl.body).toBe(
      [
        'Organisatie: De Vries thuis',
        '',
        'U bestelde met betalingsverplichting op 1 oktober 2026 om 09:30 UTC:',
        '  - Ownpace Klein, € 5,00 per maand',
        '',
        'Met deze e-mail bevestigen we dat. Elke maand wordt vooraf gefactureerd (voorwaarden §8).',
        '',
        'Als consument kunt u deze overeenkomst zonder opgave van redenen herroepen, tot het einde van 15 oktober 2026. ' +
          'Gebruik Hier de overeenkomst herroepen op de pagina Facturering in de app, of stuur een ondubbelzinnige verklaring aan support@ownpace.eu. ' +
          'U kunt het modelformulier in §15 van de voorwaarden gebruiken.',
        '',
        'U hebt ons gevraagd direct te beginnen, binnen die 14 dagen. Herroept u, dan betaalt u voor het deel van de dienst dat al geleverd is, ' +
          'naar verhouding van de afgesproken prijs, en niet meer.',
        '',
        'De voorwaarden: https://www.ownpace.eu/nl/voorwaarden.html',
      ].join('\n'),
    );
  });

  it('says the days used cost nothing when the button did not ask, in English, for a band once', () => {
    const en = renderEvent(
      {
        ...ordered,
        order: { kind: 'top_up', band: '100 GB', price: '€19.00' },
        orderedAt: '1 October 2026 at 09:30 UTC',
        withdrawUntil: '15 October 2026',
        beganOnRequest: false,
        terms: 'https://www.ownpace.eu/terms.html',
      },
      'en',
    );
    expect(en.subject).toBe('Ownpace — your order');
    expect(en.body).toContain('You ordered, with obligation to pay, on 1 October 2026 at 09:30 UTC:');
    expect(en.body).toContain('  - 100 GB more data room, once, for €19.00');
    expect(en.body).toContain('This email confirms it. It is billed once.');
    expect(en.body).toContain('until the end of 15 October 2026. Use Withdraw from contract here on the Billing page');
    expect(en.body).toContain('If you withdraw, you pay nothing for the days already used.');
    expect(en.body).not.toContain('You asked us to begin');
    expect(en.body.endsWith('The terms: https://www.ownpace.eu/terms.html')).toBe(true);
  });

  it('says a year paid ahead: its months, its price, and that it is credit and not refunded (0111 T11)', () => {
    const year = { kind: 'year', tier: 'Middel', price: '€ 72,00', from: 'november 2026', to: 'oktober 2027' } as const;
    const nl = renderEvent({ ...ordered, order: year, withdrawUntil: null, beganOnRequest: false }, 'nl');
    expect(nl.body).toContain('  - Ownpace Middel, een jaar vooruit, november 2026 tot en met oktober 2027: € 72,00');
    expect(nl.body).toContain(
      'Met deze e-mail bevestigen we dat. Het wordt nu gefactureerd, als tegoed: elke maand van het jaar betaalt de helft ' +
        'van de maandprijs van het pakket dat ze gebruikte, en wat na het jaar over is, betaalt de maanden daarna tegen de ' +
        'volle prijs. Het wordt niet terugbetaald, en wat er over is vervalt als u uw account sluit (voorwaarden §8).',
    );
    const en = renderEvent(
      { ...ordered, order: { ...year, tier: 'Medium', price: '€72.00', from: 'November 2026', to: 'October 2027' }, withdrawUntil: null },
      'en',
    );
    expect(en.body).toContain('  - Ownpace Medium, a year ahead, November 2026 to October 2027: €72.00');
    expect(en.body).toContain('It is billed now, as credit: each month of the year pays half the monthly price of the plan it used');
    expect(en.body).toContain('It is not refunded, and what is left ends if you close your account (terms §8).');
  });

  it('says nothing of withdrawing to a business, and asks nothing of its reader', () => {
    const en = renderEvent({ ...ordered, withdrawUntil: null, beganOnRequest: false }, 'en');
    expect(en.body).not.toMatch(/withdraw|consumer/i);
    expect(en.body).not.toMatch(/open the app/i);
  });
});

describe("a year's credit running out — said once, to whoever pays (0111 T11, slice Y3)", () => {
  const notice = {
    kind: 'credit_running_out',
    organisation: 'De Vries',
    month: 'oktober 2027',
    left: '€ 0,00',
    tier: 'Middel',
    cost: '€ 12,00',
    halfPrice: false,
  } as const;

  it('says what is left, what the month costs, and how to keep paying ahead, in Dutch', () => {
    const nl = renderEvent(notice, 'nl');
    expect(nl.subject).toBe('Ownpace — uw tegoed raakt op');
    expect(nl.body).toBe(
      [
        'Organisatie: De Vries',
        '',
        'Uw tegoed is niet genoeg voor heel oktober 2027:',
        '  - Tegoed over: € 0,00',
        '  - Ownpace Middel, oktober 2027: € 12,00',
        '',
        'Wat uw tegoed niet betaalt, wordt aan het begin van elke maand gefactureerd, per maand (voorwaarden §8).',
        '',
        'Wilt u vooruit blijven betalen, koop dan nog een jaar onder Een jaar vooruit op de pagina Facturering in de app: ' +
          'zes keer de maandprijs, voor twaalf maanden tegen de halve prijs.',
      ].join('\n'),
    );
  });

  it('says a month of a year at half price in its invoice line\'s words, in English, and asks nothing more', () => {
    const en = renderEvent(
      // Large at half its €40, while less than that is left.
      { ...notice, organisation: 'De Vries', month: 'November 2027', left: '€12.00', tier: 'Large', cost: '€20.00', halfPrice: true },
      'en',
    );
    expect(en.subject).toBe('Ownpace — your credit is running out');
    expect(en.body).toContain('Your credit does not pay for all of November 2027:');
    expect(en.body).toContain('  - Credit left: €12.00');
    expect(en.body).toContain('  - Ownpace Large, November 2027: €20.00, at half the monthly price (a year ahead)');
    expect(en.body).toContain('buy another year under A year ahead on the Billing page in the app');
    expect(en.body).not.toMatch(/open the app/i);
  });
});

describe('money to give back — addressed to the operator, in English (0111; 2026-10-11)', () => {
  const base = { kind: 'money_to_give_back', organisationId: 'org-1', creditNote: '2026-0010', invoice: '2026-0009' } as const;

  it('says a transfer by hand, with the amount and where to book it', () => {
    const { subject, body } = renderEvent({ ...base, reason: 'by_hand', cents: 400 }, 'en');
    expect(subject).toBe('Ownpace — money owed back to a customer');
    expect(body).toContain('Credit note 2026-0010 credits EUR 4.00 on invoice 2026-0009, which was paid, but not through Mollie.');
    expect(body).toContain('by bank transfer, within 14 days of the withdrawal (terms §7), and book it on the credit note in Moneybird.');
    expect(body).toContain('Organisation: org-1');
    expect(body).toContain('mark it there once it is paid back');
  });

  it('says a failed refund, and whether its payment must come off the credit note', () => {
    const booked = renderEvent({ ...base, reason: 'refund_failed', cents: 300, refundId: 're_1', inTheBooks: true }, 'en').body;
    expect(booked).toContain("Mollie's refund re_1 of EUR 3.00 for credit note 2026-0010 ended failed: the money did not go back.");
    expect(booked).toContain('take its payment off the credit note in Moneybird (booked under re_1).');
    const canceled = renderEvent({ ...base, reason: 'refund_canceled', cents: 300, refundId: 're_2', inTheBooks: false }, 'en').body;
    expect(canceled).toContain('ended canceled');
    expect(canceled).toContain('It was not booked in Moneybird, and will not be.');
  });

  it('says a late refund, which leaves the list by itself', () => {
    const { body } = renderEvent({ ...base, reason: 'refund_late', cents: 300, refundId: 're_3', refundStatus: 'queued' }, 'en');
    expect(body).toContain("Mollie's refund re_3 of EUR 3.00 for credit note 2026-0010 is still queued a week after it was made.");
    expect(body).toContain('lists it under Money to give back until Mollie ends it');
    expect(body).not.toContain('mark it there');
  });

  it('is in English whatever language is asked for, and names nobody', () => {
    const event = { ...base, reason: 'by_hand', cents: 400 } as const;
    expect(renderEvent(event, 'nl')).toEqual(renderEvent(event, 'en'));
  });
});

describe('an organisation its owner closed — addressed to the operator, in English (0144 T8)', () => {
  const base = { kind: 'organisation_closed', organisationId: 'org-1', subjects: ['sub-1', 'sub-2'] } as const;
  const closed = { ...base, windowDays: 30, erasedFrom: '2027-01-22' } as const;

  it('says the day, and the two steps by hand, each account with its command', () => {
    const { subject, body } = renderEvent(closed, 'en');
    expect(subject).toBe('Ownpace — an organisation was closed by its owner');
    expect(body).toContain('Organisation: org-1');
    expect(body).toContain('Its data is erased on 2027-01-22 (they chose 30 days). Until then its owner can reopen it');
    const google = body.indexOf("1. Google's list of test users");
    const accounts = body.indexOf('2. The sign-in accounts');
    // Google first: an account that is still there says whose address it was.
    expect(google).toBeGreaterThan(-1);
    expect(accounts).toBeGreaterThan(google);
    expect(body).toContain('./deploy/compose/idp-strays.sh --subject sub-1 --remove\n./deploy/compose/idp-strays.sh --subject sub-2 --remove');
    expect(body).toContain('Tenant offboarding, section 4');
  });

  it('for 0 days: within the hour, and no way back', () => {
    const { body } = renderEvent({ ...closed, windowDays: 0, erasedFrom: '2026-12-23' }, 'en');
    expect(body).toContain('erased by the next purge, within the hour. That cannot be undone.');
    expect(body).not.toMatch(/reopen|2026-12-23/);
  });

  it('says so when nobody ever signed in to it', () => {
    const { body } = renderEvent({ ...closed, subjects: [] }, 'en');
    expect(body).toContain('2. No sign-in account: nobody signed in to it.');
    expect(body).not.toContain('idp-strays.sh');
  });

  it('is in English whatever language is asked for, and does not say to open the app', () => {
    expect(renderEvent(closed, 'nl')).toEqual(renderEvent(closed, 'en'));
    expect(renderEvent(closed, 'en').body).not.toMatch(/open the app/i);
  });
});

/**
 * A SUBJECT SAYS WHO AND WHAT (workplan 0189 T22, finding F34).
 *
 * In a list of mails the subject is all a person reads. *"Ownpace — u bent
 * uitgenodigd deel te nemen"* named neither who invites nor the organisation,
 * and *"Ownpace — een migratie wacht op u"* was one subject for every
 * migration, which during the Alpha comes each week for each Google account.
 * The subject keeps its dash (the owner, 2026-12-28). What comes after it
 * names the person and what happened, in the words the mail itself uses.
 */
describe('a subject says who and what (workplan 0189 T22, F34)', () => {
  const subject = (event: NotificationEvent, locale: 'en' | 'nl') => renderEvent(event, locale).subject;

  describe('an invitation', () => {
    const invited = {
      kind: 'member_invited',
      organisation: 'Familie de Vries',
      appUrl: 'https://app.example.test',
      email: 'guest@example.test',
      privacyPolicy: 'https://site.example.test/privacy.html',
    } as const;

    it('names who invites and the organisation', () => {
      const event = { ...invited, invitedBy: 'anna@example.test' };
      expect(subject(event, 'en')).toBe('Ownpace — anna@example.test invites you to Familie de Vries');
      expect(subject(event, 'nl')).toBe('Ownpace — anna@example.test nodigt u uit bij Familie de Vries');
    });

    it('names the organisation alone where nobody is known to have invited', () => {
      expect(subject(invited, 'en')).toBe('Ownpace — you are invited to Familie de Vries');
      expect(subject(invited, 'nl')).toBe('Ownpace — u bent uitgenodigd bij Familie de Vries');
    });

    it('leaves a name out that the mail itself would leave out, and still says who invites', () => {
      // `organisationNameForMail`: a web address is not a name, and this mail goes to anybody's address.
      const event = { ...invited, organisation: 'Win a prize at www.example.test', invitedBy: 'anna@example.test' };
      expect(subject(event, 'en')).toBe('Ownpace — anna@example.test invites you');
      expect(subject(event, 'nl')).toBe('Ownpace — anna@example.test nodigt u uit');
      const neither = { ...invited, organisation: 'Win a prize at www.example.test' };
      expect(subject(neither, 'en')).toBe('Ownpace — you are invited to join an organisation');
      expect(subject(neither, 'nl')).toBe('Ownpace — u bent uitgenodigd deel te nemen');
    });

    it('stays one line whatever the inviter is called', () => {
      const event = { ...invited, invitedBy: 'anna@example.test\r\nBcc: someone@example.invalid' };
      for (const locale of ['en', 'nl'] as const) {
        expect(subject(event, locale), locale).not.toMatch(/[\r\n]/);
        expect(subject(event, locale), locale).toContain('Familie de Vries');
      }
    });
  });

  describe('a migration that stopped until somebody acts', () => {
    const mapping = { id: 'm', name: 'Gmail to Nextcloud' };
    const expired = { why: 'expired', side: 'source', domains: ['email'], accounts: ['Google'], wayBack: 'reconnect' } as const;
    const failing = { why: 'failing', side: 'target', domains: ['file'], accounts: ['Nextcloud'], wayBack: 'its_page' } as const;
    const needs = (stopped: readonly StoppedOn[], person?: string): NotificationEvent => ({
      kind: 'migration_needs_you',
      mapping,
      ...(person === undefined ? {} : { person }),
      stopped,
    });

    it('says whose connection to which account expired, in the mail’s own words', () => {
      expect(subject(needs([expired], 'Anna'), 'en')).toBe("Ownpace — Anna's connection to Google has expired");
      expect(subject(needs([expired], 'Anna'), 'nl')).toBe('Ownpace — de verbinding van Anna met Google is verlopen');
      // Nobody's: the account is still named.
      expect(subject(needs([expired]), 'en')).toBe('Ownpace — the connection to Google has expired');
      expect(subject(needs([expired]), 'nl')).toBe('Ownpace — de verbinding met Google is verlopen');
    });

    it('names no account where the pass could not tell which of the two it was', () => {
      const one = { ...expired, side: undefined, accounts: ['Google', 'Nextcloud'], wayBack: 'either_button' } as const;
      expect(subject(needs([one], 'Anna'), 'en')).toBe('Ownpace — a connection of Anna has expired');
      expect(subject(needs([one], 'Anna'), 'nl')).toBe('Ownpace — een verbinding van Anna is verlopen');
      expect(subject(needs([one]), 'en')).toBe('Ownpace — a connection has expired');
      expect(subject(needs([one]), 'nl')).toBe('Ownpace — een verbinding is verlopen');
    });

    it('says whose migration keeps failing', () => {
      expect(subject(needs([failing], 'Anna'), 'en')).toBe("Ownpace — Anna's migration keeps failing");
      expect(subject(needs([failing], 'Anna'), 'nl')).toBe('Ownpace — de migratie van Anna blijft mislukken');
      expect(subject(needs([failing]), 'en')).toBe('Ownpace — a migration keeps failing');
      expect(subject(needs([failing]), 'nl')).toBe('Ownpace — een migratie blijft mislukken');
    });

    it('says whose migration needs somebody where two things stopped it', () => {
      expect(subject(needs([expired, failing], 'Anna'), 'en')).toBe("Ownpace — Anna's migration needs you");
      expect(subject(needs([expired, failing], 'Anna'), 'nl')).toBe('Ownpace — de migratie van Anna wacht op u');
      expect(subject(needs([expired, failing]), 'en')).toBe('Ownpace — a migration needs you');
      expect(subject(needs([expired, failing]), 'nl')).toBe('Ownpace — een migratie wacht op u');
    });
  });

  describe('a first copy', () => {
    const done = { kind: 'first_copy_complete', counts: [{ domain: 'email', arrived: 10, leftAsIs: 0, notCopied: 0 }] } as const;

    it('says whose it is', () => {
      expect(subject({ ...done, person: 'Anna' }, 'en')).toBe("Ownpace — Anna's first copy is done");
      expect(subject({ ...done, person: 'Anna' }, 'nl')).toBe('Ownpace — de eerste kopie van Anna is klaar');
    });

    it('keeps its words on an appliance, which has one person and names nobody', () => {
      expect(subject(done, 'en')).toBe('Ownpace — the first copy is done');
      expect(subject(done, 'nl')).toBe('Ownpace — de eerste kopie is klaar');
    });
  });

  it('keeps a name to one line and a length a list of mails shows', () => {
    const long = `${'Anna '.repeat(30)}\nJansen`;
    for (const locale of ['en', 'nl'] as const) {
      const said = subject({ kind: 'first_copy_complete', person: long, counts: [] }, locale);
      expect(said, locale).not.toMatch(/[\r\n]/);
      expect(said.length, locale).toBeLessThan(110);
      expect(said, locale).toContain('…');
    }
  });

  it('names nobody where the name is nothing a person reads', () => {
    expect(subject({ kind: 'first_copy_complete', person: ' \n ', counts: [] }, 'en')).toBe('Ownpace — the first copy is done');
  });
});

/**
 * A LINK WHERE ONE IS WANTED (workplan 0189 T22, finding F34). The first-copy
 * mail ended *"open the migration in the app"*, and the summary *"Open the app
 * to act on any of the above"*. Neither said where the app is. Each carries the
 * address on a line of its own under that sentence, where the sender knows
 * it. An appliance's own address is its owner's to know, so its mails stay as
 * they were.
 */
describe('a link where one is wanted (workplan 0189 T22, F34)', () => {
  const done = {
    kind: 'first_copy_complete',
    person: 'Anna',
    counts: [{ domain: 'email', arrived: 10, leftAsIs: 0, notCopied: 0 }],
  } as const;
  const waiting: MappingAttention = {
    mappingId: 'm',
    name: 'Gmail to Nextcloud',
    pendingDecisions: 2,
    deletionsWaiting: 0,
    movesWaiting: 0,
    failuresWaiting: 0,
    readyForCutover: false,
    autoApplied: 0,
    sharingOpen: 0,
  };

  it.each(['en', 'nl'] as const)('the first-copy mail ends with the person’s page, under the sentence that sends them there, in %s', (locale) => {
    const lines = renderEvent({ ...done, url: 'https://app.example.test/people/p1' }, locale).body.split('\n');
    expect(lines.at(-1)).toBe('https://app.example.test/people/p1');
    expect(lines.at(-2)).toBe(
      locale === 'en'
        ? 'When you are ready, check what arrived: open the migration in the app and choose Check.'
        : renderEvent(done, 'nl').body.split('\n').at(-1),
    );
  });

  it('the first-copy mail without an address is as it was', () => {
    for (const locale of ['en', 'nl'] as const) {
      expect(renderEvent(done, locale).body, locale).not.toContain('http');
    }
  });

  it.each(['en', 'nl'] as const)('the summary ends with the app’s address, under the sentence that says to open it, in %s', (locale) => {
    const plain = renderDigest([waiting], locale, 'weekly')!.body.split('\n');
    const linked = renderDigest([waiting], locale, 'weekly', undefined, 'https://app.example.test')!.body.split('\n');
    expect(linked.at(-1)).toBe('https://app.example.test');
    expect(linked.slice(0, -1)).toEqual(plain);
    expect(plain.at(-1), 'the sentence above the link says to open the app').toMatch(/Open (the|de) app/);
  });

  it('a summary with nothing waiting is still no mail, with an address or without', () => {
    expect(renderDigest([], 'en', 'weekly', undefined, 'https://app.example.test')).toBeUndefined();
  });
});

describe('the bring-up document names each mail by its subject (2026-12-23)', () => {
  // Whoever hands a caught mail on looks for it in the catcher by the subject
  // the document prints. Two of the Dutch ones were no mail's. An invitation's
  // subject names who invites and the organisation since 0189 T22, so the
  // document prints it with `{who}` and `{organisation}` where the two stand,
  // and a finished migration's with `{person}`. This renders them with those
  // words for names.
  it('in both languages', () => {
    const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
    const table = [
      ...readFileSync(join(root, 'docs', 'managed-bring-up.md'), 'utf8').matchAll(
        /^\| \*(Ownpace — [^*]+)\* \(`([a-z_]+)`; Dutch \*([^*]+)\*\) \|/gm,
      ),
    ].map(([, en, kind, nl]) => [kind, en, `Ownpace — ${nl}`]);
    const to = { organisation: 'Jansen', appUrl: 'https://app.example.test', email: 'a@example.test' };
    const events: NotificationEvent[] = [
      { kind: 'access_granted', ...to },
      { kind: 'access_declined' },
      {
        kind: 'member_invited',
        ...to,
        organisation: '{organisation}',
        invitedBy: '{who}',
        privacyPolicy: 'https://site.example.test/privacy.html',
      },
      { kind: 'migration_finished', mapping: { id: 'm' }, person: '{person}' },
      {
        kind: 'your_organisation_closed',
        organisation: '{organisation}',
        windowDays: 30,
        erasedFrom: '28 January 2027',
        completes: 'c',
        privacyPolicy: 'https://site.example.test/privacy.html',
        access: [],
      },
      { kind: 'grace_ends_soon', mapping: { id: 'm' }, person: '{person}', when: 'tomorrow', ends: [] },
      { kind: 'looking_less_often', migrations: [{ mapping: { id: 'm' }, step: 'daily' }] },
      { kind: 'keep_or_finish', migrations: [{ mapping: { id: 'm' }, why: 'copied', since: '28 November 2026' }] },
      {
        kind: 'stops_unless_confirmed',
        migrations: [{ mapping: { id: 'm' }, person: '{person}', confirmed: '12 April 2027' }],
        stops: '{when}',
        plan: 'Small',
      },
      { kind: 'stopped_unconfirmed', migrations: [{ mapping: { id: 'm' }, person: '{person}' }], stopped: '1 March 2028' },
    ];
    expect(table).toEqual(events.map((e) => [e.kind, renderEvent(e, 'en').subject, renderEvent(e, 'nl').subject]));
  });
});
