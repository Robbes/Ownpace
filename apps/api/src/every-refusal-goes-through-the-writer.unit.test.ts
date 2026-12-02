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
 * This counts what is still written some other way. TypeScript's own parser
 * reads every shipped source under `apps/api/src` (tests and their helpers
 * left out), so a comment that names an answer is not one, and one written
 * across lines is. An answer from 400 up, or with a status the code computes,
 * is counted in one of two forms:
 *
 * - **Written in place:** `.status(N).json(…)` or `.status(N).send(…)`, what
 *   0182 §2 counted (571 in 47 files on `main` at `723eca74`), less the six
 *   answers below that are no refusals. Each moves to the writer with its
 *   route group (0182 T3).
 * - **Answered another way:** a `res.status(N)` not followed at once by
 *   `.json` or `.send` (through `.set(…)` or `.end()`, returned, or a
 *   statement of its own), `.sendStatus(N)`, `res.writeHead(N, …)`,
 *   `res.statusCode = N`, and each call of a helper in the same file that
 *   answers with the status or the refusal its caller hands it (a caller that
 *   hands it a number below 400 is no refusal). On 2026-12-01 most of these
 *   are the four consent callbacks' pages, which answer the browser that
 *   followed a provider's consent with HTML.
 *
 * **What it does not see:** a helper of a helper (a function that hands a
 * status on to a local helper is counted where it hands it, not where it is
 * called); a helper in another file; `next(err)`, which the last error handler
 * answers through `serverFault`; and an answer through a response not named
 * `res`, other than by `.status(N).json/.send`, which is counted whatever the
 * response is named.
 *
 * **Answers that are no refusals** are named below (`NOT_REFUSALS`), each
 * with a marker its source holds verbatim and the reason, as
 * `every-500-carries-a-reference.unit.test.ts` names its two 500s. Each must
 * still match exactly one answer.
 *
 * **The lists and their ceilings.** Both lists are held, file by file, to
 * what the sources write, and their totals to a ceiling (`CEILING`). A pull
 * request that moves refusals to the writer lowers a file's count and the
 * ceiling with it. One that writes a refusal some other way fails here
 * unless it also raises a count and the ceiling: an edit in this file the
 * review sees and refuses. The guard cannot tell a ceiling raised back from
 * one never lowered; it holds each ceiling under where it started, and the
 * review holds the rest. It counts and does not name: one refusal moved to
 * the writer and another written in place in the same file at once keep the
 * count.
 */

import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';

const SRC = import.meta.dirname;
/** The writer, relative to `apps/api/src`: the one file that writes a refusal. */
const THE_WRITER = 'write-refusal.ts';

/**
 * Answers from 400 up that are no refusals: each by its file, a marker its
 * source holds verbatim, and why. A marker that is reworded, or that matches
 * another answer too, fails here, and the exemption is decided again.
 */
const NOT_REFUSALS: ReadonlyArray<{ file: string; marker: string; why: string }> = [
  {
    file: 'server-fault.ts',
    marker: 'res.status(500).json({ error: code, reason: faultSentence(res, code, doing, error) })',
    why:
      "serverFault's own 500: the one writer of a fault, with a reference (0079). It becomes the " +
      "writer's 500 case when faults answer the one shape too (0182 §3).",
  },
  {
    file: 'middleware/auth.ts',
    marker: "error: 'Server Configuration Error',",
    why:
      'A configuration 500 whose sentence is the fix, the variable the operator has to set ' +
      '(every-500-carries-a-reference.unit.test.ts).',
  },
  {
    file: 'routes/billing/index.ts',
    marker: "error: 'Configuration error',",
    why: "The same: the payment provider's key is not configured (every-500-carries-a-reference.unit.test.ts).",
  },
  {
    file: 'routes/billing/index.ts',
    marker: "error: 'vies_requester_misconfigured'",
    why:
      'The same: half a VIES requester pair, and the sentence names the two variables to set together ' +
      '(every-500-carries-a-reference.unit.test.ts). Named by 0182 T3, group 2: a reclassification of an ' +
      'answer counted from the start, not a refusal moved.',
  },
  {
    file: 'routes/address-changes.ts',
    marker: 'res.status(outcome.status).json(outcome.row)',
    why: 'A row written: a 200 or a 201, the status the transaction computed.',
  },
  {
    file: 'routes/ready.ts',
    marker: "res.status(body.status === 'down' ? 503 : 200).json(body)",
    why: 'Readiness for a load balancer, 200 or 503 when nothing can be served: read by a machine, not a person.',
  },
];

/**
 * Today's refusals written in place, by file, relative to `apps/api/src`.
 * Lower a count as a route group moves to `writeRefusal` (0182 T3), and
 * `CEILING.inPlace` with it.
 */
