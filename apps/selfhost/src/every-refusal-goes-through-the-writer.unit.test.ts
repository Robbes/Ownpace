// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * EVERY REFUSAL ON THE APPLIANCE GOES THROUGH ITS ONE WRITER (workplan 0182 T4).
 *
 * The appliance said why in `message` in some refusals, in `reason` in others,
 * in a `hint` or nowhere, and `error` held a code in some and a sentence in
 * others: 77 refusals in `index.ts` on 2026-12-01 (0182 §2.2), and the address
 * changes' door's in `address-changes.ts`. The owner decided that the
 * appliance answers in the managed API's shape (D6 (a), 2026-12-01), and one
 * function writes it: `writeRefusal` (`write-refusal.ts`), on the rules the
 * API's writer answers by too (`refusalBody`, `@openmig/shared`).
 *
 * This is the API's guard (`apps/api/src/every-refusal-goes-through-the-writer.unit.test.ts`)
 * for the appliance, which is no Express app. TypeScript's own parser reads
 * every shipped source under `apps/selfhost/src` (tests left out), so a
 * comment that names an answer is not one, and one written across lines is.
 * An answer from 400 up, or with a status the code computes, is counted in one
 * of two forms:
 *
 * - **Written in place:** a call of `sendJson(res, N, …)`, the appliance's
 *   answer that is no refusal, or of a `sendJson` handed in (`ctx.sendJson`,
 *   as the address changes' door is): the appliance's `.status(N).json(…)`.
 * - **Answered another way:** `res.writeHead(N, …)`, `res.statusCode = N`,
 *   and each call of a helper in the same file that answers with the status
 *   or the body its caller hands it (a caller that hands it a number below
 *   400 is no refusal). `sendJson` is no such helper here: each of its calls
 *   is counted where it is made, in the first form.
 *
 * A status that is a number below 400, or a choice between two such numbers
 * (`started ? 202 : 200`), is no refusal and is not counted.
 *
 * **What it does not see:** a helper of a helper, a helper in another file
 * other than a `sendJson`, and an answer through a response not named `res`.
 *
 * **Answers that are no refusals** are named below (`NOT_REFUSALS`), each
 * with a marker its source holds verbatim, how many answers it names, and
 * why. Every other answer from 400 up fails here: say it through
 * `writeRefusal`. Naming another is an edit the review sees, and decides.
 *
 * **A fault** is no refusal either, and since workplan 0182 T7 none is
 * written another way: the appliance says each through the writer's 500
 * case, `writeFault`, in the shape the API's faults answer (`error` a code,
 * `message` the sentence). Each call is named in `FAULTS`, by a marker its
 * source holds and why; an answer in the old fields, a sentence as `error` or
 * a `reason`, has no exemption left to hide under.
 */

import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';

const SRC = import.meta.dirname;
/** The writer, relative to `apps/selfhost/src`: the one file that writes a refusal. */
const THE_WRITER = 'write-refusal.ts';

/**
 * Answers from 400 up that are no refusals: each by its file, a marker its
 * source holds verbatim, how many answers the marker names (one unless said),
 * and why. A marker that is reworded, or that names more or fewer answers,
 * fails here, and the exemption is decided again.
 */
const NOT_REFUSALS: ReadonlyArray<{ file: string; marker: string; answers?: number; why: string }> = [
  {
    file: 'index.ts',
    marker: "res.writeHead(code, { 'content-type': 'application/json' })",
    why:
      "`sendJson`'s own head: it answers the status each caller hands it, and each call of it from 400 up " +
      'is counted where it is made.',
  },
  {
    file: 'static-ui.ts',
    marker: "res.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' })",
    why:
      'The operating UI\'s files (ADR-0026): a path under /ui that escapes its folder, answered "Bad path" ' +
      'in plain text to the browser that asked for a file, as a static file server answers it.',
  },
  {
    file: 'static-ui.ts',
    marker: "res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })",
    why:
      "The same: a file the UI's bundle does not hold, or a bundle not built, which it says how to build, " +
      'in plain text to a person at a browser.',
  },
];

/**
 * The faults the appliance answers, each through `writeFault`, by its file, a
 * marker its source holds verbatim, how many calls the marker names (one
 * unless said), and why it is a fault and not a refusal (0182 T7).
 */
