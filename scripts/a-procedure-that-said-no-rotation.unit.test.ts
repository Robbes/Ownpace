// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A PROCEDURE THAT STILL SAID THE KEY COULD NOT BE ROTATED (workplan 0186,
 * 2026-12-18).
 *
 * `docs/breach-procedure.md` is what the operator follows when a key or
 * live's `.env` may have leaked. Its *Keys* section quoted `SECURITY.md`:
 * "the stored credentials have no rotation", so a leaked key sent every
 * tester to their provider to withdraw what they had granted. alpha.32 gave
 * the key a rotation that loses no credential (workplan 0186). `SECURITY.md`
 * and the operator runbook said so from that release on; the procedure did
 * not, for two releases, until a read of the documents against each other
 * found it on 2026-12-18. An operator following it would have asked every
 * tester to act for a leak the runbook's own steps answer, and would not have
 * been told what a rotation leaves undone.
 *
 * What this holds:
 *
 * - the operator runbook has the section the procedure sends the operator
 *   to, *Rotating the credentials key*, with its *In an emergency* steps;
 * - the procedure's *Keys* section links the runbook and names that section
 *   and those steps;
 * - it says what a rotation does not undo: a credential read together with
 *   its key is read, and is withdrawn at its provider;
 * - it does not say the stored credentials have no rotation while
 *   `SECURITY.md` says the key has one.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8');

/** A document's section, from its `## ` heading to the next one, with its line breaks folded. */
function section(text: string, heading: string): string {
  const at = text.indexOf(`\n## ${heading}\n`);
  if (at < 0) return '';
  const end = text.indexOf('\n## ', at + 1);
  return text.slice(at, end < 0 ? undefined : end).replace(/\s+/g, ' ');
}

describe("the breach procedure and the credentials key's rotation", () => {
  const rotation = section(read('docs/operator-runbook.md'), 'Rotating the credentials key');
  const keys = section(read('docs/breach-procedure.md'), 'Keys');
  const security = read('SECURITY.md').replace(/\s+/g, ' ');

  it('the operator runbook has the section and the emergency steps the procedure names', () => {
    expect(rotation, 'docs/operator-runbook.md has no section "Rotating the credentials key"').not.toBe('');
    expect(rotation).toContain('**In an emergency**');
    expect(rotation).toContain('rotate-secret-key.sh');
  });

  it('the Keys section sends the operator there', () => {
    expect(keys, 'docs/breach-procedure.md has no section "Keys"').not.toBe('');
    expect(keys).toMatch(/\]\(\.\/operator-runbook\.md\)/);
    expect(keys).toContain('*Rotating the credentials key*');
    expect(keys).toContain('*In an emergency*');
  });

  it('it says what a rotation does not undo', () => {
    expect(keys).toMatch(/A rotation does not undo that/);
    expect(keys).toMatch(/withdraws what they granted, at their provider/);
  });

  it('it does not deny a rotation that SECURITY.md describes', () => {
    expect(security, 'SECURITY.md no longer says the key has a rotation: read the two documents against each other again').toMatch(
      /\*\*a rotation of that key\*\*/,
    );
    expect(keys).not.toMatch(/have \*\*no rotation\*\*/);
  });
});
