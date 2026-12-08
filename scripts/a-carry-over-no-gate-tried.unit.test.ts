// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A CARRY-OVER NO GATE TRIED: from alpha.28's publication on, the upgrade gates started from a release on PostgreSQL 19, so the carry-over of an appliance's PGlite directory from PostgreSQL 18, and its way back, ran in none of them while every release still shipped it (workplan 0181 T9; the gap #2296's review recorded on 2026-12-02; the owner's "7 yes" of 2026-12-06).
 *
 * The release before is what both upgrade gates start from: `e2e.yml`'s
 * (0179 T5, 0181 T4) and `windows-payload.yml`'s smoke (0181 T5). On the
 * move's branch that was alpha.27, on PostgreSQL 18, and both tried the
 * carry-over. Once alpha.28 was published the release before was on 19 too,
 * and the carry-over, which D4 keeps shipping while the release line supports
 * an upgrade from a release on 18, was tried only by the drill a person runs
 * before a release.
 *
 * So each gate has a second leg, in CI only, from the last release on
 * PostgreSQL 18 by name (`scripts/previous-release.mjs --last-on-postgresql-18`
 * on Linux, a pinned tag on Windows), as that release was published:
 *
 * - **Linux**, `e2e.yml`, on the PGlite night and a PGlite dispatch (a Postgres
 *   appliance has no PGlite directory to carry): the release's image by digest
 *   and signature, the same script as the first leg's, then
 *   `test/e2e/selfhost-upgrade.e2e.test.ts` with `UPGRADE_LEG=postgresql-18`:
 *   carried over, every row equal, restarted, the way back.
 * - **Windows**, `windows-payload.yml`'s `smoke`, as a second entry of its
 *   matrix: its zip, held to the digest the release lists, and the upgrade
 *   step refusing the plain path, since that leg exists to carry over.
 *
 * And both go with the carry-over: while the release line's oldest supported
 * ledger release is the last on 18 or older (D4 (a)) the legs must be there;
 * once the line moves past it, they must be gone, in the same change (T8).
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { LAST_RELEASE_ON_POSTGRESQL_18 } from './previous-release.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');

type Step = { name?: string; id?: string; if?: unknown; run?: string; uses?: string; env?: Record<string, unknown>; with?: Record<string, unknown> };
type Job = { name?: string; strategy?: { 'fail-fast'?: unknown; matrix?: Record<string, unknown> }; steps?: Step[] };
type Workflow = { jobs?: Record<string, Job> };

const LAST_TAG = `v${LAST_RELEASE_ON_POSTGRESQL_18}`;
const PGLITE_ONLY = "env.SELFHOST_COMPOSE_OVERRIDE != ''";

/** A script as it runs: whole-line comments (`#`, `//`) left out, so a check commented out reads as gone. */
const codeOf = (run: unknown): string =>
  typeof run === 'string' ? run.split('\n').filter((l) => !/^\s*(?:#|\/\/)/.test(l)).join('\n') : '';

/** Whether D4 still keeps the carry-over: the release line supports an upgrade from the last release on 18. */
function carryOverKept(): boolean {
  const line = JSON.parse(read('scripts/release-line.json')) as { releases: string[]; oldestSupported: { ledger: string } };
  const oldest = line.releases.indexOf(line.oldestSupported.ledger);
  const last = line.releases.indexOf(LAST_TAG);
  expect(oldest).toBeGreaterThanOrEqual(0);
  expect(last, `${LAST_TAG} is in the release line`).toBeGreaterThanOrEqual(0);
  return oldest <= last;
}

const e2e = parseYaml(read('.github/workflows/e2e.yml')) as Workflow;
const e2eSteps = Object.values(e2e.jobs ?? {}).flatMap((j) => j.steps ?? []);
const stepNamed = (steps: Step[], pattern: RegExp): Step | undefined => steps.find((s) => pattern.test(s.name ?? ''));
const indexNamed = (steps: Step[], pattern: RegExp): number => steps.findIndex((s) => pattern.test(s.name ?? ''));

const windows = parseYaml(read('.github/workflows/windows-payload.yml')) as Workflow;
const smoke = windows.jobs?.smoke ?? {};
const smokeSteps = smoke.steps ?? [];
const legs = (): Array<Record<string, unknown>> => {
  const upgrade = smoke.strategy?.matrix?.upgrade;
  return Array.isArray(upgrade) ? (upgrade as Array<Record<string, unknown>>) : [];
};

describe('the carry-over leg, while D4 keeps the carry-over (0181 T9)', () => {
  it('is owed today: the release line still supports an upgrade from the last release on PostgreSQL 18', () => {
    expect(LAST_RELEASE_ON_POSTGRESQL_18).toBe('0.2.0-alpha.27');
    expect(carryOverKept()).toBe(true);
  });

  it('is named once: the old engine’s guard reads the same release', () => {
    expect(read('scripts/the-old-engine-only-carries-over.unit.test.ts')).toMatch(
      /LAST_RELEASE_ON_POSTGRESQL_18 \} from '\.\/previous-release\.mjs'|import \{[^}]*LAST_RELEASE_ON_POSTGRESQL_18[^}]*\} from '\.\/previous-release\.mjs'/,
    );
  });
});

