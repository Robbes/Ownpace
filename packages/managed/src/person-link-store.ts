// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A PERSON'S LINK (ADR-0035, amended 2026-09-29; workplan 0153 T5 (b); managed
 * migration 0034).
 *
 * The owner, asked after *Start a migration* sent one person two links for one
 * Google account: "yes, a per-person link instead of the per-migration links".
 * A person grants their own accounts, so the link is theirs: one grant link
 * and one progress link for all of a person's migrations.
 *
 * It is the ledger's `mapping-link-store.ts` again, with the person where the
 * migration was, and every mechanic that makes a bearer credential survivable
 * is that file's, by name, so the two cannot drift: the secret is made,
 * hashed at rest and compared in constant time there
 * (`mintLinkSecret`, `hashLinkSecret`, `linkSecretMatches`); it is shown once,
 * at issue; it expires on the owner's date; it is revocable, and revocation is
 * re-checked when it is spent; its four states are `linkState`'s; and every
 * failure answers the one sentence (`MAPPING_LINK_REFUSAL`).
 *
 * ## A person's link says so in its first two characters
 *
 * A token is `p.<id>.<secret>`, where a migration's is `<id>.<secret>`. The
 * grant and progress pages keep their addresses (`/grant/…`, `/view/…`), and
 * the middleware tells the two kinds apart by the prefix before it reads
 * anything: each store's own shape refuses the other's token without touching
 * the database. A person's link can never be taken for a migration's, whose
 * verification grants exactly one migration.
 *
 * Managed-only, because `person` is (ADR-0036): the appliance moves one
 * implicit person and issues no grant links.
 *
 * ## A link that asks again (managed migration 0036)
 *
 * A grant link made while every account of the person's is connected asks
 * each of them again: a connection can stop working while its token is still
 * held, and since the owner's answer of 2026-10-03 (*"yes, replace the
 * per-migration links"*) no migration's own link is made to ask instead. Such
 * a link remembers which migrations it asks for (`asksAgain`), each leaves the
 * list as its account is connected through the link
 * (`connectedThroughPersonLink`), and the link is spent once none is left. A
 * link made while something was not connected has none (`null`), and asks
 * only for that.
 *
 * ## One link for the whole journey (managed migration 0082)
 *
 * The owner, 2026-11-26: *"Yes, we work with one link."* (workplan 0176 T4,
 * §8). A person was sent one address that asked and one that showed, and the
 * first said *this link will not work again* once it was used. The one link
 * is a page (`view`) with an ask date (`asksUntil`):
 *
 * - it opens as the person's page for as long as it lives;
 * - it is taken where a link asks until its ask date, and no longer after;
 * - it is never spent: asking through it does not end the page;
 * - it may ask to connect again, as a grant link does (`asksAgain`);
 * - the live-link limit counts it once, while it asks.
 *
 * A link sent before keeps its own rule: a progress link has no ask date and
 * asks nothing, and a grant link is no page and is spent once.
 */

import { randomUUID } from 'node:crypto';
import { and, desc, eq, gt, isNotNull, isNull, or, sql } from 'drizzle-orm';
import {
  MAPPING_LINK_REFUSAL,
  hashLinkSecret,
  linkSecretMatches,
  linkState,
  mintLinkSecret,
  withMappingLink,
  type LedgerDriver,
  type MappingLinkPurpose,
  type MappingLinkSummary,
} from '@openmig/ledger';
import type { PgDatabase } from '@openmig/ledger/db';
import type { Pool } from 'pg';
import { personLink } from './schema-managed.ts';

/** `p.<id>.<secret>`: the only shape a person's link URL carries. */
const PERSON_TOKEN_SHAPE = /^p\.([0-9a-fA-F-]{36})\.([A-Za-z0-9_-]{16,})$/;

/** Whether a presented token is a person's link, by its shape alone. */
export function isPersonLinkToken(token: string | undefined): boolean {
  return PERSON_TOKEN_SHAPE.test(token ?? '');
}

