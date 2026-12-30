// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * ONE LINK FOR THE WHOLE JOURNEY (ADR-0035, amended 2026-11-26; workplan 0176
 * T4, §8; the owner: *"Yes, we work with one link."*): `person-link-store.ts`
 * and managed migration 0082.
 *
 * A person was sent two addresses, one that asks and one that shows, and the
 * first said *this link will not work again* once it was used. One link does
 * both jobs: it is the person's page for as long as it lives, and it asks
 * until its ask date.
 *
 *  - it is a page (`view`) with an ask date, and its token is shaped as every
 *    person's link is;
 *  - it opens as a page for as long as it lives, before and after its ask date;
 *  - it is taken where a link asks until that date, and then no longer;
 *  - revoked or expired, it is refused in both places, in the one sentence;
 *  - it is not spent: asking through it never ends the page;
 *  - a link sent before keeps its own rule: a progress link asks nothing, a
 *    grant link is no page, and a grant link carries no ask date;
 *  - the date is held by the table too: never on a grant link, never after the
 *    page's own end;
 *  - the live-link limit counts it once, while it asks;
 *  - the member's list says until when it asks.
 *
 * PGlite as `app_user`, both chains. The names are invented.
 */

import { describe, it, expect, beforeAll } from 'vitest';
import { MAPPING_LINK_REFUSAL, pgliteDriver, runMigrations, withTenant } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import { runManagedMigrations } from './migrate-managed.ts';
import { createPerson } from './people.ts';
import { and, eq } from 'drizzle-orm';
import { personLink } from './schema-managed.ts';
import {
  countLivePersonGrantLinks,
  isPersonLinkToken,
  issuePersonLink,
  listPersonLinks,
  personLinkStillAsks,
  personLinkStillTakes,
  revokePersonLink,
  spendPersonLink,
  stillAsksAgainOnPersonLink,
  verifyPersonLink,
} from './person-link-store.ts';

// UUID family 0176c400-…, unused elsewhere in the repo.
const P = '0176c400-e29b-41d4-a716-4466554430';
const OURS = `${P}01`;
const COUNTED = `${P}02`;

const DAY = 24 * 60 * 60 * 1000;
const inDays = (days: number) => new Date(Date.now() + days * DAY);

let driver: LedgerDriver;
let anna: string;

