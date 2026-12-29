// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHAT A PAGE READS OF A SIGN-IN survives the parse, and only as what it is
 * (workplan 0189 T15, F24).
 *
 * A person's own page says the thanks while the server says the sign-in is
 * recent, and what the permission allows for as long as the grant stands.
 * `z.object` strips what it does not name, and the page's tests mock this
 * service: a schema that forgot either would pass every page test while the
 * page said neither. And the other way round: a value the page has no
 * sentence for must read as absent, never fail the page a person was just
 * sent to.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const { getMock } = vi.hoisted(() => ({ getMock: vi.fn() }));
vi.mock('./link-client.ts', () => ({ linkClient: { get: getMock, post: vi.fn() } }));

import { viewApi } from './view-service.ts';

const migration = (over: Record<string, unknown>) => ({
  data: {
    organisation: 'Example Care',
    state: 'active',
    started: false,
    domains: [],
    expiresAt: '2026-12-24T00:00:00.000Z',
    grant: { state: 'granted' },
    ...over,
  },
});

const person = (over: Record<string, unknown>) => ({
  data: {
    kind: 'person',
    organisation: 'Example Care',
    expiresAt: '2026-12-24T00:00:00.000Z',
    migrations: [],
    accounts: [{ ref: 'a', grant: { state: 'granted' } }],
    ...over,
  },
});

beforeEach(() => {
  getMock.mockReset();
});

describe('what the permission allows, as the page receives it', () => {
  it.each(['read-only', 'allows-changes', 'widened'] as const)('keeps %s, on a migration’s page and on a person’s', async (permission) => {
    getMock.mockResolvedValueOnce(migration({ grant: { state: 'granted', permission } }));
    getMock.mockResolvedValueOnce(person({ accounts: [{ ref: 'a', grant: { state: 'granted', permission } }] }));

    const one = await viewApi.read('abc.def');
    const theirs = await viewApi.read('p.abc.def');

    expect('kind' in one ? null : one.grant).toEqual({ state: 'granted', permission });
    expect('kind' in theirs ? theirs.accounts[0]!.grant : null).toEqual({ state: 'granted', permission });
  });

  it('reads a word it does not know as none, and the page still opens', async () => {
    getMock.mockResolvedValue(migration({ grant: { state: 'granted', permission: 'something-newer' } }));
    const read = await viewApi.read('abc.def');
    expect('kind' in read ? null : read.grant.state).toBe('granted');
    expect('kind' in read ? null : (read.grant as { permission?: string }).permission).toBeUndefined();
  });

  it('reads none where the server says none: a grant from before it was kept', async () => {
    getMock.mockResolvedValue(migration({}));
    const read = await viewApi.read('abc.def');
    expect('kind' in read ? null : (read.grant as { permission?: string }).permission).toBeUndefined();
  });
});

describe('the thanks, as the page receives it', () => {
  it('keeps it where the server says so, on both pages', async () => {
    getMock.mockResolvedValueOnce(migration({ justConnected: true }));
    getMock.mockResolvedValueOnce(person({ justConnected: true }));
    expect((await viewApi.read('abc.def')).justConnected).toBe(true);
    expect((await viewApi.read('p.abc.def')).justConnected).toBe(true);
  });

  it.each([false, 'true', 1, null, {}])('reads %j as not said: only the server’s own yes is one', async (value) => {
    getMock.mockResolvedValue(person({ justConnected: value }));
    const read = await viewApi.read('p.abc.def');
    expect(read.justConnected).toBeUndefined();
  });

  it('reads nothing where the server says nothing, as before it was kept', async () => {
    getMock.mockResolvedValue(person({}));
    expect((await viewApi.read('p.abc.def')).justConnected).toBeUndefined();
  });
});
