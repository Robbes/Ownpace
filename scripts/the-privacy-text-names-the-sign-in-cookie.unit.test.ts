// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * THE PRIVACY TEXT NAMES THE SIGN-IN COOKIE, AND THE CODE SETS NO OTHER
 * (workplan 0158 T2).
 *
 * Until T2, privacy §5 said that the app keeps the sign-in in the browser's
 * own storage and sets no cookie of its own, and both were true. From T2 the
 * API sets one cookie for the sign-in, and the app keeps the token nowhere a
 * script can read. The policy is a promise to the person who accepts it, so
 * this holds the sentence to the code, in both directions:
 *
 * - §5 names the cookie the API sets, by the API's own name for it
 *   (`SESSION_COOKIE` in `apps/api/src/session-cookie.ts`), in both languages,
 *   and no longer says that the app sets no cookie;
 * - the API sets cookies in one place: `routes/session.ts`, with the two
 *   builders of `session-cookie.ts`. A `Set-Cookie`, `res.cookie` or
 *   `clearCookie` anywhere else in the API's code fails here, until §5 names
 *   what it sets and this list takes it in;
 * - the app writes no token to the browser's storage and sets no cookie from
 *   a script: the auth store has no `token` and keeps none, and no code of the
 *   app's calls `setItem` with a key that names a token or assigns
 *   `document.cookie`. The UI suite proves the same at run time, in Chromium
 *   (`test/ui/managed-ui.ui.test.ts`, "SIGNS IN WITH A COOKIE NO SCRIPT CAN
 *   READ");
 * - and the browser's storage names nobody (workplan 0189 T18, F31; the owner,
 *   2026-12-29: keep less). §5 says it holds "your language and a few choices".
 *   The auth store also kept the person, with name, address and role, until
 *   sign-out. What it keeps is a closed list now, one mark drawn at random, and
 *   anything added to it fails here. A sign-in that ended keeps its page in the
 *   tab's storage, and no id beside it. At run time: the same suite's "A RELOAD
 *   KNOWS WHO IS SIGNED IN, AND THE BROWSER'S STORAGE DOES NOT".
 */

import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path: string): string => readFileSync(join(ROOT, path), 'utf8');

/**
 * The text without its HTML comments, found by scanning rather than by a regular expression that
 * CodeQL reads as an incomplete HTML sanitizer: nothing is sanitized here, the files are our own. A
 * comment ends at the first `-->` after its `<!--`, as in Markdown, and one left open runs to the end.
 */
function withoutComments(text: string): string {
  let out = '';
  let at = 0;
  for (let open = text.indexOf('<!--'); open !== -1; open = text.indexOf('<!--', at)) {
    out += text.slice(at, open);
    const close = text.indexOf('-->', open + 4);
    if (close === -1) return out;
    at = close + 3;
  }
  return out + text.slice(at);
}

/** A legal text outside its HTML comments, where the briefings quote old lines on purpose. */
const proseOf = (path: string): string => withoutComments(read(path));

/** Code with its comments taken out, roughly: block comments, and whole lines that are comments. */
const codeOf = (text: string): string =>
  text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((line) => !/^\s*\/\//.test(line))
    .join('\n');

/** Every source file under `dir`, tests left out. */
function sourcesUnder(dir: string): string[] {
  const out: string[] = [];
  const walk = (at: string): void => {
    for (const name of readdirSync(at)) {
      if (name === 'node_modules' || name === 'dist' || name === '__tests__') continue;
      const path = join(at, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.(ts|tsx)$/.test(name) && !/\.test\.(ts|tsx)$/.test(name) && !name.endsWith('.d.ts')) {
        out.push(relative(ROOT, path));
      }
    }
  };
  walk(join(ROOT, dir));
  return out.sort();
}

const SESSION_COOKIE = /export const SESSION_COOKIE = '([^']+)'/.exec(read('apps/api/src/session-cookie.ts'))?.[1];

describe('privacy §5 names the sign-in cookie (0158 T2)', () => {
  it('reads the cookie’s name where the API declares it', () => {
    expect(SESSION_COOKIE, 'apps/api/src/session-cookie.ts declares no SESSION_COOKIE').toMatch(/^__Host-/);
  });

  for (const [file, saidNone] of [
    ['site/legal/privacy.md', /sets no cookie of its own/],
    ['site/legal/privacy.nl.md', /zelf plaatst ze geen cookie/],
  ] as const) {
    it(`${file} names it, and no longer says the app sets none`, () => {
      const prose = proseOf(file);
      expect(prose, `${file} does not name the cookie the API sets`).toContain(`\`${SESSION_COOKIE}\``);
      expect(prose, `${file} still says the app sets no cookie of its own`).not.toMatch(saidNone);
    });
  }
});

