// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A LIST OF WHO WRITES THAT ONLY ITS OWN PERSON OPENS (workplan 0188 §4, D4;
 * ADR-0056).
 *
 * Who writes to somebody says what they read, buy and belong to. The rule of
 * who may see a list is code with a test of its own, as
 * `routes/migrations/whose-data.ts` is: only the person signed in, for their
 * own mailbox. Held here: the comparison itself, that no role is asked, that
 * a mailbox with nobody has no reader, and that every door of
 * `routes/correspondents.ts` asks this one function and signs its caller in.
 * The doors themselves, pressed, are `routes/correspondents.unit.test.ts`.
 */

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { listIsYours } from '@openmig/shared';
import { whoseMailbox } from './whose-mailbox.ts';

describe('whose mailbox a list is', () => {
  it('is the member’s whose person the migration is with, and nobody else’s', () => {
    expect(whoseMailbox({ viewer: 'sub-jan', personIsMember: 'sub-jan' })).toBe(true);
    expect(whoseMailbox({ viewer: 'sub-jan', personIsMember: 'sub-els' })).toBe(false);
  });

  it('has no reader when the migration is with nobody, or with a person who is no member', () => {
    expect(whoseMailbox({ viewer: 'sub-jan', personIsMember: null })).toBe(false);
  });

  it('is nobody’s for a caller with no sign-in, whatever the migration says', () => {
    expect(whoseMailbox({ viewer: undefined, personIsMember: null })).toBe(false);
    expect(whoseMailbox({ viewer: undefined, personIsMember: 'sub-jan' })).toBe(false);
    expect(listIsYours({ signedIn: true, viewer: '', personIsMember: '' })).toBe(false);
  });

  it('is not given a role, so being an owner or an admin opens nothing', () => {
    // The function's whole input: a role is not in it, and so cannot decide.
    const text = readFileSync(join(import.meta.dirname, 'whose-mailbox.ts'), 'utf8');
    const signature = text.slice(text.indexOf('export function whoseMailbox'));
    expect(signature).not.toMatch(/role/i);
    expect(readFileSync(join(import.meta.dirname, '..', 'correspondents.ts'), 'utf8')).not.toMatch(/userRole|requireRole/);
  });

  it('where nobody signs in, as on the appliance, the one implicit person is whoever types on its page', () => {
    expect(listIsYours({ signedIn: false })).toBe(true);
  });
});

describe('every door of the list', () => {
  const routes = readFileSync(join(import.meta.dirname, '..', 'correspondents.ts'), 'utf8');
  const doors = [...routes.matchAll(/router\.(get|put|post|delete)\('([^']+)', ([^,]+),/g)].map((m) => ({
    verb: m[1]!,
    path: m[2]!,
    first: m[3]!.trim(),
  }));

  it('signs its caller in before anything else', () => {
    expect(doors.map((d) => `${d.verb} ${d.path}`)).toEqual([
      'get /',
      'get /:mappingId',
      'put /:mappingId/consent',
      'post /:mappingId/scan',
      'get /:mappingId/senders/:correspondentId',
      'post /:mappingId/senders/:correspondentId/actions',
      'delete /:mappingId',
    ]);
    for (const door of doors) expect(door.first, `${door.verb} ${door.path}`).toBe('authenticate');
  });

  it('asks whose mailbox it is through the one function, wherever it names a mailbox', () => {
    // Each door's own text, from its route to the next.
    const starts = [...routes.matchAll(/\nrouter\.(?:get|put|post|delete)\('/g)].map((m) => m.index!);
    const bodies = starts.map((from, n) => routes.slice(from, starts[n + 1] ?? routes.length));
    const named = bodies.filter((body) => /^\nrouter\.\w+\('\/:mappingId/.test(body));
    expect(named).toHaveLength(6);
    for (const body of named) expect(body, body.slice(0, 60)).toContain('yourMailbox(db, req, tenantId, mappingId)');
    // And that function asks the rule, and nothing beside it decides.
    const gate = routes.slice(routes.indexOf('async function yourMailbox'), routes.indexOf('/** The list as its page shows it. */'));
    expect(gate).toContain('whoseMailbox({');
    expect(gate).toContain('memberOfMigrationsPerson(db, tenantId, mappingId)');
    expect(gate).toContain('if (!yours) return { refusal: notYourMailbox() };');
  });

  it('the first door lists only the member’s own migrations', () => {
    const first = routes.slice(routes.indexOf("router.get('/', authenticate"), routes.indexOf("router.get('/:mappingId', authenticate"));
    expect(first).toContain('migrationsOfMember(db, tenantId, req.userId)');
  });
});
