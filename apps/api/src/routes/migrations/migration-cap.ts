// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * AS MANY MIGRATIONS AS THE MACHINE WAS SIZED FOR (workplan 0143 T2a, the
 * alpha minimum).
 *
 * Every tester's migrations run on one machine, and nothing limited how many
 * one organisation could create: the tick enqueues every migration that is
 * due, and each pass holds memory and connections while it runs (0143 §1, "No
 * organisation has a limit it cannot raise"). The organisation's own
 * `settings.maxMappings` looked like such a limit and limited nothing: nothing
 * read it, and an owner could write any number into it.
 *
 * So creating a migration is refused once the organisation already has
 * `MAX_MIGRATIONS_PER_ORGANISATION` that are not finished, which is every
 * status but `done`. A draft counts, because it is one press from running.
 * The number is the deployment's, not the organisation's: twelve, what Free
 * runs at the same time since the owner's decision of 2026-12-06, which counts
 * plans in people and each person as twelve (`MANAGED_TIERS`, and `people: 1`
 * in `site/prices.mjs`; its test holds the two equal). It was six from
 * 2026-10-14, Free's *"six at the same time"*, and T0's provisional five
 * before that.
 *
 * ## One organisation's number: the room an operator gave it
 *
 * A family of five can need more than twelve, and the only way to give one
 * organisation more was to raise the number for every organisation and start
 * the API again (the sweep of 2026-12-23, 0006 §AH, question 2). So the cap of
 * one organisation is the deployment's number, or the room an operator gave
 * it for migrations at the same time when that is more, while that room stands
 * (`operator.sh ceilings`, `ceiling-override.ts`): `capOfOrganisation`.
 *
 * NEVER THE PLAN IT PICKED (the owner, 2026-12-25: *"A"*). The owner's first
 * answer, on 2026-12-24, was that the number follows the plan, as Free's
 * twelve does. During the Alpha picking a plan costs nothing, so a limit that
 * followed the pick would be one anybody raises for themselves. Until plans
 * are paid for, only an operator's room raises it.
 *
 * The room's number is *migrations at the same time*, which the path ceiling
 * counts per kind of data and this cap counts per migration: the reading the
 * default has had from the start, twelve being what Free runs at the same
 * time. Room is room past the deployment's number, never less than it.
 *
 * The cap is held in the transaction that writes, one create at a time per
 * organisation, as `live-link-limit.ts` holds the grant links: the lock is
 * taken before the count, so a second create waits for the first to commit
 * and then counts what it wrote. Without it, two presses at once would each
 * count the same number and both be the last one allowed.
 */

import { and, count, eq, ne, sql } from 'drizzle-orm';
import * as schema from '@openmig/ledger';
import type { PgDatabase } from '@openmig/ledger';
import { readStandingRoom, type Room } from '@openmig/managed';
import type { Bilingual } from '@openmig/shared';

/**
 * Twelve, one person on Free (the owner's decision of 2026-12-06). Was six
 * (2026-10-14), and T0's provisional five before that (accepted 2026-09-27,
 * 0143 open question 1).
 */
export const DEFAULT_MAX_MIGRATIONS_PER_ORGANISATION = 12;

/**
 * The deployment's cap, from `MAX_MIGRATIONS_PER_ORGANISATION`: unset or empty
 * is the default. Anything but a whole number of at least 1 is refused loudly,
 * as `LEDGER_RETENTION_DAYS` is: an operator who wrote `ten` believes the cap
 * is ten, and quietly holding twelve instead is found out by a tester.
 */
export function maxMigrationsPerOrganisationFromEnv(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === '') return DEFAULT_MAX_MIGRATIONS_PER_ORGANISATION;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) {
    throw new Error(
      `MAX_MIGRATIONS_PER_ORGANISATION must be a whole number, at least 1 — got ${JSON.stringify(raw)}. ` +
        `Leave it unset for the default of ${DEFAULT_MAX_MIGRATIONS_PER_ORGANISATION}.`,
    );
  }
  return n;
}

/**
 * The cap where an operator gave room: the higher of the deployment's number
 * and the room's migrations at the same time. Without room, the deployment's.
 */
export function capWithRoom(deployment: number, room: Pick<Room, 'paths'> | null): number {
  return room === null ? deployment : Math.max(deployment, room.paths);
}

/**
 * THE CAP OF ONE ORGANISATION, read inside its own transaction, under its
 * policy: the deployment's number, or the room an operator gave it when that
 * is more and still stands. The plan it picked is not read (the header).
 */
