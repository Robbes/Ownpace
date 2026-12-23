// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * The status page's configuration says what we think it says (workplan 0094).
 *
 * A status page is a peculiar thing to test: every mistake in it looks like an
 * outage, and an outage is the one state nobody investigates as a bug. A check
 * pointed at the wrong field is permanently red, and permanently red reads as
 * "that provider is having a bad month" for as long as anybody can stand it.
 *
 * So the case that earns this file is `[BODY]` fields exist on /api/ready:
 * `gatus.yaml` asserts on `[BODY].signIn`, and if `ready.ts` ever renames that
 * field the page goes red forever and looks like a real sign-in outage. Nothing
 * else in the repository connects those two files.
 *
 * In `scripts/` rather than beside `deploy/compose/gatus.yaml`, because
 * `deploy/` is in no tsconfig and a test there fails lint with a parser error —
 * the same trap `idp-wiring.unit.test.ts` was moved here for.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

interface Endpoint {
  name: string;
  group?: string;
  url: string;
  interval?: string;
  conditions: string[];
}
interface GatusConfig {
  storage?: {
    type?: string;
    path?: string;
    'maximum-number-of-results'?: number;
    'maximum-number-of-events'?: number;
  };
  ui?: { buttons?: Array<{ name: string; link: string }> };
  endpoints: Endpoint[];
}

const config = parse(
  readFileSync(join(ROOT, 'deploy/compose/gatus.yaml'), 'utf8'),
) as GatusConfig;
const composeText = readFileSync(join(ROOT, 'deploy/compose/managed.yml'), 'utf8');
/**
 * Parsed, not grepped. The first version of the `depends_on` case below matched
 * the string in the COMMENT explaining why there is no `depends_on`, and failed
 * on a service that was correct — prose about a key is not the key.
 */
const compose = parse(composeText) as {
  services: Record<
    string,
    {
      image?: string;
      volumes?: string[];
      depends_on?: unknown;
      environment?: Record<string, string>;
    }
  >;
  volumes?: Record<string, unknown>;
};
function gatus(): NonNullable<(typeof compose)['services'][string]> {
  const service = compose.services.gatus;
  // Asserted here rather than at every call site: a missing service should
  // fail with "the gatus service is gone", not with a null dereference three
  // cases later.
  if (!service) throw new Error('managed.yml has no `gatus` service');
  return service;
}
const readySource = readFileSync(join(ROOT, 'apps/api/src/routes/ready.ts'), 'utf8');

describe('what the page watches', () => {
  it('groups every endpoint, so nothing lands on the page uncategorised', () => {
    expect(config.endpoints.length).toBeGreaterThan(5);
    for (const endpoint of config.endpoints) {
      expect(endpoint.group, `${endpoint.name} has no group`).toBeTruthy();
    }
    expect(new Set(config.endpoints.map((e) => e.group))).toEqual(
      new Set(['Ownpace', 'Sources', 'Targets']),
    );
  });

  it('probes the address a BROWSER uses, unless there is a reason on the record', () => {
    /**
     * `http://api:3001` would prove the container can talk to itself and say
     * nothing about the reverse proxy, the certificate, or the same-origin
     * /api proxy — every hop a customer actually goes through.
     *
     * THIS USED TO SAY "every Ownpace row reads STATUS_WEB_URL", which was true
     * only while every Ownpace row read `/api/ready`. Two rows now legitimately
     * name their own address, and each is listed here WITH its reason rather
     * than the rule being loosened to let anything through:
     *
     * The provider is not behind the app's origin at all, and its own public
     * name cannot be probed through the ingress from this container —
     * managed.yml puts the page and the provider on a probe-only network where
     * that name resolves inward to the container instead of outward.
     *
     * The site is a separate deploy with a separate public name, and that name
     * is NOT aliased — so that row does leave the box and come back through the
     * ingress, which makes it the one row that can see an ingress outage.
     *
     * A row that is in neither list fails, which is the point: a new Ownpace
     * check has to say which of the two it is.
     */
    const THROUGH_THE_APP = ['Web app', 'API', 'Database', 'Sign-in', 'Scheduled syncs'];
    const OWN_ADDRESS: Record<string, string> = {
      'Identity provider': '${STATUS_IDP_URL}',
      Website: '${STATUS_SITE_URL}',
    };
    for (const endpoint of config.endpoints.filter((e) => e.group === 'Ownpace')) {
      const own = OWN_ADDRESS[endpoint.name];
      if (own) {
        expect(endpoint.url, `${endpoint.name} does not read ${own}`).toContain(own);
        continue;
      }
      expect(
        THROUGH_THE_APP,
        `${endpoint.name} is an Ownpace row this rule has never heard of. Add it\n` +
          'to THROUGH_THE_APP if it asks the app, or to OWN_ADDRESS with the\n' +
          'reason it cannot.',
      ).toContain(endpoint.name);
      expect(endpoint.url, `${endpoint.name} bypasses the public path`).toContain(
        '${STATUS_WEB_URL}',
      );
    }
    for (const endpoint of config.endpoints) {
      expect(endpoint.url).not.toMatch(/https?:\/\/(api|web|localhost|postgres|pgbouncer)[:/]/);
    }
  });
});

