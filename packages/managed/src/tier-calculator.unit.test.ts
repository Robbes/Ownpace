// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The third copy of the numbers, held to the first two (workplan 0109 T4).
 *
 * Three guards, because the drift this project has caught twice must not
 * arrive in the copy that costs money:
 *
 *  1. **ADR parity** — the same structurally-identical parse of ADR-0014's
 *     own Markdown table that `site/site.unit.test.ts` runs, against
 *     `MANAGED_TIERS`. A price change flows through the ADR or turns red.
 *  2. **Agreement with the site** — `site/calculator.mjs` cannot be imported
 *     by managed CODE (site depends on nothing in the workspace, 0086 T7),
 *     but a TEST may read both: the two derivations are driven over a grid
 *     spanning every boundary and must answer identically, tier and axis.
 *  3. **The live derivation** — `currentTier` against PGlite: the peak axis
 *     comes from `occupancy_peak` WITH T2's true-up (a standing fleet in a
 *     quiet month is counted the moment somebody asks — the documented gap,
 *     closed here), the data axis from `bytes_moved`'s total, and the answer
 *     carries the evidence the invoice will quote.
 *
 * UUID family 01940000-…, unused elsewhere in the repo.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pgliteDriver, runMigrations, withTenant } from '@openmig/ledger';
import type { LedgerDriver } from '@openmig/ledger';
import type { TenantId } from '@openmig/shared';
import { runManagedMigrations } from './migrate-managed.ts';
import {
  MANAGED_TIERS,
  GB_PER_TB,
  TIER_NAMES_NL,
  deriveTier,
  observedTier,
  currentTier,
  paidTierIdOfRecord,
  tierIdOfRecord,
  tierNameIn,
} from './tier-calculator.ts';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '..', '..', '..');

/** The ADR's own spelling of a data ceiling — the same formatter the site guards with. */
const size = (gb: number): string => (gb >= GB_PER_TB ? `${gb / GB_PER_TB} TB` : `${gb} GB`);

/**
 * A price cell, in CENTS: `free`, or whole euros. Anything else is a broken table and
 * fails by name: a lenient parse read "free", "—" and a garbled cell alike as
 * zero, which is the one price that must never arrive by accident.
 */
function cents(cell: string, what: string): number {
  const value = cell === 'free' ? 0 : /^€\d+$/.test(cell) ? Number(cell.slice(1)) * 100 : Number.NaN;
  expect(Number.isNaN(value), `ADR-0014: ${what} reads "${cell}", which is neither "free" nor whole euros`).toBe(false);
  return value;
}

/** Parse ADR-0014's tier table — structurally identical to site/site.unit.test.ts. */
function tiersFromAdr(): Map<string, { paths: number; data: string; monthly: number; annual: number }> {
  const adr = readFileSync(join(repoRoot, 'docs/adr/0014-cost-recovery-billing.md'), 'utf8');
  // The table that holds NOW lives in the ADR's operative rules, amended in
  // place (ADR-0038); the narrative keeps the 2026-08-20 table as a record,
  // and a guard that read both would count ten rows.
  const start = adr.indexOf('\n## Operative rules');
  const operative = adr.slice(start, adr.indexOf('\n## ', start + 1));
  // Every row that opens with a bold name, whatever the name: a fifth plan
  // written back into the table is counted here rather than skipped.
  const rows = operative
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^\|\s*\*\*[^*|]+\*\*\s*\|/.test(l));
  expect(rows.length, "ADR-0014's operative rules no longer have a four-row tier table (the owner, 2026-11-24)").toBe(4);

  const out = new Map<string, { paths: number; data: string; monthly: number; annual: number }>();
  for (const row of rows) {
    const c = row
      .split('|')
      .slice(1, -1)
      .map((x) => x.trim());
    // | tier | paths at the same time | data moved | monthly | a year |
    const name = c[0]!.replace(/\*\*/g, '');
    out.set(name.toLowerCase(), {
      paths: Number(c[1]),
      data: c[2]!,
      monthly: cents(c[3]!, `${name}'s monthly`),
      annual: cents(c[4]!, `${name}'s year`),
    });
  }
  return out;
}

