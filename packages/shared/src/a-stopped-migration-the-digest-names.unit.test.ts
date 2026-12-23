// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A MIGRATION THAT STOPPED WAITS ON SOMEBODY, AND THE COUNTS SAID NOTHING OF IT
 * (2026-12-23).
 *
 * `wantsAttention` counted queues: deletions, moves, failed items. A migration
 * whose sign-in had ended has nothing in any of them, so the digest left it
 * out, *Needs you* said *Nothing is waiting. Every migration is running by
 * itself*, and it copied nothing until its owner acted. A data type whose last
 * pass failed for a cause only a person can end is now one thing that waits,
 * in the word its own card uses (*Failed*), however many data types it is.
 */

import { describe, it, expect } from 'vitest';
import { renderDigest, summariseQueues, wantsAttention, type QueueReads } from './notifications.ts';

const quiet: QueueReads = {
  deletions: [],
  moves: [],
  failures: [],
  pendingDecisions: 0,
  status: 'active',
  blindSpots: [],
};

describe('a migration that failed until somebody acts, in the digest', () => {
  it('is carried, and is on its own reason enough to send', () => {
    const m = summariseQueues({ id: 'm-1', name: 'Acme' }, { ...quiet, failing: ['email', 'file'] });
    expect(m.failing).toEqual(['email', 'file']);
    expect(wantsAttention(m)).toBe(true);
    expect(renderDigest([m], 'en', 'weekly')).toBeDefined();
  });

  it('is left out when there is none, and then asks nobody', () => {
    const m = summariseQueues({ id: 'm-1' }, { ...quiet, failing: [] });
    expect('failing' in m).toBe(false);
    expect(wantsAttention(m)).toBe(false);
  });

  it('names each data type in the reader’s language, before what waits in a queue', () => {
    const m = summariseQueues(
      { id: 'm-1', name: 'Acme' },
      { ...quiet, failing: ['email', 'calendar'], moves: [{}, {}] },
    );
    const en = renderDigest([m], 'en', 'daily')!.body.split('\n');
    const at = en.indexOf('  - failed, and does not go on without you (its page says what you can do): Email, Calendar');
    expect(at).toBe(en.indexOf('Migration: Acme') + 1);
    expect(en[at + 1]).toBe('  - 2 moves to acknowledge');
    expect(renderDigest([m], 'nl', 'daily')!.body).toContain(
      '  - mislukt, en gaat niet verder zonder u (op de pagina van de migratie staat wat u kunt doen): E-mail, Agenda',
    );
  });
});
