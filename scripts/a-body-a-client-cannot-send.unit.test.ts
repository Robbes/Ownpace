// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * EVERY CLIENT THAT SENDS TEXT ASKS ONE RULE WHAT TO DO WITH A BODY THAT IS NOT TEXT
 * (2026-12-25; workplan 0006 §AK).
 *
 * The connectors' small HTTP clients were copies of one another, and each
 * held `body: typeof options.body === 'string' ? options.body : undefined`:
 * a body that is not text went out as no body at all, a PUT that blanks what
 * it was meant to write and is answered 204. The two DAV sources had been
 * given a refusal of their own; eight copies kept the line, the two DAV
 * writers among them. An outside, read-only check that counts copied code
 * named the copies, and reading them one beside the other showed the
 * difference.
 *
 * The rule is one function now, `textBodyOf` (`@openmig/shared`): text goes,
 * anything else is refused and nothing is sent. This reads the sources, so
 * that the next copy cannot be made without it:
 *
 *   - a client that hands `options.url` to `tenantFetch` or `flooredFetch` is
 *     on one of two lists here: it sends text and asks the rule, under the
 *     name its refusal says, or it carries files, as bytes and as streams;
 *   - and nowhere is a body sent only when it is text.
 *
 * The parser reads the code, so the form named in a comment is none. What
 * each client does with a body is asked of the client itself in
 * `packages/connectors/src/a-body-a-client-cannot-send.unit.test.ts` and
 * `packages/engines/src/a-body-a-client-cannot-send.unit.test.ts`.
 *
 * WHAT IT DOES NOT SEE. A client written with another name for its options,
 * or one that reaches a provider through a library of its own (IMAP, JMAP,
 * the drive transports): those build their requests where they send them.
 */

import { describe, expect, it } from 'vitest';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { isTestSource, readSource, trackedSources, type Spot } from './sast-guard-source.ts';

const REPO = fileURLToPath(new URL('..', import.meta.url));

/** The clients that send text, each with the name its refusal says. */
const TEXT: Record<string, string> = {
  'packages/connectors/src/caldav-source.ts': 'The CalDAV source',
  'packages/connectors/src/carddav-source.ts': 'The CardDAV source',
  'packages/connectors/src/google-tasks-source.ts': 'The Google Tasks source',
  'packages/connectors/src/graph-calendar-source.ts': 'The Microsoft calendar source',
  'packages/connectors/src/graph-contacts-source.ts': 'The Microsoft contacts source',
  'packages/connectors/src/graph-drive-source.ts': 'The Microsoft files source',
  'packages/connectors/src/graph-mail-source.ts': 'The Microsoft mail source',
  'packages/connectors/src/graph-todo-source.ts': 'The Microsoft To Do source',
  'packages/engines/src/caldav-target-writer.ts': 'The CalDAV target',
  'packages/engines/src/carddav-target-writer.ts': 'The CardDAV target',
};

/** The clients that carry files: they send the bytes or the stream they are handed. */
const BYTES: Record<string, string> = {
  'packages/connectors/src/webdav-source.ts': 'reads files over WebDAV, and writes them in the tests of a server: a stream for a large one',
  'packages/engines/src/webdav-target-writer.ts': 'uploads files over WebDAV: a stream for a large one',
};

const FETCHES = new Set(['tenantFetch', 'flooredFetch']);

interface Client extends Spot {
  /** What its request's body is: asked of the rule, handed on another way, or not named where it is sent. */
  readonly body: 'the rule' | 'another way' | 'not named';
  /** The name the rule was given for its refusal. */
  readonly named?: string;
}

const parsed = (file: string, text: string): ts.SourceFile =>
  ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);

