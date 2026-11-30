// Copyright 2026 The Ownpace authors (Apache-2.0)
/**
 * A PATTERN THAT READS IN PROPORTION TO ITS TEXT (JS-04, an outside,
 * read-only check).
 *
 * Three of the API's patterns repeated a group that held a quantifier of its
 * own: a Sabre exception's class (`failure-answer.ts`), an address's domain
 * (`grant-server-domain.ts`) and a body parser's error type
 * (`unreadable-body.ts`). Each now splits its text at the separator and
 * matches each part alone.
 *
 * These tests hold each one to the pattern it replaced, on a table of
 * examples and on thousands of generated texts, and hold its time in
 * proportion to its text: each crafted text below is 100,000 characters, and
 * the bound is generous, so a slow runner does not fail it.
 */
import { describe, it, expect } from 'vitest';
import { isSabreWords } from './failure-answer.ts';
import { addressDomain } from './routes/grant-server-domain.ts';
import { isParserType } from './unreadable-body.ts';

/** A bound far above the milliseconds a linear read takes. */
const GENEROUS_MS = 1500;
const LONG = 100_000;

/** The patterns as they were, kept here as the reference for "the same matches". */
const SABRE_BEFORE = /^[A-Z][A-Za-z0-9_]*(?:\\[A-Za-z0-9_]+)+(?: — .+)?$/;
const DOMAIN_BEFORE = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;
const PARSER_TYPE_BEFORE = /^[a-z]+(?:\.[a-z]+)+$/i;

/** A seeded generator, so a failure names texts that can be made again. */
function texts(alphabet: readonly string[], count: number, seed: number): string[] {
  let state = seed;
  const next = (n: number): number => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state % n;
  };
  return Array.from({ length: count }, () =>
    Array.from({ length: next(12) }, () => alphabet[next(alphabet.length)]!).join(''),
  );
}

function timed(read: () => unknown): number {
  const started = performance.now();
  read();
  return performance.now() - started;
}

describe("a Sabre exception's class", () => {
  it.each([
    ['Sabre\\DAV\\Exception\\Forbidden', true],
    ['Sabre\\DAV\\Exception\\Forbidden — Permission denied', true],
    ['Sabre\\DAV — x — y', true],
    ['Sabre', false],
    ['sabre\\DAV', false],
    ['Sabre\\', false],
    ['Sabre\\\\DAV', false],
    ['Sabre\\DAV — ', false],
    ['Sabre\\DAV —x', false],
    ['Sabre\\DAV — a\nb', false],
    ['Sabre DAV\\X', false],
  ])('%j is one: %s', (text, expected) => {
    expect(isSabreWords(text)).toBe(expected);
    expect(SABRE_BEFORE.test(text)).toBe(expected);
  });

  it('agrees with the pattern it replaced on generated texts', () => {
    for (const text of texts(['A', 'a', '0', '_', '\\', ' — ', ' ', '—', 'x', '\n', '<'], 20_000, 4)) {
      expect([text, isSabreWords(text)]).toEqual([text, SABRE_BEFORE.test(text)]);
    }
  });

  it.each([
    ['parts', `A${'\\a'.repeat(LONG / 2)}<`],
    ['one long part', `A\\${'a'.repeat(LONG)}\\`],
    ['a long message with a line break', `A\\a — ${'x'.repeat(LONG)}\n`],
    ['dashes', `A\\a${' — '.repeat(LONG / 3)}\n`],
  ])('reads %s in proportion to the text', (_what, text) => {
    expect(timed(() => isSabreWords(text))).toBeLessThan(GENEROUS_MS);
  });
});

describe("an address's domain", () => {
  it.each([
    ['someone@example.com', 'example.com'],
    ['someone@Mail.Example.CO.UK', 'mail.example.co.uk'],
    ['someone@a-b.c', 'a-b.c'],
    ['someone@localhost', null],
    ['someone@example..com', null],
    ['someone@.example.com', null],
    ['someone@example.com.', null],
    ['someone@exa_mple.com', null],
    ['someone@[192.0.2.1]', null],
    ['@example.com', null],
  ])('%j has the domain %j', (account, expected) => {
    expect(addressDomain(account)).toBe(expected);
  });

  it('agrees with the pattern it replaced on generated texts', () => {
    for (const text of texts(['a', '0', '-', '.', '_', 'A', ' ', '\n'], 20_000, 7)) {
      const account = `someone@${text}`;
      const domain = account.trim().slice('someone@'.length).toLowerCase();
      expect([text, addressDomain(account)]).toEqual([text, DOMAIN_BEFORE.test(domain) ? domain : null]);
    }
  });

  it.each([
    ['one long label', `${'a'.repeat(LONG)}!`],
    ['many labels', `${'a.'.repeat(LONG / 2)}!`],
    ['a trailing dot', `a${'.a'.repeat(LONG / 2)}.`],
  ])('reads %s in proportion to the text', (_what, domain) => {
    expect(timed(() => addressDomain(`someone@${domain}`))).toBeLessThan(GENEROUS_MS);
  });
});

describe("a body parser's error type", () => {
  it.each([
    ['entity.parse.failed', true],
    ['entity.too.large', true],
    ['Encoding.Unsupported', true],
    ['entity', false],
    ['entity.', false],
    ['.entity.parse', false],
    ['entity..parse', false],
    ['entity.parse1', false],
    ['entity.parse\n', false],
  ])('%j is one: %s', (type, expected) => {
    expect(isParserType(type)).toBe(expected);
    expect(PARSER_TYPE_BEFORE.test(type)).toBe(expected);
  });

  it('agrees with the pattern it replaced on generated texts', () => {
    for (const text of texts(['a', 'Z', '.', '1', '\n', ' '], 20_000, 11)) {
      expect([text, isParserType(text)]).toEqual([text, PARSER_TYPE_BEFORE.test(text)]);
    }
  });

  it.each([
    ['one long word', `${'a'.repeat(LONG)}!`],
    ['many words', `${'a.'.repeat(LONG / 2)}!`],
  ])('reads %s in proportion to the text', (_what, type) => {
    expect(timed(() => isParserType(type))).toBeLessThan(GENEROUS_MS);
  });
});
