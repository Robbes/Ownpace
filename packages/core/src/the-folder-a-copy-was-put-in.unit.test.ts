// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE FOLDER A COPY WAS PUT IN, for a mail server whose ids hold inside one folder
 * (0092 T7, 2026-12-31).
 *
 * A removal opened the folder that the old account calls the item's, by a rule that
 * had to give the same answer as the copy's. Since a folder is made at its place in
 * the tree (`MailFolder.place`), the old account's name for it (`INBOX.Werk.2024`)
 * does not say where that is. A UID looked up in another folder is another message,
 * so the pass writes down where each copy went, and the removal opens that.
 */

import { describe, expect, it } from 'vitest';
import {
  asMappingId,
  asTenantId,
  type LedgerRecord,
  type MailFolder,
  type RemovalResult,
  type SourceConnector,
} from '@openmig/shared';
import { applyDeletion } from './apply-deletion.ts';
import { runShadowPass } from './reconcile.ts';
import { MemoryCursorStore, MemoryLedger, MemorySource, MemoryTarget } from './__testing__/memory.ts';

const TENANT = asTenantId('t1');
const MAPPING = asMappingId('m1');

/** An old account whose folders stand elsewhere than their paths say, as `ImapFlowSource` gives them. */
function oldAccount(places: Readonly<Record<string, ReadonlyArray<string>>>): SourceConnector {
  const source = new MemorySource();
  for (const path of Object.keys(places)) {
    source.add({ folderPath: path, messageId: `<${path}@example.test>`, rfc822: `Subject: ${path}\r\n\r\nhello` });
  }
  const listed = source.listFolders.bind(source);
  source.listFolders = async () =>
    (await listed()).map((folder) => ({ ...folder, ...(places[folder.path] ? { place: places[folder.path] } : {}) }));
  return source;
}

/** A new account that makes a folder at its place, and says or does not say that its ids hold inside one. */
class NewAccount extends MemoryTarget {
  readonly idsWithinMailbox?: true;
  readonly asked: MailFolder[] = [];
  /** What it called each folder it was asked for, by where that stands. */
  readonly called: Record<string, string> = {};
  readonly removals: Array<Record<string, unknown>> = [];

  constructor(idsWithinMailbox: boolean) {
    super();
    if (idsWithinMailbox) this.idsWithinMailbox = true;
  }

  override async ensureMailbox(folder: MailFolder): Promise<string> {
    this.asked.push(folder);
    const path = (folder.place ?? [folder.path]).join('/');
    return (this.called[path] = await super.ensureMailbox({ ...folder, path }));
  }

  async removeItem(targetId: string, options?: Record<string, unknown>): Promise<RemovalResult> {
    this.removals.push({ targetId, ...options });
    return { kind: 'deleted' };
  }
}

async function passed(target: NewAccount, prefix?: string): Promise<{ ledger: MemoryLedger; row: LedgerRecord }> {
  const ledger = new MemoryLedger();
  const cursors = new MemoryCursorStore();
  const result = await runShadowPass({
    tenantId: TENANT,
    mappingId: MAPPING,
    source: oldAccount({ 'INBOX.Werk.2024': ['Werk', '2024'] }),
    target,
    ledger,
    cursors,
    sourceIsAuthorityOnExistence: true,
    stillTheAuthority: async () => true,
    ...(prefix !== undefined ? { targetFolderPrefix: prefix } : {}),
  });
  expect(result).toMatchObject({ scanned: 1, created: 1 });
  const [row] = [...(ledger as unknown as { rows: Map<string, LedgerRecord> }).rows.values()];
  return { ledger, row: row! };
}

