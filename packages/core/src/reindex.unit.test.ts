// Copyright 2026 The Ownpace authors (Apache-2.0)
import { describe, it, expect } from 'vitest';
import { asMappingId, asTenantId, type ReindexDeps } from '@openmig/shared';
import { reindexFromTarget } from './reindex.ts';
import { runShadowPass } from './reconcile.ts';
import { MemoryLedger, MemorySource, MemoryTarget } from './__testing__/memory.ts';

describe('reindexFromTarget (lost-ledger recovery)', () => {
  it('adopts existing target items into an empty ledger; a later pass creates nothing', async () => {
    // Populate the target via a normal pass.
    const source = new MemorySource();
    source.add({ folderPath: 'INBOX', messageId: '<a@x>', rfc822: 'Subject: A\r\n\r\nhello' });
    source.add({ folderPath: 'INBOX', messageId: '<b@x>', rfc822: 'Subject: B\r\n\r\nworld' });
    const target = new MemoryTarget();
    const ledger = new MemoryLedger();
    const id = { tenantId: asTenantId('t1'), mappingId: asMappingId('m1') };
    await runShadowPass({
      sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true, ...id, source, target, ledger });
    expect(target.size()).toBe(2);

    // Simulate a lost ledger, then reindex from the target.
    ledger.clear();
    const reindexDeps: ReindexDeps = { ...id, reindexer: target, ledger };
    const r = await reindexFromTarget(reindexDeps);
    expect(r).toMatchObject({ scanned: 2, adopted: 2, alreadyKnown: 0 });
    expect(ledger.size()).toBe(2);

    // A subsequent pass creates nothing (everything already adopted).
    const pass = await runShadowPass({
      sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true, ...id, source, target, ledger });
    expect(pass.created).toBe(0);

    // Reindexing again is a no-op.
    const r2 = await reindexFromTarget(reindexDeps);
    expect(r2).toMatchObject({ adopted: 0, alreadyKnown: 2 });
  });

  it('of several emails with one Message-ID makes a row for each, and the next pass finds all of them (0092 T17)', async () => {
    const scan = (page: number) => ({ folderPath: 'INBOX', messageId: '<scan@printer>', rfc822: `Message-ID: <scan@printer>\r\nDate: Fri, 01 Jan 2027 09:00:0${page} GMT\r\n\r\npage ${page}` });
    const source = new MemorySource();
    for (const page of [1, 2, 3]) source.add(scan(page));
    const target = new MemoryTarget();
    const ledger = new MemoryLedger();
    const id = { tenantId: asTenantId('t1'), mappingId: asMappingId('m1') };
    const pass = () => runShadowPass({ sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true, ...id, source, target, ledger });
    await pass();
    expect(target.size()).toBe(3);
    ledger.clear();
    expect(await reindexFromTarget({ ...id, reindexer: target, ledger })).toMatchObject({ scanned: 3, adopted: 3, alreadyKnown: 0 });
    expect([...ledger.rows.values()].map(({ sentAt }) => sentAt).sort()).toEqual([1, 2, 3].map((page) => Date.parse('2027-01-01T09:00:00Z') / 1000 + page));
    expect((await reindexFromTarget({ ...id, reindexer: target, ledger })).adopted).toBe(0);
    source.add(scan(4));
    expect([(await pass()).created, target.size()]).toEqual([1, 4]);
  });

  it('adopts into the domain it was given, not always email (the CLI doorway needs this)', async () => {
    // The reindexer was mail-only by hard-coded 'email' until the doorway
    // existed (0026 T1 item 5); the CLI runs one reindex per domain whose
    // target can enumerate itself, so the domain must be injectable.
    const source = new MemorySource();
    source.add({ folderPath: 'INBOX', messageId: '<a@x>', rfc822: 'Subject: A\r\n\r\nhello' });
    const target = new MemoryTarget();
    const ledger = new MemoryLedger();
    const id = { tenantId: asTenantId('t1'), mappingId: asMappingId('m1') };
    await runShadowPass({
      sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true, ...id, source, target, ledger });
    ledger.clear();

    const r = await reindexFromTarget({ ...id, reindexer: target, ledger, domain: 'calendar' });
    expect(r).toMatchObject({ scanned: 1, adopted: 1 });

    // The row landed under 'calendar': an email-domain pass does NOT see it
    // and creates its copy afresh — which is exactly why the CLI must pair
    // each reindexer with its own domain.
    const pass = await runShadowPass({
      sourceIsAuthorityOnExistence: true, stillTheAuthority: async () => true, ...id, source, target, ledger });
    expect(pass.created + (pass.adopted ?? 0)).toBe(1);
  });
});
