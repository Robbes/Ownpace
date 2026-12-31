// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MESSAGE NOTHING COULD NAME YET, AND ITS FETCH FAILED (2026-12-23).
 *
 * Mail without a Message-ID is keyed by its own content, which is known only
 * once it has been fetched. So when the fetch failed there was no key, no row,
 * and nothing to hold the folder's cursor: the pass said "the next pass reads
 * it again", moved the cursor past it, and no pass ever did. The message was
 * never copied and stood in no queue.
 *
 * Such a failure is recorded now under the folder and the server's own
 * reference for the message, and ends as any other does: tried on the next
 * passes with the cursor held, five times at most, then put to its owner on
 * Failures while the folder goes on without it. The day it can be fetched, it
 * is copied under its own key and the failure is closed.
 *
 * The same for a message whose key was settled neither way because the
 * destination could not be asked about an earlier one (ADR-0020's amendment of
 * 2026-10-03).
 */

import { describe, it, expect } from 'vitest';
import {
  asMappingId,
  asTenantId,
  MAX_ITEM_ATTEMPTS,
  type MailFolder,
  type MailItem,
  type RawMessage,
  type SyncCursor,
} from '@openmig/shared';
import { runDomainSync } from './domain-sync.ts';
import { runShadowPass } from './reconcile.ts';
import { MemoryCursorStore, MemoryLedger, MemorySource, MemoryTarget } from './__testing__/memory.ts';

const TENANT = asTenantId('b1300000-e29b-41d4-a716-4466554413aa');
const MAPPING = asMappingId('b1300000-e29b-41d4-a716-4466554413bb');

const SERVER_SAID = 'No body found for message: INBOX:2';

/** An inbox whose bodies can be made to fail, by the server's reference, and that counts each fetch. */
class FlakyMailbox extends MemorySource {
  failing = new Set<string>();
  fetched: string[] = [];
  /** With a Subject, as the IMAP source's envelope gives it. */
  override async listSince(folder: MailFolder, cursor?: SyncCursor) {
    const listed = await super.listSince(folder, cursor);
    return { ...listed, items: listed.items.map((i) => (i.messageId === '' ? { ...i, subject: 'Factuur 12' } : i)) };
  }
  override fetch(item: MailItem): Promise<RawMessage> {
    this.fetched.push(item.sourceRef);
    if (this.failing.has(item.sourceRef)) return Promise.reject(new Error(SERVER_SAID));
    return super.fetch(item);
  }
}

const keyed = (id: string) => ({ folderPath: 'INBOX', messageId: id, rfc822: `Message-ID: ${id}\r\nSubject: s\r\n\r\nbody` });
const keyless = (body: string, receivedAt?: string) => ({
  folderPath: 'INBOX',
  messageId: '',
  rfc822: `Subject: Factuur 12\r\nDate: Mon, 21 Dec 2026 09:00:00 +0000\r\n\r\n${body}`,
  ...(receivedAt !== undefined ? { receivedAt } : {}),
});

/** One keyed message (INBOX:1) and one without a Message-ID (INBOX:2). */
function mailbox() {
  const source = new FlakyMailbox();
  source.add(keyed('<a@example.org>'));
  source.add(keyless('the invoice'));
  return source;
}

function migration(source: MemorySource) {
  const ledger = new MemoryLedger();
  const cursors = new MemoryCursorStore();
  const target = new MemoryTarget();
  const pass = () =>
    runShadowPass({
      tenantId: TENANT,
      mappingId: MAPPING,
      source,
      target,
      ledger,
      cursors,
      concurrency: 1,
      sourceIsAuthorityOnExistence: true,
      stillTheAuthority: async () => true,
    });
  return { ledger, cursors, target, pass, failures: () => ledger.listFailures(TENANT, MAPPING, 'email') };
}