/** What a verified person's link may say about itself. Never the hash. */
export interface VerifiedPersonLink {
  readonly id: string;
  readonly tenantId: string;
  readonly personId: string;
  readonly purpose: MappingLinkPurpose;
  readonly expiresAt: Date;
  /** The migrations it asks to connect again, or null: see the header. */
  readonly asksAgain: readonly string[] | null;
  /**
   * Until when the one link asks, or null for a link that has no such date:
   * a grant link, whose whole life is its asking, and a page that never asks.
   */
  readonly asksUntil: Date | null;
}

export type PersonLinkVerdict =
  | { readonly ok: true; readonly link: VerifiedPersonLink }
  | { readonly ok: false; readonly reason: string };

/** What the owner sees of a person's link: its state, never a secret, and until when the one link asks. */
export type PersonLinkSummary = MappingLinkSummary & { readonly asksUntil: Date | null };

/**
 * Mint a link for one person, in the owner's own tenant transaction, so the
 * tenant policies hold the insert. Returns the full token EXACTLY ONCE:
 * nothing stores it, and re-issue is the remedy for a lost one. `asksAgain`
 * is for a grant link made while every account of theirs is connected: the
 * migrations it asks to connect again.
 *
 * `madeFrom` is for a progress link the ending hands over after a sign-in:
 * the grant link it was signed in through, whose member its page names
 * (workplan 0176 T6; managed migration 0067), which the migration holds to a
 * progress link of the same organisation.
 *
 * `asksUntil` makes the one link (managed migration 0082): a page that also
 * asks until that date. Only a page takes one. A grant link's whole life is
 * its asking, so a date given for one is not written.
 */
export async function issuePersonLink(
  db: PgDatabase,
  input: {
    tenantId: string;
    personId: string;
    purpose: MappingLinkPurpose;
    createdBy: string;
    expiresAt: Date;
    asksAgain?: readonly string[] | null;
    madeFrom?: string | null;
    asksUntil?: Date | null;
  },
): Promise<{ id: string; token: string; expiresAt: Date; asksUntil: Date | null }> {
  const id = randomUUID();
  const secret = mintLinkSecret();
  const asksUntil = input.purpose === 'view' ? (input.asksUntil ?? null) : null;
  // Whatever asks may ask again: a grant link, and the one link.
  const asks = input.purpose === 'grant' || asksUntil !== null;
  await db.insert(personLink).values({
    id,
    tenantId: input.tenantId,
    personId: input.personId,
    purpose: input.purpose,
    secretHash: hashLinkSecret(secret),
    createdBy: input.createdBy,
    expiresAt: input.expiresAt,
    asksAgain: asks && input.asksAgain ? [...input.asksAgain] : null,
    madeFrom: input.purpose === 'view' ? (input.madeFrom ?? null) : null,
    asksUntil,
  });
  return { id, token: `p.${id}.${secret}`, expiresAt: input.expiresAt, asksUntil };
}

/**
 * Verify a person's link presented by somebody with no session, in a
 * link-scoped transaction: `app.current_link` is the id presented, and the
 * table's own `link_sees_itself` finds that row and no other. A malformed
 * token is refused without touching the database, and the secret is checked
 * before the state, so every refusal costs the same work and reads the same.
 */
