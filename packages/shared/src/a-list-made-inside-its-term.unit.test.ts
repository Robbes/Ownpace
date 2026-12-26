// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHEN A LIST OF WHO WRITES CAN BE MADE (workplan 0188 §5.1, §8.4; §11 A21,
 * A22; ADR-0056 and its amendment log).
 *
 * Two rules, both of 2026-12-26, and both from the owner's first reading on
 * the OTA stack.
 *
 * NOT AFTER ITS 90 DAYS. A list is deleted at the latest 90 days after its
 * mailbox's mail migration finished (§10 D7; the privacy policy's §4.7), by
 * the nightly clean-up. Until that day the doors did not ask: a yes given on
 * day 100 made a list that was kept past its term until the next night, and
 * then gone under the person's hands. `listTermOver` is the one rule the yes,
 * the scan and the list's own answer read, counted from the day the clean-up
 * counts from.
 *
 * AND NOT ONLY AFTER THE FIRST COPY. A reading used to wait for the first
 * copy of the mailbox's mail. The owner met that wait and asked: *"Why can it
 * not read it before a migration?? Maybe one likes to cleanup first?"* So
 * nothing here knows of a first copy any more, and a case holds that the
 * rule takes no such fact.
 */
import { describe, expect, it } from 'vitest';
import {
  CORRESPONDENT_LIST_KEPT_DAYS,
  NO_MAIL_HERE,
  TERM_OVER,
  listTermOver,
  scanMayStart,
  termOver,
  whyNoReadingNow,
} from './correspondent-list.ts';

const NOW = new Date('2026-12-26T12:00:00.000Z');
const DAY = 24 * 60 * 60 * 1000;
const finished = (daysAgo: number, less = 0): Date => new Date(NOW.getTime() - daysAgo * DAY + less);

describe('the 90 days after the mail migration finished', () => {
  it('are 90, the number the privacy policy names', () => {
    expect(CORRESPONDENT_LIST_KEPT_DAYS).toBe(90);
  });

  it('are not over on the ninetieth day, and are over from the moment after it', () => {
    expect(listTermOver({ mailMigrationEndedAt: finished(89) }, NOW)).toBe(false);
    expect(listTermOver({ mailMigrationEndedAt: finished(90) }, NOW)).toBe(false);
    expect(listTermOver({ mailMigrationEndedAt: finished(90, -1) }, NOW)).toBe(true);
    expect(listTermOver({ mailMigrationEndedAt: finished(91) }, NOW)).toBe(true);
  });

  it('have not begun while the mail migration has not finished, however long it has run', () => {
    expect(listTermOver({ mailMigrationEndedAt: null }, NOW)).toBe(false);
    expect(listTermOver({ mailMigrationEndedAt: null }, new Date(NOW.getTime() + 1000 * DAY))).toBe(false);
  });

  it('are not over for a mailbox whose end lies ahead of this clock', () => {
    expect(listTermOver({ mailMigrationEndedAt: new Date(NOW.getTime() + DAY) }, NOW)).toBe(false);
  });
});

describe('why no reading can start now', () => {
  it('is nothing inside the term, and the term once it is over', () => {
    expect(whyNoReadingNow({ mailMigrationEndedAt: null }, NOW)).toBeNull();
    expect(whyNoReadingNow({ mailMigrationEndedAt: finished(30) }, NOW)).toBeNull();
    expect(whyNoReadingNow({ mailMigrationEndedAt: finished(91) }, NOW)).toBe(TERM_OVER);
  });

  it('is said by the doors in the same code, in English and in Dutch', () => {
    const refusal = scanMayStart({ copiesMail: true, mailMigrationEndedAt: finished(91) }, NOW);
    expect(refusal).toEqual(termOver());
    expect(refusal?.error).toBe('term_over');
    expect(refusal?.message).toBe("This mailbox's mail migration finished more than 90 days ago, so a list can no longer be made for it.");
    expect(refusal?.messageNl).toBe(
      'De mailmigratie van deze mailbox is meer dan 90 dagen geleden afgerond. Daarom kan er geen lijst meer voor worden gemaakt.',
    );
  });
});

describe('a reading may start', () => {
  it('for a mailbox that copies mail and is inside its term, whatever its first copy came to', () => {
    // No fact of a first copy is asked: the rule takes the mail and the term, and nothing else.
    expect(scanMayStart({ copiesMail: true, mailMigrationEndedAt: null }, NOW)).toBeNull();
    expect(scanMayStart({ copiesMail: true, mailMigrationEndedAt: finished(89) }, NOW)).toBeNull();
    expect(scanMayStart.length).toBe(2);
  });

  it('not where the migration copies no mail, which is said before the term', () => {
    expect(scanMayStart({ copiesMail: false, mailMigrationEndedAt: null }, NOW)?.error).toBe(NO_MAIL_HERE);
    expect(scanMayStart({ copiesMail: false, mailMigrationEndedAt: finished(91) }, NOW)?.error).toBe(NO_MAIL_HERE);
  });
});