const WRITTEN_IN_PLACE: Readonly<Record<string, number>> = {
  'an-id-that-is-no-uuid.ts': 1,
  'api-rate-limit.ts': 1,
  'closed-organisation.ts': 1,
  'conditions-not-accepted.ts': 1,
  'enqueue-unless-held.ts': 2,
  'middleware/auth.ts': 17,
  'probe-limit.ts': 1,
  'routes/access-requests.ts': 15,
  'routes/address-changes.ts': 3,
  'routes/attention.ts': 1,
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
  'routes/setup.ts': 6,
  'routes/shared-addresses.ts': 2,
  'routes/support.ts': 54,
  'routes/tenants/index.ts': 22,
  'routes/tenants/members.ts': 23,
  'routes/unreadable-answers.ts': 2,
  'routes/view.ts': 6,
  'undecodable-path.ts': 1,
  'unreadable-body.ts': 2,
};

/**
 * Today's answers from 400 up written another way, by file: the four consent
 * callbacks' pages and their calls, which answer the browser that followed a
 * provider's consent with HTML (0175, 0080), and the calls of the helpers
 * that refuse with what their caller hands them. Lower a count as they move,
 * and `CEILING.anotherWay` with it.
 */
const ANSWERED_ANOTHER_WAY: Readonly<Record<string, number>> = {
  'routes/address-changes.ts': 6,
  'routes/link-address-changes.ts': 4,
  'routes/migrations/cirrux-oauth-routes.ts': 4,
  'routes/migrations/dropbox-oauth-routes.ts': 3,
  'routes/migrations/google-oauth-routes.ts': 3,
  'routes/migrations/microsoft-oauth-routes.ts': 3,
};

/**
 * Each list's total, lowered with it by every pull request that moves
 * refusals to the writer, and never raised: raising one is the edit the
 * review refuses.
 */
const CEILING = { inPlace: 497, anotherWay: 23 } as const;

/**
 * Where the ceilings started, on 2026-12-01: a ceiling may never pass these.
 * `inPlace` was 566 until 0182 T3's billing group named a sixth answer that is
 * no refusal above (`vies_requester_misconfigured`): the same 571 answers,
 * one of them classified again.
 */
const AT_THE_START = { inPlace: 565, anotherWay: 23 } as const;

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

type Form = 'inPlace' | 'anotherWay';

/** One answer from 400 up: where, in which form, and its source. */
interface Answer {
  readonly line: number;
  readonly form: Form;
  readonly text: string;
}

/** A named function of the file, as a helper is called by its name. */
interface Named {
  readonly name: string;
  readonly params: readonly string[];
  readonly node: ts.Node;
  /** What its own answers say of their status and body. */
  readonly answered: Array<{ readonly status: ts.Expression | undefined; readonly body: ts.Expression | undefined }>;
}

/** A status argument that is a number below 400: no refusal. */
function isBelow400(arg: ts.Expression | undefined): boolean {
  return arg !== undefined && ts.isNumericLiteral(arg) && Number(arg.text) < 400;
}

/** The response, as every route here names it. */
function isRes(expr: ts.Expression): boolean {
  return ts.isIdentifier(expr) && expr.text === 'res';
}

/** The names a parameter binds, a destructured one's included. */
function boundNames(name: ts.BindingName): string[] {
  if (ts.isIdentifier(name)) return [name.text];
  return name.elements.flatMap((el) => (ts.isOmittedExpression(el) ? [] : boundNames(el.name)));
}

/** Every identifier an expression reads. */
function identifiersIn(node: ts.Node): Set<string> {
  const names = new Set<string>();
  const visit = (n: ts.Node): void => {
    if (ts.isIdentifier(n)) names.add(n.text);
    ts.forEachChild(n, visit);
  };
  visit(node);
  return names;
}

/** The call a chain ends in: `res.status(N).set(…).send(…)` from its `.status(N)`. */
function chainEnd(call: ts.CallExpression): ts.CallExpression {
  let end = call;
  while (
    ts.isPropertyAccessExpression(end.parent) &&
    ts.isCallExpression(end.parent.parent) &&
    end.parent.parent.expression === end.parent
  ) {
    end = end.parent.parent;
  }
  return end;
}

/**
 * The answers from 400 up a source writes, in place or another way, its
 * helpers' calls among them, leaving out those `exempt` names.
 */
