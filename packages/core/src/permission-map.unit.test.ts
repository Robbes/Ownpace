// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The §14.2 mapping table (workplan 0029 T2).
 *
 * §14.2 says what NOT to build: a fragile full ACL translator. So the tests
 * that matter are the ones pinning the table's honesty — that an unknown
 * right becomes `manual` rather than a guess, that a sharing LINK is never
 * treated as a person's right, and that `clean` never means "we did it".
 */

import { describe, it, expect } from 'vitest';
import type { PermissionGrant } from '@openmig/shared';
import { mapGrant } from './permission-map.ts';

const grant = (overrides: Partial<PermissionGrant> = {}): PermissionGrant => ({
  subject: 'calendar',
  on: 'Pat — Calendar',
  grantee: 'anna@acme.nl',
  role: 'read',
  raw: '{}',
  ...overrides,
});

/**
 * A calendar's row (workplan 0171 T7). Two answers matter most here: nobody is
 * given more than they had, and nothing is promised for a destination whose
 * calendars Ownpace cannot share. Until 2026-12-24 every calendar was a
 * person's to share again.
 */
describe('calendar shares', () => {
  const FAMILY = '/remote.php/dav/calendars/bea/family/';
  const onNextcloud = (overrides: Partial<PermissionGrant> = {}, lang: 'en' | 'nl' = 'en') =>
    mapGrant(grant({ on: 'Family', itemKey: FAMILY, ...overrides }), lang, 'nextcloud');

  it('a person who could read or write is CLEAN at a Nextcloud, whichever source said it', () => {
    for (const role of ['read', 'reader']) {
      expect(onNextcloud({ role }), role).toEqual({ verdict: 'clean', target: 'a Nextcloud share of this calendar, read-only' });
      expect(onNextcloud({ role }, 'nl').target, role).toBe('een Nextcloud-deling van deze agenda, alleen lezen');
    }
    for (const role of [
      'write',
      'writer',
      'writerWithoutPrivateAccess',
      'owner',
      'read-write',
      'delegateWithPrivateEventAccess',
      'delegateWithoutPrivateEventAccess',
    ]) {
      expect(onNextcloud({ role }), role).toEqual({ verdict: 'clean', target: 'a Nextcloud share of this calendar, with write access' });
      expect(onNextcloud({ role }, 'nl').target, role).toBe('een Nextcloud-deling van deze agenda, met schrijfrechten');
    }
  });

  it('is MANUAL for every other destination, and for a caller that does not say which it is', () => {
    for (const to of [undefined, 'other'] as const) {
      const read = mapGrant(grant({ itemKey: FAMILY }), 'en', to);
      expect(read).toEqual({ verdict: 'manual', target: 'share this calendar yourself in the new account, read-only' });
      expect(mapGrant(grant({ itemKey: FAMILY }), 'nl', to).target).toBe('deel deze agenda zelf in het nieuwe account, alleen lezen');
      const write = grant({ itemKey: FAMILY, role: 'writer' });
      expect(mapGrant(write, 'en', to)).toEqual({
        verdict: 'manual',
        target: 'share this calendar yourself in the new account, with write access',
      });
      expect(mapGrant(write, 'nl', to).target).toBe('deel deze agenda zelf in het nieuwe account, met schrijfrechten');
    }
  });

  it('is MANUAL for somebody who saw less than the events: a Nextcloud share would show them all', () => {
    for (const role of ['freeBusyReader', 'freeBusyRead', 'limitedRead', 'read-free-busy', 'freeBusyReader (domain)']) {
      const m = onNextcloud({ role });
      expect(m.verdict, role).toBe('manual');
      expect(m.target, role).toContain('did not show everything in the calendar');
      expect(onNextcloud({ role }, 'nl').target, role).toContain('liet niet alles in de agenda zien');
    }
  });

  it('is MANUAL, each in words of its own, for a group, an organisation, everybody, an invitation and nobody we can name', () => {
    const said = {
      group: onNextcloud({ role: 'reader (group)' }),
      domain: onNextcloud({ role: 'writer (domain)' }),
      // The one entry Microsoft names without an address.
      microsoft: onNextcloud({ role: 'read', grantee: 'My Organization' }),
      everybody: onNextcloud({ role: 'reader', grantee: undefined, viaLink: true }),
      invited: onNextcloud({ role: 'read-write (not answered)' }),
      somebody: onNextcloud({ role: 'read (unknown)' }),
      nobody: onNextcloud({ role: 'read', grantee: undefined }),
      newWord: onNextcloud({ role: 'somethingFrom2027' }),
    };
    expect(Object.values(said).map((m) => m.verdict)).toEqual(Object.values(said).map(() => 'manual'));
    expect(said.group.target).toContain('a group had this access');
    expect(said.domain.target).toContain('everybody in an organisation had this access');
    expect(said.microsoft.target).toBe(said.domain.target);
    expect(said.everybody.target).toContain('public');
    expect(said.invited.target).toContain('had not answered');
    expect(said.somebody.target).toContain('does not say who this is');
    expect(said.nobody.target).toBe(said.somebody.target);
    expect(said.newWord.target).toContain('not known what this access allowed');
    expect(new Set(Object.values(said).map((m) => m.target)).size).toBe(6);
  });

  it('a row from before the calendar was known asks for the list to be read again first', () => {
    const m = onNextcloud({ itemKey: undefined });
    expect(m.verdict).toBe('manual');
    expect(m.target).toBe(
      'refresh this list from the old account first: Ownpace does not know yet which calendar this is. ' +
        'Or share this calendar yourself in the new account, read-only',
    );
    expect(onNextcloud({ itemKey: undefined }, 'nl').target).toContain('lees deze lijst eerst opnieuw in uit het oude account');
  });
});

