// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AN ACCOUNT THAT IS COUNTED AND NOT NAMED (ADR-0035 decision 5; the owner,
 * 2026-12-24).
 *
 * *What is confirmed* names items: a message, a file, a contact. Where the
 * person being migrated connected the account themselves, those names are
 * theirs, and the organisation reads numbers. This is the arithmetic of it, in
 * the list and in its export, and it has three ways to go wrong:
 *
 *  - an item that is counted nowhere, so an account reads smaller than it is;
 *  - a name that comes along after all;
 *  - AN EMPTY LIST. `rows` holds what is not verified, so an empty one says
 *    *every item was read back and matched*. A tab left open from before the
 *    counts reads nothing else, on the page somebody deletes their originals by.
 */

import { describe, expect, it } from 'vitest';
import {
  ROW_STATES,
  confirmedCountsCsv,
  confirmedCountsOf,
  confirmedList,
  unnamedRowsOf,
  type ConfirmedRowView,
  type RowState,
} from './confirmed-list.ts';
import { DISCOVERY_DOMAINS, type DiscoveryDomain } from './discovery.ts';

const THEIRS = 'Letter to the court';
const item = (domain: DiscoveryDomain, state: RowState): ConfirmedRowView => ({
  domain,
  state,
  collection: `/${THEIRS}`,
  naturalKey: `/${THEIRS}/${state}.odt`,
  displayName: THEIRS,
  claim: 'byte-hash',
  confirmedAt: '2026-12-24T08:00:00.000Z',
});
const countsOf = (rows: readonly ConfirmedRowView[]) => {
  const counts = confirmedCountsOf();
  for (const row of rows) counts.add(row);
  return counts.result();
};

/** One of every data type in every state, and one state twice, last data type first. */
const EVERY = [...DISCOVERY_DOMAINS].reverse().flatMap((domain) => ROW_STATES.map((state) => item(domain, state)));
const ACCOUNT = [...EVERY, item('email', 'missing')];

describe('an account that is counted and not named', () => {
  it('counts every item once, per data type and state, in the order the data types are ticked', () => {
    const counts = countsOf(ACCOUNT);
    expect(counts.map((c) => c.domain)).toEqual([...DISCOVERY_DOMAINS]);
    const whole = confirmedList(ACCOUNT);
    for (const state of ROW_STATES) {
      expect(counts.reduce((sum, c) => sum + c.byState[state], 0), state).toBe(whole.byState[state]);
    }
    expect(counts.find((c) => c.domain === 'email')?.byState.missing).toBe(2);
    expect(counts.find((c) => c.domain === 'file')?.byState.missing).toBe(1);
  });

  it('leaves out a data type without an item, and keeps every state of one that has some', () => {
    const [only, ...others] = countsOf([item('contact', 'verified')]);
    expect(others).toEqual([]);
    expect(only?.domain).toBe('contact');
    expect(Object.keys(only!.byState).sort()).toEqual([...ROW_STATES].sort());
    expect(countsOf([])).toEqual([]);
  });

  it('gives a page that reads rows alone one for each result that is not verified, and no name in it', () => {
    const rows = unnamedRowsOf(countsOf(ACCOUNT));
    expect(rows).toHaveLength(DISCOVERY_DOMAINS.length * (ROW_STATES.length - 1));
    expect(rows.some((r) => r.state === 'verified')).toBe(false);
    for (const r of rows) expect(r).toEqual({ domain: r.domain, state: r.state, collection: '', naturalKey: '', claim: 'none', confirmedAt: null });
    expect(JSON.stringify(rows)).not.toContain(THEIRS);
  });

  it('leaves that list empty only where every item is verified', () => {
    expect(unnamedRowsOf(countsOf([item('email', 'verified'), item('file', 'verified')]))).toEqual([]);
    for (const state of ROW_STATES.filter((s) => s !== 'verified')) {
      expect(unnamedRowsOf(countsOf([item('email', 'verified'), item('file', state)])), state).toHaveLength(1);
    }
  });

  it('exports a line for each data type and result that has items, as the spreadsheet reads the full list', () => {
    const csv = confirmedCountsCsv(countsOf([item('file', 'verified'), item('email', 'missing'), item('email', 'missing')]));
    expect(csv).toBe('\uFEFFdomain,state,items\r\nemail,missing,2\r\nfile,verified,1\r\n');
    expect(confirmedCountsCsv(countsOf(ACCOUNT))).not.toContain(THEIRS);
    expect(confirmedCountsCsv([])).toBe('\uFEFFdomain,state,items\r\n');
  });
});