function answersIn(fileName: string, text: string, exempt: (answer: string) => boolean = () => false): Answer[] {
  const source = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const found: Answer[] = [];
  const named: Named[] = [];
  const stack: Named[] = [];
  const lineOf = (node: ts.Node) => source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
  const answer = (node: ts.Node, form: Form, status: ts.Expression | undefined, body: ts.Expression | undefined) => {
    const said = node.getText(source);
    if (exempt(said)) return;
    found.push({ line: lineOf(node), form, text: said });
    stack.at(-1)?.answered.push({ status, body });
  };
  const visit = (node: ts.Node): void => {
    let entered: Named | undefined;
    if (ts.isFunctionDeclaration(node) && node.name) {
      entered = { name: node.name.text, params: node.parameters.flatMap((p) => boundNames(p.name)), node, answered: [] };
    } else if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.initializer &&
      (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer))
    ) {
      const fn = node.initializer;
      entered = { name: node.name.text, params: fn.parameters.flatMap((p) => boundNames(p.name)), node: fn, answered: [] };
    }
    if (entered) {
      named.push(entered);
      stack.push(entered);
    }
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const method = node.expression.name.text;
      const receiver = node.expression.expression;
      const status = node.arguments[0];
      if (method === 'status' && node.arguments.length === 1 && !isBelow400(status)) {
        const next = node.parent;
        if (
          ts.isPropertyAccessExpression(next) &&
          (next.name.text === 'json' || next.name.text === 'send') &&
          ts.isCallExpression(next.parent) &&
          next.parent.expression === next
        ) {
          answer(next.parent, 'inPlace', status, next.parent.arguments[0]);
        } else if (isRes(receiver)) {
          const end = chainEnd(node);
          answer(end, 'anotherWay', status, end === node ? undefined : end.arguments[0]);
        }
      } else if (method === 'sendStatus' && node.arguments.length === 1 && !isBelow400(status)) {
        answer(node, 'anotherWay', status, undefined);
      } else if (method === 'writeHead' && isRes(receiver) && node.arguments.length >= 1 && !isBelow400(status)) {
        answer(node, 'anotherWay', status, undefined);
      }
    }
    if (
      ts.isBinaryExpression(node) &&
      node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
      ts.isPropertyAccessExpression(node.left) &&
      node.left.name.text === 'statusCode' &&
      isRes(node.left.expression) &&
      !isBelow400(node.right)
    ) {
      answer(node, 'anotherWay', node.right, undefined);
    }
    ts.forEachChild(node, visit);
    if (entered) stack.pop();
  };
  visit(source);

  // A helper refuses with what its caller hands it: a status that reads one
  // of its parameters, or a parameter answered as the body. Each call of it
  // in this file is a refusal, unless it hands the status as a number below 400.
  for (const fn of named) {
    const params = new Set(fn.params.filter((p) => p !== 'res'));
    const handed = fn.answered.filter(
      ({ status, body }) =>
        (status !== undefined && [...identifiersIn(status)].some((n) => params.has(n))) ||
        (body !== undefined && ts.isIdentifier(body) && params.has(body.text)),
    );
    if (handed.length === 0) continue;
    const statusAt = handed.every(({ status }) => status !== undefined && ts.isIdentifier(status) && params.has(status.text))
      ? fn.params.indexOf((handed[0]!.status as ts.Identifier).text)
      : -1;
    const calls = (node: ts.Node): void => {
      if (
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        node.expression.text === fn.name &&
        !(node.pos >= fn.node.pos && node.end <= fn.node.end) &&
        !(statusAt >= 0 && isBelow400(node.arguments[statusAt]))
      ) {
        found.push({ line: lineOf(node), form: 'anotherWay', text: node.getText(source) });
      }
      ts.forEachChild(node, calls);
    };
    calls(source);
  }
  return found.sort((a, b) => a.line - b.line);
}

/** Lines, by form: what the stand-in cases compare. */
function answeredIn(fileName: string, text: string): { inPlace: number[]; anotherWay: number[] } {
  const found = answersIn(fileName, text);
  return {
    inPlace: found.filter((a) => a.form === 'inPlace').map((a) => a.line),
    anotherWay: found.filter((a) => a.form === 'anotherWay').map((a) => a.line),
  };
}

/** Whether an answer of this file is one `NOT_REFUSALS` names. */
function exemptIn(file: string): (answer: string) => boolean {
  const markers = NOT_REFUSALS.filter((n) => n.file === file).map((n) => n.marker);
  return (answer) => markers.some((marker) => answer.includes(marker));
}

/** Every shipped file that answers from 400 up outside the writer, by form, and how many. */
function answeredByFile(): Record<Form, Map<string, number>> {
  const byForm: Record<Form, Map<string, number>> = { inPlace: new Map(), anotherWay: new Map() };
  for (const file of shippedFiles()) {
    const rel = relative(SRC, file);
    if (rel === THE_WRITER) continue;
    for (const { form } of answersIn(file, readFileSync(file, 'utf8'), exemptIn(rel))) {
      byForm[form].set(rel, (byForm[form].get(rel) ?? 0) + 1);
    }
  }
  return byForm;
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
      wrong.push(`${file}: ${count} ${what}, ${n} listed; lower its count to ${count}, and the ceiling with it`);
    }
  }
  for (const file of Object.keys(listed)) {
    if (!found.has(file)) wrong.push(`${file}: none ${what} any more; take its line off the list`);
  }
  return wrong;
}

