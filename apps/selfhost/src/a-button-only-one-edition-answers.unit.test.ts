// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A BUTTON ONLY ONE EDITION ANSWERS (workplan 0117 T2; ADR-0026).
 *
 * The UI is one React app served by both editions, so an endpoint that exists
 * on one and not the other is a screen that works for managed customers and
 * silently does nothing on the appliance. That is the hazard
 * `operating-routes.unit.test.ts` exists to prevent, and it watches the MANAGED
 * side: it lists what `apps/api` answers and fails when that list changes.
 *
 * **Nothing watched this side**, and that is how the confirmation surface stayed
 * managed-only for a month behind a reason that turned out to be wrong. The
 * parity guard could only record the exception; it could not tell whether the
 * appliance had caught up, because it never read the appliance. So this is the
 * other half: the three URLs, asserted where they are actually served.
 *
 * Read as TEXT rather than started as a server, for the reason
 * `a-domain-the-fan-outs-forgot.unit.test.ts` gives about root-level guards:
 * booting the appliance needs a database, a config directory and a scheduler,
 * and the thing under test is whether the handler is THERE.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const SOURCE = readFileSync(join(import.meta.dirname, 'index.ts'), 'utf8');

/** The confirmation surface, in the appliance's flat spelling. */
const CONFIRMATION_ROUTES = [
  { method: 'POST', url: '/confirm' },
  { method: 'GET', url: '/confirmed-list' },
  { method: 'GET', url: '/confirmed-list/export' },
] as const;

/**
 * An answer a page could not read (workplan 0145, the owner's "Log it"). The
 * page tells the server answering it, on either edition, and a route missing
 * here would lose every report the appliance's pages send, silently: the page
 * sends and forgets, on purpose.
 */
describe('the appliance keeps an answer its pages could not read', () => {
  it('handles POST /unreadable-answers', () => {
    expect(
      SOURCE,
      'apps/selfhost does not handle POST /unreadable-answers. The managed API does ' +
        '(`/api/unreadable-answers`), and the UI is one React app: its reports would go nowhere here.',
    ).toContain("req.method === 'POST' && req.url === '/unreadable-answers'");
  });
});

describe('the appliance answers the confirmation surface too', () => {
  it.each(CONFIRMATION_ROUTES)('handles $method $url', ({ method, url }) => {
    expect(
      SOURCE,
      `apps/selfhost does not handle ${method} ${url}. The managed API does ` +
        "(operating-routes.unit.test.ts pins it), and the UI is one React app — so a " +
        'screen offering Confirm or the list would work for managed customers and do ' +
        'nothing here.',
    ).toContain(`req.method === '${method}' && req.url === '${url}'`);
  });

  it('is not passing vacuously — it reads a file with routes in it', () => {
    // Every assertion above is a substring check, and all of them would pass
    // over the wrong file only if it happened to contain these strings. This
    // asserts the file is the appliance's server.
    expect(SOURCE).toContain("req.url === '/verify/report'");
    expect(SOURCE.length).toBeGreaterThan(10_000);
  });
});

/**
 * The group press (2026-09-12). Its URL carries a mapping id, so it is matched
 * with a regex rather than an equality — which is exactly why it needs its own
 * assertion: the substring checks above would not see it, and "the appliance
 * answers the same paths" is only true of the paths somebody listed.
 */
