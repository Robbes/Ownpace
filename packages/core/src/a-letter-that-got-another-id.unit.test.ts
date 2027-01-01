// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A LETTER THAT GOT ANOTHER ID IN THE NEW ACCOUNT (0092 T39, 2027-01-01).
 *
 * Why a server gives one, and what the writer does with it, is in `a-letter-that-got-another-id.unit.test.ts` of the
 * connectors. Here the real pass and the real press go over that writer. A mail to oneself lies in *Inbox* and in *Sent*, each with
 * a copy of its own (T13), and the server gives one of the two copies another id. What its owner does with that mail in the old
 * account goes to that copy, and the other one is left alone.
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
    source,
    pass,
    idOf,
    throwAway: (folder: string): void => {
      source.expunge(TO_MYSELF, folder);
      put('Trash', TO_MYSELF);
    },
    press: (key: string, removalWasSent = false) => applyDeletion({ ...still, domain: 'email', target: target(), ...(removalWasSent ? { removalWasSent } : {}) }, key),
    offered: async () => (await ledger.listDeletions(T, M, 'email')).map(({ naturalKeyHash: key }) => key),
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

  it.each([false, true])('goes to the bin on its owner’s word, and the other one stays (an earlier press was sent: %s)', async (sent) => {
    const { server, pass, idOf, throwAway, press, offered } = await copied();
    server.renumber(await idOf('INBOX'));
    throwAway('INBOX');
    await pass();
    await pass();
    const [key] = await offered();
    expect(await press(key!, sent)).toMatchObject({ ok: true, kind: 'binned' });
    expect([server.holds('inbox'), server.holds('sent'), server.holds('trash')]).toEqual([[], [TO_MYSELF], [TO_MYSELF]]);
  });

  it('is not called removed where both got another id, and nobody can tell which is which', async () => {
    const { server, pass, idOf, throwAway, press, offered } = await copied();
    for (const folder of ['INBOX', 'Sent'] as const) server.renumber(await idOf(folder));
    throwAway('INBOX');
    await pass();
    await pass();
    const [key] = await offered();
    for (const sent of [false, true]) expect(await press(key!, sent)).toMatchObject({ ok: false, code: 'target_cannot_remove' });
    expect([server.holds('inbox'), server.holds('sent')]).toEqual([[TO_MYSELF], [TO_MYSELF]]);
    expect(await offered()).toEqual([key]);
  });
});
