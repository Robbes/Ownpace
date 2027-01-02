// Copyright 2027 The Ownpace authors (Apache-2.0)

/**
 * WHAT ITS OWNER CHOSE TO MIGRATE WITHOUT, AS A LIST OR A COUNT SAYS IT (§11.2, 0058 T28).
 *
 * Not one whose name another file has had since. Its row stands aside then, under a key with its number in it, to know the file by
 * if it is there again, and `superseded_by_natural_key_hash` says whose name it is now. That file has a row of its own. A report that
 * named the first one as well said of *big.zip* that it was not copied, with *big.zip* in the new account.
 */

import { and, eq, isNotNull, isNull, not, or } from 'drizzle-orm';
import { item } from './schema-pg.ts';

/** Left behind, and still the one that has its name. */
export const IS_LEFT_BEHIND = and(eq(item.status, 'left_behind'), isNull(item.supersededByNaturalKeyHash))!;

/** Its copy is not ours any more by its owner's own hand in the new account, and another file has its name since (0058 T30). No press is on that row. */
const WENT_BY_THEIR_OWN_HAND = and(eq(item.status, 'tombstoned'), isNotNull(item.supersededByNaturalKeyHash), isNull(item.deletionAppliedAt))!;

/**
 * Any row but one that gave its name away: no list speaks of that one. Nor of a try that is over (`superseded`). Its file has another name
 * by now, and a row of its own under that one. The confirmed list called it *Never placed*, with the file itself in the new account.
 */
export const HAS_ITS_NAME = not(or(eq(item.status, 'superseded'), and(eq(item.status, 'left_behind'), isNotNull(item.supersededByNaturalKeyHash)), WENT_BY_THEIR_OWN_HAND)!);
