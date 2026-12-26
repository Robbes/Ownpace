// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A YES GIVEN TO OTHER WORDS (workplan 0188 §5.2, §6.1, §12.6; ADR-0056).
 *
 * Before anything is read for the list of who writes to a mailbox, a person
 * says yes on a screen that carries the notice, and the row keeps which
 * notice that was (`correspondent_list.notice`). The rule is written beside
 * the constant, in the dictionary and in the workplan: *a change of what
 * those lines say is a new value of the notice.* Nothing held it. The words
 * are the web app's (`whoWrites.yes.*`) and the value is the shared
 * contract's (`CORRESPONDENT_NOTICE`, `CORRESPONDENT_ACCOUNT_NOTICE`), two
 * files apart, so a sentence could be reworded under the value it was
 * written for, and every yes after that would name a notice whose words it
 * never saw.
 *
 * So the words of each yes, in both languages and as both editions say them,
 * are pinned here by a digest under the value of their notice. Words that
 * change fail this until the notice has a new value and the new words are
 * pinned under it; a new value with no words pinned fails too.
 *
 * WHAT A YES'S WORDS ARE: every line of the notice with its label, the
 * member's own word that the mailbox is theirs (an account's), the lead to
 * the privacy policy beside the yes, and the button that is the yes. Not
 * *Not now*, and not the word before a refusal: neither is said yes to.
 * Every key under `whoWrites.yes.` is one or the other, so a line added to
 * the screen is a line this reads.
 *
 * Shown to fail on 2026-12-26, the day the review of the list rewrote both
 * yeses and gave both notices a new value: with one word of
 * `whoWrites.yes.sees` changed in the dictionary and the notices left as
 * they were, the first two cases failed, each naming the new words.
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { CORRESPONDENT_ACCOUNT_NOTICE, CORRESPONDENT_NOTICE } from '@openmig/shared';
import { STRINGS, type StringKey } from './strings.ts';

/** The lines both yeses share, in the order the screen says them. */
const LINES = [
  'whoWrites.yes.read.label',
  'whoWrites.yes.read',
  'whoWrites.yes.kept.label',
  'whoWrites.yes.kept',
  'whoWrites.yes.sees.label',
  // On managed, and on the appliance, where nobody signs in.
  'whoWrites.yes.sees',
  'whoWrites.yes.sees.appliance',
  'whoWrites.yes.sends.label',
  'whoWrites.yes.sends',
  'whoWrites.yes.howLong.label',
] as const satisfies readonly StringKey[];

/** A migration's yes: its own term, the lead to the policy that says it, and its button. */
const A_MIGRATIONS_YES = [
  ...LINES,
  'whoWrites.yes.howLong',
  'whoWrites.yes.policy',
  'whoWrites.yes.button',
] as const satisfies readonly StringKey[];

/** An account's yes: whose mailbox it is, first; its own term; and its button. */
const AN_ACCOUNTS_YES = [
  'whoWrites.yes.yours',
  ...LINES,
  'whoWrites.yes.howLong.account',
  'whoWrites.yes.button.account',
] as const satisfies readonly StringKey[];

/** Under `whoWrites.yes.`, and no part of what is said yes to. */
const NOT_SAID_YES_TO: readonly StringKey[] = ['whoWrites.yes.notNow', 'whoWrites.yes.failed'];

/** How much of a digest names a notice's words where a person reads it. */
const NAMED_BY = 16;

/** The words of a yes, in both languages, as one digest. */
function wordsOf(keys: readonly StringKey[]): string {
  const said = keys.map((key) => [key, STRINGS.en[key], STRINGS.nl[key]]);
  return createHash('sha256').update(JSON.stringify(said)).digest('hex').slice(0, NAMED_BY);
}

/**
 * THE WORDS EACH NOTICE NAMES, by the start of their digest. A notice whose
 * words changed gets a new value in `packages/shared/src/correspondent-list.ts`,
 * a line in that constant's history, and its entry here; the pull request
 * says that the words of a yes changed, and lists them for the owner.
 */
const WORDS: Readonly<Record<string, string>> = {
  // Five labelled lines in the order of the privacy policy's §4.7 (the review of 2026-12-26).
  '2026-12-26b': '33980913d372d770',
  '2026-12-26b-account': '7d8bc8976dbb52c4',
};

const moved = (notice: string, words: string): string =>
  `The words of this yes are ${words}, and the notice ${notice} names ${WORDS[notice] ?? 'none'}. A change of what a yes says ` +
  'is a new notice: give the constant in packages/shared/src/correspondent-list.ts a new value, pin these words under it ' +
  'here, and say in the pull request that the words of a yes changed.';

describe('the words of a yes are the ones its notice names', () => {
  it("holds a migration's yes to its notice", () => {
    const words = wordsOf(A_MIGRATIONS_YES);
    expect(WORDS[CORRESPONDENT_NOTICE], moved(CORRESPONDENT_NOTICE, words)).toBe(words);
  });

  it("holds an account's yes to its notice", () => {
    const words = wordsOf(AN_ACCOUNTS_YES);
    expect(WORDS[CORRESPONDENT_ACCOUNT_NOTICE], moved(CORRESPONDENT_ACCOUNT_NOTICE, words)).toBe(words);
  });

  it('has two notices of two names, since an account’s yes says more', () => {
    expect(CORRESPONDENT_ACCOUNT_NOTICE).not.toBe(CORRESPONDENT_NOTICE);
    expect(wordsOf(AN_ACCOUNTS_YES)).not.toBe(wordsOf(A_MIGRATIONS_YES));
  });

  it('reads every line of the yes screen: a key under whoWrites.yes. is said yes to, or named as not', () => {
    const read = new Set<string>([...A_MIGRATIONS_YES, ...AN_ACCOUNTS_YES, ...NOT_SAID_YES_TO]);
    const under = Object.keys(STRINGS.en).filter((key) => key.startsWith('whoWrites.yes.'));
    expect(under.filter((key) => !read.has(key))).toEqual([]);
    // And names no key the dictionary does not have.
    expect([...read].filter((key) => !under.includes(key))).toEqual([]);
  });

  it('fails on a word that changed under the same notice', () => {
    const before = wordsOf(A_MIGRATIONS_YES);
    const en = STRINGS.en as Record<string, string>;
    const was = en['whoWrites.yes.sees']!;
    try {
      en['whoWrites.yes.sees'] = 'only you, and our support.';
      expect(wordsOf(A_MIGRATIONS_YES)).not.toBe(before);
      expect(moved(CORRESPONDENT_NOTICE, wordsOf(A_MIGRATIONS_YES))).toMatch(/is a new notice/);
    } finally {
      en['whoWrites.yes.sees'] = was;
    }
    expect(wordsOf(A_MIGRATIONS_YES)).toBe(before);
  });
});
