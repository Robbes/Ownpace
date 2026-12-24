// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN OPTION CALLED "FOR TESTS" THAT THE PRODUCT USES (2026-12-24).
 *
 * *For tests* above an option says that no program passes it, so that whoever
 * works on its tests may change it, or take it out. `pglite-lock.ts` said it of
 * the pause between two looks at a lock that somebody else holds, and
 * `forget-me` passes that one: it is how it says that it waits, where it would
 * look like a command that hangs.
 *
 * So this reads the calls in what ships: none passes an option that the comment
 * above it calls for tests. Such a comment goes for the options right below it
 * too, up to the next comment or empty line, as they are written in groups.
 *
 * WHAT TO DO WITH ONE. Say above the option what it is for, or stop passing it.
 *
 * WHAT IT DOES NOT SEE. An option inside an object that is made elsewhere and
 * handed on, and a property of a component on a page.
 */

import { describe, it, expect } from 'vitest';
import ts from 'typescript';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isTestSource, readSource, trackedSources } from './sast-guard-source.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

type Source = readonly [file: string, text: string];

const FOR_TESTS = /^\/\*\*[\s*]*(?:for tests?\b|test seam\b|only tests\b)/i;

const parse = ([file, text]: Source): ts.SourceFile =>
  ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);

function visit(node: ts.Node, see: (node: ts.Node) => void): void {
  see(node);
  ts.forEachChild(node, (child) => visit(child, see));
}

/** Those of `sources` with one of `words` in them, parsed: the others have nothing to look at. */
const parsedWith = (sources: readonly Source[], words: readonly string[]): ts.SourceFile[] =>
  sources.filter(([, text]) => words.some((word) => text.includes(word))).map(parse);

/** The options each interface calls for tests, by the interface's name. */
function calledForTests(sources: readonly Source[]): Map<string, Set<string>> {
  const found = new Map<string, Set<string>>();
  for (const sf of sources.filter(([, text]) => /for tests?\b|test seam|only tests/i.test(text)).map(parse)) {
    visit(sf, (node) => {
      if (!ts.isInterfaceDeclaration(node)) return;
      let forTests = false;
      for (const member of node.members) {
        const above = sf.text.slice(member.pos, member.getStart(sf));
        const comment = /\/\*\*[\s\S]*\*\//.exec(above)?.[0];
        if (comment !== undefined) forTests = FOR_TESTS.test(comment);
        else if (/\n\s*\n/.test(above)) forTests = false;
        if (!forTests || !member.name) continue;
        const names = found.get(node.name.text) ?? new Set<string>();
        found.set(node.name.text, names.add(member.name.getText(sf)));
      }
    });
  }
  return found;
}

/** Each call in `sources` that passes an option its interface calls for tests. */
function passed(sources: readonly Source[]): string[] {
  const options = calledForTests(sources);
  /** By the name a function, or a class made with `new`, is called by: the place of the options, and their interface. */
  const takes = new Map<string, { readonly at: number; readonly of: string }[]>();
  for (const sf of parsedWith(sources, [...options.keys()])) {
    visit(sf, (node) => {
      if (!ts.isFunctionLike(node) && !ts.isConstructorDeclaration(node)) return;
      const owner = ts.isConstructorDeclaration(node) || ts.isArrowFunction(node) ? node.parent : node;
      const name = (owner as { name?: ts.Node }).name?.getText(sf);
      if (name === undefined) return;
      node.parameters.forEach((p, at) => {
        const of = p.type && ts.isTypeReferenceNode(p.type) ? p.type.typeName.getText(sf) : undefined;
        if (of !== undefined && options.has(of)) takes.set(name, [...(takes.get(name) ?? []), { at, of }]);
      });
    });
  }
  return parsedWith(sources, [...takes.keys()]).flatMap((sf) => {
    const spots: string[] = [];
    visit(sf, (node) => {
      if (!ts.isCallExpression(node) && !ts.isNewExpression(node)) return;
      const callee = ts.isPropertyAccessExpression(node.expression) ? node.expression.name : node.expression;
      for (const { at, of } of takes.get(callee.getText(sf)) ?? []) {
        const given = node.arguments?.[at];
        if (!given || !ts.isObjectLiteralExpression(given)) continue;
        for (const p of given.properties) {
          const name = p.name?.getText(sf);
          if (name !== undefined && options.get(of)!.has(name)) spots.push(`${sf.fileName}: ${callee.getText(sf)}({ ${name} })`);
        }
      }
    });
    return spots;
  });
}

describe('an option called for tests', () => {
  it('is passed by no program', () => {
    const shipped = trackedSources(ROOT, ['apps', 'packages'], /\/src\/.*\.tsx?$/)
      .filter((file) => !isTestSource(file) && !file.startsWith('packages/testing/'))
      .map((file): Source => [file, readSource(ROOT, file)]);
    expect(calledForTests(shipped).size, 'no interface calls an option for tests').toBeGreaterThan(1);
    expect(passed(shipped)).toEqual([]);
  });

  it('is seen in a function’s options, a class’s and a group’s', () => {
    const options: Source = [
      'options.ts',
      `export interface HoldOptions {
         /** What holds it. */
         readonly holder?: string;
         /** For tests: the clock and the pause. */
         readonly now?: () => number;
         readonly sleep?: () => void;

         readonly waitMs?: number;
       }
       export function hold(path: string, options: HoldOptions = {}): void {}
       export class Holder { constructor(options: HoldOptions) {} }
       export const holds = (options: HoldOptions): void => {};`,
    ];
    const calls = (text: string): string[] => passed([options, ['calls.ts', text]]);
    expect(calls("hold('a', { holder: 'me', waitMs: 5 }); new Holder({ holder: 'me' });")).toEqual([]);
    expect(calls("hold('a', { sleep: () => undefined });")).toEqual(['calls.ts: hold({ sleep })']);
    expect(calls('new Holder({ now: Date.now });')).toEqual(['calls.ts: Holder({ now })']);
    expect(calls('holds({ now });')).toEqual(['calls.ts: holds({ now })']);
  });
});
