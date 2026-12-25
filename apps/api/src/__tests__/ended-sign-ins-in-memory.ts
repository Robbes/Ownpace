// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The list of ended sign-ins, kept in memory, for a unit test that verifies a
 * token and has no database (`__setEndedSignInsForTests`).
 *
 * It names a sign-in by the product's own digest (`signInDigest`), so a test
 * that signs out with it holds the same rule the database's list does: the
 * signed part names the sign-in, however its signature is written.
 */

import { signInDigest } from '@openmig/managed';
import type { EndedSignIns } from '../middleware/auth.ts';

export interface EndedSignInsInMemory extends EndedSignIns {
  /** Each ended sign-in's digest, with the end its token names (null for none). */
  readonly ended: Map<string, Date | null>;
  /** Every token the list was asked about, in order. */
  readonly asked: string[];
}

export function endedSignInsInMemory(): EndedSignInsInMemory {
  const ended = new Map<string, Date | null>();
  const asked: string[] = [];
  return {
    ended,
    asked,
    wasEnded: async (token) => {
      asked.push(token);
      return ended.has(signInDigest(token));
    },
    end: async (token, tokenEndsAt) => {
      const digest = signInDigest(token);
      if (!ended.has(digest)) ended.set(digest, tokenEndsAt);
    },
  };
}
