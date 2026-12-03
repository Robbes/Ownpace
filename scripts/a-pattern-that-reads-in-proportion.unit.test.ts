// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A PATTERN THAT READS IN PROPORTION TO ITS TEXT (JS-04, an outside,
 * read-only check).
 *
 * The check listed patterns in the scripts of two shapes: a group that held a
 * quantifier, itself repeated (`(?:[a-z0-9-]+\.)+`), and a pattern built at
 * run time from a value. Each first shape now splits its text at the
 * separator and matches each part alone; each second one compares the value
 * as text and matches the rest with a fixed pattern, or reads a line at a
 * time. Only one of them took more than linear time before: the runtime
 * sums' entry in `release-verify.mjs`, on a text that opened the version
 * many times and never closed it.
 *
 * This holds each one to the pattern it replaced, kept here as the
 * reference, on a table of examples and on thousands of generated texts, and
 * holds its time in proportion to its text: on each crafted text, one sixteen
 * times as long takes less than 64 times as long, between linear time (16)
 * and quadratic (256). It used to hold one read of a 100,000 character text
 * under 1,500 ms of wall clock, which also measured whatever the machine did
 * meanwhile: with the test's process stopped for 1.6 s out of every 1.625 s,
 * as a runner whose processor is taken away stops it, 7 runs of 8 failed
 * (1,600 to 1,610 ms, for reads of about a millisecond). A ratio of two times
 * taken a moment apart on one machine does not depend on the machine: under
 * the same stops none of 8 runs failed, nor any of 30 stopped for 80 ms out of
 * every 90, nor of 20 sharing one core with three busy processes, and the
 * linear reads grew at most 24. A case below shows the same measure reads a
 * scan that backtracks as quadratic (`docs/testing.md`, *Tests that failed on
 * timing*).
 */
import { describe, it, expect } from 'vitest';
import { shownHost, shownIssuer } from './exposure-probe.mjs';
import { actionDefault, releaseKeysPin, stepsUsing } from './idp-pin-watch.mjs';
import { isPlainMarkdownPath } from './llms-docs.mjs';
import { isRuleName } from './migration-locks-report.mjs';
import { regexLocationMatches } from './nginx-config.mjs';
import { parseSemVer, restOfLineAfter } from './release-names-agree.mjs';
import { pinnedRuntimeIn } from './release-verify.mjs';
import { isSeparator } from './workplan-index.mjs';

/**
 * How much longer `read` takes on a text `GROWTH` times as long, as
 * `packages/shared/src/runs-at-the-ends.unit.test.ts` measures it: the least
 * time of five tries on the text `textOf(RUN)` makes, against the least of
 * five on `textOf(GROWTH × RUN)`. Time that grows with the text takes at most
 * about `GROWTH` times as long; time quadratic in it, about `GROWTH²` times.
 *
 * Each is the least of its tries because load on the machine only ever adds
 * to a try: the least is the one nearest the work itself. A try times as many
 * calls as it takes the shorter text to fill `SHORTEST_MS`, and the same
 * number on the longer one, so that a read of a microsecond is not lost in
 * the clock's own resolution; and no more, so that a try of the longer text
 * stays well under a millisecond, shorter than the share of a processor a busy
 * machine hands out at a time. Tries of a few milliseconds each read 1,474
 * once, for a process given a small share of four busy cores.
 */
const RUN = 500;
const GROWTH = 16;
/** Halfway between linear and quadratic, on a log scale: `GROWTH` ** 1.5, 64. */
const LINEAR_AT_MOST = GROWTH ** 1.5;
const TRIES = 5;
const SHORTEST_MS = 0.02;

