// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Which tenant a request acts on, now that the token need not say (ADR-0042).
 *
 * The rule that matters most here is the REFUSAL. A subject in two
 * organisations, with no explicit choice, is the one case that cannot be
 * guessed — and the tempting answer, "take the first", would silently serve
 * somebody the wrong organisation's mail. There is no error message for that
 * afterwards: it just looks like their data.
 *
 * Everything below drives `resolveTenant` directly, and the file next door
 * (`auth.unit.test.ts`) covers the same behaviour through the middleware so
 * neither can drift into being right on its own.
 */

import { describe, it, expect, afterEach } from 'vitest';
import {
  resolveTenant,
  TENANT_HEADER,
  __setMembershipsLookupForTests,
} from './auth.ts';
import type { JwtPayload } from './auth.ts';
import { IN_MORE_THAN_ONE } from '../one-organisation.ts';

/** A refusal as `resolveTenant` hands it to the writer. */
interface Refused {
  readonly status: number;
  readonly said: { readonly error: string; readonly message: string };
  readonly fields?: Readonly<Record<string, unknown>>;
}

const SUBJECT: JwtPayload = { sub: 'sub-1', email: 'a@b.test' };
const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

const memberships = (...tenantIds: string[]) =>
  __setMembershipsLookupForTests(async () =>
    tenantIds.map((tenantId) => ({ tenantId, role: 'owner' })),
  );

afterEach(() => __setMembershipsLookupForTests(null));

describe('resolveTenant', () => {
  it('takes the one membership when there is only one', async () => {
    // The ordinary case. Invite-only means almost everybody belongs to exactly
    // one organisation, and asking them to name it would be asking a question
    // with one possible answer.
    memberships(A);
    expect(await resolveTenant(SUBJECT, undefined)).toEqual({ tenantId: A });
  });

  it('prefers an explicitly requested tenant over everything else', async () => {
    memberships(A, B);
    expect(await resolveTenant(SUBJECT, B)).toEqual({ tenantId: B });
  });

  it('does not GRANT the requested tenant — it only decides what gets checked', async () => {
    // A tenant the subject has nothing to do with resolves fine here, and then
    // fails the membership gate. That separation is deliberate: this function
    // answers "which", the gate answers "may they", and collapsing the two is
    // how a header becomes an authorisation.
    memberships(A);
    expect(await resolveTenant(SUBJECT, 'ffffffff-ffff-4fff-8fff-ffffffffffff')).toEqual({
      tenantId: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
    });
  });

  it('still honours a tenantId claim, so existing sessions keep working', async () => {
    // The self-host edition mints its own HS256 tokens with the claim, and a
    // managed deployment may not have moved yet. Dropping support on the day the
    // claim stopped being REQUIRED would have broken every live session.
    memberships(A, B);
    expect(await resolveTenant({ ...SUBJECT, tenantId: A }, undefined)).toEqual({ tenantId: A });
  });

  it('lets an explicit header override a stale claim', async () => {
    memberships(A, B);
    expect(await resolveTenant({ ...SUBJECT, tenantId: A }, B)).toEqual({ tenantId: B });
  });

  it('answers an id named in capitals, in the header or the claim, as the database spells it', async () => {
    // The database reads either case as one organisation, but the id is also
    // a lock's key (the organisation's migrations lock, 0162 T1's review): two
    // spellings must not take two locks.
    memberships(A, B);
    expect(await resolveTenant(SUBJECT, ` ${B.toUpperCase()} `)).toEqual({ tenantId: B });
    expect(await resolveTenant({ ...SUBJECT, tenantId: A.toUpperCase() }, undefined)).toEqual({ tenantId: A });
  });

  it('REFUSES to guess between several, and names the choices', async () => {
    memberships(A, B);
    const result = await resolveTenant(SUBJECT, undefined);

    expect('refusal' in result).toBe(true);
    const refusal = (result as { refusal: Refused }).refusal;
    // 400, not 403: they are allowed in, they just have not said where.
    expect(refusal.status).toBe(400);
    // What the writer answers (workplan 0182 T3): a code, and the sentence in
    // both languages. It is for the person, who cannot send a header, so it
    // names none (2026-12-23): it said *"Name one in the x-ownpace-tenant
    // header"* on every screen of somebody in two organisations.
    expect(refusal.said).toEqual({
      error: 'tenant_required',
      message: IN_MORE_THAN_ONE.en,
      messageNl: IN_MORE_THAN_ONE.nl,
    });
    expect(JSON.stringify(refusal.said)).not.toContain(TENANT_HEADER);
    // The client has to ask a person which organisation, so it needs the
    // list: the door's own field, beside them.
    expect(refusal.fields).toEqual({
      tenants: [
        { tenantId: A, role: 'owner' },
        { tenantId: B, role: 'owner' },
      ],
    });
  });

  it('answers a subject with no memberships as forbidden, not as ambiguous', async () => {
    // Somebody whose invitation was withdrawn, or who never had one. That is a
    // 403 and reads the same as the membership gate's, so a client sees one
    // sentence for one situation.
    memberships();
    const result = await resolveTenant(SUBJECT, undefined);
    const refusal = (result as { refusal: Refused }).refusal;
    expect(refusal.status).toBe(403);
    // The membership gate's code and sentence, so the web reads one code for
    // one situation (workplan 0182 T3).
    expect(refusal.said).toEqual({ error: 'not_a_member', message: 'No active membership for this tenant' });
    expect(refusal.fields).toBeUndefined();
  });

  it('ignores a blank header rather than treating it as a choice', async () => {
    // A client that always sends the header and sometimes has nothing to put in
    // it must not thereby ask for the tenant named "".
    memberships(A);
    expect(await resolveTenant(SUBJECT, '   ')).toEqual({ tenantId: A });
  });

  it('does not touch the database when it does not have to', async () => {
    // An explicit choice or a claim answers the question outright. A lookup per
    // request, for a question already answered, is a round trip on every call.
    let called = 0;
    __setMembershipsLookupForTests(async () => {
      called += 1;
      return [{ tenantId: A, role: 'owner' }];
    });

    await resolveTenant(SUBJECT, B);
    await resolveTenant({ ...SUBJECT, tenantId: A }, undefined);
    expect(called).toBe(0);

    await resolveTenant(SUBJECT, undefined);
    expect(called).toBe(1);
  });
});