describe('the appliance answers one press over a folder of shares', () => {
  /**
   * THE OUTWARD-FACING ONE. A folder press invites every person in that
   * folder at once, so an edition that had the fold on screen and no press
   * behind it would offer a button that silently did nothing — and this is
   * the button where "nothing happened" and "eleven people were emailed" are
   * the two possible readings of the same silence.
   */
  it('handles POST /mappings/:id/sharing/apply-folder', () => {
    expect(
      SOURCE,
      'apps/selfhost does not match POST /mappings/:id/sharing/apply-folder. The managed API ' +
        'does (operating-routes.unit.test.ts pins it), and the UI is one React app.',
    ).toContain(String.raw`/^\/mappings\/([^/]+)\/sharing\/apply-folder$/`);
  });

  it('gates it on confirmed addresses, in the shared rule and not here', () => {
    // The gate lives in `applyShareGrantsInFolder` so both editions carry the
    // same one (hard rule 5). What the appliance must do is HAND IT the
    // confirmations — a route that dropped the body would refuse every press
    // instead, which reads as a broken button rather than as a gate.
    expect(SOURCE).toContain('applyShareGrantsInFolder');
    expect(SOURCE).toContain('confirmed,');
  });
});

describe('the appliance answers one decision over a group of failures', () => {
  it('handles POST /mappings/:id/failures', () => {
    expect(
      SOURCE,
      'apps/selfhost does not match POST /mappings/:id/failures. The managed API does, and ' +
        'the appliance is the edition whose owner cannot ask somebody to run SQL against ' +
        'the ledger for them.',
    ).toContain(String.raw`/^\/mappings\/([^/]+)\/failures$/`);
  });

  it('keeps it distinguishable from the per-item press', () => {
    // Anchored `$` after `failures`, so a four-segment per-item URL cannot
    // match it — and the per-item pattern still carries its own two segments.
    expect(SOURCE).toContain(String.raw`/^\/mappings\/([^/]+)\/failures\/([^/]+)\/(retry|accept)$/`);
  });

  it('does the BOTH halves of a retry, not just the ledger half', () => {
    // The live bug this feature answers was half-fixed by hand: an UPDATE that
    // zeroed attempt counts and left the cursors, so the source no longer
    // listed the items as changed and the retry copied nothing. Sliced to the
    // group handler alone — the per-item handler below it starts over too,
    // and a region-wide substring would be satisfied by the wrong code.
    const groupHandler = SOURCE.slice(
      SOURCE.indexOf('const failureGroupMatch ='),
      SOURCE.indexOf('const failureMatch ='),
    );
    expect(groupHandler).toContain('resolveFailureGroup');
    expect(groupHandler).toContain('cursorStore.startOver');
    // That it must narrow, and that a press naming nothing is refused under
    // `match_required`, is the shared reader's (below).
  });
});

/**
 * *Keep all copies* and *Leave them all where they are* (workplan 0164 T6). One
 * bundle sends both presses to either edition, and only in this one shape: a
 * list of more than one row has no other way to be kept with one press.
 */
describe('the appliance answers one press that leaves many as they are', () => {
  it.each(['deletions', 'moves'])('handles POST /mappings/:id/%s, and reads the body the managed API reads', (queue) => {
    const at = SOURCE.indexOf(String.raw`/^\/mappings\/([^/]+)\/` + queue + '$/');
    expect(at, `apps/selfhost does not match POST /mappings/:id/${queue}; the managed API does`).toBeGreaterThan(-1);
    expect(SOURCE.slice(at, at + 400)).toContain('manyToKeep(');
  });
});

