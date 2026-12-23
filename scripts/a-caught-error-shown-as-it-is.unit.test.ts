// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A CAUGHT ERROR SHOWN AS IT IS: no page and no component shows a failed
 * request by the error's own `message` (2026-12-23).
 *
 * WHY. That message is axios's, or the browser's, in English: *Request failed
 * with status code 429*, *Failed to fetch*. The server's sentence is in the
 * answer, in both languages, with a fault's reference in it, and
 * `serverMessage` (`apps/web/src/services/api.ts`) is what reads it: in the
 * reader's language, and in words of ours when nothing answered. Four pages
 * did not use it, and they were the first four a tester meets: asking for
 * access, signing in, coming back from the sign-in service, answering an
 * invitation. The link pages have `linkRefusal`, by the same rule.
 *
 * THE RULE. Every tracked `.ts` and `.tsx` file under `apps/web/src/pages` and
 * `apps/web/src/components` that is no test is parsed. A caught error is a
 * `catch`'s variable; the parameter of a `.catch(…)`, of a `.then(…)`'s second
 * function or of an `onError`; a parameter typed `unknown` or `Error`; the
 * `.error` of a query or a mutation; and a name given to one of those. A spot
 * is `.message` read from it, however deep (`err.response?.data?.message` is
 * the English of a refusal whose Dutch stands beside it), or taken out of it by
 * name, and the error itself turned into text (`String(err)`, `${err}`). Each
 * file with spots is in PLACES with their number and why it may. One more, one
 * fewer, or a file not listed fails.
 *
 * WHAT IT DOES NOT SEE. An error handed to a function of another module, which
 * may do the same there: `services/` is where reading an error belongs.
 */

import { describe, it, expect } from 'vitest';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { isTestSource, readSource, trackedSources, type Spot } from './sast-guard-source.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** The files that may, how many spots, and why each may. */
const PLACES: Record<string, { spots: number; reason: string }> = {
  'apps/web/src/components/FaultBoundary.tsx': {
    spots: 1,
    reason:
      'The cause inside another error, for the browser’s console, where React writes it. The page says one of three sentences of the dictionary (`FaultSaid`).',
  },
  'apps/web/src/components/finish/EachDataTypeEnds.tsx': {
    spots: 1,
    reason:
      'A refusal the service has already read from the answer (`PathEndingRefusedError`), kept with its Dutch beside it, so the line follows the reader when they switch language.',
  },
  'apps/web/src/pages/Confirmed.tsx': {
    spots: 1,
    reason: 'No caught error: `p.error` is what the server kept of a pass that failed, a sentence written to be read.',
  },
};

/** The expression without its parentheses, its casts and its `!`. */
function bare(e: ts.Expression): ts.Expression {
  let at = e;
  while (
    ts.isParenthesizedExpression(at) ||
    ts.isAsExpression(at) ||
    ts.isNonNullExpression(at) ||
    ts.isTypeAssertionExpression(at) ||
    ts.isSatisfiesExpression(at)
  )
    at = at.expression;
  return at;
}

const isFunction = (n: ts.Node): n is ts.ArrowFunction | ts.FunctionExpression =>
  ts.isArrowFunction(n) || ts.isFunctionExpression(n);

/** Whether a function is what a failure is handed to: `.catch(f)`, `.then(_, f)`, `onError: f`, `onError(…) {}`. */
function takesAFailure(fn: ts.Node): boolean {
  const { parent } = fn;
  if (ts.isMethodDeclaration(fn)) return ts.isIdentifier(fn.name) && fn.name.text === 'onError';
  if (!isFunction(fn)) return false;
  if (ts.isPropertyAssignment(parent)) return ts.isIdentifier(parent.name) && parent.name.text === 'onError';
  if (!ts.isCallExpression(parent) || !ts.isPropertyAccessExpression(parent.expression)) return false;
  const method = parent.expression.name.text;
  return (method === 'catch' && parent.arguments[0] === fn) || (method === 'then' && parent.arguments[1] === fn);
}

/** The node that gives `name` its meaning at `from`, the nearest one outwards; undefined for an import or a global. */
function declarationOf(name: string, from: ts.Node): ts.Node | undefined {
  for (let at: ts.Node = from; at.parent; at = at.parent) {
    const scope = at.parent;
    if (ts.isCatchClause(scope) && scope.variableDeclaration && at === scope.block) {
      const { name: caught } = scope.variableDeclaration;
      if (ts.isIdentifier(caught) && caught.text === name) return scope.variableDeclaration;
    }
    if (ts.isFunctionLike(scope)) {
      const parameter = scope.parameters.find((p) => ts.isIdentifier(p.name) && p.name.text === name);
      if (parameter) return parameter;
    }
    if (ts.isBlock(scope) || ts.isSourceFile(scope) || ts.isCaseOrDefaultClause(scope)) {
      for (const statement of scope.statements) {
        if (!ts.isVariableStatement(statement)) continue;
        const found = statement.declarationList.declarations.find((d) => ts.isIdentifier(d.name) && d.name.text === name);
        if (found) return found;
      }
    }
  }
  return undefined;
}

/**
 * Whether an expression is a caught error. With `within`, something read out of
 * one counts too: `err.response.data`.
 */
