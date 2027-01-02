// Copyright 2027 The Ownpace authors (Apache-2.0)

/**
 * WHAT ITS OWNER CHOSE TO MIGRATE WITHOUT, AS A LIST OR A COUNT SAYS IT (§11.2, 0058 T28).
 *
 * Not one whose name another file has had since. Its row stands aside then, under a key with its number in it, to know the file by
 * if it is there again, and `superseded_by_natural_key_hash` says whose name it is now. That file has a row of its own. A report that
 * named the first one as well said of *big.zip* that it was not copied, with *big.zip* in the new account.
 */

import { and, eq, isNotNull, isNull, not } from 'drizzle-orm';
import { item } from './schema-pg.ts';

/** Left behind, and still the one that has its name. */
export const IS_LEFT_BEHIND = and(eq(item.status, 'left_behind'), isNull(item.supersededByNaturalKeyHash))!;

/** Any row but one that gave its name away: no list speaks of that one. */
export const HAS_ITS_NAME = not(and(eq(item.status, 'left_behind'), isNotNull(item.supersededByNaturalKeyHash))!);