describe('the checks line up with what the API actually answers', () => {
  it('asserts only on fields the route it reads returns', () => {
    // THE CASE THIS FILE EXISTS FOR. A renamed field makes the page red
    // forever, and a red status page is the one bug nobody files. Two routes
    // answer with fields now (workplan 0142 T2): readiness, and the sync
    // tick's own. A field of one asked of the other is red forever too.
    const fieldsOf = (type: string): string[] => {
      const body = readySource.match(new RegExp(`interface ${type} \\{([\\s\\S]*?)\\n\\}`))?.[1] ?? '';
      return [...body.matchAll(/readonly (\w+):/g)].map((m) => m[1]!);
    };
    const routes: ReadonlyArray<readonly [string, string[]]> = [
      ['/api/ready/scheduler', fieldsOf('SchedulerReadiness')],
      ['/api/ready', fieldsOf('Readiness')],
      // `/health` answers `{ status: 'ok' }` from a literal.
      ['/api/health', ['status']],
    ];
    expect(routes[0]![1], 'the SchedulerReadiness interface moved — this scan needs updating').toEqual([
      'scheduler',
    ]);
    expect(routes[1]![1], 'the Readiness interface moved — this scan needs updating').toContain(
      'database',
    );

    let asserted = 0;
    for (const endpoint of config.endpoints) {
      const fields = endpoint.conditions.flatMap((c) =>
        [...c.matchAll(/\[BODY\]\.(\w+)/g)].map((m) => m[1]!),
      );
      if (fields.length === 0) continue;
      const route = routes.find(([path]) => endpoint.url.endsWith(path));
      expect(route, `${endpoint.name} asserts on [BODY] of a route this scan does not know`).toBeTruthy();
      for (const field of fields) {
        asserted += 1;
        expect(
          route![1],
          `gatus.yaml asserts on [BODY].${field}, which ${route![0]} does not return`,
        ).toContain(field);
      }
    }
    expect(asserted, 'no [BODY] conditions found — the scan is vacuous').toBeGreaterThan(0);
  });

  it('reads the FIELD for database and sign-in, not the status code', () => {
    // Readiness answers 200 while degraded, on purpose — a load balancer that
    // pulled the API out of rotation over a sign-in outage would turn a partial
    // problem into a total one. So `[STATUS] == 200` would be green during
    // exactly the degradation these two rows exist to show.
    for (const name of ['Database', 'Sign-in', 'Scheduled syncs']) {
      const endpoint = config.endpoints.find((e) => e.name === name)!;
      expect(endpoint, `${name} endpoint is gone`).toBeTruthy();
      expect(endpoint.conditions.join(' ')).toContain('[BODY].');
      expect(endpoint.conditions).not.toContain('[STATUS] == 200');
    }
  });
});

