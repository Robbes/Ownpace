// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A READ-BACK THE PROGRESS READ CARRIES (workplan 0189 T1, F22).
 *
 * The step *Confirmed* says *Done* only once a migration was read back, and
 * the progress read is where the page learns that. Its schema keeps what it
 * names and drops the rest, so a `readBack` it did not name would reach no
 * page: the step would say *Not needed to switch* of an account that was read
 * back an hour ago.
 *
 * And a state this build does not know says nothing, rather than failing the
 * whole read: every line on every card rests on it.
 */
import { describe, it, expect } from 'vitest';
import { ProgressReportSchema } from './progress-service.ts';
import { readBacksOf } from './cutover-steps.ts';

const row = (readBack?: unknown) => ({
  mappingId: 'm1',
  domains: [],
  check: { state: 'passed', at: '2026-10-02T09:05:00.000Z' },
  ...(readBack === undefined ? {} : { readBack }),
});

describe('the progress read, of a read-back', () => {
  it.each([
    [{ state: 'not_run' }],
    [{ state: 'running' }],
    [{ state: 'unfinished' }],
    [{ state: 'done', at: '2026-10-02T13:30:00.000Z' }],
  ])('keeps %j as the server said it', (readBack) => {
    const parsed = ProgressReportSchema.parse({ mappings: [row(readBack)] });
    expect(parsed.mappings[0]?.readBack).toEqual(readBack);
  });

  it('reads an answer that says nothing of it, as a server from before this gives', () => {
    const parsed = ProgressReportSchema.parse({ mappings: [row()] });
    expect(parsed.mappings[0]?.readBack).toBeUndefined();
    expect(parsed.mappings[0]?.check.state).toBe('passed');
  });

  it('says nothing of a state this build does not know, and keeps the rest of the read', () => {
    const parsed = ProgressReportSchema.parse({ mappings: [row({ state: 'read_in_part', of: 3 })] });
    expect(parsed.mappings[0]?.readBack).toBeUndefined();
    expect(parsed.mappings[0]?.check.state).toBe('passed');
  });

  it('never takes a done with no moment for a read-back that got through', () => {
    const parsed = ProgressReportSchema.parse({ mappings: [row({ state: 'done' })] });
    expect(parsed.mappings[0]?.readBack).toBeUndefined();
  });
});

describe('each migration’s read-back, by id', () => {
  it('lists the ones the read says something of, and leaves out the others', () => {
    const parsed = ProgressReportSchema.parse({
      mappings: [row({ state: 'running' }), { ...row(), mappingId: 'm2' }],
    });
    const said = readBacksOf(parsed)!;
    expect([...said.entries()]).toEqual([['m1', { state: 'running' }]]);
  });

  it('is undefined while the read is not in', () => {
    expect(readBacksOf(undefined)).toBeUndefined();
  });
});