describe('a copy in a folder that stands elsewhere than its path says', () => {
  it('is written down with the folder it was put in, and is removed from that one', async () => {
    const target = new NewAccount(true);
    const { ledger, row } = await passed(target);
    // The old account's own name for the folder stays the key everything else goes by.
    const mailbox = target.called['Werk/2024'];
    expect(mailbox).toBeDefined();
    expect(row).toMatchObject({ collection: 'INBOX.Werk.2024', targetCollection: mailbox });

    await ledger.recordReportedDeletion(TENANT, MAPPING, 'email', row.naturalKeyHash);
    const outcome = await applyDeletion(
      { tenantId: TENANT, mappingId: MAPPING, domain: 'email', ledger, target, stillTheAuthority: async () => true },
      row.naturalKeyHash,
    );
    expect(outcome).toEqual({ ok: true, kind: 'deleted' });
    expect(target.removals).toEqual([
      expect.objectContaining({ targetId: row.targetId, collection: 'INBOX.Werk.2024', writtenIn: mailbox }),
    ]);
  });

  it('stands under the folder that the migration was given, place and path alike', async () => {
    const target = new NewAccount(true);
    const { ledger, row } = await passed(target, 'Oud/Post');
    expect(target.asked[0]).toMatchObject({ path: 'Oud/Post/INBOX.Werk.2024', place: ['Oud', 'Post', 'Werk', '2024'] });
    const mailbox = target.called['Oud/Post/Werk/2024'];
    expect(mailbox).toBeDefined();
    expect(row).toMatchObject({ collection: 'INBOX.Werk.2024', targetCollection: mailbox });

    await ledger.recordReportedDeletion(TENANT, MAPPING, 'email', row.naturalKeyHash);
    await applyDeletion(
      {
        tenantId: TENANT,
        mappingId: MAPPING,
        domain: 'email',
        ledger,
        target,
        targetFolderPrefix: 'Oud/Post',
        stillTheAuthority: async () => true,
      },
      row.naturalKeyHash,
    );
    expect(target.removals[0]).toMatchObject({ collection: 'Oud/Post/INBOX.Werk.2024', writtenIn: mailbox });
  });

  it('is written down with none at a new account whose ids stand on their own', async () => {
    const target = new NewAccount(false);
    const { ledger, row } = await passed(target);
    expect(row.targetCollection).toBeUndefined();

    await ledger.recordReportedDeletion(TENANT, MAPPING, 'email', row.naturalKeyHash);
    await applyDeletion(
      { tenantId: TENANT, mappingId: MAPPING, domain: 'email', ledger, target, stillTheAuthority: async () => true },
      row.naturalKeyHash,
    );
    expect(target.removals[0]).not.toHaveProperty('writtenIn');
  });

  it('gets its marks there too, when its folder goes elsewhere since', async () => {
    // Somebody makes a folder in the new account by the name the old one has for it, and the
    // next pass puts new mail there. What was copied before is where it was put.
    const source = new MemorySource();
    source.add({ folderPath: 'Verzonden items', messageId: '<sent@example.test>', rfc822: 'Message-ID: <sent@example.test>\r\nSubject: sent\r\n\r\nhello' });
    const target = new NewAccount(true);
    const mailboxes = ['Sent', 'Verzonden items'];
    const asked = target.ensureMailbox.bind(target);
    target.ensureMailbox = (folder) => asked({ ...folder, place: [mailboxes.length > 1 ? mailboxes.shift()! : mailboxes[0]!] });
    const ledger = new MemoryLedger();
    const pass = () =>
      runShadowPass({
        tenantId: TENANT,
        mappingId: MAPPING,
        source,
        target,
        ledger,
        cursors: undefined,
        sourceIsAuthorityOnExistence: true,
        stillTheAuthority: async () => true,
      } as Parameters<typeof runShadowPass>[0]);
    await pass();
    expect(source.setKeywords('<sent@example.test>', 'Verzonden items', ['$flagged'])).toBe(true);
    await pass();
    expect(target.keywordsOf('<sent@example.test>')).toEqual(['$flagged']);
  });

  it('lies in one like any other, in a folder that the migration was given', async () => {
    // *2019* in *Archief* goes into the new account's own archive, but not from under *Oud*.
    const asked = async (targetFolderPrefix?: string) => {
      const source = new MemorySource();
      source.add({ folderPath: 'Archief/2019', messageId: '<a@example.test>', rfc822: 'Message-ID: <a@example.test>\r\n\r\nhello' });
      const listed = source.listFolders.bind(source);
      source.listFolders = async () => (await listed()).map((folder) => ({ ...folder, underRole: 'archive' as const }));
      const target = new NewAccount(true);
      const folders: Array<{ path: string; underRole?: string | undefined }> = [];
      const make = target.ensureMailbox.bind(target);
      target.ensureMailbox = (folder) => {
        folders.push({ path: folder.path, underRole: folder.underRole });
        return make({ ...folder, place: ['2019'] });
      };
      await runShadowPass({
        tenantId: TENANT,
        mappingId: MAPPING,
        source,
        target,
        ledger: new MemoryLedger(),
        sourceIsAuthorityOnExistence: true,
        stillTheAuthority: async () => true,
        ...(targetFolderPrefix !== undefined ? { targetFolderPrefix } : {}),
      });
      return folders;
    };
    expect(await asked()).toEqual([{ path: 'Archief/2019', underRole: 'archive' }]);
    expect(await asked('Oud')).toEqual([{ path: 'Oud/Archief/2019', underRole: undefined }]);
  });

  it('is where the new mail of that folder goes too, on every later pass', async () => {
    // Somebody opens the new account with a mail program, which makes a *Verzonden items* of
    // its own there. Asked for by name alone the folder would lead to that one from then on.
    const source = new MemorySource();
    source.add({ folderPath: 'Verzonden items', messageId: '<one@example.test>', rfc822: 'Message-ID: <one@example.test>\r\n\r\none' });
    const target = new NewAccount(true);
    const homes: Array<string | undefined> = [];
    const make = target.ensureMailbox.bind(target);
    let byName = 'Sent';
    target.ensureMailbox = (folder, home?: string) => {
      homes.push(home);
      return home === undefined ? make({ ...folder, place: [byName] }) : Promise.resolve(home);
    };
    const ledger = new MemoryLedger();
    const pass = () => runShadowPass({ tenantId: TENANT, mappingId: MAPPING, source, target, ledger, sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true });
    await pass();
    byName = 'Verzonden items';
    source.add({ folderPath: 'Verzonden items', messageId: '<two@example.test>', rfc822: 'Message-ID: <two@example.test>\r\n\r\ntwo' });
    await pass();
    expect(homes).toEqual([undefined, target.called.Sent]);
    expect(Object.keys(target.called)).toEqual(['Sent']);
    const where: Array<string | undefined> = [];
    for await (const entry of target.listEntries()) where.push(entry.mailboxId);
    expect(where).toEqual([target.called.Sent, target.called.Sent]);
    expect((await ledger.collectionHomes(TENANT, MAPPING, 'email')).get('Verzonden items')).toEqual([target.called.Sent]);
  });
});
