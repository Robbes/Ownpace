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

describe('calendar shares', () => {
  // `clean` until 2026-12-23, and the presses then sent a calendar's row to the
  // target's share API for files, with the calendar's name for a path.
  it('are MANUAL, read-only: nothing here can share a calendar', () => {
    const m = mapGrant(grant());
    expect(m.verdict).toBe('manual');
    expect(m.target).toBe('share this calendar yourself on the new system, read-only');
    expect(mapGrant(grant(), 'nl').target).toBe('deel deze agenda zelf op het nieuwe systeem, alleen lezen');
  });

  it('are MANUAL, writable, and say so', () => {
    for (const role of ['write', 'owner', 'editor']) {
      const m = mapGrant(grant({ role }));
      expect(m.verdict, role).toBe('manual');
      expect(m.target, role).toBe('share this calendar yourself on the new system, with write access');
      expect(mapGrant(grant({ role }), 'nl').target, role).toBe(
        'deel deze agenda zelf op het nieuwe systeem, met schrijfrechten',
      );
    }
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