function growth(read: (text: string) => unknown, textOf: (n: number) => string): number {
  const short = textOf(RUN);
  const long = textOf(GROWTH * RUN);
  const timed = (text: string, calls: number): number => {
    const started = performance.now();
    for (let i = 0; i < calls; i++) {
      try {
        read(text);
      } catch {
        // A refusal is an answer too: what is timed is how long it took.
      }
    }
    return performance.now() - started;
  };
  // Once untimed each: a string built by concatenation is flattened when first read.
  timed(short, 1);
  timed(long, 1);
  let calls = 1;
  while (timed(short, calls) < SHORTEST_MS) calls *= 2;
  const least = (text: string): number => {
    let best = Infinity;
    for (let i = 0; i < TRIES; i++) best = Math.min(best, timed(text, calls));
    return best;
  };
  const shortest = least(short);
  return least(long) / shortest;
}

/** Texts from `alphabet`, seeded, so a failure names texts that can be made again. */
function texts(alphabet: readonly string[], count: number, seed: number, longest = 12): string[] {
  let state = seed;
  const next = (n: number): number => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state % n;
  };
  return Array.from({ length: count }, () => Array.from({ length: next(longest) }, () => alphabet[next(alphabet.length)]!).join(''));
}

describe('exposure-probe: the names it prints', () => {
  const ISSUER_BEFORE = /^https:\/\/(?:[a-z0-9-]+\.)+ownpace\.eu$/;
  const HOST_BEFORE = /^(?:[a-z0-9-]+\.)+[a-z]{2,}$/i;
  const NOT_AN_ISSUER = 'an issuer that is not an ownpace.eu name (not printed)';
  const NOT_A_HOST = 'a host (not printed)';

  it.each([
    ['https://id.ownpace.eu', true],
    ['https://a.b-c.ownpace.eu', true],
    ['https://ownpace.eu', false],
    ['https://.ownpace.eu', false],
    ['https://ID.ownpace.eu', false],
    ['https://id.ownpace.eu/', false],
    ['http://id.ownpace.eu', false],
    ['https://id.ownpace.eu.evil.example', false],
  ])('prints the issuer %j: %s', (issuer, printed) => {
    expect(shownIssuer(issuer)).toBe(printed ? issuer : NOT_AN_ISSUER);
    expect(ISSUER_BEFORE.test(issuer)).toBe(printed);
  });

  it('reads an issuer that is not text as its pattern did, as text', () => {
    for (const issuer of [5, null, undefined, ['https://id.ownpace.eu'], { issuer: 'x' }]) {
      expect(shownIssuer(issuer)).toBe(ISSUER_BEFORE.test(String(issuer)) ? issuer : NOT_AN_ISSUER);
    }
  });

  it.each([
    ['app.ownpace.eu', true],
    ['App.Example.ORG', true],
    ['a-b.cd', true],
    ['localhost', false],
    ['example.c', false],
    ['example.c0m', false],
    ['.example.org', false],
    ['example..org', false],
    ['exa_mple.org', false],
  ])('prints the host %j: %s', (host, printed) => {
    expect(shownHost(host)).toBe(printed ? host : NOT_A_HOST);
    expect(HOST_BEFORE.test(host)).toBe(printed);
  });

  it('agrees with the patterns it replaced on generated names', () => {
    for (const text of texts(['a', 'Z', '0', '-', '.', '_', 'ownpace.eu', '.eu', '/'], 20_000, 21)) {
      const issuer = `https://${text}`;
      expect([issuer, shownIssuer(issuer)]).toEqual([issuer, ISSUER_BEFORE.test(issuer) ? issuer : NOT_AN_ISSUER]);
      expect([text, shownHost(text)]).toEqual([text, HOST_BEFORE.test(text) ? text : NOT_A_HOST]);
    }
  });

  it.each([
    ['many labels', (n: number) => `${'a.'.repeat(n / 2)}!`],
    ['one long label', (n: number) => `${'a'.repeat(n)}.!`],
    ['many ownpace labels', (n: number) => `${'ownpace.'.repeat(n / 8)}eux`],
  ])('reads %s in proportion to the name', (_what, name) => {
    expect(growth(shownIssuer, (n) => `https://${name(n)}`)).toBeLessThan(LINEAR_AT_MOST);
    expect(growth(shownHost, name)).toBeLessThan(LINEAR_AT_MOST);
  });
});