export async function verifyPersonLink(
  source: LedgerDriver | Pool,
  token: string,
  expected: { purpose: MappingLinkPurpose; now?: Date },
): Promise<PersonLinkVerdict> {
  const refused = { ok: false, reason: MAPPING_LINK_REFUSAL } as const;
  const parsed = PERSON_TOKEN_SHAPE.exec(token ?? '');
  if (!parsed) return refused;
  const [, id, secret] = parsed as unknown as [string, string, string];
  const now = expected.now ?? new Date();

  const row = await withMappingLink(source, id, async (db) => {
    const rows = await db
      .select({
        id: personLink.id,
        tenantId: personLink.tenantId,
        personId: personLink.personId,
        purpose: personLink.purpose,
        secretHash: personLink.secretHash,
        expiresAt: personLink.expiresAt,
        usedAt: personLink.usedAt,
        revokedAt: personLink.revokedAt,
        asksAgain: personLink.asksAgain,
        asksUntil: personLink.asksUntil,
      })
      .from(personLink)
      .where(eq(personLink.id, id))
      .limit(1);
    return rows[0];
  });

  if (!row) return refused;
  if (!linkSecretMatches(secret, row.secretHash)) return refused;
  // The one link is a page that is taken where a link asks, for as long as
  // it lives (managed migration 0082). Until its ask date it asks for each
  // account not connected; after it, only for one whose connection stopped
  // by itself (workplan 0176 §8.4), which the door decides account by
  // account (`what-a-link-asks.ts`). Every other link is taken for its own
  // purpose only.
  const theOneLink = row.purpose === 'view' && row.asksUntil !== null;
  if (row.purpose !== expected.purpose && !(expected.purpose === 'grant' && theOneLink)) return refused;
  if (row.revokedAt) return refused;
  if (row.expiresAt.getTime() <= now.getTime()) return refused;
  // A grant link is spent once every account on it is granted; a progress
  // link is opened again and again, and so is the one link.
  if (row.purpose === 'grant' && row.usedAt) return refused;

  return {
    ok: true,
    link: {
      id: row.id,
      tenantId: row.tenantId,
      personId: row.personId,
      purpose: row.purpose,
      expiresAt: row.expiresAt,
      asksAgain: row.asksAgain,
      asksUntil: row.asksUntil,
    },
  };
}

/**
 * WHETHER SOMETHING CAN STILL BE GIVEN THROUGH A PERSON'S LINK, as a `WHERE`
 * for the table: a grant link that is not spent, or the one link, and never
 * one that is revoked or past its end. Wider than `personLinkStillAsks`: past
 * its ask date the one link still takes an account whose connection stopped
 * by itself (workplan 0176 §8.4). The endings hold a link to this again when
 * they write, and then ask the one rule about the account itself.
 */
export function personLinkStillTakes(now: Date) {
  return and(
    or(and(eq(personLink.purpose, 'grant'), isNull(personLink.usedAt)), and(eq(personLink.purpose, 'view'), isNotNull(personLink.asksUntil))),
    isNull(personLink.revokedAt),
    gt(personLink.expiresAt, now),
  );
}

/**
 * WHETHER A PERSON'S LINK STILL ASKS, as a `WHERE` for the table: a grant
 * link that is not spent, or the one link before its ask date (managed
 * migration 0082), and never one that is revoked or past its end. One rule
 * for every statement that has to hold a link to it again when it is spent
 * on: the endings of a sign-in and of a typed password, the live-link limit,
 * and the link whose tries the member's page counts. `verifyPersonLink`
 * decides the same for a presented token.
 */
export function personLinkStillAsks(now: Date) {
  return and(
    or(
      and(eq(personLink.purpose, 'grant'), isNull(personLink.usedAt)),
      and(eq(personLink.purpose, 'view'), gt(personLink.asksUntil, now)),
    ),
    isNull(personLink.revokedAt),
    gt(personLink.expiresAt, now),
  );
}

/**
 * Take migrations off what a link asks to connect again, once their account
 * has been connected through it, in the ending's tenant transaction. Answers
 * what is left: null for a link that asks only for what is not connected,
 * which has nothing to take off.
 */
export async function connectedThroughPersonLink(
  db: PgDatabase,
  input: { tenantId: string; linkId: string; mappingIds: readonly string[] },
): Promise<readonly string[] | null> {
  const where = and(eq(personLink.id, input.linkId), eq(personLink.tenantId, input.tenantId));
  const [row] = await db.select({ asksAgain: personLink.asksAgain }).from(personLink).where(where);
  if (!row || row.asksAgain === null) return null;
  const left = row.asksAgain.filter((id) => !input.mappingIds.includes(id));
  if (left.length < row.asksAgain.length) await db.update(personLink).set({ asksAgain: left }).where(where);
  return left;
}

