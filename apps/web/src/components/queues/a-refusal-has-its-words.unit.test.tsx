// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * EVERY REFUSAL HAS ITS SENTENCE, in both languages, on the page where it is met (0092 T24, 2026-12-31).
 *
 * A code that a gate got and a page did not is said to a Dutch reader in the gate's English. Two pages keep a
 * map from the code to the sentence, and nothing held either to the list of codes.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import { APPLY_REFUSAL_CODES } from '@openmig/shared';
import { en, nl } from '../../i18n/strings/queues.ts';
import { deletionRefusalKey } from './DeleteAllPanel.tsx';

/** What only a move can be refused with, and what only a deletion can. */
const OF_A_MOVE: ReadonlyArray<string> = ['not_relocated', 'relocation_unconfirmed', 'target_cannot_confirm', 'mass_relocation_suspected'];
const OF_A_DELETION: ReadonlyArray<string> = ['not_confirmed', 'weak_evidence'];

const said = (key: string | undefined): boolean =>
  key !== undefined && [en, nl].every((words) => ((words as Record<string, string>)[key] ?? '') !== '');

describe('every refusal of a removal', () => {
  it.each(APPLY_REFUSAL_CODES.filter((code) => !OF_A_MOVE.includes(code)))('is said on *Deleted in the old account*: %s', (code) => {
    expect(said(deletionRefusalKey(code))).toBe(true);
  });

  const moves = readFileSync(join(import.meta.dirname, '..', '..', 'pages', 'Moves.tsx'), 'utf8');
  const itsMap = new Map([...moves.matchAll(/^ {2}(\w+): '(moves\.refused\.\w+)',$/gm)].map(([, code, key]) => [code!, key!]));
  it.each(APPLY_REFUSAL_CODES.filter((code) => !OF_A_DELETION.includes(code)))('is said on *Moved in the old account*: %s', (code) => {
    expect(said(itsMap.get(code))).toBe(true);
  });
});
