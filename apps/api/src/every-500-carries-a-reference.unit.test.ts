// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * Every 500 the API can answer with goes through `serverFault` (workplan 0081).
 *
 * 0079 converted the eleven routes that leaked `String(error)` and left
 * forty-three others answering `{ error: 'Internal server error', message:
 * 'Failed to list mappings' }`. That body is safe — it leaks nothing — and it
 * is still the wrong answer, for the reason 0068 T10c gave: it hands the person
 * in front of the screen no way to reach the stack. Reference `e133a809` is the
 * only reason the create-route 500 was diagnosed rather than guessed at, and it
 * existed because *that one route* had been fixed by hand.
 *
 * **This is a test rather than a grep because a grep is what failed.** 0079's
 * own verification was `grep -v test`, which filters LINES, not files — and the
 * one line it should have caught reads `error: 'test_failed'`, so the finding
 * hid inside the filter meant to exclude test files. The count looked right.
 * A check that only runs when somebody remembers to run it, written freshly
 * each time, is a check that can be written wrong each time; this one runs on
 * every push and states its allow-list out loud.
 *
 * The allow-list is the honest part. Three 500s are NOT faults with a reference:
 * they are configuration refusals whose message *is* the fix, and wrapping them
 * in "something went wrong on our side" would destroy the only actionable words
 * they carry. They are named here so that adding a fourth is a deliberate edit
 * to this file rather than a silent drift back.
 *
 * ONE PATH FOR A 500 SINCE WORKPLAN 0182 T3 (its last group, 5b). A fault
 * answers the shape a refusal does, `error` a code and `message` its sentence,
 * through the writer's 500 case (`writeFault` in `write-refusal.ts`), which
 * only `server-fault.ts` calls (`every-refusal-goes-through-the-writer` holds
 * that): `serverFault`, with a reference, and `configurationFault`, with the
 * sentence that is the fix and none. So a `status(500)` anywhere else is a
 * hand-rolled 500, whatever its file, and every `configurationFault` call is
 * one of the three below, by its marker.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const SRC = join(__dirname);

/**
 * Sites that answer 500 without a reference, on purpose.
 *
 * Each entry is a source line that must still be present verbatim. If one is
 * reworded the test fails and the exception gets re-decided, rather than the
 * allow-list quietly covering something new.
 */
const DELIBERATE: ReadonlyArray<{ file: string; marker: string; why: string }> = [
  {
    file: 'middleware/auth.ts',
    marker: "configurationFault(res, 'auth_not_configured', error.message)",
    why:
      "AuthNotConfiguredError's message names the environment variable the operator " +
      'has to set. That sentence is the fix, and a reference id replaces it with nothing. ' +
      "Its `error` said 'Server Configuration Error' until 0182 T3.",
  },
  {
    file: 'routes/billing/index.ts',
    marker: "configurationFault(res, 'payments_not_set_up', 'Mollie API key not configured')",
    why:
      '"Mollie API key not configured" is the same shape: an operator-facing ' +
      "configuration answer, not a bug to be looked up in a log. Its `error` said 'Configuration error' " +
      "until 0182 T3; the code is the webhook's for the same fact.",
  },
  {
    file: 'routes/billing/index.ts',
    marker: "configurationFault(res, 'vies_requester_misconfigured', error.message)",
    why:
      'Half a VIES requester pair (VIES_REQUESTER_MEMBER_STATE and VIES_REQUESTER_VAT_NUMBER, ' +
      'set together or not at all): the message names both variables, the same shape again. ' +
      'Covered by its file until 0182 T3 named it.',
  },
];

/** The writer, whose 500 case is the one line here that writes a 500 itself. */
const THE_FAULT_PATH = 'write-refusal.ts';

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      out.push(...sourceFiles(full));
      continue;
    }
    // Exclude by PATH, not by whether the word "test" appears on a line —
    // which is the mistake this whole file exists to make unrepeatable.
    if (!/\.tsx?$/.test(name)) continue;
    if (/\.(test|spec)\.tsx?$/.test(name)) continue;
    out.push(full);
  }
  return out;
}

/** Every `res.status(500)` in the API source, as `relative path` + line. */
function five_hundreds(): Array<{ file: string; line: number; text: string }> {
  const found: Array<{ file: string; line: number; text: string }> = [];
  for (const full of sourceFiles(SRC)) {
    if (relative(SRC, full) === THE_FAULT_PATH) continue;
    const lines = readFileSync(full, 'utf8').split('\n');
    lines.forEach((text, i) => {
      if (text.includes('status(500)')) {
        found.push({ file: relative(SRC, full), line: i + 1, text: text.trim() });
      }
    });
  }
  return found;
}