/**
 * Spend a grant link, in the tenant transaction the verified row named, once
 * every account on it is granted. Revocation and expiry are re-checked in the
 * statement, so the owner's kill switch cannot lose a race against a consent
 * in flight, and `used_at IS NULL` makes a repeated call change nothing.
 *
 * Only a grant link is spent. The one link is a page (managed migration
 * 0082), and asking through it never ends the page: the statement names the
 * purpose, so no caller can spend one by its id.
 */
export async function spendPersonLink(
  db: PgDatabase,
  input: { tenantId: string; linkId: string; now?: Date },
): Promise<boolean> {
  const now = input.now ?? new Date();
  const updated = await db
    .update(personLink)
    .set({ usedAt: now })
    .where(
      and(
        eq(personLink.id, input.linkId),
        eq(personLink.tenantId, input.tenantId),
        eq(personLink.purpose, 'grant'),
        isNull(personLink.usedAt),
        isNull(personLink.revokedAt),
        gt(personLink.expiresAt, now),
      ),
    )
    .returning({ id: personLink.id });
  return updated.length > 0;
}

/**
 * The owner's kill switch, for one link of one person. Revoking a revoked link
 * changes nothing and answers false. The person is in the `WHERE`, so a link
 * id presented under another person of the same organisation revokes nothing.
 */
export async function revokePersonLink(
  db: PgDatabase,
  input: { tenantId: string; personId: string; linkId: string; now?: Date },
): Promise<boolean> {
  const now = input.now ?? new Date();
  const updated = await db
    .update(personLink)
    .set({ revokedAt: now })
    .where(
      and(
        eq(personLink.id, input.linkId),
        eq(personLink.tenantId, input.tenantId),
        eq(personLink.personId, input.personId),
        isNull(personLink.revokedAt),
      ),
    )
    .returning({ id: personLink.id });
  return updated.length > 0;
}

/** What a member's press on a person's link came to: its dates now, or why nothing changed. */
export type OneLinkChanged =
  | { readonly kind: 'changed'; readonly asksUntil: Date; readonly expiresAt: Date }
  /** A grant link or a progress link sent before: only the one link asks again, or is extended. */
  | { readonly kind: 'not_the_one_link' }
  /** Not this person's, revoked, or past its end. */
  | { readonly kind: 'no_such_link' };

/** A person's link that still works, held for a member's change. */
async function heldForAChange(
  db: PgDatabase,
  input: { tenantId: string; personId: string; linkId: string },
  now: Date,
): Promise<{ purpose: string; asksUntil: Date | null; expiresAt: Date } | null> {
  const [row] = await db
    .select({ purpose: personLink.purpose, asksUntil: personLink.asksUntil, expiresAt: personLink.expiresAt })
    .from(personLink)
    .where(
      and(
        eq(personLink.id, input.linkId),
        eq(personLink.tenantId, input.tenantId),
        eq(personLink.personId, input.personId),
        isNull(personLink.revokedAt),
        gt(personLink.expiresAt, now),
      ),
    )
    .for('update');
  return row ?? null;
}

/**
 * Whether a person's link counts against the organisation's live links now,
 * for the limit a member's *Ask again* is held to: null where there is no
 * such link, or it is not the one link.
 */
export async function onePersonLinkAsksNow(
  db: PgDatabase,
  input: { tenantId: string; personId: string; linkId: string; now?: Date },
): Promise<boolean | null> {
  const now = input.now ?? new Date();
  const row = await heldForAChange(db, input, now);
  if (!row || row.purpose !== 'view' || row.asksUntil === null) return null;
  return row.asksUntil.getTime() > now.getTime();
}

/**
 * A MEMBER ASKS AGAIN, ON THE SAME LINK (workplan 0176 T4, §8.4; D4 (a)).
 * After a person's own stop their link asks nothing for that account, and a
 * page never undoes a stop by itself. A member's press does: the asking is
 * open until `asksUntil`, the migrations named are asked for again, and the
 * page is taken along where it would end sooner, since a link cannot ask
 * past its own end (the table's check). What was named before is replaced:
 * the press says what is asked now.
 *
 * Only the one link: a grant link sent before is spent or still asking, and
 * a progress link never asked.
 */