describe('a message without a Message-ID whose fetch fails', () => {
  it('is fetched again on the next pass, copied, and its failure closed', async () => {
    const source = mailbox();
    const m = migration(source);
    source.failing.add('INBOX:2');
    expect((await m.pass()).created, 'the other one is copied').toBe(1);
    expect(m.target.size()).toBe(1);

    source.failing.clear();
    expect((await m.pass()).created, 'read again, and copied').toBe(1);
    expect(m.target.size()).toBe(2);
    expect(await m.failures(), 'nothing is left waiting for a copy that arrived').toEqual([]);

    // And it stays one: a full rescan finds it by its own key.
    await m.cursors.clear(TENANT, MAPPING);
    expect((await m.pass()).created).toBe(0);
    expect(m.target.size()).toBe(2);
  });

  it('stands on Failures meanwhile, once, by its folder, with the server’s words', async () => {
    const source = mailbox();
    const m = migration(source);
    source.failing.add('INBOX:2');
    await m.pass();
    await m.pass();
    const failed = await m.failures();
    expect(failed).toEqual([
      expect.objectContaining({ domain: 'email', attempts: 2, lastError: SERVER_SAID, needsDecision: false }),
    ]);
    const row = await m.ledger.find(TENANT, MAPPING, 'email', failed[0]!.naturalKeyHash);
    expect(row).toMatchObject({ status: 'failed', collection: 'INBOX' });
    expect(row?.naturalKey, 'the folder and the server’s own reference').toContain('INBOX:2');
    // The privacy notice (§4.2): a message's subject is kept once it has been fetched.
    expect(row?.displayName).toBeUndefined();
    expect(row?.sourceRef, 'its own row, once it has one, keeps that handle').toBeUndefined();
  });

  it('holds its folder five passes and no longer, and never stops the others', async () => {
    const source = mailbox();
    const m = migration(source);
    source.failing.add('INBOX:2');
    for (let n = 1; n <= MAX_ITEM_ATTEMPTS; n += 1) await m.pass();
    expect(await m.failures()).toEqual([
      expect.objectContaining({ attempts: MAX_ITEM_ATTEMPTS, needsDecision: true }),
    ]);
    expect(source.fetched.filter((ref) => ref === 'INBOX:2')).toHaveLength(MAX_ITEM_ATTEMPTS);

    // Parked: the cursor moves on, the message is not fetched again, and mail
    // that arrives after it is copied.
    source.add(keyed('<later@example.org>'));
    await m.pass();
    await m.pass();
    expect(source.fetched.filter((ref) => ref === 'INBOX:2')).toHaveLength(MAX_ITEM_ATTEMPTS);
    expect(m.target.size()).toBe(2);
    expect(await m.failures()).toHaveLength(1);

    // Nor by a listing of the whole folder: it waits for its owner's word.
    await m.cursors.clear(TENANT, MAPPING);
    await m.pass();
    expect(source.fetched.filter((ref) => ref === 'INBOX:2')).toHaveLength(MAX_ITEM_ATTEMPTS);
    expect(await m.failures()).toEqual([expect.objectContaining({ needsDecision: true })]);
  });

  it('is copied once its owner asks for it again', async () => {
    const source = mailbox();
    const m = migration(source);
    source.failing.add('INBOX:2');
    for (let n = 1; n <= MAX_ITEM_ATTEMPTS; n += 1) await m.pass();
    const [parked] = await m.failures();

    // *Try again* resets the attempts and drops the cursors.
    source.failing.clear();
    expect(await m.ledger.resolveFailure(TENANT, MAPPING, parked!.naturalKeyHash, 'retry')).toBe(true);
    await m.cursors.clear(TENANT, MAPPING);
    await m.pass();
    expect(m.target.size()).toBe(2);
    expect(await m.failures()).toEqual([]);
  });

  it('is not fetched again once its owner left it behind', async () => {
    const source = mailbox();
    const m = migration(source);
    source.failing.add('INBOX:2');
    await m.pass();
    const [failed] = await m.failures();
    await m.ledger.resolveFailure(TENANT, MAPPING, failed!.naturalKeyHash, 'accept');
    const before = source.fetched.length;
    await m.cursors.clear(TENANT, MAPPING);
    await m.pass();
    expect(source.fetched.slice(before)).toEqual([]);
    expect(await m.failures()).toEqual([]);
  });

  it('is not taken for another message the server later gives the same number', async () => {
    // A mailbox renumbered: message 2 is another one now, and also without an id.
    const first = mailbox();
    const m = migration(first);
    first.failing.add('INBOX:2');
    for (let n = 1; n <= MAX_ITEM_ATTEMPTS; n += 1) await m.pass();

    const renumbered = new FlakyMailbox();
    renumbered.add(keyed('<a@example.org>'));
    renumbered.add(keyless('another letter', '2026-11-05T08:00:00.000Z'));
    await runShadowPass({
      tenantId: TENANT,
      mappingId: MAPPING,
      source: renumbered,
      target: m.target,
      ledger: m.ledger,
      sourceIsAuthorityOnExistence: true,
      stillTheAuthority: async () => true,
    });
    expect(renumbered.fetched).toContain('INBOX:2');
    expect(m.target.size()).toBe(2);
  });
});