describe('drive shares', () => {
  it('map cleanly when a person holds them', () => {
    const m = mapGrant(grant({ subject: 'drive_item', on: '/Budget.xlsx', role: 'write' }));
    expect(m.verdict).toBe('clean');
    expect(m.target).toContain('edit permission');
  });

  it('are MANUAL when they are a sharing link', () => {
    const m = mapGrant(
      grant({ subject: 'drive_item', on: '/Budget.xlsx', role: 'write', viaLink: true }),
    );

    // A link is a URL that works for whoever has it, not a right held by
    // anybody — migrating it silently would carry that access across without
    // anybody choosing to.
    expect(m.verdict).toBe('manual');
    expect(m.target).toContain('whether this link should exist at all');
  });
});

/**
 * A Dropbox says its roles in words of its own (workplan 0055 T6). Nobody may
 * get more than they had, and a group is not one person: it has a name there
 * and no address, and somebody at the new provider may be called the same.
 */
describe('the words of a Dropbox', () => {
  const file = (role: string, over: Partial<PermissionGrant> = {}) => grant({ subject: 'drive_item', on: 'Projects', role, ...over });

  it('who could edit gets a share that edits, and who could look gets one that only reads', () => {
    expect(mapGrant(file('editor'))).toMatchObject({ verdict: 'clean', target: 'a Nextcloud share with edit permission' });
    for (const role of ['viewer', 'viewer_no_comment']) {
      expect(mapGrant(file(role)), role).toMatchObject({ verdict: 'clean', target: 'a Nextcloud share, read-only' });
      expect(mapGrant(file(role), 'nl').target, role).toBe('een Nextcloud-deling, alleen lezen');
    }
  });

  it('a group, somebody who only passed through, and a word nobody knows are each a person’s to decide, and say why', () => {
    const said = ['editor (group)', 'viewer (group)', 'traverse', 'other'].map((role) => [mapGrant(file(role)), mapGrant(file(role), 'nl')] as const);
    for (const [en, nl] of said) expect([en.verdict, nl.verdict]).toEqual(['manual', 'manual']);
    const [editors, viewers, passing, unknown] = said.map(([en, nl]) => `${en.target} | ${nl.target}`);
    expect(editors).toContain('a group had this access, not one person');
    expect(editors).toContain('een groep had deze toegang, niet één persoon');
    expect(viewers).toBe(editors);
    expect(passing).toContain('not see all that is in it');
    expect(passing).toContain('niet alles zien wat erin staat');
    expect(unknown).toContain('it is not known what this access allowed');
    expect(unknown).toContain('het is niet bekend wat deze toegang toestond');
  });

  it('so are a whole organisation, a name without an address, and less than all of a folder, each in its own words', () => {
    for (const [role, en, nl] of [
      ['reader (domain)', 'a whole organisation had this access', 'een hele organisatie had deze toegang'],
      ['viewer (no address)', 'only a name here, and no address', 'alleen een naam, en geen adres'],
      ['editor (not all of it)', 'could not open or change everything in this folder', 'kon niet alles in deze map openen of wijzigen'],
      ['writer (another server)', 'somebody on another server', 'iemand op een andere server'],
      ['reader (two of this name)', 'the old account has two folders of this name here. In the new account they are one', 'in het oude account staan hier twee mappen met deze naam. In het nieuwe account is dat één map'],
      // Who it was is said first: with a group there is nobody to share the one folder with either.
      ['reader (group, two of this name)', 'a group had this access', 'een groep had deze toegang'],
    ] as const) {
      expect(mapGrant(file(role))).toMatchObject({ verdict: 'manual', target: expect.stringContaining(en) });
      expect(mapGrant(file(role), 'nl')).toMatchObject({ verdict: 'manual', target: expect.stringContaining(nl) });
    }
  });

  it('and a link stays a link, whatever it allowed', () => {
    for (const role of ['editor', 'viewer', 'unknown']) {
      const link = mapGrant(file(role, { viaLink: true, grantee: undefined }));
      expect(link.verdict, role).toBe('manual');
      expect(link.target, role).toContain('whether this link should exist at all');
    }
  });

  it('what Google and a Nextcloud say is judged as it was', () => {
    for (const role of ['reader', 'commenter']) expect(mapGrant(file(role)).target, role).toBe('a Nextcloud share, read-only');
    for (const role of ['writer', 'write', 'owner']) expect(mapGrant(file(role)).target, role).toBe('a Nextcloud share with edit permission');
  });
});