const FAULTS: ReadonlyArray<{ file: string; marker: string; calls?: number; why: string }> = [
  {
    file: 'index.ts',
    marker: "error: 'unhandled'",
    why:
      "The request handler's catch: a fault on the appliance's side, said in a sentence with a reference, as the " +
      "API's catch says one under the same code (a-fault-the-appliance-answers-with-a-reference.unit.test.ts).",
  },
  {
    file: 'index.ts',
    marker: 'writeFault(res, { error: outcome.code, message: outcome.reason })',
    calls: 2,
    why:
      "The two apply presses' `removed_not_recorded` and `removed_record_pending`: the target's copy is gone, and the " +
      'ledger would not record it, a state needing a person, or our own database failed before it did, which the ' +
      'next press ends. Answered 500 with the sentence that says so (apply-deletion.ts).',
  },
];

/** Every shipped source file under `apps/selfhost/src`: no test. */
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

/** A status that is no refusal's: a number below 400, or a choice between two such. */
function isBelow400(arg: ts.Expression | undefined): boolean {
  if (arg === undefined) return false;
  if (ts.isParenthesizedExpression(arg)) return isBelow400(arg.expression);
  if (ts.isConditionalExpression(arg)) return isBelow400(arg.whenTrue) && isBelow400(arg.whenFalse);
  return ts.isNumericLiteral(arg) && Number(arg.text) < 400;
}

/** The response, as every route here names it. */
function isRes(expr: ts.Expression): boolean {
  return ts.isIdentifier(expr) && expr.text === 'res';
}

