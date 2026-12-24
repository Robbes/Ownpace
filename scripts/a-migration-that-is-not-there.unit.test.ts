// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MIGRATION THAT IS NOT THERE, SAID IN ENGLISH TO EVERYBODY (2026-12-24).
 *
 * Both servers answer 404 `migration_not_found` for a migration they do not
 * have: deleted meanwhile, another organisation's, or an id that names none.
 * The API had one answer for it in English and in Dutch, and twenty-two doors
 * that wrote their own instead, in English: *Mapping not found*, mostly. The
 * appliance wrote it once for all its doors, as *Unknown mapping.* So whoever
 * read the pages in Dutch and opened a migration that somebody else had just
 * deleted read an English line.
 *
 * Each server says it once now, in both languages, and every door answers with
 * that. This reads the source of both: the code stands in those two places and
 * nowhere else, and each says its Dutch. What the doors answer is held by
 * their own tests, over HTTP.
 *
 * The operator's door is the one apart: its screen is in English whatever the
 * reader's language (ADR-0013), and a refusal that brings its Dutch along
 * would put a Dutch line on it.
 */

import { describe, it, expect } from 'vitest';
import ts from 'typescript';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isTestSource, readSource, trackedSources } from './sast-guard-source.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Each refusal in `source` that says the code, with the fields it is written with. */
function saysItIsNotThere(file: string, source: string): string[] {
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const spots: string[] = [];
  const visit = (node: ts.Node): void => {
    if (
      ts.isPropertyAssignment(node) &&
      node.name.getText(sf) === 'error' &&
      /^['"`]migration_not_found['"`]$/.test(node.initializer.getText(sf))
    ) {
      const fields = (node.parent as ts.ObjectLiteralExpression).properties.map((p) => p.name?.getText(sf) ?? p.getText(sf));
      spots.push(`${file}: ${fields.join(', ')}`);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return spots;
}

describe('a migration that is not there', () => {
  it('is answered from one place in each server, in English and in Dutch', () => {
    const spots = trackedSources(ROOT, ['apps/api/src', 'apps/selfhost/src'], /\.ts$/)
      .filter((file) => !isTestSource(file))
      .flatMap((file) => saysItIsNotThere(file, readSource(ROOT, file)));
    expect(spots).toEqual([
      'apps/api/src/routes/migrations/not-found-by-id.ts: error, message, messageNl',
      // The operator's own page, in English only.
      'apps/api/src/routes/support.ts: error, message',
      'apps/selfhost/src/index.ts: error, message, messageNl',
    ]);
  });

  it('is seen however a door writes it by hand', () => {
    expect(saysItIsNotThere('a.ts', "writeRefusal(res, 404, { error: 'migration_not_found', message: 'Gone.' });")).toEqual([
      'a.ts: error, message',
    ]);
    expect(saysItIsNotThere('b.ts', 'const no = {\n  error: "migration_not_found",\n  message: `Gone.`,\n};')).toEqual([
      'b.ts: error, message',
    ]);
    expect(saysItIsNotThere('c.ts', "// { error: 'migration_not_found' }\nif (body.error === 'migration_not_found') again();")).toEqual([]);
  });
});
