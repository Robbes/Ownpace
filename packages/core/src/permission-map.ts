// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Mapping a source right to its target equivalent (workplan 0029 T2, §14.2).
 *
 * §14.2 is explicit about what NOT to build: *"without a fragile full ACL
 * translator"*. Permission models differ enough between O365 and the targets
 * that a 1:1 translation is often impossible, and a translator that guessed
 * would produce target ACLs nobody asked for — the worst kind of wrong,
 * because they look deliberate.
 *
 * So this is a **table, not a translator**. Each source right either has a
 * clean equivalent, which is named, or it does not, and is named `manual`.
 * There is no third verdict and no confidence score: a right maps cleanly or
 * a person decides. Reviewing this file should be enough to know exactly what
 * the report will say about any grant.
 *
 * NOTHING HERE APPLIES ANYTHING. §14.2's apply step is deferred by owner
 * decision (workplan 0029's own note), so `clean` means *"this is what it
 * corresponds to on the target"*, not *"we will do it"*. Every item in the
 * report is a step for a person until that decision is revisited — and the
 * runbook says so, rather than letting `clean` be read as `handled`.
 */

import { calendarShareIn, fileShareIn, type PermissionGrant } from '@openmig/shared';

/** The reader's language for `target` (workplan 0144); `note` stays English. */
export type ReportLanguage = 'en' | 'nl';

/**
 * Where this migration's calendars go, as far as sharing one again depends on
 * it (workplan 0171 T7). A Nextcloud's calendars are shared over CalDAV, and
 * Ownpace does that; nobody else's, so there a person does. A caller that does
 * not say which it is gets `other`, which promises nothing.
 */
export type CalendarTarget = 'nextcloud' | 'other';

export interface PermissionMapping {
  /**
   * `clean` — the target has a direct equivalent, named in `target`.
   * `manual` — it does not, and `target` says what to do instead.
   *
   * Two verdicts on purpose. Anything fuzzier invites a translator.
   */
  readonly verdict: 'clean' | 'manual';
  /** What it corresponds to on the target, in the owner's terms and language. */
  readonly target: string;
  /** Why, when the reason is not obvious from the target alone. English: no report prints it. */
  readonly note?: string;
}

/**
 * Map one grant.
 *
 * Deliberately total: every grant gets a verdict, and the fallback is
 * `manual` rather than a throw or a silent drop. A right this table has not
 * seen before is exactly the one an owner must be told about.
 *
 * `lang` words `target` for the person reading it (workplan 0144): the
 * permission report, and the sharing checklist through `verdictTargetFor`
 * (UX sweep, 2026-10-17). The verdict never depends on it. English is the
 * default, and what the checklist stores in `verdict_target`.
 *
 * `calendars` is where this migration's calendars go: the one thing beside the
 * grant that a verdict depends on.
 */
export function mapGrant(
  grant: PermissionGrant,
  lang: ReportLanguage = 'en',
  calendars: CalendarTarget = 'other',
): PermissionMapping {
  const say = (en: string, nl: string): string => (lang === 'nl' ? nl : en);

  if (grant.subject === 'calendar') return mapCalendar(grant, say, calendars);

  if (grant.subject === 'drive_item') {
    if (grant.viaLink) {
      // A link is not a right held by anybody — it is a URL that works. It
      // cannot be "translated": recreating one is a deliberate act with its
      // own risk, and the owner may well want it to end at the migration.
      return {
        verdict: 'manual',
        target: say(
          'decide whether this link should exist at all after the move — a sharing link is a ' +
            'URL that works for whoever has it, so migrating it silently would carry that ' +
            'access across without anybody choosing to',
          'beslis of deze link na de migratie nog moet bestaan. Een deellink werkt voor ' +
            'iedereen die hem heeft. Gaat hij ongemerkt mee, dan houdt iedereen met de link ' +
            'toegang, zonder dat iemand dat koos',
        ),
        note: 'Not a right held by a person, so there is nothing to translate.',
      };
    }
    const byHand = fileByHand(grant.role, say);
    if (byHand !== undefined) return byHand;
    const writable = /write|owner|editor/i.test(grant.role);
    return {
      verdict: 'clean',
      target: writable
        ? say('a Nextcloud share with edit permission', 'een Nextcloud-deling met bewerkrechten')
        : say('a Nextcloud share, read-only', 'een Nextcloud-deling, alleen lezen'),
      note: 'A per-person file or folder share exists on both sides.',
    };
  }

  // Mailbox rights. These never arrive from Graph — `mailboxDelegations()`
  // reports that it cannot read them — so they get here only from an
  // inventory a person captured by hand, which is exactly when the target
  // convention is worth stating.
  if (/fullaccess/i.test(grant.role)) {
    // The convention is the architecture's (SAD §14.1); the line is a step
    // for a person, who cannot open that document, so it does not cite it.
    return {
      verdict: 'manual',
      target: say(
        'give each person who needs the shared mailbox their own app password for it',
        'geef iedereen die het gedeelde postvak nodig heeft er een eigen app-wachtwoord voor',
      ),
      note: 'The target has no per-person mailbox ACL; app passwords are the convention, and they can be withdrawn individually.',
    };
  }
  if (/sendas|sendonbehalf/i.test(grant.role)) {
    return {
      verdict: 'manual',
      target: say(
        'configure Send-As for this address on the target platform',
        'stel Send-As voor dit adres in in het nieuwe account',
      ),
      note: 'Send-As is a platform setting on the target, not a permission this tool can grant.',
    };
  }

  return {
    verdict: 'manual',
    target: say(
      'no equivalent is known for this right — decide what it should become',
      'voor dit recht is geen tegenhanger bekend. Beslis wat het moet worden',
    ),
    note: 'This table has no entry for it, which is itself worth knowing before cutover.',
  };
}

/**
 * A file's or a folder's right that is a person's to decide about (workplan
 * 0055 T6), or undefined for one that a share on the new account equals.
 *
 * A share there is one person's, and is for all of what is shared. So a right
 * of a group, or of a whole organisation, is a person's step, and so is that of
 * somebody of whom there is only a name, or the name that they have on another
 * server: in the new account it can be another person's. So is a right that was
 * for less than what is in the folder: `traverse`, where somebody only passes
 * through to a folder in it that they do have, a folder in it that was kept from
 * them, or one of two folders of Google Drive with one name, which are one in
 * the new account. And so is one whose word nobody knows, which Dropbox calls
 * `other`.
 */
function fileByHand(role: string, say: (en: string, nl: string) => string): PermissionMapping | undefined {
  const { word, marks } = fileShareIn(role);
  if (marks.includes('domain')) {
    return {
      verdict: 'manual',
      target: say(
        'a whole organisation had this access, not one person: share this yourself in the new account, with the ' +
          'people who need it',
        'een hele organisatie had deze toegang, niet één persoon. Deel dit zelf in het nieuwe account, met de mensen ' +
          'die het nodig hebben',
      ),
    };
  }
  if (marks.includes('name')) {
    return {
      verdict: 'manual',
      target: say(
        'the old account gives only a name here, and no address. In the new account somebody else can have that name, ' +
          'so share this yourself',
        'het oude account geeft hier alleen een naam, en geen adres. In het nieuwe account kan iemand anders zo heten. ' +
          'Deel dit daarom zelf',
      ),
    };
  }
  if (marks.includes('elsewhere')) {
    return {
      verdict: 'manual',
      target: say(
        'this was shared with somebody on another server. In the new account nobody is found by the name they have ' +
          'there, so share this yourself',
        'dit was gedeeld met iemand op een andere server. In het nieuwe account is niemand te vinden met de naam van ' +
          'daar. Deel dit daarom zelf',
      ),
    };
  }
  if (marks.includes('group')) {
    return {
      verdict: 'manual',
      target: say(
        'a group had this access, not one person: share this yourself in the new account, with the people of that ' +
          'group who need it',
        'een groep had deze toegang, niet één persoon. Deel dit zelf in het nieuwe account, met de mensen uit die ' +
          'groep die het nodig hebben',
      ),
    };
  }
  if (marks.includes('twins')) {
    return {
      verdict: 'manual',
      target: say(
        'the old account has two folders of this name here. In the new account they are one. Share it there ' +
          'yourself, if that is right',
        'in het oude account staan hier twee mappen met deze naam. In het nieuwe account is dat één map. Deel die ' +
          'daar zelf, als dat klopt',
      ),
    };
  }
  if (marks.includes('partly')) {
    return {
      verdict: 'manual',
      target: say(
        'this person could not open or change everything in this folder. A share in the new account is for all of it, ' +
          'so decide yourself whether to share this folder',
        'deze persoon kon niet alles in deze map openen of wijzigen. Delen in het nieuwe account geldt voor de hele ' +
          'map. Beslis daarom zelf of u deze map deelt',
      ),
    };
  }
  if (word === 'traverse') {
    return {
      verdict: 'manual',
      target: say(
        'this person could pass through this folder, and not see all that is in it. A share in the new account ' +
          'shows all of it, so decide yourself whether to share this folder',
        'deze persoon kon wel door deze map heen, maar niet alles zien wat erin staat. Delen in het nieuwe account ' +
          'toont alles. Beslis daarom zelf of u deze map deelt',
      ),
    };
  }
  if (word === 'other') {
    return {
      verdict: 'manual',
      target: say(
        'it is not known what this access allowed: look it up in the old account, then share this yourself in the ' +
          'new account',
        'het is niet bekend wat deze toegang toestond. Zoek dat op in het oude account en deel dit daarna zelf in ' +
          'het nieuwe account',
      ),
    };
  }
  return undefined;
}

/**
 * A calendar's share (workplan 0171 T7).
 *
 * `clean` is one person who could read the calendar, or read and change it, on
 * a calendar we know, at a Nextcloud. Nothing else is: a Nextcloud share is one
 * person's, and shows every event. So whoever saw less than the events, such as
 * only when there is one, is a person's to decide about, and so is everybody
 * who is not one person.
 */
function mapCalendar(
  grant: PermissionGrant,
  say: (en: string, nl: string) => string,
  calendars: CalendarTarget,
): PermissionMapping {
  const byHand = (en: string, nl: string): PermissionMapping => ({ verdict: 'manual', target: say(en, nl) });
  if (grant.viaLink) {
    return byHand(
      'this calendar is public, or opens for whoever has its link: decide whether it should be so in the new ' +
        'account too, and if so, make it public there yourself',
      'deze agenda is openbaar, of gaat open voor iedereen met de link. Beslis of dat in het nieuwe account ' +
        'ook moet. Zo ja, maak de agenda daar dan zelf openbaar',
    );
  }
  const { access, holder } = calendarShareIn(grant);
  if (access === 'part') {
    return byHand(
      'this access did not show everything in the calendar, for example only when there is an event. A share on ' +
        'the new provider can show every event, so decide yourself whether to share this calendar',
      'deze toegang liet niet alles in de agenda zien, bijvoorbeeld alleen wanneer er een afspraak is. Delen op ' +
        'de nieuwe aanbieder kan elke afspraak tonen. Beslis daarom zelf of u deze agenda deelt',
    );
  }
  switch (holder) {
    case 'group':
      return byHand(
        'a group had this access, not one person: share this calendar yourself in the new account, with the ' +
          'people of that group who need it',
        'een groep had deze toegang, niet één persoon. Deel deze agenda zelf in het nieuwe account, met de ' +
          'mensen uit die groep die hem nodig hebben',
      );
    case 'domain':
      return byHand(
        'everybody in an organisation had this access, not one person: share this calendar yourself in the new ' +
          'account, with the people who need it',
        'iedereen in een organisatie had deze toegang, niet één persoon. Deel deze agenda zelf in het nieuwe ' +
          'account, met de mensen die hem nodig hebben',
      );
    case 'not answered':
      return byHand(
        'this person was invited and had not answered: share this calendar yourself in the new account, if they ' +
          'still need it',
        'deze persoon was uitgenodigd, maar had nog niet geantwoord. Deel deze agenda zelf in het nieuwe ' +
          'account, als die persoon hem nog nodig heeft',
      );
    case 'unknown':
      return byHand(
        'the old provider does not say who this is: look it up there, then share this calendar yourself in the new ' +
          'account',
        'de oude aanbieder zegt niet wie dit is. Zoek dat daar op en deel deze agenda daarna zelf in het nieuwe ' +
          'account',
      );
    case undefined:
      break;
  }
  if (access === 'unknown') {
    return byHand(
      'it is not known what this access allowed: look it up in the old account, then share this calendar yourself ' +
        'in the new account',
      'het is niet bekend wat deze toegang toestond. Zoek dat op in het oude account en deel deze agenda ' +
        'daarna zelf in het nieuwe account',
    );
  }
  const yourself =
    access === 'write'
      ? {
          en: 'share this calendar yourself in the new account, with write access',
          nl: 'deel deze agenda zelf in het nieuwe account, met schrijfrechten',
        }
      : {
          en: 'share this calendar yourself in the new account, read-only',
          nl: 'deel deze agenda zelf in het nieuwe account, alleen lezen',
        };
  if (calendars !== 'nextcloud') return byHand(yourself.en, yourself.nl);
  // A row stored before the readers said which calendar it is on.
  if (grant.itemKey === undefined) {
    return byHand(
      'refresh this list from the old account first: Ownpace does not know yet which calendar this is. ' +
        `Or ${yourself.en}`,
      'lees deze lijst eerst opnieuw in uit het oude account: Ownpace weet nog niet welke agenda dit is. ' +
        `Of ${yourself.nl}`,
    );
  }
  return {
    verdict: 'clean',
    target:
      access === 'write'
        ? say(
            'a Nextcloud share of this calendar, with write access',
            'een Nextcloud-deling van deze agenda, met schrijfrechten',
          )
        : say('a Nextcloud share of this calendar, read-only', 'een Nextcloud-deling van deze agenda, alleen lezen'),
  };
}