describe('the managed tiers agree with the decision that set them (ADR parity)', () => {
  it('matches ADR-0014 tier for tier', () => {
    const adr = tiersFromAdr();
    expect(MANAGED_TIERS.length).toBe(adr.size);
    for (const t of MANAGED_TIERS) {
      const a = adr.get(t.name.toLowerCase());
      expect(a, `ADR-0014 has no row for "${t.name}"`).toBeDefined();
      const where = `${t.name}: tier-calculator.ts disagrees with ADR-0014`;
      expect(t.paths, `${where} on paths at the same time`).toBe(a!.paths);
      expect(t.monthlyCents, `${where} on the monthly`).toBe(a!.monthly);
      expect(t.annualCents, `${where} on the year`).toBe(a!.annual);
      expect(t.annualCents, `${t.name}: a year is not six months' price`).toBe(t.monthlyCents * 6);
      expect(size(t.dataGb), `${where} on the data ceiling`).toBe(a!.data);
    }
  });
});

describe('four plans, and Extra large only in history (the owner, 2026-11-24; workplan 0180)', () => {
  it('are Free, Small, Medium and Large, in that order, with no Extra large', () => {
    expect(MANAGED_TIERS.map((t) => t.id)).toEqual(['free', 'small', 'medium', 'large']);
    expect(MANAGED_TIERS.map((t) => t.name)).toEqual(['Free', 'Small', 'Medium', 'Large']);
    expect(MANAGED_TIERS.some((t) => (t.id as string) === 'xl' || t.name === 'Extra large')).toBe(false);
  });

  it('keeps Large as it was: 24 at the same time, 6 TB, €40 a month and €240 a year', () => {
    expect(MANAGED_TIERS.at(-1)).toEqual({
      id: 'large',
      name: 'Large',
      paths: 24,
      dataGb: 6 * GB_PER_TB,
      monthlyCents: 4000,
      annualCents: 24000,
    });
  });

  it('derives nothing past Large: 25 at once, or 6 TB and a byte, is "talk to us"', () => {
    expect(deriveTier(24, 6000).tier?.id).toBe('large');
    expect(deriveTier(25, 0)).toEqual({ tier: null, decidedBy: 'paths' });
    expect(deriveTier(0, 6000.001)).toEqual({ tier: null, decidedBy: 'data' });
    expect(deriveTier(50, 15000)).toEqual({ tier: null, decidedBy: 'both' });
  });

  it("reads a stored 'xl' as Large, every plan as itself, and refuses an id that names none", () => {
    expect(tierIdOfRecord('xl')).toBe('large');
    for (const t of MANAGED_TIERS) expect(tierIdOfRecord(t.id)).toBe(t.id);
    expect(() => tierIdOfRecord('XL')).toThrow(/names no plan/);
    expect(() => tierIdOfRecord('extra-large')).toThrow(/names no plan/);
    expect(() => tierIdOfRecord('')).toThrow(/names no plan/);
  });

  it('reads a paid row the same way, and refuses one that names Free', () => {
    expect(paidTierIdOfRecord('xl')).toBe('large');
    expect(paidTierIdOfRecord('medium')).toBe('medium');
    expect(() => paidTierIdOfRecord('free')).toThrow(/paid plan was expected/);
  });

  it('names each plan in a mail’s language: the English names, and Gratis, Klein, Middel and Groot in Dutch', () => {
    expect(MANAGED_TIERS.map((t) => tierNameIn(t.id, 'en'))).toEqual(['Free', 'Small', 'Medium', 'Large']);
    expect(MANAGED_TIERS.map((t) => tierNameIn(t.id, 'nl'))).toEqual(['Gratis', 'Klein', 'Middel', 'Groot']);
    expect(Object.keys(TIER_NAMES_NL)).toEqual(MANAGED_TIERS.map((t) => t.id));
  });
});