describe('every 500 carries a reference', () => {
  it('has no hand-rolled 500 outside the fault path, in any file', () => {
    // `server-fault.ts` and the three files below write none themselves any
    // more: each 500 is said through the writer's 500 case (0182 T3).
    const stray = five_hundreds();
    // Named, not counted: a bare count tells the next person nothing about
    // which route stopped being diagnosable.
    expect(stray.map((f) => `${f.file}:${f.line} ${f.text}`)).toEqual([]);
  });

  it('writes the one 500 of the fault path, and only there', () => {
    const lines = readFileSync(join(SRC, THE_FAULT_PATH), 'utf8')
      .split('\n')
      .filter((text) => text.includes('status(500)'));
    expect(lines.map((t) => t.trim())).toEqual(['res.status(500).json(body);']);
  });

  it('still contains each deliberate exception, worded as it was decided', () => {
    for (const { file, marker, why } of DELIBERATE) {
      const source = readFileSync(join(SRC, file), 'utf8');
      expect(source, `${file} no longer contains the allow-listed 500 (${why})`).toContain(marker);
    }
  });

  it('names every 500 said without a reference: each configurationFault call is one of them', () => {
    // A fourth is a deliberate edit here, as before 0182 T3, when the three
    // were found by their own `status(500)`.
    const calls = sourceFiles(SRC)
      .filter((full) => relative(SRC, full) !== 'server-fault.ts')
      .flatMap((full) => {
        const lines = readFileSync(full, 'utf8').split('\n');
        return lines.flatMap((text, i) =>
          text.includes('configurationFault(') ? [`${relative(SRC, full)}: ${text.trim()} (line ${i + 1})`] : [],
        );
      });
    const named = calls.filter((call) => DELIBERATE.some((d) => call.startsWith(`${d.file}: `) && call.includes(d.marker)));
    expect(calls.filter((call) => !named.includes(call)), 'a 500 without a reference that nobody named').toEqual([]);
    expect(named).toHaveLength(DELIBERATE.length);
  });

  it('gives each operating queue its own code, not one shared operating_failed', () => {
    // Owner decision, workplan 0081 T6. These twenty-eight routes serve seven
    // different queues; one shared code puts a caller back where this workplan
    // started — a fault it cannot tell apart from a different fault. Pinned
    // because the way this regresses is a copy-pasted catch block, which no
    // amount of care at review time reliably catches. (Twentieth and
    // twenty-first: the sharing queue's one-go press and its fallback
    // announcement — 0104 T1/T3. Twenty-second: starting a confirmation pass,
    // 0117 T2 slice 7 — its own code because a confirmation that would not
    // start is a different conversation from a verification that would not.
    // Twenty-third and twenty-fourth: reading D10's confirmed list and
    // exporting it, 0117 T2 slice 8 — separate for the same reason, since a
    // list that cannot be read and a download that died halfway send somebody
    // to two different places. Twenty-fifth: one decision over a GROUP of
    // failures, 2026-09-12 — its own code because that press does two writes,
    // the ledger's and the cursor clear, and "which half failed" is the first
    // question anybody will ask about it. Twenty-sixth: the FOLDER press,
    // 2026-09-19 — its own code beside the one-go press because the two are
    // different decisions about blast radius, and a fault in one says nothing
    // about the other: the folder press also runs a confirm-first gate the
    // one-go press has never had. Twenty-seventh and twenty-eighth: many left
    // as they are with one press, 0164 T6, on Deletions and on Moves. They have
    // codes of their own beside the row's *keep*, because a piece of five
    // hundred that did not land is another question than one row.
    // Twenty-ninth to thirty-first: the old copies of all files that moved,
    // 0058 T31, which are how far they are, the order for them, and its end.)
    const source = readFileSync(join(SRC, 'routes/migrations/operating-routes.ts'), 'utf8');
    const codes = [...source.matchAll(/serverError\(res, '([a-z_]+)',/g)].flatMap((m) =>
      m[1] ? [m[1]] : [],
    );
    expect(codes.length).toBe(31);
    // Named, not counted: a Set-size comparison would report "18 !== 19" and
    // leave the next person to find WHICH two collided.
    const seen = new Set<string>();
    const collisions = codes.filter((c) => (seen.has(c) ? true : (seen.add(c), false)));
    expect(collisions).toEqual([]);
  });

  it('reaches the routes it claims to — the sweep is not silently empty', () => {
    // A file walk that finds nothing would pass the first test perfectly.
    const files = sourceFiles(SRC).map((f) => relative(SRC, f));
    expect(files).toContain('routes/migrations/index.ts');
    expect(files).toContain('routes/billing/index.ts');
    expect(files.length).toBeGreaterThan(20);
    // And it must exclude test files by path, including the one whose own
    // content would have slipped through a line filter.
    expect(files.some((f) => f.endsWith('.test.ts'))).toBe(false);
  });
});
