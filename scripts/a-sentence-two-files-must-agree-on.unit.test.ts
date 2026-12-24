// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A SENTENCE TWO FILES MUST AGREE ON, AND NOTHING MADE THEM.
 *
 * `apps/web/src/services/api.ts` logs somebody out when the API refuses them
 * for having no membership — and it recognised that refusal by comparing the
 * server's sentence, character for character:
 *
 *     error.response?.data?.message === 'No active membership for this tenant'
 *
 * That comparison is doing real work. Its own comment records why it exists: a
 * valid token whose subject has no active `tenant_member` row 403s on EVERY
 * route forever, and before this the UI stayed "logged in" rendering a wall of
 * red reads. It is deliberately narrow — a role refusal (a member opening
 * Billing) is also a 403 and must pass through to the screen that knows how to
 * say it — so it cannot be widened to "any 403".
 *
 * NOTHING TIED IT TO THE API. The string was written out five times: twice in
 * `middleware/auth.ts` where the refusal is built, twice more in that
 * middleware's own tests, and once in the browser.
 *
 * MEASURED, NOT ASSUMED (2026-08-25). Reword the API's message and update the
 * API-side tests — which is simply what making that change looks like — and
 * the whole suite went green with the browser still matching the old sentence.
 * The next dead-membership session then never logs out, which is the precise
 * bug the comparison was added to fix, restored by a rename that looked
 * complete.
 *
 * A CODE NOW, AND ONE CONSTANT FOR IT (workplan 0182 T3, its last group). The
 * refusal says `error: 'not_a_member'`, the code the people routes already
 * answer for the same fact (whoever asked is no member of this organisation),
 * and both sides name it by the one constant in `@openmig/shared`,
 * `NOT_A_MEMBER`, which the web imports as well as the API: a reworded
 * sentence no longer changes what the browser watches for, and a renamed code
 * changes both sides at once. What an import cannot hold, this does, by a rule
 * that reads the files, as `status-page.unit.test.ts` holds gatus's
 * `[BODY].signIn` against `ready.ts`:
 *
 *  - the browser compares the code of a 403, through the constant, and no
 *    longer the sentence;
 *  - the API writes the refusal once, under the constant, and answers it at
 *    both of its sites: `resolveTenant`'s, for somebody who belongs nowhere,
 *    and the gate's, for somebody who named an organisation they are not in;
 *  - the constant is the code the people routes answer.
 */

import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const webClient = readFileSync(join(ROOT, 'apps/web/src/services/api.ts'), 'utf8');
const apiAuth = readFileSync(join(ROOT, 'apps/api/src/middleware/auth.ts'), 'utf8');
const shared = readFileSync(join(ROOT, 'packages/shared/src/people.ts'), 'utf8');

/** Whether a source imports `name` from `@openmig/shared`. */
const importsFromShared = (text: string, name: string): boolean =>
  [...text.matchAll(/import\s*\{([^}]*)\}\s*from\s*'@openmig\/shared'/g)].some((m) =>
    m[1]!.split(',').some((part) => part.trim() === name),
  );

const SENTENCE = 'No active membership for this tenant';