describe('the managed derivation agrees with the site, everywhere', () => {
  it('answers identically over a grid spanning every boundary', async () => {
    // prices.mjs refuses to load without the app URL (its own guard against a
    // build that forgets); the OTA test value is what its refusal names.
    process.env.OWNPACE_APP_URL ??= 'https://app.ota.ownpace.eu';
    const site = (await import(
      /* @vite-ignore */ join(repoRoot, 'site', 'calculator.mjs')
    )) as {
      deriveTier: (
        tiers: unknown[],
        paths: number,
        gb: number,
      ) => { tier: { id?: string } | null; decidedBy: string };
    };
    const { TIERS } = (await import(
      /* @vite-ignore */ join(repoRoot, 'site', 'prices.mjs')
    )) as { TIERS: unknown[] };

    // Every edge of the four plans, and past Large, where both answer null.
    const pathPoints = [0, 1, 5, 6, 7, 11, 12, 13, 23, 24, 25, 50, 51, 200, 201];
    const gbPoints = [0, 1, 149, 150, 151, 499, 500, 501, 1499, 1500, 1501, 5999, 6000, 6001, 15000, 15001];
    for (const paths of pathPoints) {
      for (const gb of gbPoints) {
        const ours = deriveTier(paths, gb);
        const theirs = site.deriveTier(TIERS, paths, gb);
        const at = `paths=${paths}, gb=${gb}`;
        expect(ours.tier?.id ?? null, `tier disagrees at ${at}`).toBe(theirs.tier?.id ?? null);
        expect(ours.decidedBy, `decidedBy disagrees at ${at}`).toBe(theirs.decidedBy);
      }
    }
  });
});

describe('observedTier — the read-only twin', () => {
  it('answers exactly as deriveTier over the higher peak, and says which number it used', () => {
    // The whole contract: fold the live count in the way the true-up would
    // have written it, and derive. Driven over the same boundary grid as the
    // site parity, with recorded and live crossed both ways round — the twin
    // must not care which of the two is the higher one.
    const pathPoints = [0, 1, 6, 7, 12, 13, 24, 25, 50, 51];
    const gbPoints = [0, 150, 151, 1500, 6000, 6001, 15000];
    for (const recorded of pathPoints) {
      for (const now of pathPoints) {
        for (const gb of gbPoints) {
          const observed = observedTier(recorded, now, gb);
          const effective = Math.max(recorded, now);
          const derived = deriveTier(effective, gb);
          const at = `recorded=${recorded}, now=${now}, gb=${gb}`;
          expect(observed.tier?.id ?? null, `tier disagrees at ${at}`).toBe(
            derived.tier?.id ?? null,
          );
          expect(observed.decidedBy, `decidedBy disagrees at ${at}`).toBe(derived.decidedBy);
          expect(observed.evidence.peakPaths, `evidence peak at ${at}`).toBe(effective);
          expect(observed.evidence.gbMoved, `evidence gb at ${at}`).toBe(gb);
        }
      }
    }
  });

  it('carries no peakAt — it records nothing, so it cannot date a mark', () => {
    // When the live count IS the higher number, the moment it becomes the
    // month's mark is when something writes it down; a date invented here
    // would be evidence of an event that has not happened.
    expect(observedTier(1, 3, 0).evidence.peakAt).toBeUndefined();
  });
});