describe('the API sets no cookie but the one §5 names', () => {
  const setters = sourcesUnder('apps/api/src').filter((path) =>
    /['"]set-cookie['"]|\.cookie\(|\.clearCookie\(/i.test(codeOf(read(path))),
  );

  it('sets cookies only in the sign-in’s own route', () => {
    expect(
      setters,
      'Code outside apps/api/src/routes/session.ts sets a cookie. Privacy §5 promises one cookie, ' +
        `${SESSION_COOKIE}; name the new one there, in both languages, and take its file in here.`,
    ).toEqual(['apps/api/src/routes/session.ts']);
  });

  it('and there only with the builders that write that cookie’s name', () => {
    const route = codeOf(read('apps/api/src/routes/session.ts'));
    const set = [...route.matchAll(/res\.append\('Set-Cookie',\s*([A-Za-z]+)\(/g)].map((m) => m[1]);
    expect(set.length, 'the session route sets no cookie at all').toBeGreaterThan(0);
    expect([...new Set(set)].sort()).toEqual(['sessionCookie', 'sessionCookieCleared']);
    const builders = codeOf(read('apps/api/src/session-cookie.ts'));
    for (const name of ['sessionCookie', 'sessionCookieCleared']) {
      const body = new RegExp(`export function ${name}\\([^)]*\\)[^{]*\\{([\\s\\S]*?)\\n\\}`).exec(builders)?.[1] ?? '';
      expect(body, `${name} writes another name than SESSION_COOKIE`).toMatch(/`\$\{SESSION_COOKIE\}=/);
    }
  });
});

describe('the app keeps no token where a script reads', () => {
  const web = sourcesUnder('apps/web/src');

  it('has no token in the auth store, and keeps none', () => {
    const store = read('apps/web/src/stores/auth-store.ts');
    const state = /^(?:export )?interface AuthState \{([\s\S]*?)\n\}/m.exec(store)?.[1];
    expect(state, 'apps/web/src/stores/auth-store.ts declares no AuthState').toBeDefined();
    expect(codeOf(state ?? ''), 'the auth store holds a token again').not.toMatch(/^\s*token\??\s*:/m);
    const kept = /type Kept = Pick<AuthState, ([^>]+)>/.exec(store)?.[1];
    expect(kept, 'the auth store no longer names what it keeps (`Kept`)').toBeDefined();
    expect(kept).not.toMatch(/token/i);
  });

  it('and keeps nothing there that names a person or an organisation (0189 T18)', () => {
    const store = codeOf(read('apps/web/src/stores/auth-store.ts'));
    const kept = /type Kept = Pick<AuthState, ([^>]+)>;/.exec(store)?.[1] ?? '';
    expect(
      [...kept.matchAll(/'([^']+)'/g)].map((m) => m[1]),
      'the auth store keeps more than the mark of a sign-in. A name, an address, a role or an id outlives ' +
        'the visit there, on a computer a family may share, and privacy §5 does not say so.',
    ).toEqual(['signIn']);
    // `Kept` is what is written, and nothing beside it.
    expect(store, 'what is written is not `Kept`, field by field').toMatch(
      /partialize: \(state\): Kept => \(\{ signIn: state\.signIn \}\),/,
    );
    // And the mark is made of nothing: no argument, so of nobody.
    expect(store).toMatch(/\bset\(\{ signIn: drawMark\(\), /);
    expect(codeOf(read('apps/web/src/stores/last-signed-in.ts'))).toMatch(/export function drawMark\(\): string/);
  });

  it('nor beside the page of a sign-in that ended (0189 T18)', () => {
    const ended = codeOf(read('apps/web/src/services/sign-in-ended.ts'));
    const fields = /interface Ended \{([\s\S]*?)\n\}/.exec(ended)?.[1] ?? '';
    expect([...fields.matchAll(/^\s*readonly (\w+)\??:/gm)].map((m) => m[1])).toEqual(['why', 'whose', 'page']);
    const written = [...ended.matchAll(/\bkeep\(\{[^\n]*?whose: ([^\n]*?), page/g)].map((m) => m[1]);
    expect(written.length, 'nothing is kept at all').toBeGreaterThan(0);
    for (const whose of written) {
      expect(whose, 'an id is written as it is').toMatch(/^(null|seal\(userId\)|userId === null \? null : seal\(userId\))$/);
    }
  });

  it('writes no token to the browser’s storage and sets no cookie from a script', () => {
    const writers = web.filter((path) => {
      const code = codeOf(read(path));
      return /setItem\(\s*[^,)]*token/i.test(code) || /document\.cookie\s*=/.test(code);
    });
    expect(writers, 'app code writes a token to the browser’s storage, or sets a cookie from a script').toEqual([]);
  });
});
