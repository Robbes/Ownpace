// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * NOTICE carries the one restriction this project places on an otherwise
 * permissive licence (ADR-0040), so it gets a guard.
 *
 * Apache-2.0 §6 grants no trade-mark rights, which makes the mark the only
 * protection the licence leaves us — ADR-0039 calls it the mission-compatible
 * moat, because a fork may run every line and still may not trade under our
 * name. A NOTICE that quietly lost that paragraph would surrender it silently,
 * and NOTICE is a file people edit for unrelated reasons (a new bundled
 * dependency, a copyright year). Nothing else in the suite reads this file.
 *
 * Since 2026-12-23 the mark is registered (ADR-0040's amendment of that day).
 * Until then this file held that NOTICE claimed no registration. It now holds
 * the other side: NOTICE, TRADEMARK.md and the README mark the name with ® and
 * no longer with ™, and NOTICE and TRADEMARK.md keep the application number the
 * register finds the mark by. The site's footer has its own guard
 * (`site/a-footer-that-names-the-company.unit.test.ts`).
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const notice = readFileSync(join(REPO_ROOT, 'NOTICE'), 'utf8');
const policy = readFileSync(join(REPO_ROOT, 'TRADEMARK.md'), 'utf8');
const readme = readFileSync(join(REPO_ROOT, 'README.md'), 'utf8');

describe('NOTICE asserts the trade mark', () => {
  it('names the mark and its owner', () => {
    expect(notice).toContain('"Ownpace"® is a registered trademark of');
  });

  it('names the same owner as TRADEMARK.md (ADR-0040, the owner 2026-10-03)', () => {
    // NOTICE travels with every redistribution (Apache-2.0 §4(d)), so a stale
    // owner here spreads into every copy. It still said "the Ownpace project
    // maintainers" five weeks after the mark was filed in Archico B.V.'s name.
    // The copyright stays with The Ownpace authors; only the mark has an owner.
    const owner = policy.match(/is a registered trademark of \*\*([^*]+)\*\*/)?.[1];
    expect(owner, 'TRADEMARK.md no longer names the owner of the mark in bold').toBeDefined();
    expect(notice).toContain(`is a registered trademark of ${owner}`);
    expect(notice).toContain('Copyright 2026 The Ownpace authors');
  });

  it('cites Apache-2.0 §6 rather than merely asserting', () => {
    // The assertion without its basis reads as a preference. The licence
    // section is WHY the claim survives an otherwise permissive grant.
    expect(notice).toMatch(/Apache License, Version 2\.0[\s\S]{0,120}section 6/);
  });

  it('permits nominative use and forking explicitly', () => {
    // A trade-mark claim that does not say what IS allowed reads as a
    // restriction on the code, which would contradict ADR-0001 and scare off
    // exactly the MSPs ADR-0039 identifies as the mission's multiplier.
    expect(notice).toMatch(/No permission is needed to/);
    expect(notice).toMatch(/fork of Ownpace/);
  });

  it('states what needs permission, so the boundary is not guesswork', () => {
    expect(notice).toMatch(/Written permission is needed to/);
  });

  it('still disclaims third-party marks — the assertion did not displace it', () => {
    // The new section was inserted directly above this one; an edit that
    // replaced rather than preceded it would drop Microsoft's disclaimer.
    expect(notice).toContain('trademarks of Microsoft Corporation');
    expect(notice.indexOf('"Ownpace"® is a registered trademark'))
      .toBeLessThan(notice.indexOf('trademarks of Microsoft Corporation'));
  });

  it('says the mark is registered, and keeps the number the register finds it by', () => {
    // Filed 2026-08-30 as application 1556706 and registered since (ADR-0040,
    // amendment 2026-12-23). Neither file says where (the owner, 2026-12-23:
    // "leave out the Benelux mention"); the number is how a reader checks it.
    for (const [file, text] of [
      ['NOTICE', notice],
      ['TRADEMARK.md', policy],
    ] as const) {
      expect(text, `${file} does not say the mark is registered`).toMatch(/registered trademark of/);
      expect(text, `${file} lost the application number`).toMatch(/application\s+1556706\b/);
    }
  });

  it('marks the name with ®, and no longer with ™', () => {
    // ™ was right for an application; next to a registration it undersells it,
    // and two signs for one name read as two claims.
    const files: ReadonlyArray<readonly [string, string]> = [
      ['NOTICE', notice],
      ['TRADEMARK.md', policy],
      ['README.md', readme],
    ];
    for (const [file, text] of files) {
      expect(text, `${file} no longer marks the name with ®`).toMatch(/Ownpace"?®/);
      expect(text, `${file} still marks the name with ™`).not.toContain('™');
    }
  });
});
