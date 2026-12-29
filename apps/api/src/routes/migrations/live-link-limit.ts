// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AS MANY LIVE GRANT LINKS AS THE TIER RUNS MIGRATIONS (workplan 0108 T8 (d);
 * the owner, 2026-09-24: "the Recommended"), where a link is issued.
 *
 * A grant link is a bearer credential that asks a stranger to give Google
 * access, and an organisation could mint them without end. It may now hold as
 * many that can still be used as its tier runs migrations at the same time, or
 * the operator's number for it (`grant-link-allowance.ts` in managed). A
 * progress link is never held to it: it grants nothing.
 *
 * Its own module, beside the routes rather than inside one, so the one thing
 * that has to be proved on a real database with two connections, the lock,
 * can be run there without an HTTP server around it
 * (`one-issue-at-a-time.integration.test.ts`).
 */

import { sql } from 'drizzle-orm';
import { countLiveGrantLinks } from '@openmig/ledger';
import type { PgDatabase } from '@openmig/ledger/db';
import {
  askAgainThroughPersonLink,
  countLivePersonGrantLinks,
  issuePersonLink,
  lastDayOf,
  liveGrantLinkLimit,
  onePersonLinkAsksNow,
  type LiveLinkLimit,
  type OneLinkChanged,
} from '@openmig/managed';

/**
 * Every grant link an organisation holds that can still be used: a person's
 * (managed `person_link`, ADR-0035's amendment of 2026-09-29), and a
 * migration's (the ledger's `mapping_link`) sent before the person's replaced
 * it (the owner, 2026-10-03), which is honoured, and counted, until it
 * expires. A person's counts once, whatever number of migrations it covers.
 * Read under the lock below.
 */
export async function liveGrantLinks(db: PgDatabase, tenantId: string): Promise<number> {
  return (await countLiveGrantLinks(db, tenantId)) + (await countLivePersonGrantLinks(db, tenantId));
}

/** What issuing came to: a link, or the organisation at its limit and nothing written. */
export type PersonIssueOutcome =
  | { readonly kind: 'issued'; readonly issued: Awaited<ReturnType<typeof issuePersonLink>> }
  | { readonly kind: 'at_the_limit'; readonly live: number; readonly allowed: LiveLinkLimit };

/**
 * Mint a person's link in the organisation's own transaction: a grant link
 * only while the organisation holds fewer live ones than it may (0108 T8 (d)),
 * a progress link always. Since the owner's answer of 2026-10-03 it is the one
 * link issued (ADR-0035, amended 2026-09-29).
 *
 * The one link asks, so it is held to the limit as a grant link is, and
 * counts once while it asks (workplan 0176 T4, §8.3; managed migration 0082).
 *
 * The limit is held in the transaction that writes, one issue at a time per
 * organisation: the lock is taken before the count, so a second issue waits
 * for the first to commit and then counts what it wrote. Without it, two
 * clicks at once would each count the same number and both be the last one
 * allowed. `pg_advisory_xact_lock` is released at COMMIT or ROLLBACK, which a
 * transaction pooler keeps to one connection.
 */
export async function issuePersonLinkWithinTheLimit(
  db: PgDatabase,
  input: Parameters<typeof issuePersonLink>[1],
): Promise<PersonIssueOutcome> {
  if (input.purpose === 'grant' || (input.asksUntil ?? null) !== null) {
    await db.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${`grant-links:${input.tenantId}`}, 0))`,
    );
    const live = await liveGrantLinks(db, input.tenantId);
    const allowed = await liveGrantLinkLimit(db, input.tenantId);
    if (live >= allowed.limit) return { kind: 'at_the_limit', live, allowed };
  }
  return { kind: 'issued', issued: await issuePersonLink(db, input) };
}

/** What a member's *Ask again* came to: the link's new dates, why nothing changed, or the limit. */
export type AskAgainOutcome = OneLinkChanged | { readonly kind: 'at_the_limit'; readonly live: number; readonly allowed: LiveLinkLimit };

/**
 * A member's *Ask again* on a person's one link (workplan 0176 §8.4), within
 * the limit. A link that still asks counts already, and asking on is no new
 * link. One whose ask date has passed counts again from this press, so it is
 * held to the limit as a new link that asks would be, under the same lock.
 */
export async function askAgainWithinTheLimit(
  db: PgDatabase,
  input: Parameters<typeof askAgainThroughPersonLink>[1],
): Promise<AskAgainOutcome> {
  await db.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`grant-links:${input.tenantId}`}, 0))`);
  const asksNow = await onePersonLinkAsksNow(db, input);
  if (asksNow === false) {
    const live = await liveGrantLinks(db, input.tenantId);
    const allowed = await liveGrantLinkLimit(db, input.tenantId);
    if (live >= allowed.limit) return { kind: 'at_the_limit', live, allowed };
  }
  return askAgainThroughPersonLink(db, input);
}

/**
 * The owner's sentence when an organisation holds as many live grant links as
 * it may (workplan 0108 T8 (d); the owner, 2026-09-24: "the Recommended"):
 * how many there are, how many it may hold and why, and what makes room. A
 * progress link is never refused by it: it grants nothing.
 */
export function atTheLimit(live: number, allowed: LiveLinkLimit): string {
  const why =
    allowed.from.kind === 'tier'
      ? `as many as its plan, ${allowed.from.tier.name}, runs migrations at the same time`
      : allowed.from.kind === 'past_the_table'
        ? 'the most any plan allows'
        : allowed.from.kind === 'room'
          ? allowed.from.until
            ? `as many as the room set for this organisation through ${lastDayOf(allowed.from.until)} runs migrations at the same time`
            : 'as many as the room set for this organisation runs migrations at the same time'
          : allowed.from.until
            ? `the number set for this organisation through ${lastDayOf(allowed.from.until)}`
            : 'the number set for this organisation';
  return (
    `This organisation has ${live} grant ${live === 1 ? 'link' : 'links'} that can still be used, ` +
    `and may hold ${allowed.limit} at once: ${why}. ` +
    'Revoke one that is no longer needed, or wait until one is used or expires.'
  );
}
