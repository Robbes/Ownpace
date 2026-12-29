// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE LINKS A REMOVED MEMBER MADE END WITH THEIR MEMBERSHIP (the owner,
 * 2026-12-24; found by the sweep of 2026-12-23, workplan 0006 §AH).
 *
 * A link is a bearer credential: whoever holds it may use it, and nothing
 * about it asks who made it (`mapping-link-store.ts`, `person-link-store.ts`).
 * So a link made by somebody who was then removed from the organisation kept
 * working until its date: a grant link for a day, a week or a month, and a
 * progress link for up to 180 days. The owner: *"end those links when the
 * member is removed."*
 *
 * WHAT ENDS, in the transaction that removes the member: every link they
 * made in that organisation that could still be used, of both kinds (a
 * person's, and a migration's from before those), for both purposes. It is
 * switched off as **Revoke** switches one off, so the list on the person's
 * page shows it *Revoked*, with when.
 *
 * WHAT STAYS:
 *
 *  - a link that could not be used any more anyway keeps the state its list
 *    shows: a grant link that was used (*Granted*), one that ran out, one
 *    revoked before;
 *  - THE PROGRESS PAGE OF SOMEBODY WHO GAVE ACCESS THEMSELVES. That page is
 *    where **Stop copying** stands (docs/grant-links.md, *When the person
 *    takes their access back*): the one place the person holds the access they
 *    gave. The page a grant hands over is not made by a member at all
 *    (`created_by` is `granted-by-link`), so no removal reaches it. And a
 *    progress link a member made by hand, for a person or a migration that a
 *    grant link was used for, stays as well, for the same reason;
 *  - links other members made, and this member's in another organisation.
 *
 * THE ONE LINK IS BOTH (workplan 0176 T4; ADR-0035, amended 2026-12-29). A
 * person's page makes one link, which asks and is then the person's own
 * page. It is a link that could still give access, and it is where **Stop
 * copying** stands. So it is taken apart: for somebody who gave access it
 * **stops asking** (`asks_until` is now) and stays their page; for somebody
 * who gave none it is switched off whole, as a progress link for somebody who
 * only follows always was. Nothing marks a one link as used, so *gave access*
 * is read from what the person holds: a migration of theirs with a way in of
 * its own (`mailbox_mapping.source_secret_ref`, which only a link's ending
 * writes), or a destination they connected (`person_granted_connection`). A
 * used grant link counts as it did. The same reading keeps a progress link
 * made by hand for such a person.
 *
 * ONE STATEMENT FOR EVERY DOOR. The Team page's *Remove* runs it through its
 * own transaction (`endLinksMadeBy`); `operator.sh leave` sends the same text
 * over the owner's connection (`LINKS_MADE_BY_END`, `scripts/operator.ts`).
 */

import { sql, type SQL } from 'drizzle-orm';
import type { PgDatabase } from '@openmig/ledger/db';

/** The two tables of links, and the column that says whose link a row is. */
export const LINK_TABLES = [
  { table: 'person_link', its: 'person_id' },
  { table: 'mapping_link', its: 'mapping_id' },
] as const;

/**
 * Whether row `l` is the page of somebody who gave access through a link: a
 * `view` row for a person, or a migration, that a grant link was used for.
 */
const aGrantLinkWasUsed = (table: string, its: string): string =>
  `EXISTS (SELECT 1 FROM ${table} g
            WHERE g.tenant_id = l.tenant_id AND g.${its} = l.${its}
              AND g.purpose = 'grant' AND g.used_at IS NOT NULL)`;

/**
 * And for a person, what they hold, since the one link is never used up: a
 * migration of theirs with a way in of its own, or a destination they
 * connected with their own password.
 */
const THE_PERSON_HOLDS_ACCESS_THEY_GAVE = `(
              EXISTS (SELECT 1 FROM person_migration pm
                        JOIN mailbox_mapping m ON m.id = pm.mapping_id AND m.tenant_id = pm.tenant_id
                       WHERE pm.tenant_id = l.tenant_id AND pm.person_id = l.person_id
                         AND m.source_secret_ref IS NOT NULL)
              OR EXISTS (SELECT 1 FROM person_granted_connection c
                          WHERE c.tenant_id = l.tenant_id AND c.person_id = l.person_id))`;

/** The page of somebody who gave access, which stays (the header). */
const A_PAGE_THAT_STAYS = `(l.purpose = 'view' AND (${aGrantLinkWasUsed('person_link', 'person_id')}
              OR ${THE_PERSON_HOLDS_ACCESS_THEY_GAVE}))`;

/**
 * The statement, per table: `$1` the organisation, `$2` the subject, `$3` now.
 * Answers one row for each link it ended, and for each one link whose asking
 * it ended.
 */
export const LINKS_MADE_BY_END: Readonly<Record<(typeof LINK_TABLES)[number]['table'], string>> = {
  // A page that stays is left as it is, unless it still asks: then its
  // asking ends now, and it stays. Everything else is switched off.
  person_link: `UPDATE person_link l
        SET revoked_at = CASE WHEN ${A_PAGE_THAT_STAYS} THEN l.revoked_at ELSE $3::timestamptz END,
            asks_until = CASE WHEN ${A_PAGE_THAT_STAYS} THEN $3::timestamptz ELSE l.asks_until END
      WHERE l.tenant_id = $1::uuid
        AND l.created_by = $2
        AND l.revoked_at IS NULL
        AND l.expires_at > $3
        AND NOT (l.purpose = 'grant' AND l.used_at IS NOT NULL)
        AND NOT (${A_PAGE_THAT_STAYS} AND (l.asks_until IS NULL OR l.asks_until <= $3))
     RETURNING l.id`,
  mapping_link: `UPDATE mapping_link l
        SET revoked_at = $3
      WHERE l.tenant_id = $1::uuid
        AND l.created_by = $2
        AND l.revoked_at IS NULL
        AND l.expires_at > $3
        AND NOT (l.purpose = 'grant' AND l.used_at IS NOT NULL)
        AND NOT (l.purpose = 'view' AND ${aGrantLinkWasUsed('mapping_link', 'mapping_id')})
     RETURNING l.id`,
};

/** The statement's text with its numbered values, as one this driver sends. */
function withValues(text: string, values: readonly unknown[]): SQL {
  // Odd places hold a number: `a $1 b $2 c` splits to a, 1, b, 2, c.
  return sql.join(
    text.split(/\$(\d+)/).map((part, place) => (place % 2 === 1 ? sql`${values[Number(part) - 1]}` : sql.raw(part))),
  );
}

/** How many links ended, of each kind. */
export interface LinksEnded {
  readonly personLinks: number;
  readonly migrationLinks: number;
}

/**
 * End the links this subject made in this organisation, in the caller's
 * transaction, whose scope is that organisation.
 */
export async function endLinksMadeBy(
  db: PgDatabase,
  input: { readonly tenantId: string; readonly userId: string; readonly now?: Date },
): Promise<LinksEnded> {
  const now = input.now ?? new Date();
  const ended = async (table: (typeof LINK_TABLES)[number]['table']): Promise<number> => {
    const answer = (await db.execute(withValues(LINKS_MADE_BY_END[table], [input.tenantId, input.userId, now]))) as unknown as {
      rows: unknown[];
    };
    return answer.rows.length;
  };
  return { personLinks: await ended('person_link'), migrationLinks: await ended('mapping_link') };
}