describe('the refusal the browser signs a dead membership out by is one the API answers', () => {
  it('is matched by its code in the browser, through the shared constant, never by its sentence', () => {
    expect(
      importsFromShared(webClient, 'NOT_A_MEMBER'),
      'apps/web/src/services/api.ts no longer imports NOT_A_MEMBER from @openmig/shared.\n' +
        'If the dead-membership logout now works some better way, rewrite this rule for it.\n' +
        'If it was simply dropped, the bug it fixed is back: a subject with no active\n' +
        'membership 403s on every route and the UI stays "logged in" rendering a wall of red.',
    ).toBe(true);
    expect(webClient).toMatch(/status === 403 &&\s*error\.response\?\.data\?\.error === NOT_A_MEMBER/);
    expect(webClient, 'the browser compares a sentence again, which a reword on the API side breaks').not.toMatch(
      /data\?\.message\s*===/,
    );
  });

  it('is written once by the API, under that constant, and answered at both of its sites', () => {
    expect(importsFromShared(apiAuth, 'NOT_A_MEMBER')).toBe(true);
    expect(apiAuth).toContain(`const NO_MEMBERSHIP = { error: NOT_A_MEMBER, message: '${SENTENCE}' } as const;`);
    expect(apiAuth.split(`'${SENTENCE}'`).length - 1, `auth.ts writes "${SENTENCE}" more than once`).toBe(1);
    // Both sites, not just whichever one is found first: resolveTenant for
    // somebody who belongs nowhere, and the membership gate for somebody who
    // named an organisation they are not in. The browser's one comparison has
    // to cover both, or half of these sessions stay stuck.
    expect(apiAuth).toMatch(/refusal: \{ status: 403, said: NO_MEMBERSHIP \}/);
    expect(apiAuth).toMatch(/writeRefusal\(res, 403, NO_MEMBERSHIP\)/);
  });

  it('names by that constant the code the people routes answer for the same fact', () => {
    expect(shared).toContain("export const NOT_A_MEMBER = 'not_a_member';");
  });

  it('knows an invitation not answered yet by one constant as well, on both sides', () => {
    // The gate's other 403 (2026-12-23): no dead session, and the browser
    // opens the page that has the answer's buttons on it.
    expect(shared).toContain("export const INVITATION_UNANSWERED = 'invitation_unanswered';");
    expect(importsFromShared(webClient, 'INVITATION_UNANSWERED')).toBe(true);
    expect(webClient).toMatch(/status !== 403 \|\| response\.data\?\.error !== INVITATION_UNANSWERED\) return;/);
    expect(importsFromShared(apiAuth, 'INVITATION_UNANSWERED')).toBe(true);
    expect(apiAuth).toMatch(/writeRefusal\(res, 403, \{ error: INVITATION_UNANSWERED,/);
  });

  it('is asked of its refusals by every client that reads for somebody signed in', () => {
    // *Decisions* and a person's report read through clients of their own
    // (`operating-service.ts`, `address-change-service.ts`), and stayed on the
    // refusal (2026-12-24). A client that ends the sign-in on a 401 is one.
    const services = join(ROOT, 'apps/web/src/services');
    const clients = readdirSync(services)
      .filter((name) => name.endsWith('.ts') && !name.includes('.test.'))
      .map((name) => ({ name, text: readFileSync(join(services, name), 'utf8') }))
      .filter(({ text }) => /^\s+if \(.*401\) onUnauthorized\(\);|^\s+onUnauthorized\(\);/m.test(text));
    expect(clients.map(({ name }) => name)).toEqual(
      expect.arrayContaining(['address-change-service.ts', 'api.ts', 'operating-service.ts']),
    );
    for (const { name, text } of clients) {
      expect(text, `${name} does not open the invitation on that refusal`).toMatch(
        /^\s+onInvitationUnanswered\(error\);/m,
      );
    }
  });
});

/**
 * WHOSE PAGE ASKS, SAID ON ONE SIDE AND COMPARED ON THE OTHER (workplan 0099,
 * 2026-12-24). A page names the person it was opened by with every request, and
 * the API refuses one whose sign-in is somebody else's. A client that does not
 * say it is let through as before: whatever is pressed on a page one person left
 * open goes out as whoever signed in after them. So every client of the web app
 * says it, or is named here with why it does not.
 */
describe('a page of somebody who is not signed in any more is refused', () => {
  const SAYS_NOTHING: Readonly<Record<string, string>> = {
    'api.ts: signInClient': 'starts, reads and ends a sign-in, so it is about whoever signs in',
    'link-client.ts: linkClient': 'a link is the whole credential, and it carries no sign-in',
  };

  /** Each client made in the web app, as `file: name`, and whether it says whose page asks. */
  const clients = readdirSync(join(ROOT, 'apps/web/src'), { recursive: true, encoding: 'utf8' })
    .filter((path) => /\.tsx?$/.test(path) && !path.includes('.test.'))
    .flatMap((path) => {
      const text = readFileSync(join(ROOT, 'apps/web/src', path), 'utf8');
      return [...text.matchAll(/(?:const (\w+)[^=\n]*= )?axios\.create\(/g)].map((m) => ({
        client: `${path.split(/[/\\]/).pop()}: ${m[1] ?? '(no name)'}`,
        saysIt: m[1] !== undefined && new RegExp(`^saysWhosePage\\(${m[1]}\\);$`, 'm').test(text),
      }));
    });

  it('by a header and a code both sides name by one constant', () => {
    const whosePage = readFileSync(join(ROOT, 'apps/web/src/services/whose-page.ts'), 'utf8');
    for (const name of ['SIGNED_IN_AS_HEADER', 'SOMEBODY_ELSE_SIGNED_IN']) {
      expect(importsFromShared(whosePage, name), `whose-page.ts: ${name}`).toBe(true);
      expect(importsFromShared(apiAuth, name), `auth.ts: ${name}`).toBe(true);
    }
  });

  it('at both of the API’s doors, once the sign-in is verified', () => {
    const verified = apiAuth.split('const payload = await verifyToken(token);').slice(1);
    expect(verified).toHaveLength(2);
    for (const after of verified) {
      expect(after.trimStart().split('\n')[0]).toBe('if (refusedAsSomebodyElses(req, res, payload.sub)) return;');
    }
  });

  it('by every client of the web app, or by none that is not named here with why', () => {
    expect(clients.length).toBeGreaterThanOrEqual(5);
    expect(clients.filter(({ saysIt }) => !saysIt).map(({ client }) => client).sort()).toEqual(
      Object.keys(SAYS_NOTHING).sort(),
    );
  });
});