export async function askAgainThroughPersonLink(
  db: PgDatabase,
  input: {
    tenantId: string;
    personId: string;
    linkId: string;
    asksUntil: Date;
    asksAgain: readonly string[] | null;
    now?: Date;
  },
): Promise<OneLinkChanged> {
  const now = input.now ?? new Date();
  const row = await heldForAChange(db, input, now);
  if (!row) return { kind: 'no_such_link' };
  if (row.purpose !== 'view' || row.asksUntil === null) return { kind: 'not_the_one_link' };
  const expiresAt = row.expiresAt.getTime() < input.asksUntil.getTime() ? input.asksUntil : row.expiresAt;
  await db
    .update(personLink)
    .set({
      asksUntil: input.asksUntil,
      expiresAt,
      asksAgain: input.asksAgain && input.asksAgain.length > 0 ? [...input.asksAgain] : null,
    })
    .where(and(eq(personLink.id, input.linkId), eq(personLink.tenantId, input.tenantId)));
  return { kind: 'changed', asksUntil: input.asksUntil, expiresAt };
}

/**
 * A MEMBER EXTENDS THE PAGE (workplan 0176 §8.2): *"A member can extend its
 * date. A link never extends itself."* The page ends at `expiresAt`, or
 * where it already ended later: a press never brings an end forward. Until
 * when it asks is left as it is.
 */
export async function extendPersonLinkPage(
  db: PgDatabase,
  input: { tenantId: string; personId: string; linkId: string; expiresAt: Date; now?: Date },
): Promise<OneLinkChanged> {
  const now = input.now ?? new Date();
  const row = await heldForAChange(db, input, now);
  if (!row) return { kind: 'no_such_link' };
  if (row.purpose !== 'view' || row.asksUntil === null) return { kind: 'not_the_one_link' };
  const expiresAt = row.expiresAt.getTime() < input.expiresAt.getTime() ? input.expiresAt : row.expiresAt;
  await db
    .update(personLink)
    .set({ expiresAt })
    .where(and(eq(personLink.id, input.linkId), eq(personLink.tenantId, input.tenantId)));
  return { kind: 'changed', asksUntil: row.asksUntil, expiresAt };
}

/** Every link of one person, newest first, with its state and no secret. */
export async function listPersonLinks(
  db: PgDatabase,
  input: { tenantId: string; personId: string; now?: Date },
): Promise<PersonLinkSummary[]> {
  const now = input.now ?? new Date();
  const rows = await db
    .select({
      id: personLink.id,
      purpose: personLink.purpose,
      createdAt: personLink.createdAt,
      createdBy: personLink.createdBy,
      expiresAt: personLink.expiresAt,
      usedAt: personLink.usedAt,
      revokedAt: personLink.revokedAt,
      asksUntil: personLink.asksUntil,
    })
    .from(personLink)
    .where(and(eq(personLink.tenantId, input.tenantId), eq(personLink.personId, input.personId)))
    .orderBy(desc(personLink.createdAt));
  return rows.map((r) => ({ ...r, state: linkState(r, now) }));
}

/**
 * How many of an organisation's person grant links can still be used. The
 * live-link limit (0108 T8 (d)) counts these beside the migrations' own, so a
 * person's link counts once, whatever number of migrations it covers.
 *
 * The one link counts once too, while it asks (managed migration 0082): a
 * page past its ask date grants nothing, as a progress link never did.
 */
export async function countLivePersonGrantLinks(
  db: PgDatabase,
  tenantId: string,
  now: Date = new Date(),
): Promise<number> {
  const rows = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(personLink)
    .where(
      and(eq(personLink.tenantId, tenantId), personLinkStillAsks(now)),
    );
  return Number(rows[0]?.n ?? 0);
}