/** The appliance's answer that is no refusal: `sendJson`, or one handed in under that name. */
function isSendJson(callee: ts.Expression): boolean {
  return (
    (ts.isIdentifier(callee) && callee.text === 'sendJson') ||
    (ts.isPropertyAccessExpression(callee) && callee.name.text === 'sendJson')
  );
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
    if (ts.isCallExpression(node)) {
      const status = node.arguments[1];
      if (isSendJson(node.expression) && node.arguments.length >= 2 && !isBelow400(status)) {
        answer(node, 'inPlace', status, node.arguments[2]);
      } else if (
        ts.isPropertyAccessExpression(node.expression) &&
        node.expression.name.text === 'writeHead' &&
        isRes(node.expression.expression) &&
        node.arguments.length >= 1 &&
        !isBelow400(node.arguments[0])
      ) {
        answer(node, 'anotherWay', node.arguments[0], undefined);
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

  // A helper answers with what its caller hands it: a status that reads one
  // of its parameters, or a parameter answered as the body. Each call of it
  // in this file is an answer, unless it hands the status as a number below
  // 400. `sendJson`'s calls are counted where they are made, above.
  for (const fn of named) {
    if (fn.name === 'sendJson') continue;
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

/** Each call of `writeFault` a source makes, by its line and its source. */
function faultsIn(fileName: string, text: string): Array<{ line: number; text: string }> {
  const source = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const found: Array<{ line: number; text: string }> = [];
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'writeFault') {
      found.push({ line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1, text: node.getText(source) });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** Every answer from 400 up outside the writer that no `NOT_REFUSALS` names, said where it is. */
function refusalsOutsideTheWriter(): string[] {
  const outside: string[] = [];
  for (const file of shippedFiles()) {
    const rel = relative(SRC, file);
    if (rel === THE_WRITER) continue;
    for (const { line, form, text } of answersIn(file, readFileSync(file, 'utf8'), exemptIn(rel))) {
      const head = text.replace(/\s+/g, ' ').slice(0, 90);
      outside.push(`${rel}:${line}: ${head} (${form === 'inPlace' ? 'written in place' : 'answered another way'}); say it through writeRefusal (write-refusal.ts)`);
    }
  }
  return outside;
}

describe("every refusal on the appliance goes through its one writer (0182 T4)", () => {
  it('writes no refusal outside the writer, in place or another way', () => {
    expect(refusalsOutsideTheWriter()).toEqual([]);
  });

  it('names each answer that is no refusal by a marker that still names as many answers as it says', () => {
    const wrong = NOT_REFUSALS.flatMap(({ file, marker, answers = 1 }) => {
      const matched = answersIn(file, readFileSync(join(SRC, file), 'utf8')).filter((a) => a.text.includes(marker));
      return matched.length === answers ? [] : [`${file}: "${marker}" names ${matched.length} answers, not ${answers}`];
    });
    expect(wrong).toEqual([]);
  });

  it('has the writer write the refusal and the fault it is for, and nothing else', () => {
    const text = readFileSync(join(SRC, THE_WRITER), 'utf8');
    expect(answeredIn(THE_WRITER, text)).toEqual({ inPlace: [], anotherWay: [expect.any(Number), expect.any(Number)] });
    expect(text).toMatch(/export function writeRefusal</);
    expect(text).toMatch(/refusalBody\(THIS_WRITER, status, said, fields\)/);
    expect(text).toMatch(/export function writeFault</);
    expect(text).toMatch(/faultBody\(THE_500_CASE, said\)/);
  });

  it('says every fault through writeFault, each call named, and no answer exempt says an old field (0182 T7)', () => {
    const calls = shippedFiles()
      .map((file) => relative(SRC, file))
      .filter((rel) => rel !== THE_WRITER)
      .flatMap((rel) => faultsIn(rel, readFileSync(join(SRC, rel), 'utf8')).map((call) => ({ rel, ...call })));
    const unnamed = calls.filter(({ rel, text }) => !FAULTS.some((f) => f.file === rel && text.includes(f.marker)));
    expect(unnamed.map(({ rel, line, text }) => `${rel}:${line}: ${text.slice(0, 90)}`)).toEqual([]);
    const miscounted = FAULTS.flatMap(({ file, marker, calls: n = 1 }) => {
      const matched = calls.filter((c) => c.rel === file && c.text.includes(marker)).length;
      return matched === n ? [] : [`${file}: "${marker}" names ${matched} calls, not ${n}`];
    });
    expect(miscounted).toEqual([]);
    // What an exemption names is no answer in the old fields: no `reason`,
    // `reasonNl` or `hint`, and no sentence where the code goes.
    for (const { marker } of [...NOT_REFUSALS, ...FAULTS]) expect(marker).not.toMatch(/\b(reason|reasonNl|hint):|error: '[A-Z]/);
  });

  it('counts what it says it counts: sendJson, a handed-in sendJson, and a choice between two statuses', () => {
    const found = answeredIn(
      'stand-in.ts',
      [
        'const server = createServer(async (req, res) => {',
        "  // sendJson(res, 404, { error: 'in a comment' })",
        "  if (!req.url) return sendJson(res, 404, { error: 'unknown mapping' });",
        '  if (!req.method) return sendJson(res, status, { error: outcome.code });',
        '  sendJson(res, 200, { status: "ok" });',
        '  sendJson(res, started ? 202 : 200, outcome);',
        '  sendJson(res, started ? 409 : 200, outcome);',
        '  ctx.sendJson(res, refusalStatus(r), r);',
        '  ctx.sendJson(res, w.created ? 201 : 200, row);',
        '  sendJson(res, 409, {',
        "    error: 'later',",
        '  });',
        "  writeRefusal(res, 409, { error: 'in_use', message: 'In use.' });",
        '  sendJson(res, (404), noSuchMigration);',
        '});',
      ].join('\n'),
    );
    expect(found).toEqual({ inPlace: [3, 4, 7, 8, 10, 14], anotherWay: [] });
  });

  it('counts the other ways too: writeHead, statusCode, and a local helper, and sendJson once, where it is called', () => {
    const found = answeredIn(
      'stand-in.ts',
      [
        'function sendJson(res, code, body) {',
        "  res.writeHead(code, { 'content-type': 'application/json' });",
        '  res.end(JSON.stringify(body));',
        '}',
        'export async function serve(req, res) {',
        "  if (!req.url) { res.writeHead(400, { 'content-type': 'text/plain' }); return res.end('Bad path'); }",
        '  if (!req.method) res.statusCode = 503;',
        "  res.writeHead(302, { location: '/ui/' });",
        '  res.writeHead(204);',
        '  const refuse = (r) => ctx.sendJson(res, refusalStatus(r), r);',
        '  if (a) return refuse(fileDoor(file));',
        '  if (b) return refuse(w.refusal);',
        '  function answer(status, said) {',
        '    sendJson(res, status, said);',
        '  }',
        "  if (c) return answer(409, { error: 'in_use' });",
        "  if (d) return answer(200, { ok: true });",
        "  return sendJson(res, 404, { error: 'not found' });",
        '}',
      ].join('\n'),
    );
    // Line 2 is sendJson's own head, a status its caller hands it; 6 and 7
    // are another way; 10 and 14 are sendJson handed a status that reads a
    // parameter; 11 and 12 call the helper that refuses with what it is
    // handed, and 16 calls `answer` with a 409 where 17 hands it a 200; 18 is
    // sendJson called with a 404. No call of sendJson is counted twice.
    expect(found).toEqual({ inPlace: [10, 14, 18], anotherWay: [2, 6, 7, 11, 12, 16] });
  });

  it('reaches the sources it claims to, and no test', () => {
    const files = shippedFiles().map((f) => relative(SRC, f));
    for (const file of ['index.ts', 'address-changes.ts', 'static-ui.ts', THE_WRITER]) expect(files).toContain(file);
    expect(files.length).toBeGreaterThan(12);
    expect(files.some((f) => /\.test\.ts$/.test(f))).toBe(false);
  });
});
