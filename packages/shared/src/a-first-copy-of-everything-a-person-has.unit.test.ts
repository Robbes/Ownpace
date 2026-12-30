// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHEN A PERSON'S FIRST COPY IS IN (workplan 0154 T7): every migration of
 * theirs has a data type that counts, and every one that counts has had a pass
 * reach the end. A stopped data type and one waiting to start do not count;
 * a migration with nothing that counts has not arrived, and neither has one of
 * only the last 90 days (2026-12-23): what is older is still at the old address.
 */
import { describe, it, expect } from 'vitest';
import { countFirstCopy, firstCopyOf, type FirstCopyDataType } from './first-copy.ts';

const dt = (domain: FirstCopyDataType['domain'], over: Partial<FirstCopyDataType> = {}): FirstCopyDataType => ({
  domain,
  phase: 'active',
  stopped: false,
  completed: true,
  ...over,
});

describe('a person’s first copy', () => {
  it('is in when every data type of every migration has arrived, and names each once, in order', () => {
    const first = firstCopyOf([
      { dataTypes: [dt('contact'), dt('calendar')] },
      { dataTypes: [dt('email'), dt('calendar')] },
    ]);
    expect(first).toEqual({ complete: true, domains: ['email', 'calendar', 'contact'] });
  });

  it('is not in while one data type of one migration has not arrived', () => {
    const first = firstCopyOf([
      { dataTypes: [dt('email')] },
      { dataTypes: [dt('file', { completed: false })] },
    ]);
    expect(first.complete).toBe(false);
  });

  it('leaves out a data type its owner stopped, or one waiting to start', () => {
    const first = firstCopyOf([
      {
        dataTypes: [
          dt('email'),
          dt('calendar', { stopped: true, completed: false }),
          dt('file', { phase: 'ready', completed: false }),
        ],
      },
    ]);
    expect(first).toEqual({ complete: true, domains: ['email'] });
  });

  it('still counts one that arrived and gave its place back: what was copied is there', () => {
    // It stopped because nobody confirmed it for a year (terms §8; workplan 0189 T21).
    expect(firstCopyOf([{ dataTypes: [dt('email', { phase: 'ready' }), dt('file', { phase: 'ready', completed: false })] }])).toEqual({
      complete: true,
      domains: ['email'],
    });
  });

  it('leaves out a data type ended before it arrived, as it does a stopped one', () => {
    // An outside, read-only check of 2026-12-01 (RSK-01 F14). Ending a data
    // type (`done`) stops its passes, so one ended before a pass over it
    // reached the end never arrives, and waiting for it held the mail back
    // for good.
    expect(
      firstCopyOf([{ dataTypes: [dt('email'), dt('file', { phase: 'done', completed: false })] }]),
    ).toEqual({ complete: true, domains: ['email'] });
    // One ended after it arrived has arrived, and is named.
    expect(firstCopyOf([{ dataTypes: [dt('email'), dt('file', { phase: 'done' })] }])).toEqual({
      complete: true,
      domains: ['email', 'file'],
    });
  });

  it('counts one paused after it arrived as arrived', () => {
    expect(firstCopyOf([{ dataTypes: [dt('email', { phase: 'paused' })] }]).complete).toBe(true);
  });

  it('is not in while one of them copies only the last 90 days, whatever that window holds (2026-12-23)', () => {
    // The window's own pass marks its data types completed (workplan 0170
    // §3.2 5), so the person was told that everything had arrived with three
    // months of it there.
    const recent = { dataTypes: [dt('email'), dt('contact')], recentOnly: true };
    expect(firstCopyOf([recent]).complete).toBe(false);
    expect(firstCopyOf([{ dataTypes: [dt('file')] }, recent]).complete).toBe(false);
    // Broadened, and the older items copied too: it is in.
    expect(firstCopyOf([{ ...recent, recentOnly: false }]).complete).toBe(true);
  });

  it('is not in for a migration made and never started, or for nobody’s migrations at all', () => {
    // Paused before its first pass: nothing has arrived, whatever else has.
    expect(
      firstCopyOf([{ dataTypes: [dt('email')] }, { dataTypes: [dt('email', { phase: 'paused', completed: false })] }])
        .complete,
    ).toBe(false);
    // Every data type waiting to start: none counts, so none has arrived.
    expect(firstCopyOf([{ dataTypes: [dt('file', { phase: 'ready', completed: false })] }]).complete).toBe(false);
    expect(firstCopyOf([]).complete).toBe(false);
  });
});

describe('what a first copy came to, across a person’s migrations (2026-12-23)', () => {
  const none = { arrived: 0, leftAsIs: 0, notCopied: 0 };

  it('adds each data type’s counts, in the product’s order, and names one with nothing in it', () => {
    expect(
      countFirstCopy([
        {
          facts: { dataTypes: [dt('file'), dt('email')] },
          counts: { email: { arrived: 100, leftAsIs: 0, notCopied: 2 }, file: { ...none, arrived: 7 } },
        },
        {
          facts: { dataTypes: [dt('contact'), dt('email')] },
          counts: { email: { arrived: 50, leftAsIs: 3, notCopied: 1 } },
        },
      ]),
    ).toEqual([
      { domain: 'email', arrived: 150, leftAsIs: 3, notCopied: 3 },
      // Copied to the end with nothing in it: 0, never left out.
      { domain: 'contact', ...none },
      { domain: 'file', arrived: 7, leftAsIs: 0, notCopied: 0 },
    ]);
  });

  it('leaves out what a migration copied of a data type that does not count there', () => {
    // Anna's mail migration arrived; the other one's mail was stopped by its
    // owner half-way, with two messages refused. Neither the half copy nor the
    // two are part of what arrived.
    expect(
      countFirstCopy([
        { facts: { dataTypes: [dt('email')] }, counts: { email: { ...none, arrived: 100 } } },
        {
          facts: { dataTypes: [dt('calendar'), dt('email', { stopped: true, completed: false })] },
          counts: { calendar: { ...none, arrived: 5 }, email: { arrived: 40, leftAsIs: 1, notCopied: 2 } },
        },
        {
          facts: { dataTypes: [dt('calendar'), dt('email', { phase: 'done', completed: false })] },
          counts: { calendar: { ...none, arrived: 1 }, email: { ...none, arrived: 9 } },
        },
      ]),
    ).toEqual([
      { domain: 'email', ...none, arrived: 100 },
      { domain: 'calendar', ...none, arrived: 6 },
    ]);
  });
});
