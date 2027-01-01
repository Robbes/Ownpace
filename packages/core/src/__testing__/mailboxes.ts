// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A mailbox that is read over the real pass, as an IMAP server and as Microsoft show it: for what its owner does in
 * the old account between two passes, and what the new one refuses (0092 T28, T32, T34).
 */
import { asMappingId, asTenantId, type MailFolder, type MailItem, type SourceConnector } from '@openmig/shared';
import { MemoryCursorStore, MemoryLedger, MemoryTarget } from './memory.ts';
import { runShadowPass } from '../reconcile.ts';

export const TENANT = asTenantId('00920028-e29b-41d4-a716-446655440001');
export const MAPPING = asMappingId('00920028-e29b-41d4-a716-446655440002');

export type Server = 'IMAP' | 'Microsoft';

/**
 * A mailbox with a bin. An IMAP server says on every listing what a folder holds. Microsoft names what left since the
 * last one, and with `forgets` nothing of a mail that came and went since.
 */
export function migration(server: Server) {
  const folders = new Map<string, MailFolder>(['INBOX', 'Work', 'Trash'].map((path) => [path, { path, specialUse: path === 'Trash' ? 'trash' : path === 'INBOX' ? 'inbox' : 'normal' }]));
  const held = new Map<string, Array<{ id: string; ref: string; at: number }>>([...folders.keys()].map((path) => [path, []]));
  const left: Array<{ from: string; ref: string; at: number }> = [];
  const state = { readWhole: 0, forgets: false, closed: undefined as string | undefined, away: undefined as string | undefined, flagged: new Set<string>() };
  let clock = 0;
  const source: SourceConnector = {
    ...(server === 'Microsoft' ? { namesWhatLeft: true as const } : {}),
    listFolders: async () => [...folders.values()].filter(({ path }) => path !== state.away),
    listSince: async (folder, cursor) => {
      if (state.closed === folder.path) throw new Error('403 not this folder now');
      const [there, since] = [held.get(folder.path)!, Number(cursor?.value ?? 0)];
      // An empty one has no cursor yet, and is read so every time.
      if (cursor === undefined && there.length > 0) state.readWhole += 1;
      const item = ({ id, ref }: { id: string; ref: string }): MailItem => ({ messageId: id, folder, keywords: [], receivedAt: '2026-12-31T09:00:00Z', sourceRef: ref });
      return {
        items: there.filter((mail) => mail.at > since).map(item),
        nextCursor: { value: String(clock) },
        ...(server === 'IMAP' ? { alsoHere: there.map((mail) => mail.id).filter((id) => id !== '' && !state.flagged.has(id)) } : {}),
        ...(server === 'Microsoft' && cursor ? { removed: left.filter((gone) => gone.from === folder.path && gone.at > since).map((gone) => gone.ref) } : {}),
      };
    },
    fetch: async (item) => {
      if (item.messageId === '') throw new Error('it could not be read');
      return { item, rfc822: new TextEncoder().encode(`Message-ID: ${item.messageId}\r\nSubject: x\r\n\r\nbody\r\n`) };
    },
  };
  const [target, ledger, cursors, refuses] = [new MemoryTarget(), new MemoryLedger(), new MemoryCursorStore(), new Set<string>()];
  const upsert = target.upsertEmail.bind(target);
  target.upsertEmail = async (...sent) => {
    if (refuses.has(sent[1].item.messageId)) throw new Error('APPEND refused: this message is not allowed here');
    return upsert(...sent);
  };
  const put = (folder: string, id: string) => void held.get(folder)!.push({ id, ref: `ref-${(clock += 1)}`, at: clock });
  const takeOut = (folder: string, id: string) => {
    const [mail] = held.get(folder)!.splice(held.get(folder)!.findIndex((one) => one.id === id), 1);
    clock += 1;
    if (!state.forgets) left.push({ from: folder, ref: mail!.ref, at: clock });
  };
  const pass = (more: Partial<Parameters<typeof runShadowPass>[0]> = {}) =>
    runShadowPass({ tenantId: TENANT, mappingId: MAPPING, source, target, ledger, cursors, sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true, ...more });
  return {
    ledger,
    target,
    cursors,
    refuses,
    source,
    state,
    put,
    pass,
    passes: async (times: number) => {
      for (let i = 0; i < times; i += 1) await pass();
    },
    throwAway: (folder: string, id: string) => takeOut(folder, id),
    /** A folder gets another name: what is in it has another number at an IMAP server, and the same one at Microsoft. */
    rename: (folder: string, to: string) => {
      const inIt = held.get(folder)!.map((mail) => ({ ...mail, ...(server === 'IMAP' ? { ref: `ref-${(clock += 1)}` } : {}), at: clock }));
      held.delete(folder);
      folders.delete(folder);
      folders.set(to, { path: to, specialUse: 'normal' });
      held.set(to, inIt);
    },
    move: (folder: string, to: string, id: string) => (takeOut(folder, id), put(to, id)),
    holds: async () => {
      const found: string[] = [];
      for await (const { naturalKey } of target.listEntries()) found.push(naturalKey);
      return found.sort();
    },
    notCopied: async () => (await ledger.listFailures(TENANT, MAPPING, 'email')).length,
    offered: async () => (await ledger.listDeletions(TENANT, MAPPING, 'email')).length,
  };
}