/** The requests a source hands to one of the two fetches from a client's options: `tenantFetch(options.url, …)`. */
function clientsOf(file: string, text: string): Client[] {
  const source = parsed(file, text);
  const found: Client[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && FETCHES.has(node.expression.getText(source)) && node.arguments[0]?.getText(source) === 'options.url') {
      const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
      const init = node.arguments[1];
      const body =
        init !== undefined && ts.isObjectLiteralExpression(init)
          ? init.properties.find((p): p is ts.PropertyAssignment => ts.isPropertyAssignment(p) && p.name.getText(source) === 'body')
          : undefined;
      const asked = body?.initializer;
      const name = asked !== undefined && ts.isCallExpression(asked) ? asked.arguments[1] : undefined;
      const rule =
        asked !== undefined &&
        ts.isCallExpression(asked) &&
        asked.expression.getText(source) === 'textBodyOf' &&
        asked.arguments[0]?.getText(source) === 'options' &&
        name !== undefined &&
        ts.isStringLiteral(name);
      found.push({
        line,
        text: node.getText(source).replace(/\s+/g, ' ').slice(0, 80),
        body: rule ? 'the rule' : init !== undefined && ts.isObjectLiteralExpression(init) && body === undefined ? 'not named' : 'another way',
        ...(rule ? { named: (name as ts.StringLiteral).text } : {}),
      });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/** `typeof x.body === 'string' ? x.body : undefined`: a body sent only when it is text, and dropped when it is not. */
function bodiesDropped(file: string, text: string): Spot[] {
  const source = parsed(file, text);
  const found: Spot[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isConditionalExpression(node) && ts.isBinaryExpression(node.condition) && ts.isTypeOfExpression(node.condition.left)) {
      const what = node.condition.left.expression.getText(source);
      const isString = ts.isStringLiteralLike(node.condition.right) && node.condition.right.text === 'string';
      const equals = [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.EqualsEqualsToken].includes(node.condition.operatorToken.kind);
      if (
        /body$/i.test(what) &&
        isString &&
        equals &&
        node.whenTrue.getText(source) === what &&
        node.whenFalse.getText(source) === 'undefined'
      ) {
        found.push({ line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1, text: node.getText(source).replace(/\s+/g, ' ') });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

const SOURCES = trackedSources(REPO, ['apps', 'packages'], /\/src\/.*\.(ts|tsx|mjs)$/).filter((file) => !isTestSource(file));

describe('a client that takes its request from its options', () => {
  const found = SOURCES.flatMap((file) => clientsOf(file, readSource(REPO, file)).map((client) => ({ file, ...client })));

  it('is known: it sends text and asks the rule, or it carries files', () => {
    expect([...new Set(found.map((client) => client.file))].sort()).toEqual([...Object.keys(TEXT), ...Object.keys(BYTES)].sort());
  });

  it.each(Object.entries(TEXT))('%s sends text, and asks the rule under its own name', (file, name) => {
    expect(found.filter((client) => client.file === file).map(({ body, named }) => ({ body, named }))).toEqual([{ body: 'the rule', named: name }]);
  });

  it('says in each refusal which client it is: no two share a name', () => {
    expect(new Set(Object.values(TEXT)).size).toBe(Object.keys(TEXT).length);
  });

  it.each(Object.keys(BYTES))('%s carries files, and hands on what it is handed', (file) => {
    const theirs = found.filter((client) => client.file === file);
    expect(theirs).toHaveLength(1);
    expect(theirs[0]!.body).toBe('another way');
    expect(readSource(REPO, file)).toContain('instanceof ReadableStream');
  });
});

describe('a body sent only when it is text', () => {
  it('stands nowhere in what the service and the appliance run', () => {
    expect(SOURCES.flatMap((file) => bodiesDropped(file, readSource(REPO, file)).map((spot) => `${file}:${spot.line}: ${spot.text}`))).toEqual([]);
  });
});

describe('what this reads', () => {
  const client = (body: string): string =>
    `async function request(options: { url: string; method: string; body?: unknown }) {\n  return tenantFetch(options.url, {\n    method: options.method,\n${body}  });\n}\n`;

  it('the line as it stood in eight clients: a body dropped, and a client that does not ask the rule', () => {
    const was = client("    body: typeof options.body === 'string' ? options.body : undefined,\n");
    expect(bodiesDropped('a.ts', was)).toEqual([{ line: 4, text: "typeof options.body === 'string' ? options.body : undefined" }]);
    expect(clientsOf('a.ts', was).map(({ body }) => body)).toEqual(['another way']);
  });

  it.each([
    ['with a looser comparison', 'const sent = typeof body == "string" ? body : undefined;\n'],
    ['under another name for the request', "const sent = typeof request.body === 'string' ? request.body : undefined;\n"],
    ['of a body by another name', "const sent = typeof init.requestBody === 'string' ? init.requestBody : undefined;\n"],
  ])('the same %s', (_how, text) => {
    expect(bodiesDropped('a.ts', text)).toHaveLength(1);
  });

  it.each([
    ['the form named in a comment', "// This read `typeof body === 'string' ? body : undefined`.\nconst sent = textBodyOf(options, 'A client');\n"],
    ['a value that is no body', "const name = typeof options.name === 'string' ? options.name : undefined;\n"],
    ['a body with another answer when it is not text', "const sent = typeof body === 'string' ? body : JSON.stringify(body);\n"],
  ])('and not %s', (_what, text) => {
    expect(bodiesDropped('a.ts', text)).toEqual([]);
  });

  it('a client that asks the rule, with the name it gave', () => {
    expect(clientsOf('a.ts', client("    body: textBodyOf(options, 'The CalDAV target'),\n")).map(({ body, named }) => ({ body, named }))).toEqual([
      { body: 'the rule', named: 'The CalDAV target' },
    ]);
  });

  it.each([
    ['hands the body on as it is', '    body: options.body,\n', 'another way'],
    ['asks the rule of something else than its options', "    body: textBodyOf(other, 'A client'),\n", 'another way'],
    ['asks the rule under no name of its own', '    body: textBodyOf(options, name),\n', 'another way'],
    ['names no body where it sends', '', 'not named'],
  ])('a client that %s', (_how, body, read) => {
    expect(clientsOf('a.ts', client(body)).map((found) => found.body)).toEqual([read]);
  });

  it('a request built before it is sent, and a fetch that takes no client’s options', () => {
    expect(clientsOf('a.ts', 'const response = await tenantFetch(options.url, init);\n').map(({ body }) => body)).toEqual(['another way']);
    expect(clientsOf('a.ts', "const response = await flooredFetch('https://example.test/', { body: 'x' });\n")).toEqual([]);
  });
});
