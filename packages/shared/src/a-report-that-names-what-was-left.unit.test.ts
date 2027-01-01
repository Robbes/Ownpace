// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A REPORT THAT NAMES WHAT WAS NOT COPIED, AND SAYS WHY (2026-12-30).
 *
 * The mail of a finished migration says of what was not copied: *"The report
 * says which ones, and why."* The report said neither of an item somebody had
 * left behind: it counted it, and the item was on no other list any more. The
 * person who has to fetch it by hand could not see what to fetch. So:
 *
 *  1. it names each such item with its folder, under the reason, in both of
 *     the report's languages, and the document that is handed over does too;
 *  2. every reason has words of its own, which say what happened and give no
 *     order: nothing is left to press in a report;
 *  3. where the reason is not known, what was recorded stands beside the item;
 *  4. a long list says how many more there are, and where they are named;
 *  5. of an account the person connected themselves it says why and how many,
 *     and gives nothing of theirs away (ADR-0035 decision 5);
 *  6. while a migration runs, only what a decision left behind: what still
 *     fails has a page of its own. Once it is finished, that too;
 *  7. a name reads as a name in the document, whatever signs it holds.
 */

import { describe, expect, it } from 'vitest';
import {
  buildCompletionReport,
  FAILURE_CATEGORIES,
  NAMED_PER_REASON,
  arrivedAndNot,
  notCopiedStatuses,
  renderCompletionReportMarkdown,
  WHY_NOT_COPIED,
  type CompletionReportInputs,
  type ItemFailure,
  type NotCopied,
} from './index.ts';

const item = (displayName: string | undefined, collection?: string, lastError = 'refused'): ItemFailure => ({
  domain: 'file',
  naturalKeyHash: `hash of ${displayName ?? collection ?? 'nothing'}`,
  attempts: 1,
  lastError,
  needsDecision: true,
  ...(displayName === undefined ? {} : { displayName }),
  ...(collection === undefined ? {} : { collection }),
});

const group = (over: Partial<NotCopied> = {}): NotCopied => ({
  domain: 'file',
  category: 'too_large',
  count: 1,
  items: [item('trip.mp4', 'Videos/2019')],
  ...over,
});

const report = (notCopied: ReadonlyArray<NotCopied> | undefined, over: Partial<CompletionReportInputs> = {}) =>
  buildCompletionReport({
    mappingId: 'map-1',
    sourceType: 'dropbox',
    targetType: 'nextcloud',
    lifecycle: 'done',
    generatedAt: '2026-12-30T12:00:00.000Z',
    domains: [
      { domain: 'file', state: 'completed', itemsSynced: 100, itemsFailed: 0, bytesTransferred: 1, itemsRetrying: 0, itemsNeedingDecision: 0 },
    ],
    moves: [],
    deletions: [],
    failures: [],
    ...(notCopied === undefined ? {} : { notCopied }),
    ...over,
  });

/** The part of the document under that heading. */
const section = (markdown: string): string => /\n## What was not copied\n([\s\S]*?)\n## /.exec(markdown)?.[1] ?? '';

