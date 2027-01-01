// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A LETTER THAT GOT ANOTHER ID IN THE NEW ACCOUNT (0092 T39, 2027-01-01).
 *
 * Why a server gives one, and what the writer does with it, is in `a-letter-that-got-another-id.unit.test.ts` of the
 * connectors. Here the real pass and the real press go over that writer. A mail to oneself lies in *Inbox* and in *Sent*, each with
 * a copy of its own (T13), and the server gives one of the two copies another id. That its owner read it in the old account goes
 * to that copy, and not to the other one. And on *delete it here too* neither is removed, and neither is called gone.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { asMappingId, asTenantId, naturalKeyHash, placeKeyHash } from '@openmig/shared';
import { mailAccountOverJmap } from '../../connectors/src/__testing__/mail-account-over-jmap.ts';
import { JmapTargetWriter } from '../../connectors/src/jmap-target.ts';
import { applyDeletion } from './apply-deletion.ts';
import { MemoryCursorStore, MemoryLedger, MemorySource } from './__testing__/memory.ts';
import { runShadowPass } from './reconcile.ts';

const T = asTenantId('00920039-e29b-41d4-a716-446655440001');
const M = asMappingId('00920039-e29b-41d4-a716-446655440002');
const TO_MYSELF = '<to-myself@mail.org>';
const KEY = naturalKeyHash(TO_MYSELF);

beforeEach(() => {
  for (const say of ['log', 'info', 'warn'] as const) vi.spyOn(console, say).mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** An old mailbox with the mail in *Inbox* and in *Sent*, both copied, and the id of each copy. */
async function copied() {
  const server = mailAccountOverJmap({ login: 'new@example.com', findsByHeader: true });
  vi.stubGlobal('fetch', server.fetch);
  const source = new MemorySource();
  const put = (folderPath: string, messageId: string): void =>
    source.add({ folderPath, messageId, rfc822: `Message-ID: ${messageId}\r\nSubject: x\r\n\r\nbody`, ...(folderPath === 'Trash' ? { specialUse: 'trash' as const } : {}) });
  put('Trash', '<seed@mail.org>');
  source.expunge('<seed@mail.org>', 'Trash');
  put('INBOX', TO_MYSELF);
  put('Sent', TO_MYSELF);
  const ledger = new MemoryLedger();
  const cursors = new MemoryCursorStore();
  const target = () => new JmapTargetWriter({ baseUrl: 'https://mail.example.com', username: 'new@example.com', password: 'pw' });
  const still = { tenantId: T, mappingId: M, ledger, stillTheAuthority: () => Promise.resolve(true) };
  const pass = () => runShadowPass({ ...still, source, target: target(), cursors, sourceIsAuthorityOnExistence: true });
  await pass();
  await pass();
  const idOf = async (folder: 'INBOX' | 'Sent'): Promise<string> => {
    const rows = await Promise.all([KEY, placeKeyHash(KEY, folder)].map((key) => ledger.find(T, M, 'email', key)));
    return rows.find((row) => row?.collection === folder)!.targetId;
  };
  return {
    server,
    ledger,
    source,
    pass,
    idOf,
    throwAway: (folder: string): void => {
      source.expunge(TO_MYSELF, folder);
      put('Trash', TO_MYSELF);
    },
    press: (key: string, removalWasSent = false) => applyDeletion({ ...still, domain: 'email', target: target(), ...(removalWasSent ? { removalWasSent } : {}) }, key),
    /** What its owner is asked about and has not answered. */
    offered: async () => (await ledger.listDeletions(T, M, 'email')).filter((one) => one.acknowledgedAt === undefined).map((one) => one.naturalKeyHash),
  };
}

describe('a mail in two folders, one copy of which got another id', () => {
  it('has a copy in each', async () => {
    const { server, idOf } = await copied();
    expect([server.holds('inbox'), server.holds('sent')]).toEqual([[TO_MYSELF], [TO_MYSELF]]);
    expect(await idOf('INBOX')).not.toBe(await idOf('Sent'));
  });

  it.each(['INBOX', 'Sent'] as const)('is read there once it was read in the old account: %s', async (folder) => {
    const { server, source, pass, idOf } = await copied();
    const now = server.renumber(await idOf(folder));
    source.setKeywords(TO_MYSELF, folder, ['$seen']);
    await pass();
    expect(server.read(TO_MYSELF)).toEqual([now]);
  });

  it.each(['INBOX', 'Sent'] as const)('is not removed on its owner’s word, nor called gone, and the app says that nothing changed: %s', async (folder) => {
    const { server, pass, idOf, throwAway, press, offered } = await copied();
    server.renumber(await idOf(folder));
    throwAway(folder);
    await pass();
    await pass();
    const [key] = await offered();
    for (const sent of [false, true]) expect(await press(key!, sent)).toMatchObject({ ok: false, code: 'target_cannot_remove' });
    expect([server.holds('inbox'), server.holds('sent'), server.holds('trash')]).toEqual([[TO_MYSELF], [TO_MYSELF], []]);
    expect(await offered()).toEqual([key]);
  });

  it('is removed once its owner put it in the bin there by hand', async () => {
    const { server, pass, idOf, throwAway, press, offered } = await copied();
    const now = server.renumber(await idOf('INBOX'));
    throwAway('INBOX');
    await pass();
    await pass();
    const [key] = await offered();
    expect(await press(key!)).toMatchObject({ ok: false });
    server.file(now, 'trash');
    expect(await press(key!, true)).toMatchObject({ ok: true, kind: 'binned' });
    expect([server.holds('sent'), server.holds('trash'), await offered()]).toEqual([[TO_MYSELF], [TO_MYSELF], []]);
  });

  it('is not called gone where another old account found it there under the id it has now', async () => {
    const { server, ledger, pass, idOf, throwAway, press, offered } = await copied();
    const now = server.renumber(await idOf('INBOX'));
    const other = asMappingId('00920039-e29b-41d4-a716-446655440003');
    for (const [mapping, from] of [[M, 'one'], [other, 'two']] as const) ledger.accountsOf.set(mapping, { from, to: 'new' });
    const mine = (await ledger.find(T, M, 'email', KEY))!;
    await ledger.recordIfAbsent({ ...mine, mappingId: other, naturalKeyHash: KEY, collection: 'INBOX', targetId: now, status: 'adopted' });
    throwAway('INBOX');
    await pass();
    await pass();
    for (const key of await offered()) for (const sent of [false, true]) expect(await press(key, sent)).toMatchObject({ ok: false });
    expect(server.holds('inbox')).toEqual([TO_MYSELF]);
  });

  it.each(['INBOX', 'Sent'] as const)('is gone where it was thrown away there, whatever the other folder still holds: %s', async (folder) => {
    const { server, pass, idOf, throwAway, press, offered } = await copied();
    server.destroy(await idOf(folder));
    throwAway(folder);
    await pass();
    await pass();
    const [key] = await offered();
    expect(await press(key!, true)).toMatchObject({ ok: true, kind: 'deleted' });
    expect(server.holds()).toEqual([TO_MYSELF]);
    expect(await offered()).toEqual([]);
  });
});