const sum = (counts: Readonly<Record<string, number>>) => Object.values(counts).reduce((a, n) => a + n, 0);

describe('every refusal goes through the one writer (0182 T1)', () => {
  it('writes no refusal in place, but the ones still listed, file by file', () => {
    expect(differences(answeredByFile().inPlace, WRITTEN_IN_PLACE, 'written in place')).toEqual([]);
  });

  it('answers from 400 up no other way, but the ones still listed', () => {
    expect(differences(answeredByFile().anotherWay, ANSWERED_ANOTHER_WAY, 'answered another way')).toEqual([]);
  });

  it('holds each list to its ceiling, and each ceiling under where it started', () => {
    expect([sum(WRITTEN_IN_PLACE), sum(ANSWERED_ANOTHER_WAY)]).toEqual([CEILING.inPlace, CEILING.anotherWay]);
    expect(CEILING.inPlace).toBeLessThanOrEqual(AT_THE_START.inPlace);
    expect(CEILING.anotherWay).toBeLessThanOrEqual(AT_THE_START.anotherWay);
    expect([...Object.values(WRITTEN_IN_PLACE), ...Object.values(ANSWERED_ANOTHER_WAY)].every((n) => n > 0)).toBe(true);
    // Where they started, against 0182 §2.1: 571 written in place, less the
    // six answers that are no refusals.
    expect(AT_THE_START.inPlace + NOT_REFUSALS.length).toBe(571);
  });

  it('names each answer that is no refusal by a marker that still matches exactly one', () => {
    const wrong = NOT_REFUSALS.flatMap(({ file, marker }) => {
      const matched = answersIn(file, readFileSync(join(SRC, file), 'utf8')).filter((a) => a.text.includes(marker));
      return matched.length === 1 ? [] : [`${file}: "${marker}" matches ${matched.length} answers, not one`];
    });
    expect(wrong).toEqual([]);
  });

  it('has the writer write the one refusal it is for', () => {
    const text = readFileSync(join(SRC, THE_WRITER), 'utf8');
    expect(answeredIn(THE_WRITER, text)).toEqual({ inPlace: [expect.any(Number)], anotherWay: [] });
    expect(text).toMatch(/export function writeRefusal</);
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

  it('counts the other ways too: a status with no answer after it, writeHead, statusCode, and a local helper', () => {
    const found = answeredIn(
      'stand-in.ts',
      [
        "function refuse(res, status, said) {",
        "  res.status(status).json(said);",
        '}',
        "function fixed(req, res) {",
        "  res.status(401).json({ error: 'not_signed_in' });",
        '}',
        "router.get('/a', async (req, res) => {",
        '  if (!req.query.a) return res.status(400);',
        '  if (!req.query.b) return void res.status(status);',
        '  if (!req.query.c) res.writeHead(404, {});',
        '  if (!req.query.d) res.statusCode = 503;',
        "  if (!req.query.e) return refuse(res, 409, { error: 'in_use' });",
        "  if (!req.query.f) return refuse(res, 200, { ok: true });",
        '  if (!req.query.g) return refuse(res, code, said);',
        '  if (!fixed(req, res)) return;',
        "  res.writeHead(200, {});",
        '  res.statusCode = 204;',
        '});',
      ].join('\n'),
    );
    // Lines 2 and 5 are written in place; 8 to 11 another way; 12 and 14
    // call a helper that refuses with the status its caller hands it, and 13
    // hands it a 200. `fixed` refuses with its own 401, which is counted once,
    // where it is written, and not at each call.
    expect(found).toEqual({ inPlace: [2, 5], anotherWay: [8, 9, 10, 11, 12, 14] });
  });

  it('counts each call of a helper that answers the refusal it is handed, whatever its status', () => {
    const found = answeredIn(
      'stand-in.ts',
      [
        'function refuse(res, refusal) {',
        '  res.status(statusOf(refusal)).json(refusal);',
        '}',
        "router.get('/a', (req, res) => refuse(res, { error: 'gone' }));",
        "router.get('/b', (req, res) => refuse(res, { error: 'in_use' }));",
      ].join('\n'),
    );
    expect(found).toEqual({ inPlace: [2], anotherWay: [4, 5] });
  });

  it('reaches the sources it claims to, and no test', () => {
    const files = shippedFiles().map((f) => relative(SRC, f));
    expect(files).toContain('routes/migrations/index.ts');
    expect(files).toContain(THE_WRITER);
    expect(files.length).toBeGreaterThan(100);
    expect(files.some((f) => /\.test\.ts$/.test(f) || f.startsWith('__tests__/') || f.startsWith('__testing__/'))).toBe(false);
  });
});