async function owner(statement: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> {
  const conn = await driver.acquire();
  try {
    return (await conn.query(statement, params)).rows as Array<Record<string, unknown>>;
  } finally {
    await conn.release();
  }
}

/** The one link: a page that lives 90 days and asks for 30, unless said otherwise. */
const oneLink = (over: { personId?: string; tenantId?: string; asksUntil?: Date; expiresAt?: Date; asksAgain?: string[] } = {}) =>
  withTenant(driver, over.tenantId ?? OURS, (db) =>
    issuePersonLink(db, {
      tenantId: over.tenantId ?? OURS,
      personId: over.personId ?? anna,
      purpose: 'view',
      createdBy: 'owner-sub',
      expiresAt: over.expiresAt ?? inDays(90),
      asksUntil: over.asksUntil ?? inDays(30),
      ...(over.asksAgain ? { asksAgain: over.asksAgain } : {}),
    }),
  );

const sentBefore = (purpose: 'grant' | 'view') =>
  withTenant(driver, OURS, (db) =>
    issuePersonLink(db, {
      tenantId: OURS,
      personId: anna,
      purpose,
      createdBy: 'owner-sub',
      expiresAt: inDays(purpose === 'grant' ? 7 : 90),
    }),
  );

const refused = { ok: false, reason: MAPPING_LINK_REFUSAL };

beforeAll(async () => {
  driver = pgliteDriver({ role: 'app_user' });
  await runMigrations({ driver, logger: () => {} });
  await runManagedMigrations({ driver, logger: () => {} });
  for (const [id, name] of [
    [OURS, 'Ours BV'],
    [COUNTED, 'Counted BV'],
  ]) {
    await owner(`INSERT INTO tenant (id, name) VALUES ($1, $2)`, [id, name]);
  }
  anna = (await withTenant(driver, OURS, (db) => createPerson(db, OURS, { displayName: 'Anna', email: null }))).id;
}, 120_000);

describe('the one link is a page with an ask date', () => {
  it('is kept as a page, with the date it asks until, and its token is a person’s', async () => {
    const asksUntil = inDays(30);
    const issued = await oneLink({ asksUntil });
    expect(isPersonLinkToken(issued.token)).toBe(true);
    const [row] = await owner(`SELECT purpose, asks_until, expires_at, used_at FROM person_link WHERE id = $1`, [issued.id]);
    expect(row?.purpose).toBe('view');
    const kept = row?.asks_until instanceof Date ? row.asks_until : new Date(String(row?.asks_until));
    expect(kept.toISOString()).toBe(asksUntil.toISOString());
    expect(row?.used_at).toBeNull();
    // What issuing answers says the ask date too, for the member's screen.
    expect(issued.asksUntil?.getTime()).toBe(asksUntil.getTime());
  });

  it('opens as the person’s page for as long as it lives, before and after its ask date', async () => {
    const issued = await oneLink({ asksUntil: inDays(7) });
    const now = await verifyPersonLink(driver, issued.token, { purpose: 'view' });
    expect(now.ok && now.link.personId).toBe(anna);
    const later = await verifyPersonLink(driver, issued.token, { purpose: 'view', now: inDays(60) });
    expect(later.ok).toBe(true);
    expect(await verifyPersonLink(driver, issued.token, { purpose: 'view', now: inDays(91) })).toEqual(refused);
  });

  it('is taken where a link asks until its ask date, and says that date', async () => {
    const asksUntil = inDays(7);
    const issued = await oneLink({ asksUntil });
    const verdict = await verifyPersonLink(driver, issued.token, { purpose: 'grant' });
    expect(verdict.ok).toBe(true);
    if (!verdict.ok) return;
    expect(verdict.link.personId).toBe(anna);
    expect(verdict.link.tenantId).toBe(OURS);
    expect(verdict.link.asksUntil?.getTime()).toBe(asksUntil.getTime());
    // It is a page that asks, and says so: the routes read this, never the purpose alone.
    expect(verdict.link.purpose).toBe('view');
    // The day before it ends, still.
    expect((await verifyPersonLink(driver, issued.token, { purpose: 'grant', now: inDays(6) })).ok).toBe(true);
  });

  // §8.4 (D4 (a)): past its ask date the link still takes an account whose
  // connection stopped by itself, for as long as its page lives. Which
  // account, the door decides (`what-a-link-asks.ts`); the store hands it
  // the date to decide by. A page that never asked is still refused there.
  it('is taken where a link asks for as long as it lives, with its ask date for the door to decide by', async () => {
    const until = inDays(7);
    const issued = await oneLink({ asksUntil: until });
    const after = await verifyPersonLink(driver, issued.token, { purpose: 'grant', now: inDays(8) });
    expect(after.ok).toBe(true);
    expect(after.ok && after.link.asksUntil!.toISOString()).toBe(until.toISOString());
    expect((await verifyPersonLink(driver, issued.token, { purpose: 'view', now: inDays(8) })).ok).toBe(true);
    const page = await sentBefore('view');
    expect(await verifyPersonLink(driver, page.token, { purpose: 'grant' })).toEqual(refused);
  });

  it('can still be given through while it lives, by the rule the endings hold it to, and counts only while it asks', async () => {
    const issued = await oneLink({ asksUntil: inDays(7) });
    const taken = (now: Date) =>
      withTenant(driver, OURS, (db) =>
        db.select({ id: personLink.id }).from(personLink).where(and(eq(personLink.id, issued.id), personLinkStillTakes(now))),
      );
    const asking = (now: Date) =>
      withTenant(driver, OURS, (db) =>
        db.select({ id: personLink.id }).from(personLink).where(and(eq(personLink.id, issued.id), personLinkStillAsks(now))),
      );
    expect(await taken(inDays(8))).toHaveLength(1);
    expect(await asking(inDays(8))).toHaveLength(0);
    expect(await asking(inDays(1))).toHaveLength(1);
    // Past its page's end, neither.
    expect(await taken(inDays(91))).toHaveLength(0);
  });

  it('says the ask date of a page that asks when it is opened as a page, and none of one that never did', async () => {
    const one = await oneLink({ asksUntil: inDays(7) });
    const page = await verifyPersonLink(driver, one.token, { purpose: 'view' });
    expect(page.ok && page.link.asksUntil instanceof Date).toBe(true);
    const old = await sentBefore('view');
    const oldPage = await verifyPersonLink(driver, old.token, { purpose: 'view' });
    expect(oldPage.ok && oldPage.link.asksUntil).toBeNull();
  });

  it('is refused in both places once revoked, and once its page has ended, in the one sentence', async () => {
    const killed = await oneLink();
    await withTenant(driver, OURS, (db) => revokePersonLink(db, { tenantId: OURS, personId: anna, linkId: killed.id }));
    expect(await verifyPersonLink(driver, killed.token, { purpose: 'grant' })).toEqual(refused);
    expect(await verifyPersonLink(driver, killed.token, { purpose: 'view' })).toEqual(refused);

    const short = await oneLink({ asksUntil: inDays(1), expiresAt: inDays(2) });
    expect(await verifyPersonLink(driver, short.token, { purpose: 'grant', now: inDays(3) })).toEqual(refused);
    expect(await verifyPersonLink(driver, short.token, { purpose: 'view', now: inDays(3) })).toEqual(refused);
  });

  it('refuses a wrong secret where it asks, as everywhere', async () => {
    const issued = await oneLink();
    const forged = `${issued.token.slice(0, -4)}AAAA`;
    expect(await verifyPersonLink(driver, forged, { purpose: 'grant' })).toEqual(refused);
  });
});

describe('asking through the one link never ends the page', () => {
  it('is not spent: the press that spends a grant link changes nothing here', async () => {
    const issued = await oneLink();
    const spent = await withTenant(driver, OURS, (db) => spendPersonLink(db, { tenantId: OURS, linkId: issued.id }));
    expect(spent).toBe(false);
    const [row] = await owner(`SELECT used_at FROM person_link WHERE id = $1`, [issued.id]);
    expect(row?.used_at).toBeNull();
    expect((await verifyPersonLink(driver, issued.token, { purpose: 'grant' })).ok).toBe(true);
    expect((await verifyPersonLink(driver, issued.token, { purpose: 'view' })).ok).toBe(true);
  });

  it('keeps what it asks to connect again, and what is left once one is connected through it', async () => {
    const CAL = `${P}31`;
    const MAIL = `${P}32`;
    const issued = await oneLink({ asksAgain: [CAL, MAIL] });
    const verdict = await verifyPersonLink(driver, issued.token, { purpose: 'grant' });
    expect(verdict.ok && verdict.link.asksAgain).toEqual([CAL, MAIL]);
    await withTenant(driver, OURS, (db) =>
      stillAsksAgainOnPersonLink(db, { tenantId: OURS, linkId: issued.id, asksAgain: [MAIL] }),
    );
    const after = await verifyPersonLink(driver, issued.token, { purpose: 'grant' });
    expect(after.ok && after.link.asksAgain).toEqual([MAIL]);
  });
});

describe('a link sent before keeps its own rule', () => {
  it('a progress link asks nothing, and a grant link is no page', async () => {
    const page = await sentBefore('view');
    expect(await verifyPersonLink(driver, page.token, { purpose: 'grant' })).toEqual(refused);
    expect((await verifyPersonLink(driver, page.token, { purpose: 'view' })).ok).toBe(true);

    const asks = await sentBefore('grant');
    expect(await verifyPersonLink(driver, asks.token, { purpose: 'view' })).toEqual(refused);
    const verdict = await verifyPersonLink(driver, asks.token, { purpose: 'grant' });
    expect(verdict.ok && verdict.link.asksUntil).toBeNull();
    expect(verdict.ok && verdict.link.purpose).toBe('grant');
  });

  it('a grant link carries no ask date: its whole life is its asking', async () => {
    const issued = await withTenant(driver, OURS, (db) =>
      issuePersonLink(db, {
        tenantId: OURS,
        personId: anna,
        purpose: 'grant',
        createdBy: 'owner-sub',
        expiresAt: inDays(7),
        asksUntil: inDays(3),
      }),
    );
    const [row] = await owner(`SELECT asks_until FROM person_link WHERE id = $1`, [issued.id]);
    expect(row?.asks_until).toBeNull();
    expect(issued.asksUntil).toBeNull();
  });

  it('a grant link is still spent once, and then refused', async () => {
    const asks = await sentBefore('grant');
    expect(await withTenant(driver, OURS, (db) => spendPersonLink(db, { tenantId: OURS, linkId: asks.id }))).toBe(true);
    expect(await verifyPersonLink(driver, asks.token, { purpose: 'grant' })).toEqual(refused);
  });
});

describe('the table holds the date too', () => {
  const insert = (purpose: string, asksDays: number, livesDays: number) =>
    owner(
      `INSERT INTO person_link (tenant_id, person_id, purpose, secret_hash, created_by, expires_at, asks_until)
       VALUES ($1, $2, $3, repeat('a', 64), 'by-hand', now() + make_interval(days => $4), now() + make_interval(days => $5))`,
      [OURS, anna, purpose, livesDays, asksDays],
    );

  it('refuses an ask date on a grant link, whoever writes it', async () => {
    await expect(insert('grant', 3, 7)).rejects.toThrow(/person_link_asks_until_check/);
  });

  it('refuses an ask date after the page’s own end', async () => {
    await expect(insert('view', 91, 90)).rejects.toThrow(/person_link_asks_until_check/);
    await expect(insert('view', 30, 90)).resolves.toBeDefined();
  });
});

describe('the limit and the member’s list', () => {
  it('counts the one link once while it asks, and not after its ask date or once revoked', async () => {
    const dora = (
      await withTenant(driver, COUNTED, (db) => createPerson(db, COUNTED, { displayName: 'Dora', email: null }))
    ).id;
    const count = (now?: Date) => withTenant(driver, COUNTED, (db) => countLivePersonGrantLinks(db, COUNTED, now));
    expect(await count()).toBe(0);
    await oneLink({ tenantId: COUNTED, personId: dora, asksUntil: inDays(7) });
    const killed = await oneLink({ tenantId: COUNTED, personId: dora, asksUntil: inDays(7) });
    await withTenant(driver, COUNTED, (db) =>
      revokePersonLink(db, { tenantId: COUNTED, personId: dora, linkId: killed.id }),
    );
    // A page made the old way asks nothing, and was never counted.
    await withTenant(driver, COUNTED, (db) =>
      issuePersonLink(db, { tenantId: COUNTED, personId: dora, purpose: 'view', createdBy: 'owner-sub', expiresAt: inDays(90) }),
    );
    expect(await count()).toBe(1);
    expect(await count(inDays(8))).toBe(0);
  });

  it('says in the member’s list until when a link asks, and nothing of it for a link that has no such date', async () => {
    const asksUntil = inDays(30);
    const one = await oneLink({ asksUntil });
    const old = await sentBefore('view');
    const listed = await withTenant(driver, OURS, (db) => listPersonLinks(db, { tenantId: OURS, personId: anna }));
    const mine = listed.find((l) => l.id === one.id);
    expect(mine?.purpose).toBe('view');
    expect(mine?.asksUntil?.getTime()).toBe(asksUntil.getTime());
    expect(mine?.state).toBe('live');
    expect(listed.find((l) => l.id === old.id)?.asksUntil ?? null).toBeNull();
  });
});
