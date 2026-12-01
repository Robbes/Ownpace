// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * EVERY REFUSAL GOES THROUGH THE ONE WRITER (workplan 0182 T1).
 *
 * A refusal said why in `message` in 330 answers and in `reason` in 180, and
 * `error` held a code in some and a sentence or a status's name in others
 * (0182 §2). The owner decided one shape on 2026-12-01 (*"0182: all
 * advised"*), and one function writes it: `writeRefusal` (`write-refusal.ts`),
 * as `serverFault` writes every fault.
 *
 * This holds that no refusal is written anywhere else. TypeScript's own parser
 * reads every shipped source under `apps/api/src` (tests and their helpers
 * left out), so a comment that names an answer is not one, and one written
 * across lines is. An answer from 400 up, or with a status the code computes,
 * is counted in one of two forms:
 *
 * - **A refusal written in place:** `.status(N).json(…)` or `.status(N)
 *   .send(…)`, what 0182 §2 counted: 571 in 47 files on `main` at `723eca74`.
 *   Each moves to the writer with its route group (0182 T3).
 * - **Any other way to answer one:** `.status(N)` that reaches `.json`,
 *   `.send` or `.end` through other calls (`.set(…)`), `.status(N)` as a
 *   statement of its own, `.status(N).end()`, and `.sendStatus(N)`. On
 *   2026-12-01 these are four pages, not refusals: what the browser that
 *   followed a provider's consent is shown, in HTML, whatever it says.
 *
 * **The lists only shrink.** Both are written down by file and count, and
 * held, file by file, at or under where they started (`AT_THE_START`, never
 * edited). One more written in place raises its file's count and fails here;
 * a count that went down is lowered in the list, and a file with none leaves
 * it. The guard counts and does not name: a refusal moved to the writer and
 * another written in place in the same file at once keep the count, and are
 * the review's to see. A failure says which file and what to do.
 */

import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';

const SRC = import.meta.dirname;
/** The writer, relative to `apps/api/src`: the one file that writes a refusal. */
const THE_WRITER = 'write-refusal.ts';

/**
 * Today's refusals written in place, by file, relative to `apps/api/src`.
 * Lower a count as a route group moves to `writeRefusal` (0182 T3); never
 * raise one, and never add a file. `server-fault.ts`'s one is `serverFault`'s
 * own 500, which becomes the writer's 500 case when faults answer the one
 * shape too (0182 §3).
 */
const NOT_YET_THROUGH_THE_WRITER: Readonly<Record<string, number>> = {
  'an-id-that-is-no-uuid.ts': 1,
  'api-rate-limit.ts': 1,
  'closed-organisation.ts': 1,
  'conditions-not-accepted.ts': 1,
  'enqueue-unless-held.ts': 2,
  'middleware/auth.ts': 18,
  'probe-limit.ts': 1,
  'routes/access-requests.ts': 15,
  'routes/address-changes.ts': 4,
  'routes/attention.ts': 1,
  'routes/billing/index.ts': 66,
  'routes/billing/webhooks.ts': 4,
  'routes/connections.ts': 39,
  'routes/decisions.ts': 13,
  'routes/gifts.ts': 21,
  'routes/grant-password.ts': 12,
  'routes/grant.ts': 22,
  'routes/invitations.ts': 3,
  'routes/link-address-changes.ts': 1,
  'routes/link-reports.ts': 7,
  'routes/me.ts': 5,
  'routes/migrations/cirrux-oauth-routes.ts': 10,
  'routes/migrations/destination-space-route.ts': 3,
  'routes/migrations/dropbox-oauth-routes.ts': 4,
  'routes/migrations/finish-checks-routes.ts': 5,
  'routes/migrations/google-oauth-routes.ts': 5,
  'routes/migrations/index.ts': 98,
  'routes/migrations/link-routes.ts': 7,
  'routes/migrations/microsoft-oauth-routes.ts': 4,
  'routes/migrations/operating-routes.ts': 35,
  'routes/migrations/sync-now.ts': 4,
  'routes/people.ts': 8,
  'routes/permissions.ts': 7,
  'routes/person-link-routes.ts': 8,
  'routes/platform-pause.ts': 4,
  'routes/problem-reports.ts': 11,
  'routes/ready.ts': 1,
  'routes/setup.ts': 6,
  'routes/shared-addresses.ts': 2,
  'routes/support.ts': 54,
  'routes/tenants/index.ts': 22,
  'routes/tenants/members.ts': 23,
  'routes/unreadable-answers.ts': 2,
  'routes/view.ts': 6,
  'server-fault.ts': 1,
  'undecodable-path.ts': 1,
  'unreadable-body.ts': 2,
};

/**
 * Today's other answers from 400 up, by file: each a consent callback's page,
 * `page(status, html)`, which answers the browser that followed the
 * provider's consent with HTML, 200 or not (0175, 0080). They are pages, not
 * refusals, and the writer, which answers JSON, does not write them.
 */
const ANSWERED_ANOTHER_WAY: Readonly<Record<string, number>> = {
  'routes/migrations/cirrux-oauth-routes.ts': 1,
  'routes/migrations/dropbox-oauth-routes.ts': 1,
  'routes/migrations/google-oauth-routes.ts': 1,
  'routes/migrations/microsoft-oauth-routes.ts': 1,
};

/**
 * Where both lists started, on 2026-12-01: never edited. Each list above is
 * held at or under it, file by file, so a list can only shrink.
 */
const AT_THE_START: {
  readonly inPlace: Readonly<Record<string, number>>;
  readonly anotherWay: Readonly<Record<string, number>>;
} = {
  inPlace: {
    'an-id-that-is-no-uuid.ts': 1,
    'api-rate-limit.ts': 1,
    'closed-organisation.ts': 1,
    'conditions-not-accepted.ts': 1,
    'enqueue-unless-held.ts': 2,
    'middleware/auth.ts': 18,
    'probe-limit.ts': 1,
    'routes/access-requests.ts': 15,
    'routes/address-changes.ts': 4,
    'routes/attention.ts': 1,
    'routes/billing/index.ts': 66,
    'routes/billing/webhooks.ts': 4,
    'routes/connections.ts': 39,
    'routes/decisions.ts': 13,
    'routes/gifts.ts': 21,
    'routes/grant-password.ts': 12,
    'routes/grant.ts': 22,
    'routes/invitations.ts': 3,
    'routes/link-address-changes.ts': 1,
    'routes/link-reports.ts': 7,
    'routes/me.ts': 5,
    'routes/migrations/cirrux-oauth-routes.ts': 10,
    'routes/migrations/destination-space-route.ts': 3,
    'routes/migrations/dropbox-oauth-routes.ts': 4,
    'routes/migrations/finish-checks-routes.ts': 5,
    'routes/migrations/google-oauth-routes.ts': 5,
    'routes/migrations/index.ts': 98,
    'routes/migrations/link-routes.ts': 7,
    'routes/migrations/microsoft-oauth-routes.ts': 4,
    'routes/migrations/operating-routes.ts': 35,
    'routes/migrations/sync-now.ts': 4,
    'routes/people.ts': 8,
    'routes/permissions.ts': 7,
    'routes/person-link-routes.ts': 8,
    'routes/platform-pause.ts': 4,
    'routes/problem-reports.ts': 11,
    'routes/ready.ts': 1,
    'routes/setup.ts': 6,
    'routes/shared-addresses.ts': 2,
    'routes/support.ts': 54,
    'routes/tenants/index.ts': 22,
    'routes/tenants/members.ts': 23,
    'routes/unreadable-answers.ts': 2,
    'routes/view.ts': 6,
    'server-fault.ts': 1,
    'undecodable-path.ts': 1,
    'unreadable-body.ts': 2,
  },
  anotherWay: {
    'routes/migrations/cirrux-oauth-routes.ts': 1,
    'routes/migrations/dropbox-oauth-routes.ts': 1,
    'routes/migrations/google-oauth-routes.ts': 1,
    'routes/migrations/microsoft-oauth-routes.ts': 1,
  },
};

/** Every shipped source file under `apps/api/src`: no test, no test helper. */
function shippedFiles(dir: string = SRC): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return ['node_modules', '__tests__', '__testing__'].includes(entry.name) ? [] : shippedFiles(path);
    }
    return /\.ts$/.test(entry.name) && !/\.(test|spec)\.ts$/.test(entry.name) && !/\.d\.ts$/.test(entry.name)
      ? [path]
      : [];
  });
}