describe('currentTier — the live derivation, with its evidence', () => {
  const TENANT = '01940000-e29b-41d4-a716-446655442001';
  const CONN = '01940000-e29b-41d4-a716-446655442051';
  const BOX = '01940000-e29b-41d4-a716-446655442071';
  const MAPPING = '01940000-e29b-41d4-a716-446655442101';

  let driver: LedgerDriver;

  beforeAll(async () => {
    driver = pgliteDriver({ role: 'app_user' });
    await runMigrations({ driver, logger: () => {} });
    await runManagedMigrations({ driver, logger: () => {} });

    const conn = await driver.acquire();
    try {
      const q = (sql: string, p: unknown[] = []) => conn.query(sql, p);
      await q(`INSERT INTO tenant (id, name, status) VALUES ($1,'T','active')`, [TENANT]);
      await q(
        `INSERT INTO connection (id, tenant_id, role, kind, display_name)
         VALUES ($1,$2,'source','imap','i')`,
        [CONN, TENANT],
      );
      await q(
        `INSERT INTO mailbox (id, tenant_id, connection_id, external_id)
         VALUES ($1,$2,$3,'box')`,
        [BOX, TENANT, CONN],
      );
      await q(
        `INSERT INTO mailbox_mapping (id, tenant_id, source_mailbox_id, status)
         VALUES ($1,$2,$3,'active')`,
        [MAPPING, TENANT, BOX],
      );
    } finally {
      conn.release();
    }
  }, 120_000);

  afterAll(async () => {
    await driver?.end();
  });

  beforeEach(async () => {
    const conn = await driver.acquire();
    try {
      await conn.query('DELETE FROM occupancy_peak');
      await conn.query('DELETE FROM bytes_moved');
      await conn.query('DELETE FROM path_lifecycle');
    } finally {
      conn.release();
    }
  });

  async function seedPaths(states: ReadonlyArray<[domain: string, state: string]>): Promise<void> {
    const conn = await driver.acquire();
    try {
      for (const [domain, state] of states) {
        // A path is a data type the migration carries (0128 T4): its scope row first.
        await conn.query(
          `INSERT INTO scope_selection (tenant_id, mapping_id, domain, included)
           VALUES ($1,$2,$3,true) ON CONFLICT (mapping_id, domain) DO NOTHING`,
          [TENANT, MAPPING, domain],
        );
        await conn.query(
          `INSERT INTO path_lifecycle (tenant_id, mapping_id, domain, state, first_activated_at)
           VALUES ($1,$2,$3,$4,now())`,
          [TENANT, MAPPING, domain, state],
        );
      }
    } finally {
      conn.release();
    }
  }

  async function seedBytes(bytes: number): Promise<void> {
    const conn = await driver.acquire();
    try {
      await conn.query(`INSERT INTO bytes_moved (tenant_id, bytes) VALUES ($1,$2)`, [
        TENANT,
        bytes,
      ]);
    } finally {
      conn.release();
    }
  }

  const ask = () =>
    withTenant(driver, TENANT, async (db) => currentTier(db, TENANT as TenantId));

  it('a quiet month with a standing fleet is counted the moment somebody asks', async () => {
    // Two active, one paused — three slots held, and NO peak row: nothing
    // activated this month, which is exactly T2's documented gap.
    await seedPaths([
      ['email', 'active'],
      ['calendar', 'active'],
      ['contact', 'paused'],
    ]);
    const answer = await ask();
    // The true-up wrote the mark and the derivation read it: 3 paths and
    // nothing moved, which Free runs (six paths since 2026-10-04).
    expect(answer.evidence.peakPaths).toBe(3);
    expect(answer.tier?.id).toBe('free');
    expect(answer.decidedBy).toBe('both');
  });

  it('the data axis wins when it is the higher one, and the evidence says so', async () => {
    await seedPaths([['email', 'active']]); // 1 path → Free by paths
    await seedBytes(400e9); // 400 GB → Small by data
    const answer = await ask();
    expect(answer.tier?.id).toBe('small');
    expect(answer.decidedBy).toBe('data');
    expect(answer.evidence.gbMoved).toBe(400);
    expect(answer.evidence.peakPaths).toBe(1);
    expect(answer.evidence.peakAt).toBeDefined();
  });

  it('nothing running and nothing moved derives the floor tier by both axes', async () => {
    const answer = await ask();
    expect(answer.evidence.peakPaths).toBe(0);
    expect(answer.evidence.gbMoved).toBe(0);
    expect(answer.tier?.id).toBe('free');
    expect(answer.decidedBy).toBe('both');
  });

  it('past the table the answer is null — talk to us', async () => {
    await seedBytes(6_001e9); // past Large's 6 TB, the last plan since 2026-11-24
    const answer = await ask();
    expect(answer.tier).toBeNull();
    expect(answer.decidedBy).toBe('data');
  });
});