describe('both editions answer through the SAME read', () => {
  it('reads the list through the shared reader, not its own query', () => {
    // The appliance had its own copy of the five-domain fan-out until
    // 2026-09-11, and `build-reindexers.ts` records what that cost: a domain
    // added to one list and not the other, reported as an account with nothing
    // in it. The confirmed list is the same shape of risk on the document
    // somebody deletes their originals from, so both editions call one reader.
    expect(SOURCE).toContain('readConfirmedList');
    expect(SOURCE).toContain('streamConfirmedListCsv');
    // Its parts one after the other, each the shared `runConfirmationOver`.
    expect(SOURCE).toContain('readEverythingBack({');
  });

  it('never assembles the headline itself', () => {
    // `countsAsVerified` is the one predicate that decides what the headline
    // sentence means. An edition that counted its own would be a second
    // opinion about somebody's data, on the page they act on.
    expect(SOURCE).not.toContain('countsAsVerified');
    expect(SOURCE).not.toContain('confirmedListOf');
  });

  it('answers ByMapping, like every other operating queue', () => {
    // `/failures`, `/moves` and `/deletions` are all `Record<mappingId, …>`
    // here, because the appliance serves every mapping in its config directory
    // from one flat URL. A confirmation surface that answered a bare body
    // would force the screen to hold two code paths — the asymmetry ADR-0026
    // exists to close.
    // Sliced to the LIST handler alone, not to the whole confirmation block.
    // The first version of this assertion spanned from `/confirm` to the
    // export, and the POST handler in between has its own
    // `for (const m of mappings)` — so a mutation that made the LIST answer for
    // one mapping went unnoticed, because the substring was still there from a
    // different handler. A guard that matches anywhere in a region is a guard
    // that can be satisfied by the wrong code.
    const listHandler = SOURCE.slice(
      SOURCE.indexOf("req.url === '/confirmed-list'"),
      SOURCE.indexOf("req.url === '/confirmed-list/export'"),
    );
    expect(listHandler).toContain('for (const m of mappings)');
    expect(listHandler).toContain('out[m.config.mappingId]');

    // And the same for the button, in its own slice.
    const startHandler = SOURCE.slice(
      SOURCE.indexOf("req.url === '/confirm'"),
      SOURCE.indexOf("req.url === '/confirmed-list'"),
    );
    expect(startHandler).toContain('for (const m of mappings)');
    expect(startHandler).toContain('out[m.config.mappingId]');
  });
});

describe('both editions read a group press with the SAME reader', () => {
  /**
   * The narrowing fields, not just the URL.
   *
   * The URL parity above catches a button that does nothing here. This catches
   * the quieter version: a button that does something DIFFERENT. One web bundle
   * serves both editions, so a field only the managed route reads is dropped by
   * the appliance, its press widens to whatever is left of the match, and it
   * changes more rows than the count on screen promised. `category` was added
   * on 2026-09-17 and is exactly that shape of field.
   *
   * Each edition read the fields by itself, and this looked for each of them in
   * the appliance's source. They are read in one place now (`failureGroupAsked`,
   * workplan 0178 T7): what it reads, what it refuses and that it leaves nothing
   * out is held beside it, in `failure-group.unit.test.ts`. Held here: both
   * editions hand it the whole body, and hand on the whole match.
   */
  const MANAGED = readFileSync(join(import.meta.dirname, '../../api/src/routes/migrations/operating-routes.ts'), 'utf8');
  const press = (source: string, from: string, to: string) => {
    const at = source.indexOf(from);
    expect(at, `no handler at ${from}`).toBeGreaterThan(-1);
    return source.slice(at, source.indexOf(to, at));
  };
  const HANDLERS = [
    ['the appliance', press(SOURCE, 'const failureGroupMatch =', 'const failureMatch ='), 'failureGroupAsked(await readJson(req).catch(unlessRefused({})))'],
    ['the managed API', press(MANAGED, "router.post('/:mappingId/failures'", '\n});'), 'failureGroupAsked(req.body)'],
  ] as const;

  it.each(HANDLERS)('%s hands the whole body to it, and answers its refusal', (_edition, handler, read) => {
    expect(handler).toContain(read);
    expect(handler).toMatch(/if \(!asked\.ok\) return (void )?writeRefusal\(res, 400, asked\.refusal\);/);
    // And reads nothing of it a second time.
    expect(handler).not.toMatch(/body\.(domain|category|errorContains)/);
  });

  it.each(HANDLERS)('%s hands the whole match to the ledger', (_edition, handler) => {
    expect(handler).toMatch(/const \{ action, match \} = asked;/);
    expect(handler).toMatch(/resolveFailureGroup\([^)]*\baction,\s*match,?\s*\)/);
  });
});