describe('idp-pin-watch: a workflow and an action read without building a pattern', () => {
  const SHA = 'a'.repeat(40);
  const WORKFLOW = [
    'jobs:',
    '  scan:',
    '    steps:',
    `      - uses: actions/checkout@${SHA} # v6.0.0`,
    `      - uses:   aquasecurity/trivy-action@${SHA}  #  v0.33.1`,
    '        with:',
    '          version: v0.70.0',
    `      - uses: aquasecurity/trivy-action-other@${SHA} # v1`,
    `      - uses: aquasecurity/trivy-action@${'b'.repeat(39)} # short`,
    `      - name: x`,
    `        uses: actions/checkout@${SHA}`,
  ].join('\n');

  it('finds the steps that use an action, and none of another whose name starts the same', () => {
    expect(stepsUsing(WORKFLOW, 'aquasecurity/trivy-action')).toEqual([{ sha: SHA, version: 'v0.33.1', with: { version: 'v0.70.0' } }]);
    expect(stepsUsing(WORKFLOW, 'actions/checkout').map((step) => step.version)).toEqual(['v6.0.0', '']);
    expect(stepsUsing(WORKFLOW, 'actions/check')).toEqual([]);
  });

  it("refuses an action's name with an `@` or a space, which no `uses:` line can name", () => {
    expect(() => stepsUsing(WORKFLOW, 'actions/checkout@v6')).toThrow(/not an action's name/);
    expect(() => stepsUsing(WORKFLOW, 'actions/ checkout')).toThrow(/not an action's name/);
  });

  it("reads an input's default, and refuses a name a pattern would have read as one", () => {
    const action = ['name: x', 'inputs:', '  version:', '    default: v1', '  other:', "    default: 'v2'", 'runs:'].join('\n');
    expect(actionDefault(action, 'version')).toBe('v1');
    expect(actionDefault(action, 'other')).toBe('v2');
    expect(() => actionDefault(action, 'vers.on')).toThrow(/not an input's name/);
    expect(() => actionDefault(action, 'versio')).toThrow(/no input/);
  });

  it("reads NODE_RELEASE_KEYS' fields, the first of each name, and its path by its parts", () => {
    const text = (path: string) =>
      [
        'export const NODE_RELEASE_KEYS = {',
        "  repo: 'https://github.com/nodejs/release-keys',",
        `  commit: '${SHA}',`,
        `  path: '${path}',`,
        `  blob: '${'b'.repeat(40)}',`,
        "  repo: 'https://github.com/someone/else',",
        '};',
      ].join('\n');
    expect(releaseKeysPin(text('gpg/pubring.kbx'))).toEqual({
      repo: 'https://github.com/nodejs/release-keys',
      commit: SHA,
      path: 'gpg/pubring.kbx',
      blob: 'b'.repeat(40),
    });
    for (const path of ['', '/gpg', 'gpg/', 'gpg//x', 'gpg/../x', 'g p']) {
      expect(() => releaseKeysPin(text(path)), path).toThrow(/names no path/);
    }
  });

  it('agrees on a path with the pattern it replaced, on generated paths', () => {
    const before = /^[\w.-]+(\/[\w.-]+)*$/;
    const pin = (path: string) =>
      `export const NODE_RELEASE_KEYS = {\n  repo: 'https://github.com/a/b',\n  commit: '${SHA}',\n  path: '${path}',\n  blob: '${SHA}',\n};`;
    for (const path of texts(['a', '_', '.', '-', '/', ' ', '..'], 5_000, 23)) {
      const takes = before.test(path) && !path.split('/').includes('..');
      expect([path, (() => { try { releaseKeysPin(pin(path)); return true; } catch { return false; } })()]).toEqual([path, takes]);
    }
  });

  it.each([
    ['a long path of parts', (n: number) => `${'a/'.repeat(n / 2)}!`],
    ['a long `uses:` line', (n: number) => `      - uses: ${'a'.repeat(n)}@x`],
  ])('reads %s in proportion to it', (_what, text) => {
    expect(growth(releaseKeysPin, (n) => `export const NODE_RELEASE_KEYS = {\n  path: '${text(n)}',\n};`)).toBeLessThan(LINEAR_AT_MOST);
    expect(growth((t) => stepsUsing(t, 'actions/checkout'), text)).toBeLessThan(LINEAR_AT_MOST);
  });
});

describe('llms-docs: a plain Markdown path', () => {
  const BEFORE = /^(?:[A-Za-z0-9_][A-Za-z0-9._-]*\/)*[A-Za-z0-9_][A-Za-z0-9._-]*\.md$/;

  it.each([
    ['docs/testing.md', true],
    ['README.md', true],
    ['docs/a.b-c_d/x.md', true],
    ['.md', false],
    ['docs/.hidden.md', false],
    ['docs/../x.md', false],
    ['/docs/x.md', false],
    ['docs//x.md', false],
    ['docs/x.MD', false],
    ['docs/x.md/', false],
  ])('%j is one: %s', (path, expected) => {
    expect(isPlainMarkdownPath(path)).toBe(expected);
    expect(BEFORE.test(path)).toBe(expected);
  });

  it('agrees with the pattern it replaced on generated paths', () => {
    for (const path of texts(['a', 'Z', '_', '.', '-', '/', '.md', 'md', ' '], 20_000, 29)) {
      expect([path, isPlainMarkdownPath(path)]).toEqual([path, BEFORE.test(path)]);
    }
  });

  it.each([
    ['segments', (n: number) => `${'a/'.repeat(n / 2)}!`],
    ['dots', (n: number) => `${'a.'.repeat(n / 2)}!`],
    ['many .md', (n: number) => `${'a.md'.repeat(n / 4)}x`],
  ])('reads %s in proportion to the path', (_what, path) => {
    expect(growth(isPlainMarkdownPath, path)).toBeLessThan(LINEAR_AT_MOST);
  });
});

describe("migration-locks-report: a squawk rule's name", () => {
  const BEFORE = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)+$/;

  it.each([
    ['require-lock-timeout', true],
    ['ban-drop-column', true],
    ['a1-2', true],
    ['prefer', false],
    ['1a-b', false],
    ['a--b', false],
    ['a-', false],
    ['A-b', false],
  ])('%j is one: %s', (word, expected) => {
    expect(isRuleName(word)).toBe(expected);
    expect(BEFORE.test(word)).toBe(expected);
  });

  it('agrees with the pattern it replaced on generated words', () => {
    for (const word of texts(['a', 'z', '0', '-', 'A', '_'], 20_000, 31)) {
      expect([word, isRuleName(word)]).toEqual([word, BEFORE.test(word)]);
    }
  });

  it.each([
    ['a long word', (n: number) => `${'a'.repeat(n)}!`],
    ['many words', (n: number) => `${'a-'.repeat(n / 2)}!`],
  ])('reads %s in proportion to it', (_what, word) => {
    expect(growth(isRuleName, word)).toBeLessThan(LINEAR_AT_MOST);
  });
});

describe("nginx-config: a regex location's match", () => {
  const before = (pattern: string, caseless: boolean, uri: string) => new RegExp(pattern, caseless ? 'i' : '').test(uri);

  it.each([
    ['^/api/', false, '/api/problem-reports'],
    ['^/api/', false, '/x/api/'],
    ['problem', false, '/api/problem-reports'],
    ['^/API/PROBLEM', true, '/api/problem-reports'],
    ['^/API/PROBLEM', false, '/api/problem-reports'],
    ['reports$', false, '/api/problem-reports'],
    ['reports$', false, '/api/problem-reports/x'],
    ['^/exact$', false, '/exact'],
    ['^/exact$', false, '/exact/'],
    ['^', false, '/'],
    ['$', false, '/'],
    ['', false, '/'],
    ['^/été', true, '/ÉTÉ/x'],
    ['^/s', true, '/ſ'],
  ])('%j (caseless: %s) against %j answers as the pattern did', (pattern, caseless, uri) => {
    expect(regexLocationMatches(pattern, caseless, uri)).toBe(before(pattern, caseless, uri));
  });

  it.each(['^/api/(.*)$', '\\.php$', '^/(a|b)/', '^/a+', '^/[ab]', '^/a?', '^/x{2}', 'a^b', 'a$b'])(
    'refuses %j, a regex location it does not model, rather than read it wrong',
    (pattern) => {
      expect(() => regexLocationMatches(pattern, false, '/')).toThrow(/does not model/);
    },
  );

  it('agrees with the pattern on generated literals and URIs', () => {
    const literals = texts(['a', 'A', '/', '-', '_', 'é', 'É'], 2_000, 37, 4);
    const uris = texts(['a', 'A', '/', '-', '_', 'é', 'É'], 2_000, 41, 8);
    literals.forEach((literal, i) => {
      for (const pattern of [literal, `^${literal}`, `${literal}$`, `^${literal}$`]) {
        for (const caseless of [false, true]) {
          const uri = uris[i]!;
          expect([pattern, caseless, uri, regexLocationMatches(pattern, caseless, uri)]).toEqual([pattern, caseless, uri, before(pattern, caseless, uri)]);
        }
      }
    });
  });

  it('reads a long URI in proportion to it', () => {
    expect(growth((uri) => regexLocationMatches('^/API/X$', true, uri), (n) => `/${'a'.repeat(n)}`)).toBeLessThan(LINEAR_AT_MOST);
  });
});

describe('release-names-agree: SemVer, by its parts', () => {
  const NUMERIC = '0|[1-9]\\d*';
  const PRERELEASE_ID = `(?:${NUMERIC}|\\d*[a-zA-Z-][0-9a-zA-Z-]*)`;
  const BUILD_ID = '[0-9a-zA-Z-]+';
  const BEFORE = new RegExp(
    `^(${NUMERIC})\\.(${NUMERIC})\\.(${NUMERIC})(?:-(${PRERELEASE_ID}(?:\\.${PRERELEASE_ID})*))?(?:\\+(${BUILD_ID}(?:\\.${BUILD_ID})*))?$`,
  );
  const parsedBefore = (text: string) => {
    const m = BEFORE.exec(text);
    return m
      ? { major: m[1], minor: m[2], patch: m[3], prerelease: m[4] === undefined ? [] : m[4].split('.'), build: m[5] === undefined ? [] : m[5].split('.') }
      : null;
  };

  it.each([
    '0.2.0-alpha.25',
    '1.2.3',
    '1.2.3-rc.1+build.5',
    '1.2.3+exp.sha.5114f85',
    '1.0.0-0A.is.legal',
    '1.0.0--x-',
    '1.0.0-x-y+z-w',
    '01.2.3',
    '1.2',
    '1.2.3.4',
    '1.2.3-',
    '1.2.3-01',
    '1.2.3-a..b',
    '1.2.3+',
    '1.2.3+a+b',
    '1.2.3-a+b-c',
    'v1.2.3',
    '1.2.3\n',
  ])('parses %j as the whole pattern did', (text) => {
    expect(parseSemVer(text)).toEqual(parsedBefore(text));
  });

  it('agrees with the pattern it replaced on generated versions', () => {
    for (const tail of texts(['0', '1', '9', 'a', 'Z', '-', '.', '+', '00', '_'], 30_000, 43, 10)) {
      for (const text of [`1.2.3${tail}`, `${tail}`, `1.${tail}`]) {
        expect([text, parseSemVer(text)]).toEqual([text, parsedBefore(text)]);
      }
    }
  });

  it.each([
    ['a long number', (n: number) => `1.2.3-${'1'.repeat(n)}!`],
    ['many identifiers', (n: number) => `1.2.3-${'a.'.repeat(n / 2)}!`],
    ['digits then letters', (n: number) => `1.2.3-${'1a'.repeat(n / 2)}!`],
    ['hyphens', (n: number) => `1.2.3-${'-'.repeat(n)}!`],
    ['many build identifiers', (n: number) => `1.2.3+${'a.'.repeat(n / 2)}!`],
  ])('reads %s in proportion to the text', (_what, text) => {
    expect(growth(parseSemVer, text)).toBeLessThan(LINEAR_AT_MOST);
  });
});

describe("the release scripts' CHANGELOG headings and runtime sums, a line at a time", () => {
  const headingBefore = (text: string, start: string) => {
    const escaped = start.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`^${escaped}(.*)$`, 'm').exec(text)?.[1];
  };

  it.each([
    ['## [0.2.0] - 2026-11-30\n', '## [0.2.0]'],
    ['# x\n## [Unreleased]\n## [0.2.0] - 2026-11-30\n## [0.2.0] - 2026-11-01', '## [0.2.0]'],
    ['## [0.2.0-alpha.1] - x\r\n## [0.2.0] - y\r\n', '## [0.2.0]'],
    ['a ## [0.2.0] after a line separator', '## [0.2.0]'],
    [' ## [0.2.0] indented', '## [0.2.0]'],
    ['## [0x2x0]', '## [0.2.0]'],
    ['', '## [0.2.0]'],
  ])('finds the heading in %j as the multi-line pattern did', (text, start) => {
    expect(restOfLineAfter(text, start)).toBe(headingBefore(text, start));
  });

  it('agrees with the pattern on generated texts', () => {
    for (const text of texts(['## [1.0]', '## [1x0]', ' - 2026', '\n', '\r', '\r\n', ' ', 'x', '#'], 20_000, 47)) {
      expect([text, restOfLineAfter(text, '## [1.0]')]).toEqual([text, headingBefore(text, '## [1.0]')]);
    }
  });

  const SUM = 'c'.repeat(64);
  const packager = (entries: string) => `export const NODE_RUNTIME_SHA256 = {\n${entries}};\n`;
  const sumBefore = (text: string, version: string, platform: string) => {
    const block = /^export const NODE_RUNTIME_SHA256 = \{$([\s\S]*?)^\};$/m.exec(text);
    const literal = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const entry = block && new RegExp(`^  '${literal(version)}': \\{$([\\s\\S]*?)^  \\},?$`, 'm').exec(block[1]!);
    return (entry && new RegExp(`^    '${literal(platform)}': '([0-9a-f]{64})',?$`, 'm').exec(entry[1]!)?.[1]) ?? 'none';
  };
  const sumNow = (text: string, version: string, platform: string) => {
    try {
      return pinnedRuntimeIn(text, version, platform) ?? 'none';
    } catch {
      return 'none';
    }
  };

  it.each([
    ["  '26.1.0': {\n    'win-x64': '" + SUM + "',\n  },\n"],
    ["  '26.1.0': {\n    'win-x64': '" + SUM + "'\n  }\n"],
    ["  '26.0.0': {\n    'win-x64': '" + 'd'.repeat(64) + "',\n  },\n  '26.1.0': {\n    'win-x64': '" + SUM + "',\n  },\n"],
    ["  '26.1.0': {\n  },\n  '26.2.0': {\n    'win-x64': '" + SUM + "',\n  },\n"],
    ["  '26.1.0': {\n    'win-arm64': '" + SUM + "',\n  },\n"],
    ["  '26.1.0': {\r\n    'win-x64': '" + SUM + "',\r\n  },\r\n"],
    ["  '26.1.0': {\n    'win-x64': '" + SUM.slice(1) + "',\n  },\n"],
    ["  '26.1.0': {\n    'win-x64': '" + SUM + "',\n"],
    ["  '26.1.0': { \n    'win-x64': '" + SUM + "',\n  },\n"],
  ])('reads the sum from %j as the patterns did', (entries) => {
    const text = packager(entries);
    expect(sumNow(text, '26.1.0', 'win-x64')).toBe(sumBefore(text, '26.1.0', 'win-x64'));
  });

  /** A text that opens the version on each of its `n` lines and never closes it. */
  const neverClosed = (n: number) => packager("  '26.1.0': {\n".repeat(n));

  it('reads a text that opens the version on every line and never closes it in proportion to it', () => {
    // The entry's pattern scanned from every opening line to the end: time in
    // the square of the text's length.
    expect(growth((text) => pinnedRuntimeIn(text, '26.1.0', 'win-x64'), neverClosed)).toBeLessThan(LINEAR_AT_MOST);
    expect(() => pinnedRuntimeIn(neverClosed(GROWTH * RUN), '26.1.0', 'win-x64')).toThrow(/pins no win-x64 sum/);
  });

  it('the same measure reads a scan that backtracks as the entry\'s pattern did as quadratic', () => {
    // So the measure is seen to tell the two apart, and not to pass for want of resolution. What
    // the entry's pattern did on that text, written out rather than left to the engine, which a
    // later engine may do otherwise: from each line that opens the version, read every line after
    // it for the one that closes it.
    const backtracking = (text: string): boolean => {
      const lines = text.split('\n');
      for (let open = 0; open < lines.length; open++) {
        if (lines[open] !== "  '26.1.0': {") continue;
        for (let line = open + 1; line < lines.length; line++) if (lines[line] === '  },' || lines[line] === '  }') return true;
      }
      return false;
    };
    expect(growth(backtracking, neverClosed)).toBeGreaterThan(LINEAR_AT_MOST);
  });

  it('reads a long heading line in proportion to it', () => {
    expect(growth((text) => restOfLineAfter(text, '## [0.2.0]'), (n) => `${'## [0.2.0'.repeat(n / 9)}\n`)).toBeLessThan(LINEAR_AT_MOST);
  });
});

describe("workplan-index: a table's separator row", () => {
  const BEFORE = /^\s*\|(\s*:?-{2,}:?\s*\|)+\s*$/;

  it.each([
    ['|---|---|', true],
    ['  | :-- | --: | :--: |  ', true],
    ['| :-: |', false],
    ['|--|', true],
    ['|-|', false],
    ['---|---', false],
    ['|---|---', false],
    ['|', false],
    ['||', false],
    ['|---||---|', false],
    ['x|---|', false],
  ])('%j is one: %s', (line, expected) => {
    expect(isSeparator(line)).toBe(expected);
    expect(BEFORE.test(line)).toBe(expected);
  });

  it('reads a missing line as its pattern did: as no separator', () => {
    expect(isSeparator(undefined)).toBe(false);
  });

  it('agrees with the pattern it replaced on generated lines', () => {
    for (const line of texts(['|', '-', '--', ':', ' ', '\t', 'x', '\n'], 20_000, 53)) {
      expect([line, isSeparator(line)]).toEqual([line, BEFORE.test(line)]);
    }
  });

  it.each([
    ['cells', (n: number) => `|${'--|'.repeat(n / 3)}x`],
    ['spaces', (n: number) => `|${' '.repeat(n)}x`],
    ['dashes then spaces', (n: number) => `|--${' '.repeat(n)}x`],
    ['spaced cells', (n: number) => `|${' --  |'.repeat(n / 6)}x`],
  ])('reads %s in proportion to the line', (_what, line) => {
    expect(growth(isSeparator, line)).toBeLessThan(LINEAR_AT_MOST);
  });
});
