// Copyright 2026 The Ownpace authors (Apache-2.0)
import { letterKeyHash, naturalKeyHash, sentAtAnotherMoment, type RunReindex } from '@openmig/shared';

/**
 * Reindex / adopt existing target items into the ledger — workplan 0001, T9 (ADR-0020).
 *
 * Rebuilds idempotency state FROM THE TARGET so a fresh install (empty ledger) does not re-copy
 * what is already there. Non-destructive: reads the target, writes only the ledger.
 */
export const reindexFromTarget: RunReindex = async (deps) => {
  const { tenantId, mappingId, reindexer, ledger } = deps;
  // 'email' by default for the callers that predate the domain field; the
  // reindexer handed in decides what is actually being read either way.
  const domain = deps.domain ?? 'email';
  let scanned = 0;
  let adopted = 0;
  let alreadyKnown = 0;

  for await (const entry of reindexer.listEntries()) {
    scanned++;
    let nkh = naturalKeyHash(entry.naturalKey);
    let known = await ledger.find(tenantId, mappingId, domain, nkh);
    // Another email with the same Message-ID, which a scanner can give every scan: it has a key of its own (0092 T17).
    if (known && domain === 'email' && sentAtAnotherMoment(known.sentAt, entry.sentAt)) {
      nkh = letterKeyHash(entry.naturalKey, entry.sentAt!);
      known = await ledger.find(tenantId, mappingId, domain, nkh);
    }
    if (known) {
      alreadyKnown++;
      continue;
    }
    await ledger.recordIfAbsent({
      tenantId,
      itemType: domain,
      mappingId,
      naturalKeyHash: nkh,
      // Already in hand — this loop hashes it one line up. An adopted row is
      // one the owner will see on the confirmed list like any other, so it
      // carries the same identifier.
      naturalKey: entry.naturalKey,
      contentHash: entry.contentHash ?? '',
      targetId: entry.targetId,
      ...(entry.sentAt !== undefined ? { sentAt: entry.sentAt } : {}),
      createdAt: new Date().toISOString(),
    });
    adopted++;
  }

  return { scanned, adopted, alreadyKnown };
};
