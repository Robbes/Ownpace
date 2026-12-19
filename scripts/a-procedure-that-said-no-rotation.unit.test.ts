// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A PROCEDURE THAT SAID LESS THAN THE DOCUMENTS BESIDE IT: A KEY WITH NO
 * ROTATION, AND TESTERS TOLD OF A HIGH-RISK BREACH ONLY (workplan 0186,
 * 2026-12-18 and 2026-12-19).
 *
 * THE KEY (2026-12-18).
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
 *
 * THE TESTERS (2026-12-19). Step 5, *Tell the testers*, told a tester only of
 * a breach likely to result in a high risk to them, which is what GDPR
 * Art. 34 requires. The privacy policy promises more, in both languages: if
 * a breach of security affects your personal data, *"we tell you"* (§11, *If
 * a breach happens*); the Alpha conditions §4 say the same. An operator
 * following the procedure would have kept from a tester a breach the texts
 * promised to tell them of. Put to the owner on 2026-12-19 with the advice
 * to make the procedure follow the texts, and accepted. What this holds:
 *
 * - the privacy policy still makes the promise, word for word, in English
 *   and in Dutch, so that a change to it fails this guard until step 5 is
 *   read again;
 * - step 5 quotes the English promise word for word, and tells every tester
 *   whose data a breach affects, whatever the risk;
 * - step 5 keeps Art. 34 as the floor and names it as the floor, not as the
 *   rule it follows;
 * - step 3, *Assess*, no longer sends only a high risk to step 5;
 * - step 5 tells a family member who gave access on a grant link too, while
 *   privacy §4.6 says Ownpace keeps that access and their account's address;
 * - the data-processing agreement's draft no longer says the step that tells
 *   a controller is the one for a high risk, while step 5 still tells a
 *   business tester, the controller.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8');

/** Markdown as a reader meets it: no HTML comments, one space between words. */
const prose = (markdown: string): string => markdown.replace(/<!--[\s\S]*?-->/g, ' ').replace(/\s+/g, ' ');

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

describe('the breach procedure tells a tester what the privacy policy promises (the owner, 2026-12-19)', () => {
  /** The promise, as each language of the privacy policy makes it (§11, *If a breach happens*). */
  const PROMISE = {
    en: 'If a breach of security affects your personal data, we report it to the Autoriteit Persoonsgegevens where the law requires that, and we tell you.',
    nl: 'Raakt een beveiligingsincident uw persoonsgegevens, dan melden we dat aan de Autoriteit Persoonsgegevens waar de wet dat vereist, en melden we het u.',
  } as const;
  const procedure = read('docs/breach-procedure.md');
  const tell = section(procedure, '5. Tell the testers');
  const assess = section(procedure, '3. Assess');

  it('the privacy policy still promises to tell every person a breach affects, in both languages', () => {
    expect(prose(read('site/legal/privacy.md')), 'site/legal/privacy.md changed its promise: read step 5 again').toContain(PROMISE.en);
    expect(prose(read('site/legal/privacy.nl.md')), 'site/legal/privacy.nl.md changed its promise: read step 5 again').toContain(PROMISE.nl);
  });

  it('step 5 quotes the promise and tells every tester whose data a breach affects, whatever the risk', () => {
    expect(tell, 'docs/breach-procedure.md has no section "5. Tell the testers"').not.toBe('');
    expect(tell).toContain(PROMISE.en);
    expect(tell).toMatch(/Tell each tester whose personal data the breach affects/);
    expect(tell).toMatch(/whatever the risk/);
  });

  it('step 5 keeps Art. 34 as the floor, not as the rule it follows', () => {
    expect(tell).toMatch(/Art\. 34/);
    expect(tell).toMatch(/That is the floor/);
    expect(tell, 'step 5 opens on the high-risk test again').not.toMatch(/^ ## 5\. Tell the testers When the breach is likely to result in a high risk/);
  });

  it('step 3 does not send only a high risk to step 5', () => {
    expect(assess, 'docs/breach-procedure.md has no section "3. Assess"').not.toBe('');
    expect(assess).not.toMatch(/A high risk: you also tell the testers/);
    expect(assess).toMatch(/\(step 5\)/);
  });

  it('step 5 tells a family member who gave access on a grant link, whose access and address Ownpace holds', () => {
    expect(
      prose(read('site/legal/privacy.md')),
      'site/legal/privacy.md §4.6 no longer says what is kept of a family member: read step 5 again',
    ).toContain('We keep that access (encrypted, §4.1), the address of their account');
    expect(tell).toMatch(/A family member who gave access on a grant link is told too/);
    expect(tell).toMatch(/privacy §4\.6/);
  });

  it("the DPA's draft no longer says the step that tells a controller is the one for a high risk", () => {
    expect(tell, 'step 5 no longer tells a business tester, the controller').toMatch(/A business tester under the data-processing agreement is the controller/);
    expect(prose(read('site/legal/dpa.md'))).not.toMatch(/the step that tells a controller is the one for a high risk/);
  });
});
