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
 *  2. **Agreement with the site** — `site/prices.mjs` cannot be imported
 *     by managed CODE (site depends on nothing in the workspace, 0086 T7),
 *     but a TEST may read both: the two tables must agree row for row. The
 *     site derived a tier of its own on the estimate page until the owner
 *     removed it (2026-12-06), and this held the two derivations equal; the
 *     site derives none now, so the tables are what is left to hold.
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
import { BYTES_PER_GB, type TenantId } from '@openmig/shared';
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
function tiersFromAdr(): Map<string, { people: number; paths: number; data: string; monthly: number; annual: number }> {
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

  const out = new Map<string, { people: number; paths: number; data: string; monthly: number; annual: number }>();
  for (const row of rows) {
    const c = row
      .split('|')
      .slice(1, -1)
      .map((x) => x.trim());
    // | tier | people | paths at the same time | data moved | monthly | a year |
    const name = c[0]!.replace(/\*\*/g, '');
    const people = Number(c[1]);
    const paths = Number(c[2]);
    expect(Number.isInteger(people) && people > 0, `ADR-0014: ${name}'s people reads "${c[1]}"`).toBe(true);
    // Each person counts for twelve at the same time (the owner, 2026-12-06).
    expect(paths, `ADR-0014: ${name}'s paths are not its people × 12`).toBe(people * 12);
    out.set(name.toLowerCase(), {
      people,
      paths,
      data: c[3]!,
      monthly: cents(c[4]!, `${name}'s monthly`),
      annual: cents(c[5]!, `${name}'s year`),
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

  it('counts each plan in people, twelve at the same time for each (the owner, 2026-12-06)', () => {
    expect(MANAGED_TIERS.map((t) => t.paths)).toEqual([12, 24, 60, 120]);
    expect(MANAGED_TIERS.map((t) => t.paths / 12)).toEqual([1, 2, 5, 10]);
  });

  it('counts a plan’s data in GB of 1,024 MB, and a TB as 1,024 GB (the owner, 2026-12-29)', () => {
    // *"use the same: 1,024 MB is 1 GB"*. The labels are the table's, 150 GB,
    // 500 GB, 1.5 TB and 6 TB. Medium and Large are these many GB, where they
    // were 1,500 and 6,000.
    expect(MANAGED_TIERS.map((t) => t.dataGb)).toEqual([150, 500, 1536, 6144]);
  });

  it('keeps Large at 6 TB, €40 a month and €240 a year, for up to ten people: 120 at the same time', () => {
    expect(MANAGED_TIERS.at(-1)).toEqual({
      id: 'large',
      name: 'Large',
      paths: 120,
      dataGb: 6 * GB_PER_TB,
      monthlyCents: 4000,
      annualCents: 24000,
    });
  });

  it('derives nothing past Large: 121 at once, or 6 TB and a byte, is "talk to us"', () => {
    // 6 TB is 6,144 GB: a TB is 1,024 of them (the owner, 2026-12-29; `gb.ts`).
    expect(deriveTier(120, 6 * GB_PER_TB).tier?.id).toBe('large');
    expect(deriveTier(120, 6144).tier?.id).toBe('large');
    expect(deriveTier(121, 0)).toEqual({ tier: null, decidedBy: 'paths' });
    expect(deriveTier(0, 6 * GB_PER_TB + 0.001)).toEqual({ tier: null, decidedBy: 'data' });
    expect(deriveTier(200, 15000)).toEqual({ tier: null, decidedBy: 'both' });
  });

  it('puts the 13th at the same time on Small, and a person leaving Google and Microsoft on Free (the owner, 2026-12-06)', () => {
    // One person leaving both: mail, contacts, calendar, files and tasks from
    // each is ten, with two to spare.
    expect(deriveTier(10, 0).tier?.id).toBe('free');
    expect(deriveTier(12, 150).tier?.id).toBe('free');
    expect(deriveTier(13, 0)).toEqual({ tier: MANAGED_TIERS[1], decidedBy: 'paths' });
    // A family of five leaving both is fifty: Medium, where it was past Large.
    expect(deriveTier(50, 0).tier?.id).toBe('medium');
    expect(deriveTier(61, 0).tier?.id).toBe('large');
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

describe('the managed tiers agree with the site, row for row', () => {
  it('has the same plans, people, paths, data and prices as site/prices.mjs', async () => {
    // prices.mjs refuses to load without the app URL (its own guard against a
    // build that forgets); the OTA test value is what its refusal names.
    process.env.OWNPACE_APP_URL ??= 'https://app.ota.ownpace.eu';
    const { TIERS } = (await import(
      /* @vite-ignore */ join(repoRoot, 'site', 'prices.mjs')
    )) as {
      TIERS: Array<{ id: string; people: number; paths: number; dataGb: number; monthly: number; annual: number }>;
    };
    expect(TIERS.map((t) => t.id)).toEqual(MANAGED_TIERS.map((t) => t.id));
    for (const [i, t] of MANAGED_TIERS.entries()) {
      const site = TIERS[i]!;
      expect({ paths: site.paths, dataGb: site.dataGb, monthly: site.monthly, annual: site.annual }, t.id).toEqual({
        paths: t.paths,
        dataGb: t.dataGb,
        monthly: t.monthlyCents,
        annual: t.annualCents,
      });
      expect(site.people * 12, `${t.id}: the site's people are not this plan's paths`).toBe(t.paths);
    }
  });
});

describe('observedTier — the read-only twin', () => {
  it('answers exactly as deriveTier over the higher peak, and says which number it used', () => {
    // The whole contract: fold the live count in the way the true-up would
    // have written it, and derive. Driven over every plan's edge, with
    // recorded and live crossed both ways round — the twin must not care
    // which of the two is the higher one.
    const pathPoints = [0, 1, 12, 13, 24, 25, 60, 61, 120, 121];
    const gbPoints = [0, 150, 151, 1.5 * GB_PER_TB, 6 * GB_PER_TB, 6 * GB_PER_TB + 1, 15000];
    for (const recorded of pathPoints) {
      for (const now of pathPoints) {
        for (const gb of gbPoints) {
          const observed = observedTier(recorded, now, gb);
          const effective = Math.max(recorded, now);
          // A month with no path used nothing, whatever was copied before (0189 T21).
          const derived = effective === 0 ? deriveTier(0, 0) : deriveTier(effective, gb);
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

/**
 * THE DATA FLOOR ENDS WHEN THE LAST PATH ENDS (ADR-0014, *Paths fall; data
 * does not*: the data axis sets a floor under the tier, *"ended when the last
 * path ends"*; workplan 0189 T21, finding F30; the owner, 2026-12-27: *"The
 * decision's rule"*).
 *
 * The review ran the rule as it stood: nothing running, 200 GB counted, Small
 * once agreed. The month billed Small, and would have every month until
 * somebody thought of closing the organisation, on a page that says the bill
 * falls by itself. A month in which no migration holds a path used nothing,
 * so it derives Free whatever was copied before. The data is still counted
 * for ever: the next month with a path derives from it again.
 */
describe('the data floor ends when the last path ends (ADR-0014; workplan 0189 T21, F30)', () => {
  it('a month with no path derives Free, whatever was copied before, and still says what was', () => {
    for (const gb of [0, 150, 200, 1.5 * GB_PER_TB, 6 * GB_PER_TB, 6 * GB_PER_TB + 1, 15000]) {
      const month = observedTier(0, 0, gb);
      expect(month.tier?.id, `${gb} GB`).toBe('free');
      // Nothing was used on either axis, as in a month with nothing copied.
      expect(month.decidedBy, `${gb} GB`).toBe('both');
      expect(month.evidence, `${gb} GB`).toEqual({ peakPaths: 0, gbMoved: gb });
    }
  });

  it('counts the data again in a month with a path: one that ran earlier, or one held now', () => {
    expect(observedTier(1, 0, 200).tier?.id).toBe('small');
    expect(observedTier(0, 1, 200).tier?.id).toBe('small');
    expect(observedTier(0, 1, 200).decidedBy).toBe('data');
    // And past the table it is still "talk to us".
    expect(observedTier(1, 0, 6 * GB_PER_TB + 1).tier).toBeNull();
  });

  it('leaves the table as it was: what something WOULD use is not a month’s measurement', () => {
    expect(deriveTier(0, 200).tier?.id).toBe('small');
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
    // nothing moved, which Free runs (twelve paths since 2026-12-06).
    expect(answer.evidence.peakPaths).toBe(3);
    expect(answer.tier?.id).toBe('free');
    expect(answer.decidedBy).toBe('both');
  });

  it('the data axis wins when it is the higher one, and the evidence says so', async () => {
    await seedPaths([['email', 'active']]); // 1 path → Free by paths
    await seedBytes(400 * BYTES_PER_GB); // 400 GB → Small by data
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

  it('everything finished and more than Free’s data counted derives Free (0189 T21, F30)', async () => {
    // The review's own case: no migration running, 200 GB counted.
    await seedBytes(200 * BYTES_PER_GB);
    const answer = await ask();
    expect(answer.evidence.peakPaths).toBe(0);
    // The data is still counted, and still said: it counts again with the next path.
    expect(answer.evidence.gbMoved).toBe(200);
    expect(answer.tier?.id).toBe('free');
    expect(answer.decidedBy).toBe('both');
  });

  it('past the table the answer is null — talk to us', async () => {
    await seedPaths([['email', 'active']]); // a path: the data counts while one runs (0189 T21)
    await seedBytes((6 * GB_PER_TB + 1) * BYTES_PER_GB); // past Large's 6 TB, the last plan since 2026-11-24
    const answer = await ask();
    expect(answer.tier).toBeNull();
    expect(answer.decidedBy).toBe('data');
  });
});
