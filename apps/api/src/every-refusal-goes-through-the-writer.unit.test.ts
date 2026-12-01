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
 * This holds that no refusal is written anywhere else. A refusal here is what
 * 0182 §2 counted: a `.status(N).json(…)` or `.status(N).send(…)` with N from
 * 400 up, or an N the code computes, in a shipped source file under
 * `apps/api/src` (tests and their helpers left out). TypeScript's own parser
 * reads them, so a comment that names one is not one, and one written across
 * lines is.
 *
 * **The list only shrinks.** Today's refusals are listed by file, with how
 * many each writes in place: 571 in 47 files on `main` at `723eca74`, the
 * count 0182 §2.1 measured. A route group moved to the writer (0182 T3)
 * lowers its files' counts and takes a file off when it reaches none; a
 * refusal written in place anywhere fails here, in a listed file or not,
 * however the counts around it move. Named, not counted: a failure says which
 * file and what to do.
 */

import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';

const SRC = import.meta.dirname;
/** The writer, relative to `apps/api/src`: the one file that writes a refusal. */
const THE_WRITER = 'write-refusal.ts';

/** The refusals written in place on 2026-12-01, by file: 571 in 47 (0182 §2.1). */
const AT_THE_START = 571;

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

/**
 * The refusals a source writes in place: every `.status(N).json(…)` and
 * `.status(N).send(…)` whose N is no number below 400, by line.
 */
function refusalsWrittenIn(fileName: string, text: string): number[] {
  const source = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const lines: number[] = [];
  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      (node.expression.name.text === 'json' || node.expression.name.text === 'send')
    ) {
      const answered = node.expression.expression;
      if (
        ts.isCallExpression(answered) &&
        ts.isPropertyAccessExpression(answered.expression) &&
        answered.expression.name.text === 'status'
      ) {
        const status = answered.arguments[0];
        const isBelow400 = status !== undefined && ts.isNumericLiteral(status) && Number(status.text) < 400;
        if (!isBelow400) lines.push(source.getLineAndCharacterOfPosition(node.getStart()).line + 1);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return lines;
}

/** Every shipped file that writes a refusal in place, and how many. */
function refusalsByFile(): Map<string, number> {
  const found = new Map<string, number>();
  for (const file of shippedFiles()) {
    const count = refusalsWrittenIn(file, readFileSync(file, 'utf8')).length;
    if (count > 0) found.set(relative(SRC, file), count);
  }
  return found;
}

describe('every refusal goes through the one writer (0182 T1)', () => {
  it('writes no refusal in place, but the ones still listed, file by file', () => {
    const found = refusalsByFile();
    found.delete(THE_WRITER);
    const wrong: string[] = [];
    for (const [file, count] of found) {
      const listed = NOT_YET_THROUGH_THE_WRITER[file];
      if (listed === undefined) {
        wrong.push(`${file}: ${count} written in place; say a refusal through writeRefusal (write-refusal.ts)`);
      } else if (count > listed) {
        wrong.push(`${file}: ${count} written in place, ${listed} listed; say the new one through writeRefusal`);
      } else if (count < listed) {
        wrong.push(`${file}: ${count} written in place, ${listed} listed; lower its count to ${count}, the list only shrinks`);
      }
    }
    for (const file of Object.keys(NOT_YET_THROUGH_THE_WRITER)) {
      if (!found.has(file)) wrong.push(`${file}: none written in place any more; take its line off the list`);
    }
    expect(wrong).toEqual([]);
  });

  it('only ever shrinks the list', () => {
    const counts = Object.values(NOT_YET_THROUGH_THE_WRITER);
    expect(counts.every((n) => Number.isInteger(n) && n > 0)).toBe(true);
    expect(counts.reduce((sum, n) => sum + n, 0)).toBeLessThanOrEqual(AT_THE_START);
  });

  it('has the writer write the one refusal it is for', () => {
    const text = readFileSync(join(SRC, THE_WRITER), 'utf8');
    expect(refusalsWrittenIn(THE_WRITER, text)).toHaveLength(1);
    expect(text).toMatch(/export function writeRefusal\(/);
  });

  it('counts what it says it counts', () => {
    const lines = refusalsWrittenIn(
      'stand-in.ts',
      [
        "router.get('/a', (req, res) => {",
        "  // res.status(400).json({ error: 'in a comment' })",
        "  if (!req.query.a) return void res.status(400).json({ error: 'bad', message: 'No a.' });",
        "  if (!req.query.b) return res.status(status).send('computed');",
        "  res.status(200).json({ ok: true });",
        "  res.status(201).send('made');",
        '  res.json({ ok: true });',
        "  res.status(503).json({",
        "    error: 'later',",
        '  });',
        '});',
      ].join('\n'),
    );
    expect(lines).toEqual([3, 4, 8]);
  });

  it('reaches the sources it claims to, and no test', () => {
    const files = shippedFiles().map((f) => relative(SRC, f));
    expect(files).toContain('routes/migrations/index.ts');
    expect(files).toContain(THE_WRITER);
    expect(files.length).toBeGreaterThan(100);
    expect(files.some((f) => /\.test\.ts$/.test(f) || f.startsWith('__tests__/') || f.startsWith('__testing__/'))).toBe(false);
    expect([...refusalsByFile().values()].reduce((sum, n) => sum + n, 0)).toBeGreaterThan(0);
  });
});