function isAFailure(e: ts.Expression, within: boolean, seen: ReadonlySet<ts.Node> = new Set()): boolean {
  const at = bare(e);
  if (ts.isPropertyAccessExpression(at) || ts.isElementAccessExpression(at)) {
    if (isAFailure(at.expression, true, seen)) return within;
    // `send.error`: a query's or a mutation's. Deeper, it is a refusal's code.
    return ts.isPropertyAccessExpression(at) && at.name.text === 'error' && ts.isIdentifier(bare(at.expression));
  }
  if (!ts.isIdentifier(at)) return false;
  const declared = declarationOf(at.text, at);
  if (!declared || seen.has(declared)) return false;
  if (ts.isParameter(declared)) {
    if (takesAFailure(declared.parent)) return true;
    const { type } = declared;
    if (!type) return false;
    return type.kind === ts.SyntaxKind.UnknownKeyword || (ts.isTypeReferenceNode(type) && type.typeName.getText() === 'Error');
  }
  if (!ts.isVariableDeclaration(declared)) return false;
  if (ts.isCatchClause(declared.parent)) return true;
  return declared.initializer !== undefined && isAFailure(declared.initializer, within, new Set([...seen, declared]));
}

/** Each place a caught error's own words are read. */
export function ownWordsOf(file: string, text: string): Spot[] {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out: Spot[] = [];
  const add = (n: ts.Node): void => {
    out.push({
      line: sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1,
      text: n.getText(sf).replace(/\s+/g, ' ').slice(0, 80),
    });
  };
  const visit = (n: ts.Node): void => {
    if (ts.isPropertyAccessExpression(n) && n.name.text === 'message' && isAFailure(n.expression, true)) add(n);
    else if (ts.isCallExpression(n) && n.expression.getText(sf) === 'String' && n.arguments[0]) {
      if (isAFailure(n.arguments[0], false)) add(n);
    } else if (ts.isTemplateSpan(n) && isAFailure(n.expression, false)) add(n.expression);
    else if (ts.isVariableDeclaration(n) && ts.isObjectBindingPattern(n.name) && n.initializer && isAFailure(n.initializer, true)) {
      if (n.name.elements.some((el) => (el.propertyName ?? el.name).getText(sf) === 'message')) add(n);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

/** Where a page or a component of the web app is. */
const PAGES = ['apps/web/src/pages', 'apps/web/src/components'];

describe('a caught error shown as it is (2026-12-23)', () => {
  it('finds each way a page showed one, and what only looks like it is none', () => {
    const bad = [
      // The four front doors, as they were.
      "void leaving.catch((err: unknown) => { setOidcError(err instanceof Error ? err.message : t('login.oidcFailed')); });",
      "async () => { try { await go(); } catch (err) { setError(err instanceof Error ? err.message : t('failed')); } };",
      "const A = () => <p>{send.error instanceof Error ? send.error.message : t('failed')}</p>;",
      'async () => { try { await go(); } catch (err) { setError(String(err)); } };',
      // And the other shapes of the same thing.
      'useMutation({ mutationFn, onError: (err) => setError(err.message) });',
      'useMutation({ mutationFn, onError(err) { setError(err.message); } });',
      'void go().then(show, (reason) => setError(reason.message));',
      'const A = () => <p>{(query.error as Error).message}</p>;',
      'const A = () => <p>{`It failed: ${query.error}`}</p>;',
      'function said(err: unknown): string { return (err as Error).message; }',
      'async () => { try { await go(); } catch (e) { const { message } = e as Error; setError(message); } };',
      // The English of a refusal, with its Dutch left behind.
      'async () => { try { await go(); } catch (err) { const data = (err as Failed).response?.data; setError(data?.message); } };',
      'const A = ({ err }: { err: string }) => { const f = (err: unknown) => (err as Refused).response!.data!.message; };',
    ];
    for (const source of bad) expect(ownWordsOf('fixture.tsx', source), source).toHaveLength(1);
    const fine = [
      'async () => { try { await go(); } catch (err) { setError(serverMessage(err)); } };',
      'const A = () => <p>{serverMessage(send.error)}</p>;',
      // A code, for a branch, and a status: neither is shown.
      "async () => { try { await go(); } catch (err) { if ((err as Refused).response?.data?.error === 'in_use') stop(); } };",
      'const A = () => <p>{issue.message}</p>;',
      'const f = (issue: Issue) => issue.message;',
      // The nearest declaration is the one that counts.
      'async () => { try { await go(); } catch (err) { log(err); } return items.map((err: Row) => err.message); };',
      "const s = 'err.message'; // err.message",
    ];
    for (const source of fine) expect(ownWordsOf('fixture.tsx', source), source).toHaveLength(0);
  });

  it('finds one only where PLACES says, as often as it says', () => {
    const problems: string[] = [];
    const found = new Set<string>();
    for (const file of trackedSources(ROOT, PAGES, /\.tsx?$/)) {
      if (isTestSource(file)) continue;
      const spots = ownWordsOf(file, readSource(ROOT, file));
      if (spots.length === 0) continue;
      found.add(file);
      const place = PLACES[file];
      if (!place) {
        problems.push(
          ...spots.map(
            (s) => `${file}:${s.line}: ${s.text} (not in PLACES: say it with serverMessage, or on a link page with linkRefusal)`,
          ),
        );
      } else if (spots.length !== place.spots) {
        problems.push(`${file}: ${spots.length} spots, PLACES says ${place.spots}: ${spots.map((s) => s.line).join(', ')}`);
      }
    }
    for (const file of Object.keys(PLACES)) if (!found.has(file)) problems.push(`${file}: in PLACES, and has no spot any more: take it out`);
    expect(problems).toEqual([]);
  });

  it('says why for every place', () => {
    for (const [file, { reason }] of Object.entries(PLACES)) expect(reason.length, file).toBeGreaterThan(40);
  });
});
