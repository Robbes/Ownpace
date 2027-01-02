// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * WHAT A REMOVAL WOULD DO, ASKED AND NOT DONE (`onlyLook`, workplan 0190, 2027-01-02). Somebody confirms a number that was counted this way. So the look has
 * to answer what the removal does, through the same checks, and it may send nothing that changes anything.
 */
import { describe, expect, it } from 'vitest';
import { asMappingId, asTenantId, canOnlyLook, type Ledger, type LooksBeforeItRemoves } from '@openmig/shared';
import { CalDAVTargetWriter } from './caldav-target-writer.ts';
import { CardDAVTargetWriter } from './carddav-target-writer.ts';
import { WebDAVTargetWriter } from './webdav-target-writer.ts';
import { davAccount, type DavAccountOptions } from './__testing__/dav-account.ts';

const ITEM = '/one.ics';
const at = (name: 'files' | 'calendar' | 'contacts' | 'calendar that mails guests', options: DavAccountOptions = {}) => {
  const root = name === 'files' ? '/remote.php/dav/files/ana' : '/remote.php/dav';
  const account = davAccount(root, options);
  account.put(`${root}${ITEM}`, 'item');
  const config = { url: `https://cloud.example${root}`, username: 'ana', password: 'p' };
  const deps = {
    ledger: {} as Ledger,
    tenantId: asTenantId('01900190-e29b-41d4-a716-446655440001' as never),
    mappingId: asMappingId('01900190-e29b-41d4-a716-446655440002' as never),
    httpClient: account.client,
  };
  const writer: LooksBeforeItRemoves =
    name === 'files'
      ? new WebDAVTargetWriter(config, deps)
      : name === 'contacts'
        ? new CardDAVTargetWriter(config, deps)
        : new CalDAVTargetWriter({ ...config, ...(name === 'calendar' ? {} : { mailsGuests: true }) }, { ...deps, domain: 'calendar' });
  return { account, writer, path: `${root}${ITEM}` };
};
const OURS = 'v2';

describe.each(['files', 'calendar', 'contacts', 'calendar that mails guests'] as const)('a look at a copy: %s', (name) => {
  const kind = name === 'files' ? 'binned' : 'deleted';

  it('says that it would go, as the removal then says, and changes nothing', async () => {
    const { account, writer } = at(name);
    expect(canOnlyLook(writer)).toBe(true);
    expect(await writer.removeItem(ITEM, { expectedTargetVersion: OURS, onlyLook: true })).toEqual({ kind });
    expect(account.changing()).toEqual([]);
    expect(await writer.removeItem(ITEM, { expectedTargetVersion: OURS })).toEqual({ kind });
    expect(account.changing()).toHaveLength(1);
  });

  it.each([
    ['somebody changed it', { conflicted: true }, OURS, (it: ReturnType<typeof at>) => it.account.edit(it.path)],
    ['it is gone', { kind: 'deleted', gone: true }, OURS, (it: ReturnType<typeof at>) => it.account.drop(it.path)],
    ['its row has no version', { unversioned: true }, undefined, () => undefined],
    ['its row has a weak one', { unversioned: true }, 'W/v2', () => undefined],
  ])('says it where %s', async (_what, answer, expectedTargetVersion, happens) => {
    const it = at(name);
    happens(it);
    const options = expectedTargetVersion === undefined ? {} : { expectedTargetVersion };
    expect(await it.writer.removeItem(ITEM, { ...options, onlyLook: true })).toEqual(answer);
    expect(it.account.changing()).toEqual([]);
    const { gone: _gone, ...removed } = answer as Record<string, unknown>;
    expect(await it.writer.removeItem(ITEM, options)).toEqual(removed);
  });

  it.each(['none', 'weak'] as const)('promises nothing where the version it has now is %s', async (versions) => {
    const { account, writer } = at(name, { versions });
    expect(await writer.removeItem(ITEM, { expectedTargetVersion: OURS, onlyLook: true })).toEqual({ unversioned: true });
    expect(account.changing()).toEqual([]);
  });

  it.each([302, 401, 403])('and an odd answer is none: HTTP %i', async (status) => {
    const { account, writer } = at(name, { answers: (method) => (method === 'HEAD' ? { status } : undefined) });
    await expect(writer.removeItem(ITEM, { expectedTargetVersion: OURS, onlyLook: true })).rejects.toThrow('could not say how');
    expect(account.changing()).toEqual([]);
  });

  it.each([405, 501])('a server that does not know how to be asked says nothing of the version, so nothing is promised: HTTP %i', async (status) => {
    const { account, writer } = at(name, { answers: (method) => (method === 'HEAD' ? { status } : undefined) });
    const answer = writer.removeItem(ITEM, { expectedTargetVersion: OURS, onlyLook: true });
    // Of a file it is said as of one without a version: its removal goes by the server's own check (0058 T31), and a look cannot.
    if (name === 'files') expect(await answer).toEqual({ unversioned: true });
    else await expect(answer).rejects.toThrow('could not say how');
    expect(account.changing()).toEqual([]);
  });
});

describe('what each of them is asked', () => {
  it('is the copy as it is, for an Apache in front marks the version of an answer that it compresses', async () => {
    const { account, writer } = at('calendar');
    await writer.removeItem(ITEM, { expectedTargetVersion: OURS, onlyLook: true });
    expect(account.sent.map(({ method, headers }) => [method, headers['Accept-Encoding']])).toEqual([['HEAD', 'identity']]);
  });
  it('is asked once of a file, though a removal of one looks by itself', async () => {
    const { account, writer } = at('files');
    await writer.removeItem(ITEM, { expectedTargetVersion: OURS, onlyLook: true });
    expect(account.sent.map(({ method }) => method)).toEqual(['HEAD']);
  });
  it('is also whether it has guests, at a target that mails them', async () => {
    const body = 'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:1\r\nATTENDEE:mailto:bea@example.org\r\nEND:VEVENT\r\nEND:VCALENDAR';
    const { account, writer } = at('calendar that mails guests', { answers: (method) => (method === 'GET' ? { body } : undefined) });
    for (const onlyLook of [true, false]) expect(await writer.removeItem(ITEM, { expectedTargetVersion: OURS, onlyLook })).toEqual({ keptForGuests: true });
    expect(account.changing()).toEqual([]);
  });
});