export async function capOfOrganisation(
  db: PgDatabase,
  tenantId: string,
  deployment: number,
  now: Date = new Date(),
): Promise<number> {
  return capWithRoom(deployment, await readStandingRoom(db, tenantId, now));
}

/** The organisation already has as many unfinished migrations as it may. Nothing was written. */
export class PastTheCap extends Error {
  readonly unfinished: number;
  readonly cap: number;
  /** The same sentence in both languages; `message` is its English. */
  readonly said: Bilingual;

  constructor(unfinished: number, cap: number) {
    const said = pastTheCapSaid(unfinished, cap);
    super(said.en);
    this.name = 'PastTheCap';
    this.unfinished = unfinished;
    this.cap = cap;
    this.said = said;
  }
}

/**
 * THE ORGANISATION'S MIGRATIONS LOCK: one create at a time per organisation,
 * and the doors that mark it as a test, or no longer (workplan 0162 T1,
 * `test-organisation.ts`), one at a time with them. A mark asks whether the
 * organisation holds a migration under it, and a create reads the
 * organisation's marker under it, so the two are decided one after the other:
 * a migration is never made in an organisation while it is being marked, and
 * misses the marker. `pg_advisory_xact_lock` is released at COMMIT or ROLLBACK,
 * which a transaction pooler keeps to one connection.
 *
 * The key is the organisation's id as the database spells it
 * (`::uuid::text`, lower case), never as the request did: the create's id
 * comes from the `X-Ownpace-Tenant` header and a mark's from the support
 * page's path, and an id in capitals names the same organisation. Keyed on the
 * text as given, `ABC…` and `abc…` took two locks, and two creates, or a
 * create and a mark, could pass each other (0162 T1's review), which also let
 * two creates past `MAX_MIGRATIONS_PER_ORGANISATION` at once.
 */
export async function holdTheOrganisationsMigrations(db: PgDatabase, tenantId: string): Promise<void> {
  await db.execute(
    sql`SELECT pg_advisory_xact_lock(hashtextextended('migrations:' || ${tenantId}::uuid::text, 0))`,
  );
}

/**
 * Hold the cap in the create's own transaction, before anything is written:
 * take the organisation's migrations lock, read what this organisation may
 * have (`capOfOrganisation`: the deployment's number, or an operator's room
 * when that is more), count its unfinished migrations, and throw `PastTheCap`
 * when there is no room. `deployment` is the deployment's number; the error
 * carries the number that was held.
 */
export async function holdTheCap(db: PgDatabase, tenantId: string, deployment: number): Promise<void> {
  await holdTheOrganisationsMigrations(db, tenantId);
  const cap = await capOfOrganisation(db, tenantId, deployment);
  const [row] = await db
    .select({ unfinished: count() })
    .from(schema.mailboxMapping)
    .where(
      and(eq(schema.mailboxMapping.tenantId, tenantId), ne(schema.mailboxMapping.status, 'done')),
    );
  const unfinished = Number(row?.unfinished ?? 0);
  if (unfinished >= cap) throw new PastTheCap(unfinished, cap);
}

/**
 * What a tester reads: how many there are, how many may be, and what makes
 * room, in both languages (the owner, 2026-10-14: written for a tester, and
 * "contact us" where it said "ask whoever runs this service"). The answer
 * carries the Dutch beside the English as `messageNl`, the shape the link
 * holder's refusals already use (`link-holder-refusals.ts`).
 */
export function pastTheCapSaid(unfinished: number, cap: number): Bilingual {
  const these = unfinished === 1 ? 'migration that is' : 'migrations that are';
  const deze = unfinished === 1 ? 'migratie die' : 'migraties die';
  return {
    en:
      `This organisation has ${unfinished} ${these} not finished, and may have ${cap} at once. ` +
      'Finish or delete one before you add another, or contact us if you need more at once.',
    nl:
      `Deze organisatie heeft ${unfinished} ${deze} nog niet ${unfinished === 1 ? 'is' : 'zijn'} afgerond, ` +
      `en mag er ${cap} tegelijk hebben. Rond er een af of verwijder er een voordat u een nieuwe ` +
      'toevoegt, of neem contact met ons op als u er meer tegelijk nodig hebt.',
  };
}

/** The English of `pastTheCapSaid`, which `message` carries. */
export function pastTheCap(unfinished: number, cap: number): string {
  return pastTheCapSaid(unfinished, cap).en;
}