/** What a source answers from 400 up, by line, in the two forms above. */
interface Answered {
  readonly inPlace: number[];
  readonly anotherWay: number[];
}

/** The methods an Express answer ends with. */
const ENDS = new Set(['json', 'send', 'end']);

/** A status argument that is a number below 400: no refusal. */
function isBelow400(arg: ts.Expression | undefined): boolean {
  return arg !== undefined && ts.isNumericLiteral(arg) && Number(arg.text) < 400;
}

/** The answers from 400 up a source writes, in place or another way. */
function answeredIn(fileName: string, text: string): Answered {
  const source = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const inPlace: number[] = [];
  const anotherWay: number[] = [];
  const line = (node: ts.Node) => source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.arguments.length === 1 &&
      !isBelow400(node.arguments[0])
    ) {
      const method = node.expression.name.text;
      if (method === 'sendStatus') anotherWay.push(line(node));
      if (method === 'status') {
        // Up the chain: `.status(N).json(…)` is written in place; reaching
        // an end through other calls, or standing alone, is another way.
        let call: ts.Node = node;
        let first = true;
        let ended: string | undefined;
        while (
          ts.isPropertyAccessExpression(call.parent) &&
          ts.isCallExpression(call.parent.parent) &&
          call.parent.parent.expression === call.parent
        ) {
          const name = call.parent.name.text;
          if (ENDS.has(name)) {
            ended = first && name !== 'end' ? 'inPlace' : 'anotherWay';
            break;
          }
          first = false;
          call = call.parent.parent;
        }
        if (ended === 'inPlace') inPlace.push(line(node));
        else if (ended === 'anotherWay' || ts.isExpressionStatement(node.parent)) anotherWay.push(line(node));
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return { inPlace, anotherWay };
}

/** Every shipped file that answers from 400 up outside the writer, by form, and how many. */
function answeredByFile(): { inPlace: Map<string, number>; anotherWay: Map<string, number> } {
  const inPlace = new Map<string, number>();
  const anotherWay = new Map<string, number>();
  for (const file of shippedFiles()) {
    const rel = relative(SRC, file);
    if (rel === THE_WRITER) continue;
    const found = answeredIn(file, readFileSync(file, 'utf8'));
    if (found.inPlace.length > 0) inPlace.set(rel, found.inPlace.length);
    if (found.anotherWay.length > 0) anotherWay.set(rel, found.anotherWay.length);
  }
  return { inPlace, anotherWay };
}

/** What differs between a list and what the sources hold, said file by file. */
function differences(found: Map<string, number>, listed: Readonly<Record<string, number>>, what: string): string[] {
  const wrong: string[] = [];
  for (const [file, count] of found) {
    const n = listed[file];
    if (n === undefined) {
      wrong.push(`${file}: ${count} ${what}, none listed; say a refusal through writeRefusal (write-refusal.ts)`);
    } else if (count > n) {
      wrong.push(`${file}: ${count} ${what}, ${n} listed; say the new one through writeRefusal`);
    } else if (count < n) {
      wrong.push(`${file}: ${count} ${what}, ${n} listed; lower its count to ${count}, the list only shrinks`);
    }
  }
  for (const file of Object.keys(listed)) {
    if (!found.has(file)) wrong.push(`${file}: none ${what} any more; take its line off the list`);
  }
  return wrong;
}

/** A list against where it started: no file added, no count raised. */
function grown(listed: Readonly<Record<string, number>>, start: Readonly<Record<string, number>>): string[] {
  return Object.entries(listed).flatMap(([file, n]) => {
    const was = start[file];
    if (was === undefined) return [`${file}: on the list, but not where the list started; the list only shrinks`];
    if (!Number.isInteger(n) || n < 1) return [`${file}: listed as ${n}; a count is a whole number from 1`];
    return n > was ? [`${file}: listed as ${n}, more than the ${was} it started at; the list only shrinks`] : [];
  });
}

describe('every refusal goes through the one writer (0182 T1)', () => {
  it('writes no refusal in place, but the ones still listed, file by file', () => {
    expect(differences(answeredByFile().inPlace, NOT_YET_THROUGH_THE_WRITER, 'written in place')).toEqual([]);
  });

  it('answers from 400 up no other way, but the pages still listed', () => {
    expect(differences(answeredByFile().anotherWay, ANSWERED_ANOTHER_WAY, 'answered another way')).toEqual([]);
  });

  it('only ever shrinks the lists, file by file', () => {
    expect([
      ...grown(NOT_YET_THROUGH_THE_WRITER, AT_THE_START.inPlace),
      ...grown(ANSWERED_ANOTHER_WAY, AT_THE_START.anotherWay),
    ]).toEqual([]);
    const sum = (counts: Readonly<Record<string, number>>) => Object.values(counts).reduce((a, n) => a + n, 0);
    // Where they started, as 0182 §2.1 measured: 571 written in place, in 47 files.
    expect([sum(AT_THE_START.inPlace), Object.keys(AT_THE_START.inPlace).length]).toEqual([571, 47]);
    expect(sum(AT_THE_START.anotherWay)).toBe(4);
  });

  it('has the writer write the one refusal it is for', () => {
    const text = readFileSync(join(SRC, THE_WRITER), 'utf8');
    expect(answeredIn(THE_WRITER, text)).toEqual({ inPlace: [expect.any(Number)], anotherWay: [] });
    expect(text).toMatch(/export function writeRefusal\(/);
  });

  it('counts what it says it counts', () => {
    const found = answeredIn(
      'stand-in.ts',
      [
        "router.get('/a', async (req, res) => {",
        "  // res.status(400).json({ error: 'in a comment' })",
        "  if (!req.query.a) return void res.status(400).json({ error: 'bad', message: 'No a.' });",
        "  if (!req.query.b) return res.status(status).send('computed');",
        "  res.status(200).json({ ok: true });",
        "  res.status(201).send('made');",
        '  res.json({ ok: true });',
        "  res.status(503).json({",
        "    error: 'later',",
        '  });',
        "  res.status(409).set('Retry-After', '1').json({ error: 'busy' });",
        '  res.status(404).end();',
        '  res.sendStatus(403);',
        '  res.status(400);',
        '  res.sendStatus(204);',
        '  const state = await jobs.status(runId);',
        "  res.status(204).end();",
        '});',
      ].join('\n'),
    );
    expect(found).toEqual({ inPlace: [3, 4, 8], anotherWay: [11, 12, 13, 14] });
  });

  it('reaches the sources it claims to, and no test', () => {
    const files = shippedFiles().map((f) => relative(SRC, f));
    expect(files).toContain('routes/migrations/index.ts');
    expect(files).toContain(THE_WRITER);
    expect(files.length).toBeGreaterThan(100);
    expect(files.some((f) => /\.test\.ts$/.test(f) || f.startsWith('__tests__/') || f.startsWith('__testing__/'))).toBe(false);
  });
});
