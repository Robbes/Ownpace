// Copyright 2026 The Ownpace authors (Apache-2.0)

/**
 * A LETTER THAT THE NEW SERVER REWRITES BY ITSELF IS NOT A DIFFERENT ONE (0092 T11,
 * 2026-12-31).
 *
 * Mail from old programs has a line feed on its own here and there, or a zero byte. A
 * real Dovecot stores the first as CRLF and the second as 0x80, whoever puts the letter
 * there. The check compares what is in the new account with the hash of what was read, so
 * it called such a letter different. In a sample of ten one is enough to say no.
 *
 * What a server may do to a letter is written out here, and what the check says of it.
 */

import { describe, expect, it } from 'vitest';
import { sameFingerprintVersion } from './fingerprint-scheme.ts';
import { contentHash } from './hash.ts';

const letter = (text: string): Uint8Array => Uint8Array.from(Buffer.from(text, 'latin1'));
/** What the check makes of a copy, beside what was written down when it was read. */
const said = (read: string, held: string): 'the same' | 'different' | 'not measured' => {
  const [was, is] = [contentHash(letter(read)), contentHash(letter(held))];
  return !sameFingerprintVersion(was, is) ? 'not measured' : was === is ? 'the same' : 'different';
};
const ORDINARY = 'Subject: a\r\n\r\none\r\ntwo\r\n';

describe('a letter as every server keeps it', () => {
  it('has the hash it always had: the sha256 of its bytes, and no tag', () => {
    expect(contentHash(letter(ORDINARY))).toBe('880f582fbb02bb901e5466d3a77ba966bb1fb843560d5d48fa47030ad52dd122');
    expect(said(ORDINARY, ORDINARY)).toBe('the same');
    for (const text of ['', '\r\n', 'no line end at all', `${ORDINARY}\xe9\x80\x01`]) expect(contentHash(letter(text))).toMatch(/^[0-9a-f]{64}$/);
  });

  it('is different when it differs', () => {
    expect(said(ORDINARY, ORDINARY.replace('two', 'three'))).toBe('different');
    expect(said(ORDINARY, ORDINARY.slice(0, -4))).toBe('different');
  });
});

describe('a letter that a server may rewrite', () => {
  it.each([
    ['a line feed on its own', 'Subject: a\r\n\r\none\ntwo\r\n', 'Subject: a\r\n\r\none\r\ntwo\r\n'],
    ['line feeds and nothing else', 'Subject: a\n\none\ntwo\n', 'Subject: a\r\n\r\none\r\ntwo\r\n'],
    ['a carriage return on its own', 'Subject: a\r\n\r\none\rtwo\r\n', 'Subject: a\r\n\r\none\r\ntwo\r\n'],
    ['a zero byte', 'Subject: a\r\n\r\n%P\0\x01\xff\r\n', 'Subject: a\r\n\r\n%P\x80\x01\xff\r\n'],
    ['one that ends in a carriage return', 'Subject: a\r\n\r\none\r', 'Subject: a\r\n\r\none\r\n'],
    ['one that begins with a line feed', '\none\r\n', '\r\none\r\n'],
  ])('is not called different, whether the server rewrote it or not: %s', (_what, read, rewritten) => {
    expect(said(read, read)).toBe('the same');
    expect(said(read, rewritten)).toBe('not measured');
    expect(contentHash(letter(read))).toMatch(/^mail1:[0-9a-f]{64}$/);
  });

  it('is the same where the server mended one thing and left another, as Dovecot leaves a carriage return', () => {
    expect(said('a: b\r\n\r\none\ntwo\rthree\r\n', 'a: b\r\n\r\none\r\ntwo\rthree\r\n')).toBe('the same');
  });

  it('is different all the same when its words differ', () => {
    expect(said('a: b\r\n\r\none\ntwo\r\n', 'a: b\r\n\r\none\nthree\r\n')).toBe('different');
    expect(said('a: b\r\n\r\none\ntwo\r\n', 'a: b\r\n\r\none\n')).toBe('different');
  });
});
