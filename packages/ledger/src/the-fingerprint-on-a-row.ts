// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE FINGERPRINT ON A ROW, WHERE IT IS OF ITS ITEM (0058 T24, 2027-01-01).
 *
 * A large file goes by as a stream, and nobody holds it. Until this day the writer did not always say what it had counted on the
 * way, and then the row got the fingerprint of a file without content: where the first try had failed, where the file was
 * written again after a change, and of every large file over JMAP. Nothing was wrong with the copy. But the check before the
 * switch called it a copy that differs, and the list of what the new provider can confirm did too.
 *
 * Such a row says nothing of its file, so nothing is compared with it. Only a file that really has no content has that
 * fingerprint and a size of nought.
 */

import { sql } from 'drizzle-orm';
import { item } from './schema-pg.ts';

/** The sha256 of no bytes at all. */
const OF_NOTHING = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

/** The fingerprint of the item as it was read, or the empty text where the row has none of it. */
export const ITS_FINGERPRINT = sql<string>`CASE WHEN ${item.contentHash} = ${OF_NOTHING} AND ${item.sizeBytes} > 0 THEN '' ELSE coalesce(${item.contentHash}, '') END`;