describe('on Linux: e2e.yml, beside the upgrade gate, on PGlite', () => {
  const gate = indexNamed(e2eSteps, /^Run Upgrade Gate \(0179 T5/);
  const resolveIndex = indexNamed(e2eSteps, /^The PostgreSQL 18 release the carry-over leg starts from, by digest and signature \(0181 T9\)$/);
  const runIndex = indexNamed(e2eSteps, /^Run Carry-Over Gate \(0181 T9/);
  const diagnostics = indexNamed(e2eSteps, /diagnostics$/);

  it('has the leg while D4 keeps the carry-over, and not after', () => {
    if (carryOverKept()) {
      expect(resolveIndex, 'the step that names and verifies the release').toBeGreaterThan(gate);
      expect(runIndex, 'the step that runs the leg').toBe(resolveIndex + 1);
      expect(diagnostics, 'the diagnostics read the leg too').toBeGreaterThan(runIndex);
    } else {
      expect([resolveIndex, runIndex], 'D4 has ended the carry-over: remove the leg with T8').toEqual([-1, -1]);
    }
  });

  it('runs on PGlite only, where there is a directory to carry over', () => {
    for (const i of [resolveIndex, runIndex]) expect(String(e2eSteps[i]?.if)).toBe(PGLITE_ONLY);
  });

  it('names the release by --last-on-postgresql-18, and pulls it by digest, signature checked, as the first leg does', () => {
    const resolve = codeOf(e2eSteps[resolveIndex]?.run);
    expect(resolve).toContain('node scripts/previous-release.mjs --last-on-postgresql-18');
    expect(resolve).toMatch(/scripts\/release-image-by-digest\.sh "\$release" CARRY_OVER_FROM/);
    const first = codeOf(stepNamed(e2eSteps, /^The release the upgrade starts from, by digest and signature \(0179 T5\)$/)?.run);
    expect(first).toMatch(/scripts\/release-image-by-digest\.sh "\$release" UPGRADE_FROM/);
    const script = codeOf(read('scripts/release-image-by-digest.sh'));
    expect(script.match(/^\s*cosign verify "\$ref"/gm) ?? []).toHaveLength(2);
    expect(script).toContain('--certificate-identity "https://github.com/Robbes/Ownpace/.github/workflows/images.yml@refs/tags/v${version}"');
    expect(script).toMatch(/echo "\$\{prefix\}_IMAGE=\$\{ref\}"/);
  });

  it('runs the upgrade gate as its second leg, from that release, this build the image it upgrades to', () => {
    const run = e2eSteps[runIndex];
    expect(run?.env?.UPGRADE_LEG).toBe('postgresql-18');
    expect(run?.env?.UPGRADE_TO_IMAGE).toBe('ghcr.io/robbes/ownpace-selfhost:edge');
    const code = codeOf(run?.run);
    expect(code).toContain('UPGRADE_FROM_IMAGE="$CARRY_OVER_FROM_IMAGE"');
    expect(code).toContain('pnpm test:e2e test/e2e/selfhost-upgrade.e2e.test.ts');
  });

  it('carries over, checks every row, restarts and goes back, in the gate itself', () => {
    const test = codeOf(read('test/e2e/selfhost-upgrade.e2e.test.ts'));
    for (const check of ['legOf(', 'carriedOver(', 'carryOverLog(', 'wayBackCommands(', 'wayBack(', 'upgradeMapping(prepared, LEG)']) {
      expect(test, check).toContain(check);
    }
  });
});

describe('on Windows: windows-payload.yml’s smoke, a second entry of its matrix', () => {
  it('has the leg while D4 keeps the carry-over, and not after', () => {
    const from = legs().map((l) => l.from);
    if (carryOverKept()) expect(from).toEqual(['', LAST_TAG]);
    else expect(from, 'D4 has ended the carry-over: remove the leg with T8').toEqual(['']);
  });

  it('expects the carry-over on that leg alone, and lets one leg fail without cancelling the other', () => {
    expect(legs().map((l) => l.carry)).toEqual(carryOverKept() ? [false, true] : [false]);
    expect(smoke.strategy?.['fail-fast']).toBe(false);
    expect(String(smoke.name)).toContain('${{ matrix.upgrade.leg }}');
  });

  it('finds the pinned release when the leg names one, and refuses the plain path where it expects a carry-over', () => {
    const find = smokeSteps.find((s) => s.id === 'previous');
    expect(find?.env?.UPGRADE_FROM_TAG).toBe('${{ matrix.upgrade.from }}');
    expect(codeOf(find?.run)).toMatch(/if \(\$pin -and \$c\.Tag -cne \$pin\) \{[^\n]*\bcontinue\b/);
    const upgrade = stepNamed(smokeSteps, /^Upgrade, 2 of 2/);
    expect(upgrade?.env?.EXPECT_CARRY_OVER).toBe('${{ matrix.upgrade.carry }}');
    const code = codeOf(upgrade?.run);
    const plain = code.indexOf("$ran = 'plain'");
    const refused = code.indexOf("if ($env:EXPECT_CARRY_OVER -ceq 'true') { throw ");
    expect(refused, 'the plain path is refused on the carry-over leg').toBeGreaterThan(0);
    expect(refused).toBeLessThan(plain);
  });

  it('keeps each leg’s logs under a name of its own', () => {
    const keep = smokeSteps.find((s) => String(s.uses ?? '').startsWith('actions/upload-artifact@'));
    expect(String(keep?.with?.name)).toContain('${{ strategy.job-index }}');
  });
});