describe('mailbox rights', () => {
  it('send FullAccess to the app-password convention', () => {
    const m = mapGrant(grant({ subject: 'mailbox', on: 'info@acme.nl', role: 'FullAccess' }));
    expect(m.verdict).toBe('manual');
    expect(m.target).toContain('app password');
    expect(m.note).toContain('withdrawn individually');
  });

  // The line ended in *(SAD §14.1)*, in both languages: a section of the
  // design document, which a person reading their report has never seen and
  // cannot open (the UX sweep's follow-ups). Every line, every right, both
  // languages: a step for a person names no internal document.
  it('say each step without a reference to a design document, in English and in Dutch', () => {
    for (const lang of ['en', 'nl'] as const) {
      for (const g of [
        grant(),
        grant({ role: 'write' }),
        grant({ role: 'freeBusyReader' }),
        grant({ role: 'reader (group)' }),
        grant({ role: 'reader (domain)' }),
        grant({ role: 'read (not answered)' }),
        grant({ role: 'read (unknown)' }),
        grant({ viaLink: true }),
        grant({ subject: 'drive_item', on: '/Budget.xlsx', viaLink: true }),
        grant({ subject: 'drive_item', on: '/Budget.xlsx', role: 'write' }),
        grant({ subject: 'mailbox', on: 'info@acme.nl', role: 'FullAccess' }),
        grant({ subject: 'mailbox', on: 'info@acme.nl', role: 'SendAs' }),
        grant({ role: 'nonsense' }),
      ]) {
        const { target } = mapGrant(g, lang);
        expect(target, `${lang} ${g.subject} ${g.role}`).not.toMatch(/SAD|§|ADR-|workplan/i);
      }
    }
    expect(mapGrant(grant({ subject: 'mailbox', on: 'info@acme.nl', role: 'FullAccess' }), 'nl').target).toBe(
      'geef iedereen die het gedeelde postvak nodig heeft er een eigen app-wachtwoord voor',
    );
  });

  it('name Send-As as a target platform setting', () => {
    for (const role of ['SendAs', 'SendOnBehalf']) {
      const m = mapGrant(grant({ subject: 'mailbox', on: 'info@acme.nl', role }));
      expect(m.verdict, role).toBe('manual');
      expect(m.target, role).toContain('Send-As');
    }
  });
});

describe('the fallback', () => {
  it('is MANUAL for a right the table has never seen', () => {
    const m = mapGrant(grant({ subject: 'mailbox', on: 'x', role: 'SomeExchangeRoleFrom2027' }));

    // Total by construction: a right with no entry is exactly the one an
    // owner must be told about, so it is never dropped and never guessed.
    expect(m.verdict).toBe('manual');
    expect(m.target).toContain('no equivalent is known');
  });

  it('never invents a third verdict', () => {
    // Anything fuzzier than clean-or-manual invites the translator §14.2
    // says not to build.
    const verdicts = new Set(
      (['calendar', 'drive_item', 'mailbox'] as const).flatMap((subject) =>
        ['read', 'write', 'FullAccess', 'SendAs', 'nonsense'].map((role) => mapGrant(grant({ subject, role })).verdict),
      ),
    );
    expect([...verdicts].sort()).toEqual(['clean', 'manual']);
  });
});