describe('the page keeps its own record', () => {
  it('stores history in sqlite, NOT in the Postgres it is watching', () => {
    // History in the monitored database disappears at the moment somebody
    // wants to read it, which is the whole failure this page exists to record.
    expect(config.storage?.type).toBe('sqlite');
    expect(config.storage?.path).toMatch(/^\/data\//);
    expect(gatus().volumes ?? []).toContain('gatus_data:/data');
    expect(compose.volumes ?? {}, 'the named volume is not declared').toHaveProperty('gatus_data');
  });

  /**
   * How far back the page can SEE, asserted as a duration (2026-09-10).
   *
   * The owner went looking for whether the identity provider had been down two
   * hours earlier and found a page that could not say: gatus keeps the last N
   * results per endpoint and draws exactly those, so at the default 100 the
   * sixty-second rows reached back one hour and forty minutes and the answer
   * had already scrolled off.
   *
   * The number in the config is a count. What matters is `N × interval`, and
   * asserting the count would let somebody add a fifteen-second endpoint and
   * quietly cut that endpoint's window to an hour while this stayed green. So
   * this computes the window per endpoint, from the same two values gatus uses.
   */
  const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

  const intervalMs = (raw: string | undefined): number => {
    // gatus's own duration strings. Only the units this file uses are
    // accepted: an unparsed one must fail loudly rather than default to
    // something that makes the window look fine.
    const m = /^(\d+)(s|m|h)$/.exec(raw ?? '');
    if (!m) throw new Error(`endpoint interval '${String(raw)}' is not a duration this guard reads`);
    const n = Number(m[1]);
    return m[2] === 's' ? n * 1000 : m[2] === 'm' ? n * 60_000 : n * 3_600_000;
  };

  it('holds at least two hours of history for EVERY endpoint', () => {
    const kept = config.storage?.['maximum-number-of-results'];
    expect(kept, 'gatus keeps 100 results by default — say the number, do not inherit it').
      toBeTypeOf('number');
    for (const endpoint of config.endpoints) {
      const window = kept! * intervalMs(endpoint.interval);
      expect(
        window,
        `'${endpoint.name}' keeps ${kept} results at ${endpoint.interval} — ` +
          `${(window / 3_600_000).toFixed(1)}h of history, and the page has to answer ` +
          '"was it down two hours ago"',
      ).toBeGreaterThanOrEqual(TWO_HOURS_MS);
    }
  });

  it('keeps enough up/down transitions to describe a flappy afternoon', () => {
    // The results are the timeline; the EVENTS are the list that actually
    // answers "was there an outage". A window holding four hours of probes and
    // fifty transitions runs out of transitions first, on exactly the afternoon
    // somebody is trying to reconstruct.
    expect(config.storage?.['maximum-number-of-events'] ?? 50).toBeGreaterThanOrEqual(100);
  });
});

describe('it says what it cannot do', () => {
  it('carries the caveat as a visible button, not only a comment', () => {
    // The owner chose to run this inside the stack it watches, on the explicit
    // condition that the page says so (2026-08-22). A caveat in a YAML comment
    // is a caveat no visitor reads.
    const button = config.ui?.buttons?.find((b) => /cannot tell you/i.test(b.name));
    expect(button, 'the honesty button is gone').toBeTruthy();
    expect(button!.link).toMatch(/status-page\.md$/);
  });

  it('links to a document that exists and leads with the limit', () => {
    const doc = join(ROOT, 'docs/status-page.md');
    expect(existsSync(doc)).toBe(true);
    const text = readFileSync(doc, 'utf8');
    // The limitation is the first thing after the title, not a footnote.
    expect(text.slice(0, 900)).toMatch(/cannot tell you that Ownpace is down/i);
  });
});

describe('the service that serves it', () => {
  it('pins a version rather than following a moving tag', () => {
    // `stable` and `latest` both move under you, which for the thing that tells
    // you whether anything is wrong is the wrong place to find out. By its index
    // digest too since 2026-12-23: a tag can be pushed again.
    expect(gatus().image).toMatch(/^ghcr\.io\/twin\/gatus:v\d+\.\d+\.\d+@sha256:[0-9a-f]{64}$/);
  });

  it('does not wait for what it is watching before it starts', () => {
    // A status page with `depends_on: postgres` is a status page that is absent
    // exactly when Postgres is the problem.
    expect(gatus().depends_on).toBeUndefined();
    expect(gatus().volumes ?? [], 'the config should be mounted read-only').toContain(
      './gatus.yaml:/config/config.yaml:ro',
    );
  });

  it('declares no healthcheck — the image has nothing that could run one', () => {
    /**
     * E2E (managed) #77 failed the whole bring-up on this container while every
     * other service — api, web, db, pgbouncer — was already `(healthy)`:
     *
     *   OCI runtime exec failed: exec: "wget": executable file not found in $PATH
     *
     * `ghcr.io/twin/gatus`'s own Dockerfile builds its final stage `FROM
     * scratch`: the compiled binary and CA certificates, nothing else. No shell,
     * so `CMD-SHELL` is out too, and `main.go` parses no arguments, so there is
     * no `gatus healthcheck` subcommand the way mailpit has `mailpit readyz`.
     * The check could not have passed on any tag of this image, and upstream has
     * no substitute — TwiN/gatus#711 asks for exactly this and has been open
     * since March 2024.
     *
     * Same shape as #517 (zitadel): when no command in the image can ask the
     * question, REMOVING the check is the fix rather than a gap. Unlike zitadel
     * nothing waits on gatus's health — "No depends_on" is already the design
     * above — so there is no readiness probe to move to the host either.
     *
     * THE FIX LANDED AND THIS RULE DID NOT, until 2026-08-25. `managed.yml`
     * carried the whole argument in a comment and nothing stopped a healthcheck
     * coming back; the branch that wrote the rule was superseded before it
     * merged. A decision that lives only in prose is a decision somebody
     * re-makes.
     */
    expect(
      (gatus() as { healthcheck?: unknown }).healthcheck,
      'a healthcheck came back on gatus. See E2E (managed) #77: this image is\n' +
        'FROM scratch — no shell, no wget, no curl — so no healthcheck it can\n' +
        'run exists, and one that cannot pass fails the entire bring-up.',
    ).toBeUndefined();
  });
});

/**
 * THE GMAIL ROW WAS RED FOR THREE WEEKS AND THE FIX WAS A POINT FIX.
 *
 * gatus runs Go's `os.ExpandEnv` over this whole file before parsing it. A
 * bare `$discovery` in Google's URL was therefore read as a variable named
 * `discovery`, which nobody sets, which expands to nothing — so what was
 * actually probed was `https://gmail.googleapis.com//rest?version=v1`. That
 * answers 404. The row had been red since #498 and read, for three weeks, as
 * Google having a bad month.
 *
 * WHAT MAKES IT INVISIBLE is that the broken URL is still a perfectly valid
 * URL. Nothing about `//rest?version=v1` looks wrong; it only looks wrong next
 * to the URL that was meant. So a rule checking that the URLs parse would have
 * passed on the bug, and did not exist anyway.
 *
 * The property that actually holds is narrower and checkable: every variable
 * this config names must be one the compose file hands the container. A name
 * outside that set is a mistake either way — a literal dollar that needed
 * gatus's `$$` escape, or a variable nobody sets — and both expand to nothing
 * and both go quietly red.
 *
 * READ FROM THE PARSED VALUES, not the file text, for the reason recorded
 * above: this file's own comments discuss `$discovery` by name, and a rule
 * that scanned prose would flag the paragraph explaining it.
 */
describe('every variable the status config names is one somebody sets', () => {
  /** `$$` is gatus's literal-dollar escape; it is consumed before expansion. */
  function referencedVariables(node: unknown, into: Set<string>): Set<string> {
    if (typeof node === 'string') {
      for (const m of node.replace(/\$\$/g, '').matchAll(
        /\$\{?([A-Za-z_][A-Za-z0-9_]*)\}?/g,
      )) {
        into.add(m[1]!);
      }
    } else if (Array.isArray(node)) {
      for (const v of node) referencedVariables(v, into);
    } else if (node && typeof node === 'object') {
      for (const [k, v] of Object.entries(node)) {
        referencedVariables(k, into);
        referencedVariables(v, into);
      }
    }
    return into;
  }

  it('names nothing the gatus container is not given', () => {
    const supplied = new Set(Object.keys(gatus().environment ?? {}));
    expect(
      supplied.size,
      'the gatus service has no environment block, so every variable in\n' +
        'gatus.yaml expands to nothing and every row is red.',
    ).toBeGreaterThan(0);

    const referenced = referencedVariables(config, new Set<string>());
    const unset = [...referenced].filter((v) => !supplied.has(v)).sort();
    expect(
      unset,
      `gatus.yaml names ${unset.join(', ')}, which managed.yml does not hand\n` +
        `the gatus container (it hands ${[...supplied].sort().join(', ')}).\n\n` +
        'os.ExpandEnv turns each of those into an empty string, so the URL that\n' +
        'is actually probed is not the one written here — and the result is a\n' +
        'permanently red row that reads as somebody else having an outage.\n\n' +
        'If it was meant as a LITERAL DOLLAR — Google\'s discovery path has\n' +
        'one — write it `$$`, which is the escape gatus swaps out before\n' +
        'expanding and back afterwards.',
    ).toEqual([]);
  });

  it('uses every variable it is given, or stops being given it', () => {
    // The other direction, and a weaker claim: an unused variable is not an
    // outage, it is a setting somebody has to keep true. It earns a rule
    // because the last one to go stale (STATUS_URL) was carried in three
    // files for a fortnight after nothing read it.
    const referenced = referencedVariables(config, new Set<string>());
    const unused = Object.keys(gatus().environment ?? {})
      .filter((v) => !referenced.has(v))
      // Read by gatus itself rather than by this config's contents.
      .filter((v) => v !== 'GATUS_CONFIG_PATH')
      .sort();
    expect(
      unused,
      `managed.yml hands the gatus container ${unused.join(', ')}, and\n` +
        'gatus.yaml never names it. Either a row was meant to read it and does\n' +
        'not, or the setting outlived its row and should come out of both files.',
    ).toEqual([]);
  });
});