describe('a report that names what was not copied', () => {
  it('each with its folder, under the reason, in both languages and in the document (1)', () => {
    const built = report([group(), group({ category: 'source_refused', count: 2, items: [item('a poll', 'Forms'), item('survey', 'Forms')] })]);
    expect(built.notCopied).toEqual([
      { domain: 'file', category: 'too_large', why: WHY_NOT_COPIED.too_large, count: 1, items: [{ name: 'trip.mp4', place: 'Videos/2019' }] },
      {
        domain: 'file',
        category: 'source_refused',
        why: WHY_NOT_COPIED.source_refused,
        count: 2,
        items: [{ name: 'a poll', place: 'Forms' }, { name: 'survey', place: 'Forms' }],
      },
    ]);
    const said = section(renderCompletionReportMarkdown(built));
    expect(said).toContain('Take what is still needed from the old account by hand.');
    expect(said).toContain('### file: Too large to copy in one go (1)\n\n- trip.mp4, in Videos/2019\n');
    expect(said).toContain('### file: The old provider would not hand this over (2)\n\n- a poll, in Forms\n- survey, in Forms\n');
  });

  it('says nothing where everything came along', () => {
    for (const built of [report(undefined), report([])]) {
      expect(built.notCopied).toBeUndefined();
      expect(renderCompletionReportMarkdown(built)).not.toContain('What was not copied');
    }
  });

  it('has words of its own for every reason, which give no order (2)', () => {
    for (const language of ['en', 'nl'] as const) {
      const all = FAILURE_CATEGORIES.map((category) => WHY_NOT_COPIED[category][language]);
      expect(new Set(all).size, `${language}: two reasons read the same`).toBe(FAILURE_CATEGORIES.length);
      for (const words of all) {
        expect(words, words).toMatch(/^[A-Z].*[^.:;]$/);
        expect(words, words).not.toMatch(/\b(try|press|make room|choose|probeer|druk|maak|kies|opnieuw)\b/i);
      }
    }
  });

  it('puts what was recorded beside an item whose reason is not known, and beside no other (3)', () => {
    const unknown = report([group({ category: 'unknown', items: [item('odd.bin', undefined, 'PUT failed with status 418')] })]);
    expect(unknown.notCopied![0]!.items).toEqual([{ name: 'odd.bin', words: 'PUT failed with status 418' }]);
    expect(section(renderCompletionReportMarkdown(unknown))).toContain('- odd.bin: PUT failed with status 418');
    expect(JSON.stringify(report([group()]).notCopied)).not.toContain('refused');
  });

  it('says how many more there are than it names, and where they are (4)', () => {
    const many = report([group({ count: 1_200, items: [item('a.mp4'), item('b.mp4')] })]);
    expect(section(renderCompletionReportMarkdown(many))).toContain('- b.mp4\n- and 1198 more, which the list of what is confirmed names');
    // An item with neither a name nor a folder names nothing, and is counted all the same.
    const nameless = report([group({ count: 2, items: [item(undefined), item(undefined, 'INBOX/Work')] })]);
    expect(nameless.notCopied![0]).toMatchObject({ count: 2, items: [{ place: 'INBOX/Work' }] });
    expect(section(renderCompletionReportMarkdown(nameless))).toContain('- INBOX/Work\n- and 1 more');
    expect(NAMED_PER_REASON).toBeGreaterThanOrEqual(100);
  });

  it('gives nothing away of an account the person connected themselves (5)', () => {
    const withheld = report(
      [group(), group({ category: 'unknown', count: 3, items: [item('secret.pdf', 'Medical', 'PUT failed for Medical/secret.pdf')] })],
      { withholdNames: true },
    );
    expect(withheld.notCopied).toEqual([
      { domain: 'file', category: 'too_large', why: WHY_NOT_COPIED.too_large, count: 1, items: [], namesWithheld: true },
      { domain: 'file', category: 'unknown', why: WHY_NOT_COPIED.unknown, count: 3, items: [], namesWithheld: true },
    ]);
    const document = renderCompletionReportMarkdown(withheld);
    for (const theirs of ['trip', 'Videos', 'secret', 'Medical']) expect(document + JSON.stringify(withheld)).not.toContain(theirs);
    expect(section(document)).toContain('### file: Too large to copy in one go (1)\n\nWhich ones is not said here. The person connected this account themselves');
    expect(section(document)).not.toContain(' more');
  });

  it('names what still fails only once nothing tries it any more (6)', () => {
    expect(notCopiedStatuses('done')).toEqual(['left_behind', 'name_taken', 'failed']);
    for (const lifecycle of ['active', 'paused', 'cutover', 'continuous']) expect(notCopiedStatuses(lifecycle)).toEqual(['left_behind', 'name_taken']);
  });

  it('counts a file whose name another file has there as not copied, and not as left as it was (8)', () => {
    const line = { domain: 'file' as const, state: 'completed' as const, itemsSynced: 100, itemsFailed: 0, bytesTransferred: 1, itemsRetrying: 0, itemsNeedingDecision: 0, lastActiveAt: '' };
    const built = report([group({ category: 'name_taken', count: 3, items: [item('cv.pdf', 'Documents')] })], { domains: [{ ...line, itemsAdopted: 5 }] });
    expect(built.domains[0]).toMatchObject({ itemsAdopted: 2, itemsNameTaken: 3 });
    expect(built.verdict).toBe('complete_with_items_not_copied');
    expect(arrivedAndNot(built)).toEqual({ arrived: 100, notCopied: 3 });
    const document = renderCompletionReportMarkdown(built);
    expect(document).toContain('### file: The new account has another file with this name, or another version of it (3)\n\n- cv.pdf, in Documents\n');
    expect(document).toContain('| left behind | name taken |');
    expect(document).toMatch(/\| file \|.*\| 2 \| 0 \| 3 \|/);
    // All of what was found there can be that.
    expect(report([group({ category: 'name_taken', count: 3 })], { domains: [{ ...line, itemsAdopted: 3 }] }).domains[0]).not.toHaveProperty('itemsAdopted');
    expect(report([group()], { domains: [line] }).domains[0]).not.toHaveProperty('itemsNameTaken');
  });

  it('reads a name as a name in the document (7)', () => {
    const odd = report([group({ items: [item('# plan *v2* [final]_<b>|`x`\n- not an item', 'A\\B')] })]);
    const lines = section(renderCompletionReportMarkdown(odd)).split('\n').filter((line) => line.startsWith('- '));
    expect(lines).toEqual(['- \\# plan \\*v2\\* \\[final\\]\\_\\<b\\>\\|\\`x\\` - not an item, in A\\\\B']);
  });
});
