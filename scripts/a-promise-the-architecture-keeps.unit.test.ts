// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A PROMISE THE ARCHITECTURE KEEPS (workplan 0142 T8).
 *
 * §19 of `docs/architecture/solution-architecture.md` said, in the present
 * tense, *"per-tenant dashboards (migrated, queued, errors, throughput, sync
 * lag); alerts on stalls, auth failures, throttling. SLOs: …"*, and none of it
 * was built. A reader planning around that sentence would have found out the
 * hard way. §19 is now two lists: what is built, each with the file that does
 * it, and what is not, with the decisions that deferred it.
 *
 * WHAT IS ASSERTED. §19 has a **Built:** list, then a **Not built:** list.
 * Every path the Built list names in backticks is in the tree, so a file that
 * goes takes its line with it. The Not built list names the dashboards, the
 * alerts on stalls, auth failures and throttling, and the service levels, and
 * cites 0026 row 19 and 0142 T9. §18 says its observability stack is an
 * option, not deployed. Each rule fails when it is broken (the mutations at
 * the end), and the lists are found, so the rules are not vacuous.
 */

import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const DOC_REL = 'docs/architecture/solution-architecture.md';
const DOC = readFileSync(join(ROOT, DOC_REL), 'utf8');

/** The text of one `## <n>. ` section, without its heading; '' when there is none. */
function section(doc: string, n: number): string {
  const start = doc.search(new RegExp(`^## ${n}\\. `, 'm'));
  if (start < 0) return '';
  const rest = doc.slice(start);
  const body = rest.slice(rest.indexOf('\n') + 1);
  const end = body.search(/^##? /m);
  return end < 0 ? body : body.slice(0, end);
}

/** What §19 says is built: the text from **Built:** to **Not built:**. */
function builtPart(s19: string): string {
  const at = s19.indexOf('**Built:**');
  if (at < 0) return '';
  const end = s19.indexOf('**Not built:**', at);
  return s19.slice(at, end < 0 ? undefined : end);
}

/** The paths a text names in backticks: segments joined by slashes, no spaces. */
function paths(text: string): string[] {
  return [...text.matchAll(/`([^`\s]+)`/g)].map((m) => m[1]!).filter((t) => /^[\w.-]+(?:\/[\w.@-]+)+$/.test(t));
}

/** What is wrong with the document's §18 and §19; empty when nothing is. */
function problems(doc: string, exists: (rel: string) => boolean): string[] {
  const out: string[] = [];
  const s19 = section(doc, 19);
  if (!s19) return ['there is no §19'];
  const builtAt = s19.indexOf('**Built:**');
  const notAt = s19.indexOf('**Not built:**');
  if (builtAt < 0) out.push('§19 has no **Built:** list');
  if (notAt < 0) out.push('§19 has no **Not built:** list');
  if (builtAt >= 0 && notAt >= 0 && notAt < builtAt) out.push('§19 says what is not built before what is');
  const built = builtPart(s19);
  if (builtAt >= 0 && !built.split('\n').some((l) => l.startsWith('- '))) out.push("§19's Built list has no item");
  for (const rel of paths(built)) {
    if (!exists(rel)) out.push(`§19 names \`${rel}\` as built, and it is not in the tree`);
  }
  if (notAt >= 0) {
    const notBuilt = s19.slice(notAt);
    const named: ReadonlyArray<readonly [string, RegExp]> = [
      ['the dashboards', /dashboards/],
      ['the alerts on stalls, auth failures and throttling', /stalls[\s\S]*auth failures[\s\S]*throttling/],
      ['the service levels', /service levels/],
      ['0026 row 19', /0026 row 19/],
      ['0142 T9', /0142 T9/],
    ];
    for (const [what, re] of named) {
      if (!re.test(notBuilt)) out.push(`§19's Not built list does not name ${what}`);
    }
  }
  if (!/observability \(an option, not deployed\b/.test(section(doc, 18))) {
    out.push('§18 does not say its observability stack is an option, not deployed');
  }
  return out;
}

const inTree = (rel: string): boolean => existsSync(join(ROOT, rel));

describe('§19 says what is watched, and what is not (workplan 0142 T8)', () => {
  it('has a Built list whose files are in the tree, and a Not built list with the decisions that deferred it; §18 marks its stack an option', () => {
    expect(problems(DOC, inTree)).toEqual([]);
  });

  it('the lists are found, so the rules above are not vacuous', () => {
    const built = builtPart(section(DOC, 19));
    expect(built.split('\n').filter((l) => l.startsWith('- ')).length).toBeGreaterThanOrEqual(5);
    expect(paths(built)).toEqual(
      expect.arrayContaining(['deploy/compose/box-checks.sh', 'deploy/compose/gatus.yaml', 'docs/incident-runbook.md']),
    );
  });
});

describe('each rule fails when it is broken', () => {
  const mutations: ReadonlyArray<readonly [string, (doc: string) => string, RegExp]> = [
    [
      '§19 as it was, one paragraph in the present tense',
      (d) =>
        d.replace(
          /^## 19\. Observability & SLOs\n[\s\S]*?(?=^## 20\. )/m,
          '## 19. Observability & SLOs\nPer-job logs; per-tenant dashboards; alerts on stalls, auth failures, throttling. SLOs: sync freshness.\n\n',
        ),
      /§19 has no \*\*Built:\*\* list[\s\S]*§19 has no \*\*Not built:\*\* list/,
    ],
    [
      'the Not built list taken out',
      (d) => d.replace(/(^## 19\. [\s\S]*?)\*\*Not built:\*\*/m, '$1Later:'),
      /§19 has no \*\*Not built:\*\* list/,
    ],
    [
      'a file it names as built that is not in the tree',
      (d) => d.replace('`deploy/compose/box-checks.sh`', '`deploy/compose/box-watch.sh`'),
      /names `deploy\/compose\/box-watch\.sh` as built, and it is not in the tree/,
    ],
    ['the service levels dropped from what is not built', (d) => d.replace('service levels (', 'targets ('), /does not name the service levels/],
    ['the decision it cites dropped', (d) => d.replace('0026 row 19 deferred them', 'they were deferred'), /does not name 0026 row 19/],
    ['§18 back to naming a stack as if it ran', (d) => d.replace('observability (an option, not deployed: ', 'observability ('), /§18 does not say/],
  ];

  it.each(mutations)('%s', (_label, mutate, why) => {
    const broken = mutate(DOC);
    expect(broken, 'the mutation changed nothing').not.toBe(DOC);
    expect(problems(broken, inTree).join('\n')).toMatch(why);
  });
});