describe('once it has been read', () => {
  it('starts counting again: failures with a good read in between are not five in a row', async () => {
    // Each full listing fetches a message without an id again, copied or not:
    // its key is its content. One that fails now and then is not a broken one.
    const source = mailbox();
    const m = migration(source);
    for (let round = 0; round < MAX_ITEM_ATTEMPTS + 1; round += 1) {
      await m.cursors.clear(TENANT, MAPPING);
      source.failing.add('INBOX:2');
      await m.pass();
      expect(await m.failures()).toEqual([expect.objectContaining({ attempts: 1, needsDecision: false })]);
      source.failing.clear();
      await m.pass();
      expect(await m.failures()).toEqual([]);
    }
    expect(m.target.size(), 'and it was copied once').toBe(2);
  });

  it('stands on Failures once when it can be read and not written', async () => {
    const source = mailbox();
    const m = migration(source);
    source.failing.add('INBOX:2');
    await m.pass();

    source.failing.clear();
    const write = m.target.upsertEmail.bind(m.target);
    m.target.upsertEmail = () => Promise.reject(new Error('message refused'));
    await m.pass();
    expect(await m.failures()).toEqual([expect.objectContaining({ attempts: 1, lastError: 'message refused' })]);

    m.target.upsertEmail = write;
    await m.pass();
    expect(m.target.size()).toBe(2);
    expect(await m.failures()).toEqual([]);
  });
});

describe('an item with neither a key nor a reference', () => {
  it('fails the pass, and its collection keeps its place', async () => {
    // No source of ours lists one. Should one ever, it is not passed by in silence.
    const cursors = new MemoryCursorStore();
    const pass = runDomainSync<unknown, unknown, { body: string }, { path: string }>({
      sourceIsAuthorityOnExistence: true,
      stillTheAuthority: async () => true,
      tenantId: TENANT,
      mappingId: MAPPING,
      domain: 'email',
      source: {},
      target: {},
      ledger: new MemoryLedger(),
      cursors,
      listFolders: async () => [{ path: 'INBOX' }],
      listSince: async () => ({ items: [{ body: 'b' }], nextCursor: { value: '1' } }),
      fetchRaw: async () => {
        throw new Error(SERVER_SAID);
      },
      upsert: async () => ({ targetId: 't', created: true }),
      naturalKey: () => undefined,
      naturalKeyFromRaw: (_i, raw) => `h:${raw as string}`,
      contentHash: () => 'h',
      ensureCollection: async (f) => f.path,
    });
    await expect(pass).rejects.toThrow(SERVER_SAID);
    expect(await cursors.get(TENANT, MAPPING, 'INBOX')).toBeUndefined();
  });
});

describe('a message whose earlier key could not be looked up', () => {
  it('is asked about again on the next pass, not passed by', async () => {
    const source = mailbox();
    const m = migration(source);
    const real = m.target.findByNaturalKey.bind(m.target);
    let refuse = true;
    m.target.findByNaturalKey = (mailboxId, key) =>
      refuse ? Promise.reject(new Error('the destination could not be asked')) : real(mailboxId, key);
    await m.pass();
    expect(m.target.size()).toBe(1);
    expect(await m.failures()).toHaveLength(1);

    refuse = false;
    await m.pass();
    expect(m.target.size()).toBe(2);
    expect(await m.failures()).toEqual([]);
  });
});
