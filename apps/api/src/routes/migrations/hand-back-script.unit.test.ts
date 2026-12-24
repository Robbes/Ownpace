// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * WHAT A CALLBACK PAGE'S SCRIPT DOES, run as a browser runs it (workplan 0163
 * §4.3). The pages' own tests hold what they hand back; this holds the script
 * three of them share: whom it tells, when the window closes, and that no value
 * ends the block it stands in.
 */

import { describe, expect, it } from 'vitest';
import { runInNewContext } from 'node:vm';
import { handBackScript } from './hand-back-script.ts';

const APP = 'https://app.example.eu';
const SLY = '</script><script>alert(1)</script><!-- \u2028 "quoted" \\';

/** What the block holds between its two tags, or the test ends here. */
const codeOf = (block: string) => /^<script>([\s\S]*)<\/script>$/.exec(block)![1]!;

/** The block's own code, run in a window with a page behind it, or with none. */
function run(block: string, behind = true) {
  const told: unknown[] = [];
  let closed = 0;
  const paragraph = { textContent: 'as the page was drawn' };
  runInNewContext(codeOf(block), {
    window: {
      opener: behind ? { postMessage: (payload: unknown, target: unknown) => void told.push(structuredClone([payload, target])) } : null,
      close: () => void (closed += 1),
    },
    document: { querySelector: (what: string) => (what === 'p' ? paragraph : null) },
  });
  return { told, closed, said: paragraph.textContent };
}

describe('the script a callback page hands its result back with', () => {
  it('tells the page behind the window, at this app’s own address only, and stays open to be read', () => {
    const payload = { type: 'ownpace-google-consent', state: 's1', connectionId: undefined, refused: { message: SLY } };
    const { told, closed, said } = run(handBackScript(payload, APP));
    expect(told).toEqual([[{ type: 'ownpace-google-consent', state: 's1', refused: { message: SLY } }, APP]]);
    expect(closed).toBe(0);
    expect(said).toBe('as the page was drawn');
  });

  it('closes once it has handed over, where it is told what to say without a page behind it', () => {
    const { told, closed, said } = run(handBackScript({ type: 't' }, APP, 'Nobody opened this window.'));
    expect(told).toEqual([[{ type: 't' }, APP]]);
    expect(closed).toBe(1);
    expect(said).toBe('as the page was drawn');
  });

  it('without a page behind it, says so and stays, or is silent where the page has said it already', () => {
    expect(run(handBackScript({ type: 't' }, APP, SLY), false)).toEqual({ told: [], closed: 0, said: SLY });
    expect(run(handBackScript({ type: 't' }, APP), false)).toEqual({ told: [], closed: 0, said: 'as the page was drawn' });
  });

  it('no value ends the block, or opens another', () => {
    const block = handBackScript({ [SLY]: SLY }, SLY, SLY);
    expect(codeOf(block)).not.toContain('<');
    expect(run(block).told).toEqual([[{ [SLY]: SLY }, SLY]]);
  });
});
