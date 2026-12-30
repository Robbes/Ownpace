// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A PASS ASKS ABOUT THE FIRST COPY ONLY WHEN IT FINISHED ONE (workplan 0154 T7),
 * read off the two passes' own source.
 *
 * `announceFirstCopy` and the appliance's `everythingArrived` hold the rules
 * and their tests hold those against a real database. What a running pass
 * adds is WHEN it asks, which a test of the pass itself would need two
 * providers to reach. So the shape is pinned here instead:
 *
 *  - the managed pass notes the data types with no completed pass as it
 *    begins, marks one as finished only after `markCompleted` on a data type
 *    from that list, or `markWindowCompleted` where it copied only the last
 *    90 days, and asks after a closed run and on the way out of a failed one,
 *    once a pass, never letting the asking fail the pass;
 *  - the appliance reads whether everything had arrived before it runs its
 *    data types, and says so only when it was not so then and is now, once.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const pass = readFileSync(join(import.meta.dirname, 'run-delta-sync.ts'), 'utf8');
const appliance = readFileSync(join(import.meta.dirname, '..', '..', '..', 'selfhost', 'src', 'index.ts'), 'utf8');

describe('the managed pass asks only when it finished a first copy', () => {
  it('notes what had no completed pass before its data types run', () => {
    expect(pass.indexOf('const unfinishedAtStart')).toBeGreaterThan(-1);
    expect(pass.indexOf('const unfinishedAtStart')).toBeLessThan(pass.indexOf('for (const domain of turnsOf(domains, startsOver)) {'));
  });

  it('counts a first copy finished only after marking one of those completed', () => {
    expect(pass).toMatch(
      /markCompleted\(tenantId, mappingId, domain, result\.metrics\);\s*return true;\s*\}\);\s*if \(marked && unfinishedAtStart\.has\(domain\)\) finishedAFirstCopy = true;/,
    );
  });

  // 2026-12-23: a pass that copied a window while *Copy everything* was
  // pressed has not finished the first copy. `markWindowCompleted` decides,
  // and its own test holds it to a real database.
  it('marks a 90-day migration’s window by the setting as it is then, never as the pass began', () => {
    expect(pass).toMatch(
      /if \(recentOnly && isWindowedDomain\(domain\)\) \{\s*return statuses\.markWindowCompleted\(tenantId, mappingId, domain, result\.metrics\);\s*\}/,
    );
  });

  it('asks after a closed run and on the way out of a failed one, and never fails the pass', () => {
    expect(pass).toMatch(/await closeRun\('succeeded', 0\);\s*await sayTheFirstCopy\(\);/);
    // A failed one too, once every data type has had its turn and the run is
    // closed: once for the pass, never once per data type that failed (0143 T5,
    // 2026-11-19, when a failure stopped ending the pass). Then what stopped
    // until somebody acts (2026-12-23), before the pass throws.
    expect(pass).toMatch(
      /await closeRun\('failed', failures\.length\);\s*await sayTheFirstCopy\(\);\s*await sayWhatNeedsAPerson\(\);\s*throw planeErrorForEach\(/,
    );
    expect(pass.match(/await sayTheFirstCopy\(\);/g) ?? []).toHaveLength(2);
    const asking = pass.slice(pass.indexOf('const sayTheFirstCopy'), pass.indexOf('for (const domain of turnsOf(domains, startsOver)) {'));
    expect(asking).toMatch(/if \(!finishedAFirstCopy\) return;/);
    expect(asking).toMatch(/try \{[\s\S]*announceFirstCopy\(pool, tenantId, mappingId\)[\s\S]*\} catch \(err\) \{/);
  });
});

describe('the appliance says it on the pass that finds it newly so', () => {
  it('reads whether everything had arrived before it runs its data types', () => {
    expect(appliance.indexOf('const arrivedBefore')).toBeGreaterThan(-1);
    expect(appliance.indexOf('const arrivedBefore')).toBeLessThan(appliance.indexOf('const results = await runAllDomains('));
  });

  it('says it only when it was not so then and is now, once', () => {
    expect(appliance).toMatch(/if \(arrivedBefore === false && !firstCopySaid\) \{/);
    expect(appliance).toMatch(
      /everythingArrived\(\)\s*\.then\(\(after\) => \(after\.complete \? whatArrived\(\) : undefined\)\)/,
    );
    expect(appliance).toMatch(
      /if \(said && !firstCopySaid\) \{\s*firstCopySaid = true;\s*await tell\(\{ kind: 'first_copy_complete', \.\.\.said \}\);/,
    );
  });

  // The managed mail's own test holds both to a real database; what this
  // edition reads for them is its own code (2026-12-23).
  it('counts each migration by its own data types, and asks whether one of them stopped until somebody acts', () => {
    const said = appliance.slice(appliance.indexOf('const whatArrived ='), appliance.indexOf('const byId ='));
    expect(said).toMatch(/counted\.push\(\{\s*facts: await readFirstCopyFacts\([\s\S]*?counts: await readFirstCopyCounts\(/);
    expect(said).toMatch(/stopped \|\|= \(await readFailingUntilSomebodyActs\([^;]*\)\)\.length > 0;/);
    expect(said).toMatch(/return \{ counts: countFirstCopy\(counted\), \.\.\.\(stopped \? \{ stopped \} : \{\}\) \};/);
  });
});
