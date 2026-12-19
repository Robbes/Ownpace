// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A GIVER NAMED WHERE THE CODE IS TYPED (workplan 0177 §12, T9; the owner,
 * 2026-12-06: *"4 yes"*).
 *
 * Since T9 the door of a code (`apps/web/src/pages/CodeDoor.tsx`) names the
 * member who made it under *Sender*, and the yes mail names them too
 * (`packages/shared/src/notifications.ts`). The name is the one a member keeps
 * for the people they send something to (0176 T3, `tenant_member.display_name`),
 * read by managed migration 0072's one function
 * (`packages/managed/migrations/0072_who_sent_the_code.sql`) for the code a
 * session holds, while it is unused.
 *
 * What a recipient sees of the giver changed, so the privacy text says so, in
 * both languages, in §4.4's *Gifts* (`site/legal/privacy.md`,
 * `site/legal/privacy.nl.md`), under 1.0, edited in place. Since 2026-12-19
 * that paragraph is *Recommendations* / *Aanbevelingen*, and §5's row *A
 * recommendation*, in the words workplan 0177 T7 drafted (the owner, *"D: yes
 * and now"*; `four-changes-that-waited-for-the-lawyer.unit.test.ts`). The
 * giver's name stays in both. This holds:
 *
 *   - each text says that whoever types the code sees the giver's name, if
 *     the giver gave one, on that page and in the email that lets them in;
 *   - §5's row for a recommendation gives that as a purpose;
 *   - the function answers the name and nothing else of the member: no
 *     address and no number, so the text has nothing more to say.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');

/**
 * The text without its HTML comments, found by scanning rather than by a regular expression that
 * CodeQL reads as an incomplete HTML sanitizer: nothing is sanitized here, the files are our own. A
 * comment ends at the first `-->` after its `<!--`, as in Markdown, and one left open runs to the end.
 */
function withoutComments(text: string): string {
  let out = '';
  let at = 0;
  for (let open = text.indexOf('<!--'); open !== -1; open = text.indexOf('<!--', at)) {
    out += text.slice(at, open);
    const close = text.indexOf('-->', open + 4);
    if (close === -1) return out;
    at = close + 3;
  }
  return out + text.slice(at);
}

/** A paragraph of the policy, by its bold lead, outside HTML comments, white space collapsed. */
function paragraph(file: string, lead: string): string {
  const text = withoutComments(read(file));
  const start = text.indexOf(`**${lead}.**`);
  expect(start, `${file}: no paragraph led by ${lead}`).toBeGreaterThan(-1);
  const end = text.indexOf('\n\n', start);
  return text.slice(start, end === -1 ? undefined : end).replace(/\s+/g, ' ');
}

describe('the privacy text says who sees the giver’s name (§4.4)', () => {
  it('in English', () => {
    expect(paragraph('site/legal/privacy.md', 'Recommendations')).toContain(
      'If the giver gave us their name, whoever types the code sees it on that page, and in the email that lets them in.',
    );
  });

  it('in Dutch', () => {
    expect(paragraph('site/legal/privacy.nl.md', 'Aanbevelingen')).toContain(
      'Heeft de gever ons een naam gegeven, dan ziet wie de code typt die naam op die pagina, en in de e-mail waarmee die wordt toegelaten.',
    );
  });
});

describe('§5 gives the purpose (the row for a recommendation)', () => {
  it.each([
    ['site/legal/privacy.md', "| A recommendation (§4.4) | Letting a member recommend someone, letting that person in, recognising their request as the member's recommendation, and showing whoever types the code the giver's name, if they gave one |"],
    ['site/legal/privacy.nl.md', '| Een aanbeveling (§4.4) | Een lid iemand laten aanbevelen, die persoon toelaten, een aanvraag als die aanbeveling herkennen, en wie de code typt de naam van de gever tonen, als die er een gaf |'],
  ])('%s', (file, row) => {
    expect(withoutComments(read(file))).toContain(row);
  });
});

describe('the function answers the name, and nothing else of the member', () => {
  it('selects display_name alone from the member, for the session’s own unused code', () => {
    const sql = read('packages/managed/migrations/0072_who_sent_the_code.sql').replace(/--.*$/gm, '');
    const body = sql.slice(sql.indexOf('AS $$'), sql.lastIndexOf('$$'));
    expect(body).toMatch(/SELECT\s+m\.display_name\s+FROM/);
    expect(body).not.toMatch(/\bm\.(email|phone|role|status)\b/);
    expect(body).toContain("current_setting('app.current_gift', true)");
    expect(body).toMatch(/redeemed_at IS NULL[\s\S]*revoked_at IS NULL[\s\S]*expires_at > now\(\)/);
  });
});
